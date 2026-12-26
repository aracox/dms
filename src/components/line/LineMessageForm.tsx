'use client';

import { CheckCircle2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Input';
import { sendLineMessageAction } from '@/lib/tenants/actions';

/**
 * Free-form message to a linked tenant's LINE. Controlled, so a failed send
 * keeps what was typed; cleared only once LINE accepts it.
 */
export function LineMessageForm({
  tenantId,
  onSent,
}: {
  tenantId: string;
  /** Called once LINE accepts the message, e.g. to refresh a thread. */
  onSent?: () => void;
}) {
  const t = useTranslations();
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSend() {
    setPending(true);
    setError(null);
    setSent(false);

    const formData = new FormData();
    formData.set('tenant_id', tenantId);
    formData.set('message', message);

    const result = await sendLineMessageAction({ error: null }, formData);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setMessage('');
    setSent(true);
    onSent?.();
  }

  const inputId = `line-message-${tenantId}`;

  return (
    <div className="mt-3 space-y-1">
      <label htmlFor={inputId} className="text-ink-subtle text-caption block">
        {t('tenant.lineSendMessage')}
      </label>
      <Textarea
        id={inputId}
        rows={3}
        maxLength={5000}
        value={message}
        onChange={(event) => {
          setMessage(event.target.value);
          setSent(false);
        }}
        disabled={pending}
      />
      <p className="text-ink-subtle text-caption">{t('tenant.lineQuotaNote')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={handleSend}
          disabled={pending || !message.trim()}
        >
          {pending ? t('tenant.lineSending') : t('tenant.lineSend')}
        </Button>
        {sent ? (
          <span
            role="status"
            className="text-brand-green-deep text-caption flex items-center gap-1"
          >
            <CheckCircle2 size={12} aria-hidden="true" />
            {t('tenant.lineMessageSent')}
          </span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-brand-red-deep text-caption">
          {t(error)}
        </p>
      ) : null}
    </div>
  );
}
