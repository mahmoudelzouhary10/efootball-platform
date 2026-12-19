import type { StageItem } from '@efp/contracts';
import { Trophy } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Bracket, type BracketRound } from '@/components/competition/bracket';
import { StandingsTable } from '@/components/competition/standings';
import { EmptyState } from '@/components/ui';
import {
  entrantMap,
  groupLetter,
  lookups,
  resultMap,
  roundName,
  sourceText,
  stageName,
  type Entrant,
} from '@/lib/competition';
import { getTranslations } from '@/lib/copy';
import { getFormatter } from '@/lib/time-server';
import { getCompetition, getDraw, getEntries, getParticipation, getStandings } from '../../data';

type Params = { params: Promise<{ slug: string }> };

export default async function BracketPage({ params }: Params) {
  const { slug } = await params;
  const res = await getCompetition(slug);
  if (!res.ok) notFound();
  const c = res.data;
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
        icon={<Trophy className="size-5" aria-hidden />}
        title={t('bracketPage.noDraw')}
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
  const entrants: Record<string, Entrant> = Object.fromEntries(names);

  const knockoutRounds = (stage: StageItem): BracketRound[] => {
    const rounds = [...new Set(stage.fixtures.map((f) => f.round))].sort((a, b) => a - b);
    return rounds.map((round) => {
      const fx = stage.fixtures
        .filter((f) => f.round === round)
        .sort((a, b) => a.position - b.position);
      return {
        round,
        name: roundName(stage, round),
        window: t('bracketPage.window', {
          from: dt(fx[0]!.windowOpensAt),
          to: dt(fx[0]!.windowClosesAt),
        }),
        fixtures: fx.map((f) => {
          const r = results.get(f.id);
          return {
            id: f.id,
            round: f.round,
            position: f.position,
            status: f.status,
            home: { entryId: f.home, label: sourceText(f.homeSource, fixtureById, stageById) },
            away: { entryId: f.away, label: sourceText(f.awaySource, fixtureById, stageById) },
            score: r ? { home: r.homeScore, away: r.awayScore } : null,
            winnerId: r
              ? r.outcome === 'home'
                ? f.home
                : r.outcome === 'away'
                  ? f.away
                  : null
              : null,
            decided: r?.source === 'official_ruling',
          };
        }),
      };
    });
  };

  const tables = standings?.stages ?? [];

  return (
    <div className="flex flex-col gap-10">
      <h2 className="sr-only">{t('tabs.bracket')}</h2>
      {draw.stages
        .filter((s) => s.type === 'round_robin' || s.type === 'groups')
        .map((stage) => {
          const table = tables.find((x) => x.id === stage.id);
          const q = Number(
            (stage.config as { qualifiersPerGroup?: number }).qualifiersPerGroup ?? 0,
          );
          const groupNos =
            stage.type === 'groups'
              ? Array.from(
                  { length: Number((stage.config as { groupCount?: number }).groupCount ?? 0) },
                  (_, i) => i + 1,
                )
              : [0];
          const groups = groupNos.map(
            (g) =>
              table?.groups.find((x) => x.groupNo === g) ?? {
                groupNo: g,
                status: 'open' as const,
                provisional: true,
                rows: [],
                playoffs: [],
              },
          );
          const drawn = stage.draws.find((d) => d.authoritative)?.result as
            { groups?: { group: number; entries: string[] }[]; positions?: string[] } | undefined;
          const membersOf = (g: number) =>
            stage.type === 'groups'
              ? (drawn?.groups?.find((x) => x.group === g)?.entries ?? [])
              : (drawn?.positions ?? []);
          return (
            <section key={stage.id} aria-labelledby={`stage-${stage.id}`}>
              <h2 id={`stage-${stage.id}`} className="mb-4 text-2xl">
                {stageName(stage)}
              </h2>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
                {groups.map((g) => (
                  <StandingsTable
                    key={g.groupNo}
                    title={
                      stage.type === 'groups'
                        ? t('groupName', { group: groupLetter(g.groupNo) })
                        : t('stage.league')
                    }
                    group={g}
                    entrants={names}
                    qualifiers={stage.type === 'groups' ? q : 0}
                    clan={c.entryType === 'clan'}
                    mine={mine}
                    members={membersOf(g.groupNo)}
                  />
                ))}
              </div>
            </section>
          );
        })}

      {draw.stages
        .filter((s) => s.type === 'single_elimination' || s.type === 'knockout')
        .map((stage) => (
          <section key={stage.id} aria-labelledby={`stage-${stage.id}`}>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id={`stage-${stage.id}`} className="text-2xl">
                {stageName(stage)}
              </h2>
              <p className="text-xs text-ink-muted">{t('bracketPage.advanceNote')}</p>
            </div>
            <Bracket rounds={knockoutRounds(stage)} entrants={entrants} mine={mine} />
          </section>
        ))}
    </div>
  );
}
