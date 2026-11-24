-- Invoices, payments, deliveries, settings, pharmacy cache, sync log and the prescriptions bucket.
-- Server code (service role) writes invoices, payments, deliveries and cache rows. Clients only read.

create type public.payment_method as enum ('online', 'cod');
create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'refunded');

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  -- One pharmacy invoice can belong to only one order.
  invoice_number text not null unique,
  invoice_date timestamptz not null,
  lines jsonb not null,
  cgst_paise bigint not null check (cgst_paise >= 0),
  sgst_paise bigint not null check (sgst_paise >= 0),
  igst_paise bigint not null check (igst_paise >= 0),
  total_paise bigint not null check (total_paise >= 0),
  pdf_path text,
  matches_proforma boolean not null,
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  amount_paise bigint not null check (amount_paise > 0),
  razorpay_order_id text unique,
  -- Unique so a repeated webhook cannot record the same payment twice.
  razorpay_payment_id text unique,
  created_at timestamptz not null default now()
);
create index payments_order_id_idx on public.payments (order_id);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  rider_id uuid references public.profiles (id),
  -- Checked on the server only; never readable from the client.
  delivery_otp_hash text,
  delivered_at timestamptz,
  cod_collected_paise bigint check (cod_collected_paise >= 0),
  created_at timestamptz not null default now()
);
create index deliveries_rider_id_idx on public.deliveries (rider_id);

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.medicines_cache (
  id text primary key,
  name text not null,
  mrp_paise bigint not null check (mrp_paise >= 0),
  gst_rate_percent numeric(5, 2) not null check (gst_rate_percent between 0 and 28),
  schedule text not null check (schedule in ('OTC', 'H', 'H1', 'X')),
  updated_at timestamptz not null default now()
);

create table public.stock_cache (
  medicine_id text not null references public.medicines_cache (id) on delete cascade,
  batch text not null,
  quantity integer not null check (quantity >= 0),
  expiry text not null check (expiry ~ '^\d{4}-\d{2}$'),
  updated_at timestamptz not null default now(),
  primary key (medicine_id, batch)
);

-- No patient data here: request id, operation, outcome and timing only.
create table public.pharmacy_sync_log (
  id uuid primary key default gen_random_uuid(),
  request_id text not null,
  operation text not null,
  status text not null check (status in ('ok', 'error')),
  duration_ms integer not null check (duration_ms >= 0),
  created_at timestamptz not null default now()
);

alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.deliveries enable row level security;
alter table public.settings enable row level security;
alter table public.medicines_cache enable row level security;
alter table public.stock_cache enable row level security;
alter table public.pharmacy_sync_log enable row level security;

grant select on public.invoices to authenticated;
create policy invoices_select on public.invoices for select to authenticated
  using (private.can_access_order(order_id) and (
    (select private.user_role()) <> 'rider'
  ));

grant select on public.payments to authenticated;
create policy payments_select on public.payments for select to authenticated
  using (
    (select private.user_role()) in ('customer', 'admin') and private.can_access_order(order_id)
  );

-- Column-level grant keeps delivery_otp_hash out of reach of every client role.
grant select (id, order_id, rider_id, delivered_at, cod_collected_paise, created_at)
  on public.deliveries to authenticated;
create policy deliveries_select on public.deliveries for select to authenticated
  using (private.can_access_order(order_id));

grant select on public.settings to authenticated;
grant insert, update, delete on public.settings to authenticated;
create policy settings_select on public.settings for select to authenticated using (true);
create policy settings_admin_write on public.settings for all to authenticated
  using ((select private.user_role()) = 'admin')
  with check ((select private.user_role()) = 'admin');

grant select on public.medicines_cache, public.stock_cache to authenticated;
create policy medicines_cache_select on public.medicines_cache for select to authenticated
  using ((select private.user_role()) in ('pharmacist', 'packer', 'admin'));
create policy stock_cache_select on public.stock_cache for select to authenticated
  using ((select private.user_role()) in ('pharmacist', 'packer', 'admin'));

grant select on public.pharmacy_sync_log to authenticated;
create policy pharmacy_sync_log_select on public.pharmacy_sync_log for select to authenticated
  using ((select private.user_role()) in ('pharmacist', 'admin'));

-- Prescription photos: private bucket. Customers upload and read inside their own folder
-- ({customer_id}/{order_id}/{file}). Staff never read the bucket directly. They go through
-- log_prescription_view, then the server issues a short-lived signed URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prescriptions', 'prescriptions', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy prescriptions_bucket_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'prescriptions'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy prescriptions_bucket_select on storage.objects for select to authenticated
  using (
    bucket_id = 'prescriptions'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
