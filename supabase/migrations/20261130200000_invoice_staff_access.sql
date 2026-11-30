-- Staff access to invoice PDFs, and cleanup of a manual upload that was never attached.

comment on table public.invoices is
  'Invoice details pulled from the pharmacy software or entered by the pharmacist. '
  'PDFs live in the private invoices bucket: pharmacists upload a missing one, customers read '
  'their own, and staff read them through log_invoice_view.';

-- Pharmacist and admin read invoice PDFs to check them. Each view is logged by log_invoice_view
-- before the dashboard signs the URL.
create policy invoices_bucket_staff_select on storage.objects for select to authenticated
  using (
    bucket_id = 'invoices'
    and (select private.user_role()) in ('pharmacist', 'admin')
  );

-- A pharmacist may remove an uploaded PDF only if no invoice points at it, so an attach that
-- failed after the upload does not leave a stray file. An attached PDF can never be removed.
create policy invoices_bucket_pharmacist_delete_orphan on storage.objects for delete to authenticated
  using (
    bucket_id = 'invoices'
    and (select private.user_role()) = 'pharmacist'
    and not exists (select 1 from public.invoices i where i.pdf_path = name)
  );

create table public.invoice_access_log (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id),
  viewed_at timestamptz not null default now()
);
create index invoice_access_log_order_id_idx on public.invoice_access_log (order_id);

alter table public.invoice_access_log enable row level security;

-- Written only by log_invoice_view; read only by admins.
grant select on public.invoice_access_log to authenticated;

create policy invoice_access_log_select_admin on public.invoice_access_log
  for select to authenticated
  using ((select private.user_role()) = 'admin');

create function public.log_invoice_view(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  if (select private.user_role()) not in ('pharmacist', 'admin') then
    raise exception 'forbidden_actor' using errcode = '42501';
  end if;

  select pdf_path into v_path from public.invoices where order_id = p_order_id;
  if v_path is null then
    raise exception 'invoice_pdf_missing' using errcode = 'P0002';
  end if;

  insert into public.invoice_access_log (order_id, viewer_id)
  values (p_order_id, (select auth.uid()));

  return v_path;
end;
$$;

revoke execute on function public.log_invoice_view(uuid) from public, anon;
grant execute on function public.log_invoice_view(uuid) to authenticated;
