-- Invoice step after linking: manual PDF fallback, release to the customer for payment,
-- and customer download of their own invoice PDF.

-- A pharmacist may send an invoice whose total differs from the proforma, but only on purpose.
alter table public.invoices
  add column mismatch_acknowledged_by uuid references public.profiles (id),
  add column mismatch_acknowledged_at timestamptz;

-- Pharmacists upload a PDF by hand only when the pharmacy software gave none,
-- and only while the order still waits to be sent to the customer.
create policy invoices_bucket_pharmacist_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'invoices'
    and (select private.user_role()) = 'pharmacist'
    and exists (
      select 1
      from public.orders o
      join public.invoices i on i.order_id = o.id
      where o.id::text = (storage.foldername(name))[1]
        and o.status = 'invoice_created'
        and i.pdf_path is null
    )
  );

-- Customers read only the invoice PDF of their own order, through a short-lived signed URL.
create policy invoices_bucket_customer_select on storage.objects for select to authenticated
  using (
    bucket_id = 'invoices'
    and exists (
      select 1
      from public.orders o
      where o.id::text = (storage.foldername(name))[1]
        and o.customer_id = (select auth.uid())
    )
  );

create function public.attach_invoice_pdf(p_order_id uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.order_state;
  v_invoice public.invoices;
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (select private.user_role()) is distinct from 'pharmacist' then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;

  select status into v_status from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if v_status <> 'invoice_created' then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;

  select * into v_invoice from public.invoices where order_id = p_order_id;
  if not found then
    raise exception 'no_invoice' using errcode = 'P0001';
  end if;
  if v_invoice.pdf_path is not null then
    raise exception 'invoice_pdf_exists' using errcode = 'P0001';
  end if;

  if p_path is null
     or (storage.foldername(p_path))[1] is distinct from p_order_id::text
     or not exists (
       select 1 from storage.objects where bucket_id = 'invoices' and name = p_path
     ) then
    raise exception 'invoice_pdf_not_uploaded' using errcode = 'P0001';
  end if;

  update public.invoices set pdf_path = p_path where id = v_invoice.id;
end;
$$;

revoke execute on function public.attach_invoice_pdf(uuid, text) from public, anon;
grant execute on function public.attach_invoice_pdf(uuid, text) to authenticated;

-- The only way an invoiced order reaches the customer for payment.
-- Needs the PDF, and an explicit acknowledgement when the total differs from the proforma.
create function public.release_invoice_for_payment(
  p_order_id uuid,
  p_acknowledge_mismatch boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invoice public.invoices;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (select private.user_role()) is distinct from 'pharmacist' then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;

  select * into v_invoice from public.invoices where order_id = p_order_id for update;
  if not found then
    raise exception 'no_invoice' using errcode = 'P0001';
  end if;
  if v_invoice.pdf_path is null then
    raise exception 'invoice_pdf_missing' using errcode = 'P0001';
  end if;
  if not v_invoice.matches_proforma then
    if not coalesce(p_acknowledge_mismatch, false) then
      raise exception 'invoice_mismatch' using errcode = 'P0001';
    end if;
    update public.invoices
    set mismatch_acknowledged_by = v_uid, mismatch_acknowledged_at = now()
    where id = v_invoice.id;
  end if;

  perform public.transition_order(p_order_id, 'payment_pending');
end;
$$;

revoke execute on function public.release_invoice_for_payment(uuid, boolean) from public, anon;
grant execute on function public.release_invoice_for_payment(uuid, boolean) to authenticated;
