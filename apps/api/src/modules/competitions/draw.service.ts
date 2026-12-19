import { Inject, Injectable } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  CompetitionDrawResponse,
  CompetitionStandingsResponse,
  CompetitionManageResponse,
  ErrorCode,
  FixtureItem,
  RedrawRequestItem,
  RunDrawInput,
  SetSeedsInput,
} from '@efp/contracts';
import { EngineError, validateCompetitionPlan } from '@efp/competition-engine';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, DbExecutor, Tx, uniqueViolationConstraint } from '../../db/db.module';
import {
  clanMemberships,
  clans,
  competitions,
  competitionStaff,
  draws,
  entries,
  entryClanSnapshots,
  entryRosterDepartures,
  entryRosterMembers,
  fixtureResults,
  fixtures,
  playerProfiles,
  playoffs,
  standingGroups,
  standings,
  redrawRequests,
  stages,
  users,
} from '../../db/schema';
import type { AuthContext } from '../identity/session.service';
import { CompetitionService } from './competition.service';
import { ClanEntryService } from './clan-entry.service';
import {
  ALGORITHM_VERSION,
  DrawInputs,
  PlannedStage,
  canonicalInputs,
  planDraw,
} from './draw-builder';
import { EntryService } from './entry.service';

type Competition = typeof competitions.$inferSelect;

const MANAGERS = ['organizer', 'competition_moderator', 'admin'] as const;
/** At most two redraws per stage (revision 3 is the last); also a database CHECK. */
const MAX_REVISION = 3;

/**
 * Seeding, the draw and redraws (P03-06; plan §2.1, §5).
 *
 * - Seeds are set (manual seeding, with a reason) and published before the draw; the published
 *   seeds and the entry list are the draw's inputs.
 * - The draw checks every condition first (rosters locked and big enough, nothing incomplete,
 *   check-in done, independent officials, eligibility), then takes 32 bytes from a CSPRNG and
 *   runs the pure engine. Inputs, randomness and result are stored and published, so anyone can
 *   recompute the draw.
 * - Draw rows are insert-only. One authoritative revision per stage. A redraw needs a request with
 *   a reason and a decision by another person with the exception permission; it retires the
 *   fixtures of the previous revision and is limited to two per stage. Nobody can redraw alone.
 * - A retried draw request (same key) returns the stored draw instead of drawing again.
 */
