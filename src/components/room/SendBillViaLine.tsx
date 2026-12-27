'use client';

import { CheckCircle2, MessageCircle } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { sendBillViaLineAction } from '@/lib/line/actions';

/**
 * Send a bill to the tenant's LINE as an image, after reviewing it: the
 * button opens the rendered image, and only the Send button inside pushes it.
 */
export function SendBillViaLine({
  invoiceId,
  invoiceNumber,
}: {
  invoiceId: string;
  invoiceNumber: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  // A fresh render on every open, so the preview follows any edit to the bill.
  const [previewKey, setPreviewKey] = useState(0);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  function openPreview() {
    setPreviewKey(Date.now());
    setPreviewFailed(false);
    setError(null);
    setSent(false);
    setOpen(true);
  }

  async function handleSend() {
    setPending(true);
    setError(null);
    const result = await sendBillViaLineAction(invoiceId);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSent(true);
  }

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={openPreview}>
        <MessageCircle size={14} aria-hidden="true" />
        {t('lineBill.sendViaLine')}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t('lineBill.previewTitle')}
        subtitle={t('lineBill.previewSubtitle')}
        closeLabel={t('common.close')}
        footer={
          <div className="space-y-2">
            <p className="text-ink-subtle text-caption">{t('tenant.lineQuotaNote')}</p>
            {error ? (
              <p role="alert" className="text-brand-red-deep text-caption">
                {t(error)}
              </p>
            ) : null}
            {sent ? (
              <p
                role="status"
                className="text-brand-green-deep text-body-sm flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} aria-hidden="true" />
                {t('lineBill.sent')}
              </p>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="md"
                className="w-full"
                onClick={handleSend}
                disabled={pending || previewFailed}
              >
                {pending ? t('tenant.lineSending') : t('lineBill.send')}
              </Button>
            )}
          </div>
        }
      >
        {previewFailed ? (
          <p role="alert" className="text-brand-red-deep text-body-sm">
            {t('lineBill.previewFailed')}
          </p>
        ) : (
          // A server-rendered PNG of exactly what will be sent; next/image adds nothing here.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={previewKey}
            src={`/${locale}/invoices/${invoiceId}/line-image?v=${previewKey}`}
            alt={t('lineBill.imageAlt', { number: invoiceNumber })}
            className="border-border w-full rounded-lg border"
            onError={() => setPreviewFailed(true)}
          />
        )}
      </Drawer>
    </>
  );
}
