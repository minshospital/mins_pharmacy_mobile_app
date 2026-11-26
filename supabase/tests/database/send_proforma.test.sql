-- send_proforma: pricing from the cache, totals, guards and the order transition.
-- Totals use the same fixture as calculateProforma in packages/shared/src/proforma.test.ts.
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
create function tests.send(p_order uuid, p_lines jsonb) returns text
language plpgsql
as $$
begin
  perform public.send_proforma(p_order, p_lines);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.send(uuid, jsonb) to authenticated;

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
  ('00000000-0000-0000-0000-0000000000c1', '+919000000003'),
  ('00000000-0000-0000-0000-0000000000f1', '+919000000007');
update public.profiles set role = 'pharmacist' where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000f1';

insert into public.addresses (id, customer_id, recipient_name, phone, line1, city, state, pincode)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
  'Test A', '+919000000001', '1 Test St', 'Chennai', 'Tamil Nadu', '600001');

insert into public.orders (id, customer_id, address_id, client_request_id, status) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'under_review'),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'prescription_submitted');

insert into public.settings (key, value) values ('delivery_fee_paise', '3000')
  on conflict (key) do update set value = excluded.value;
insert into public.medicines_cache (id, name, mrp_paise, gst_rate_percent, schedule) values
  ('med-a', 'Test A 500', 5600, 12, 'OTC'),
  ('med-b', 'Test B 10', 10000, 5, 'H'),
  ('med-x', 'Test X', 2000, 12, 'X'),
  ('med-old', 'Test Expired', 1000, 12, 'OTC');
insert into public.stock_cache (medicine_id, batch, quantity, expiry) values
  ('med-a', 'A1', 10, '2099-01'),
  ('med-b', 'B1', 0, '2099-01'),
  ('med-x', 'X1', 50, '2099-01'),
  ('med-old', 'O1', 100, '2000-01');

-- Guards.
select tests.as_user('00000000-0000-0000-0000-0000000000f1');
select is(tests.send('20000000-0000-0000-0000-00000000000a', '[{"medicine_id":"med-a","quantity":1}]'),
  'forbidden_actor', 'an admin cannot send a proforma');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(tests.send('20000000-0000-0000-0000-00000000000a', '[{"medicine_id":"med-a","quantity":1}]'),
  'forbidden_actor', 'a customer cannot send a proforma');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.send('20000000-0000-0000-0000-00000000000b', '[{"medicine_id":"med-a","quantity":1}]'),
  'invalid_transition', 'an order not under review cannot get a proforma');
select is(tests.send('20000000-0000-0000-0000-00000000000a', '[]'),
  'invalid_lines', 'an empty proforma is refused');
select is(tests.send('20000000-0000-0000-0000-00000000000a', '[{"medicine_id":"med-a","quantity":0}]'),
  'invalid_lines', 'a zero quantity is refused');
select is(tests.send('20000000-0000-0000-0000-00000000000a',
  '[{"medicine_id":"med-a","quantity":1},{"medicine_id":"med-a","quantity":2}]'),
  'duplicate_medicine', 'the same medicine twice is refused');
select is(tests.send('20000000-0000-0000-0000-00000000000a', '[{"medicine_id":"nope","quantity":1}]'),
  'medicine_not_found', 'an unknown medicine is refused');
select is(tests.send('20000000-0000-0000-0000-00000000000a',
  '[{"medicine_id":"med-a","quantity":1},{"medicine_id":"med-x","quantity":1}]'),
  'schedule_x_blocked', 'Schedule X is blocked');
select is(tests.send('20000000-0000-0000-0000-00000000000a', '[{"medicine_id":"med-old","quantity":1}]'),
  'no_items_in_stock', 'expired batches do not count as stock');
select is(tests.send('20000000-0000-0000-0000-00000000000a',
  '[{"medicine_id":"med-a","quantity":11}]'),
  'no_items_in_stock', 'asking for more than the stock is out of stock');
reset role;

select is((select count(*)::int from public.proformas), 0, 'refused attempts leave no proforma behind');

-- Success: the price in the request is ignored; the cache price is used.
select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.send('20000000-0000-0000-0000-00000000000a',
  '[{"medicine_id":"med-a","quantity":2,"unit_price_paise":1},
    {"medicine_id":"med-b","quantity":1,"substitute_for":"  Brand B  "}]'),
  'ok', 'a pharmacist sends a proforma');
reset role;

select results_eq(
  $$select version, subtotal_paise, gst_included_paise, delivery_fee_paise, total_paise
    from public.proformas where order_id = '20000000-0000-0000-0000-00000000000a'$$,
  $$values (1, 11200::bigint, 1200::bigint, 3000::bigint, 14200::bigint)$$,
  'totals match calculateProforma: out-of-stock not charged, GST extracted from MRP');

select results_eq(
  $$select medicine_id, unit_price_paise, in_stock, substitute_for
    from public.proforma_lines order by medicine_id$$,
  $$values ('med-a', 5600::bigint, true, null::text), ('med-b', 10000::bigint, false, 'Brand B')$$,
  'lines carry cache prices and stock flags');

select is((select status::text from public.orders where id = '20000000-0000-0000-0000-00000000000a'),
  'proforma_sent', 'the order moved to proforma_sent');
select is((select count(*)::int from public.order_events
  where order_id = '20000000-0000-0000-0000-00000000000a' and to_state = 'proforma_sent'
    and actor_role = 'pharmacist'), 1, 'the transition wrote an order event');

select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.send('20000000-0000-0000-0000-00000000000a', '[{"medicine_id":"med-a","quantity":1}]'),
  'invalid_transition', 'a sent proforma cannot be sent again');
reset role;

-- After the customer rejects and review restarts, the next proforma is version 2.
update public.orders set status = 'under_review' where id = '20000000-0000-0000-0000-00000000000a';
select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.send('20000000-0000-0000-0000-00000000000a', '[{"medicine_id":"med-a","quantity":1}]'),
  'ok', 'a revised proforma can be sent');
reset role;
select is((select max(version) from public.proformas
  where order_id = '20000000-0000-0000-0000-00000000000a'), 2, 'the revision is version 2');

select * from finish();
rollback;
