'use client';

import { useEffect } from 'react';

import { useRouter } from '@/i18n/navigation';
import { markLineThreadReadAction } from '@/lib/tenants/actions';

import { LineMessageForm } from './LineMessageForm';
import { LINE_POLL_MS, useLineUnread } from './LineUnread';

/**
 * Keeps an open thread current: marks incoming messages read now and on every
 * tick (so a message that arrives while staff watch is not left unread),
 * updates the sidebar badge to match, then re-renders the server page. Skips
 * ticks while the tab is hidden.
 */
export function LineThreadLive({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const { refresh: refreshUnread } = useLineUnread();

  useEffect(() => {
    void markLineThreadReadAction(tenantId).then(refreshUnread);
    const timer = setInterval(async () => {
      if (document.hidden) return;
      await markLineThreadReadAction(tenantId);
      refreshUnread();
      router.refresh();
    }, LINE_POLL_MS);
    return () => clearInterval(timer);
  }, [tenantId, router, refreshUnread]);

  return null;
}

/** Keeps the conversation list current: re-renders it every tick while the tab is visible. */
export function LineListLive() {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, LINE_POLL_MS);
    return () => clearInterval(timer);
  }, [router]);

  return null;
}

/** The reply box; the thread re-renders as soon as LINE accepts a reply. */
export function LineThreadReply({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  return <LineMessageForm tenantId={tenantId} onSent={() => router.refresh()} />;
}
