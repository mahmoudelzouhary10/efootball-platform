import type {
  CompetitionDrawResponse,
  CompetitionFormat,
  CompetitionStandingsResponse,
  CompetitionSummary,
  EntryItem,
  EntryListResponse,
  FixtureItem,
  FixtureResultItem,
  FixtureSourceItem,
  StageItem,
  StandingGroupItem,
  StandingRowItem,
} from '@efp/contracts';
import { createTranslator } from './copy';

const t = createTranslator('competitions');

/**
 * Presentation helpers for competitions (P03-08). Nothing here decides a rule: eligibility,
 * results, standings and qualification all come from the API; this only names and arranges
 * what it returned.
 */

export type Entrant =
  | { kind: 'player'; id: string; name: string; username: string; verified: boolean }
  | { kind: 'clan'; id: string; name: string; tag: string; logoUrl: string | null };

export function entrantOf(e: EntryItem): Entrant | null {
  if (e.player) {
    return {
      kind: 'player',
      id: e.id,
      name: e.player.displayName,
      username: e.player.username,
      verified: e.player.gameIdVerified,
    };
  }
  if (e.clan) {
    return { kind: 'clan', id: e.id, name: e.clan.name, tag: e.clan.tag, logoUrl: e.clan.logoUrl };
  }
  return null;
}

export function entrantMap(list: EntryListResponse | null): Map<string, Entrant> {
  const out = new Map<string, Entrant>();
  for (const e of [...(list?.confirmed ?? []), ...(list?.waitlisted ?? [])]) {
    const x = entrantOf(e);
    if (x) out.set(e.id, x);
  }
  return out;
}

export function resultMap(standings: CompetitionStandingsResponse | null) {
  return new Map<string, FixtureResultItem>(
    (standings?.results ?? []).map((r) => [r.fixtureId, r]),
  );
}

export const groupLetter = (n: number) => String.fromCharCode(64 + n);

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

/** Knockout round names counted back from the final. */
export function knockoutRoundName(round: number, lastRound: number): string {
  const fromEnd = lastRound - round;
  if (fromEnd === 0) return t('round.final');
  if (fromEnd === 1) return t('round.semi');
  if (fromEnd === 2) return t('round.quarter');
  return t('round.of', { count: 2 ** (fromEnd + 1) });
}

export function roundName(stage: StageItem, round: number): string {
  if (stage.type === 'single_elimination' || stage.type === 'knockout') {
    const last = Math.max(...stage.fixtures.map((f) => f.round));
    return knockoutRoundName(round, last);
  }
  if (stage.type === 'playoff') return t('round.playoff', { round });
  return t('round.n', { round });
}

export function stageName(stage: StageItem): string {
  switch (stage.type) {
    case 'single_elimination':
    case 'knockout':
      return t('stage.knockout');
    case 'round_robin':
      return t('stage.league');
    case 'groups':
      return t('stage.groups');
    case 'playoff':
      return t('stage.playoff');
  }
}

/** Words for a side that is not an entry yet. */
export function sourceText(
  src: FixtureSourceItem,
  fixtureById: Map<string, FixtureItem>,
  stageById: Map<string, StageItem>,
): string {
  if ('bye' in src) return t('source.bye');
  if ('group_rank' in src) {
    const [, group, rank] = src.group_rank;
    return t('source.groupRank', { group: groupLetter(group), rank: ordinal(rank) });
  }
  const id = 'winner_of' in src ? src.winner_of : 'loser_of' in src ? src.loser_of : null;
  if (!id) return t('source.tbd');
  const f = fixtureById.get(id);
  if (!f) return t('source.tbd');
  const stage = [...stageById.values()].find((s) => s.fixtures.some((x) => x.id === id));
  const label = t('source.match', {
    round: stage ? roundName(stage, f.round) : '',
    position: f.position,
  });
  return t('winner_of' in src ? 'source.winnerOf' : 'source.loserOf', { match: label.trim() });
}

export function formatSummary(format: CompetitionFormat): string {
  switch (format.type) {
    case 'single_elimination':
      return t('format.single_elimination');
    case 'round_robin':
      return t(format.legs === 2 ? 'format.league2' : 'format.league1');
    case 'groups_knockout':
      return t('format.groups', { groups: format.groupCount, top: format.qualifiersPerGroup });
  }
}

export function tierLabel(c: Pick<CompetitionSummary, 'isOfficial' | 'organizer'>): {
  label: string;
  tone: 'gold' | 'green' | 'neutral';
} {
  if (c.isOfficial) return { label: t('tier.official'), tone: 'gold' };
  if (c.organizer.tier === 'verified' || c.organizer.tier === 'official') {
    return { label: t('tier.verified'), tone: 'green' };
  }
  return { label: t('tier.community'), tone: 'neutral' };
}

export const statusLabel = (status: CompetitionSummary['status']) => t(`status.${status}`);

/** The viewer's own fixtures, earliest round first. */
export function fixturesOf(draw: CompetitionDrawResponse | null, entryId: string | null) {
  if (!draw || !entryId) return [];
  return draw.stages
    .flatMap((s) => s.fixtures.map((f) => ({ stage: s, fixture: f })))
    .filter(({ fixture }) => fixture.home === entryId || fixture.away === entryId)
    .sort((a, b) => a.fixture.windowOpensAt.localeCompare(b.fixture.windowOpensAt));
}

export function lookups(draw: CompetitionDrawResponse | null) {
  const fixtureById = new Map<string, FixtureItem>();
  const stageById = new Map<string, StageItem>();
  for (const s of draw?.stages ?? []) {
    stageById.set(s.id, s);
    for (const f of s.fixtures) fixtureById.set(f.id, f);
  }
  return { fixtureById, stageById };
}

export interface StandingPlace {
  row: StandingRowItem;
  /** The place shown: the final rank once the group is locked, else the live position. */
  place: number;
  /** Another row shows the same place. */
  shared: boolean;
}

/**
 * Rows in the order they are shown. The API lists rows by table position; once a group is
 * locked, playoffs may have reordered the places, so the rows follow the final rank (ascending,
 * shared ranks kept together, table position breaking the display order within a shared rank).
 */
export function standingPlaces(group: Pick<StandingGroupItem, 'status' | 'rows'>): StandingPlace[] {
  const locked = group.status === 'locked';
  const placeOf = (r: StandingRowItem) => (locked ? (r.finalRank ?? r.position) : r.position);
  const counts = new Map<number, number>();
  for (const r of group.rows) counts.set(placeOf(r), (counts.get(placeOf(r)) ?? 0) + 1);
  return group.rows
    .map((row, i) => ({ row, place: placeOf(row), i }))
    .sort((a, b) => a.place - b.place || a.row.position - b.row.position || a.i - b.i)
    .map(({ row, place }) => ({
      row,
      place,
      shared: locked ? (counts.get(place) ?? 0) > 1 : row.tied,
    }));
}
