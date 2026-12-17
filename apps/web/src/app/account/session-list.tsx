'use client';

import type { SessionItem } from '@efp/contracts';
import { Monitor, ShieldCheck } from 'lucide-react';
import { useTranslations } from '@/lib/copy';
import { useFormatter } from '@/components/time-zone';
import { Alert, Button, Chip } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useAction } from '@/lib/use-action';

export function SessionList({ items }: { items: SessionItem[] }) {
  const t = useTranslations('sessionsList');
  const format = useFormatter();
  const { run, pending, error } = useAction();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <ul className="flex flex-col divide-y divide-line">
        {items.map((s) => (
          <li
            key={s.id}
            className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <Monitor className="mt-0.5 size-5 shrink-0 text-ink-faint" aria-hidden />
              <div>
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {s.device}
                  {s.current && <Chip tone="green">{t('current')}</Chip>}
                  {s.mfaVerified && (
                    <Chip tone="green" icon={<ShieldCheck className="size-3.5" aria-hidden />}>
                      {t('withCode')}
                    </Chip>
                  )}
                </p>
                <p className="flex flex-wrap gap-x-4 text-xs text-ink-muted">
                  <span>{t('lastActive', { date: when(s.lastSeenAt) })}</span>
                  <span dir="ltr">{t('network', { hint: s.networkHint })}</span>
                </p>
              </div>
            </div>
            {!s.current && (
              <Button
                variant="ghost"
                size="sm"
                loading={pending === s.id}
                onClick={() => run(s.id, () => apiPost(`/auth/sessions/${s.id}/revoke`))}
              >
                {t('revoke')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
