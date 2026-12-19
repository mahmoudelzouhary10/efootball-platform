import type { PlayoffItem, StandingGroupItem } from '@efp/contracts';
import { CircleCheck, Swords } from 'lucide-react';
import { createTranslator } from '@/lib/copy';
import { ordinal, type Entrant } from '@/lib/competition';
import { EntrantName, ProvisionalBadge } from './parts';
import { Chip, cx } from '../ui';

const t = createTranslator('competitions.standings');

/**
 * A league or group table from the API's standings cache: confirmed and referee-decided results
 * only. Until the group is settled it is marked provisional (dashed) and no place is final.
 */
export function StandingsTable({
  title,
  group,
  entrants,
  qualifiers,
  clan,
  mine,
  members = [],
}: {
  /** The drawn members of the group, listed before any result exists. */
  members?: string[];
  title: string;
  group: StandingGroupItem;
  entrants: Map<string, Entrant>;
  /** Places that go through (groups), 0 in a league. */
  qualifiers: number;
  clan: boolean;
  mine: string | null;
}) {
  const locked = group.status === 'locked';
  return (
    <section aria-label={title} className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg">{title}</h3>
        {locked ? (
          <Chip tone="green" icon={<CircleCheck className="size-3" aria-hidden />}>
            {t('final')}
          </Chip>
        ) : group.status === 'complete' ? (
          <ProvisionalBadge>{t('playoffPending')}</ProvisionalBadge>
        ) : (
          <ProvisionalBadge />
        )}
      </div>
      {group.rows.length === 0 ? (
        <div className="rounded-[var(--radius-control)] bg-surface px-4 py-4 text-sm">
          <p className="text-ink-muted">{t('noResults')}</p>
          {members.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {members.map((id) => (
                <li key={id} className={cx(id === mine && 'text-accent')}>
                  <EntrantName entrant={entrants.get(id)} fallback="" size="xs" />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-control)] bg-surface">
          <table className="w-full min-w-[20rem] text-sm">
            <thead className="text-xs text-ink-muted">
              <tr>
                <th scope="col" className="w-10 px-3 py-2 text-start font-medium">
                  <span className="sr-only">{t('place')}</span>#
                </th>
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {clan ? t('clan') : t('player')}
                </th>
                <th
                  scope="col"
                  className="px-1.5 py-2 text-end font-medium"
                  title={t('playedLong')}
                >
                  {t('played')}
                </th>
                <th
                  scope="col"
                  className="hidden px-1.5 py-2 text-end font-medium sm:table-cell"
                  title={t('wonLong')}
                >
                  {t('won')}
                </th>
                <th
                  scope="col"
                  className="hidden px-1.5 py-2 text-end font-medium sm:table-cell"
                  title={t('drawnLong')}
                >
                  {t('drawn')}
                </th>
                <th
                  scope="col"
                  className="hidden px-1.5 py-2 text-end font-medium sm:table-cell"
                  title={t('lostLong')}
                >
                  {t('lost')}
                </th>
                <th scope="col" className="hidden px-1.5 py-2 text-end font-medium md:table-cell">
                  {clan ? t('games') : t('goals')}
                </th>
                <th scope="col" className="px-1.5 py-2 text-end font-medium" title={t('diffLong')}>
                  {t('diff')}
                </th>
                <th scope="col" className="px-3 py-2 text-end font-medium">
                  {t('points')}
                </th>
              </tr>
            </thead>
            <tbody>
              {group.rows.map((r) => {
                const place = locked ? (r.finalRank ?? r.position) : r.position;
                const through = qualifiers > 0 && place <= qualifiers;
                const shared = locked
                  ? group.rows.filter((x) => (x.finalRank ?? x.position) === place).length > 1
                  : r.tied;
                return (
                  <tr
                    key={r.entryId}
                    className={cx('border-t border-line', r.entryId === mine && 'bg-accent/8')}
                  >
                    <td
                      className={cx(
                        'whitespace-nowrap px-3 py-2.5 tabular',
                        through && locked && 'border-s-4 border-success',
                        through && !locked && 'border-s-4 border-dashed border-success/50',
                      )}
                    >
                      {place}
                      {shared && <span title={t('sharedPlace')}>=</span>}
                    </td>
                    <td className="px-2 py-2.5">
                      <EntrantName entrant={entrants.get(r.entryId)} fallback={r.name} size="xs" />
                    </td>
                    <td className="px-1.5 py-2.5 text-end tabular">{r.played}</td>
                    <td className="hidden px-1.5 py-2.5 text-end tabular sm:table-cell">{r.won}</td>
                    <td className="hidden px-1.5 py-2.5 text-end tabular sm:table-cell">
                      {r.drawn}
                    </td>
                    <td className="hidden px-1.5 py-2.5 text-end tabular sm:table-cell">
                      {r.lost}
                    </td>
                    <td className="hidden px-1.5 py-2.5 text-end tabular md:table-cell">
                      {r.scoreFor}–{r.scoreAgainst}
                    </td>
                    <td className="px-1.5 py-2.5 text-end tabular">
                      {r.difference > 0 ? `+${r.difference}` : r.difference}
                    </td>
                    <td className="px-3 py-2.5 text-end font-semibold tabular">{r.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-ink-muted">
        {qualifiers > 0 ? t('legendGroups', { count: qualifiers }) : t('legendLeague')}{' '}
        {clan ? t('clanNote') : ''}
      </p>
      {group.playoffs.map((p) => (
        <PlayoffCard key={p.id} p={p} entrants={entrants} />
      ))}
    </section>
  );
}

function PlayoffCard({ p, entrants }: { p: PlayoffItem; entrants: Map<string, Entrant> }) {
  return (
    <div className="mt-3 rounded-[var(--radius-control)] bg-surface-2 p-4">
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <Swords className="size-4 text-ink-muted" aria-hidden />
        {t('playoffTitle', { place: ordinal(p.spanStart), count: p.entries.length })}
        {p.status === 'complete' ? (
          <Chip tone="green">{t('playoffSettled')}</Chip>
        ) : (
          <ProvisionalBadge>{t('playoffOpen')}</ProvisionalBadge>
        )}
      </p>
      {p.status === 'complete' && p.blocks ? (
        <ol className="mt-2 flex flex-col gap-1.5">
          {p.blocks.map((b) => (
            <li key={b.start} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="w-10 tabular text-ink-muted">
                {p.spanStart + b.start}
                {b.entries.length > 1 && '='}
              </span>
              {b.entries.map((id) => (
                <EntrantName key={id} entrant={entrants.get(id)} fallback="" size="xs" />
              ))}
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-2 flex flex-wrap gap-3">
          {p.entries.map((id) => (
            <EntrantName key={id} entrant={entrants.get(id)} fallback="" size="xs" />
          ))}
        </div>
      )}
      <p className="mt-2 text-xs text-ink-muted">{t('playoffNote')}</p>
    </div>
  );
}
