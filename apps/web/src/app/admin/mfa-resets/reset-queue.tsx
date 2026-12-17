'use client';

import { REASON_MAX, REASON_MIN, ROLE_LABELS, type MfaResetItem } from '@efp/contracts';
import { LifeBuoy } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { useStepUp } from '@/components/step-up';
import { Button, Card, Chip, EmptyState, TextArea } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useFormatter } from '@/components/time-zone';
import { useErrorText } from '@/lib/use-error-text';

type Decision = { item: MfaResetItem; verb: 'approve' | 'reject' } | null;

/** The review queue. The API enforces who may decide; the page only hides what can't work. */
export function ResetQueue({
  items,
  isOwner,
  me,
}: {
  items: MfaResetItem[];
  isOwner: boolean;
  me: string;
}) {
  const t = useTranslations('mfaResets');
  const format = useFormatter();
  const errorText = useErrorText();
  const router = useRouter();
  const { withStepUp, stepUpDialog } = useStepUp();
  const [decision, setDecision] = useState<Decision>(null);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  if (!items.length) {
    return (
      <div className="mt-8">
        <EmptyState
          icon={<LifeBuoy className="size-6" aria-hidden />}
          title={t('empty')}
          description={t('emptyBody')}
        />
      </div>
    );
  }

  async function confirm() {
    if (!decision) return;
    setPending(true);
    setError(null);
    try {
      await withStepUp(() =>
        apiPost(`/admin/mfa-resets/${decision.item.id}/${decision.verb}`, { reason }),
      );
      setDecision(null);
      setReason('');
      router.refresh();
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <ul className="mt-8 flex flex-col gap-4">
        {items.map((item) => {
          const canDecide =
            item.status === 'pending_review' &&
            item.username !== me &&
            !item.roles.includes('owner') &&
            (!item.isStaff || isOwner);
          return (
            <li key={item.id}>
              <Card className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">
                    <bdi>{item.username}</bdi>
                  </p>
                  <Chip tone={item.status === 'pending_review' ? 'gold' : 'neutral'}>
                    {t(`status.${item.status}`)}
                  </Chip>
                  {item.isStaff && (
                    <Chip tone="amber">
                      {t('staff')}: {item.roles.map((r) => ROLE_LABELS[r]).join(', ')}
                    </Chip>
                  )}
                  <span className="text-sm text-ink-muted">
                    {t('requested', { date: when(item.createdAt) })}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-medium text-ink-muted">{t('statement')}</p>
                  <p className="mt-1 whitespace-pre-line" dir="auto">
                    {item.statement}
                  </p>
                </div>
                {item.decidedBy && item.decisionReason && (
                  <p className="text-sm text-ink-muted">
                    {t('decidedBy', { username: item.decidedBy, reason: item.decisionReason })}
                  </p>
                )}
                {item.executesAt && item.status === 'approved' && (
                  <p className="text-sm text-ink-muted">
                    {t('executesAt', { date: when(item.executesAt) })}
                  </p>
                )}
                {item.status === 'pending_review' && item.isStaff && !isOwner && (
                  <p className="text-sm text-warning">{t('ownerOnly')}</p>
                )}
                {canDecide && (
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => setDecision({ item, verb: 'approve' })}>
                      {t('approve')}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setDecision({ item, verb: 'reject' })}
                    >
                      {t('reject')}
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={decision !== null}
        title={
          decision
            ? t(decision.verb === 'approve' ? 'approveTitle' : 'rejectTitle', {
                username: decision.item.username,
              })
            : ''
        }
        confirmLabel={decision?.verb === 'approve' ? t('approve') : t('reject')}
        tone={decision?.verb === 'approve' ? 'danger' : 'primary'}
        loading={pending}
        error={error}
        onClose={() => {
          setDecision(null);
          setReason('');
          setError(null);
        }}
        onConfirm={() => void confirm()}
      >
        <p className="text-sm text-ink-muted">
          {decision?.verb === 'approve' ? t('approveBody') : t('rejectBody')}
        </p>
        <TextArea
          id="decision-reason"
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
