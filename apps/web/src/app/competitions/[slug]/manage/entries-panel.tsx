'use client';

import type { CompetitionManageResponse, ManageEntryItem } from '@efp/contracts';
import { Users } from 'lucide-react';
import { useState } from 'react';
import { EntrantName, EntryStatusChip } from '@/components/competition/parts';
import { RosterList } from '@/components/competition/roster';
import { ConfirmDialog } from '@/components/dialog';
import { Alert, Button, Card, Chip, Field, TextArea, cx } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { entrantOf } from '@/lib/competition';
import { useTranslations } from '@/lib/copy';
import { useAction } from '@/lib/use-action';

const TABS = ['pending', 'confirmed', 'waitlisted', 'ended'] as const;
type Tab = (typeof TABS)[number];
type Dialog =
  | { kind: 'reject' | 'attendance' | 'staffWithdraw'; entry: ManageEntryItem }
  | { kind: 'late'; entry: ManageEntryItem };

const BEFORE_DRAW = ['registration_closed', 'entry_check_in', 'seeding'];

export function EntriesPanel({
  c,
  entries,
  canManage,
}: {
  c: CompetitionManageResponse;
  entries: ManageEntryItem[];
  canManage: boolean;
}) {
  const t = useTranslations('competitions.manage.entries');
  const { run, pending, error, setError } = useAction();
  const [tab, setTab] = useState<Tab>(
    entries.some((e) => e.status === 'pending') ? 'pending' : 'confirmed',
  );
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [reason, setReason] = useState('');
  const [username, setUsername] = useState('');
  const base = `/competitions/${c.slug}`;
  const inTab = (e: ManageEntryItem) =>
    tab === 'ended'
      ? ['withdrawn', 'rejected', 'disqualified'].includes(e.status)
      : e.status === tab;
  const shown = entries
    .filter(inTab)
    .sort((a, b) => (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0));
  const count = (x: Tab) =>
    entries.filter((e) =>
      x === 'ended' ? ['withdrawn', 'rejected', 'disqualified'].includes(e.status) : e.status === x,
    ).length;

  const open = (d: Dialog) => {
    setReason('');
    setUsername('');
    setError(null);
    setDialog(d);
  };

  async function submit() {
    if (!dialog) return;
    const id = dialog.entry.id;
    const path =
      dialog.kind === 'reject'
        ? `${base}/entries/${id}/reject`
        : dialog.kind === 'attendance'
          ? `${base}/entries/${id}/confirm-attendance`
          : dialog.kind === 'staffWithdraw'
            ? `${base}/clan-entries/${id}/staff-withdraw`
            : `${base}/clan-entries/${id}/late-addition`;
    const body =
      dialog.kind === 'late'
        ? { username: username.trim(), reason: reason.trim() }
        : { reason: reason.trim() };
    if (await run('dialog', () => apiPost(path, body))) setDialog(null);
  }

  return (
    <Card>
      <h2 className="mb-3 flex items-center gap-2 text-xl">
        <Users className="size-5 text-ink-muted" aria-hidden />
        {t('title')}
      </h2>
      <div
        role="tablist"
        aria-label={t('title')}
        className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1"
      >
        {TABS.map((x) => (
          <button
            key={x}
            type="button"
            role="tab"
            aria-selected={x === tab}
            onClick={() => setTab(x)}
            className={cx(
              'min-h-10 shrink-0 rounded-full px-3.5 text-sm',
              x === tab ? 'bg-chalk font-semibold text-chalk-ink' : 'bg-surface-2 text-ink-muted',
            )}
          >
            {t(`tabs.${x}`)} <span className="tabular">{count(x)}</span>
          </button>
        ))}
      </div>
      {error && !dialog && (
        <div className="mb-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {shown.length === 0 ? (
        <p className="rounded-[var(--radius-control)] bg-surface-2 px-4 py-6 text-center text-sm text-ink-muted">
          {t('empty')}
        </p>
      ) : (
        <ul role="tabpanel" className="flex flex-col divide-y divide-line">
          {shown.map((e) => {
            const active = ['pending', 'confirmed', 'waitlisted'].includes(e.status);
            const clan = c.entryType === 'clan';
            return (
              <li key={e.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EntrantName entrant={entrantOf(e) ?? undefined} fallback="" />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <EntryStatusChip status={e.status} waitlistPosition={e.waitlistPosition} />
                    {e.checkedInAt && <Chip tone="green">{t('checkedIn')}</Chip>}
                    {e.rosterState === 'incomplete' && <Chip tone="amber">{t('incomplete')}</Chip>}
                    {e.rosterState === 'locked' && <Chip tone="neutral">{t('locked')}</Chip>}
                  </div>
                </div>
                {(e.decisionReason || e.withdrawReason) && (
                  <p className="mt-1 text-xs text-ink-muted" dir="auto">
                    {e.decisionReason ?? e.withdrawReason}
                  </p>
                )}
                {e.roster && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-accent">
                      {t('roster', { count: e.roster.filter((m) => !m.departed).length })}
                    </summary>
                    <div className="mt-2">
                      <RosterList roster={e.roster} />
                    </div>
                  </details>
                )}
                {canManage && active && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {e.status === 'pending' &&
                      ['registration_open', 'registration_closed', 'entry_check_in'].includes(
                        c.status,
                      ) && (
                        <>
                          <Button
                            size="sm"
                            variant="success"
                            loading={pending === `approve-${e.id}`}
                            onClick={() =>
                              run(`approve-${e.id}`, () =>
                                apiPost(`${base}/entries/${e.id}/approve`),
                              )
                            }
                          >
                            {t('approve')}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => open({ kind: 'reject', entry: e })}
                          >
                            {t('reject')}
                          </Button>
                        </>
                      )}
                    {!e.checkedInAt &&
                      c.rules.rules.entryCheckIn &&
                      ['entry_check_in', 'seeding'].includes(c.status) &&
                      e.status !== 'pending' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => open({ kind: 'attendance', entry: e })}
                        >
                          {t('attendance')}
                        </Button>
                      )}
                    {clan &&
                      e.rosterState !== 'editable' &&
                      BEFORE_DRAW.includes(c.status) &&
                      (c.rules.rules.roster?.lateAdditions ?? 0) > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => open({ kind: 'late', entry: e })}
                        >
                          {t('late')}
                        </Button>
                      )}
                    {clan && e.rosterState === 'incomplete' && BEFORE_DRAW.includes(c.status) && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => open({ kind: 'staffWithdraw', entry: e })}
                      >
                        {t('staffWithdraw')}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={!!dialog}
        title={dialog ? t(`dialog.${dialog.kind}.title`) : ''}
        body={dialog ? t(`dialog.${dialog.kind}.body`) : ''}
        confirmLabel={dialog ? t(`dialog.${dialog.kind}.confirm`) : ''}
        tone={dialog?.kind === 'reject' || dialog?.kind === 'staffWithdraw' ? 'danger' : 'primary'}
        loading={pending === 'dialog'}
        error={error}
        onClose={() => setDialog(null)}
        onConfirm={submit}
      >
        <div className="flex flex-col gap-3">
          {dialog?.kind === 'late' && (
            <Field
              id="late-username"
              label={t('dialog.late.username')}
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          )}
          <TextArea
            id="entry-reason"
            label={t('reason')}
            hint={t('reasonHint')}
            rows={3}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </ConfirmDialog>
    </Card>
  );
}
