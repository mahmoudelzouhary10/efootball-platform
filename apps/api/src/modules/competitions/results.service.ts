import { Inject, Injectable } from '@nestjs/common';
import { ErrorCode } from '@efp/contracts';
import { and, eq } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import { DB, Database, Tx } from '../../db/db.module';
import {
  competitions,
  fixtureResults,
  fixtures,
  ResultSource,
  stages,
  standingGroups,
} from '../../db/schema';
import { Jobs } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { EntryService } from './entry.service';

type Fixture = typeof fixtures.$inferSelect;
type Stage = typeof stages.$inferSelect;
type Competition = typeof competitions.$inferSelect;

export interface FinalizeResultInput {
  fixtureId: string;
  outcome: 'home' | 'away' | 'draw';
  /** Individuals: goals. Clans: individual games won. */
  homeScore: number;
  awayScore: number;
  /** Clans only (display). */
  homeGameGoals?: number | null;
  awayGameGoals?: number | null;
  source: ResultSource;
  /** What produced it: the confirmation, ruling or encounter id (P05/P06). */
  sourceRef: string;
  finalizedBy: string | null;
}

export interface CorrectResultInput extends FinalizeResultInput {
  expectedRevision: number;
  reason: string;
}

/** Stages where every fixture needs a winner. */
const DECISIVE: Stage['type'][] = ['single_elimination', 'knockout', 'playoff'];
const TABLE: Stage['type'][] = ['round_robin', 'groups'];

/**
 * The internal result finalization interface (P03-07; plan §6.1). No route writes a result in P03:
 * P05 (mutual confirmation, official rulings) and P06 (clan encounter aggregates) call this.
 *
 * - Writes the authoritative revision and enqueues `competition.advance` in the **same**
 *   transaction (the caller's, when one is passed), so a rolled-back finalization leaves neither.
 * - Silence never produces a result: only an explicit call does. Byes, voids, retired fixtures and
 *   fixtures still waiting for a side refuse a result.
 * - The same result again is reported as already final; a different one is refused.
 */
