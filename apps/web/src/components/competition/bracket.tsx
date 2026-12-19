'use client';

import { X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslations } from '@/lib/copy';
import type { Entrant } from '@/lib/competition';
import { EntrantName } from './parts';
import { Button, cx } from '../ui';

export interface BracketSide {
  entryId: string | null;
  /** Shown when the side is not known yet: "Winner of …", "Group A 1st", "Bye". */
  label: string;
}

export interface BracketFixture {
  id: string;
  round: number;
  position: number;
  status: 'awaiting_sources' | 'scheduled' | 'bye' | 'final' | 'void' | 'retired';
  home: BracketSide;
  away: BracketSide;
  score: { home: number; away: number } | null;
  winnerId: string | null;
  decided: boolean;
}

export interface BracketRound {
  round: number;
  name: string;
  window: string;
  fixtures: BracketFixture[];
}

/**
 * An interactive knockout bracket. Tap or click a side to follow that entrant through every
 * round; the viewer's own entry is followed by default. Advancement shows only from confirmed
 * results; a bye is a pass to the next round, never a win. On a phone, one round at a time.
 */
export function Bracket({
  rounds,
  entrants,
  mine,
}: {
  rounds: BracketRound[];
  entrants: Record<string, Entrant>;
  mine: string | null;
}) {
  const t = useTranslations('competitions.bracket');
  const [followed, setFollowed] = useState<string | null>(mine);
  const firstOpen = useMemo(() => {
    const i = rounds.findIndex((r) =>
      r.fixtures.some((f) => f.status !== 'final' && f.status !== 'bye'),
    );
    return i === -1 ? rounds.length - 1 : i;
  }, [rounds]);
  const [shown, setShown] = useState(Math.max(0, firstOpen));
  const followedName = followed ? entrants[followed]?.name : null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        {followedName ? (
          <>
            <span className="inline-flex items-center gap-1 rounded-full bg-accent/13 px-2.5 py-1 font-semibold text-accent">
              {t('following')} <bdi>{followedName}</bdi>
            </span>
            <Button variant="ghost" size="sm" onClick={() => setFollowed(null)}>
              <X className="size-3.5" aria-hidden />
              {t('stopFollowing')}
            </Button>
          </>
        ) : (
          <span>{t('tapToFollow')}</span>
        )}
      </div>

      {/* Phone: one round at a time. */}
      <div className="md:hidden">
        <div
          role="tablist"
          aria-label={t('rounds')}
          className="-mx-4 mb-3 flex gap-1 overflow-x-auto px-4"
        >
          {rounds.map((r, i) => (
            <button
              key={r.round}
              role="tab"
              type="button"
              aria-selected={i === shown}
              onClick={() => setShown(i)}
              className={cx(
                'min-h-11 shrink-0 rounded-full px-3.5 text-sm font-medium',
                i === shown ? 'bg-chalk text-chalk-ink' : 'bg-surface-2 text-ink-muted',
              )}
            >
              {r.name}
            </button>
          ))}
        </div>
        {rounds[shown] && (
          <div role="tabpanel">
            <p className="mb-2 text-xs text-ink-muted">{rounds[shown].window}</p>
            <ul className="flex flex-col gap-2">
              {rounds[shown].fixtures.map((f) => (
                <li key={f.id}>
                  <Match f={f} entrants={entrants} followed={followed} onFollow={setFollowed} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Tablet and desktop: every round side by side. */}
      <div className="hidden overflow-x-auto pb-2 md:block">
        <div
          className="grid min-w-max gap-4"
          style={{ gridTemplateColumns: `repeat(${rounds.length}, minmax(15rem, 1fr))` }}
        >
          {rounds.map((r) => (
            <section key={r.round} aria-label={r.name} className="flex flex-col">
              <h3 className="text-sm font-semibold">{r.name}</h3>
              <p className="mb-3 text-xs text-ink-muted">{r.window}</p>
              <ul className="flex flex-1 flex-col justify-around gap-3">
                {r.fixtures.map((f) => (
                  <li key={f.id}>
                    <Match f={f} entrants={entrants} followed={followed} onFollow={setFollowed} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

function Match({
  f,
  entrants,
  followed,
  onFollow,
}: {
  f: BracketFixture;
  entrants: Record<string, Entrant>;
  followed: string | null;
  onFollow: (id: string) => void;
}) {
  const t = useTranslations('competitions.bracket');
  const involved = !!followed && (f.home.entryId === followed || f.away.entryId === followed);
  return (
    <div
      className={cx(
        'rounded-[var(--radius-control)] bg-surface',
        involved && 'outline outline-2 outline-accent',
        f.status === 'awaiting_sources' && 'border border-dashed border-line-strong',
      )}
    >
      {(['home', 'away'] as const).map((side) => {
        const s = f[side];
        const won = !!f.winnerId && s.entryId === f.winnerId;
        const lost = !!f.winnerId && !!s.entryId && s.entryId !== f.winnerId;
        const score = f.score ? f.score[side] : null;
        return (
          <div
            key={side}
            className={cx(
              'flex items-center justify-between gap-2 px-3 py-2',
              side === 'away' && 'border-t border-line',
            )}
          >
            {s.entryId ? (
              <button
                type="button"
                onClick={() => onFollow(s.entryId!)}
                aria-pressed={followed === s.entryId}
                aria-label={t('follow', { name: entrants[s.entryId]?.name ?? '' })}
                className={cx('min-h-8 min-w-0 flex-1 text-start', lost && 'opacity-60')}
              >
                <EntrantName
                  entrant={entrants[s.entryId]}
                  fallback={s.label}
                  size="xs"
                  strong={won}
                />
              </button>
            ) : (
              <span className="min-h-8 flex-1 py-1 text-sm text-ink-faint italic">{s.label}</span>
            )}
            {score !== null && (
              <span className={cx('score text-base', won ? 'text-ink' : 'text-ink-muted')}>
                {score}
              </span>
            )}
          </div>
        );
      })}
      {f.status === 'bye' && (
        <p className="border-t border-line px-3 py-1 text-xs text-ink-muted">{t('byeNote')}</p>
      )}
      {f.decided && (
        <p className="border-t border-line px-3 py-1 text-xs text-gold">{t('decided')}</p>
      )}
    </div>
  );
}
