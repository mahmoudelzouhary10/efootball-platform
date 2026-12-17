'use client';

import { REASON_MAX, REASON_MIN, type OrganizerAdminResponse } from '@efp/contracts';
import { Check, ExternalLink, Minus, ShieldAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { useStepUp } from '@/components/step-up';
import { Alert, Button, Card, Chip, cx, Field, TextArea } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useFormatter } from '@/components/time-zone';
import { useErrorText } from '@/lib/use-error-text';

type Tab = 'applications' | 'organizers' | 'appeals';
type Action = {
  title: string;
  label: string;
  tone: 'primary' | 'danger';
  path: string;
  body?: Record<string, unknown>;
  exceptions?: boolean;
} | null;

export function OrganizerAdmin({
  data,
  isOwner,
  canManage,
  me,
}: {
  data: OrganizerAdminResponse;
  isOwner: boolean;
  canManage: boolean;
  me: string;
}) {
  const t = useTranslations('organizerAdmin');
  const to = useTranslations('organizer');
  const format = useFormatter();
  const errorText = useErrorText();
  const router = useRouter();
  const { withStepUp, stepUpDialog } = useStepUp();
  const [tab, setTab] = useState<Tab>('applications');
  const [action, setAction] = useState<Action>(null);
  const [reason, setReason] = useState('');
  const [exAge, setExAge] = useState(false);
  const [exExp, setExExp] = useState(false);
  const [exReason, setExReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appointName, setAppointName] = useState('');
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });

  const counts: Record<Tab, number> = {
    applications: data.applications.filter((a) => a.status === 'pending').length,
    organizers: data.organizers.length,
    appeals: data.appeals.length,
  };

  function reset() {
    setAction(null);
    setReason('');
    setExAge(false);
    setExExp(false);
    setExReason('');
    setError(null);
  }

  async function confirm() {
    if (!action) return;
    setBusy(true);
    setError(null);
    const exceptions =
      action.exceptions && (exAge || exExp)
        ? { accountAge: exAge, experience: exExp, reason: exReason }
        : undefined;
    try {
      await withStepUp(() =>
        apiPost(action.path, { ...action.body, reason, ...(exceptions ? { exceptions } : {}) }),
      );
      reset();
      router.refresh();
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setBusy(false);
    }
  }

  function onAppoint(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = appointName.trim();
    if (!name) return;
    setAction({
      title: t('appointTitle'),
      label: t('appoint'),
      tone: 'primary',
      path: `/admin/organizers/${encodeURIComponent(name)}/official`,
    });
  }

  const conflict = (
    <p className="flex items-center gap-2 text-sm text-warning">
      <ShieldAlert className="size-4" aria-hidden />
      {t('conflict')}
    </p>
  );

  return (
    <>
      <div
        role="tablist"
        aria-label={t('title')}
        className="mt-6 flex gap-1 overflow-x-auto border-b border-line"
      >
        {(['applications', 'organizers', 'appeals'] as const).map((k) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cx(
              '-mb-px flex h-11 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-sm font-medium',
              tab === k
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {t(`tabs.${k}`)}
            <span className="tabular rounded-full bg-surface-3 px-2 text-xs">{counts[k]}</span>
          </button>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-4" role="tabpanel">
        {tab === 'applications' &&
          (data.applications.length ? (
            data.applications.map((a) => (
              <Card key={a.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold" dir="ltr">
                    @{a.username}
                  </p>
                  <Chip tone={a.status === 'pending' ? 'gold' : 'neutral'}>
                    {to(`appStatus.${a.status}`)}
                  </Chip>
                  <span className="text-sm text-ink-muted">{date(a.createdAt)}</span>
                </div>
                <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
                  {a.criteria.map((c) => (
                    <li key={c.key} className="flex items-center gap-2">
                      {c.met ? (
                        <Check className="size-4 text-success" aria-label="met" />
                      ) : (
                        <Minus className="size-4 text-warning" aria-label="not met" />
                      )}
                      {to(`criteria.${c.key}`)}
                      {c.detail && !c.met && <span className="text-ink-muted">({c.detail})</span>}
                    </li>
                  ))}
                </ul>
                {a.evidence.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-ink-muted">{t('experience')}</p>
                    <ul className="mt-1 flex flex-col gap-1 text-sm">
                      {a.evidence.map((ev) => (
                        <li key={ev.url}>
                          <a
                            href={ev.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="inline-flex items-center gap-1 text-accent underline underline-offset-4"
                          >
                            <bdi>{ev.name}</bdi>
                            <ExternalLink className="size-3.5" aria-hidden />
                          </a>{' '}
                          <span className="text-ink-muted" dir="auto">
                            {ev.role}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div>
                  <p className="text-sm font-medium text-ink-muted">{t('statement')}</p>
                  <p className="mt-1 whitespace-pre-line" dir="auto">
                    {a.statement}
                  </p>
                </div>
                {a.decisionReason && (
                  <p className="text-sm text-ink-muted">
                    {to('decision', { reason: a.decisionReason })}
                  </p>
                )}
                {a.status === 'pending' &&
                  canManage &&
                  (a.conflictOfInterest || a.username === me ? (
                    conflict
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        onClick={() =>
                          setAction({
                            title: t('approveTitle', { username: a.username }),
                            label: t('approve'),
                            tone: 'primary',
                            path: `/admin/organizers/applications/${a.id}/approve`,
                            exceptions: isOwner,
                          })
                        }
                      >
                        {t('approve')}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setAction({
                            title: t('rejectTitle', { username: a.username }),
                            label: t('reject'),
                            tone: 'danger',
                            path: `/admin/organizers/applications/${a.id}/reject`,
                          })
                        }
                      >
                        {t('reject')}
                      </Button>
                    </div>
                  ))}
              </Card>
            ))
          ) : (
            <p className="text-sm text-ink-muted">{t('empty')}</p>
          ))}

        {tab === 'organizers' && (
          <>
            {isOwner && (
              <Card>
                <form onSubmit={onAppoint} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <p className="mb-1 font-semibold">{t('appointTitle')}</p>
                    <p className="mb-3 text-sm text-ink-muted">{t('appointBody')}</p>
                    <Field
                      id="appoint-username"
                      dir="ltr"
                      label={t('username')}
                      value={appointName}
                      onChange={(e) => setAppointName(e.target.value)}
                      maxLength={20}
                    />
                  </div>
                  <Button type="submit" disabled={!appointName.trim()}>
                    {t('appoint')}
                  </Button>
                </form>
              </Card>
            )}
            {data.organizers.length ? (
              <ul className="flex flex-col gap-3">
                {data.organizers.map((o) => {
                  const actions: {
                    key: string;
                    label: string;
                    path: string;
                    tone: 'primary' | 'danger';
                  }[] = [];
                  const official = o.tier === 'official';
                  const mayChange = canManage && o.username !== me && (!official || isOwner);
                  if (mayChange) {
                    if (o.status === 'active')
                      actions.push({
                        key: 'suspend',
                        label: t('suspend'),
                        path: 'suspend',
                        tone: 'danger',
                      });
                    else
                      actions.push({
                        key: 'reinstate',
                        label: t('reinstate'),
                        path: 'reinstate',
                        tone: 'primary',
                      });
                    if (o.tier === 'verified')
                      actions.push({
                        key: 'revoke',
                        label: t('revoke'),
                        path: 'revoke',
                        tone: 'danger',
                      });
                  }
                  if (isOwner && o.username !== me) {
                    if (official)
                      actions.push({
                        key: 'remove',
                        label: t('removeOfficial'),
                        path: 'official/remove',
                        tone: 'danger',
                      });
                    else if (o.status === 'active')
                      actions.push({
                        key: 'official',
                        label: t('makeOfficial'),
                        path: 'official',
                        tone: 'primary',
                      });
                  }
                  return (
                    <li key={o.username}>
                      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold" dir="ltr">
                            @{o.username}
                          </p>
                          <Chip
                            tone={official ? 'gold' : o.tier === 'verified' ? 'green' : 'neutral'}
                          >
                            {to(`tier.${o.tier}`)}
                          </Chip>
                          {o.status === 'suspended' && <Chip tone="red">{to('suspended')}</Chip>}
                          <span className="text-sm text-ink-muted">
                            {t('since', { date: date(o.since) })}
                          </span>
                        </div>
                        {actions.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {actions.map((a) => (
                              <Button
                                key={a.key}
                                variant={a.tone === 'danger' ? 'danger' : 'secondary'}
                                onClick={() =>
                                  setAction({
                                    title: t('actionTitle', {
                                      action: a.label,
                                      username: o.username,
                                    }),
                                    label: a.label,
                                    tone: a.tone,
                                    path: `/admin/organizers/${encodeURIComponent(o.username)}/${a.path}`,
                                  })
                                }
                              >
                                {a.label}
                              </Button>
                            ))}
                          </div>
                        )}
                      </Card>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">{t('empty')}</p>
            )}
          </>
        )}

        {tab === 'appeals' &&
          (data.appeals.length ? (
            data.appeals.map((a) => (
              <Card key={a.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold" dir="ltr">
                    @{a.username}
                  </p>
                  <Chip tone="amber">{to(`action.${a.kind}`)}</Chip>
                </div>
                {a.decidedBy && (
                  <p className="text-sm text-ink-muted">
                    {t('originalBy', { username: a.decidedBy, reason: a.decisionReason ?? '' })}
                  </p>
                )}
                <p className="whitespace-pre-line" dir="auto">
                  {a.statement}
                </p>
                {!canManage ? null : a.conflictOfInterest ? (
                  conflict
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(['overturned', 'upheld'] as const).map((outcome) => (
                      <Button
                        key={outcome}
                        variant={outcome === 'overturned' ? 'primary' : 'secondary'}
                        onClick={() =>
                          setAction({
                            title: t('appealTitle', { username: a.username }),
                            label: outcome === 'overturned' ? t('overturn') : t('uphold'),
                            tone: 'primary',
                            path: `/admin/organizers/appeals/${a.id}/decide`,
                            body: { outcome },
                          })
                        }
                      >
                        {outcome === 'overturned' ? t('overturn') : t('uphold')}
                      </Button>
                    ))}
                  </div>
                )}
              </Card>
            ))
          ) : (
            <p className="text-sm text-ink-muted">{t('empty')}</p>
          ))}
      </div>

      <ConfirmDialog
        open={action !== null}
        title={action?.title ?? ''}
        confirmLabel={action?.label ?? ''}
        tone={action?.tone ?? 'primary'}
        loading={busy}
        error={error}
        onClose={reset}
        onConfirm={() => void confirm()}
      >
        <TextArea
          id="org-reason"
          label={t('reason')}
          hint={t('reasonHint')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          minLength={REASON_MIN}
          maxLength={REASON_MAX}
          required
        />
        {action?.exceptions && (
          <fieldset className="mt-4 flex flex-col gap-2 rounded-xl border border-line p-3">
            <legend className="px-1 text-sm font-medium">{t('exceptions')}</legend>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={exAge}
                onChange={(e) => setExAge(e.target.checked)}
              />
              {t('exceptionAge')}
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={exExp}
                onChange={(e) => setExExp(e.target.checked)}
              />
              {t('exceptionExperience')}
            </label>
            {(exAge || exExp) && (
              <TextArea
                id="org-ex-reason"
                label={t('exceptionReason')}
                value={exReason}
                onChange={(e) => setExReason(e.target.value)}
                minLength={REASON_MIN}
                maxLength={REASON_MAX}
              />
            )}
          </fieldset>
        )}
      </ConfirmDialog>
      {stepUpDialog}
      {error && !action && <Alert tone="error">{error}</Alert>}
    </>
  );
}
