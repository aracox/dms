'use client';

import { useEffect } from 'react';

import { useRouter } from '@/i18n/navigation';
import { markLineThreadReadAction } from '@/lib/tenants/actions';

import { LineMessageForm } from './LineMessageForm';

/** How often an open thread checks for new messages. There is no realtime feed. */
const REFRESH_MS = 15_000;

/**
 * Keeps an open thread current: marks incoming messages read now and on every
 * refresh (so a message that arrives while staff watch is not left unread),
 * then re-renders the server page. Skips ticks while the tab is hidden.
 */
export function LineThreadLive({ tenantId }: { tenantId: string }) {
  const router = useRouter();

  useEffect(() => {
    void markLineThreadReadAction(tenantId);
    const timer = setInterval(async () => {
      if (document.hidden) return;
      await markLineThreadReadAction(tenantId);
      router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [tenantId, router]);

  return null;
}

/** The reply box; the thread re-renders as soon as LINE accepts a reply. */
export function LineThreadReply({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  return <LineMessageForm tenantId={tenantId} onSent={() => router.refresh()} />;
}
