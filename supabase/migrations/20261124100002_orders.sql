-- Addresses, orders, prescriptions, proformas, order events and the guarded status transition.

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  recipient_name text not null,
  phone text not null,
  line1 text not null,
  line2 text,
  landmark text,
  city text not null,
  state text not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_customer_id_idx on public.addresses (customer_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id),
  address_id uuid not null references public.addresses (id),
  status public.order_state not null default 'prescription_submitted',
  assigned_rider_id uuid references public.profiles (id),
  -- Lets the app retry an upload without creating a duplicate order.
  client_request_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, client_request_id)
);
create index orders_customer_id_idx on public.orders (customer_id);
create index orders_assigned_rider_id_idx on public.orders (assigned_rider_id);
create index orders_status_idx on public.orders (status);

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  storage_path text not null,
  created_at timestamptz not null default now()
);
create index prescriptions_order_id_idx on public.prescriptions (order_id);

create table public.proformas (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  version integer not null check (version > 0),
  subtotal_paise bigint not null check (subtotal_paise >= 0),
  gst_included_paise bigint not null check (gst_included_paise >= 0),
  delivery_fee_paise bigint not null check (delivery_fee_paise >= 0),
  total_paise bigint not null check (total_paise >= 0),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (order_id, version)
);

create table public.proforma_lines (
  id uuid primary key default gen_random_uuid(),
  proforma_id uuid not null references public.proformas (id) on delete cascade,
  medicine_id text not null,
  name text not null,
  quantity integer not null check (quantity > 0),
  unit_price_paise bigint not null check (unit_price_paise >= 0),
  gst_rate_percent numeric(5, 2) not null check (gst_rate_percent between 0 and 28),
  in_stock boolean not null,
  substitute_for text
);
create index proforma_lines_proforma_id_idx on public.proforma_lines (proforma_id);

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  from_state public.order_state,
  to_state public.order_state not null,
  actor_id uuid,
  actor_role text not null,
  reason text,
  created_at timestamptz not null default now()
);
create index order_events_order_id_idx on public.order_events (order_id);

create table public.prescription_access_log (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id),
  viewed_at timestamptz not null default now()
);
create index prescription_access_log_prescription_id_idx
  on public.prescription_access_log (prescription_id);

alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.prescriptions enable row level security;
alter table public.proformas enable row level security;
alter table public.proforma_lines enable row level security;
alter table public.order_events enable row level security;
alter table public.prescription_access_log enable row level security;

-- Who may see an order and what hangs off it: its customer, the pharmacy staff, and the assigned rider.
create function private.can_access_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.orders o
    where o.id = p_order_id
      and (
        o.customer_id = (select auth.uid())
        or (select private.user_role()) in ('pharmacist', 'packer', 'admin')
        or o.assigned_rider_id = (select auth.uid())
      )
  );
$$;

revoke execute on function private.can_access_order(uuid) from public, anon;
grant execute on function private.can_access_order(uuid) to authenticated, service_role;

-- addresses: customers manage their own; staff read those on orders they can access.
grant select, insert, update, delete on public.addresses to authenticated;

create policy addresses_customer_all on public.addresses for all to authenticated
  using (customer_id = (select auth.uid()))
  with check (customer_id = (select auth.uid()));

create policy addresses_staff_select on public.addresses for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.address_id = addresses.id and private.can_access_order(o.id)
  ));

-- orders: customers create their own. Status never changes by direct update (see transition_order).
grant select on public.orders to authenticated;
grant insert (customer_id, address_id, client_request_id) on public.orders to authenticated;
grant update (assigned_rider_id) on public.orders to authenticated;

create policy orders_select on public.orders for select to authenticated
  using (
    customer_id = (select auth.uid())
    or (select private.user_role()) in ('pharmacist', 'packer', 'admin')
    or assigned_rider_id = (select auth.uid())
  );

create policy orders_insert_customer on public.orders for insert to authenticated
  with check (customer_id = (select auth.uid()) and (select private.user_role()) = 'customer');

create policy orders_assign_rider on public.orders for update to authenticated
  using ((select private.user_role()) in ('pharmacist', 'admin'))
  with check ((select private.user_role()) in ('pharmacist', 'admin'));

-- prescriptions: the customer adds photos while the order is still open; only pharmacist and admin read others'.
grant select, insert on public.prescriptions to authenticated;

create policy prescriptions_select on public.prescriptions for select to authenticated
  using (
    (select private.user_role()) in ('pharmacist', 'admin')
    or exists (
      select 1 from public.orders o
      where o.id = prescriptions.order_id and o.customer_id = (select auth.uid())
    )
  );

create policy prescriptions_insert_customer on public.prescriptions for insert to authenticated
  with check (
    storage_path like (select auth.uid())::text || '/%'
    and exists (
      select 1 from public.orders o
      where o.id = prescriptions.order_id
        and o.customer_id = (select auth.uid())
        and o.status in ('prescription_submitted', 'needs_clarification')
    )
  );

-- proformas: pharmacists write new versions; they are never edited afterwards.
grant select, insert on public.proformas to authenticated;
grant select, insert on public.proforma_lines to authenticated;

create policy proformas_select on public.proformas for select to authenticated
  using (private.can_access_order(order_id));

