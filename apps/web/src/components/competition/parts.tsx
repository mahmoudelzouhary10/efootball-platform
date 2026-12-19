import type {
  CompetitionSummary,
  EntryStatus,
  FixtureItem,
  FixtureResultItem,
} from '@efp/contracts';
import {
  CalendarClock,
  CircleCheck,
  CircleSlash,
  Gavel,
  Hourglass,
  ShieldCheck,
  SkipForward,
  Users,
} from 'lucide-react';
import { createTranslator } from '@/lib/copy';
import { statusLabel, tierLabel, type Entrant } from '@/lib/competition';
import { Crest } from '../identity';
import { Chip, cx } from '../ui';

/**
 * Shared competition vocabulary (Direction D v2): every state has a word and an icon, never
 * colour alone; provisional things are dashed and never look final.
 */

const t = createTranslator('competitions');

export function TierChip({ c }: { c: Pick<CompetitionSummary, 'isOfficial' | 'organizer'> }) {
  const tier = tierLabel(c);
  return (
    <Chip
      tone={tier.tone}
      icon={
        tier.tone === 'neutral' ? (
          <Users className="size-3" aria-hidden />
        ) : (
          <ShieldCheck className="size-3" aria-hidden />
        )
      }
    >
      {tier.label}
    </Chip>
  );
}

export function StatusChip({ status }: { status: CompetitionSummary['status'] }) {
  const tone =
    status === 'registration_open' || status === 'entry_check_in'
      ? 'blue'
      : status === 'cancelled'
        ? 'red'
        : status === 'completed'
          ? 'gold'
          : 'neutral';
  return <Chip tone={tone}>{statusLabel(status)}</Chip>;
}

export function EntryStatusChip({
  status,
  waitlistPosition,
}: {
  status: EntryStatus;
  waitlistPosition?: number | null;
}) {
  switch (status) {
    case 'confirmed':
      return (
        <Chip tone="green" icon={<CircleCheck className="size-3" aria-hidden />}>
          {t('entry.confirmed')}
        </Chip>
      );
    case 'pending':
      return (
        <Chip tone="amber" icon={<Hourglass className="size-3" aria-hidden />}>
          {t('entry.pending')}
        </Chip>
      );
    case 'waitlisted':
      return (
        <Chip tone="amber" icon={<Hourglass className="size-3" aria-hidden />}>
          {waitlistPosition
            ? t('entry.waitlistedAt', { position: waitlistPosition })
            : t('entry.waitlisted')}
        </Chip>
      );
    default:
      return (
        <Chip tone="neutral" icon={<CircleSlash className="size-3" aria-hidden />}>
          {t(`entry.${status}`)}
        </Chip>
      );
  }
}

/** Fixture states: scheduled, waiting for a side, bye, confirmed result, void, retired. */
export function FixtureStatusChip({
  fixture,
  result,
}: {
  fixture: FixtureItem;
  result?: FixtureResultItem;
}) {
  if (result) {
    return result.source === 'official_ruling' ? (
      <Chip tone="gold" icon={<Gavel className="size-3" aria-hidden />}>
        {t('fixture.decided')}
      </Chip>
    ) : (
      <Chip tone="green" icon={<CircleCheck className="size-3" aria-hidden />}>
        {t('fixture.confirmed')}
      </Chip>
    );
  }
  switch (fixture.status) {
    case 'bye':
      return (
        <Chip tone="neutral" icon={<SkipForward className="size-3" aria-hidden />}>
          {t('fixture.bye')}
        </Chip>
      );
    case 'void':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2.5 py-0.5 text-xs font-semibold text-ink-muted line-through">
          <CircleSlash className="size-3" aria-hidden />
          {t('fixture.void')}
        </span>
      );
    case 'awaiting_sources':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 py-0.5 text-xs font-semibold text-ink-muted">
          <Hourglass className="size-3" aria-hidden />
          {t('fixture.awaiting')}
        </span>
      );
    case 'retired':
      return <Chip tone="neutral">{t('fixture.retired')}</Chip>;
    default:
      return (
        <Chip tone="neutral" icon={<CalendarClock className="size-3" aria-hidden />}>
          {t('fixture.scheduled')}
        </Chip>
      );
  }
}

/** Provisional: a dashed outline and the word, never final-score styling. */
export function ProvisionalBadge({ children }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-warning/60 px-2.5 py-0.5 text-xs font-semibold text-warning">
      <Hourglass className="size-3" aria-hidden />
      {children ?? t('provisional')}
    </span>
  );
}

/** One side of a fixture or a table row: the clan's own crest, or the player's initial. */
export function EntrantName({
  entrant,
  fallback,
  size = 'sm',
  strong = false,
}: {
  entrant: Entrant | undefined;
  fallback: string;
  size?: 'xs' | 'sm';
  strong?: boolean;
}) {
  if (!entrant) {
    return <span className="text-sm text-ink-faint italic">{fallback}</span>;
  }
  return (
    <span className="flex min-w-0 items-center gap-2">
      {entrant.kind === 'clan' ? (
        <Crest
          logoUrl={entrant.logoUrl}
          tag={entrant.tag}
          name={entrant.name}
          size="sm"
          className={size === 'xs' ? '!size-6' : '!size-8'}
        />
      ) : (
        <span
          aria-hidden
          className={cx(
            'grid shrink-0 place-items-center rounded-full bg-surface-3 font-display text-xs font-semibold',
            size === 'xs' ? 'size-6' : 'size-8',
          )}
        >
          {[...entrant.name][0]?.toUpperCase()}
        </span>
      )}
      <span className={cx('min-w-0 text-sm [overflow-wrap:anywhere]', strong && 'font-semibold')}>
        <bdi>{entrant.name}</bdi>
        {entrant.kind === 'clan' && (
          <span className="kit-tag ms-1.5 text-xs text-ink-muted">{entrant.tag}</span>
        )}
      </span>
    </span>
  );
}

/**
 * The competition cover: no organizer art exists yet, so every competition gets the same neutral
 * pitch geometry (no invented colours); the name is set large on it.
 */
export function PitchLines({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 240"
      aria-hidden
      className={cx(
        'pointer-events-none absolute inset-y-0 end-0 h-full w-auto max-w-[55%] text-chalk/10',
        className,
      )}
      preserveAspectRatio="xMaxYMid meet"
    >
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <line x1="120" y1="0" x2="120" y2="240" />
        <circle cx="120" cy="120" r="44" />
        <circle cx="120" cy="120" r="2" fill="currentColor" />
        <rect x="190" y="60" width="60" height="120" />
        <rect x="222" y="95" width="30" height="50" />
      </g>
    </svg>
  );
}
