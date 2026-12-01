-- RLS tests: for each table, what every role can read and write.
-- Runs with `supabase test db`. All data below is fake.
begin;
select * from no_plan();
set client_min_messages = warning;

-- Start from empty tables so seed data or local try-out rows cannot change the counts below.
-- The rollback at the end restores them.
truncate public.profiles, public.medicines_cache, public.stock_cache, public.settings,
  public.pharmacy_sync_log, public.prescription_access_log cascade;
delete from auth.users;

create schema tests;
grant usage on schema tests to anon, authenticated;

-- Runs a statement as the current role. Returns 'ok:<rows>', 'denied' for privilege/RLS errors,
-- or 'error:<message>' for errors the transition function raises on purpose.
create function tests.try(p_sql text) returns text
language plpgsql
as $$
declare
  n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return 'ok:' || n;
exception
  when insufficient_privilege then
    return 'denied';
  when raise_exception then
    return 'error:' || sqlerrm;
end;
$$;
grant execute on function tests.try(text) to anon, authenticated;

create function tests.as_user(p_uid uuid) returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text,
    true
  );
  set local role authenticated;
end;
$$;
grant execute on function tests.as_user(uuid) to authenticated;

create function tests.as_anon() returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
end;
$$;

-- Users: customer A and B, pharmacist, packer, assigned rider, other rider, admin.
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
update public.profiles set role = 'rider' where id in (
  '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000f1';

insert into public.addresses (id, customer_id, recipient_name, phone, line1, city, state, pincode) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
   'Test A', '+919000000001', '1 Test St', 'Chennai', 'Tamil Nadu', '600001'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1',
   'Test B', '+919000000002', '2 Test St', 'Chennai', 'Tamil Nadu', '600002');

insert into public.orders (id, customer_id, address_id, client_request_id, assigned_rider_id) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), '00000000-0000-0000-0000-0000000000e1'),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1',
   '10000000-0000-0000-0000-00000000000b', gen_random_uuid(), null);

insert into public.prescriptions (id, order_id, storage_path) values
  ('30000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a',
   '00000000-0000-0000-0000-0000000000a1/o/a.jpg'),
  ('30000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b',
   '00000000-0000-0000-0000-0000000000b1/o/b.jpg');

insert into public.proformas (id, order_id, version, subtotal_paise, gst_included_paise,
  delivery_fee_paise, total_paise, created_by) values
  ('40000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 1, 1000, 100, 0, 1000,
   '00000000-0000-0000-0000-0000000000c1'),
  ('40000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 1, 2000, 200, 0, 2000,
   '00000000-0000-0000-0000-0000000000c1');

insert into public.proforma_lines (proforma_id, medicine_id, name, quantity, unit_price_paise,
  gst_rate_percent, in_stock) values
  ('40000000-0000-0000-0000-00000000000a', 'med-1', 'Test medicine', 1, 1000, 12, true),
  ('40000000-0000-0000-0000-00000000000b', 'med-1', 'Test medicine', 2, 1000, 12, true);

insert into public.invoices (order_id, invoice_number, invoice_date, lines, cgst_paise, sgst_paise,
  igst_paise, total_paise, matches_proforma) values
  ('20000000-0000-0000-0000-00000000000a', 'INV-TEST-1', now(), '[]', 50, 50, 0, 1000, true);

insert into public.payments (order_id, method, amount_paise) values
  ('20000000-0000-0000-0000-00000000000a', 'online', 1000);

insert into public.deliveries (order_id, rider_id, delivery_otp_hash) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000e1', 'hash');

insert into public.settings (key, value) values ('delivery_fee_paise', '3000')
  on conflict (key) do update set value = excluded.value;
insert into public.medicines_cache (id, name, mrp_paise, gst_rate_percent, schedule)
  values ('med-1', 'Test medicine', 1000, 12, 'OTC');
insert into public.stock_cache (medicine_id, batch, quantity, expiry)
  values ('med-1', 'B1', 10, '2027-06');
insert into public.pharmacy_sync_log (request_id, operation, status, duration_ms)
  values ('req-1', 'searchMedicines', 'ok', 120);
insert into public.prescription_access_log (prescription_id, viewer_id)
  values ('30000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1');

-- Every public table has RLS on.
select is(
  (select count(*)::int from pg_tables t
   where t.schemaname = 'public'
     and not (select c.relrowsecurity from pg_class c
              where c.oid = format('public.%I', t.tablename)::regclass)),
  0, 'RLS is enabled on every public table');

-- anon: nothing.
select tests.as_anon();
select is(tests.try('select 1 from public.orders'), 'denied', 'anon cannot read orders');
select is(tests.try('select 1 from public.profiles'), 'denied', 'anon cannot read profiles');
select is(tests.try('select 1 from public.prescriptions'), 'denied', 'anon cannot read prescriptions');
select is(tests.try('select 1 from public.settings'), 'denied', 'anon cannot read settings');
reset role;

