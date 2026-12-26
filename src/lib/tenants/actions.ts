'use server';

import { randomInt } from 'node:crypto';

import { revalidatePath } from 'next/cache';

import { sendLinePushMessage } from '@/lib/line/client';
import { assertCan } from '@/lib/permissions';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';
import { tenantContactSchema } from '@/lib/validation/schemas';

// Excludes 0/O/1/I so a staff member reading the code aloud can't confuse them.
const LINE_LINK_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LINE_LINK_CODE_LENGTH = 6;
const UNIQUE_VIOLATION = '23505';
/** LINE's limit for one text message. */
const LINE_TEXT_MAX_LENGTH = 5000;

function generateLineLinkCode(): string {
  let code = '';
  for (let i = 0; i < LINE_LINK_CODE_LENGTH; i += 1) {
    code += LINE_LINK_CODE_CHARS[randomInt(LINE_LINK_CODE_CHARS.length)];
  }
  return code;
}

export interface UpdateTenantContactState {
  error: string | null;
}

const CONTACT_FIELDS = [
  'phone',
  'line_id',
  'address',
  'emergency_contact',
  'emergency_phone',
] as const;

/**
 * Updates the tenant's contact details (phone, LINE ID, address, emergency
 * contact/phone) -- the fields that can change during a tenancy. Everything
 * else on the tenant record (name, ID card, nationality) is fixed at move-in.
 *
 * Only the fields present in the form are written. Each field edits in place
 * on its own, and the same tenant is shown on more than one tab at once; if
 * every save re-sent all four values, a stale copy on one tab could silently
 * overwrite an edit just made on another.
 */
export async function updateTenantContactAction(
  _previous: UpdateTenantContactState,
  formData: FormData,
): Promise<UpdateTenantContactState> {
  const profile = await getCurrentProfile();
  assertCan(profile?.role, 'tenants:write');

  const roomId = String(formData.get('room_id') ?? '');
  const present = CONTACT_FIELDS.filter((field) => formData.has(field));
  if (present.length === 0) return { error: 'errors.generic' };

  const raw = (field: (typeof CONTACT_FIELDS)[number]) => String(formData.get(field) ?? '').trim();

  const parsed = tenantContactSchema
    .partial({
      phone: true,
      line_id: true,
      address: true,
      emergency_contact: true,
      emergency_phone: true,
    })
    .safeParse({
      tenant_id: String(formData.get('tenant_id') ?? ''),
      ...(present.includes('phone') ? { phone: raw('phone') } : {}),
      ...(present.includes('line_id') ? { line_id: raw('line_id') || null } : {}),
      ...(present.includes('address') ? { address: raw('address') || null } : {}),
      ...(present.includes('emergency_contact')
        ? { emergency_contact: raw('emergency_contact') || null }
        : {}),
      ...(present.includes('emergency_phone') ? { emergency_phone: raw('emergency_phone') } : {}),
    });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'errors.generic' };
  }

  const update: {
    phone?: string;
    line_id?: string | null;
    address?: string | null;
    emergency_contact?: string | null;
    emergency_phone?: string | null;
  } = {};
  if (parsed.data.phone !== undefined) update.phone = parsed.data.phone;
  if (parsed.data.line_id !== undefined) update.line_id = parsed.data.line_id ?? null;
  if (parsed.data.address !== undefined) update.address = parsed.data.address ?? null;
  if (parsed.data.emergency_contact !== undefined) {
    update.emergency_contact = parsed.data.emergency_contact ?? null;
  }
  if (parsed.data.emergency_phone !== undefined) {
    update.emergency_phone = parsed.data.emergency_phone || null;
  }

  const supabase = await createClient();
  const { error } = await supabase.from('tenants').update(update).eq('id', parsed.data.tenant_id);

  if (error) return { error: 'errors.generic' };

  if (roomId) revalidatePath(`/rooms/${roomId}`);
  return { error: null };
}

export interface GenerateLineLinkCodeState {
  error: string | null;
  code: string | null;
}

/**
 * Generates a one-time code staff relay to the tenant to send to the LINE
 * Official Account, which the webhook (src/lib/line/webhook.ts) matches to
 * capture the tenant's real LINE userId. Retries on a code collision against
 * the partial unique index; refuses to overwrite an already-linked tenant.
 */
