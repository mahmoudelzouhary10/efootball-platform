'use client';

import {
  EVIDENCE_MAX_FILES,
  STATEMENT_MAX,
  STATEMENT_MIN,
  type MyVerificationResponse,
  type VerificationMethodName,
} from '@efp/contracts';
import { ImagePlus, ShieldCheck, ShieldQuestion, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert, Button, Card, Chip, Field, TextArea } from '@/components/ui';
import { apiPost, apiUploadImage } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useFormatter } from '@/components/time-zone';
import { useErrorText } from '@/lib/use-error-text';

const OPEN = ['awaiting_player', 'submitted'];

/** The player's side of verification. The API decides every rule; this explains the steps. */
export function VerifyPanel({ data }: { data: MyVerificationResponse }) {
  const t = useTranslations('gameId');
  const format = useFormatter();
  const errorText = useErrorText();
  const router = useRouter();
  const identity = data.identity!;
  const request = data.request;
  const open =
    request && OPEN.includes(request.status) && identity.status === 'pending_verification';
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);
  const [appeal, setAppeal] = useState('');

  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    setPending(key);
    setError(null);
    setFieldErrors({});
    try {
      await fn();
      if (done) setNotice(done);
      router.refresh();
    } catch (err) {
      setError(errorText.message(err));
      setFieldErrors(errorText.fields(err));
    } finally {
      setPending(null);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const url = String(form.get('recordingUrl') ?? '').trim();
    const note = String(form.get('note') ?? '').trim();
    await run(
      'submit',
      () =>
        apiPost('/me/game-id/verification/submit', {
          evidenceMediaIds: files.map((f) => f.id),
          recordingUrl: url || null,
          note: note || null,
        }),
      t('sent'),
    );
  }

  async function addFile(file: File | undefined) {
    if (!file) return;
    await run('upload', async () => {
      const media = await apiUploadImage('verification_evidence', file);
      setFiles((f) => [...f, { id: media.id, name: file.name }]);
    });
  }

  const verified = identity.status === 'verified';
  return (
    <>
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-ink-muted">{t('current')}</p>
            <p className="kit-tag text-2xl" dir="ltr">
              {identity.gameId}
            </p>
          </div>
          <Chip
            tone={
              verified ? 'green' : identity.status === 'pending_verification' ? 'gold' : 'neutral'
            }
            icon={
              verified ? (
                <ShieldCheck className="size-3.5" aria-hidden />
              ) : (
                <ShieldQuestion className="size-3.5" aria-hidden />
              )
            }
          >
            {t(`status.${identity.status}`)}
          </Chip>
        </div>
        {notice && <Alert tone="success">{notice}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        {request?.decisionReason && !open && (
          <p className="text-sm text-ink-muted">
            {t('decision', { reason: request.decisionReason })}
          </p>
        )}
      </Card>

      {open && request ? (
        <Card className="flex flex-col gap-4">
          <div>
            <p className="text-sm text-ink-muted">{t('yourCode')}</p>
            <p className="mt-1 select-all font-display text-3xl font-bold tracking-wider" dir="ltr">
              {request.challengeCode}
            </p>
            <p className="mt-2 text-sm text-ink-muted">
              {t('codeHelp', {
                date: format.dateTime(new Date(request.expiresAt), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })}
            </p>
          </div>
          <p className="text-sm">
            <span className="font-semibold">{t(`method.${request.method}`)}. </span>
            {t(`steps.${request.method}`)}
          </p>
          {request.method !== 'live_call' && (
            <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
              {request.method === 'recording' && (
                <Field
                  id="recordingUrl"
                  name="recordingUrl"
                  type="url"
                  dir="ltr"
                  label={t('recordingUrl')}
                  hint={t('recordingUrlHint')}
                  maxLength={500}
                  error={fieldErrors.recordingUrl}
                />
              )}
              <div>
                <p className="text-sm font-medium">{t('screenshots')}</p>
                <p className="text-xs text-ink-muted">{t('screenshotsHint')}</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {files.map((f) => (
                    <li key={f.id}>
                      <Chip>
                        <span className="max-w-40 truncate">{f.name}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${f.name}`}
                          className="ms-1 grid size-6 place-items-center"
                          onClick={() => setFiles((all) => all.filter((x) => x.id !== f.id))}
                        >
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </Chip>
                    </li>
                  ))}
                </ul>
                {files.length < EVIDENCE_MAX_FILES && (
                  <label className="mt-2 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-4 text-sm hover:bg-surface-2">
                    <ImagePlus className="size-4" aria-hidden />
                    {t('screenshots')}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void addFile(file);
                      }}
                    />
                  </label>
                )}
              </div>
              <TextArea id="note" name="note" label={t('note')} maxLength={500} rows={2} />
              <Button type="submit" loading={pending === 'submit'} className="self-start">
                {t('send')}
              </Button>
            </form>
          )}
          <Button
            variant="ghost"
            className="self-start"
            loading={pending === 'cancel'}
            onClick={() => run('cancel', () => apiPost('/me/game-id/verification/cancel', {}))}
          >
            {t('cancel')}
          </Button>
        </Card>
      ) : (
        ['unverified', 'rejected', 'reverification_required'].includes(identity.status) && (
          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{t('chooseMethod')}</h2>
            <ul className="flex flex-col gap-3">
              {data.config.methods.map((m) => (
                <li key={m.method} className="rounded-xl border border-line p-4">
                  <p className="font-semibold">{t(`method.${m.method}`)}</p>
                  <p className="mt-1 text-sm text-ink-muted">{t(`methodBody.${m.method}`)}</p>
                  <div className="mt-3">
                    {m.enabled ? (
                      <Button
                        variant="secondary"
                        loading={pending === m.method}
                        onClick={() =>
                          run(m.method, () =>
                            apiPost('/me/game-id/verification', {
                              method: m.method as VerificationMethodName,
                            }),
                          )
                        }
                      >
                        {t('start')}
                      </Button>
                    ) : (
                      <Chip>{t('methodOff')}</Chip>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )
      )}

      {request?.canAppeal && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('appealTitle')}</h2>
          <p className="text-sm text-ink-muted">{t('appealBody')}</p>
          <TextArea
            id="appeal"
            label={t('appealStatement')}
            value={appeal}
            onChange={(e) => setAppeal(e.target.value)}
            minLength={STATEMENT_MIN}
            maxLength={STATEMENT_MAX}
          />
          <Button
            className="self-start"
            disabled={appeal.trim().length < STATEMENT_MIN}
            loading={pending === 'appeal'}
            onClick={() =>
              run('appeal', () => apiPost('/me/game-id/appeal', { statement: appeal }))
            }
          >
            {t('appealSend')}
          </Button>
        </Card>
      )}
      {request?.appealStatus === 'open' && <Alert tone="info">{t('appealOpen')}</Alert>}

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('historyTitle')}</h2>
        <ol className="flex flex-col gap-2 text-sm">
          {data.history.map((e, i) => (
            <li key={i} className="flex flex-wrap gap-x-3">
              <span className="text-ink-muted">
                {format.dateTime(new Date(e.at), { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
              <span className="font-medium">{t(`status.${e.to}`)}</span>
              {e.reason && (
                <span className="text-ink-muted" dir="auto">
                  {e.reason}
                </span>
              )}
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}

/** Someone else's profile holds my Game ID: a claim reviewed by a person. */
export function ConflictClaim() {
  const t = useTranslations('gameId');
  const errorText = useErrorText();
  const [state, setState] = useState<'idle' | 'pending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState('pending');
    setError(null);
    try {
      await apiPost('/game-id/conflicts', {
        gameId: String(form.get('conflictGameId') ?? ''),
        statement: String(form.get('conflictStatement') ?? ''),
      });
      setState('done');
    } catch (err) {
      setError(errorText.message(err));
      setFieldErrors(errorText.fields(err));
      setState('idle');
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t('conflictTitle')}</h2>
      <p className="text-sm text-ink-muted">{t('conflictBody')}</p>
      {state === 'done' ? (
        <Alert tone="success">{t('conflictSent')}</Alert>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <Field
            id="conflictGameId"
            name="conflictGameId"
            dir="ltr"
            label={t('conflictGameId')}
            maxLength={24}
            error={fieldErrors.gameId}
          />
          <TextArea
            id="conflictStatement"
            name="conflictStatement"
            label={t('conflictStatement')}
            minLength={STATEMENT_MIN}
            maxLength={STATEMENT_MAX}
            error={fieldErrors.statement}
          />
          <Button
            type="submit"
            variant="secondary"
            loading={state === 'pending'}
            className="self-start"
          >
            {t('conflictSend')}
          </Button>
        </form>
      )}
    </Card>
  );
}
