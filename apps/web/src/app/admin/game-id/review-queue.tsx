'use client';

import {
  REASON_MAX,
  REASON_MIN,
  type ConflictItem,
  type VerificationQueueResponse,
} from '@efp/contracts';
import { ExternalLink, ShieldAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { useStepUp } from '@/components/step-up';
import { Button, Card, Chip, cx, TextArea } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useFormatter } from '@/components/time-zone';
import { useErrorText } from '@/lib/use-error-text';

type Tab = 'verifications' | 'appeals' | 'conflicts';
type Pending = {
  title: string;
  label: string;
  tone: 'primary' | 'danger';
  path: string;
  body: Record<string, string>;
} | null;

/** Reviewer queue for Game IDs. The API enforces permissions and conflicts of interest. */
export function ReviewQueue({
  queue,
  conflicts,
  canRevoke,
}: {
  queue: VerificationQueueResponse;
  conflicts: ConflictItem[];
  canRevoke: boolean;
}) {
  const t = useTranslations('gameIdReview');
  const tg = useTranslations('gameId');
  const format = useFormatter();
  const errorText = useErrorText();
  const router = useRouter();
  const { withStepUp, stepUpDialog } = useStepUp();
  const [tab, setTab] = useState<Tab>('verifications');
  const [action, setAction] = useState<Pending>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const counts: Record<Tab, number> = {
    verifications: queue.verifications.length,
    appeals: queue.appeals.length,
    conflicts: conflicts.filter((c) => c.status === 'open').length,
  };

  async function confirm() {
    if (!action) return;
    setBusy(true);
    setError(null);
    try {
      await withStepUp(() => apiPost(action.path, { ...action.body, reason }));
      setAction(null);
      setReason('');
      router.refresh();
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setBusy(false);
    }
  }

  const conflictNote = (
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
        {(['verifications', 'appeals', 'conflicts'] as const).map((k) => (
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

      <ul className="mt-6 flex flex-col gap-4" role="tabpanel">
        {tab === 'verifications' &&
          (queue.verifications.length ? (
            queue.verifications.map((v) => (
              <li key={v.id}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">
                      <bdi>{v.displayName}</bdi>{' '}
                      <span className="font-normal text-ink-muted" dir="ltr">
                        @{v.username}
                      </span>
                    </p>
                    <Chip>{tg(`method.${v.method}`)}</Chip>
                  </div>
                  <dl className="grid gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-ink-muted">{t('gameId')}</dt>
                      <dd className="kit-tag" dir="ltr">
                        {v.gameId}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">{t('code')}</dt>
                      <dd className="font-display text-lg font-bold tracking-wider" dir="ltr">
                        {v.challengeCode}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">
                        {v.submittedAt
                          ? t('submitted', { date: when(v.submittedAt) })
                          : t('waiting')}
                      </dt>
                      <dd>{t('expires', { date: when(v.expiresAt) })}</dd>
                    </div>
                  </dl>
                  <p className="text-sm text-ink-muted">
                    {t('prior', { count: v.priorIdentities })}
                  </p>
                  {(v.recordingUrl || v.evidenceUrls.length > 0) && (
                    <div className="flex flex-wrap gap-2 text-sm">
                      {v.recordingUrl && (
                        <a
                          href={v.recordingUrl}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line px-3 hover:bg-surface-2"
                        >
                          <ExternalLink className="size-4" aria-hidden />
                          {t('recording')}
                        </a>
                      )}
                      {v.evidenceUrls.map((url, i) => (
                        <a
                          key={url}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-11 items-center rounded-xl border border-line px-3 hover:bg-surface-2"
                        >
                          {t('evidence', { n: i + 1 })}
                        </a>
                      ))}
                    </div>
                  )}
                  {v.note && (
                    <p className="text-sm">
                      <span className="text-ink-muted">{t('note')}: </span>
                      <span dir="auto">{v.note}</span>
                    </p>
                  )}
                  {v.conflictOfInterest ? (
                    conflictNote
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        onClick={() =>
                          setAction({
                            title: t('approveTitle', { gameId: v.gameId, username: v.username }),
                            label: t('approve'),
                            tone: 'primary',
                            path: `/admin/game-id/verifications/${v.id}/approve`,
                            body: {},
                          })
                        }
                      >
                        {t('approve')}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setAction({
                            title: t('rejectTitle', { username: v.username }),
                            label: t('reject'),
                            tone: 'danger',
                            path: `/admin/game-id/verifications/${v.id}/reject`,
                            body: {},
                          })
                        }
                      >
                        {t('reject')}
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            ))
          ) : (
            <li className="text-sm text-ink-muted">{t('empty')}</li>
          ))}

        {tab === 'appeals' &&
          (queue.appeals.length ? (
            queue.appeals.map((a) => (
              <li key={a.id}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">
                      <bdi>{a.displayName}</bdi>{' '}
                      <span className="font-normal text-ink-muted" dir="ltr">
                        @{a.username}
                      </span>
                    </p>
                    <Chip tone="amber">{t(`appealOf.${a.kind}`)}</Chip>
                    <span className="kit-tag text-sm" dir="ltr">
                      {a.gameId}
                    </span>
                  </div>
                  {a.decidedBy && (
                    <p className="text-sm text-ink-muted">
                      {t('originalBy', { username: a.decidedBy, reason: a.decisionReason ?? '' })}
                    </p>
                  )}
                  <p dir="auto" className="whitespace-pre-line">
                    {a.statement}
                  </p>
                  {a.conflictOfInterest ? (
                    conflictNote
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
                              path: `/admin/game-id/appeals/${a.id}/decide`,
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
              </li>
            ))
          ) : (
            <li className="text-sm text-ink-muted">{t('empty')}</li>
          ))}

        {tab === 'conflicts' &&
          (conflicts.length ? (
            conflicts.map((c) => (
              <li key={c.id}>
                <Card className="flex flex-col gap-3">
                  <p className="font-semibold">
                    {t('claimBy', { claimant: c.claimant, gameId: c.gameId, holder: c.holder })}
                  </p>
                  <p className="text-sm text-ink-muted">
                    {t('holderStatus', { status: tg(`status.${c.holderStatus}`) })} ·{' '}
                    {when(c.createdAt)}
                  </p>
                  <p dir="auto" className="whitespace-pre-line">
                    {c.statement}
                  </p>
                  {c.status !== 'open' ? (
                    <p className="text-sm text-ink-muted">{c.decisionReason}</p>
                  ) : c.conflictOfInterest ? (
                    conflictNote
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          'dismissed',
                          'reverification_required',
                          ...(canRevoke ? (['revoked'] as const) : []),
                        ] as const
                      ).map((outcome) => (
                        <Button
                          key={outcome}
                          variant={outcome === 'revoked' ? 'danger' : 'secondary'}
                          onClick={() =>
                            setAction({
                              title: t('conflictTitle', { gameId: c.gameId }),
                              label:
                                outcome === 'dismissed'
                                  ? t('dismiss')
                                  : outcome === 'revoked'
                                    ? t('revoke')
                                    : t('requireAgain'),
                              tone: outcome === 'revoked' ? 'danger' : 'primary',
                              path: `/admin/game-id/conflicts/${c.id}/decide`,
                              body: { outcome },
                            })
                          }
                        >
                          {outcome === 'dismissed'
                            ? t('dismiss')
                            : outcome === 'revoked'
                              ? t('revoke')
                              : t('requireAgain')}
                        </Button>
                      ))}
                    </div>
                  )}
                </Card>
              </li>
            ))
          ) : (
            <li className="text-sm text-ink-muted">{t('empty')}</li>
          ))}
      </ul>

      <ConfirmDialog
        open={action !== null}
        title={action?.title ?? ''}
        confirmLabel={action?.label ?? ''}
        tone={action?.tone ?? 'primary'}
        loading={busy}
        error={error}
        onClose={() => {
          setAction(null);
          setReason('');
          setError(null);
        }}
        onConfirm={() => void confirm()}
      >
        <TextArea
          id="review-reason"
          label={t('reason')}
          hint={t('reasonHint')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          minLength={REASON_MIN}
          maxLength={REASON_MAX}
          required
        />
      </ConfirmDialog>
      {stepUpDialog}
    </>
  );
}
