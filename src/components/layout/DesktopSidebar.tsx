'use client';

import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils/cn';
import type { AppRole } from '@/types/database';

import { AppLogo } from './AppLogo';
import { Sidebar } from './Sidebar';
import { SidebarToggleButton } from './SidebarToggleButton';
import { useSidebar } from './SidebarState';

export function DesktopSidebar({ role }: { role: AppRole | null }) {
  const t = useTranslations();
  const { hidden } = useSidebar();

  return (
    <aside
      className={cn('app-sidebar glass hidden shrink-0 py-3 lg:block', hidden ? 'px-2' : 'px-3')}
    >
      <div
        className={cn(
          'mb-4 flex min-h-8 items-center gap-2',
          hidden ? 'flex-col' : 'justify-between px-2',
        )}
      >
        <Link
          href="/dashboard"
          aria-label={t('app.name')}
          className={cn(
            'text-ink flex min-w-0 items-center gap-2 text-sm font-medium',
            hidden && 'justify-center',
          )}
        >
          <AppLogo size={28} />
          {!hidden && t('app.name')}
        </Link>
        <SidebarToggleButton />
      </div>

      {!hidden && <Sidebar role={role} />}
    </aside>
  );
}
