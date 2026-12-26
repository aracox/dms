import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { LineConversationRow, LineMessageRow } from '@/types/database';

/** A thread longer than this shows its most recent messages only. */
const THREAD_LIMIT = 200;

/** Every tenant with LINE messages, most recent conversation first. */
export async function getLineConversations(): Promise<LineConversationRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('v_line_conversations')
    .select('*')
    .order('last_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export interface LineThread {
  tenant: { id: string; full_name: string; linked: boolean };
  room: { id: string; room_number: string } | null;
  /** Oldest first. */
  messages: LineMessageRow[];
}

/** One tenant's conversation, or null if the tenant does not exist. */
export async function getLineThread(tenantId: string): Promise<LineThread | null> {
  const supabase = await createClient();

  const [{ data: tenant }, { data: contract }, { data: messages, error }] = await Promise.all([
    supabase.from('tenants').select('id, full_name, line_user_id').eq('id', tenantId).maybeSingle(),
    supabase
      .from('contracts')
      .select('room_id')
      .eq('tenant_id', tenantId)
      .order('start_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('line_messages')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(THREAD_LIMIT),
  ]);
  // Checked first: a malformed id fails every query, and is a missing tenant.
  if (!tenant) return null;
  if (error) throw new Error(error.message);

  const { data: room } = contract
    ? await supabase
        .from('rooms')
        .select('id, room_number')
        .eq('id', contract.room_id)
        .maybeSingle()
    : { data: null };

  return {
    tenant: { id: tenant.id, full_name: tenant.full_name, linked: Boolean(tenant.line_user_id) },
    room,
    messages: messages.reverse(),
  };
}