export async function generateLineLinkCodeAction(
  _previous: GenerateLineLinkCodeState,
  formData: FormData,
): Promise<GenerateLineLinkCodeState> {
  const profile = await getCurrentProfile();
  assertCan(profile?.role, 'tenants:write');

  const tenantId = String(formData.get('tenant_id') ?? '');
  const roomId = String(formData.get('room_id') ?? '');
  if (!tenantId) return { error: 'errors.generic', code: null };

  const supabase = await createClient();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateLineLinkCode();
    const { data, error } = await supabase
      .from('tenants')
      .update({ line_link_code: code })
      .eq('id', tenantId)
      .is('line_user_id', null)
      .select('line_link_code')
      .single();

    if (!error) {
      if (roomId) revalidatePath(`/rooms/${roomId}`);
      return { error: null, code: data.line_link_code };
    }
    if (error.code !== UNIQUE_VIOLATION) return { error: 'errors.generic', code: null };
  }

  return { error: 'errors.generic', code: null };
}

export interface UnlinkLineState {
  error: string | null;
}

/**
 * Detaches the tenant's LINE account (and any pending link code) so a new one
 * can be linked -- e.g. the tenant changed LINE accounts, or the wrong one was
 * linked. Reminders stop until a new code is redeemed.
 */
export async function unlinkLineAction(
  _previous: UnlinkLineState,
  formData: FormData,
): Promise<UnlinkLineState> {
  const profile = await getCurrentProfile();
  assertCan(profile?.role, 'tenants:write');

  const tenantId = String(formData.get('tenant_id') ?? '');
  const roomId = String(formData.get('room_id') ?? '');
  if (!tenantId) return { error: 'errors.generic' };

  const supabase = await createClient();
  const { error } = await supabase
    .from('tenants')
    .update({ line_user_id: null, line_link_code: null })
    .eq('id', tenantId);

  if (error) return { error: 'errors.generic' };

  if (roomId) revalidatePath(`/rooms/${roomId}`);
  return { error: null };
}

export interface SendLineMessageState {
  error: string | null;
}

/**
 * Pushes a free-form text message to a linked tenant's LINE. The userId is
 * read here, never taken from the browser, which only names the tenant.
 * Each message counts against the Official Account's monthly push quota.
 */
export async function sendLineMessageAction(
  _previous: SendLineMessageState,
  formData: FormData,
): Promise<SendLineMessageState> {
  const profile = await getCurrentProfile();
  assertCan(profile?.role, 'tenants:write');

  const tenantId = String(formData.get('tenant_id') ?? '');
  const text = String(formData.get('message') ?? '').trim();
  if (!tenantId) return { error: 'errors.generic' };
  if (!text) return { error: 'tenant.lineMessageRequired' };
  if (text.length > LINE_TEXT_MAX_LENGTH) return { error: 'tenant.lineMessageTooLong' };

  const supabase = await createClient();
  const { data: tenant } = await supabase
    .from('tenants')
    .select('line_user_id')
    .eq('id', tenantId)
    .maybeSingle();
  if (!tenant?.line_user_id) return { error: 'tenant.lineNotLinked' };

  const result = await sendLinePushMessage(tenant.line_user_id, text);
  if (!result.ok) return { error: 'tenant.lineMessageFailed' };

  // Logged for the inbox. LINE already has the message, so a failed log is
  // not reported as a failed send.
  if (profile) {
    await supabase.from('line_messages').insert({
      tenant_id: tenantId,
      direction: 'out',
      kind: 'text',
      text,
      sent_by: profile.id,
    });
  }
  return { error: null };
}

/** Marks a tenant's incoming LINE messages read, once staff have the thread open. */
export async function markLineThreadReadAction(tenantId: string): Promise<void> {
  const profile = await getCurrentProfile();
  assertCan(profile?.role, 'tenants:write');

  const supabase = await createClient();
  await supabase
    .from('line_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('tenant_id', tenantId)
    .eq('direction', 'in')
    .is('read_at', null);
}
