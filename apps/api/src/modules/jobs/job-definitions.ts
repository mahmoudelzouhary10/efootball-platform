/**
 * Every background job the platform runs, in one place: queue name, retry policy, payload type.
 *
 * Rules for payloads (enforced by JobsService.enqueue):
 *  - IDs and plain facts only. Never a password, token, code, secret or key: the payload is
 *    stored in the database and kept after completion.
 *  - A handler can run more than once (retry after a crash, duplicate delivery). It must check
 *    the current state before acting and make the effect idempotent.
 */

export interface JobDefinition<TData> {
  readonly name: string;
  /** Total attempts = 1 + retryLimit. */
  readonly retryLimit: number;
  /** Seconds before the first retry; doubles each time when retryBackoff is set. */
  readonly retryDelay: number;
  readonly retryBackoff: boolean;
  /** A running attempt that takes longer than this is treated as crashed and retried. */
  readonly expireInSeconds: number;
  /** Jobs that exhaust their retries are copied to `<name>.dead` for inspection. */
  readonly deadLetter: boolean;
  /** UTC cron schedule, for recurring jobs. */
  readonly cron?: string;
  /** Type marker only. */
  readonly _data?: TData;
}

function define<TData>(def: Omit<JobDefinition<TData>, '_data'>): JobDefinition<TData> {
  return def;
}

// ── payloads ─────────────────────────────────────────────────────────────────

/** A finalized result revision (1, 2, …) or a void (revision 0) of one fixture. */
export interface CompetitionAdvanceJob {
  fixtureId: string;
  revision: number;
}

/** Transactional emails. The worker builds the message (and any link token) from these facts. */
export type EmailJob =
  | { kind: 'email_verification'; userId: string }
  | { kind: 'password_reset'; userId: string }
  | { kind: 'security_notice'; userId: string; notice: SecurityNotice }
  /** Link that confirms the account's email for a two-step reset request (token made at send). */
  | { kind: 'mfa_reset_confirm'; userId: string }
  /** The reset was approved: when it happens, and a link to cancel it until then. */
  | { kind: 'mfa_reset_cancel_link'; userId: string; executesAt: string }
  /** Competition notices (rule changes and their decisions). Facts only. */
  | { kind: 'competition_notice'; userId: string; notice: CompetitionNotice };

export type CompetitionNotice =
  | {
      type: 'rule_change_approved';
      competitionName: string;
      slug: string;
      fromVersion: number;
      toVersion: number;
      changedFields: string[];
      affectedRounds: string;
      affectedParticipants: string;
      reason: string;
    }
  | { type: 'rule_exception_rejected'; competitionName: string; slug: string; reason: string }
  /** An entry got a confirmed place: approved by staff, or promoted from the waiting list. */
  | { type: 'entry_confirmed'; competitionName: string; slug: string; how: 'approved' | 'promoted' }
  | { type: 'entry_rejected'; competitionName: string; slug: string; reason: string }
  /** Removed before the draw for missing check-in: no match, no result, no loss. */
  | { type: 'entry_withdrawn_no_check_in'; competitionName: string; slug: string };

/** Facts for a security notification. Never contains a secret. */
export type SecurityNotice =
  | {
      type: 'admin_appointment_requested';
      targetUsername: string;
      effectiveAt: string;
      reason: string;
    }
  | { type: 'admin_appointment_cancelled'; targetUsername: string; reason: string }
  | { type: 'admin_appointment_activated'; targetUsername: string }
  | { type: 'you_are_now_admin' }
  | {
      type: 'role_revoked';
      targetUsername: string;
      role: string;
      byUsername: string;
      reason: string;
    }
  | {
      type: 'role_granted';
      targetUsername: string;
      role: string;
      byUsername: string;
      reason: string;
    }
  | { type: 'mfa_enabled' }
  | { type: 'mfa_disabled' }
  | { type: 'recovery_codes_regenerated' }
  | { type: 'owner_recovery_used'; at: string }
  | {
      type: 'staff_sign_in_new_device';
      username: string;
      userAgent: string;
      ipHint: string;
      at: string;
    }
  | { type: 'audit_anchor'; date: string; seq: number; hash: string }
  | { type: 'mfa_reset_rejected'; reason: string }
  | { type: 'mfa_reset_cancelled' }
  | { type: 'mfa_reset_completed'; removedRoles: string[] }
  /** To the owner: every approved reset, staff or not, so a reviewer can't act unseen. */
  | {
      type: 'mfa_reset_approved_owner';
      targetUsername: string;
      byUsername: string;
      reason: string;
      executesAt: string;
      isStaff: boolean;
    }
  /** To the owner: a staff account asked for a reset (only the owner can decide it). */
  | { type: 'mfa_reset_staff_request'; targetUsername: string }
  | { type: 'organizer_decision'; decision: string; reason: string }
  /** To the owner: every Official appointment (it takes effect at once). */
  | { type: 'official_organizer_appointed'; targetUsername: string; reason: string }
  | { type: 'game_id_verified'; gameId: string }
  | { type: 'game_id_rejected'; reason: string }
  | { type: 'game_id_revoked'; reason: string }
  | { type: 'game_id_reverification_required'; reason: string }
  | { type: 'game_id_appeal_decided'; outcome: 'upheld' | 'overturned'; reason: string }
  | {
      type: 'game_id_conflict_decided';
      outcome: 'dismissed' | 'reverification_required' | 'revoked';
      reason: string;
    };

