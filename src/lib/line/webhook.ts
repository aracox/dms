import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { replyLineMessage } from '@/lib/line/client';
import type { Database, LineMessageKind } from '@/types/database';

export interface LineWebhookEvent {
  type: string;
  replyToken?: string;
  source: { type: string; userId?: string };
  message?: { type: string; text?: string };
}

const WELCOME_MESSAGE =
  'ยินดีต้อนรับ! กรุณาส่งรหัสเชื่อมต่อที่ได้รับจากเจ้าหน้าที่หอพัก เพื่อรับการแจ้งเตือนบิลและสัญญาเช่าทาง LINE';
const CODE_NOT_FOUND_MESSAGE = 'ไม่พบรหัสนี้ กรุณาตรวจสอบรหัสอีกครั้ง หรือติดต่อเจ้าหน้าที่หอพัก';

function linkedMessage(fullName: string): string {
  return `เชื่อมต่อสำเร็จ! ระบบจะแจ้งเตือนบิลและสัญญาเช่าให้คุณ ${fullName} ทาง LINE นี้`;
}

const STORED_KINDS: readonly LineMessageKind[] = [
  'text',
  'sticker',
  'image',
  'video',
  'audio',
  'file',
  'location',
];

/** LINE's message type as an inbox kind; anything new from LINE is 'other'. */
export function lineMessageKind(type: string): LineMessageKind {
  return (STORED_KINDS as readonly string[]).includes(type) ? (type as LineMessageKind) : 'other';
}

/**
 * 'follow': tenant just added the Official Account -- ask for their code.
 * 'message' from an already-linked tenant: saved to the inbox, no automatic
 * reply -- it is a message for staff. Otherwise a text message that matches
 * an unlinked tenant's line_link_code links this userId to that tenant and
 * clears the code. Anything else (typo, already-used code, a stranger
 * messaging the bot) gets a generic reply -- never anything that could leak
 * which codes are valid.
 */
export async function handleLineEvent(
  admin: SupabaseClient<Database>,
  event: LineWebhookEvent,
): Promise<void> {
  const userId = event.source.userId;
  if (!userId) return;

  if (event.type === 'follow') {
    if (event.replyToken) await replyLineMessage(event.replyToken, WELCOME_MESSAGE);
    return;
  }

  if (event.type !== 'message' || !event.message) return;

  // A linked tenant is talking to the dorm, not sending a code: keep the
  // message for staff and stay quiet.
  const { data: linked } = await admin
    .from('tenants')
    .select('id')
    .eq('line_user_id', userId)
    .maybeSingle();
  if (linked) {
    const kind = lineMessageKind(event.message.type);
    await admin.from('line_messages').insert({
      tenant_id: linked.id,
      direction: 'in',
      kind,
      text: kind === 'text' ? (event.message.text ?? '') : null,
    });
    return;
  }

  if (event.message.type !== 'text') return;

  const code = event.message.text?.trim().toUpperCase();
  if (!code) return;

  const { data: tenant } = await admin
    .from('tenants')
    .select('id, full_name')
    .eq('line_link_code', code)
    .is('line_user_id', null)
    .maybeSingle();

  if (!tenant) {
    if (event.replyToken) await replyLineMessage(event.replyToken, CODE_NOT_FOUND_MESSAGE);
    return;
  }

  await admin
    .from('tenants')
    .update({ line_user_id: userId, line_link_code: null })
    .eq('id', tenant.id);

  if (event.replyToken) {
    await replyLineMessage(event.replyToken, linkedMessage(tenant.full_name));
  }
}
