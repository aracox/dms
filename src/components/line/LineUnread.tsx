'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { usePathname } from '@/i18n/navigation';

/** How often LINE views check for new messages. There is no realtime feed. */
export const LINE_POLL_MS = 15_000;

const LineUnreadContext = createContext<{ count: number; refresh: () => void }>({
  count: 0,
  refresh: () => {},
});

/** The current unread count, or null when it cannot be had (offline, a deploy in progress). */
async function fetchUnreadCount(): Promise<number | null> {
  try {
    const response = await fetch('/api/line/unread', { cache: 'no-store' });
    if (!response.ok) return null;
    const body = (await response.json()) as { count: number };
    return body.count;
  } catch {
    return null;
  }
}

/**
 * Polls the unread LINE count once for the whole app shell (the desktop
 * sidebar and the mobile drawer both read it), on every navigation and every
 * LINE_POLL_MS while the tab is visible. Disabled for roles without the inbox.
 */
export function LineUnreadProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const [count, setCount] = useState(0);
  const pathname = usePathname();

  const refresh = useCallback(() => {
    if (!enabled || document.hidden) return;
    void fetchUnreadCount().then((latest) => {
      if (latest !== null) setCount(latest);
    });
  }, [enabled]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, LINE_POLL_MS);
    return () => clearInterval(timer);
  }, [refresh, pathname]);

  return (
    <LineUnreadContext.Provider value={{ count, refresh }}>{children}</LineUnreadContext.Provider>
  );
}

export function useLineUnread() {
  return useContext(LineUnreadContext);
}
