import { CalendarClock, CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EntrantName, FixtureStatusChip } from '@/components/competition/parts';
import { EmptyState, cx } from '@/components/ui';
import {
  entrantMap,
  groupLetter,
  lookups,
  resultMap,
  roundName,
  sourceText,
  stageName,
} from '@/lib/competition';
import { getTranslations } from '@/lib/copy';
import { getFormatter } from '@/lib/time-server';
import { getCompetition, getDraw, getEntries, getParticipation, getStandings } from '../../data';

type Params = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mine?: string }>;
};

export default async function FixturesPage({ params, searchParams }: Params) {
  const { slug } = await params;
  const onlyMine = (await searchParams).mine === '1';
  const res = await getCompetition(slug);
  if (!res.ok) notFound();
  const [t, format, draw, standings, list, participation] = await Promise.all([
    getTranslations('competitions'),
    getFormatter(),
    getDraw(slug),
    getStandings(slug),
    getEntries(slug),
    getParticipation(slug),
  ]);
  if (!draw || draw.stages.length === 0) {
    return (
      <EmptyState
        icon={<CalendarDays className="size-5" aria-hidden />}
        title={t('fixturesPage.none')}
        description={t('bracketPage.noDrawHint')}
      />
    );
  }
  const names = entrantMap(list);
  const results = resultMap(standings);
  const { fixtureById, stageById } = lookups(draw);
  const mine = participation?.entry?.id ?? participation?.clan?.entry?.id ?? null;
  const dt = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const base = `/competitions/${slug}/fixtures`;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl">{t('tabs.fixtures')}</h2>
        {mine && (
          <div
            className="flex gap-1 rounded-full bg-surface-2 p-1 text-sm"
            role="group"
            aria-label={t('fixturesPage.filter')}
          >
            {[
              { href: base, label: t('fixturesPage.all'), active: !onlyMine },
              { href: `${base}?mine=1`, label: t('fixturesPage.mine'), active: onlyMine },
            ].map((o) => (
              <Link
                key={o.href}
                href={o.href}
                aria-current={o.active ? 'page' : undefined}
                className={cx(
                  'min-h-9 rounded-full px-3.5 py-1.5',
                  o.active ? 'bg-chalk text-chalk-ink' : 'text-ink-muted',
                )}
              >
                {o.label}
              </Link>
            ))}
          </div>
        )}
      </div>
      <p className="-mt-6 text-xs text-ink-muted">
        {t('fixturesPage.zoneNote', { zone: format.timeZone })}
      </p>

      {draw.stages.map((stage) => {
        const rounds = [...new Set(stage.fixtures.map((f) => f.round))].sort((a, b) => a - b);
        const shown = rounds
          .map((round) => ({
            round,
            fixtures: stage.fixtures
              .filter((f) => f.round === round)
              .filter((f) => !onlyMine || f.home === mine || f.away === mine)
              .sort((a, b) => a.groupNo - b.groupNo || a.position - b.position),
          }))
          .filter((r) => r.fixtures.length);
        if (!shown.length) return null;
        return (
          <section key={stage.id} aria-labelledby={`fx-${stage.id}`}>
            <h3 id={`fx-${stage.id}`} className="mb-3 text-xl">
              {stageName(stage)}
            </h3>
            <div className="flex flex-col gap-5">
              {shown.map(({ round, fixtures }) => (
                <div key={round}>
                  <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="font-semibold">{roundName(stage, round)}</span>
                    <span className="flex items-center gap-1 text-xs text-ink-muted">
                      <CalendarClock className="size-3.5" aria-hidden />
                      <time dateTime={fixtures[0]!.windowOpensAt}>
                        {dt(fixtures[0]!.windowOpensAt)}
                      </time>{' '}
                      –{' '}
                      <time dateTime={fixtures[0]!.windowClosesAt}>
                        {dt(fixtures[0]!.windowClosesAt)}
                      </time>
                    </span>
                  </p>
                  <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-control)] bg-surface">
                    {fixtures.map((f) => {
                      const r = results.get(f.id);
                      const isMine = !!mine && (f.home === mine || f.away === mine);
                      return (
                        <li
                          key={f.id}
                          className={cx(
                            'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]',
                            isMine && 'bg-accent/8',
                          )}
                        >
                          <div className="min-w-0 sm:text-end">
                            <EntrantName
                              entrant={f.home ? names.get(f.home) : undefined}
                              fallback={sourceText(f.homeSource, fixtureById, stageById)}
                              size="xs"
                              strong={r?.outcome === 'home'}
                            />
                          </div>
                          <span
                            className={cx(
                              'score text-base sm:order-none',
                              r ? 'text-ink' : 'text-ink-faint',
                            )}
                          >
                            {r ? `${r.homeScore}–${r.awayScore}` : t('overview.versus')}
                          </span>
                          <div className="min-w-0">
                            <EntrantName
                              entrant={f.away ? names.get(f.away) : undefined}
                              fallback={sourceText(f.awaySource, fixtureById, stageById)}
                              size="xs"
                              strong={r?.outcome === 'away'}
                            />
                          </div>
                          <div className="flex items-center gap-2 justify-self-end">
                            {stage.type === 'groups' && (
                              <span className="text-xs text-ink-muted">
                                {t('groupName', { group: groupLetter(f.groupNo) })}
                              </span>
                            )}
                            <FixtureStatusChip fixture={f} result={r} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
