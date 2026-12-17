'use client';

import type { MyMfaResetResponse } from '@efp/contracts';
import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Alert, Button, Card } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useFormatter } from '@/components/time-zone';
import { useErrorText } from '@/lib/use-error-text';

/**
 * An open two-step reset on this account. Shown on every signed-in device so the real owner
 * can stop a reset they didn't ask for.
 */
export function OpenResetBanner({
  request,
}: {
  request: NonNullable<MyMfaResetResponse['request']>;
}) {
  const t = useTranslations('mfaReset');
  const format = useFormatter();
  const errorText = useErrorText();
  const [state, setState] = useState<'idle' | 'pending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  if (state === 'done') return <Alert tone="success">{t('bannerCancelled')}</Alert>;

  const detail =
    request.status === 'approved' && request.executesAt
      ? t('bannerApproved', {
          date: format.dateTime(new Date(request.executesAt), {
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
        })
      : request.status === 'awaiting_email'
        ? t('bannerAwaiting')
        : t('bannerReview');

  return (
    <Card className="flex flex-col gap-3 border-warning/50">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
        <div>
          <p className="font-semibold">{t('bannerTitle')}</p>
          <p className="text-sm text-ink-muted">{detail}</p>
        </div>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <Button
        variant="secondary"
        className="self-start"
        loading={state === 'pending'}
        onClick={async () => {
          setState('pending');
          setError(null);
          try {
            await apiPost('/me/mfa-reset/cancel', {});
            setState('done');
          } catch (err) {
            setError(errorText.message(err));
            setState('idle');
          }
        }}
      >
        {t('bannerCancel')}
      </Button>
    </Card>
  );
}
