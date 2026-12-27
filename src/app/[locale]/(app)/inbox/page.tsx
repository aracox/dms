import { getTranslations, setRequestLocale } from 'next-intl/server';

import { PageHeader } from '@/components/layout/AppShell';
import { LineMessageText, LineQuota } from '@/components/line/LineInboxParts';
import { LineListLive } from '@/components/line/LineThreadControls';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { getLineMessageQuota } from '@/lib/line/client';
import { getLineConversations } from '@/lib/line/queries';
import { assertCan } from '@/lib/permissions';
import { getCurrentProfile } from '@/lib/supabase/server';
import { formatDateTime } from '@/lib/utils/date';

export default async function LineInboxPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const typedLocale = locale as Locale;

  const profile = await getCurrentProfile();
  assertCan(profile?.role, 'tenants:write');

  const t = await getTranslations();
  const [conversations, quota] = await Promise.all([getLineConversations(), getLineMessageQuota()]);

  return (
    <>
      <PageHeader
        title={t('inbox.title')}
        description={t('inbox.subtitle')}
        action={<LineQuota quota={quota} />}
      />

      <Card>
        {conversations.length === 0 ? (
          <div className="p-3">
            <EmptyState message={t('inbox.empty')} />
          </div>
        ) : (
          <ul className="divide-border divide-y">
            {conversations.map((conversation) => (
              <li key={conversation.tenant_id}>
                <Link
                  href={`/inbox/${conversation.tenant_id}`}
                  className="hover:bg-surface-sunken flex items-start gap-3 px-4 py-3 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-ink text-body truncate font-medium">
                        {conversation.full_name}
                      </span>
                      {conversation.room_number ? (
                        <Badge>{t('inbox.room', { room: conversation.room_number })}</Badge>
                      ) : null}
                    </div>
                    <p className="text-ink-muted text-body-sm mt-0.5 truncate">
                      {conversation.last_direction === 'out' ? `${t('inbox.dormPrefix')}: ` : null}
                      <LineMessageText
                        kind={conversation.last_kind}
                        text={conversation.last_text}
                      />
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-ink-subtle text-caption">
                      {formatDateTime(conversation.last_at, typedLocale)}
                    </span>
                    {conversation.unread_count > 0 ? (
                      <Badge tone="red">
                        {t('inbox.unread', { count: conversation.unread_count })}
                      </Badge>
                    ) : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <LineListLive />
    </>
  );
}
