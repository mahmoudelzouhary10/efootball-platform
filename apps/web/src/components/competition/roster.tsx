import type { RosterMemberItem } from '@efp/contracts';
import { Crown, Lock, LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { createTranslator } from '@/lib/copy';
import { GameIdStatus, RoleBadge } from '../identity';
import { Chip, cx } from '../ui';

const t = createTranslator('competitions.roster');

/**
 * A competition roster. Verification status only (never a Game ID). After the lock the names
 * are the snapshot; a player who left stays listed and marked, because history is never
 * rewritten (O-9).
 */
export function RosterList({
  roster,
  actions,
}: {
  roster: RosterMemberItem[];
  /** Optional per-member controls (clan officials, staff). */
  actions?: (m: RosterMemberItem) => ReactNode;
}) {
  return (
    <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-control)] bg-surface-2">
      {roster.map((m) => (
        <li
          key={m.username}
          className={cx(
            'flex flex-wrap items-center justify-between gap-2 px-3 py-2.5',
            m.departed && 'opacity-70',
          )}
        >
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 font-medium">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <bdi>{m.displayName}</bdi>
              </span>
              {m.captain && (
                <Chip tone="gold" icon={<Crown className="size-3" aria-hidden />}>
                  {t('captain')}
                </Chip>
              )}
            </p>
            <p className="text-xs text-ink-muted [overflow-wrap:anywhere]" dir="ltr">
              @{m.username}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {m.clanRole !== 'member' && <RoleBadge role={m.clanRole} />}
            <GameIdStatus verified={m.gameIdVerified} />
            {m.locked && !m.departed && (
              <Chip tone="neutral" icon={<Lock className="size-3" aria-hidden />}>
                {t('lockedMember')}
              </Chip>
            )}
            {m.lateAddition && <Chip tone="amber">{t('late')}</Chip>}
            {m.departed && (
              <Chip tone="red" icon={<LogOut className="size-3" aria-hidden />}>
                {m.departed.kind === 'kicked' ? t('kicked') : t('left')}
              </Chip>
            )}
            {actions?.(m)}
          </div>
        </li>
      ))}
    </ul>
  );
}
