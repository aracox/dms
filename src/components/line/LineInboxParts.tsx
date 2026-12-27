import { useTranslations } from 'next-intl';

import type { LineMessageKind } from '@/types/database';

/** This month's LINE push usage; nothing when LINE cannot be reached. */
export function LineQuota({ quota }: { quota: { limit: number | null; used: number } | null }) {
  const t = useTranslations();
  if (!quota) return null;
  return (
    <p className="text-ink-muted text-body-sm">
      {quota.limit === null
        ? t('inbox.quotaUnlimited', { used: quota.used })
        : t('inbox.quota', { used: quota.used, limit: quota.limit })}
    </p>
  );
}

/**
 * A message's text, or a placeholder for stickers, photos and other media --
 * followed by its caption when the app stored one (a bill image's number).
 */
export function LineMessageText({ kind, text }: { kind: LineMessageKind; text: string | null }) {
  const t = useTranslations();
  if (kind === 'text') return <>{text}</>;
  return (
    <>
      <span className="italic">{t(`inbox.kind.${kind}`)}</span>
      {text ? ` · ${text}` : null}
    </>
  );
}
