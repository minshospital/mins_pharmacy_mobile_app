-- Push tokens, the notification outbox and its claim function. All data below is fake.
begin;
select * from no_plan();
set client_min_messages = warning;

truncate public.profiles, public.medicines_cache, public.stock_cache, public.settings,
  public.pharmacy_sync_log, public.prescription_access_log cascade;
delete from auth.users;

create schema tests;
grant usage on schema tests to authenticated, service_role;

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

create function tests.register(p_token text, p_platform text) returns text
language plpgsql
as $$
begin
  perform public.register_push_token(p_token, p_platform);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.register(text, text) to authenticated;

create function tests.try_sql(p_sql text) returns text
language plpgsql
as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.try_sql(text) to authenticated, service_role;

insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+919000000001'),
  ('00000000-0000-0000-0000-0000000000b1', '+919000000002'),
  ('00000000-0000-0000-0000-0000000000c1', '+919000000003');
update public.profiles set role = 'pharmacist' where id = '00000000-0000-0000-0000-0000000000c1';

insert into public.addresses (id, customer_id, recipient_name, phone, line1, city, state, pincode)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
  'Test A', '+919000000001', '1 Test St', 'Chennai', 'Tamil Nadu', '600001');
insert into public.orders (id, customer_id, address_id, client_request_id, status) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'invoice_created');

-- ---------- Tokens ----------

select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(tests.register('ExponentPushToken[device-1]', 'android'), 'ok',
  'a customer can register a device');
select is(tests.register('ExponentPushToken[device-1]', 'android'), 'ok',
  'registering the same device again is harmless');
select is(tests.register('', 'android'), 'invalid_push_token', 'an empty token is rejected');
select is(tests.register('ExponentPushToken[x]', 'windows'), 'invalid_push_token',
  'an unknown platform is rejected');
select isnt(tests.try_sql($$insert into public.push_tokens (token, user_id, platform)
    values ('direct', '00000000-0000-0000-0000-0000000000a1', 'android')$$), 'ok',
  'tokens cannot be inserted directly');
select is((select count(*)::int from public.push_tokens), 1, 'a customer sees their own device');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.push_tokens), 0,
  'another customer cannot see the device');
delete from public.push_tokens where token = 'ExponentPushToken[device-1]';
select is(tests.register('ExponentPushToken[device-1]', 'ios'), 'ok',
  'a device that signs in to another account moves to it');
select is((select count(*)::int from public.push_tokens), 1, 'the new owner sees the device');
reset role;

select is(
  (select user_id from public.push_tokens where token = 'ExponentPushToken[device-1]'),
  '00000000-0000-0000-0000-0000000000b1'::uuid, 'the device now belongs to the new account');

select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.push_tokens), 0,
  'the old owner no longer sees the moved device');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.register('ExponentPushToken[staff]', 'android'), 'forbidden_actor',
  'staff do not register for customer notifications');
select is((select count(*)::int from public.push_tokens), 0, 'staff cannot see customer devices');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000b1');
delete from public.push_tokens where token = 'ExponentPushToken[device-1]';
select is((select count(*)::int from public.push_tokens), 0, 'a customer can remove their device');
reset role;

-- ---------- Outbox ----------

select is(
  (select count(*)::int from public.notification_outbox),
  0, 'placing an order queues no notification');

insert into public.order_events (id, order_id, from_state, to_state, actor_role) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a',
   'invoice_created', 'payment_pending', 'pharmacist'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a',
   'prescription_submitted', 'under_review', 'pharmacist');

select is(
  (select count(*)::int from public.notification_outbox),
  1, 'only the customer-facing change is queued');
select is(
  (select customer_id from public.notification_outbox
   where event_id = '30000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000a1'::uuid, 'the notification is addressed to the customer');

select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select isnt(tests.try_sql('select 1 from public.notification_outbox'), 'ok',
  'customers cannot read the outbox');
select isnt(tests.try_sql('select public.claim_notifications(10)'), 'ok',
  'customers cannot claim notifications');
reset role;

set local role service_role;
select is(
  (select count(*)::int from public.claim_notifications(10)),
  1, 'the dispatcher claims the due notification');
select is(
  (select count(*)::int from public.claim_notifications(10)),
  0, 'a claimed notification is not handed out twice');
reset role;

select is(
  (select status || ':' || attempts from public.notification_outbox),
  'sending:1', 'the claim marks the row and counts the attempt');

update public.notification_outbox set claimed_at = now() - interval '6 minutes';
set local role service_role;
select is(
  (select count(*)::int from public.claim_notifications(10)),
  1, 'a notification stuck from a crashed run is claimed again');
reset role;

select is(
  (select count(*)::int from cron.job where jobname = 'dispatch-notifications'),
  1, 'the dispatch job is scheduled');

select * from finish();
rollback;
