-- Customer push notifications. Every status change already writes an order_events row; a trigger
-- queues the customer-facing ones in notification_outbox, and a once-a-minute job asks the
-- dispatch-notifications Edge Function to send them through Expo.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- ---------- Device tokens ----------

create table public.push_tokens (
  token text primary key check (length(token) between 1 and 255),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('android', 'ios')),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_id_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

-- Users see and remove only their own devices. Registration goes through register_push_token,
-- because a phone that changes account must move its token to the new owner.
grant select, delete on public.push_tokens to authenticated;

create policy push_tokens_select_own on public.push_tokens for select to authenticated
  using (user_id = (select auth.uid()));

create policy push_tokens_delete_own on public.push_tokens for delete to authenticated
  using (user_id = (select auth.uid()));

create function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select private.user_role()) is distinct from 'customer' then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;
  if p_token is null or length(p_token) not between 1 and 255
     or p_platform not in ('android', 'ios') then
    raise exception 'invalid_push_token' using errcode = '22023';
  end if;

  insert into public.push_tokens (token, user_id, platform)
  values (p_token, (select auth.uid()), p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- ---------- Outbox ----------

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  -- One notification per status change, however often the trigger or dispatcher runs.
  event_id uuid not null unique references public.order_events (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  to_state public.order_state not null,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index notification_outbox_order_id_idx on public.notification_outbox (order_id);
create index notification_outbox_customer_id_idx on public.notification_outbox (customer_id);
create index notification_outbox_due_idx on public.notification_outbox (next_attempt_at)
  where status in ('pending', 'sending');

-- Server only: RLS on with no policies, so only the service role can read or write it.
alter table public.notification_outbox enable row level security;

create function private.notify_customer_states()
returns public.order_state[]
language sql
immutable
as $$
  select array[
    'needs_clarification', 'rejected', 'proforma_sent', 'payment_pending', 'packing',
    'out_for_delivery', 'delivered', 'delivery_failed', 'cancelled'
  ]::public.order_state[];
$$;

create function private.queue_customer_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.to_state = any (private.notify_customer_states()) then
    insert into public.notification_outbox (event_id, order_id, customer_id, to_state)
    select new.id, o.id, o.customer_id, new.to_state
    from public.orders o
    where o.id = new.order_id
    on conflict (event_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger order_events_queue_notification
  after insert on public.order_events
  for each row execute function private.queue_customer_notification();

-- Claims due rows for one dispatcher run. A row stuck in 'sending' (a run that crashed) is
-- picked up again after five minutes. skip locked lets two overlapping runs share the work.
create function public.claim_notifications(p_limit integer)
returns table (id uuid, order_id uuid, customer_id uuid, to_state public.order_state,
  attempts integer)
language sql
security definer
set search_path = ''
as $$
  update public.notification_outbox n
  set status = 'sending', attempts = n.attempts + 1, claimed_at = now()
  where n.id in (
    select c.id
    from public.notification_outbox c
    where (c.status = 'pending' and c.next_attempt_at <= now())
       or (c.status = 'sending' and c.claimed_at < now() - interval '5 minutes')
    order by c.created_at
    limit greatest(p_limit, 0)
    for update skip locked
  )
  returning n.id, n.order_id, n.customer_id, n.to_state, n.attempts;
$$;

revoke execute on function public.claim_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_notifications(integer) to service_role;

-- ---------- Schedule ----------

-- Reads the project URL and service role key from Vault (secrets 'project_url' and
-- 'service_role_key'), so neither is written in a migration. Does nothing until both exist,
-- or when nothing is due.
create function private.request_notification_dispatch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  if not exists (
    select 1 from public.notification_outbox
    where (status = 'pending' and next_attempt_at <= now())
       or (status = 'sending' and claimed_at < now() - interval '5 minutes')
  ) then
    return;
  end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if v_url is null or v_key is null then
    return;
  end if;

  perform net.http_post(
    url := v_url || '/functions/v1/dispatch-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$$;

revoke execute on function private.request_notification_dispatch() from public;

select cron.schedule(
  'dispatch-notifications',
  '* * * * *',
  'select private.request_notification_dispatch()'
);