@Injectable()
export class ResultsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly jobs: JobsService,
    private readonly entriesSvc: EntryService,
  ) {}

  async finalize(
    input: FinalizeResultInput,
    tx?: Tx,
  ): Promise<{ revision: number; alreadyFinal: boolean }> {
    return this.inTx(tx, async (t) => {
      const { f, s, c } = await this.lockFixture(t, input.fixtureId);
      const [current] = await t
        .select()
        .from(fixtureResults)
        .where(and(eq(fixtureResults.fixtureId, f.id), eq(fixtureResults.isCurrent, true)));
      if (current) {
        const same =
          current.outcome === input.outcome &&
          current.homeScore === input.homeScore &&
          current.awayScore === input.awayScore &&
          current.homeGameGoals === (input.homeGameGoals ?? null) &&
          current.awayGameGoals === (input.awayGameGoals ?? null);
        if (same) return { revision: current.revision, alreadyFinal: true };
        throw new AppError(
          409,
          ErrorCode.RESULT_CONFLICT,
          'This fixture already has a different final result',
        );
      }
      if (f.status !== 'scheduled') {
        throw new AppError(409, ErrorCode.FIXTURE_NOT_PLAYABLE, `This fixture is ${f.status}`);
      }
      this.validate(input, s, c);
      const now = this.clock.now();
      await t.insert(fixtureResults).values(this.row(input, 1, c, now, null));
      await t
        .update(fixtures)
        .set({ status: 'final', version: f.version + 1 })
        .where(eq(fixtures.id, f.id));
      await this.markInProgress(t, s, c, now);
      await this.jobs.enqueue(Jobs.competitionAdvance, { fixtureId: f.id, revision: 1 }, { tx: t });
      await this.entriesSvc.record(t, input.finalizedBy, c, 'competition.result_finalized', {
        fixtureId: f.id,
        revision: 1,
        outcome: input.outcome,
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        source: input.source,
        sourceRef: input.sourceRef,
      });
      return { revision: 1, alreadyFinal: false };
    });
  }

  /**
   * An official correction: a new revision supersedes the current one. In P03 only for league and
   * group fixtures whose group is still open (nothing downstream has been settled from it);
   * knockout corrections are reconciled against the ledger in a later phase.
   */
  async correct(input: CorrectResultInput, tx?: Tx): Promise<{ revision: number }> {
    return this.inTx(tx, async (t) => {
      await this.lockGroupFirst(t, input.fixtureId);
      const { f, s, c } = await this.lockFixture(t, input.fixtureId);
      if (input.source !== 'official_ruling') {
        throw AppError.forbidden('Only an official ruling corrects a final result');
      }
      if (!TABLE.includes(s.type)) {
        throw new AppError(
          409,
          ErrorCode.COMPETITION_STATE,
          'Knockout results are corrected in a later phase',
        );
      }
      await this.expectGroupOpen(t, f);
      const [current] = await t
        .select()
        .from(fixtureResults)
        .where(and(eq(fixtureResults.fixtureId, f.id), eq(fixtureResults.isCurrent, true)))
        .for('update');
      if (!current) throw new AppError(409, ErrorCode.FIXTURE_NOT_PLAYABLE, 'There is no result');
      if (current.revision !== input.expectedRevision) {
        throw new AppError(409, ErrorCode.COMPETITION_STALE, 'The result changed since');
      }
      this.validate(input, s, c);
      const revision = current.revision + 1;
      const now = this.clock.now();
      await t
        .update(fixtureResults)
        .set({ isCurrent: false })
        .where(
          and(eq(fixtureResults.fixtureId, f.id), eq(fixtureResults.revision, current.revision)),
        );
      await t.insert(fixtureResults).values(this.row(input, revision, c, now, input.reason));
      await this.jobs.enqueue(Jobs.competitionAdvance, { fixtureId: f.id, revision }, { tx: t });
      await this.entriesSvc.record(t, input.finalizedBy, c, 'competition.result_corrected', {
        fixtureId: f.id,
        revision,
        supersedes: current.revision,
        outcome: input.outcome,
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        reason: input.reason,
      });
      return { revision };
    });
  }

  /**
   * Void (league and group only, by staff under the published policy): no points and no result for
   * anyone, and the group can complete. Knockout fixtures are never voided: a slot needs a winner.
   */
  async voidFixture(
    input: { fixtureId: string; reason: string; by: string | null },
    tx?: Tx,
  ): Promise<void> {
    await this.inTx(tx, async (t) => {
      await this.lockGroupFirst(t, input.fixtureId);
      const { f, s, c } = await this.lockFixture(t, input.fixtureId);
      if (!TABLE.includes(s.type)) {
        throw new AppError(
          409,
          ErrorCode.FIXTURE_NOT_PLAYABLE,
          'Knockout fixtures are never voided',
        );
      }
      if (f.status !== 'scheduled') {
        throw new AppError(409, ErrorCode.FIXTURE_NOT_PLAYABLE, `This fixture is ${f.status}`);
      }
      await this.expectGroupOpen(t, f);
      const now = this.clock.now();
      await t
        .update(fixtures)
        .set({
          status: 'void',
          voidReason: input.reason,
          voidedBy: input.by,
          voidedAt: now,
          version: f.version + 1,
        })
        .where(eq(fixtures.id, f.id));
      await this.markInProgress(t, s, c, now);
      await this.jobs.enqueue(Jobs.competitionAdvance, { fixtureId: f.id, revision: 0 }, { tx: t });
      await this.entriesSvc.record(t, input.by, c, 'competition.fixture_voided', {
        fixtureId: f.id,
        reason: input.reason,
      });
    });
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  private inTx<T>(tx: Tx | undefined, fn: (t: Tx) => Promise<T>): Promise<T> {
    return tx ? fn(tx) : this.db.transaction(fn);
  }

  /** Locks the fixture; refuses fixtures of a superseded draw (stale) and cancelled competitions. */
  private async lockFixture(
    tx: Tx,
    fixtureId: string,
  ): Promise<{ f: Fixture; s: Stage; c: Competition }> {
    const [row] = await tx
      .select({ f: fixtures, s: stages, c: competitions })
      .from(fixtures)
      .innerJoin(stages, eq(stages.id, fixtures.stageId))
      .innerJoin(competitions, eq(competitions.id, stages.competitionId))
      .where(eq(fixtures.id, fixtureId))
      .for('update', { of: fixtures });
    if (!row) throw AppError.notFound();
    const { f, s, c } = row;
    if (f.retiredAt !== null || f.drawRevision !== s.authoritativeDrawRevision) {
      throw new AppError(
        409,
        ErrorCode.FIXTURE_NOT_PLAYABLE,
        'This fixture belongs to a superseded draw',
      );
    }
    if (c.status !== 'drawn' && c.status !== 'in_progress') {
      throw new AppError(409, ErrorCode.COMPETITION_STATE, `The competition is ${c.status}`);
    }
    return { f, s, c };
  }

  /** Same lock order as the advance job (group row, then fixture), so the two never deadlock. */
  private async lockGroupFirst(tx: Tx, fixtureId: string): Promise<void> {
    const [pre] = await tx
      .select({ stageId: fixtures.stageId, groupNo: fixtures.groupNo, type: stages.type })
      .from(fixtures)
      .innerJoin(stages, eq(stages.id, fixtures.stageId))
      .where(eq(fixtures.id, fixtureId));
    if (!pre || !TABLE.includes(pre.type)) return;
    await tx
      .insert(standingGroups)
      .values({ stageId: pre.stageId, groupNo: pre.groupNo })
      .onConflictDoNothing();
    await tx
      .select({ v: standingGroups.version })
      .from(standingGroups)
      .where(and(eq(standingGroups.stageId, pre.stageId), eq(standingGroups.groupNo, pre.groupNo)))
      .for('update');
  }

  private async expectGroupOpen(tx: Tx, f: Fixture): Promise<void> {
    const [g] = await tx
      .select({ status: standingGroups.status })
      .from(standingGroups)
      .where(and(eq(standingGroups.stageId, f.stageId), eq(standingGroups.groupNo, f.groupNo)));
    if (g && g.status !== 'open') {
      throw new AppError(409, ErrorCode.GROUP_LOCKED, 'This group is complete');
    }
  }

  private validate(input: FinalizeResultInput, s: Stage, c: Competition): void {
    const errors: Record<string, string[]> = {};
    const ints = [input.homeScore, input.awayScore];
    if (ints.some((n) => !Number.isInteger(n) || n < 0 || n > 99)) {
      errors.score = ['scores are whole numbers from 0 to 99'];
    }
    const level = input.homeScore === input.awayScore;
    if (DECISIVE.includes(s.type)) {
      if (input.outcome === 'draw') errors.outcome = ['this fixture needs a winner'];
      else if (!level && (input.outcome === 'home') !== input.homeScore > input.awayScore) {
        errors.outcome = ['the outcome contradicts the score'];
      }
    } else if (
      (input.outcome === 'draw') !== level ||
      (!level && (input.outcome === 'home') !== input.homeScore > input.awayScore)
    ) {
      errors.outcome = ['the outcome must follow the score'];
    }
    const goals = [input.homeGameGoals ?? null, input.awayGameGoals ?? null];
    if (c.entryType === 'individual' && goals.some((g) => g !== null)) {
      errors.gameGoals = ['only clan encounters carry game goals'];
    }
    if (goals.some((g) => g !== null && (!Number.isInteger(g) || g < 0))) {
      errors.gameGoals = ['game goals are whole numbers'];
    }
    if (Object.keys(errors).length) throw AppError.validation(errors);
  }

  private row(
    input: FinalizeResultInput,
    revision: number,
    c: Competition,
    now: Date,
    reason: string | null,
  ): typeof fixtureResults.$inferInsert {
    return {
      fixtureId: input.fixtureId,
      revision,
      isCurrent: true,
      outcome: input.outcome,
      homeScore: input.homeScore,
      awayScore: input.awayScore,
      homeGameGoals: input.homeGameGoals ?? null,
      awayGameGoals: input.awayGameGoals ?? null,
      source: input.source,
      sourceRef: input.sourceRef,
      ruleVersionNo: c.currentRuleVersionNo!,
      finalizedBy: input.finalizedBy,
      finalizedAt: now,
      supersedeReason: reason,
    };
  }

  private async markInProgress(tx: Tx, s: Stage, c: Competition, now: Date): Promise<void> {
    if (s.status === 'drawn') {
      await tx.update(stages).set({ status: 'in_progress' }).where(eq(stages.id, s.id));
    }
    if (c.status === 'drawn') {
      // Play has started: from now on no redraw is possible (P03-06 requires `drawn`).
      await tx
        .update(competitions)
        .set({ status: 'in_progress', version: c.version + 1, updatedAt: now })
        .where(and(eq(competitions.id, c.id), eq(competitions.status, 'drawn')));
    }
  }
}
