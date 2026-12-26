-- 0049_line_inbox.sql
-- In-app LINE inbox: every message between the dormitory's Official Account
-- and a linked tenant, so staff can read and answer without LINE OA Manager.
--
-- Incoming rows are written by the LINE webhook (service role). Outgoing rows
-- are written when the app pushes: a staff reply (sent_by = that profile) or
-- the daily reminder sweep (sent_by null). Replies typed in LINE OA Manager
-- itself are invisible to the webhook and never appear here.
--
-- Stickers, photos and other media are stored as their kind only; the text
-- column is null and the inbox points staff to LINE to view them.

create table line_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants (id) on delete cascade,
  direction text not null check (direction in ('in', 'out')),
  kind text not null check (
    kind in ('text', 'sticker', 'image', 'video', 'audio', 'file', 'location', 'other')
  ),
  text text,
  sent_by uuid references profiles (id) on delete set null,
  read_at timestamptz,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),

  check (kind <> 'text' or text is not null),
  check (direction = 'out' or sent_by is null),
  check (direction = 'in' or read_at is null)
);

comment on table line_messages is
  'LINE conversation log per linked tenant: incoming via webhook, outgoing pushes from the app.';

create index line_messages_tenant_created_idx on line_messages (tenant_id, created_at desc);
create index line_messages_unread_idx on line_messages (tenant_id)
  where direction = 'in' and read_at is null;

-- Test-data containment (CLAUDE.md rule 1): is_test follows the tenant, never
-- the writer.
create or replace function inherit_is_test_from_tenant()
returns trigger
language plpgsql
as $$
declare
  v_is_test boolean;
begin
  select is_test into v_is_test from tenants where id = new.tenant_id;

  if v_is_test is null then
    raise exception 'Tenant % does not exist', new.tenant_id using errcode = 'foreign_key_violation';
  end if;

  new.is_test := v_is_test;
  return new;
end;
$$;

create trigger line_messages_inherit_is_test
  before insert or update on line_messages
  for each row execute function inherit_is_test_from_tenant();

alter table line_messages enable row level security;

-- Owner and admin only, matching who can link a tenant's LINE (tenants:write).
create policy line_messages_select on line_messages for select to authenticated
  using (is_admin_or_owner());

-- Staff may log only their own outgoing messages; incoming rows come from the
-- webhook through the service role.
create policy line_messages_insert on line_messages for insert to authenticated
  with check (is_admin_or_owner() and direction = 'out' and sent_by = auth.uid());

-- Marking a thread read. The column grant below limits this to read_at.
create policy line_messages_update on line_messages for update to authenticated
  using (is_admin_or_owner() and direction = 'in')
  with check (is_admin_or_owner() and direction = 'in');

grant select, insert, update, delete on public.line_messages to service_role;
grant select, insert on public.line_messages to authenticated;
grant update (read_at) on public.line_messages to authenticated;

-- ---------------------------------------------------------------------------
-- One row per conversation for the inbox list: latest message, unread count,
-- and the tenant's room (from their most recent contract). Real tenants only.
-- ---------------------------------------------------------------------------
create view v_line_conversations with (security_invoker = on) as
select
  t.id as tenant_id,
  t.full_name,
  room.room_id,
  room.room_number,
  last_message.direction as last_direction,
  last_message.kind as last_kind,
  last_message.text as last_text,
  last_message.created_at as last_at,
  (
    select count(*)::int
    from line_messages u
    where u.tenant_id = t.id and u.direction = 'in' and u.read_at is null
  ) as unread_count
from tenants t
join lateral (
  select m.direction, m.kind, m.text, m.created_at
  from line_messages m
  where m.tenant_id = t.id
  order by m.created_at desc
  limit 1
) last_message on true
left join lateral (
  select c.room_id, r.room_number
  from contracts c
  join rooms r on r.id = c.room_id
  where c.tenant_id = t.id
  order by c.start_date desc
  limit 1
) room on true
where t.is_test = false;

grant select on public.v_line_conversations to authenticated, service_role;
