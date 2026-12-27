import {
  Ban,
  CircleCheck,
  CircleDashed,
  Clock,
  FilePen,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Card, CardBody } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { TD, TH, Table } from '@/components/ui/Table';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { confirmedPaid, OWING_INVOICE_STATUSES, outstanding } from '@/lib/billing/calc';
import { formatAmount, formatTHB } from '@/lib/billing/money';
import { INVOICE_EXTRA_FEE_KEYS } from '@/lib/invoices/fees';
import { can } from '@/lib/permissions';
import type { RoomDetail } from '@/lib/rooms/queries';
import { getCurrentProfile } from '@/lib/supabase/server';
import { formatBillingMonth, formatDate } from '@/lib/utils/date';
import type { InvoiceStatus } from '@/types/database';

import { CollapsibleInvoiceCard } from './CollapsibleInvoiceCard';
import { GenerateInvoiceForm } from './GenerateInvoiceForm';
import { InvoiceActions } from './InvoiceActions';
import { RecordPaymentForm } from './RecordPaymentForm';
import { SendBillViaLine } from './SendBillViaLine';
import { PAYMENT_TONE } from './RoomPaymentsTab';

export const INVOICE_TONE: Record<InvoiceStatus, BadgeTone> = {
  draft: 'neutral',
  issued: 'blue',
  partially_paid: 'yellow',
  paid: 'green',
  overdue: 'red',
  cancelled: 'neutral',
};

/** One icon per status, so the pill reads as a status (and never by color alone). */
const INVOICE_ICON: Record<InvoiceStatus, LucideIcon> = {
  draft: FilePen,
  issued: Clock,
  partially_paid: CircleDashed,
  paid: CircleCheck,
  overdue: TriangleAlert,
  cancelled: Ban,
};

