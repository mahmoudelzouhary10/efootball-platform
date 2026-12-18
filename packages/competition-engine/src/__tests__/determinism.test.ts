import { describe, expect, it } from 'vitest';
import {
  allocateGroups,
  buildGroupKnockout,
  buildGroupStage,
  buildRoundRobin,
  buildSingleElimination,
  computeStandings,
  knockoutProgress,
  resolvePlayoff,
  validateCompetitionPlan,
} from '../index';
import { RAND_A, deepFreeze, ids } from './helpers';

/**
 * Every public function takes immutable inputs (deeply frozen here, so any write throws) and gives
 * the same output for the same inputs.
 */
describe('immutable inputs and stable outputs', () => {
  const twice = <T>(f: () => T) => {
    const a = f();
    expect(f()).toEqual(a);
    return a;
  };

  it('single elimination and knockout progress', () => {
    const input = deepFreeze({
      entries: ids(11).map((id, i) => (i < 4 ? { id, seed: i + 1 } : { id })),
      randomness: RAND_A,
    });
    const b = twice(() => buildSingleElimination(input));
    const results = deepFreeze({
      'R1-M2': { winner: b.fixtures[1]!.home.type === 'entry' ? b.fixtures[1]!.home.entryId : '' },
    });
    twice(() => knockoutProgress(deepFreeze({ fixtures: b.fixtures, results })));
  });

  it('round robin, groups and crossover', () => {
    twice(() => buildRoundRobin(deepFreeze({ entries: ids(9), legs: 2 as const })));
    const g = twice(() =>
      allocateGroups(
        deepFreeze({
          entries: ids(12).map((id) => ({ id })),
          groupCount: 3,
          method: 'pot_draw' as const,
          randomness: RAND_A,
        }),
      ),
    );
    twice(() => buildGroupStage(deepFreeze(g), 1));
    twice(() => buildGroupKnockout(deepFreeze({ groupCount: 4, qualifiersPerGroup: 2 })));
  });

  it('standings, playoffs and plan validation', () => {
    twice(() =>
      computeStandings(
        deepFreeze({
          entryType: 'clan' as const,
          entries: ['X', 'Y', 'Z'],
          positionClasses: ['q', 'out', 'out'],
          fixtures: [
            {
              key: '1',
              home: 'X',
              away: 'Y',
              status: 'final' as const,
              result: { home: 3, away: 2 },
            },
            { key: '2', home: 'Y', away: 'Z', status: 'pending' as const },
          ],
        }),
      ),
    );
    twice(() =>
      resolvePlayoff(
        deepFreeze({
          entries: ['A', 'B', 'C', 'D', 'E'],
          classes: ['q', 'q', 'out', 'out', 'out'],
          games: {},
          randomness: RAND_A,
        }),
      ),
    );
    twice(() =>
      validateCompetitionPlan(
        deepFreeze({
          tier: 'verified' as const,
          entryType: 'clan' as const,
          capacity: 24,
          gamesPerEncounter: 5,
          format: {
            type: 'groups_knockout' as const,
            groupCount: 4,
            groupLegs: 2 as const,
            qualifiersPerGroup: 2,
          },
        }),
      ),
    );
  });
});
