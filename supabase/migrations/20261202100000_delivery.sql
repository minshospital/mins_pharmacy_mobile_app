-- Delivery: packing, rider assignment, dispatch with a customer delivery code, OTP-checked
-- handover, COD cash recording and daily reconciliation.

create extension if not exists pgcrypto with schema extensions;

alter table public.deliveries
  add column otp_attempts integer not null default 0 check (otp_attempts >= 0),
  add column otp_verified_at timestamptz,
  add column failed_reason text;

create index deliveries_delivered_at_idx on public.deliveries (delivered_at)
  where delivered_at is not null;

-- The customer reads their code here to tell the rider. Riders and staff never read it.
create table public.delivery_otp_codes (
  order_id uuid primary key references public.orders (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  created_at timestamptz not null default now()
);

alter table public.delivery_otp_codes enable row level security;
grant select on public.delivery_otp_codes to authenticated;
create policy delivery_otp_codes_customer_select on public.delivery_otp_codes
  for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = delivery_otp_codes.order_id and o.customer_id = (select auth.uid())
  ));

create table public.cod_handovers (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.profiles (id),
  -- Day of delivery in Asia/Kolkata.
  day date not null,
  amount_paise bigint not null check (amount_paise >= 0),
  received_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (rider_id, day)
);

alter table public.cod_handovers enable row level security;
grant select on public.cod_handovers to authenticated;
create policy cod_handovers_select on public.cod_handovers for select to authenticated
  using ((select private.user_role()) = 'admin' or rider_id = (select auth.uid()));

-- Riders are assigned only through assign_rider, which also checks the target is a rider.
drop policy orders_assign_rider on public.orders;
revoke update (assigned_rider_id) on public.orders from authenticated;

