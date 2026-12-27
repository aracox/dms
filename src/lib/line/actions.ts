'use server';

import { OWING_INVOICE_STATUSES } from '@/lib/billing/calc';
import { assertCan } from '@/lib/permissions';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';

import { renderBillImage } from './bill-image';
import { billImageTranslator, getLineBill } from './bill';
import { sendLinePushImage } from './client';

/**
 * How long the stored image's link works. LINE fetches the image through it,
 * and a tenant may open an old bill in their chat months later.
 */
const SIGNED_URL_SECONDS = 60 * 60 * 24 * 365;

export interface SendBillViaLineState {
  error: string | null;
  sent: boolean;
}

/**
 * Sends a bill to its tenant's LINE as an image: renders it (the same
 * renderer as the preview route), stores the PNG in the private line-bills
 * bucket, pushes it via a signed URL, and logs it to the LINE inbox. Uses one
 * message of the Official Account's monthly quota.
 */
export async function sendBillViaLineAction(invoiceId: string): Promise<SendBillViaLineState> {
  const profile = await getCurrentProfile();
  assertCan(profile?.role, 'invoices:write');

  const bill = await getLineBill(invoiceId);
  if (!bill) return { error: 'errors.generic', sent: false };
  if (!OWING_INVOICE_STATUSES.includes(bill.status)) {
    return { error: 'lineBill.notOwing', sent: false };
  }
  if (!bill.tenant?.lineUserId) return { error: 'tenant.lineNotLinked', sent: false };

  const t = await billImageTranslator();
  const png = renderBillImage(bill, t);

  const supabase = await createClient();
  const path = `${bill.invoiceId}/${Date.now()}.png`;
  const { error: uploadError } = await supabase.storage
    .from('line-bills')
    .upload(path, png, { contentType: 'image/png' });
  if (uploadError) return { error: 'lineBill.sendFailed', sent: false };

  const { data: signed } = await supabase.storage
    .from('line-bills')
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (!signed) return { error: 'lineBill.sendFailed', sent: false };

  const result = await sendLinePushImage(bill.tenant.lineUserId, signed.signedUrl);
  if (!result.ok) return { error: 'tenant.lineMessageFailed', sent: false };

  // Logged for the inbox. LINE already has the image, so a failed log is not
  // reported as a failed send.
  if (profile) {
    await supabase.from('line_messages').insert({
      tenant_id: bill.tenant.id,
      direction: 'out',
      kind: 'image',
      text: t('lineBill.inboxCaption', { number: bill.invoiceNumber }),
      image_path: path,
      sent_by: profile.id,
    });
  }
  return { error: null, sent: true };
}