create policy proformas_insert_pharmacist on public.proformas for insert to authenticated
  with check (
    (select private.user_role()) = 'pharmacist'
    and created_by = (select auth.uid())
  );

create policy proforma_lines_select on public.proforma_lines for select to authenticated
  using (exists (
    select 1 from public.proformas p
    where p.id = proforma_lines.proforma_id and private.can_access_order(p.order_id)
  ));

create policy proforma_lines_insert_pharmacist on public.proforma_lines for insert to authenticated
  with check ((select private.user_role()) = 'pharmacist');

-- order_events and prescription_access_log are written only by the functions below.
grant select on public.order_events to authenticated;

create policy order_events_select on public.order_events for select to authenticated
  using (private.can_access_order(order_id));

grant select on public.prescription_access_log to authenticated;

create policy prescription_access_log_select_admin on public.prescription_access_log
  for select to authenticated
  using ((select private.user_role()) = 'admin');

-- The state machine, mirrored from packages/shared/src/order-state.ts (a test checks it).
create table private.order_transitions (
  from_state public.order_state not null,
  to_state public.order_state not null,
  roles text[] not null,
  reason_required boolean not null,
  primary key (from_state, to_state)
);

insert into private.order_transitions (from_state, to_state, roles, reason_required) values
  ('prescription_submitted', 'under_review', '{pharmacist,system}', false),
  ('prescription_submitted', 'cancelled', '{customer,admin}', true),
  ('under_review', 'needs_clarification', '{pharmacist}', true),
  ('under_review', 'rejected', '{pharmacist}', true),
  ('under_review', 'proforma_sent', '{pharmacist}', false),
  ('under_review', 'cancelled', '{customer,admin}', true),
  ('needs_clarification', 'under_review', '{customer}', false),
  ('needs_clarification', 'cancelled', '{customer,admin}', true),
  ('proforma_sent', 'proforma_rejected', '{customer}', true),
  ('proforma_sent', 'approved', '{customer}', false),
  ('proforma_sent', 'cancelled', '{customer,admin}', true),
  ('proforma_rejected', 'under_review', '{pharmacist}', false),
  ('proforma_rejected', 'cancelled', '{customer,admin}', true),
  ('approved', 'invoice_created', '{pharmacist}', false),
  ('approved', 'cancelled', '{customer,pharmacist,admin}', true),
  ('invoice_created', 'payment_pending', '{pharmacist,system}', false),
  ('invoice_created', 'cancelled', '{customer,pharmacist,admin}', true),
  ('payment_pending', 'paid', '{system}', false),
  ('payment_pending', 'cod_confirmed', '{customer,system}', false),
  ('payment_pending', 'cancelled', '{customer,admin}', true),
  ('paid', 'packing', '{packer,pharmacist}', false),
  ('paid', 'cancelled', '{admin}', true),
  ('cod_confirmed', 'packing', '{packer,pharmacist}', false),
  ('cod_confirmed', 'cancelled', '{customer,admin}', true),
  ('packing', 'out_for_delivery', '{packer,rider,admin}', false),
  ('packing', 'cancelled', '{admin}', true),
  ('out_for_delivery', 'delivered', '{rider}', false),
  ('out_for_delivery', 'delivery_failed', '{rider,admin}', true),
  ('delivery_failed', 'out_for_delivery', '{admin,pharmacist}', false),
  ('delivery_failed', 'cancelled', '{admin}', true);

alter table private.order_transitions enable row level security;
revoke all on private.order_transitions from public, anon, authenticated;
grant select on private.order_transitions to service_role;

-- The only way an order's status changes. Called by signed-in users or, for system steps, the service role.
create function public.transition_order(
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

  update public.orders
  set status = p_to, updated_at = now()
  where id = p_order_id
  returning * into v_order;

  insert into public.order_events (order_id, from_state, to_state, actor_id, actor_role, reason)
  values (p_order_id, v_rule.from_state, p_to, v_uid, v_role, v_reason);

  return v_order;
end;
$$;

revoke execute on function public.transition_order(uuid, public.order_state, text) from public, anon;
grant execute on function public.transition_order(uuid, public.order_state, text)
  to authenticated, service_role;

-- First event for every new order.
create function private.log_order_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.order_events (order_id, from_state, to_state, actor_id, actor_role)
  values (new.id, null, new.status, new.customer_id, 'customer');
  return new;
end;
$$;

revoke execute on function private.log_order_created() from public, anon, authenticated;

create trigger orders_log_created
  after insert on public.orders
  for each row execute function private.log_order_created();

-- Staff open a prescription through this function so every view is logged before a signed URL is made.
create function public.log_prescription_view(p_prescription_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  if (select private.user_role()) not in ('pharmacist', 'admin') then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;

  select storage_path into v_path from public.prescriptions where id = p_prescription_id;
  if not found then
    raise exception 'prescription_not_found' using errcode = 'P0002';
  end if;

  insert into public.prescription_access_log (prescription_id, viewer_id)
  values (p_prescription_id, (select auth.uid()));

  return v_path;
end;
$$;

revoke execute on function public.log_prescription_view(uuid) from public, anon;
grant execute on function public.log_prescription_view(uuid) to authenticated;
