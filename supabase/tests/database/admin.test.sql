-- Admin: staff roles, onboarding, password flag, delivery area trigger, cancellation.
-- All data below is fake.
begin;
select * from no_plan();
set client_min_messages = warning;

truncate public.profiles, public.medicines_cache, public.stock_cache, public.settings,
  public.pharmacy_sync_log, public.prescription_access_log cascade;
delete from auth.users;

create schema tests;
grant usage on schema tests to authenticated;

create function tests.as_user(p_uid uuid) returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$$;
grant execute on function tests.as_user(uuid) to authenticated;

create function tests.set_role(p_uid uuid, p_role public.user_role) returns text
language plpgsql
as $$
begin
  perform public.admin_set_staff_role(p_uid, p_role);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.set_role(uuid, public.user_role) to authenticated;

create function tests.onboard(p_uid uuid, p_name text, p_role public.user_role) returns text
language plpgsql
as $$
begin
  perform public.admin_onboard_staff(p_uid, p_name, p_role);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.onboard(uuid, text, public.user_role) to authenticated;

create function tests.cancel(p_order uuid, p_reason text) returns text
language plpgsql
as $$
begin
  perform public.cancel_order(p_order, p_reason);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.cancel(uuid, text) to authenticated;

create function tests.new_order(p_customer uuid, p_address uuid) returns text
language plpgsql
as $$
begin
  insert into public.orders (customer_id, address_id, client_request_id)
  values (p_customer, p_address, gen_random_uuid());
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;

-- a1 customer, a2 customer (to onboard), b1 pharmacist, c1 packer, d1 rider, e1 admin, e2 admin.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+919000000001'),
  ('00000000-0000-0000-0000-0000000000a2', '+919000000002'),
  ('00000000-0000-0000-0000-0000000000b1', '+919000000003'),
  ('00000000-0000-0000-0000-0000000000c1', '+919000000004'),
  ('00000000-0000-0000-0000-0000000000d1', '+919000000005'),
  ('00000000-0000-0000-0000-0000000000e1', '+919000000006'),
  ('00000000-0000-0000-0000-0000000000e2', '+919000000007');
update public.profiles set role = 'pharmacist' where id = '00000000-0000-0000-0000-0000000000b1';
update public.profiles set role = 'packer' where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set role = 'rider' where id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set role = 'admin'
  where id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2');

-- Role changes: only admins, never on themselves.
select tests.as_user('00000000-0000-0000-0000-0000000000e1');
select is(tests.set_role('00000000-0000-0000-0000-0000000000c1', 'rider'), 'ok',
  'admin can change another staff role');
select is(tests.set_role('00000000-0000-0000-0000-0000000000e1', 'customer'), 'cannot_change_self',
  'admin cannot change their own role');
select is(tests.set_role(gen_random_uuid(), 'rider'), 'user_not_found',
  'unknown user is refused');
reset role;
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000c1'),
  'rider', 'role change was saved');

select tests.as_user('00000000-0000-0000-0000-0000000000b1');
select is(tests.set_role('00000000-0000-0000-0000-0000000000a1', 'pharmacist'), 'forbidden',
  'pharmacist cannot change roles');
reset role;
select tests.as_user('00000000-0000-0000-0000-0000000000d1');
select is(tests.set_role('00000000-0000-0000-0000-0000000000a1', 'rider'), 'forbidden',
  'rider cannot change roles');
reset role;
select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(tests.set_role('00000000-0000-0000-0000-0000000000a1', 'admin'), 'forbidden',
  'customer cannot make themselves admin');
reset role;

-- Onboarding a new staff login.
select tests.as_user('00000000-0000-0000-0000-0000000000b1');
select is(tests.onboard('00000000-0000-0000-0000-0000000000a2', 'New Staff', 'packer'), 'forbidden',
  'pharmacist cannot onboard staff');
reset role;
select tests.as_user('00000000-0000-0000-0000-0000000000e1');
select is(tests.onboard('00000000-0000-0000-0000-0000000000a2', ' ', 'packer'), 'name_required',
  'onboarding needs a name');
select is(tests.onboard('00000000-0000-0000-0000-0000000000a2', 'New Staff', 'customer'), 'invalid_role',
  'onboarding needs a staff role');
select is(tests.onboard('00000000-0000-0000-0000-0000000000a2', 'New Staff', 'packer'), 'ok',
  'admin onboards a new staff login');
select is(tests.onboard('00000000-0000-0000-0000-0000000000b1', 'Renamed', 'admin'), 'user_not_found',
  'existing staff cannot be onboarded again');
reset role;
select is(
  (select row(role::text, full_name, must_change_password)::text from public.profiles
   where id = '00000000-0000-0000-0000-0000000000a2'),
  '(packer,"New Staff",t)', 'onboarded profile has role, name and the password flag');

-- Clearing the password flag touches only the caller's own row.
update public.profiles set must_change_password = true where id = '00000000-0000-0000-0000-0000000000b1';
select tests.as_user('00000000-0000-0000-0000-0000000000a2');
select lives_ok($$ select public.clear_password_change_flag() $$, 'staff can clear their own flag');
reset role;
select is((select must_change_password from public.profiles
  where id = '00000000-0000-0000-0000-0000000000a2'), false, 'own flag cleared');
select is((select must_change_password from public.profiles
  where id = '00000000-0000-0000-0000-0000000000b1'), true, 'other staff flag untouched');

-- Delivery area trigger.
insert into public.addresses (id, customer_id, recipient_name, phone, line1, city, state, pincode)
values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
   'Test A', '+919000000001', '1 Test St', 'Chennai', 'Tamil Nadu', '600001'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000a1',
   'Test A', '+919000000001', '2 Far Rd', 'Madurai', 'Tamil Nadu', '625001');

select is(tests.new_order('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000b'),
  'ok', 'orders allowed anywhere while no delivery area is set');
insert into public.settings (key, value) values ('delivery_pincodes', '["600001"]');
select is(tests.new_order('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a'),
  'ok', 'order inside the delivery area is allowed');
select is(tests.new_order('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000b'),
  'pincode_not_serviceable', 'order outside the delivery area is refused');

-- Cancellation voids an uncollected COD payment and records who cancelled.
insert into public.orders (id, customer_id, address_id, client_request_id, status) values
  ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'cod_confirmed'),
  ('20000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'packing');
insert into public.payments (order_id, method, status, amount_paise) values
  ('20000000-0000-0000-0000-00000000000c', 'cod', 'pending', 6000);

select tests.as_user('00000000-0000-0000-0000-0000000000b1');
select is(tests.cancel('20000000-0000-0000-0000-00000000000d', 'Out of stock'), 'forbidden_actor',
  'pharmacist cannot cancel a packing order');
reset role;
select tests.as_user('00000000-0000-0000-0000-0000000000e1');
select is(tests.cancel('20000000-0000-0000-0000-00000000000c', ' '), 'reason_required',
  'cancelling needs a reason');
select is(tests.cancel('20000000-0000-0000-0000-00000000000c', 'Customer asked'), 'ok',
  'admin cancels a COD order');
reset role;
select is((select status::text from public.orders where id = '20000000-0000-0000-0000-00000000000c'),
  'cancelled', 'order is cancelled');
select is((select status::text from public.payments where order_id = '20000000-0000-0000-0000-00000000000c'),
  'failed', 'pending COD payment is voided');
select is(
  (select actor_role || ':' || reason from public.order_events
   where order_id = '20000000-0000-0000-0000-00000000000c' and to_state = 'cancelled'),
  'admin:Customer asked', 'cancellation is recorded with actor and reason');

select * from finish();
rollback;
