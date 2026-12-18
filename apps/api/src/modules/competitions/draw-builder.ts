import type { CompetitionFormat } from '@efp/contracts';
import {
  ALGORITHM_VERSION,
  allocateGroups,
  buildGroupKnockout,
  buildGroupStage,
  buildRoundRobin,
  buildSingleElimination,
  KnockoutBracket,
  shuffle,
  Slot,
} from '@efp/competition-engine';
import type { FixtureSource, FixtureStatus, StageType } from '../../db/schema';

/**
 * Turns the published inputs and randomness into stages and fixtures (P03-06). Everything here is
 * a pure function of its arguments (fixture ids come from the `newId` the caller passes), so the
 * same inputs give the same draw; the engine does the actual pairing.
 */
export interface DrawInputs {
  format: CompetitionFormat;
  /** Canonical order: by entry id. Seeds 1..s, others unseeded. */
  entries: { id: string; seed: number | null }[];
  schedule: { startsAt: string; roundHours: number };
}

export interface PlannedFixture {
  id: string;
  key: string;
  round: number;
  groupNo: number;
  position: number;
  leg: number;
  homeEntryId: string | null;
  awayEntryId: string | null;
  homeSource: FixtureSource;
  awaySource: FixtureSource;
  status: Exclude<FixtureStatus, 'retired'>;
  windowOpensAt: Date;
  windowClosesAt: Date;
}

export interface PlannedStage {
  order: number;
  type: StageType;
  config: Record<string, unknown>;
  algorithm: string;
  result: Record<string, unknown>;
  fixtures: PlannedFixture[];
}

export function canonicalInputs(inputs: DrawInputs): DrawInputs {
  return {
    format: inputs.format,
    entries: [...inputs.entries].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    schedule: inputs.schedule,
  };
}

export { ALGORITHM_VERSION };

/**
 * @param stageIds the ids of the stages in order (a group stage's places are sourced by its id).
 * @param newId fixture ids; the caller supplies them so that this function stays pure.
 */
export function planDraw(
  raw: DrawInputs,
  randomnessHex: string,
  stageIds: string[],
  newId: () => string,
): PlannedStage[] {
  const inputs = canonicalInputs(raw);
  const randomness = { hex: randomnessHex };
  const start = Date.parse(inputs.schedule.startsAt);
  const hour = 3_600_000;
  const window = (round: number) => ({
    windowOpensAt: new Date(start + (round - 1) * inputs.schedule.roundHours * hour),
    windowClosesAt: new Date(start + round * inputs.schedule.roundHours * hour),
  });
  const engineEntries = inputs.entries.map((e) =>
    e.seed === null ? { id: e.id } : { id: e.id, seed: e.seed },
  );
  const f = inputs.format;

  if (f.type === 'single_elimination') {
    const bracket = buildSingleElimination({ entries: engineEntries, randomness });
    return [
      {
        order: 1,
        type: 'single_elimination',
        config: { type: f.type },
        algorithm: 'single_elimination',
        result: { seedNumbers: bracket.seedNumbers, size: bracket.size, byes: bracket.byes },
        fixtures: knockoutFixtures(bracket, stageIds[0]!, 0, window, newId),
      },
    ];
  }

  if (f.type === 'round_robin') {
    const order = positions(engineEntries, randomnessHex, 'round-robin/positions');
    const schedule = buildRoundRobin({ entries: order, legs: f.legs });
    const fixtures: PlannedFixture[] = [];
    for (const r of schedule.rounds) {
      r.fixtures.forEach((fx, i) =>
        fixtures.push({
          id: newId(),
          key: fx.key,
          round: r.round,
          groupNo: 0,
          position: i + 1,
          leg: fx.leg,
          homeEntryId: fx.home,
          awayEntryId: fx.away,
          homeSource: { entry: fx.home },
          awaySource: { entry: fx.away },
          status: 'scheduled',
          ...window(r.round),
        }),
      );
    }
    return [
      {
        order: 1,
        type: 'round_robin',
        config: { type: f.type, legs: f.legs },
        algorithm: 'round_robin_circle',
        result: {
          positions: order,
          rests: schedule.rounds.map((r) => ({ round: r.round, entryId: r.rest })),
        },
        fixtures,
      },
    ];
  }

  // Groups, then a knockout filled from group places.
  const groups = allocateGroups({
    entries: engineEntries,
    groupCount: f.groupCount,
    method: f.groupDraw,
    randomness,
  });
  const stage = buildGroupStage(groups, f.groupLegs);
  const groupFixtures: PlannedFixture[] = [];
  let groupRounds = 0;
  for (const g of stage.groups) {
    for (const r of g.schedule.rounds) {
      groupRounds = Math.max(groupRounds, r.round);
      r.fixtures.forEach((fx, i) =>
        groupFixtures.push({
          id: newId(),
          key: fx.key,
          round: r.round,
          groupNo: g.group,
          position: i + 1,
          leg: fx.leg,
          homeEntryId: fx.home,
          awayEntryId: fx.away,
          homeSource: { entry: fx.home },
          awaySource: { entry: fx.away },
          status: 'scheduled',
          ...window(r.round),
        }),
      );
    }
  }
  const knockout = buildGroupKnockout({
    groupCount: f.groupCount,
    qualifiersPerGroup: f.qualifiersPerGroup,
    ...(f.crossoverSeedOrder ? { seedOrder: f.crossoverSeedOrder } : {}),
  });
  return [
    {
      order: 1,
      type: 'groups',
      config: {
        type: 'groups',
        groupCount: f.groupCount,
        legs: f.groupLegs,
        groupDraw: f.groupDraw,
        qualifiersPerGroup: f.qualifiersPerGroup,
      },
      algorithm: `groups_${f.groupDraw}`,
      result: {
        groups: groups.map((g) => ({ group: g.group, label: g.label, entries: g.entries })),
      },
      fixtures: groupFixtures,
    },
    {
      order: 2,
      type: 'knockout',
      config: {
        type: 'knockout',
        source: 'groups',
        qualifiersPerGroup: f.qualifiersPerGroup,
        crossoverSeedOrder: f.crossoverSeedOrder ?? null,
      },
      algorithm: 'group_crossover',
      result: { size: knockout.size, byes: knockout.byes },
      fixtures: knockoutFixtures(knockout, stageIds[0]!, groupRounds, window, newId),
    },
  ];
}