export interface RuleExceptionJob {
  exceptionId: string;
}

export interface RuleNoticeJob {
  noticeId: string;
}

export interface MfaResetJob {
  requestId: string;
}

export interface RoleChangeJob {
  changeId: string;
}

// ── definitions ──────────────────────────────────────────────────────────────

export const Jobs = {
  email: define<EmailJob>({
    name: 'email.send',
    retryLimit: 8,
    retryDelay: 30,
    retryBackoff: true,
    expireInSeconds: 120,
    deadLetter: true,
  }),
  /** Applies one pending role change once its delay has passed. */
  roleChangeApply: define<RoleChangeJob>({
    name: 'governance.role-change.apply',
    retryLimit: 10,
    retryDelay: 60,
    retryBackoff: true,
    expireInSeconds: 60,
    deadLetter: true,
  }),
  /**
   * Applies an approved rule exception once every notice was accepted by the mail provider (or
   * waived with a reason). Does nothing until then; idempotent.
   */
  ruleExceptionApply: define<RuleExceptionJob>({
    name: 'competitions.rule-exception.apply',
    retryLimit: 10,
    retryDelay: 30,
    retryBackoff: true,
    expireInSeconds: 60,
    deadLetter: true,
  }),
  /**
   * Applies one finalized result (or a void) to what depends on it: knockout slots, group
   * standings, playoffs, qualification. Exactly once per (fixture, revision) by the advancement
   * ledger; recomputes from current state, so duplicates and any order are safe.
   */
  competitionAdvance: define<CompetitionAdvanceJob>({
    name: 'competitions.advance',
    retryLimit: 10,
    retryDelay: 5,
    retryBackoff: true,
    expireInSeconds: 120,
    deadLetter: true,
  }),
  /** Sends one rule-change notice; records provider acceptance or, after the last try, failure. */
  ruleNoticeSend: define<RuleNoticeJob>({
    name: 'competitions.rule-notice.send',
    retryLimit: 8,
    retryDelay: 30,
    retryBackoff: true,
    expireInSeconds: 120,
    deadLetter: true,
  }),
  /** Hourly safety net: re-checks approved exceptions not applied yet (lost jobs, recovery). */
  ruleExceptionSweep: define<Record<string, never>>({
    name: 'competitions.rule-exception.sweep',
    retryLimit: 2,
    retryDelay: 60,
    retryBackoff: false,
    expireInSeconds: 120,
    deadLetter: false,
    cron: '53 * * * *',
  }),
  /** Safety net: applies any due role change whose own job was lost. */
  roleChangeSweep: define<Record<string, never>>({
    name: 'governance.role-change.sweep',
    retryLimit: 2,
    retryDelay: 60,
    retryBackoff: false,
    expireInSeconds: 120,
    deadLetter: false,
    cron: '7 * * * *',
  }),
  /**
   * Emails the owner the audit chain head once per UTC day, an anchor kept outside the database.
   * Runs hourly and does nothing once today's anchor exists, so a day missed because the API was
   * down is caught up at the next hour.
   */
  mfaResetExecute: define<MfaResetJob>({
    name: 'mfa.reset.execute',
    retryLimit: 10,
    retryDelay: 60,
    retryBackoff: true,
    expireInSeconds: 60,
    deadLetter: true,
  }),
  /** Hourly: runs due resets the delayed job missed, and expires stale requests. */
  mfaResetSweep: define<Record<string, never>>({
    name: 'mfa.reset.sweep',
    retryLimit: 2,
    retryDelay: 60,
    retryBackoff: false,
    expireInSeconds: 120,
    deadLetter: false,
    cron: '23 * * * *',
  }),
  /** Hourly: Game ID challenges past their expiry. */
  verificationSweep: define<Record<string, never>>({
    name: 'verification.sweep',
    retryLimit: 2,
    retryDelay: 60,
    retryBackoff: false,
    expireInSeconds: 120,
    deadLetter: false,
    cron: '41 * * * *',
  }),
  auditAnchor: define<Record<string, never>>({
    name: 'audit.anchor',
    retryLimit: 5,
    retryDelay: 300,
    retryBackoff: true,
    expireInSeconds: 300,
    deadLetter: true,
    cron: '15 * * * *',
  }),
} as const;

export type AnyJobDefinition = (typeof Jobs)[keyof typeof Jobs];
export type JobData<D> = D extends JobDefinition<infer T> ? T : never;
