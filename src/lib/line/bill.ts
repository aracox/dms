import 'server-only';

import { getTranslations } from 'next-intl/server';

import { confirmedPaid, outstanding } from '@/lib/billing/calc';
import { propertySegment } from '@/lib/reporting/segments';
import {
  getPaymentBanksBySegment,
  getPropertyName,
  type PaymentBank,
} from '@/lib/settings/queries';
import { createClient } from '@/lib/supabase/server';
import type { InvoiceItemType, InvoiceStatus } from '@/types/database';

/** Everything a bill image shows, plus who it goes to. */
export interface LineBill {
  invoiceId: string;
  invoiceNumber: string;
  billingMonth: string;
  dueDate: string;
  status: InvoiceStatus;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  outstanding: number;
  items: { type: InvoiceItemType; description: string; amount: number }[];
  roomNumber: string;
  propertyName: string;
  bank: PaymentBank;
  tenant: { id: string; fullName: string; lineUserId: string | null } | null;
}

/** One bill for LINE, read under the caller's RLS; null if missing or a test-room bill. */
export async function getLineBill(invoiceId: string): Promise<LineBill | null> {
  const supabase = await createClient();

  const { data: invoice } = await supabase
    .from('invoices')
    .select(
      'id, room_id, contract_id, invoice_number, billing_month, due_date, status, subtotal, discount, total, is_test',
    )
    .eq('id', invoiceId)
    .maybeSingle();
  if (!invoice || invoice.is_test) return null;

  const [{ data: items }, { data: payments }, { data: room }, { data: contract }] =
    await Promise.all([
      supabase
        .from('invoice_items')
        .select('type, description, amount')
        .eq('invoice_id', invoice.id)
        .order('sort_order'),
      supabase.from('payments').select('amount, status').eq('invoice_id', invoice.id),
      supabase.from('rooms').select('room_number, room_type').eq('id', invoice.room_id).single(),
      invoice.contract_id
        ? supabase.from('contracts').select('tenant_id').eq('id', invoice.contract_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
  if (!room) return null;

  const segment = propertySegment(room.room_type);
  const [{ data: tenant }, property, banks] = await Promise.all([
    contract
      ? supabase
          .from('tenants')
          .select('id, full_name, line_user_id')
          .eq('id', contract.tenant_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    getPropertyName(segment),
    getPaymentBanksBySegment(),
  ]);

  const paid = confirmedPaid(payments ?? []);
  return {
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoice_number,
    billingMonth: invoice.billing_month,
    dueDate: invoice.due_date,
    status: invoice.status,
    subtotal: invoice.subtotal,
    discount: invoice.discount,
    total: invoice.total,
    paid,
    outstanding: outstanding(invoice.total, paid),
    items: items ?? [],
    roomNumber: room.room_number,
    propertyName: property.name_th,
    bank: banks[segment],
    tenant: tenant
      ? { id: tenant.id, fullName: tenant.full_name, lineUserId: tenant.line_user_id }
      : null,
  };
}

/**
 * The labels a bill image is drawn with. Always Thai, whatever the staff
 * member's own UI language: the image is for the tenant.
 */
export async function billImageTranslator() {
  const t = await getTranslations({ locale: 'th' });
  return (key: string, values?: Record<string, string>) => t(key as never, values as never);
}
