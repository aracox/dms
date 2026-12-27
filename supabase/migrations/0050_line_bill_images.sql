-- 0050_line_bill_images.sql
-- Bill images sent to tenants over LINE (lib/line/bill-image.ts).
--
-- LINE's image message takes a URL, not the file, and fetches it from LINE's
-- servers, so each sent image is kept here and shared through a long-lived
-- signed URL. Private bucket: the signed URL is the only way in.
-- Admin+ only, matching who can issue a bill (invoices:write).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('line-bills', 'line-bills', false, 2097152, array['image/png']);

create policy line_bills_read on storage.objects for select to authenticated
  using (bucket_id = 'line-bills' and is_admin_or_owner());

create policy line_bills_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'line-bills' and is_admin_or_owner());
