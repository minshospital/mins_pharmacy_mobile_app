-- Customer review of a sent proforma: reject or request changes, with a reason.
-- All data below is fake.
begin;
select * from no_plan();
set client_min_messages = warning;

-- Start from empty tables so seed data or local try-out rows cannot change the results below.
-- The rollback at the end restores them.
truncate public.profiles, public.medicines_cache, public.stock_cache, public.settings,
  public.pharmacy_sync_log, public.prescription_access_log cascade;
delete from auth.users;

create schema tests;
grant usage on schema tests to authenticated;

-- Returns 'ok' or the error message, so each guard can be checked by its code.
create function tests.transition(p_order uuid, p_to public.order_state, p_reason text)
returns text
language plpgsql
as $$
begin
  perform public.transition_order(p_order, p_to, p_reason);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.transition(uuid, public.order_state, text) to authenticated;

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

insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '+919000000001'),
  ('00000000-0000-0000-0000-0000000000b1', '+919000000002');

insert into public.addresses (id, customer_id, recipient_name, phone, line1, city, state, pincode)
values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
   'Test A', '+919000000001', '1 Test St', 'Chennai', 'Tamil Nadu', '600001'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1',
   'Test B', '+919000000002', '2 Test St', 'Chennai', 'Tamil Nadu', '600001');

insert into public.orders (id, customer_id, address_id, client_request_id, status) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'proforma_sent'),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1',
   '10000000-0000-0000-0000-00000000000b', gen_random_uuid(), 'proforma_sent');

select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(tests.transition('20000000-0000-0000-0000-00000000000a', 'proforma_rejected', '  '),
  'reason_required', 'a customer must give a reason to reject a proforma');
select is(tests.transition('20000000-0000-0000-0000-00000000000b', 'proforma_rejected', 'No'),
  'forbidden_actor', 'a customer cannot reject another customer''s proforma');
select is(tests.transition('20000000-0000-0000-0000-00000000000a', 'proforma_rejected',
    'Changes requested: one strip only'),
  'ok', 'a customer can reject their own proforma with a reason');
select is(
  (select status::text from public.orders where id = '20000000-0000-0000-0000-00000000000a'),
  'proforma_rejected', 'the order is now proforma_rejected');
select is(
  (select reason from public.order_events
   where order_id = '20000000-0000-0000-0000-00000000000a' and to_state = 'proforma_rejected'),
  'Changes requested: one strip only', 'the reason is recorded for the pharmacist');
select is(
  (select actor_role from public.order_events
   where order_id = '20000000-0000-0000-0000-00000000000a' and to_state = 'proforma_rejected'),
  'customer', 'the customer is recorded as the actor');
select is(tests.transition('20000000-0000-0000-0000-00000000000a', 'approved', null),
  'invalid_transition', 'a rejected proforma cannot then be approved');
reset role;

select * from finish();
rollback;