export async function RoomBillingTab({ detail, locale }: { detail: RoomDetail; locale: Locale }) {
  const t = await getTranslations();
  const profile = await getCurrentProfile();

  // After a move-out the room has no active contract, but the tenant still
  // owes the month they left in -- generateInvoiceForRoom checks the month.
  const billableContract =
    detail.contract ?? detail.contractHistory.find((contract) => contract.status !== 'draft');
  const canGenerate = can(profile?.role, 'invoices:write') && Boolean(billableContract);
  const canCancel = can(profile?.role, 'invoices:write');
  const canDeleteInvoices = can(profile?.role, 'invoices:delete');
  const canRecordPayment = can(profile?.role, 'payments:record');

  const liveInvoices = detail.invoices.filter((invoice) => invoice.status !== 'cancelled');

  // A bill can go to LINE only when it is still owed and belongs to the
  // current tenant, who has linked LINE; a past tenant's link is not loaded.
  const lineTenantContractIds = detail.tenant?.line_user_id
    ? new Set(
        detail.contractHistory
          .filter((contract) => contract.tenant_id === detail.tenant?.id)
          .map((contract) => contract.id),
      )
    : new Set<string>();
  const canSendViaLine = (invoice: (typeof detail.invoices)[number]) =>
    canCancel &&
    OWING_INVOICE_STATUSES.includes(invoice.status) &&
    invoice.contract_id !== null &&
    lineTenantContractIds.has(invoice.contract_id);

  const fees = Object.fromEntries(
    INVOICE_EXTRA_FEE_KEYS.map((key) => [
      key,
      typeof detail.settings[key] === 'number' ? (detail.settings[key] as number) : 0,
    ]),
  );

  return (
    <div className="space-y-4">
      {canGenerate ? (
        <Card>
          <CardBody>
            <GenerateInvoiceForm
              roomId={detail.room.id}
              fees={fees}
              rates={{
                electricity: Number(detail.settings.electricity_rate ?? 0),
                water: Number(detail.settings.water_rate ?? 0),
              }}
              contracts={detail.contractHistory}
              liveInvoices={liveInvoices}
              subscribedKeys={detail.contractSubscriptions}
              meterReadings={detail.meterReadings}
              locale={locale}
            />
          </CardBody>
        </Card>
      ) : null}

      {detail.invoices.length === 0 ? <EmptyState message={t('room.noInvoice')} /> : null}

      {detail.invoices.map((invoice, index) => {
        const paid = confirmedPaid(invoice.payments);
        const hasPayments = invoice.payments.length > 0;
        const invoiceOutstanding = outstanding(invoice.total, paid);
        // Open what still needs attention (a live bill with money owing) and
        // the newest bill; paid and cancelled history starts folded.
        const needsAttention = invoice.status !== 'cancelled' && invoiceOutstanding > 0;
        const StatusIcon = INVOICE_ICON[invoice.status];

        return (
          <CollapsibleInvoiceCard
            key={invoice.id}
            defaultOpen={index === 0 || needsAttention}
            title={`${invoice.invoice_number} · ${formatBillingMonth(invoice.billing_month, locale)}`}
            status={
              // Rounded pill + icon: shaped unlike the square buttons on the right.
              <Badge
                tone={INVOICE_TONE[invoice.status]}
                icon={<StatusIcon size={12} aria-hidden="true" />}
                className="rounded-full font-medium"
              >
                {t(`invoiceStatus.${invoice.status}`)}
              </Badge>
            }
            description={[
              `${t('billing.dueDate')} ${formatDate(invoice.due_date, locale)}`,
              `${t('billing.total')} ${formatTHB(invoice.total, locale)}`,
              // A cancelled bill is not owed, so no outstanding figure for it.
              invoice.status === 'cancelled'
                ? null
                : `${t('billing.outstanding')} ${formatTHB(invoiceOutstanding, locale)}`,
            ]
              .filter(Boolean)
              .join(' · ')}
            action={
              <div className="flex flex-wrap items-center gap-3">
                {canSendViaLine(invoice) ? (
                  <SendBillViaLine invoiceId={invoice.id} invoiceNumber={invoice.invoice_number} />
                ) : null}
                <InvoiceActions
                  roomId={detail.room.id}
                  invoiceId={invoice.id}
                  // A paid bill cannot be voided: the payment would stay on it, and
                  // a reissued bill would charge the tenant twice.
                  canCancel={canCancel && invoice.status !== 'cancelled' && paid === 0}
                  canDelete={canDeleteInvoices && !hasPayments}
                />
              </div>
            }
          >
            <Table
              head={
                <tr>
                  <TH>{t('billing.description')}</TH>
                  <TH numeric>{t('billing.quantity')}</TH>
                  <TH numeric>{t('billing.unitPrice')}</TH>
                  <TH numeric>{t('common.amount')}</TH>
                </tr>
              }
            >
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <TD>
                    <span className="font-medium">{t(`invoiceItemType.${item.type}`)}</span>
                    {item.description ? (
                      <span className="text-ink-subtle text-caption block">{item.description}</span>
                    ) : null}
                  </TD>
                  <TD numeric>{formatAmount(item.quantity, locale)}</TD>
                  <TD numeric>{formatAmount(item.unit_price, locale)}</TD>
                  <TD numeric className="font-medium">
                    {item.type === 'discount' ? '-' : ''}
                    {formatTHB(item.amount, locale)}
                  </TD>
                </tr>
              ))}
            </Table>

            <CardBody className="border-border bg-surface-muted border-t">
              <dl className="ml-auto max-w-xs space-y-1 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-muted">{t('billing.subtotal')}</dt>
                  <dd className="tabular-nums">{formatTHB(invoice.subtotal, locale)}</dd>
                </div>
                {invoice.discount > 0 ? (
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted">{t('billing.discount')}</dt>
                    <dd className="tabular-nums">-{formatTHB(invoice.discount, locale)}</dd>
                  </div>
                ) : null}
                <div className="border-border flex justify-between gap-4 border-t pt-1 font-semibold">
                  <dt>{t('billing.total')}</dt>
                  <dd className="tabular-nums">{formatTHB(invoice.total, locale)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-muted">{t('billing.paid')}</dt>
                  <dd className="tabular-nums">{formatTHB(paid, locale)}</dd>
                </div>
                <div className="flex justify-between gap-4 font-semibold">
                  <dt>{t('billing.outstanding')}</dt>
                  <dd className="tabular-nums">{formatTHB(invoiceOutstanding, locale)}</dd>
                </div>
              </dl>

              {hasPayments ? (
                <div className="mt-4">
                  <h3 className="text-ink-muted text-caption font-medium">
                    {t('payments.history')}
                  </h3>
                  <ul className="divide-border mt-1 divide-y text-sm">
                    {invoice.payments.map((payment) => (
                      <li key={payment.id} className="flex flex-wrap items-center gap-x-3 py-1.5">
                        <span>{formatDate(payment.payment_date, locale)}</span>
                        <span className="text-ink-muted">
                          {t(`paymentMethod.${payment.payment_method}`)}
                        </span>
                        <Badge tone={PAYMENT_TONE[payment.status]}>
                          {t(`paymentStatus.${payment.status}`)}
                        </Badge>
                        <span className="ml-auto font-medium tabular-nums">
                          {formatTHB(payment.amount, locale)}
                        </span>
                        {payment.status === 'confirmed' ? (
                          <Link
                            href={`/payments/${payment.id}/receipt`}
                            className="text-brand-blue-deep text-caption underline"
                          >
                            {t('payments.receipt')}
                          </Link>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {canRecordPayment && invoice.status !== 'cancelled' && invoiceOutstanding > 0 ? (
                <RecordPaymentForm
                  roomId={detail.room.id}
                  invoiceId={invoice.id}
                  outstanding={invoiceOutstanding}
                  locale={locale}
                />
              ) : null}
            </CardBody>
          </CollapsibleInvoiceCard>
        );
      })}
    </div>
  );
}
