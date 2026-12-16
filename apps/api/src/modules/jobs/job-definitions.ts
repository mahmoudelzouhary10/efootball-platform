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

/** Transactional emails. The worker builds the message (and any link token) from these facts. */
export type EmailJob =
  | { kind: 'email_verification'; userId: string }
  | { kind: 'password_reset'; userId: string }
  | { kind: 'security_notice'; userId: string; notice: SecurityNotice };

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
  | { type: 'audit_anchor'; date: string; seq: number; hash: string };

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
