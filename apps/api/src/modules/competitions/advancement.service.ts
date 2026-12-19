import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  ALGORITHM_VERSION,
  computeStandings,
  resolvePlayoff,
  StandingsFixture,
} from '@efp/competition-engine';
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { DB, Database, Tx } from '../../db/db.module';
import {
  advancementLedger,
  competitions,
  draws,
  fixtureResults,
  fixtures,
  FixtureSource,
  playoffs,
  stages,
  standingGroups,
  standings,
} from '../../db/schema';
import { Jobs } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { EntryService } from './entry.service';

type Fixture = typeof fixtures.$inferSelect;
type Stage = typeof stages.$inferSelect;
type Playoff = typeof playoffs.$inferSelect;
type Filled = { fixtureId: string; side: 'home' | 'away'; entryId: string };

const TABLE: Stage['type'][] = ['round_robin', 'groups'];

/**
 * Applies finalized results to what depends on them (P03-07; plan §6).
 *
 * One `competition.advance` job per (fixture, result revision), enqueued with the result. The
 * handler takes the lock of what it changes (the group's `standing_groups` row; for a knockout
 * fixture the fixture itself; for a playoff game its group and then the playoff), stops if the
 * revision is no longer current (stale) or the ledger already has it (duplicate), then recomputes
 * from current results only, never incrementally. So delivery order does not matter, a retry after
 * a crash redoes the whole transaction, and nothing is applied twice.
 *
 * Only dependents wait: a fixture without a current result fills nothing; every other branch and
 * group continues. A group locks (places final, `group_rank` slots filled) only when every fixture
 * is final or void and every consequential tie is settled by a sporting playoff.
 */