-- Same as before, plus: an order becomes `delivered` only after confirm_delivery has checked
-- the customer's code, so no caller can skip the OTP by calling transition_order directly.
create or replace function public.transition_order(
  p_order_id uuid,
  p_to public.order_state,
  p_reason text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders;
  v_role text;
  v_rule private.order_transitions;
  v_reason text := nullif(btrim(p_reason), '');
begin
  if (select auth.role()) = 'service_role' then
    v_role := 'system';
  elsif v_uid is not null then
    v_role := (select private.user_role())::text;
  else
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  if v_role = 'customer' and v_order.customer_id is distinct from v_uid then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;
  if v_role = 'rider' and v_order.assigned_rider_id is distinct from v_uid then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;

  select * into v_rule
  from private.order_transitions
  where from_state = v_order.status and to_state = p_to;
  if not found then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if not (v_role = any (v_rule.roles)) then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;
  if v_rule.reason_required and v_reason is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if p_to = 'delivered' and not exists (
    select 1 from public.deliveries d
    where d.order_id = p_order_id and d.otp_verified_at is not null
  ) then
    raise exception 'otp_required' using errcode = 'P0001';
  end if;

  update public.orders
  set status = p_to, updated_at = now()
  where id = p_order_id
  returning * into v_order;

  insert into public.order_events (order_id, from_state, to_state, actor_id, actor_role, reason)
  values (p_order_id, v_rule.from_state, p_to, v_uid, v_role, v_reason);

  return v_order;
end;
$$;

-- Moves a paid or COD-confirmed order to packing. Roles are enforced by the state machine.
create function public.start_packing(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.transition_order(p_order_id, 'packing');
end;
$$;

revoke execute on function public.start_packing(uuid) from public, anon;
grant execute on function public.start_packing(uuid) to authenticated;

create function public.assign_rider(p_order_id uuid, p_rider_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.order_state;
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (select private.user_role()) not in ('pharmacist', 'admin') then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_rider_id and role = 'rider') then
    raise exception 'not_a_rider' using errcode = 'P0001';
  end if;

  select status into v_status from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if v_status not in ('paid', 'cod_confirmed', 'packing', 'delivery_failed') then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;

  update public.orders set assigned_rider_id = p_rider_id, updated_at = now()
  where id = p_order_id;

  insert into public.deliveries (order_id, rider_id)
  values (p_order_id, p_rider_id)
  on conflict (order_id) do update set rider_id = excluded.rider_id;
end;
$$;

revoke execute on function public.assign_rider(uuid, uuid) from public, anon;
grant execute on function public.assign_rider(uuid, uuid) to authenticated;

-- Sends the order out (first attempt or a retry after a failed delivery) with a fresh code.
create function public.dispatch_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  -- Cryptographic randomness: random() is predictable.
  v_code text := lpad(
    ((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 10000)::text,
    4, '0');
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if v_order.assigned_rider_id is null then
    raise exception 'rider_not_assigned' using errcode = 'P0001';
  end if;

  v_order := public.transition_order(p_order_id, 'out_for_delivery');

  insert into public.deliveries (order_id, rider_id, delivery_otp_hash)
  values (p_order_id, v_order.assigned_rider_id, extensions.crypt(v_code, extensions.gen_salt('bf')))
  on conflict (order_id) do update
  set rider_id = excluded.rider_id,
      delivery_otp_hash = excluded.delivery_otp_hash,
      otp_attempts = 0,
      otp_verified_at = null,
      failed_reason = null;

  insert into public.delivery_otp_codes (order_id, code)
  values (p_order_id, v_code)
  on conflict (order_id) do update set code = excluded.code, created_at = now();

  return v_order;
end;
$$;

revoke execute on function public.dispatch_order(uuid) from public, anon;
grant execute on function public.dispatch_order(uuid) to authenticated;

-- Wrong codes return a result instead of raising, so the attempt count is kept.
-- Returns 'delivered', 'wrong_code' or 'locked'.
create function public.confirm_delivery(
  p_order_id uuid,
  p_code text,
  p_cod_collected_paise bigint
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_max_attempts constant integer := 5;
  v_uid uuid := (select auth.uid());
  v_order public.orders;
  v_delivery public.deliveries;
  v_cod_due bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if (select private.user_role()) <> 'rider' or v_order.assigned_rider_id is distinct from v_uid then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;
  if v_order.status <> 'out_for_delivery' then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;

  select * into v_delivery from public.deliveries where order_id = p_order_id for update;
  if not found or v_delivery.delivery_otp_hash is null then
    raise exception 'otp_not_issued' using errcode = 'P0001';
  end if;
  if v_delivery.otp_attempts >= c_max_attempts then
    return 'locked';
  end if;

  if p_code is null or p_code !~ '^[0-9]{4}$'
     or extensions.crypt(p_code, v_delivery.delivery_otp_hash) <> v_delivery.delivery_otp_hash then
    update public.deliveries set otp_attempts = otp_attempts + 1 where id = v_delivery.id;
    return case when v_delivery.otp_attempts + 1 >= c_max_attempts then 'locked' else 'wrong_code' end;
  end if;

  select coalesce(sum(amount_paise), 0) into v_cod_due
  from public.payments
  where order_id = p_order_id and method = 'cod' and status = 'pending';
  if coalesce(p_cod_collected_paise, 0) <> v_cod_due then
    raise exception 'cod_amount_mismatch' using errcode = 'P0001';
  end if;

  update public.deliveries
  set otp_verified_at = now(),
      delivered_at = now(),
      cod_collected_paise = case when v_cod_due > 0 then v_cod_due end
  where id = v_delivery.id;

  update public.payments set status = 'succeeded'
  where order_id = p_order_id and method = 'cod' and status = 'pending';

  delete from public.delivery_otp_codes where order_id = p_order_id;

  perform public.transition_order(p_order_id, 'delivered');
  return 'delivered';
end;
$$;

revoke execute on function public.confirm_delivery(uuid, text, bigint) from public, anon;
grant execute on function public.confirm_delivery(uuid, text, bigint) to authenticated;

create function public.mark_delivery_failed(p_order_id uuid, p_reason text)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  v_order := public.transition_order(p_order_id, 'delivery_failed', p_reason);
  update public.deliveries set failed_reason = btrim(p_reason) where order_id = p_order_id;
  delete from public.delivery_otp_codes where order_id = p_order_id;
  return v_order;
end;
$$;

revoke execute on function public.mark_delivery_failed(uuid, text) from public, anon;
grant execute on function public.mark_delivery_failed(uuid, text) to authenticated;

-- Admin-only daily COD summary per rider, by delivery day in Asia/Kolkata.
create function public.cod_reconciliation(p_from date, p_to date)
returns table (
  rider_id uuid,
  rider_name text,
  day date,
  orders_count bigint,
  collected_paise bigint,
  handed_in_paise bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  with daily as (
    select d.rider_id,
           (d.delivered_at at time zone 'Asia/Kolkata')::date as day,
           count(*) as orders_count,
           sum(d.cod_collected_paise)::bigint as collected_paise
    from public.deliveries d
    where d.delivered_at is not null
      and d.cod_collected_paise is not null
      and (d.delivered_at at time zone 'Asia/Kolkata')::date between p_from and p_to
    group by 1, 2
  )
  select daily.rider_id, p.full_name, daily.day, daily.orders_count, daily.collected_paise,
         h.amount_paise
  from daily
  join public.profiles p on p.id = daily.rider_id
  left join public.cod_handovers h on h.rider_id = daily.rider_id and h.day = daily.day
  order by daily.day desc, p.full_name;
end;
$$;

revoke execute on function public.cod_reconciliation(date, date) from public, anon;
grant execute on function public.cod_reconciliation(date, date) to authenticated;

-- Records the cash a rider handed in for a day; the amount is what the deliveries say was collected.
create function public.record_cod_handover(p_rider_id uuid, p_day date)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount bigint;
begin
  perform private.require_admin();

  select coalesce(sum(cod_collected_paise), 0)::bigint into v_amount
  from public.deliveries
  where rider_id = p_rider_id
    and delivered_at is not null
    and (delivered_at at time zone 'Asia/Kolkata')::date = p_day;
  if v_amount = 0 then
    raise exception 'nothing_to_hand_in' using errcode = 'P0001';
  end if;

  insert into public.cod_handovers (rider_id, day, amount_paise, received_by)
  values (p_rider_id, p_day, v_amount, (select auth.uid()))
  on conflict (rider_id, day) do update
  set amount_paise = excluded.amount_paise, received_by = excluded.received_by, created_at = now();

  return v_amount;
end;
$$;

revoke execute on function public.record_cod_handover(uuid, date) from public, anon;
grant execute on function public.record_cod_handover(uuid, date) to authenticated;

-- Pharmacists and admins pick a rider when assigning, so they need the rider list.
create function public.list_riders()
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name
  from public.profiles p
  where p.role = 'rider'
    and (select private.user_role()) in ('pharmacist', 'admin')
  order by p.full_name;
$$;

revoke execute on function public.list_riders() from public, anon;
grant execute on function public.list_riders() to authenticated;

-- Cash the rider must collect. Riders cannot read payments, so they get the amount only.
create function public.cod_amount_due(p_order_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(pay.amount_paise), 0)::bigint
  from public.payments pay
  where pay.order_id = p_order_id
    and pay.method = 'cod'
    and pay.status = 'pending'
    and private.can_access_order(p_order_id);
$$;

revoke execute on function public.cod_amount_due(uuid) from public, anon;
grant execute on function public.cod_amount_due(uuid) to authenticated;
