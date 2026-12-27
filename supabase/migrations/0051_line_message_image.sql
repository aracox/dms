-- 0051_line_message_image.sql
-- Lets the in-app LINE inbox show the bill images it sent, not just a caption.
--
-- image_path is the object's name in the line-bills bucket (0050). Only
-- outgoing image rows carry one; incoming media stays a placeholder, since
-- the app does not download it from LINE.

alter table line_messages add column image_path text;

alter table line_messages add constraint line_messages_image_path_check
  check (image_path is null or (direction = 'out' and kind = 'image'));

-- Bills sent before this column existed: their caption is "ใบแจ้งหนี้ <number>"
-- and their image is stored under the invoice's id, a moment before the row.
update line_messages m
set image_path = (
  select o.name
  from storage.objects o
  where o.bucket_id = 'line-bills' and o.name like i.id || '/%'
  order by abs(extract(epoch from (o.created_at - m.created_at)))
  limit 1
)
from invoices i
where m.direction = 'out'
  and m.kind = 'image'
  and m.image_path is null
  and m.text = 'ใบแจ้งหนี้ ' || i.invoice_number;
