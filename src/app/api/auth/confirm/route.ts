import { hasLocale } from 'next-intl';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';

import { routing } from '@/i18n/routing';
import { createClient } from '@/lib/supabase/server';

/**
 * Landing point of the password-reset email. Trades the link's one-time
 * credential for a session, then sends the user to set a new password.
 *
 * Accepts both forms Supabase can send: `code` (the default email template;
 * PKCE, so it only works in the browser that requested the link) and
 * `token_hash` (an email template edited to link here directly; works on any
 * device).
 *
 * Lives under /api so the proxy, which bounces signed-out requests to the
 * login page, never sees it.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const requested = params.get('locale');
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const code = params.get('code');
  const tokenHash = params.get('token_hash');

  const supabase = await createClient();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash) {
    ok = !(await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash })).error;
  }

  redirect(ok ? `/${locale}/change-password` : `/${locale}/forgot-password?expired=1`);
}
