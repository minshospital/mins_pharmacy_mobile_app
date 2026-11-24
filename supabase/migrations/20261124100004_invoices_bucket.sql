-- Invoice PDFs copied from the pharmacy software. Private, with no client policies:
-- only server code (service role) writes, and customers download through a short-lived signed URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invoices', 'invoices', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;
