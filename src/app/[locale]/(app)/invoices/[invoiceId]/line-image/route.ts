import { renderBillImage } from '@/lib/line/bill-image';
import { billImageTranslator, getLineBill } from '@/lib/line/bill';
import { can } from '@/lib/permissions';
import { getCurrentProfile } from '@/lib/supabase/server';

/**
 * The bill image exactly as sendBillViaLineAction would send it, for staff to
 * review first. Rendered fresh each time; nothing is stored until they send.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string; invoiceId: string }> },
) {
  const profile = await getCurrentProfile();
  if (!can(profile?.role, 'invoices:write')) {
    return new Response('Forbidden', { status: 403 });
  }

  const { invoiceId } = await params;
  const bill = await getLineBill(invoiceId);
  if (!bill) return new Response('Not found', { status: 404 });

  const png = renderBillImage(bill, await billImageTranslator());
  return new Response(new Uint8Array(png), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
  });
}
