'use server';

import { getLocale } from 'next-intl/server';
import { headers } from 'next/headers';

import { redirect } from '@/i18n/navigation';
import { env } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export interface SignInState {
  error: string | null;
}

/**
 * Sign in with Supabase Auth.
 *
 * Returns a translation key rather than a message, so the form renders it in the
 * user's language. Supabase's own error text is deliberately not surfaced: it is
 * English-only and can distinguish "no such user" from "wrong password".
 */
export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) return { error: 'auth.invalidCredentials' };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data.user) return { error: 'auth.invalidCredentials' };

  // A user without a profile row has not been granted access yet.
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, is_active')
    .eq('id', data.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { error: 'auth.noProfile' };
  }

  const locale = await getLocale();
  redirect({ href: '/dashboard', locale });

  // redirect() throws. This return exists only because next-intl does not type
  // it as `never`.
  return { error: null };
}

export interface ChangePasswordState {
  error: string | null;
}

/**
 * Sets a new password for the signed-in user, clears `must_change_password`,
 * then signs them out so they have to log back in with the new password.
 *
 * No current-password check: the caller already holds a valid session (either
 * from just signing in with a temporary password, or from an existing
 * session in Settings), and Supabase's own session is the identity proof.
 */
export async function changePasswordAction(
  _previous: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const password = String(formData.get('password') ?? '');
  const confirmPassword = String(formData.get('confirmPassword') ?? '');

  if (password.length < 6) return { error: 'auth.passwordTooShort' };
  if (password !== confirmPassword) return { error: 'auth.passwordMismatch' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: 'auth.invalidCredentials' };

  const { error: updateError } = await supabase.auth.updateUser({ password });
  if (updateError) return { error: 'auth.passwordChangeFailed' };

  await supabase.from('profiles').update({ must_change_password: false }).eq('id', user.id);
  await supabase.auth.signOut();

  const locale = await getLocale();
  redirect({ href: '/login?passwordChanged=1', locale });

  // redirect() throws. This return exists only because next-intl does not type
  // it as `never`.
  return { error: null };
}

export interface ForgotPasswordState {
  error: string | null;
  sent: boolean;
}

/**
 * Emails a password-reset link. The link lands on /api/auth/confirm, which
 * signs the user in and sends them to /change-password.
 *
 * Reports "sent" whether or not the email has an account: Supabase does not
 * say, and the form must not either.
 *
 * The link's base is the request's own origin, so it works on localhost and
 * every Vercel domain without config. Next.js rejects a Server Action whose
 * Origin does not match its Host, and Supabase only honours redirect URLs on
 * its allow-list, so a forged Origin cannot point the link elsewhere.
 */
export async function forgotPasswordAction(
  _previous: ForgotPasswordState,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const email = String(formData.get('email') ?? '').trim();
  if (!email) return { error: 'auth.emailRequired', sent: false };

  const locale = await getLocale();
  const origin = (await headers()).get('origin') ?? env.NEXT_PUBLIC_SITE_URL;

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/api/auth/confirm?locale=${locale}`,
  });

  if (error) return { error: 'auth.resetLinkFailed', sent: false };
  return { error: null, sent: true };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const locale = await getLocale();
  redirect({ href: '/login', locale });
}
