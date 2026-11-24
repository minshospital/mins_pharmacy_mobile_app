-- Foundations: enums, private helper schema, profiles.
-- Tables get no access by default; each migration grants only what a role needs.

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- Keep these in step with packages/shared/src/order-state.ts (a test checks it).
create type public.user_role as enum ('customer', 'pharmacist', 'packer', 'rider', 'admin');

create type public.order_state as enum (
  'prescription_submitted', 'under_review', 'needs_clarification', 'rejected',
  'proforma_sent', 'proforma_rejected', 'approved', 'invoice_created',
  'payment_pending', 'paid', 'cod_confirmed', 'packing',
  'out_for_delivery', 'delivered', 'delivery_failed', 'cancelled'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'customer',
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Role of the signed-in user. Security definer so policies can read profiles without recursing.
create function private.user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;

revoke execute on function private.user_role() from public, anon;
grant execute on function private.user_role() to authenticated, service_role;

-- Every new auth user starts as a customer. Staff roles are assigned by an admin server-side.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, phone) values (new.id, new.phone);
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.user_role()) in ('pharmacist', 'admin'));

create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
