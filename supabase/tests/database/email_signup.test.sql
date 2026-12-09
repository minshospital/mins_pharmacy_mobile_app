-- Email signup: the profile gets the name, and the role is always customer. All data is fake.
begin;
select plan(5);
set client_min_messages = warning;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'asha@example.test', '{"full_name": "  Asha Rao  "}'),
  ('00000000-0000-0000-0000-0000000000e2', 'sneaky@example.test', '{"role": "admin", "full_name": "Sneaky"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'noname@example.test', '{}'),
  ('00000000-0000-0000-0000-0000000000e4', 'long@example.test',
    json_build_object('full_name', repeat('x', 300))::jsonb);

select is(
  (select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'),
  'Asha Rao', 'the name from signup is trimmed and stored');

select is(
  (select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000e2'),
  'customer', 'a role in user metadata is ignored');

select is(
  (select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000e3'),
  null, 'a signup without a name gets a null name');

select is(
  (select length(full_name) from public.profiles where id = '00000000-0000-0000-0000-0000000000e4'),
  100, 'an overlong name is capped at 100 characters');

select is(
  (select phone from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'),
  null, 'an email user has no phone on the profile');

select * from finish();
rollback;
