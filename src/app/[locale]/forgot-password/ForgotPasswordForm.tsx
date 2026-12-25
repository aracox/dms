'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { RequiredMark } from '@/components/ui/RequiredMark';
import { forgotPasswordAction, type ForgotPasswordState } from '@/lib/auth/actions';

const INITIAL_STATE: ForgotPasswordState = { error: null, sent: false };

export function ForgotPasswordForm() {
  const t = useTranslations();
  const [state, formAction, isPending] = useActionState(forgotPasswordAction, INITIAL_STATE);

  if (state.sent) {
    return (
      <p
        role="status"
        className="border-brand-green bg-brand-green-soft text-brand-green-deep text-caption rounded-md border px-3 py-2"
      >
        {t('auth.resetLinkSent')}
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="email" className="text-ink text-body-sm block font-medium">
          {t('auth.email')}
          <RequiredMark />
        </label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="mt-1"
        />
      </div>

      {state.error ? (
        <p
          role="alert"
          className="border-brand-red bg-brand-red-soft text-brand-red-deep text-caption rounded-md border px-3 py-2"
        >
          {t(state.error)}
        </p>
      ) : null}

      <Button variant="primary" size="md" type="submit" disabled={isPending} className="w-full">
        {isPending ? t('auth.sendingResetLink') : t('auth.sendResetLink')}
      </Button>
    </form>
  );
}