-- Customer A.
select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(tests.try('select 1 from public.profiles'), 'ok:1', 'customer sees only own profile');
select is(tests.try('select 1 from public.orders'), 'ok:1', 'customer sees only own orders');
select is(tests.try('select 1 from public.addresses'), 'ok:1', 'customer sees only own addresses');
select is(tests.try('select 1 from public.prescriptions'), 'ok:1', 'customer sees only own prescriptions');
select is(tests.try('select 1 from public.proformas'), 'ok:1', 'customer sees only own proformas');
select is(tests.try('select 1 from public.proforma_lines'), 'ok:1', 'customer sees only own proforma lines');
select is(tests.try('select 1 from public.order_events'), 'ok:1', 'customer sees only own order events');
select is(tests.try('select 1 from public.invoices'), 'ok:1', 'customer sees own invoice');
select is(tests.try('select 1 from public.payments'), 'ok:1', 'customer sees own payment');
select is(tests.try('select 1 from public.deliveries'), 'ok:1', 'customer sees own delivery');
select is(tests.try('select delivery_otp_hash from public.deliveries'), 'denied', 'customer cannot read the delivery OTP hash');
select is(tests.try('select 1 from public.settings'), 'ok:1', 'customer reads settings');
select is(tests.try('select 1 from public.medicines_cache'), 'ok:0', 'customer sees no pharmacy cache');
select is(tests.try('select 1 from public.stock_cache'), 'ok:0', 'customer sees no stock cache');
select is(tests.try('select 1 from public.pharmacy_sync_log'), 'ok:0', 'customer sees no sync log');
select is(tests.try('select 1 from public.prescription_access_log'), 'ok:0', 'customer sees no access log');
select is(tests.try($$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1'$$),
  'denied', 'customer cannot change own role');
select is(tests.try($$update public.profiles set full_name = 'Renamed' where id = '00000000-0000-0000-0000-0000000000a1'$$),
  'ok:1', 'customer can rename self');
select is(tests.try($$update public.orders set status = 'paid' where id = '20000000-0000-0000-0000-00000000000a'$$),
  'denied', 'customer cannot set order status directly');
select is(tests.try($$insert into public.orders (customer_id, address_id, client_request_id)
  values ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', gen_random_uuid())$$),
  'denied', 'customer cannot create an order for someone else');
select is(tests.try($$insert into public.orders (customer_id, address_id, client_request_id)
  values ('00000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', gen_random_uuid())$$),
  'ok:1', 'customer can create own order');
select is(tests.try($$insert into public.prescriptions (order_id, storage_path)
  values ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000a1/x.jpg')$$),
  'denied', 'customer cannot add a prescription to another customer''s order');
select is(tests.try($$insert into public.proformas (order_id, version, subtotal_paise, gst_included_paise,
  delivery_fee_paise, total_paise, created_by)
  values ('20000000-0000-0000-0000-00000000000a', 2, 1, 0, 0, 1, '00000000-0000-0000-0000-0000000000a1')$$),
  'denied', 'customer cannot write proformas');
select is(tests.try($$insert into public.invoices (order_id, invoice_number, invoice_date, lines,
  cgst_paise, sgst_paise, igst_paise, total_paise, matches_proforma)
  values ('20000000-0000-0000-0000-00000000000a', 'X', now(), '[]', 0, 0, 0, 0, true)$$),
  'denied', 'customer cannot write invoices');
select is(tests.try($$insert into public.payments (order_id, method, amount_paise)
  values ('20000000-0000-0000-0000-00000000000a', 'cod', 1)$$),
  'denied', 'customer cannot write payments');
select is(tests.try($$update public.deliveries set cod_collected_paise = 1$$),
  'denied', 'customer cannot write deliveries');
select is(tests.try($$insert into public.settings (key, value) values ('x', '1')$$),
  'denied', 'customer cannot write settings');
select is(tests.try($$insert into public.order_events (order_id, to_state, actor_role)
  values ('20000000-0000-0000-0000-00000000000a', 'paid', 'customer')$$),
  'denied', 'customer cannot write order events');
select is(tests.try($$select public.log_prescription_view('30000000-0000-0000-0000-00000000000a')$$),
  'denied', 'customer cannot use the staff prescription view function');
reset role;

-- Customer B cannot see customer A's data.
select tests.as_user('00000000-0000-0000-0000-0000000000b1');
select is(tests.try($$select 1 from public.orders where id = '20000000-0000-0000-0000-00000000000a'$$),
  'ok:0', 'customer B cannot see customer A''s order');
select is(tests.try('select 1 from public.invoices'), 'ok:0', 'customer B sees no invoice of A');
select is(tests.try('select 1 from public.payments'), 'ok:0', 'customer B sees no payment of A');
select is(tests.try('select 1 from public.deliveries'), 'ok:0', 'customer B sees no delivery of A');
select is(tests.try($$update public.addresses set city = 'X' where id = '10000000-0000-0000-0000-00000000000a'$$),
  'ok:0', 'customer B cannot edit customer A''s address');
reset role;

-- Pharmacist.
select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.try('select 1 from public.profiles'), 'ok:7', 'pharmacist reads all profiles');
select is(tests.try('select 1 from public.orders'), 'ok:3', 'pharmacist reads all orders');
select is(tests.try('select 1 from public.addresses'), 'ok:2', 'pharmacist reads order addresses');
select is(tests.try('select 1 from public.prescriptions'), 'ok:2', 'pharmacist reads prescriptions');
select is(tests.try('select 1 from public.proformas'), 'ok:2', 'pharmacist reads proformas');
select is(tests.try('select 1 from public.order_events'), 'ok:3', 'pharmacist reads order events');
select is(tests.try('select 1 from public.invoices'), 'ok:1', 'pharmacist reads invoices');
select is(tests.try('select 1 from public.payments'), 'ok:0', 'pharmacist does not read payments');
select is(tests.try('select 1 from public.deliveries'), 'ok:1', 'pharmacist reads deliveries');
select is(tests.try('select 1 from public.medicines_cache'), 'ok:1', 'pharmacist reads medicine cache');
select is(tests.try('select 1 from public.stock_cache'), 'ok:1', 'pharmacist reads stock cache');
select is(tests.try('select 1 from public.pharmacy_sync_log'), 'ok:1', 'pharmacist reads sync log');
select is(tests.try('select 1 from public.prescription_access_log'), 'ok:0', 'pharmacist cannot read the access log');
select is(tests.try($$insert into public.proformas (order_id, version, subtotal_paise, gst_included_paise,
  delivery_fee_paise, total_paise, created_by)
  values ('20000000-0000-0000-0000-00000000000a', 2, 1, 0, 0, 1, '00000000-0000-0000-0000-0000000000c1')$$),
  'ok:1', 'pharmacist can write a proforma');
select is(tests.try($$update public.proformas set total_paise = 1$$),
  'denied', 'proformas cannot be edited');
select is(tests.try($$update public.orders set assigned_rider_id = '00000000-0000-0000-0000-0000000000e2'
  where id = '20000000-0000-0000-0000-00000000000b'$$),
  'denied', 'pharmacist cannot set a rider directly (assign_rider does it)');
select is(tests.try($$update public.orders set status = 'paid' where id = '20000000-0000-0000-0000-00000000000b'$$),
  'denied', 'pharmacist cannot set status directly');
select is(tests.try($$insert into public.settings (key, value) values ('x', '1')$$),
  'denied', 'pharmacist cannot write settings');
select is(tests.try($$insert into public.medicines_cache (id, name, mrp_paise, gst_rate_percent, schedule)
  values ('m2', 'x', 1, 5, 'OTC')$$),
  'denied', 'pharmacist cannot write the medicine cache');
select is(tests.try($$select public.log_prescription_view('30000000-0000-0000-0000-00000000000a')$$),
  'ok:1', 'pharmacist can open a prescription through the logging function');
reset role;

select is((select count(*)::int from public.prescription_access_log), 2,
  'opening a prescription wrote an access log row');

-- Packer.
select tests.as_user('00000000-0000-0000-0000-0000000000d1');
select is(tests.try('select 1 from public.orders'), 'ok:3', 'packer reads orders');
select is(tests.try('select 1 from public.prescriptions'), 'ok:0', 'packer cannot read prescriptions');
select is(tests.try('select 1 from public.invoices'), 'ok:1', 'packer reads invoices');
select is(tests.try('select 1 from public.stock_cache'), 'ok:1', 'packer reads stock cache');
select is(tests.try('select 1 from public.pharmacy_sync_log'), 'ok:0', 'packer cannot read the sync log');
select is(tests.try('select 1 from public.payments'), 'ok:0', 'packer cannot read payments');
select is(tests.try($$update public.orders set assigned_rider_id = null$$),
  'denied', 'packer cannot assign riders');
select is(tests.try($$insert into public.proformas (order_id, version, subtotal_paise, gst_included_paise,
  delivery_fee_paise, total_paise, created_by)
  values ('20000000-0000-0000-0000-00000000000a', 3, 1, 0, 0, 1, '00000000-0000-0000-0000-0000000000d1')$$),
  'denied', 'packer cannot write proformas');
reset role;

-- Assigned rider.
select tests.as_user('00000000-0000-0000-0000-0000000000e1');
select is(tests.try('select 1 from public.orders'), 'ok:1', 'rider sees only assigned orders');
select is(tests.try('select 1 from public.addresses'), 'ok:1', 'rider sees the address of an assigned order');
select is(tests.try('select 1 from public.prescriptions'), 'ok:0', 'rider cannot read prescriptions');
select is(tests.try('select 1 from public.invoices'), 'ok:0', 'rider cannot read invoices');
select is(tests.try('select 1 from public.deliveries'), 'ok:1', 'rider reads own delivery');
select is(tests.try('select delivery_otp_hash from public.deliveries'), 'denied', 'rider cannot read the OTP hash');
select is(tests.try('select 1 from public.medicines_cache'), 'ok:0', 'rider cannot read the medicine cache');
select is(tests.try($$update public.deliveries set delivered_at = now()$$),
  'denied', 'rider cannot write deliveries directly');
select is(tests.try($$update public.orders set assigned_rider_id = null$$),
  'denied', 'rider cannot reassign orders');
reset role;

-- Another rider sees nothing of order A.
select tests.as_user('00000000-0000-0000-0000-0000000000e2');
select is(tests.try($$select 1 from public.orders where id = '20000000-0000-0000-0000-00000000000a'$$),
  'ok:0', 'unassigned rider cannot see the order');
select is(tests.try('select 1 from public.deliveries'), 'ok:0', 'unassigned rider sees no deliveries');
reset role;

-- Admin.
select tests.as_user('00000000-0000-0000-0000-0000000000f1');
select is(tests.try('select 1 from public.orders'), 'ok:3', 'admin reads all orders');
select is(tests.try('select 1 from public.prescriptions'), 'ok:2', 'admin reads prescriptions');
select is(tests.try('select 1 from public.payments'), 'ok:1', 'admin reads payments');
select is(tests.try('select 1 from public.prescription_access_log'), 'ok:2', 'admin reads the access log');
select is(tests.try('select 1 from public.pharmacy_sync_log'), 'ok:1', 'admin reads the sync log');
select is(tests.try($$insert into public.settings (key, value) values ('licence_no', '"TEST-123"')$$),
  'ok:1', 'admin can write settings');
select is(tests.try($$delete from public.prescription_access_log$$),
  'denied', 'nobody can delete access log rows');
select is(tests.try($$update public.orders set status = 'paid'$$),
  'denied', 'admin cannot set status directly');
reset role;

-- The guarded transition function.
update public.orders set status = 'proforma_sent' where id = '20000000-0000-0000-0000-00000000000a';
update public.orders set status = 'approved' where id = '20000000-0000-0000-0000-00000000000b';

select tests.as_anon();
select is(tests.try($$select public.transition_order('20000000-0000-0000-0000-00000000000a', 'approved')$$),
  'denied', 'anon cannot transition orders');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000b1');
select is(tests.try($$select public.transition_order('20000000-0000-0000-0000-00000000000a', 'approved')$$),
  'denied', 'another customer cannot approve someone else''s proforma');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(tests.try($$select public.transition_order('20000000-0000-0000-0000-00000000000a', 'approved')$$),
  'ok:1', 'customer can approve own proforma');
reset role;

select is((select count(*)::int from public.order_events
  where order_id = '20000000-0000-0000-0000-00000000000a' and to_state = 'approved'
    and actor_role = 'customer'), 1, 'the transition wrote an order_events row');

select tests.as_user('00000000-0000-0000-0000-0000000000f1');
select is(tests.try($$select public.transition_order('20000000-0000-0000-0000-00000000000b', 'invoice_created')$$),
  'denied', 'admin cannot invoice an order, only the pharmacist can');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.try($$select public.transition_order('20000000-0000-0000-0000-00000000000b', 'invoice_created')$$),
  'ok:1', 'pharmacist can invoice an approved order');
select is(tests.try($$select public.transition_order('20000000-0000-0000-0000-00000000000b', 'approved')$$),
  'error:invalid_transition', 'an invoiced order cannot go back to approved');
reset role;

update public.orders set status = 'under_review' where id = '20000000-0000-0000-0000-00000000000b';
select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.try($$select public.transition_order('20000000-0000-0000-0000-00000000000b', 'rejected')$$),
  'error:reason_required', 'rejecting needs a reason');
select is(tests.try($$select public.transition_order('20000000-0000-0000-0000-00000000000b', 'rejected', 'Photo unreadable')$$),
  'ok:1', 'rejecting with a reason works');
reset role;

-- The database copy of the rules must list every shared state.
select is((select count(*)::int from private.order_transitions), 30, 'the transition table has 30 rules');

select * from finish();
rollback;
