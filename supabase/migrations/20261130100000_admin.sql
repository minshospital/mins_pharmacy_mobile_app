-- Admin: staff onboarding and role changes, forced first password change,
-- server-side delivery area check, order cancellation, and access-log index.

alter table public.profiles
  add column must_change_password boolean not null default false;

create function private.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (select private.user_role()) is distinct from 'admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function private.require_admin() from public, anon;
grant execute on function private.require_admin() to authenticated;

-- Changing your own role could lock every admin out, so an admin can only change other people.
create function public.admin_set_staff_role(p_user_id uuid, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_user_id = (select auth.uid()) then
    raise exception 'cannot_change_self' using errcode = 'P0001';
  end if;

  update public.profiles set role = p_role where id = p_user_id;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.admin_set_staff_role(uuid, public.user_role) from public, anon;
grant execute on function public.admin_set_staff_role(uuid, public.user_role) to authenticated;

-- Sets up a freshly created staff login. Only a profile that is still a customer can be onboarded,
-- so this cannot be used to rename or reset existing staff.
create function public.admin_onboard_staff(
  p_user_id uuid,
  p_full_name text,
  p_role public.user_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := nullif(btrim(p_full_name), '');
begin
  perform private.require_admin();
  if p_user_id = (select auth.uid()) then
    raise exception 'cannot_change_self' using errcode = 'P0001';
  end if;
  if p_role = 'customer' then
    raise exception 'invalid_role' using errcode = 'P0001';
  end if;
  if v_name is null then
    raise exception 'name_required' using errcode = 'P0001';
  end if;

  update public.profiles
  set role = p_role, full_name = v_name, must_change_password = true
  where id = p_user_id and role = 'customer';
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.admin_onboard_staff(uuid, text, public.user_role) from public, anon;
grant execute on function public.admin_onboard_staff(uuid, text, public.user_role) to authenticated;

create function public.clear_password_change_flag()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.profiles set must_change_password = false where id = (select auth.uid());
end;
$$;

revoke execute on function public.clear_password_change_flag() from public, anon;
grant execute on function public.clear_password_change_flag() to authenticated;

-- The app checks the pincode too, but the database is the last word. With no list configured,
-- orders are allowed, matching the app's "unconfigured" state.
create function private.check_order_pincode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pincodes jsonb;
  v_pincode text;
begin
  select value into v_pincodes from public.settings where key = 'delivery_pincodes';
  if v_pincodes is null or jsonb_typeof(v_pincodes) <> 'array' then
    return new;
  end if;

  select pincode into v_pincode from public.addresses where id = new.address_id;
  if v_pincode is null or not (v_pincodes ? v_pincode) then
    raise exception 'pincode_not_serviceable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function private.check_order_pincode() from public, anon, authenticated;

create trigger orders_check_pincode
  before insert on public.orders
  for each row execute function private.check_order_pincode();

-- Cancels through the state machine, then voids a COD payment that was never collected.
-- Online refunds are Phase 2.
create function public.cancel_order(p_order_id uuid, p_reason text)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  v_order := public.transition_order(p_order_id, 'cancelled', p_reason);

  update public.payments
  set status = 'failed'
  where order_id = p_order_id and method = 'cod' and status = 'pending';

  return v_order;
end;
$$;

revoke execute on function public.cancel_order(uuid, text) from public, anon;
grant execute on function public.cancel_order(uuid, text) to authenticated;

create index prescription_access_log_viewed_at_idx
  on public.prescription_access_log (viewed_at desc);
