'use client';

import type { RedrawRequestItem, RuleExceptionItem } from '@efp/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { useStepUp } from '@/components/step-up';
import { Alert, Button, Card, Chip, EmptyState, TextArea } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useFormatter } from '@/components/time-zone';
import { useAction } from '@/lib/use-action';
import { Scale } from 'lucide-react';

type Decision = { path: string; title: string; danger: boolean } | null;

/**
 * Independent decisions. The API refuses anyone who organizes, staffs or asked for the change,
 * and asks for a fresh two-step code where the action is sensitive.
 */
export function DecisionQueues({
  exceptions,
  redraws,
}: {
  exceptions: RuleExceptionItem[];
  redraws: RedrawRequestItem[];
}) {
  const t = useTranslations('competitions.admin');
  const format = useFormatter();
  const { run, pending, error, setError } = useAction();
  const { withStepUp, stepUpDialog } = useStepUp();
  const [decision, setDecision] = useState<Decision>(null);
  const [reason, setReason] = useState('');
  const dt = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const ask = (d: NonNullable<Decision>) => {
    setReason('');
    setError(null);
    setDecision(d);
  };

  return (
    <div className="mt-6 flex flex-col gap-8">
      <section aria-labelledby="exc">
        <h2 id="exc" className="mb-3 text-2xl">
          {t('exceptions')}
        </h2>
        {exceptions.length === 0 ? (
          <EmptyState icon={<Scale className="size-5" aria-hidden />} title={t('noExceptions')} />
        ) : (
          <ul className="flex flex-col gap-3">
            {exceptions.map((x) => (
              <li key={x.id}>
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/competitions/${x.competition.slug}`}
                      className="font-display text-lg font-bold hover:underline"
                    >
                      <bdi>{x.competition.name}</bdi>
                    </Link>
                    <Chip tone={x.status === 'pending' ? 'amber' : 'neutral'}>
                      {t(`status.${x.status}`)}
                    </Chip>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    {t('versions', { from: x.fromVersion, to: x.toVersion })} ·{' '}
                    {t('requested', { who: x.requestedBy ?? '—', date: dt(x.createdAt) })}
                  </p>
                  <dl className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <dt className="text-ink-muted">{t('changed')}</dt>
                    <dd>{x.changedFields.join(', ')}</dd>
                    <dt className="text-ink-muted">{t('changelog')}</dt>
                    <dd dir="auto">{x.changelog}</dd>
                    <dt className="text-ink-muted">{t('reason')}</dt>
                    <dd dir="auto">{x.reason}</dd>
                    <dt className="text-ink-muted">{t('rounds')}</dt>
                    <dd dir="auto">{x.affectedRounds}</dd>
                    <dt className="text-ink-muted">{t('participants')}</dt>
                    <dd dir="auto">
                      {x.affectedParticipants} ({t('entrants', { count: x.entrantsAtRequest })})
                    </dd>
                  </dl>
                  {x.status === 'approved' && (
                    <div className="mt-3 rounded-[var(--radius-control)] bg-surface-2 p-3 text-sm">
                      <p>
                        {t('notices', {
                          accepted: x.notices.accepted,
                          queued: x.notices.queued,
                          failed: x.notices.failed,
                          waived: x.notices.waived,
                        })}
                      </p>
                      {x.notices.failures.map((f) => (
                        <div
                          key={f.id}
                          className="mt-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <span dir="ltr">@{f.username}</span>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              ask({
                                path: `/admin/rule-exceptions/${x.id}/notices/${f.id}/waive`,
                                title: t('waiveTitle'),
                                danger: false,
                              })
                            }
                          >
                            {t('waive')}
                          </Button>
                        </div>
                      ))}
                      {x.notices.failed > 0 && (
                        <Button
                          className="mt-2"
                          size="sm"
                          variant="secondary"
                          loading={pending === `resend-${x.id}`}
                          onClick={() =>
                            run(`resend-${x.id}`, () =>
                              apiPost(`/admin/rule-exceptions/${x.id}/notices/resend`),
                            )
                          }
                        >
                          {t('resend')}
                        </Button>
                      )}
                    </div>
                  )}
                  {x.status === 'pending' && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        variant="success"
                        onClick={() =>
                          ask({
                            path: `/admin/rule-exceptions/${x.id}/approve`,
                            title: t('approveTitle'),
                            danger: false,
                          })
                        }
                      >
                        {t('approve')}
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() =>
                          ask({
                            path: `/admin/rule-exceptions/${x.id}/reject`,
                            title: t('rejectTitle'),
                            danger: true,
                          })
                        }
                      >
                        {t('reject')}
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="redraws">
        <h2 id="redraws" className="mb-3 text-2xl">
          {t('redraws')}
        </h2>
        {redraws.length === 0 ? (
          <EmptyState icon={<Scale className="size-5" aria-hidden />} title={t('noRedraws')} />
        ) : (
          <ul className="flex flex-col gap-3">
            {redraws.map((r) => (
              <li key={r.id}>
                <Card>
                  <Link
                    href={`/competitions/${r.competitionSlug}/rules`}
                    className="font-display text-lg font-bold hover:underline"
                    dir="ltr"
                  >
                    {r.competitionSlug}
                  </Link>
                  <p className="mt-1 text-xs text-ink-muted">
                    {t('redrawOf', { revision: r.fromRevision, date: dt(r.createdAt) })}
                  </p>
                  <p className="mt-2 text-sm" dir="auto">
                    {r.reason}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      variant="success"
                      onClick={() =>
                        ask({
                          path: `/admin/redraw-requests/${r.id}/approve`,
                          title: t('approveRedrawTitle'),
                          danger: false,
                        })
                      }
                    >
                      {t('approveRedraw')}
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() =>
                        ask({
                          path: `/admin/redraw-requests/${r.id}/reject`,
                          title: t('rejectTitle'),
                          danger: true,
                        })
                      }
                    >
                      {t('reject')}
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && !decision && <Alert tone="error">{error}</Alert>}
      {stepUpDialog}
      <ConfirmDialog
        open={!!decision}
        title={decision?.title ?? ''}
        body={t('decisionBody')}
        confirmLabel={t('decide')}
        tone={decision?.danger ? 'danger' : 'primary'}
        loading={pending === 'decide'}
        error={error}
        onClose={() => setDecision(null)}
        onConfirm={async () => {
          const path = decision!.path;
          if (await run('decide', () => withStepUp(() => apiPost(path, { reason: reason.trim() }))))
            setDecision(null);
        }}
      >
        <TextArea
          id="decision-reason"
          label={t('reason')}
          rows={3}
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </div>
  );
}
