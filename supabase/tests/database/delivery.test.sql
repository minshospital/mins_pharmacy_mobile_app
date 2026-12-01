-- Delivery: packing, rider assignment, dispatch, OTP handover, COD reconciliation.
-- All data below is fake.
begin;
select * from no_plan();
set client_min_messages = warning;

truncate public.profiles, public.medicines_cache, public.stock_cache, public.settings,
  public.pharmacy_sync_log, public.prescription_access_log cascade;
delete from auth.users;

create schema tests;
grant usage on schema tests to authenticated;

-- Runs a statement and returns 'ok:<rows>' or the error message.
create function tests.run(p_sql text) returns text
language plpgsql
as $$
declare
  n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return 'ok:' || n;
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.run(text) to authenticated;

create function tests.confirm(p_order uuid, p_code text, p_cash bigint) returns text
language plpgsql
as $$
begin
  return public.confirm_delivery(p_order, p_code, p_cash);
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.confirm(uuid, text, bigint) to authenticated;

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

-- a1 customer, b1 other customer, c1 pharmacist, d1 packer, e1 rider, e2 other rider, f1 admin.
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+919000000001'),
  ('00000000-0000-0000-0000-0000000000b1', '+919000000002'),
  ('00000000-0000-0000-0000-0000000000c1', '+919000000003'),
  ('00000000-0000-0000-0000-0000000000d1', '+919000000004'),
  ('00000000-0000-0000-0000-0000000000e1', '+919000000005'),
  ('00000000-0000-0000-0000-0000000000e2', '+919000000006'),
  ('00000000-0000-0000-0000-0000000000f1', '+919000000007');
update public.profiles set role = 'pharmacist' where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set role = 'packer' where id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set role = 'rider', full_name = 'Rider One'
  where id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set role = 'rider', full_name = 'Rider Two'
  where id = '00000000-0000-0000-0000-0000000000e2';
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000f1';

insert into public.addresses (id, customer_id, recipient_name, phone, line1, city, state, pincode)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
  'Test A', '+919000000001', '1 Test St', 'Chennai', 'Tamil Nadu', '600001');

insert into public.orders (id, customer_id, address_id, client_request_id, status) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'cod_confirmed');

insert into public.payments (order_id, method, status, amount_paise) values
  ('20000000-0000-0000-0000-00000000000a', 'cod', 'pending', 12500);

-- Packing.
select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(tests.run($$select public.start_packing('20000000-0000-0000-0000-00000000000a')$$),
  'forbidden_actor', 'customer cannot start packing');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000d1');
select is(tests.run($$select public.start_packing('20000000-0000-0000-0000-00000000000a')$$),
  'ok:1', 'packer starts packing');
select is(tests.run($$select public.assign_rider('20000000-0000-0000-0000-00000000000a',
  '00000000-0000-0000-0000-0000000000e1')$$), 'forbidden_actor', 'packer cannot assign a rider');
select is(tests.run($$select public.dispatch_order('20000000-0000-0000-0000-00000000000a')$$),
  'rider_not_assigned', 'cannot dispatch without a rider');
reset role;

-- Assignment.
select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.run($$select public.assign_rider('20000000-0000-0000-0000-00000000000a',
  '00000000-0000-0000-0000-0000000000d1')$$), 'not_a_rider', 'only riders can be assigned');
select is(tests.run($$select public.assign_rider('20000000-0000-0000-0000-00000000000a',
  '00000000-0000-0000-0000-0000000000e1')$$), 'ok:1', 'pharmacist assigns a rider');
select is(tests.run('select 1 from public.list_riders()'), 'ok:2', 'pharmacist lists riders');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000d1');
select is(tests.run('select 1 from public.list_riders()'), 'ok:0', 'packer gets no rider list');
reset role;

-- Dispatch.
select tests.as_user('00000000-0000-0000-0000-0000000000e2');
select is(tests.run($$select public.dispatch_order('20000000-0000-0000-0000-00000000000a')$$),
  'forbidden_actor', 'unassigned rider cannot dispatch');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000d1');
select is(tests.run($$select public.dispatch_order('20000000-0000-0000-0000-00000000000a')$$),
  'ok:1', 'packer dispatches');
select is(tests.run('select 1 from public.delivery_otp_codes'), 'ok:0', 'packer cannot read the code');
reset role;

select is((select count(*)::int from public.delivery_otp_codes), 1, 'a delivery code exists');
select ok((select delivery_otp_hash is not null from public.deliveries
  where order_id = '20000000-0000-0000-0000-00000000000a'), 'the code hash is stored');

select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(tests.run('select 1 from public.delivery_otp_codes'), 'ok:1', 'customer reads own code');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000b1');
select is(tests.run('select 1 from public.delivery_otp_codes'), 'ok:0', 'other customer cannot');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000e1');
select is(tests.run('select 1 from public.delivery_otp_codes'), 'ok:0', 'rider cannot read the code');
select is(public.cod_amount_due('20000000-0000-0000-0000-00000000000a'), 12500::bigint,
  'rider sees the cash to collect');
select is(tests.run($$select public.transition_order('20000000-0000-0000-0000-00000000000a', 'delivered')$$),
  'otp_required', 'rider cannot mark delivered without the code');
reset role;