function positions(
  entries: { id: string; seed?: number }[],
  randomnessHex: string,
  context: string,
): string[] {
  const seeded = entries
    .filter((e) => e.seed !== undefined)
    .sort((a, b) => a.seed! - b.seed!)
    .map((e) => e.id);
  const drawn = shuffle(
    entries.filter((e) => e.seed === undefined).map((e) => e.id),
    { hex: randomnessHex },
    context,
  );
  return [...seeded, ...drawn];
}

/**
 * Knockout fixtures. A bye fixture is `bye` from creation when its entry is known: it creates no
 * game, score or win, and its entry is placed straight into the next round. `groupStageId` names
 * the stage a `group_rank` slot refers to.
 */
function knockoutFixtures(
  bracket: KnockoutBracket,
  groupStageId: string,
  roundOffset: number,
  window: (round: number) => { windowOpensAt: Date; windowClosesAt: Date },
  newId: () => string,
): PlannedFixture[] {
  const byKey = new Map<string, PlannedFixture>();
  const source = (slot: Slot): FixtureSource => {
    switch (slot.type) {
      case 'entry':
        return { entry: slot.entryId };
      case 'bye':
        return { bye: true };
      case 'group_rank':
        return { group_rank: [groupStageId, slot.group, slot.rank] };
      case 'winner':
        return { winner_of: byKey.get(slot.of)!.id };
    }
  };
  // A side is known now if it is an entry, or the winner of a bye whose entry is known.
  const known = (slot: Slot): string | null => {
    if (slot.type === 'entry') return slot.entryId;
    if (slot.type === 'winner') {
      const from = byKey.get(slot.of)!;
      return from.status === 'bye' ? from.homeEntryId : null;
    }
    return null;
  };
  const out: PlannedFixture[] = [];
  for (const fx of [...bracket.fixtures].sort((a, b) => a.round - b.round || a.index - b.index)) {
    const home = known(fx.home);
    const away = fx.kind === 'bye' ? null : known(fx.away);
    const status: PlannedFixture['status'] =
      fx.kind === 'bye'
        ? home
          ? 'bye'
          : 'awaiting_sources'
        : home && away
          ? 'scheduled'
          : 'awaiting_sources';
    const planned: PlannedFixture = {
      id: newId(),
      key: fx.key,
      round: roundOffset + fx.round,
      groupNo: 0,
      position: fx.index,
      leg: 1,
      homeEntryId: home,
      awayEntryId: away,
      homeSource: source(fx.home),
      awaySource: source(fx.away),
      status,
      ...window(roundOffset + fx.round),
    };
    byKey.set(fx.key, planned);
    out.push(planned);
  }
  return out;
}