@Injectable()
export class AdvancementService implements OnModuleInit {
  private readonly logger = new Logger('Advancement');

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly jobs: JobsService,
    private readonly entriesSvc: EntryService,
  ) {}

  onModuleInit(): void {
    this.jobs.register(Jobs.competitionAdvance, async ({ fixtureId, revision }, ctx) => {
      await this.apply(fixtureId, revision, ctx.id);
    });
  }

  /** Returns what it did, for tests and logs. */
  async apply(
    fixtureId: string,
    revision: number,
    jobId: string,
  ): Promise<'applied' | 'duplicate' | 'stale'> {
    return this.db.transaction(async (tx) => {
      const [pre] = await tx
        .select({ f: fixtures, s: stages })
        .from(fixtures)
        .innerJoin(stages, eq(stages.id, fixtures.stageId))
        .where(eq(fixtures.id, fixtureId));
      if (!pre) return 'stale';
      // Locks, always in this order: group row → playoff row → fixtures.
      let playoff: Playoff | null = null;
      if (TABLE.includes(pre.s.type)) {
        await this.lockGroup(tx, pre.f.stageId, pre.f.groupNo);
      } else if (pre.s.type === 'playoff') {
        const [p] = await tx.select().from(playoffs).where(eq(playoffs.playoffStageId, pre.s.id));
        await this.lockGroup(tx, p!.stageId, p!.groupNo);
        const [locked] = await tx
          .select()
          .from(playoffs)
          .where(eq(playoffs.id, p!.id))
          .for('update');
        playoff = locked!;
      }
      const [f] = await tx.select().from(fixtures).where(eq(fixtures.id, fixtureId)).for('update');
      const fixture = f!;

      // Stale: a later revision superseded this one (its own job applies it), or the void is gone.
      let current: typeof fixtureResults.$inferSelect | undefined;
      if (revision === 0) {
        if (fixture.status !== 'void') return 'stale';
      } else {
        [current] = await tx
          .select()
          .from(fixtureResults)
          .where(and(eq(fixtureResults.fixtureId, fixtureId), eq(fixtureResults.isCurrent, true)));
        if (!current || current.revision !== revision) return 'stale';
      }
      if (fixture.retiredAt !== null) return 'stale';
      const [seen] = await tx
        .select({ id: advancementLedger.fixtureId })
        .from(advancementLedger)
        .where(
          and(
            eq(advancementLedger.fixtureId, fixtureId),
            eq(advancementLedger.resultRevision, revision),
          ),
        );
      if (seen) return 'duplicate';

      const downstream: Record<string, unknown> = {};
      if (TABLE.includes(pre.s.type)) {
        Object.assign(downstream, await this.settleGroup(tx, pre.s, fixture.groupNo));
      } else {
        const winner = current!.outcome === 'home' ? fixture.homeEntryId! : fixture.awayEntryId!;
        const loser = winner === fixture.homeEntryId ? fixture.awayEntryId! : fixture.homeEntryId!;
        downstream.filled = await this.resolveDependents(tx, fixture.id, winner, loser);
        if (playoff) {
          const [parent] = await tx.select().from(stages).where(eq(stages.id, playoff.stageId));
          downstream.playoff = await this.advancePlayoff(tx, playoff);
          Object.assign(downstream, await this.settleGroup(tx, parent!, playoff.groupNo));
        }
      }
      await this.completeStages(tx, pre.s.competitionId);
      // The exactly-once key, written last in the same transaction: a crash before it rolls
      // everything back and the retry redoes the whole step.
      await tx.insert(advancementLedger).values({
        fixtureId,
        resultRevision: revision,
        appliedAt: this.clock.now(),
        jobId,
        downstream,
      });
      return 'applied';
    });
  }

  // ── knockout slots ─────────────────────────────────────────────────────────

  /** Fills `winner_of` / `loser_of` slots of this fixture; a bye fixture passes its entry on. */
  private async resolveDependents(
    tx: Tx,
    fixtureId: string,
    winner: string,
    loser: string | null,
  ): Promise<Filled[]> {
    const deps = await tx
      .select()
      .from(fixtures)
      .where(
        and(
          isNull(fixtures.retiredAt),
          or(
            sql`${fixtures.homeSource}->>'winner_of' = ${fixtureId}`,
            sql`${fixtures.awaySource}->>'winner_of' = ${fixtureId}`,
            sql`${fixtures.homeSource}->>'loser_of' = ${fixtureId}`,
            sql`${fixtures.awaySource}->>'loser_of' = ${fixtureId}`,
          ),
        ),
      )
      .orderBy(asc(fixtures.id))
      .for('update');
    const out: Filled[] = [];
    for (const d of deps) {
      for (const side of ['home', 'away'] as const) {
        const src = (side === 'home' ? d.homeSource : d.awaySource) as FixtureSource;
        const entry =
          'winner_of' in src && src.winner_of === fixtureId
            ? winner
            : 'loser_of' in src && src.loser_of === fixtureId
              ? loser
              : null;
        if (entry) out.push(...(await this.fill(tx, d.id, side, entry)));
      }
    }
    return out;
  }

  /** Sets one side if still empty (idempotent), then the status; cascades through byes. */
  private async fill(
    tx: Tx,
    fixtureId: string,
    side: 'home' | 'away',
    entryId: string,
  ): Promise<Filled[]> {
    const [d] = await tx.select().from(fixtures).where(eq(fixtures.id, fixtureId)).for('update');
    const current = side === 'home' ? d!.homeEntryId : d!.awayEntryId;
    if (current === entryId) return [];
    if (current !== null) {
      throw new Error(`Slot ${fixtureId}.${side} already holds another entry`);
    }
    const home = side === 'home' ? entryId : d!.homeEntryId;
    const away = side === 'away' ? entryId : d!.awayEntryId;
    const isBye = 'bye' in (d!.awaySource as FixtureSource);
    const status: Fixture['status'] =
      isBye && home ? 'bye' : home && away ? 'scheduled' : 'awaiting_sources';
    await tx
      .update(fixtures)
      .set({
        ...(side === 'home' ? { homeEntryId: entryId } : { awayEntryId: entryId }),
        status: d!.status === 'awaiting_sources' ? status : d!.status,
        version: d!.version + 1,
      })
      .where(eq(fixtures.id, fixtureId));
    const filled: Filled[] = [{ fixtureId, side, entryId }];
    // A bye completes at once and passes its entry on: no game, score or win is created.
    if (status === 'bye' && d!.status === 'awaiting_sources') {
      filled.push(...(await this.resolveDependents(tx, fixtureId, home!, null)));
    }
    return filled;
  }

  // ── groups and leagues ─────────────────────────────────────────────────────

  private async lockGroup(tx: Tx, stageId: string, groupNo: number): Promise<void> {
    await tx.insert(standingGroups).values({ stageId, groupNo }).onConflictDoNothing();
    await tx
      .select({ v: standingGroups.version })
      .from(standingGroups)
      .where(and(eq(standingGroups.stageId, stageId), eq(standingGroups.groupNo, groupNo)))
      .for('update');
  }

  /**
   * Recomputes the group from current results (engine, O-16), rebuilds its standings cache, and
   * when complete: creates the playoffs it needs (once), or locks it and fills its `group_rank`
   * slots. Called with the group row locked.
   */
  private async settleGroup(
    tx: Tx,
    stage: Stage,
    groupNo: number,
  ): Promise<Record<string, unknown>> {
    const [group] = await tx
      .select()
      .from(standingGroups)
      .where(and(eq(standingGroups.stageId, stage.id), eq(standingGroups.groupNo, groupNo)));
    if (group!.status === 'locked') return { group: 'locked' };
    const [comp] = await tx
      .select({ entryType: competitions.entryType })
      .from(competitions)
      .where(eq(competitions.id, stage.competitionId));
    const rows = await tx
      .select({ f: fixtures, r: fixtureResults })
      .from(fixtures)
      .leftJoin(
        fixtureResults,
        and(eq(fixtureResults.fixtureId, fixtures.id), eq(fixtureResults.isCurrent, true)),
      )
      .where(
        and(
          eq(fixtures.stageId, stage.id),
          eq(fixtures.groupNo, groupNo),
          isNull(fixtures.retiredAt),
        ),
      )
      .orderBy(asc(fixtures.key));
    const entryIds = [...new Set(rows.flatMap(({ f }) => [f.homeEntryId!, f.awayEntryId!]))].sort();
    const input: StandingsFixture[] = rows.map(({ f, r }) => ({
      key: f.key,
      home: f.homeEntryId!,
      away: f.awayEntryId!,
      status: f.status === 'void' ? 'void' : r ? 'final' : 'pending',
      ...(r && f.status !== 'void'
        ? {
            result: {
              home: r.homeScore,
              away: r.awayScore,
              ...(r.homeGameGoals !== null && r.awayGameGoals !== null
                ? { footballGoals: { home: r.homeGameGoals, away: r.awayGameGoals } }
                : {}),
            },
          }
        : {}),
    }));
    const classes = positionClasses(stage, entryIds.length);
    const table = computeStandings({
      entryType: comp!.entryType,
      entries: entryIds,
      fixtures: input,
      positionClasses: classes,
    });
    const now = this.clock.now();
    await tx
      .delete(standings)
      .where(and(eq(standings.stageId, stage.id), eq(standings.groupNo, groupNo)));
    await tx.insert(standings).values(
      table.rows.map((row) => ({
        stageId: stage.id,
        groupNo,
        entryId: row.entryId,
        position: row.position,
        tied: row.tied,
        finalRank: null,
        played: row.played,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        scoreFor: row.for,
        scoreAgainst: row.against,
        difference: row.difference,
        points: row.points,
        provisional: !table.complete,
        computedAt: now,
      })),
    );
    if (!table.complete) return { group: 'open' };
    if (group!.status === 'open') {
      await tx
        .update(standingGroups)
        .set({ status: 'complete', completedAt: now, version: group!.version + 1 })
        .where(and(eq(standingGroups.stageId, stage.id), eq(standingGroups.groupNo, groupNo)));
    }

    // Consequential ties: one playoff each, created once (unique span).
    const resultRevisions = Object.fromEntries(
      rows.filter(({ r }) => r).map(({ f, r }) => [f.id, r!.revision]),
    );
    // Each settled playoff's placing (plan §6.3): blocks are relative to the tied span, and the
    // entries of one block share its place.
    const placings = new Map<number, { start: number; entries: string[] }[]>();
    let open = 0;
    for (const tie of table.playoffsNeeded) {
      const p = await this.ensurePlayoff(tx, stage, groupNo, tie, resultRevisions);
      if (p.status === 'complete') {
        placings.set(
          tie.start,
          [...p.blocks!].sort((a, b) => a.start - b.start),
        );
      } else open += 1;
    }
    if (open) return { group: 'complete', playoffsOpen: open };

    // Settled: the final order and ranks. Outside a contested span a tie stays shared (it decides
    // nothing); inside one, each block's entries share `span start + block start`.
    const order: string[] = [];
    const rankOf = new Map<string, number>();
    for (const row of table.rows) {
      if (rankOf.has(row.entryId)) continue;
      const placing = placings.get(row.position);
      if (placing) {
        for (const b of placing) {
          for (const entryId of b.entries) {
            order.push(entryId);
            rankOf.set(entryId, row.position + b.start);
          }
        }
      } else {
        order.push(row.entryId);
        rankOf.set(row.entryId, row.position);
      }
    }
    for (const [entryId, rank] of rankOf) {
      await tx
        .update(standings)
        .set({ finalRank: rank })
        .where(
          and(
            eq(standings.stageId, stage.id),
            eq(standings.groupNo, groupNo),
            eq(standings.entryId, entryId),
          ),
        );
    }
    await tx
      .update(standingGroups)
      .set({ status: 'locked', lockedAt: now, finalOrder: order, version: group!.version + 2 })
      .where(and(eq(standingGroups.stageId, stage.id), eq(standingGroups.groupNo, groupNo)));
    const filled = await this.fillGroupRanks(tx, stage.id, groupNo, order);
    const [c] = await tx
      .select()
      .from(competitions)
      .where(eq(competitions.id, stage.competitionId));
    await this.entriesSvc.record(tx, null, c!, 'competition.group_locked', {
      stageId: stage.id,
      groupNo,
      finalOrder: order,
    });
    return { group: 'locked', finalOrder: order, filled };
  }

  /** Fills `group_rank` slots of later stages from a locked group's final order. */
  private async fillGroupRanks(
    tx: Tx,
    stageId: string,
    groupNo: number,
    order: string[],
  ): Promise<Filled[]> {
    const slots = await tx
      .select()
      .from(fixtures)
      .where(
        and(
          isNull(fixtures.retiredAt),
          or(
            sql`${fixtures.homeSource}->'group_rank'->>0 = ${stageId} AND (${fixtures.homeSource}->'group_rank'->>1)::int = ${groupNo}`,
            sql`${fixtures.awaySource}->'group_rank'->>0 = ${stageId} AND (${fixtures.awaySource}->'group_rank'->>1)::int = ${groupNo}`,
          ),
        ),
      )
      .orderBy(asc(fixtures.id))
      .for('update');
    const out: Filled[] = [];
    for (const d of slots) {
      for (const side of ['home', 'away'] as const) {
        const src = (side === 'home' ? d.homeSource : d.awaySource) as FixtureSource;
        if (!('group_rank' in src)) continue;
        const [sid, g, rank] = src.group_rank;
        if (sid !== stageId || g !== groupNo) continue;
        const entry = order[rank - 1];
        if (entry) out.push(...(await this.fill(tx, d.id, side, entry)));
      }
    }
    return out;
  }

  // ── sporting playoffs (plan §6.3) ──────────────────────────────────────────

  private async ensurePlayoff(
    tx: Tx,
    stage: Stage,
    groupNo: number,
    tie: { start: number; entries: readonly string[]; classes: readonly string[] },
    resultRevisions: Record<string, number>,
  ): Promise<Playoff> {
    const [existing] = await tx
      .select()
      .from(playoffs)
      .where(
        and(
          eq(playoffs.stageId, stage.id),
          eq(playoffs.groupNo, groupNo),
          eq(playoffs.spanStart, tie.start),
        ),
      )
      .for('update');
    if (existing) return existing;
    const [{ next }] = (await tx
      .select({ next: sql<number>`coalesce(max(${stages.order}), 0)::int + 1` })
      .from(stages)
      .where(eq(stages.competitionId, stage.competitionId))) as [{ next: number }];
    const playoffStageId = randomUUID();
    const randomness = randomBytes(32).toString('hex');
    const entries = [...tie.entries].sort();
    await tx.insert(stages).values({
      id: playoffStageId,
      competitionId: stage.competitionId,
      order: next,
      type: 'playoff',
      config: { type: 'playoff', of: stage.id, groupNo, spanStart: tie.start },
      status: 'in_progress',
      authoritativeDrawRevision: 1,
    });
    // Published like any draw: the randomness only pairs, it never awards a place.
    await tx.insert(draws).values({
      stageId: playoffStageId,
      revision: 1,
      algorithm: 'sporting_playoff',
      algorithmVersion: ALGORITHM_VERSION,
      randomness,
      inputs: { entries, classes: [...tie.classes] },
      result: {},
      requestKey: randomUUID(),
      performedBy: null,
      performedAt: this.clock.now(),
    });
    const [created] = await tx
      .insert(playoffs)
      .values({
        stageId: stage.id,
        groupNo,
        spanStart: tie.start,
        spanSize: entries.length,
        tiedEntries: entries,
        classes: [...tie.classes],
        playoffStageId,
        randomness,
        createdFromResults: resultRevisions,
      })
      .returning();
    const [c] = await tx
      .select()
      .from(competitions)
      .where(eq(competitions.id, stage.competitionId));
    await this.entriesSvc.record(tx, null, c!, 'competition.playoff_created', {
      playoffId: created!.id,
      stageId: stage.id,
      groupNo,
      spanStart: tie.start,
      entries,
      randomness,
    });
    await this.advancePlayoff(tx, created!);
    const [fresh] = await tx.select().from(playoffs).where(eq(playoffs.id, created!.id));
    return fresh!;
  }

  /** Runs the engine on the decisive games played so far: schedule the next games, or place. */
  private async advancePlayoff(tx: Tx, p: Playoff): Promise<Record<string, unknown>> {
    if (p.status === 'complete') return { status: 'complete' };
    const played = await tx
      .select({ f: fixtures, r: fixtureResults })
      .from(fixtures)
      .leftJoin(
        fixtureResults,
        and(eq(fixtureResults.fixtureId, fixtures.id), eq(fixtureResults.isCurrent, true)),
      )
      .where(eq(fixtures.stageId, p.playoffStageId));
    const games: Record<string, string> = {};
    for (const { f, r } of played) {
      if (r) games[f.key] = r.outcome === 'home' ? f.homeEntryId! : f.awayEntryId!;
    }
    const outcome = resolvePlayoff({
      entries: p.tiedEntries,
      classes: p.classes,
      games,
      randomness: { hex: p.randomness },
    });
    if (outcome.status === 'complete') {
      const blocks = outcome.blocks.map((b) => ({
        start: b.start,
        entries: [...b.entries],
        class: b.class,
      }));
      await tx
        .update(playoffs)
        .set({ status: 'complete', blocks, completedAt: this.clock.now() })
        .where(eq(playoffs.id, p.id));
      await tx.update(stages).set({ status: 'completed' }).where(eq(stages.id, p.playoffStageId));
      return { status: 'complete', blocks };
    }
    const existingKeys = new Set(played.map(({ f }) => f.key));
    const fresh = outcome.games.filter((g) => !existingKeys.has(g.id));
    if (fresh.length) {
      const round = Math.max(0, ...played.map(({ f }) => f.round)) + 1;
      const hours = await this.roundHours(tx, p.stageId);
      const now = this.clock.now();
      await tx.insert(fixtures).values(
        fresh.map((g, i) => ({
          id: randomUUID(),
          stageId: p.playoffStageId,
          drawRevision: 1,
          round,
          groupNo: 0,
          position: i + 1,
          key: g.id,
          homeEntryId: g.home,
          awayEntryId: g.away,
          homeSource: { entry: g.home } as FixtureSource,
          awaySource: { entry: g.away } as FixtureSource,
          status: 'scheduled' as const,
          windowOpensAt: now,
          windowClosesAt: new Date(now.getTime() + hours * 3_600_000),
        })),
      );
    }
    return { status: 'open', scheduled: fresh.map((g) => g.id) };
  }

  /** The published round length of the competition's draw. */
  private async roundHours(tx: Tx, stageId: string): Promise<number> {
    const [d] = await tx
      .select({ inputs: draws.inputs })
      .from(draws)
      .where(eq(draws.stageId, stageId))
      .orderBy(asc(draws.revision))
      .limit(1);
    const schedule = (d?.inputs as { schedule?: { roundHours?: number } } | undefined)?.schedule;
    return schedule?.roundHours ?? 48;
  }

  // ── stage completion ───────────────────────────────────────────────────────

  /**
   * A stage completes when every live fixture is final, void or a bye, every group is locked and
   * no playoff of it is open.
   */
  private async completeStages(tx: Tx, competitionId: string): Promise<void> {
    const list = await tx
      .select()
      .from(stages)
      .where(
        and(
          eq(stages.competitionId, competitionId),
          inArray(stages.status, ['drawn', 'in_progress']),
        ),
      );
    for (const s of list) {
      // A playoff stage completes only when its sporting procedure is resolved (advancePlayoff):
      // finished games alone may still call for another round.
      if (s.type === 'playoff') continue;
      const [{ open }] = (await tx
        .select({ open: sql<number>`count(*)::int` })
        .from(fixtures)
        .where(
          and(
            eq(fixtures.stageId, s.id),
            isNull(fixtures.retiredAt),
            sql`${fixtures.status} NOT IN ('final', 'void', 'bye')`,
          ),
        )) as [{ open: number }];
      if (open) continue;
      if (TABLE.includes(s.type)) {
        const groups =
          s.type === 'groups' ? Number((s.config as { groupCount?: number }).groupCount ?? 1) : 1;
        const [{ locked }] = (await tx
          .select({ locked: sql<number>`count(*)::int` })
          .from(standingGroups)
          .where(and(eq(standingGroups.stageId, s.id), eq(standingGroups.status, 'locked')))) as [
          { locked: number },
        ];
        if (locked < groups) continue;
        const [openPlayoff] = await tx
          .select({ id: playoffs.id })
          .from(playoffs)
          .where(and(eq(playoffs.stageId, s.id), eq(playoffs.status, 'open')));
        if (openPlayoff) continue;
      }
      await tx.update(stages).set({ status: 'completed' }).where(eq(stages.id, s.id));
    }
  }
}

/**
 * Published position classes (plan §6.3): in a group, each qualifying place is its own class
 * (crossover seeds differ), the rest share `out`; in a league only the title is contested.
 */
export function positionClasses(stage: Stage, size: number): string[] {
  if (stage.type === 'groups') {
    const q = Number((stage.config as { qualifiersPerGroup?: number }).qualifiersPerGroup ?? 0);
    return Array.from({ length: size }, (_, i) => (i < q ? `qualify-${i + 1}` : 'out'));
  }
  return Array.from({ length: size }, (_, i) => (i === 0 ? 'title' : 'placed'));
}