@Injectable()
export class DrawService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly competitionsSvc: CompetitionService,
    private readonly entriesSvc: EntryService,
    private readonly clanEntries: ClanEntryService,
  ) {}

  // ── seeding ────────────────────────────────────────────────────────────────

  /** registration_closed → seeding, for competitions without entry check-in. */
  async startSeeding(
    auth: AuthContext,
    slug: string,
    version: number,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, ['registration_closed']);
      this.competitionsSvc.expectVersion(c, version);
      const rules = await this.competitionsSvc.currentRules(c, tx);
      if (rules.entryCheckIn) {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, 'Seeding starts when check-in closes');
      }
      await this.entriesSvc.expectNoPending(tx, c.id);
      const now = this.clock.now();
      await tx
        .update(competitions)
        .set({ status: 'seeding', version: c.version + 1, updatedAt: now })
        .where(eq(competitions.id, c.id));
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.seeding_started', { actor });
      return c.id;
    });
    return this.competitionsSvc.manageViewById(auth, id);
  }

  /** Manual seeding: seeds 1..s for some confirmed entries, replacing earlier ones, with a reason. */
  async setSeeds(
    auth: AuthContext,
    slug: string,
    input: SetSeedsInput,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, ['seeding']);
      this.competitionsSvc.expectVersion(c, input.version);
      if (c.seedsPublishedAt)
        throw new AppError(409, ErrorCode.SEEDS_PUBLISHED, 'The seeds are published');
      const rules = await this.competitionsSvc.currentRules(c, tx);
      if (rules.seedingMethod !== 'manual') {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'The rules publish a random draw without seeds',
        );
      }
      const ids = input.seeds.map((s) => s.entryId);
      const numbers = input.seeds.map((s) => s.seed).sort((a, b) => a - b);
      const errors: Record<string, string[]> = {};
      if (new Set(ids).size !== ids.length) errors.seeds = ['an entry is seeded twice'];
      if (numbers.some((n, i) => n !== i + 1))
        errors.seeds = ['seeds must be the whole numbers 1..s'];
      const confirmed = await tx
        .select({ id: entries.id })
        .from(entries)
        .where(and(eq(entries.competitionId, c.id), eq(entries.status, 'confirmed')))
        .for('update');
      const confirmedIds = new Set(confirmed.map((e) => e.id));
      if (ids.some((x) => !confirmedIds.has(x)))
        errors.seeds = ['only confirmed entries can be seeded'];
      if (Object.keys(errors).length) throw AppError.validation(errors);
      await tx.update(entries).set({ seed: null }).where(eq(entries.competitionId, c.id));
      for (const s of input.seeds) {
        await tx.update(entries).set({ seed: s.seed }).where(eq(entries.id, s.entryId));
      }
      await tx
        .update(competitions)
        .set({ version: c.version + 1, updatedAt: this.clock.now() })
        .where(eq(competitions.id, c.id));
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.seeds_set', {
        actor,
        seeds: input.seeds,
        reason: input.reason,
      });
      return c.id;
    });
    return this.competitionsSvc.manageViewById(auth, id);
  }

  /** The actual seeds are published before the draw; after this they cannot change. */
  async publishSeeds(
    auth: AuthContext,
    slug: string,
    version: number,
  ): Promise<CompetitionManageResponse> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, ['seeding']);
      this.competitionsSvc.expectVersion(c, version);
      if (c.seedsPublishedAt)
        throw new AppError(409, ErrorCode.SEEDS_PUBLISHED, 'The seeds are published');
      const problem = await this.seedProblem(tx, c);
      if (problem) throw AppError.validation({ seeds: [problem] });
      const now = this.clock.now();
      await tx
        .update(competitions)
        .set({ seedsPublishedAt: now, version: c.version + 1, updatedAt: now })
        .where(eq(competitions.id, c.id));
      const seeds = await this.seedList(tx, c.id);
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.seeds_published', {
        actor,
        seeds,
      });
      return c.id;
    });
    return this.competitionsSvc.manageViewById(auth, id);
  }

  // ── the draw ───────────────────────────────────────────────────────────────

  async draw(
    auth: AuthContext,
    slug: string,
    input: RunDrawInput,
  ): Promise<CompetitionDrawResponse> {
    await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      // A retry of a request that already drew returns that draw (the competition lock orders them).
      const [done] = await tx
        .select({ id: draws.id })
        .from(draws)
        .innerJoin(stages, eq(stages.id, draws.stageId))
        .where(and(eq(stages.competitionId, c.id), eq(draws.requestKey, input.requestKey)));
      if (done) return;
      this.competitionsSvc.expectStatus(c, ['seeding']);
      this.competitionsSvc.expectVersion(c, input.version);
      const problems = await this.drawProblems(tx, c, input);
      if (Object.keys(problems).length) {
        throw new AppError(422, ErrorCode.DRAW_NOT_READY, 'The draw cannot run yet', problems);
      }
      const rules = await this.competitionsSvc.currentRules(c, tx);
      const confirmed = await tx
        .select({ id: entries.id, seed: entries.seed })
        .from(entries)
        .where(and(eq(entries.competitionId, c.id), eq(entries.status, 'confirmed')));
      const inputs = canonicalInputs({
        format: rules.format,
        entries: confirmed.map((e) => ({ id: e.id, seed: e.seed })),
        schedule: input.schedule,
      });
      const stageCount = rules.format.type === 'groups_knockout' ? 2 : 1;
      const stageIds = Array.from({ length: stageCount }, () => randomUUID());
      const randomness = randomBytes(32).toString('hex');
      const planned = this.plan(inputs, randomness, stageIds);
      const now = this.clock.now();
      for (const [i, p] of planned.entries()) {
        await tx.insert(stages).values({
          id: stageIds[i]!,
          competitionId: c.id,
          order: p.order,
          type: p.type,
          config: p.config,
          status: 'drawn',
          authoritativeDrawRevision: 1,
        });
      }
      await this.storeRevision(tx, planned, stageIds, {
        revision: 1,
        randomness,
        inputs,
        requestKey: input.requestKey,
        performedBy: auth.userId,
        redrawRequestId: null,
        now,
      });
      await tx
        .update(competitions)
        .set({ status: 'drawn', version: c.version + 1, updatedAt: now })
        .where(eq(competitions.id, c.id));
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.drawn', {
        actor,
        revision: 1,
        randomness,
        algorithmVersion: ALGORITHM_VERSION,
        entries: inputs.entries.length,
        fixtures: planned.reduce((n, p) => n + p.fixtures.length, 0),
      });
    });
    return this.publicDraw(slug);
  }

  // ── redraws (the exception policy) ─────────────────────────────────────────

  async requestRedraw(auth: AuthContext, slug: string, reason: string): Promise<RedrawRequestItem> {
    const id = await this.db.transaction(async (tx) => {
      const { c, actor } = await this.competitionsSvc.lockForChange(auth, slug, tx, [...MANAGERS]);
      this.competitionsSvc.expectStatus(c, ['drawn']);
      await this.expectNoResults(tx, c.id);
      const current = await this.currentRevision(tx, c.id);
      if (current >= MAX_REVISION) {
        throw new AppError(409, ErrorCode.REDRAW_LIMIT, 'This draw has had its two redraws');
      }
      try {
        const [row] = await tx
          .insert(redrawRequests)
          .values({ competitionId: c.id, fromRevision: current, requestedBy: auth.userId, reason })
          .returning({ id: redrawRequests.id });
        await this.entriesSvc.record(tx, auth.userId, c, 'competition.redraw_requested', {
          actor,
          requestId: row!.id,
          fromRevision: current,
          reason,
        });
        return row!.id;
      } catch (err) {
        if (uniqueViolationConstraint(err) === 'uq_redraw_request_pending') {
          throw new AppError(
            409,
            ErrorCode.COMPETITION_STATE,
            'A redraw request is already pending',
          );
        }
        throw err;
      }
    });
    return this.requestItem(id);
  }

  async redrawQueue(): Promise<RedrawRequestItem[]> {
    const rows = await this.db
      .select({ id: redrawRequests.id })
      .from(redrawRequests)
      .where(eq(redrawRequests.status, 'pending'))
      .orderBy(asc(redrawRequests.createdAt));
    return Promise.all(rows.map((r) => this.requestItem(r.id)));
  }

  /** Decided by someone other than the requester, with a reason (step-up at the route). */
  async decideRedraw(
    auth: AuthContext,
    requestId: string,
    decision: 'approve' | 'reject',
    reason: string,
  ): Promise<RedrawRequestItem> {
    await this.db.transaction(async (tx) => {
      const [pre] = await tx.select().from(redrawRequests).where(eq(redrawRequests.id, requestId));
      if (!pre) throw AppError.notFound();
      const [comp] = await tx
        .select({ slug: competitions.slug })
        .from(competitions)
        .where(eq(competitions.id, pre.competitionId));
      const c = await this.competitionsSvc.lockRow(comp!.slug, tx);
      const [req] = await tx
        .select()
        .from(redrawRequests)
        .where(eq(redrawRequests.id, requestId))
        .for('update');
      if (req!.status !== 'pending') {
        throw new AppError(409, ErrorCode.COMPETITION_STATE, `This request is ${req!.status}`);
      }
      // The same independence as rule exceptions: not the requester, the organizer or its staff,
      // whatever platform permissions they also hold.
      const staff = await this.competitionsSvc.activeStaff(c.id, tx);
      if (
        req!.requestedBy === auth.userId ||
        c.organizerUserId === auth.userId ||
        staff.some((st) => st.userId === auth.userId)
      ) {
        throw new AppError(
          409,
          ErrorCode.REVIEWER_CONFLICT,
          'You cannot decide a redraw for a competition you organize, staff or asked for',
        );
      }
      const now = this.clock.now();
      await tx
        .update(redrawRequests)
        .set({
          status: decision === 'approve' ? 'approved' : 'rejected',
          decidedBy: auth.userId,
          decidedAt: now,
          decisionReason: reason,
        })
        .where(eq(redrawRequests.id, requestId));
      if (decision === 'reject') {
        await this.entriesSvc.record(tx, auth.userId, c, 'competition.redraw_rejected', {
          requestId,
          reason,
        });
        return;
      }
      // No match has started: the competition is still `drawn`, and no fixture has a result.
      this.competitionsSvc.expectStatus(c, ['drawn']);
      await this.expectNoResults(tx, c.id);
      const current = await this.currentRevision(tx, c.id);
      if (current !== req!.fromRevision) {
        throw new AppError(409, ErrorCode.COMPETITION_STALE, 'The draw changed since the request');
      }
      const revision = current + 1;
      if (revision > MAX_REVISION) {
        throw new AppError(409, ErrorCode.REDRAW_LIMIT, 'This draw has had its two redraws');
      }
      const stageRows = await tx
        .select()
        .from(stages)
        .where(eq(stages.competitionId, c.id))
        .orderBy(asc(stages.order))
        .for('update');
      const [previous] = await tx
        .select()
        .from(draws)
        .where(and(eq(draws.stageId, stageRows[0]!.id), eq(draws.revision, current)));
      // The same published inputs; only the randomness is new.
      const inputs = previous!.inputs as unknown as DrawInputs;
      const randomness = randomBytes(32).toString('hex');
      const stageIds = stageRows.map((s) => s.id);
      const planned = this.plan(inputs, randomness, stageIds);
      const retired = await tx
        .update(fixtures)
        .set({ status: 'retired', retiredAt: now, retiredByRevision: revision })
        .where(and(inArray(fixtures.stageId, stageIds), isNull(fixtures.retiredAt)))
        .returning({ id: fixtures.id });
      await this.storeRevision(tx, planned, stageIds, {
        revision,
        randomness,
        inputs,
        requestKey: randomUUID(),
        performedBy: auth.userId,
        redrawRequestId: requestId,
        now,
      });
      for (const id of stageIds) {
        await tx
          .update(stages)
          .set({ authoritativeDrawRevision: revision })
          .where(eq(stages.id, id));
      }
      await tx
        .update(competitions)
        .set({ version: c.version + 1, updatedAt: now })
        .where(eq(competitions.id, c.id));
      await this.entriesSvc.record(tx, auth.userId, c, 'competition.redrawn', {
        requestId,
        revision,
        supersedes: current,
        randomness,
        retiredFixtures: retired.length,
        reason,
      });
    });
    return this.requestItem(requestId);
  }

  // ── public view ────────────────────────────────────────────────────────────

  /** Published in full: seeds, every draw revision with its inputs and randomness, and fixtures. */
  async publicDraw(slug: string): Promise<CompetitionDrawResponse> {
    const [c] = await this.db.select().from(competitions).where(eq(competitions.slug, slug));
    if (!c || c.publishedAt === null) throw AppError.notFound();
    const stageRows = await this.db
      .select()
      .from(stages)
      .where(eq(stages.competitionId, c.id))
      .orderBy(asc(stages.order));
    const stageIds = stageRows.map((s) => s.id);
    const drawRows = stageIds.length
      ? await this.db
          .select({ d: draws, reason: redrawRequests.reason })
          .from(draws)
          .leftJoin(redrawRequests, eq(redrawRequests.id, draws.redrawRequestId))
          .where(inArray(draws.stageId, stageIds))
          .orderBy(asc(draws.revision))
      : [];
    const fixtureRows = stageIds.length
      ? await this.db
          .select()
          .from(fixtures)
          .where(and(inArray(fixtures.stageId, stageIds), isNull(fixtures.retiredAt)))
          .orderBy(asc(fixtures.round), asc(fixtures.groupNo), asc(fixtures.position))
      : [];
    return {
      seedsPublishedAt: c.seedsPublishedAt?.toISOString() ?? null,
      seeds: c.seedsPublishedAt ? await this.seedList(this.db, c.id) : [],
      entrants: await this.entrantNames(c),
      stages: stageRows.map((s) => ({
        id: s.id,
        order: s.order,
        type: s.type,
        status: s.status,
        config: s.config,
        authoritativeDrawRevision: s.authoritativeDrawRevision,
        draws: drawRows
          .filter((r) => r.d.stageId === s.id)
          .map(({ d, reason }) => ({
            revision: d.revision,
            authoritative: d.revision === s.authoritativeDrawRevision,
            algorithm: d.algorithm,
            algorithmVersion: d.algorithmVersion,
            randomness: d.randomness,
            inputs: d.inputs,
            result: d.result,
            performedAt: d.performedAt.toISOString(),
            redrawReason: reason,
          })),
        fixtures: fixtureRows.filter((f) => f.stageId === s.id).map(toFixtureItem),
      })),
    };
  }

  /**
   * Public standings (P03-07): the cache rebuilt from current finalized results, group status,
   * playoffs (with their published randomness), and every current result. No Game ID anywhere.
   */
  async publicStandings(slug: string): Promise<CompetitionStandingsResponse> {
    const [c] = await this.db.select().from(competitions).where(eq(competitions.slug, slug));
    if (!c || c.publishedAt === null) throw AppError.notFound();
    const names = new Map((await this.entrantNames(c)).map((e) => [e.entryId, e.name]));
    const stageRows = await this.db
      .select()
      .from(stages)
      .where(eq(stages.competitionId, c.id))
      .orderBy(asc(stages.order));
    const out: CompetitionStandingsResponse = { stages: [], results: [] };
    for (const s of stageRows) {
      if (s.type !== 'round_robin' && s.type !== 'groups') continue;
      const groupCount =
        s.type === 'groups' ? Number((s.config as { groupCount?: number }).groupCount ?? 1) : 1;
      const groupNos =
        s.type === 'groups' ? Array.from({ length: groupCount }, (_, i) => i + 1) : [0];
      const groupRows = await this.db
        .select()
        .from(standingGroups)
        .where(eq(standingGroups.stageId, s.id));
      const rows = await this.db
        .select()
        .from(standings)
        .where(eq(standings.stageId, s.id))
        .orderBy(asc(standings.groupNo), asc(standings.position), asc(standings.entryId));
      const ps = await this.db.select().from(playoffs).where(eq(playoffs.stageId, s.id));
      out.stages.push({
        id: s.id,
        order: s.order,
        type: s.type,
        status: s.status,
        groups: groupNos.map((g) => {
          const gr = groupRows.find((x) => x.groupNo === g);
          const mine = rows.filter((r) => r.groupNo === g);
          return {
            groupNo: g,
            status: gr?.status ?? 'open',
            provisional: mine.length === 0 || mine.some((r) => r.provisional),
            rows: mine.map((r) => ({
              entryId: r.entryId,
              name: names.get(r.entryId) ?? '',
              position: r.position,
              tied: r.tied,
              finalRank: r.finalRank,
              played: r.played,
              won: r.won,
              drawn: r.drawn,
              lost: r.lost,
              scoreFor: r.scoreFor,
              scoreAgainst: r.scoreAgainst,
              difference: r.difference,
              points: r.points,
            })),
            playoffs: ps
              .filter((p) => p.groupNo === g)
              .map((p) => ({
                id: p.id,
                spanStart: p.spanStart,
                entries: p.tiedEntries,
                classes: p.classes,
                stageId: p.playoffStageId,
                randomness: p.randomness,
                status: p.status,
                blocks: p.blocks,
              })),
          };
        }),
      });
    }
    const stageIds = stageRows.map((s) => s.id);
    if (stageIds.length) {
      const results = await this.db
        .select({ r: fixtureResults })
        .from(fixtureResults)
        .innerJoin(fixtures, eq(fixtures.id, fixtureResults.fixtureId))
        .where(and(inArray(fixtures.stageId, stageIds), eq(fixtureResults.isCurrent, true)))
        .orderBy(asc(fixtureResults.finalizedAt));
      out.results = results.map(({ r }) => ({
        fixtureId: r.fixtureId,
        revision: r.revision,
        outcome: r.outcome,
        homeScore: r.homeScore,
        awayScore: r.awayScore,
        homeGameGoals: r.homeGameGoals,
        awayGameGoals: r.awayGameGoals,
        source: r.source,
        finalizedAt: r.finalizedAt.toISOString(),
      }));
    }
    return out;
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  private plan(inputs: DrawInputs, randomness: string, stageIds: string[]): PlannedStage[] {
    try {
      return planDraw(inputs, randomness, stageIds, randomUUID);
    } catch (err) {
      if (err instanceof EngineError) {
        const details: Record<string, string[]> = {};
        for (const i of err.issues) (details[`format.${i.path}`] ??= []).push(i.message);
        throw new AppError(
          422,
          ErrorCode.DRAW_NOT_READY,
          'The format cannot be drawn with these entries',
          details,
        );
      }
      throw err;
    }
  }

  private async storeRevision(
    tx: Tx,
    planned: PlannedStage[],
    stageIds: string[],
    o: {
      revision: number;
      randomness: string;
      inputs: DrawInputs;
      requestKey: string;
      performedBy: string;
      redrawRequestId: string | null;
      now: Date;
    },
  ): Promise<void> {
    for (const [i, p] of planned.entries()) {
      await tx.insert(draws).values({
        stageId: stageIds[i]!,
        revision: o.revision,
        algorithm: p.algorithm,
        algorithmVersion: ALGORITHM_VERSION,
        randomness: o.randomness,
        inputs: o.inputs as unknown as Record<string, unknown>,
        result: p.result,
        requestKey: o.requestKey,
        performedBy: o.performedBy,
        performedAt: o.now,
        redrawRequestId: o.redrawRequestId,
        supersedesRevision: o.revision === 1 ? null : o.revision - 1,
      });
      if (p.fixtures.length) {
        await tx
          .insert(fixtures)
          .values(
            p.fixtures.map((f) => ({ ...f, stageId: stageIds[i]!, drawRevision: o.revision })),
          );
      }
    }
  }

  /** A redraw is impossible once any fixture of the competition has a result or was voided. */
  private async expectNoResults(tx: DbExecutor, competitionId: string): Promise<void> {
    const [row] = await tx
      .select({ id: fixtures.id })
      .from(fixtures)
      .innerJoin(stages, eq(stages.id, fixtures.stageId))
      .leftJoin(fixtureResults, eq(fixtureResults.fixtureId, fixtures.id))
      .where(
        and(
          eq(stages.competitionId, competitionId),
          sql`(${fixtureResults.fixtureId} IS NOT NULL OR ${fixtures.status} = 'void')`,
        ),
      )
      .limit(1);
    if (row) {
      throw new AppError(409, ErrorCode.COMPETITION_STATE, 'Results are recorded; no redraw');
    }
  }

  private async currentRevision(tx: DbExecutor, competitionId: string): Promise<number> {
    const [s] = await tx
      .select({ rev: stages.authoritativeDrawRevision })
      .from(stages)
      .where(and(eq(stages.competitionId, competitionId), eq(stages.order, 1)));
    if (!s?.rev) throw new AppError(409, ErrorCode.COMPETITION_STATE, 'There is no draw yet');
    return s.rev;
  }

  private async seedList(executor: DbExecutor, competitionId: string) {
    const rows = await executor
      .select({ entryId: entries.id, seed: entries.seed })
      .from(entries)
      .where(and(eq(entries.competitionId, competitionId), eq(entries.status, 'confirmed')))
      .orderBy(asc(entries.seed));
    return rows.filter((r) => r.seed !== null) as { entryId: string; seed: number }[];
  }

  /** Seeds of confirmed entries must be exactly 1..s (none for a random draw). */
  private async seedProblem(tx: DbExecutor, c: Competition): Promise<string | null> {
    const rules = await this.competitionsSvc.currentRules(c, tx);
    const seeds = (await this.seedList(tx, c.id)).map((s) => s.seed);
    if (rules.seedingMethod === 'random_draw' && seeds.length) return 'a random draw has no seeds';
    if (seeds.some((n, i) => n !== i + 1)) return 'the seeds of confirmed entries must be 1..s';
    return null;
  }

  /** Every unmet condition, keyed by what it concerns. */
  private async drawProblems(
    tx: Tx,
    c: Competition,
    input: RunDrawInput,
  ): Promise<Record<string, string[]>> {
    const problems: Record<string, string[]> = {};
    const add = (k: string, m: string) => (problems[k] ??= []).push(m);
    const rules = await this.competitionsSvc.currentRules(c, tx);
    const now = this.clock.now();
    if (!c.seedsPublishedAt) add('seeds', 'the seeds are not published');
    const seedProblem = await this.seedProblem(tx, c);
    if (seedProblem) add('seeds', seedProblem);
    if (Date.parse(input.schedule.startsAt) < now.getTime()) {
      add('schedule.startsAt', 'the first round cannot start in the past');
    }
    const [existing] = await tx
      .select({ id: stages.id })
      .from(stages)
      .where(eq(stages.competitionId, c.id));
    if (existing) add('competition', 'the competition is already drawn');

    const confirmed = await tx
      .select()
      .from(entries)
      .where(and(eq(entries.competitionId, c.id), eq(entries.status, 'confirmed')))
      .for('update');
    if (confirmed.length < 2) add('entries', 'at least two confirmed entries are needed');
    else {
      // The published format must work for the entries actually confirmed (the same engine checks
      // as at publication, without the tier caps already checked then). Nothing is adapted.
      try {
        const f = rules.format;
        validateCompetitionPlan({
          tier: 'official',
          entryType: c.entryType,
          capacity: confirmed.length,
          gamesPerEncounter: rules.gamesPerEncounter,
          format:
            f.type === 'groups_knockout'
              ? {
                  type: f.type,
                  groupCount: f.groupCount,
                  groupLegs: f.groupLegs,
                  qualifiersPerGroup: f.qualifiersPerGroup,
                }
              : f,
        });
      } catch (err) {
        if (!(err instanceof EngineError)) throw err;
        for (const i of err.issues) {
          add(
            'format',
            `${confirmed.length} confirmed entries cannot fill the published format: ${i.message}. Admit more entries or change the format through a rule exception.`,
          );
        }
      }
    }
    const unresolved = await tx
      .select({ id: entries.id })
      .from(entries)
      .where(and(eq(entries.competitionId, c.id), eq(entries.status, 'pending')));
    if (unresolved.length) add('entries', `${unresolved.length} pending entries are not decided`);

    for (const e of confirmed) {
      const key = `entries.${e.id}`;
      if (rules.entryCheckIn && !e.checkedInAt) add(key, 'has not checked in');
      const problem = await this.entriesSvc.ineligibleEntry(tx, c, e);
      if (problem) add(key, problem.reason);
      if (e.entrantType !== 'clan') continue;
      if (e.rosterState === 'editable') add(key, 'the roster is not locked');
      if (e.rosterState === 'incomplete') add(key, 'the roster is incomplete');
      const eligible = await this.eligibleRosterSize(tx, c, e.id);
      const needed = Math.max(rules.roster?.min ?? 1, rules.gamesPerEncounter);
      if (eligible < needed) add(key, `${eligible} eligible roster players; ${needed} needed`);
    }
    if (c.entryType === 'clan' && now < this.clanEntries.effectiveLockAt(c, rules)) {
      add('rosters', 'the roster lock time has not passed');
    }

    // Officials: an Official competition needs a referee; no official may be an entrant.
    const staff = await this.competitionsSvc.activeStaff(c.id, tx);
    if (c.isOfficial && !staff.some((s) => s.role === 'referee')) {
      add('staff', 'an official competition needs an active referee');
    }
    const conflicted = await this.conflictedOfficials(tx, c);
    for (const u of conflicted) add('staff', `${u} is an official and also takes part`);
    return problems;
  }

  /** Roster players still able to play: not removed, not departed, account active, verified if needed. */
  private async eligibleRosterSize(
    tx: DbExecutor,
    c: Competition,
    entryId: string,
  ): Promise<number> {
    const [row] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(entryRosterMembers)
      .innerJoin(playerProfiles, eq(playerProfiles.id, entryRosterMembers.playerProfileId))
      .innerJoin(users, eq(users.id, playerProfiles.userId))
      .leftJoin(
        entryRosterDepartures,
        eq(entryRosterDepartures.rosterMemberId, entryRosterMembers.id),
      )
      .where(
        and(
          eq(entryRosterMembers.entryId, entryId),
          isNull(entryRosterMembers.removedAt),
          isNull(entryRosterDepartures.id),
          eq(users.status, 'active'),
          c.requiresVerifiedGameId
            ? sql`${playerProfiles.gameIdVerifiedAt} IS NOT NULL`
            : sql`true`,
        ),
      );
    return row!.n;
  }

  /** Usernames of active staff (and the organizer) who are entrants, rostered or clan officials. */
  private async conflictedOfficials(tx: DbExecutor, c: Competition): Promise<string[]> {
    const rows = await tx.execute<{ username: string }>(sql`
      with officials as (
        select ${competitionStaff.userId} as user_id from ${competitionStaff}
        where ${competitionStaff.competitionId} = ${c.id} and ${competitionStaff.revokedAt} is null
        union select ${c.organizerUserId}::uuid
      ), active as (
        select id, player_profile_id, clan_id from entries
        where competition_id = ${c.id} and status in ('pending', 'confirmed', 'waitlisted')
      ), taking_part as (
        select pp.user_id from active a join player_profiles pp on pp.id = a.player_profile_id
        union select pp.user_id from entry_roster_members m join active a on a.id = m.entry_id
          join player_profiles pp on pp.id = m.player_profile_id where m.removed_at is null
        union select pp.user_id from active a join clan_memberships cm on cm.clan_id = a.clan_id
          join player_profiles pp on pp.id = cm.player_id
          where cm.left_at is null and cm.role in ('leader', 'co_leader')
      )
      select u.username from officials o join taking_part t on t.user_id = o.user_id
      join users u on u.id = o.user_id order by u.username`);
    return rows.rows.map((r) => r.username);
  }

  private async entrantNames(c: Competition): Promise<{ entryId: string; name: string }[]> {
    const rows = await this.db
      .select({
        id: entries.id,
        username: users.username,
        snapshotTag: entryClanSnapshots.clanTag,
        clanTag: clans.tag,
      })
      .from(entries)
      .leftJoin(playerProfiles, eq(playerProfiles.id, entries.playerProfileId))
      .leftJoin(users, eq(users.id, playerProfiles.userId))
      .leftJoin(clans, eq(clans.id, entries.clanId))
      .leftJoin(entryClanSnapshots, eq(entryClanSnapshots.entryId, entries.id))
      .where(and(eq(entries.competitionId, c.id), eq(entries.status, 'confirmed')))
      .orderBy(asc(entries.id));
    return rows.map((r) => ({
      entryId: r.id,
      name: r.username ?? r.snapshotTag ?? r.clanTag ?? '',
    }));
  }

  private async requestItem(id: string): Promise<RedrawRequestItem> {
    const [r] = await this.db
      .select({ r: redrawRequests, slug: competitions.slug })
      .from(redrawRequests)
      .innerJoin(competitions, eq(competitions.id, redrawRequests.competitionId))
      .where(eq(redrawRequests.id, id));
    if (!r) throw AppError.notFound();
    return {
      id: r.r.id,
      competitionSlug: r.slug,
      fromRevision: r.r.fromRevision,
      reason: r.r.reason,
      status: r.r.status,
      decisionReason: r.r.decisionReason,
      createdAt: r.r.createdAt.toISOString(),
    };
  }
}

function toFixtureItem(f: typeof fixtures.$inferSelect): FixtureItem {
  return {
    id: f.id,
    key: f.key,
    round: f.round,
    groupNo: f.groupNo,
    position: f.position,
    leg: f.leg,
    status: f.status,
    home: f.homeEntryId,
    away: f.awayEntryId,
    homeSource: f.homeSource,
    awaySource: f.awaySource,
    windowOpensAt: f.windowOpensAt.toISOString(),
    windowClosesAt: f.windowClosesAt.toISOString(),
    drawRevision: f.drawRevision,
  };
}

void clanMemberships;
