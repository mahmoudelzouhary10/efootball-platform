'use client';

import type { ClanMemberResponse, ParticipationResponse } from '@efp/contracts';
import { Crown, Lock, UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { RosterList } from '@/components/competition/roster';
import { EntryStatusChip } from '@/components/competition/parts';
import { ConfirmDialog } from '@/components/dialog';
import { Crest, GameIdStatus } from '@/components/identity';
import { Alert, Button, Card, Select, TextArea, cx } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useAction } from '@/lib/use-action';

type Clan = NonNullable<ParticipationResponse['clan']>;

export function ClanEntryManager({
  slug,
  clan,
  members,
  requiresVerified,
  limits,
  lockText,
  deadlinePassed,
  canRegister,
  blockers,
  checkInOpen,
  withdrawable,
}: {
  slug: string;
  clan: Clan;
  members: ClanMemberResponse[];
  requiresVerified: boolean;
  limits: { min: number; max: number };
  lockText: string;
  deadlinePassed: boolean;
  canRegister: boolean;
  blockers: string[];
  checkInOpen: boolean;
  withdrawable: boolean;
}) {
  const t = useTranslations('competitions.clanPage');
  const { run, pending, error } = useAction();
  const [picked, setPicked] = useState<string[]>([]);
  const [adding, setAdding] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState('');
  const base = `/competitions/${slug}`;
  const entry = clan.entry;
  const official = clan.role === 'leader' || clan.role === 'co_leader';
  const leader = clan.role === 'leader';
  const editable = !!entry && entry.rosterState === 'editable' && !deadlinePassed;
  const live = entry?.roster?.filter((m) => !m.departed) ?? [];
  const onRoster = new Set(entry?.roster?.map((m) => m.username) ?? []);
  const candidates = members.filter((m) => !onRoster.has(m.username));

  const header = (
    <div className="mb-5 flex items-center gap-4">
      <Crest logoUrl={clan.logoUrl} tag={clan.tag} name={clan.name} size="md" />
      <div className="min-w-0">
        <h2 className="text-2xl">
          <bdi>{clan.name}</bdi>
        </h2>
        <p className="text-sm text-ink-muted">
          {t(`role.${clan.role}`)}
          {clan.captain && ` · ${t('youAreCaptain')}`}
        </p>
      </div>
    </div>
  );

  if (!entry) {
    const count = picked.length;
    const okSize = count >= limits.min && count <= limits.max;
    return (
      <Card>
        {header}
        {!official ? (
          <Alert tone="info">{t('memberOnly')}</Alert>
        ) : !canRegister ? (
          <Alert tone="warning">
            <p className="font-semibold">{t('cannotRegister')}</p>
            <ul className="mt-1 list-disc ps-5">
              {blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </Alert>
        ) : (
          <>
            <h3 className="text-lg">{t('pickRoster')}</h3>
            <p className="mb-3 text-sm text-ink-muted">
              {t('pickHint', { min: limits.min, max: limits.max, date: lockText })}
              {requiresVerified && ` ${t('verifiedHint')}`}
            </p>
            <fieldset>
              <legend className="sr-only">{t('pickRoster')}</legend>
              <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-control)] bg-surface-2">
                {members.map((m) => {
                  const id = `pick-${m.username}`;
                  const blocked = requiresVerified && !m.gameIdVerified;
                  return (
                    <li key={m.username} className="flex items-center gap-3 px-3 py-2">
                      <input
                        id={id}
                        type="checkbox"
                        className="size-5 accent-[var(--color-accent)]"
                        checked={picked.includes(m.username)}
                        disabled={blocked}
                        onChange={(e) =>
                          setPicked((p) =>
                            e.target.checked
                              ? [...p, m.username]
                              : p.filter((x) => x !== m.username),
                          )
                        }
                      />
                      <label htmlFor={id} className={cx('min-w-0 flex-1', blocked && 'opacity-60')}>
                        <bdi className="font-medium">{m.displayName}</bdi>{' '}
                        <span className="text-xs text-ink-muted" dir="ltr">
                          @{m.username}
                        </span>
                      </label>
                      <GameIdStatus verified={m.gameIdVerified} />
                    </li>
                  );
                })}
              </ul>
            </fieldset>
            <p
              className={cx('mt-2 text-sm tabular', okSize ? 'text-ink-muted' : 'text-warning')}
              aria-live="polite"
            >
              {t('selected', { count, min: limits.min, max: limits.max })}
            </p>
            {error && (
              <div className="mt-3">
                <Alert tone="error">{error}</Alert>
              </div>
            )}
            <Button
              className="mt-4 w-full sm:w-auto"
              disabled={!okSize}
              loading={pending === 'register'}
              onClick={() =>
                run('register', () =>
                  apiPost(`${base}/clan-entries`, { clanTag: clan.tag, roster: picked }),
                )
              }
            >
              {t('registerClan')}
            </Button>
          </>
        )}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        {header}
        <div className="flex flex-wrap items-center gap-2">
          <EntryStatusChip status={entry.status} waitlistPosition={entry.waitlistPosition} />
          {entry.rosterState === 'locked' && (
            <span className="text-sm text-ink-muted">{t('lockedNote')}</span>
          )}
          {entry.rosterState === 'incomplete' && (
            <span className="text-sm text-warning">{t('incompleteNote', { min: limits.min })}</span>
          )}
          {entry.checkedInAt && <span className="text-sm text-success">{t('checkedIn')}</span>}
        </div>
        {entry.rosterState === 'editable' && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-muted">
            <Lock className="size-4" aria-hidden />
            {deadlinePassed ? t('deadlinePassed') : t('locksAt', { date: lockText })}
          </p>
        )}
        {error && (
          <div className="mt-3">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {checkInOpen &&
            !entry.checkedInAt &&
            (official || clan.captain) &&
            entry.status !== 'pending' && (
              <Button
                loading={pending === 'checkin'}
                onClick={() =>
                  run('checkin', () => apiPost(`${base}/clan-entries/${entry.id}/check-in`))
                }
              >
                {t('checkIn')}
              </Button>
            )}
          {leader && withdrawable && (
            <Button variant="danger" onClick={() => setWithdrawing(true)}>
              {t('withdraw')}
            </Button>
          )}
        </div>
      </Card>

      <Card>
        <h3 className="mb-1 text-lg">{t('roster', { count: live.length, max: limits.max })}</h3>
        <p className="mb-3 text-sm text-ink-muted">{t('rosterHint')}</p>
        <RosterList
          roster={entry.roster ?? []}
          actions={(m) =>
            m.departed ? null : (
              <span className="flex gap-1">
                {leader && !m.captain && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('makeCaptainOf', { name: m.displayName })}
                    loading={pending === `cap-${m.username}`}
                    onClick={() =>
                      run(`cap-${m.username}`, () =>
                        apiPost(`${base}/clan-entries/${entry.id}/captain`, {
                          username: m.username,
                        }),
                      )
                    }
                  >
                    <Crown className="size-4" aria-hidden />
                    <span className="hidden sm:inline">{t('makeCaptain')}</span>
                  </Button>
                )}
                {leader && m.captain && (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={pending === 'uncap'}
                    onClick={() =>
                      run('uncap', () => apiPost(`${base}/clan-entries/${entry.id}/captain/revoke`))
                    }
                  >
                    {t('revokeCaptain')}
                  </Button>
                )}
                {official && editable && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('removeOf', { name: m.displayName })}
                    loading={pending === `rm-${m.username}`}
                    onClick={() =>
                      run(`rm-${m.username}`, () =>
                        apiPost(`${base}/clan-entries/${entry.id}/roster/remove`, {
                          username: m.username,
                        }),
                      )
                    }
                  >
                    <UserMinus className="size-4" aria-hidden />
                  </Button>
                )}
              </span>
            )
          }
        />
        {official && editable && candidates.length > 0 && live.length < limits.max && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Select
                id="add-member"
                label={t('addLabel')}
                value={adding}
                onChange={(e) => setAdding(e.target.value)}
              >
                <option value="">{t('addPlaceholder')}</option>
                {candidates.map((m) => (
                  <option key={m.username} value={m.username}>
                    {m.displayName} (@{m.username})
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="secondary"
              disabled={!adding}
              loading={pending === 'add'}
              onClick={async () => {
                const ok = await run('add', () =>
                  apiPost(`${base}/clan-entries/${entry.id}/roster`, { username: adding }),
                );
                if (ok) setAdding('');
              }}
            >
              <UserPlus className="size-4" aria-hidden />
              {t('add')}
            </Button>
          </div>
        )}
        {entry.rosterState !== 'editable' && (
          <p className="mt-3 text-xs text-ink-muted">{t('lateHint')}</p>
        )}
      </Card>

      <ConfirmDialog
        open={withdrawing}
        title={t('withdrawTitle')}
        body={t('withdrawBody')}
        confirmLabel={t('withdraw')}
        tone="danger"
        loading={pending === 'withdraw'}
        error={error}
        onClose={() => setWithdrawing(false)}
        onConfirm={async () => {
          const ok = await run('withdraw', () =>
            apiPost(
              `${base}/clan-entries/${entry.id}/withdraw`,
              reason.trim() ? { reason: reason.trim() } : {},
            ),
          );
          if (ok) setWithdrawing(false);
        }}
      >
        <TextArea
          id="clan-withdraw-reason"
          label={t('withdrawReason')}
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </div>
  );
}
