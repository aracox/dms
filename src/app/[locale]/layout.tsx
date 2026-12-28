import type { Metadata } from 'next';
import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Inter, JetBrains_Mono, Noto_Sans_Thai } from 'next/font/google';
import { notFound } from 'next/navigation';
import Script from 'next/script';
import type { ReactNode } from 'react';

import { NativeValidationMessages } from '@/components/ui/NativeValidationMessages';
import { routing } from '@/i18n/routing';
import { APPEARANCE_INIT_SCRIPT } from '@/lib/appearance/appearance';

import '../globals.css';

// Joe UI type: Inter for Latin and figures, Noto Sans Thai for Thai (the
// stack falls through per glyph), JetBrains Mono for codes and numbers.
const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-inter',
});

const notoThai = Noto_Sans_Thai({
  subsets: ['thai'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-noto-thai',
});

/** Meter readings, invoice numbers, card UIDs: digits and IDs only. */
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-jetbrains',
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'app' });

  return {
    title: t('name'),
    description: t('tagline'),
    robots: { index: false, follow: false },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) notFound();

  // Enables static rendering for this locale.
  setRequestLocale(locale);

  return (
    // suppressHydrationWarning on html/body only: browser extensions inject
    // attributes onto these two elements before React hydrates (ColorZilla adds
    // cz-shortcut-listen, Grammarly adds data-gr-*), which React otherwise
    // reports as a mismatch. It suppresses the warning for these elements'
    // own attributes, not for the tree inside them.
    <html
      lang={locale}
      className={`${inter.variable} ${notoThai.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased" suppressHydrationWarning>
        <Script id="appearance-preference" strategy="beforeInteractive">
          {APPEARANCE_INIT_SCRIPT}
        </Script>
        <NextIntlClientProvider>
          <NativeValidationMessages />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
