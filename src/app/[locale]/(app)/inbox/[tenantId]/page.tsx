import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { PageHeader } from '@/components/layout/AppShell';
import { LineMessageText, LineQuota } from '@/components/line/LineInboxParts';
import { LineThreadLive, LineThreadReply } from '@/components/line/LineThreadControls';
import { Card, CardBody } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { getLineMessageQuota } from '@/lib/line/client';
import { getLineThread } from '@/lib/line/queries';
import { assertCan } from '@/lib/permissions';
import { getCurrentProfile } from '@/lib/supabase/server';
import { cn } from '@/lib/utils/cn';
import { formatDateTime } from '@/lib/utils/date';

export default async function LineThreadPage({
  params,
}: {
  params: Promise<{ locale: string; tenantId: string }>;
}) {
  const { locale, tenantId } = await params;
  setRequestLocale(locale);
  const typedLocale = locale as Locale;

  const profile = await getCurrentProfile();
  assertCan(profile?.role, 'tenants:write');

  const t = await getTranslations();
  const [thread, quota] = await Promise.all([getLineThread(tenantId), getLineMessageQuota()]);
  if (!thread) notFound();

  return (
    <>
      <p className="mb-2">
        <Link href="/inbox" className="text-brand-blue-deep text-body-sm underline">
          {t('inbox.back')}
        </Link>
      </p>
      <PageHeader
        title={thread.tenant.full_name}
        description={
          thread.room ? (
            <Link href={`/rooms/${thread.room.id}`} className="text-brand-blue-deep underline">
              {t('inbox.room', { room: thread.room.room_number })}
            </Link>
          ) : null
        }
        action={<LineQuota quota={quota} />}
      />

      <Card>
        <CardBody>
          {thread.messages.length === 0 ? (
            <EmptyState message={t('inbox.empty')} />
          ) : (
            <ol className="space-y-3">
              {thread.messages.map((message) => {
                const outgoing = message.direction === 'out';
                const sender = outgoing
                  ? message.sent_by
                    ? t('inbox.dormPrefix')
                    : t('inbox.automatic')
                  : thread.tenant.full_name;
                return (
                  <li
                    key={message.id}
                    className={cn('flex', outgoing ? 'justify-end' : 'justify-start')}
                  >
                    <div
                      className={cn(
                        'max-w-[80%] rounded-lg px-3 py-2',
                        outgoing ? 'bg-brand-blue-soft' : 'bg-surface-sunken',
                      )}
                    >
                      {message.image_path ? (
                        <a
                          href={`/api/line/messages/${message.id}/image`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mb-2 block"
                        >
                          {/* A stored PNG served as is; next/image adds nothing here. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/line/messages/${message.id}/image`}
                            alt={message.text ?? t('inbox.kind.image')}
                            loading="lazy"
                            className="border-border w-60 max-w-full rounded-md border"
                          />
                        </a>
                      ) : null}
                      <p className="text-ink text-body break-words whitespace-pre-wrap">
                        <LineMessageText kind={message.kind} text={message.text} />
                      </p>
                      <p className="text-ink-subtle text-caption mt-1">
                        {sender} · {formatDateTime(message.created_at, typedLocale)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <p className="text-ink-subtle text-caption mt-4">{t('inbox.mediaAndOaNote')}</p>

          {thread.tenant.linked ? (
            <LineThreadReply tenantId={thread.tenant.id} />
          ) : (
            <p className="text-ink-muted text-body-sm mt-3">{t('inbox.notLinked')}</p>
          )}
        </CardBody>
      </Card>

      <LineThreadLive tenantId={thread.tenant.id} />
    </>
  );
}
