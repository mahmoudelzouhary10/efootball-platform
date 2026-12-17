'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Alert, Button, buttonClass } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useErrorText } from '@/lib/use-error-text';

/**
 * A one-time email link that the user acts on with a button press (never on page load), so
 * link scanners that prefetch emails can't use it.
 */
export function TokenAction({
  token,
  endpoint,
  body,
  button,
  done,
}: {
  token: string | null;
  endpoint: string;
  body: string;
  button: string;
  done: string;
}) {
  const t = useTranslations('mfaReset');
  const errorText = useErrorText();
  const [state, setState] = useState<'idle' | 'pending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  if (!token) return <Alert tone="error">{t('missingToken')}</Alert>;
  if (state === 'done') {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">{done}</Alert>
        <Link href="/login" className={buttonClass('secondary')}>
          {t('continue')}
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-muted">{body}</p>
      {error && <Alert tone="error">{error}</Alert>}
      <Button
        loading={state === 'pending'}
        onClick={async () => {
          setState('pending');
          setError(null);
          try {
            await apiPost(endpoint, { token });
            setState('done');
          } catch (err) {
            setError(errorText.message(err));
            setState('idle');
          }
        }}
      >
        {button}
      </Button>
    </div>
  );
}
