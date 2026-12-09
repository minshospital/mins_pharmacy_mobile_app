-- Account deletion keeps orders but removes the customer's personal data. All data is fake.
begin;
select plan(11);
set client_min_messages = warning;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'done@example.test'),
  ('00000000-0000-0000-0000-0000000000d2', 'busy@example.test'),
  ('00000000-0000-0000-0000-0000000000d3', 'staff@example.test');
update public.profiles set full_name = 'Done Customer', phone = '+919000000011'
  where id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set role = 'pharmacist' where id = '00000000-0000-0000-0000-0000000000d3';

insert into public.addresses (id, customer_id, recipient_name, phone, line1, line2, city, state, pincode) values
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
   'Done Customer', '+919000000011', '1 Test St', 'Flat 2', 'Chennai', 'Tamil Nadu', '600001'),
  ('10000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2',
   'Busy Customer', '+919000000012', '2 Test St', null, 'Chennai', 'Tamil Nadu', '600001');
insert into public.orders (id, customer_id, address_id, client_request_id, status) values
  ('20000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1',
   '10000000-0000-0000-0000-0000000000d1', gen_random_uuid(), 'delivered'),
  ('20000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2',
   '10000000-0000-0000-0000-0000000000d2', gen_random_uuid(), 'packing');
insert into public.prescriptions (order_id, storage_path) values
  ('20000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1/o1/rx.jpg');
insert into public.push_tokens (token, user_id, platform) values
  ('ExponentPushToken[done-device]', '00000000-0000-0000-0000-0000000000d1', 'android');

select is(
  public.anonymise_customer('00000000-0000-0000-0000-0000000000d1'),
  array['00000000-0000-0000-0000-0000000000d1/o1/rx.jpg'],
  'returns the prescription image paths so they can be removed from storage');

select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'),
  null, 'the name is cleared');
select is((select phone from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'),
  null, 'the phone is cleared');
select is((select recipient_name || '|' || phone || '|' || line1 from public.addresses
  where id = '10000000-0000-0000-0000-0000000000d1'),
  'Deleted customer|0000000000|Removed', 'the address contact and lines are scrubbed');
select is((select count(*)::int from public.push_tokens
  where user_id = '00000000-0000-0000-0000-0000000000d1'), 0, 'device tokens are removed');
select is((select status::text from public.orders where id = '20000000-0000-0000-0000-0000000000d1'),
  'delivered', 'the order itself is kept');
select is((select count(*)::int from public.prescriptions
  where order_id = '20000000-0000-0000-0000-0000000000d1'), 1, 'the prescription row is kept for the audit log');

select is(public.anonymise_customer('00000000-0000-0000-0000-0000000000d1') is not null, true,
  'running it again is harmless');

select throws_ok($$select public.anonymise_customer('00000000-0000-0000-0000-0000000000d2')$$,
  'P0001', 'active_orders', 'an order still in progress blocks deletion');
select throws_ok($$select public.anonymise_customer('00000000-0000-0000-0000-0000000000d3')$$,
  'P0001', 'not_customer', 'a staff account cannot be anonymised');

set local role authenticated;
select throws_ok($$select public.anonymise_customer('00000000-0000-0000-0000-0000000000d1')$$,
  '42501', null, 'signed-in users cannot call it directly');

select * from finish();
rollback;
