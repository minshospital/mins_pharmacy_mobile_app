-- Account deletion. Orders, invoices and their events must be kept for tax and pharmacy record
-- retention, so a deleted customer is anonymised instead of removed: personal details and
-- prescription images go, the rows that orders point to stay. Only the delete-account Edge
-- Function (service role) can call this, and it takes the user id from the verified token.
create function public.anonymise_customer(p_user_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paths text[];
begin
  if not exists (select 1 from public.profiles where id = p_user_id and role = 'customer') then
    raise exception 'not_customer';
  end if;

  if exists (
    select 1 from public.orders
    where customer_id = p_user_id
      and status not in ('delivered', 'rejected', 'cancelled', 'proforma_rejected')
  ) then
    raise exception 'active_orders';
  end if;

  select coalesce(array_agg(p.storage_path), '{}') into v_paths
  from public.prescriptions p
  join public.orders o on o.id = p.order_id
  where o.customer_id = p_user_id;

  update public.addresses
  set recipient_name = 'Deleted customer', phone = '0000000000', line1 = 'Removed',
      line2 = null, landmark = null
  where customer_id = p_user_id;

  update public.profiles set full_name = null, phone = null where id = p_user_id;
  delete from public.push_tokens where user_id = p_user_id;

  return v_paths;
end;
$$;

revoke execute on function public.anonymise_customer(uuid) from public, anon, authenticated;
grant execute on function public.anonymise_customer(uuid) to service_role;
