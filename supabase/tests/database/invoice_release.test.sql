-- Invoice step after linking: manual PDF upload, release for payment, customer PDF access.
-- All data below is fake.
begin;
select * from no_plan();
set client_min_messages = warning;

-- Start from empty tables so seed data or local try-out rows cannot change the results below.
-- The rollback at the end restores them.
truncate public.profiles, public.medicines_cache, public.stock_cache, public.settings,
  public.pharmacy_sync_log, public.prescription_access_log cascade;
-- Newer storage versions block direct deletes unless this transaction-local flag is set.
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'invoices';
delete from auth.users;

create schema tests;
grant usage on schema tests to authenticated;

-- Each helper returns 'ok' or the error message, so every guard can be checked by its code.
create function tests.release(p_order uuid, p_ack boolean) returns text
language plpgsql
as $$
begin
  perform public.release_invoice_for_payment(p_order, p_ack);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.release(uuid, boolean) to authenticated;

create function tests.attach(p_order uuid, p_path text) returns text
language plpgsql
as $$
begin
  perform public.attach_invoice_pdf(p_order, p_path);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.attach(uuid, text) to authenticated;

create function tests.upload(p_name text) returns text
language plpgsql
as $$
begin
  insert into storage.objects (bucket_id, name) values ('invoices', p_name);
  return 'ok';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on function tests.upload(text) to authenticated;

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
  ('00000000-0000-0000-0000-0000000000b1', '+919000000002'),
  ('00000000-0000-0000-0000-0000000000c1', '+919000000003');
update public.profiles set role = 'pharmacist' where id = '00000000-0000-0000-0000-0000000000c1';

insert into public.addresses (id, customer_id, recipient_name, phone, line1, city, state, pincode)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1',
  'Test A', '+919000000001', '1 Test St', 'Chennai', 'Tamil Nadu', '600001');

-- 0c: matches, has PDF. 0d: total differs, has PDF. 0e: matches, no PDF.
insert into public.orders (id, customer_id, address_id, client_request_id, status) values
  ('20000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'invoice_created'),
  ('20000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'invoice_created'),
  ('20000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-00000000000a', gen_random_uuid(), 'invoice_created');

insert into public.invoices (order_id, invoice_number, invoice_date, lines, cgst_paise,
  sgst_paise, igst_paise, total_paise, pdf_path, matches_proforma) values
  ('20000000-0000-0000-0000-00000000000c', 'TEST-C', now(), '[]', 300, 300, 0, 6000,
   '20000000-0000-0000-0000-00000000000c/invoice.pdf', true),
  ('20000000-0000-0000-0000-00000000000d', 'TEST-D', now(), '[]', 300, 300, 0, 7000,
   '20000000-0000-0000-0000-00000000000d/invoice.pdf', false),
  ('20000000-0000-0000-0000-00000000000e', 'TEST-E', now(), '[]', 300, 300, 0, 6000,
   null, true);
insert into storage.objects (bucket_id, name) values
  ('invoices', '20000000-0000-0000-0000-00000000000c/invoice.pdf');

-- Customers cannot release or upload.
select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(tests.release('20000000-0000-0000-0000-00000000000c', false), 'forbidden_actor',
  'a customer cannot release an invoice for payment');
select isnt(tests.upload('20000000-0000-0000-0000-00000000000e/invoice-x.pdf'), 'ok',
  'a customer cannot upload an invoice PDF');
select is(tests.attach('20000000-0000-0000-0000-00000000000e', 'x'), 'forbidden_actor',
  'a customer cannot attach an invoice PDF');
reset role;

-- Pharmacist: release guards.
select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.release('20000000-0000-0000-0000-00000000000e', false), 'invoice_pdf_missing',
  'an invoice without a PDF cannot be released');
select is(tests.release('20000000-0000-0000-0000-00000000000d', false), 'invoice_mismatch',
  'a mismatched invoice needs an explicit acknowledgement');
select is(tests.release('20000000-0000-0000-0000-00000000000d', true), 'ok',
  'a pharmacist can knowingly release a mismatched invoice');
select is(tests.release('20000000-0000-0000-0000-00000000000c', false), 'ok',
  'a matching invoice with a PDF is released');
reset role;

select is(
  (select status::text from public.orders where id = '20000000-0000-0000-0000-00000000000c'),
  'payment_pending', 'the released order waits for payment');
select is(
  (select actor_role from public.order_events
   where order_id = '20000000-0000-0000-0000-00000000000c' and to_state = 'payment_pending'),
  'pharmacist', 'the release is recorded with the pharmacist as actor');
select is(
  (select mismatch_acknowledged_by from public.invoices
   where order_id = '20000000-0000-0000-0000-00000000000d'),
  '00000000-0000-0000-0000-0000000000c1'::uuid, 'the acknowledgement names the pharmacist');
select is(
  (select mismatch_acknowledged_at is null from public.invoices
   where order_id = '20000000-0000-0000-0000-00000000000c'),
  true, 'a matching invoice records no acknowledgement');

-- Pharmacist: manual PDF upload.
select tests.as_user('00000000-0000-0000-0000-0000000000c1');
select is(tests.attach('20000000-0000-0000-0000-00000000000e',
    '20000000-0000-0000-0000-00000000000e/invoice-1.pdf'),
  'invoice_pdf_not_uploaded', 'a PDF must be in storage before it is attached');
select isnt(tests.upload('20000000-0000-0000-0000-00000000000c/invoice-2.pdf'), 'ok',
  'a pharmacist cannot upload a PDF for an order that already left invoice_created');
select is(tests.upload('20000000-0000-0000-0000-00000000000e/invoice-1.pdf'), 'ok',
  'a pharmacist can upload the missing PDF');
select is(tests.attach('20000000-0000-0000-0000-00000000000e',
    '20000000-0000-0000-0000-00000000000c/invoice.pdf'),
  'invoice_pdf_not_uploaded', 'a PDF from another order cannot be attached');
select is(tests.attach('20000000-0000-0000-0000-00000000000e',
    '20000000-0000-0000-0000-00000000000e/invoice-1.pdf'),
  'ok', 'the uploaded PDF is attached');
select is(tests.attach('20000000-0000-0000-0000-00000000000e',
    '20000000-0000-0000-0000-00000000000e/invoice-1.pdf'),
  'invoice_pdf_exists', 'a PDF cannot be replaced once attached');
select is(tests.release('20000000-0000-0000-0000-00000000000e', false), 'ok',
  'the order is released once its PDF is attached');
reset role;

-- Customer download access.
select tests.as_user('00000000-0000-0000-0000-0000000000a1');
select is(
  (select count(*)::int from storage.objects
   where bucket_id = 'invoices' and name like '20000000-0000-0000-0000-00000000000c/%'),
  1, 'the customer can see the PDF of their own order');
reset role;

select tests.as_user('00000000-0000-0000-0000-0000000000b1');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'invoices'),
  0, 'another customer cannot see the invoice PDFs');
reset role;

select * from finish();
rollback;
