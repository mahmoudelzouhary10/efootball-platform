'use client';

import type { MyOrganizerResponse } from '@efp/contracts';
import { Check, Minus, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert, Button, Card, Chip, Field, TextArea } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useFormatter } from '@/components/time-zone';
import { useErrorText } from '@/lib/use-error-text';

const POINTS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
type Evidence = { name: string; url: string; role: string };

export function OrganizerPanel({
  data,
  mfaEnabled,
}: {
  data: MyOrganizerResponse;
  mfaEnabled: boolean;
}) {
  const t = useTranslations('organizer');
  const format = useFormatter();
  const errorText = useErrorText();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<Evidence[]>([
    { name: '', url: '', role: '' },
    { name: '', url: '', role: '' },
  ]);
  const [statement, setStatement] = useState('');
  const [appeal, setAppeal] = useState('');
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });

  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    setPending(key);
    setError(null);
    try {
      await fn();
      if (done) setNotice(done);
      router.refresh();
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setPending(null);
    }
  }

  async function onApply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await run(
      'apply',
      () =>
        apiPost('/me/organizer/applications', {
          experience: 'external',
          evidence: evidence.filter((x) => x.name || x.url || x.role),
          statement,
        }),
      t('submitted'),
    );
  }

  const canApply =
    data.tier === 'community' && data.status === 'active' && data.application?.status !== 'pending';

  return (
    <>
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">{data.tier ? t(`tier.${data.tier}`) : t('notYet')}</p>
        {data.status === 'suspended' && <Chip tone="red">{t('suspended')}</Chip>}
      </Card>

      {!data.policyAccepted && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('policyTitle')}</h2>
          <p className="text-xs text-ink-muted">
            {t('policyVersion', { version: data.policyVersion })}
          </p>
          <ol className="list-decimal space-y-1.5 ps-5 text-sm">
            {POINTS.map((p) => (
              <li key={p}>{t(`policyPoint.${p}`)}</li>
            ))}
          </ol>
          <p className="text-sm text-ink-muted">{t('policyConsequences')}</p>
          {mfaEnabled ? (
            <Button
              className="self-start"
              loading={pending === 'accept'}
              onClick={() =>
                run('accept', () =>
                  apiPost('/me/organizer/policy', { version: data.policyVersion }),
                )
              }
            >
              {t('accept')}
            </Button>
          ) : (
            <p className="text-sm">
              <Link href="/account#two-step" className="text-accent underline underline-offset-4">
                {t('acceptNeedsMfa')}
              </Link>
            </p>
          )}
        </Card>
      )}

      {data.tier && data.tier !== 'official' && (
        <Card>
          <h2 className="mb-3 text-lg font-semibold">{t('criteriaTitle')}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {data.criteria.map((c) => (
              <li key={c.key} className="flex items-start gap-2">
                <span
                  className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${c.met ? 'bg-success/15 text-success' : 'bg-surface-3 text-ink-muted'}`}
                >
                  {c.met ? (
                    <Check className="size-3.5" aria-hidden />
                  ) : (
                    <Minus className="size-3.5" aria-hidden />
                  )}
                </span>
                <span>
                  {t(`criteria.${c.key}`)}
                  <span className="sr-only">: {c.met ? 'met' : 'not met'}</span>
                  {!c.met && c.waivable && (
                    <span className="block text-xs text-ink-muted">{t('waivable')}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {data.application && (
        <Card className="flex flex-col gap-2">
          <p className="font-semibold">
            {t('applyTitle')}: {t(`appStatus.${data.application.status}`)}
          </p>
          <p className="text-sm text-ink-muted">{date(data.application.createdAt)}</p>
          {data.application.decisionReason && (
            <p className="text-sm">{t('decision', { reason: data.application.decisionReason })}</p>
          )}
          {data.application.status === 'pending' && (
            <Button
              variant="ghost"
              className="self-start"
              loading={pending === 'withdraw'}
              onClick={() =>
                run('withdraw', () => apiPost('/me/organizer/applications/withdraw', {}))
              }
            >
              {t('withdraw')}
            </Button>
          )}
        </Card>
      )}

      {canApply && (
        <Card>
          <form onSubmit={onApply} className="flex flex-col gap-4" noValidate>
            <div>
              <h2 className="text-lg font-semibold">{t('applyTitle')}</h2>
              <p className="mt-1 text-sm text-ink-muted">{t('applyBody')}</p>
            </div>
            <fieldset className="flex flex-col gap-4">
              <legend className="mb-2 font-medium">{t('evidenceTitle')}</legend>
              {evidence.map((item, i) => (
                <div
                  key={i}
                  className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2"
                >
                  <Field
                    id={`ev-name-${i}`}
                    label={t('evidenceName')}
                    value={item.name}
                    maxLength={120}
                    onChange={(e) =>
                      setEvidence((all) =>
                        all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                      )
                    }
                  />
                  <Field
                    id={`ev-url-${i}`}
                    type="url"
                    dir="ltr"
                    label={t('evidenceUrl')}
                    value={item.url}
                    maxLength={500}
                    onChange={(e) =>
                      setEvidence((all) =>
                        all.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)),
                      )
                    }
                  />
                  <Field
                    id={`ev-role-${i}`}
                    label={t('evidenceRole')}
                    value={item.role}
                    maxLength={200}
                    onChange={(e) =>
                      setEvidence((all) =>
                        all.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)),
                      )
                    }
                  />
                  {evidence.length > 1 && (
                    <Button
                      variant="ghost"
                      className="self-end"
                      onClick={() => setEvidence((all) => all.filter((_, j) => j !== i))}
                    >
                      <X className="size-4" aria-hidden />
                      {t('removeEvidence')}
                    </Button>
                  )}
                </div>
              ))}
              {evidence.length < 10 && (
                <Button
                  variant="secondary"
                  className="self-start"
                  onClick={() => setEvidence((all) => [...all, { name: '', url: '', role: '' }])}
                >
                  <Plus className="size-4" aria-hidden />
                  {t('addEvidence')}
                </Button>
              )}
            </fieldset>
            <TextArea
              id="org-statement"
              label={t('statement')}
              hint={t('statementHint')}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              minLength={50}
              maxLength={2000}
            />
            <Button type="submit" className="self-start" loading={pending === 'apply'}>
              {t('submit')}
            </Button>
          </form>
        </Card>
      )}

      {data.appealable && !data.appealOpen && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('appealTitle')}</h2>
          <p className="text-sm text-ink-muted">
            {t(`action.${data.appealable.kind}`)} · {date(data.appealable.at)}
          </p>
          <p className="text-sm text-ink-muted">{t('appealBody')}</p>
          <TextArea
            id="org-appeal"
            label={t('appealStatement')}
            value={appeal}
            onChange={(e) => setAppeal(e.target.value)}
            minLength={20}
            maxLength={1000}
          />
          <Button
            className="self-start"
            disabled={appeal.trim().length < 20}
            loading={pending === 'appeal'}
            onClick={() =>
              run('appeal', () => apiPost('/me/organizer/appeal', { statement: appeal }))
            }
          >
            {t('appealSend')}
          </Button>
        </Card>
      )}
      {data.appealOpen && <Alert tone="info">{t('appealOpen')}</Alert>}

      {data.history.length > 0 && (
        <Card>
          <h2 className="mb-3 text-lg font-semibold">{t('historyTitle')}</h2>
          <ol className="flex flex-col gap-2 text-sm">
            {data.history.map((e, i) => (
              <li key={i} className="flex flex-wrap gap-x-3">
                <span className="text-ink-muted">{date(e.at)}</span>
                <span className="font-medium">{t(`action.${e.action}`)}</span>
                {e.reason && (
                  <span className="text-ink-muted" dir="auto">
                    {e.reason}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </>
  );
}
