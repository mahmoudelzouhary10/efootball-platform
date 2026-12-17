'use client';

import { useTranslations } from '@/lib/copy';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ApiError, apiPost } from '@/lib/api';
import { useErrorText } from '@/lib/use-error-text';
import { ConfirmDialog } from './dialog';
import { CodeField } from './code-field';

/**
 * Step-up for sensitive actions. `withStepUp(fn)` runs fn; if the API answers STEP_UP_REQUIRED
 * it asks for a fresh code, sends it to POST /auth/step-up, and runs fn once more. Cancelling
 * the dialog rejects with the original error. Render `stepUpDialog` once in the component.
 */
export function useStepUp(): {
  withStepUp: <T>(fn: () => Promise<T>) => Promise<T>;
  stepUpDialog: ReactNode;
} {
  const t = useTranslations('stepUp');
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const waiter = useRef<{ resolve: () => void; reject: (e: unknown) => void } | null>(null);
  const original = useRef<unknown>(null);

  const askForCode = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        waiter.current = { resolve, reject };
        setCode('');
        setError(null);
        setOpen(true);
      }),
    [],
  );

  const withStepUp = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (err) {
        if (!(err instanceof ApiError) || err.code !== 'STEP_UP_REQUIRED') throw err;
        original.current = err;
        await askForCode();
        return fn();
      }
    },
    [askForCode],
  );

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await apiPost('/auth/step-up', { code });
      setOpen(false);
      waiter.current?.resolve();
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setPending(false);
    }
  }

  function close() {
    if (!open) return;
    setOpen(false);
    waiter.current?.reject(original.current);
  }

  const stepUpDialog = (
    <ConfirmDialog
      open={open}
      title={t('title')}
      body={t('body')}
      confirmLabel={t('confirm')}
      loading={pending}
      error={error}
      onConfirm={confirm}
      onClose={close}
    >
      {open && <CodeField id="step-up-code" value={code} onChange={setCode} allowRecovery />}
    </ConfirmDialog>
  );

  return { withStepUp, stepUpDialog };
}