-- Handover. Wrong codes count; the right code with the wrong cash amount is refused.
create temporary table the_code on commit drop as
  select code from public.delivery_otp_codes where order_id = '20000000-0000-0000-0000-00000000000a';
grant select on the_code to authenticated;
create temporary table wrong_code on commit drop as
  select lpad(((code::int + 1) % 10000)::text, 4, '0') as code from the_code;
grant select on wrong_code to authenticated;

select tests.as_user('00000000-0000-0000-0000-0000000000e2');
select is(tests.confirm('20000000-0000-0000-0000-00000000000a', (select code from the_code), 12500),
  'forbidden_actor', 'unassigned rider cannot confirm');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000e1');
select is(tests.confirm('20000000-0000-0000-0000-00000000000a', (select code from wrong_code), 12500),
  'wrong_code', 'wrong code is refused');
select is(tests.confirm('20000000-0000-0000-0000-00000000000a', (select code from the_code), 100),
  'cod_amount_mismatch', 'wrong cash amount is refused');
select is(tests.confirm('20000000-0000-0000-0000-00000000000a', (select code from the_code), 12500),
  'delivered', 'right code and cash deliver the order');
reset role;

select is((select status::text from public.orders where id = '20000000-0000-0000-0000-00000000000a'),
  'delivered', 'order is delivered');
select is((select otp_attempts from public.deliveries
  where order_id = '20000000-0000-0000-0000-00000000000a'), 1, 'the wrong attempt was counted');
select is((select cod_collected_paise from public.deliveries
  where order_id = '20000000-0000-0000-0000-00000000000a'), 12500::bigint, 'cash recorded');
select is((select status::text from public.payments
  where order_id = '20000000-0000-0000-0000-00000000000a'), 'succeeded', 'COD payment settled');
select is((select count(*)::int from public.delivery_otp_codes), 0, 'code removed after delivery');

-- Lockout after five wrong codes.
insert into public.orders (id, customer_id, address_id, client_request_id, status, assigned_rider_id)
values ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000a1',
  '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'packing',
  '00000000-0000-0000-0000-0000000000e1');

select tests.as_user('00000000-0000-0000-0000-0000000000e1');
select is(tests.run($$select public.dispatch_order('20000000-0000-0000-0000-00000000000b')$$),
  'ok:1', 'assigned rider dispatches');
reset role;

create temporary table code_b on commit drop as
  select code, lpad(((code::int + 1) % 10000)::text, 4, '0') as wrong
  from public.delivery_otp_codes where order_id = '20000000-0000-0000-0000-00000000000b';
grant select on code_b to authenticated;

select tests.as_user('00000000-0000-0000-0000-0000000000e1');
select is(tests.confirm('20000000-0000-0000-0000-00000000000b', (select wrong from code_b), 0),
  'wrong_code', 'attempt 1');
select ok(tests.confirm('20000000-0000-0000-0000-00000000000b', (select wrong from code_b), 0) = 'wrong_code', 'another wrong attempt');
select ok(tests.confirm('20000000-0000-0000-0000-00000000000b', (select wrong from code_b), 0) = 'wrong_code', 'another wrong attempt');
select ok(tests.confirm('20000000-0000-0000-0000-00000000000b', (select wrong from code_b), 0) = 'wrong_code', 'another wrong attempt');
select is(tests.confirm('20000000-0000-0000-0000-00000000000b', (select wrong from code_b), 0),
  'locked', 'fifth wrong code locks');
select is(tests.confirm('20000000-0000-0000-0000-00000000000b', (select code from code_b), 0),
  'locked', 'right code no longer works once locked');
select is(tests.run($$select public.mark_delivery_failed('20000000-0000-0000-0000-00000000000b', '')$$),
  'reason_required', 'failure needs a reason');
select is(tests.run($$select public.mark_delivery_failed('20000000-0000-0000-0000-00000000000b',
  'Customer not home')$$), 'ok:1', 'rider marks the delivery failed');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.run($$select public.dispatch_order('20000000-0000-0000-0000-00000000000b')$$),
  'ok:1', 'pharmacist re-dispatches after a failure');
reset role;
select is((select otp_attempts from public.deliveries
  where order_id = '20000000-0000-0000-0000-00000000000b'), 0, 're-dispatch resets attempts');

-- Reconciliation.
select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.run($$select * from public.cod_reconciliation(current_date - 1, current_date + 1)$$),
  'forbidden', 'pharmacist cannot see reconciliation');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000f1');
select is((select collected_paise from public.cod_reconciliation(current_date - 1, current_date + 1)),
  12500::bigint, 'admin sees the collected cash');
select is(public.record_cod_handover('00000000-0000-0000-0000-0000000000e1',
  (now() at time zone 'Asia/Kolkata')::date), 12500::bigint, 'admin records the handover');
select is((select handed_in_paise from public.cod_reconciliation(current_date - 1, current_date + 1)),
  12500::bigint, 'handover shows in reconciliation');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000e1');
select is(tests.run('select 1 from public.cod_handovers'), 'ok:1', 'rider sees own handover');
reset role;
select tests.as_user('00000000-0000-0000-0000-0000000000e2');
select is(tests.run('select 1 from public.cod_handovers'), 'ok:0', 'other rider does not');
reset role;

select * from finish();
rollback;
