import { getTranslations, setRequestLocale } from 'next-intl/server';

import { AppLogo } from '@/components/layout/AppLogo';
import { LocaleSwitcher } from '@/components/layout/LocaleSwitcher';
import { Link } from '@/i18n/navigation';

import { ForgotPasswordForm } from './ForgotPasswordForm';

export default async function ForgotPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ expired?: string }>;
}) {
  const { locale } = await params;
  const { expired } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations();

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="glass border-border w-full max-w-md overflow-hidden rounded-xl border shadow-xl">
        <div className="border-border border-b px-6 py-8 text-center sm:px-8">
          <AppLogo size={56} className="mx-auto rounded-lg" />
          <h1 className="text-ink font-display text-h3 mt-3">{t('auth.forgotPasswordTitle')}</h1>
          <p className="text-ink-muted text-body-sm mt-0.5">{t('auth.forgotPasswordSubtitle')}</p>
        </div>

        <div className="glass-surface px-6 py-7 sm:px-8">
          {expired ? (
            <p
              role="alert"
              className="border-brand-red bg-brand-red-soft text-brand-red-deep text-caption mb-4 rounded-md border px-3 py-2"
            >
              {t('auth.resetLinkInvalid')}
            </p>
          ) : null}
          <ForgotPasswordForm />
          <p className="mt-4 text-center">
            <Link href="/login" className="text-brand-blue-deep text-caption underline">
              {t('auth.backToSignIn')}
            </Link>
          </p>
        </div>

        <div className="border-border flex justify-center border-t px-6 py-4">
          <LocaleSwitcher />
        </div>
      </div>
    </main>
  );
}
