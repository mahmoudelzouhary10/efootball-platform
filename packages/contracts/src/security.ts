import { z } from 'zod';
import { usernameSchema } from './auth';

/**
 * Phase 01: platform roles, two-step verification, step-up, sessions, governance.
 */

export const PLATFORM_ROLES = ['owner', 'admin', 'moderator'] as const;
export type PlatformRoleName = (typeof PLATFORM_ROLES)[number];

/** Roles that staff can grant through the API. `owner` is never granted (bootstrap only). */
export const GRANTABLE_ROLES = ['admin', 'moderator'] as const;
export type GrantableRole = (typeof GRANTABLE_ROLES)[number];

/** Interface names: the stored value `moderator` is shown as "Platform reviewer" (O-8). */
export const ROLE_LABELS: Record<PlatformRoleName, string> = {
  owner: 'Owner',
  admin: 'Admin',
  moderator: 'Platform reviewer',
};

export const REASON_MIN = 10;
export const REASON_MAX = 500;

/** A written reason for a sensitive action. Stored in the audit log. */
export const reasonSchema = z.string().trim().min(REASON_MIN).max(REASON_MAX);

/** A 6-digit authenticator code, or a recovery code (XXXXX-XXXXX, dash optional). */
export const mfaCodeSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s+/g, ''))
  .pipe(z.string().regex(/^(\d{6}|[A-Za-z0-9]{5}-?[A-Za-z0-9]{5})$/, 'mfa_code_format'));

export const roleGrantSchema = z.strictObject({
  username: usernameSchema,
  role: z.enum(GRANTABLE_ROLES),
  reason: reasonSchema,
});
export type RoleGrantInput = z.infer<typeof roleGrantSchema>;

export const roleRevokeSchema = z.strictObject({ reason: reasonSchema });
export type RoleRevokeInput = z.infer<typeof roleRevokeSchema>;

export const cancelRoleChangeSchema = z.strictObject({ reason: reasonSchema });

export const mfaConfirmSchema = z.strictObject({ code: mfaCodeSchema });
export const stepUpSchema = z.strictObject({ code: mfaCodeSchema });
export const mfaDisableSchema = z.strictObject({ code: mfaCodeSchema });

export const loginMfaSchema = z.strictObject({
  challengeToken: z.string().min(20).max(200),
  code: mfaCodeSchema,
});
export type LoginMfaInput = z.infer<typeof loginMfaSchema>;

/** POST /auth/login answers with this instead of the profile when a code is needed. */
export interface LoginChallengeResponse {
  mfaRequired: true;
  challengeToken: string;
  expiresAt: string;
}

export interface MfaStatusResponse {
  enabled: boolean;
  /** Set once enrolment has started but the first code is not confirmed yet. */
  pendingEnrollment: boolean;
  recoveryCodesRemaining: number;
  /** Staff must keep two-step verification on. */
  required: boolean;
}

export interface MfaEnrollmentResponse {
  /** Base32 secret, for typing into the authenticator app by hand. Shown once. */
  secret: string;
  /** otpauth:// URI for the QR code. */
  otpauthUri: string;
}

export interface RecoveryCodesResponse {
  /** Shown once. Only one-way hashes are stored. */
  recoveryCodes: string[];
}

export interface SessionItem {
  id: string;
  current: boolean;
  createdAt: string;
  lastSeenAt: string;
  /** Short description of the browser and system, from the user agent. */
  device: string;
  /** Coarse network hint (first part of the IP address), never the full address. */
  networkHint: string;
  mfaVerified: boolean;
}

export interface SessionsResponse {
  items: SessionItem[];
}

export interface StaffMember {
  userId: string;
  username: string;
  roles: PlatformRoleName[];
  mfaEnabled: boolean;
}

export interface PendingRoleChange {
  id: string;
  username: string;
  role: GrantableRole;
  requestedBy: string;
  reason: string;
  createdAt: string;
  effectiveAt: string;
}

export interface StaffResponse {
  staff: StaffMember[];
  pending: PendingRoleChange[];
}

/** Result of POST /admin/staff/roles: applied now, or pending until `effectiveAt`. */
export type RoleGrantResponse =
  { status: 'applied' } | { status: 'pending'; change: PendingRoleChange };

export interface SystemHealthResponse {
  ok: boolean;
  /** Stable problem ids: no_audit_anchor, audit_anchor_stale, audit_anchor_email_failed, failed_jobs. */
  problems: string[];
  auditAnchor: {
    day: string;
    seq: number;
    emailState: 'sent' | 'pending' | 'failed' | 'unknown';
    ageHours: number;
  } | null;
  queues: { queue: string; retrying: number; failed: number; deadLetter: number }[];
}

// ── Two-step verification reset (P02-01, O-120) ───────────────────────────────

export const MFA_RESET_STATEMENT_MIN = 20;
export const MFA_RESET_STATEMENT_MAX = 1000;

/**
 * Asked from the code step of a sign-in: the challenge proves the password was just entered.
 * Never asks for codes, other passwords or game account details.
 */
export const mfaResetRequestSchema = z.strictObject({
  challengeToken: z.string().min(1).max(200),
  statement: z.string().trim().min(MFA_RESET_STATEMENT_MIN).max(MFA_RESET_STATEMENT_MAX),
});
export type MfaResetRequestInput = z.infer<typeof mfaResetRequestSchema>;

export const mfaResetTokenSchema = z.strictObject({ token: z.string().min(1).max(200) });
export const mfaResetDecisionSchema = z.strictObject({ reason: reasonSchema });

export const MFA_RESET_STATUSES = [
  'awaiting_email',
  'pending_review',
  'approved',
  'completed',
  'rejected',
  'cancelled',
  'expired',
] as const;
export type MfaResetStatus = (typeof MFA_RESET_STATUSES)[number];

export interface MfaResetItem {
  id: string;
  username: string;
  /** Staff accounts: only the owner may decide, and the roles are removed by the reset. */
  isStaff: boolean;
  roles: PlatformRoleName[];
  status: MfaResetStatus;
  statement: string;
  createdAt: string;
  emailConfirmedAt: string | null;
  decidedBy: string | null;
  decisionReason: string | null;
  executesAt: string | null;
}

export interface MfaResetListResponse {
  items: MfaResetItem[];
}

export interface MyMfaResetResponse {
  request: Pick<MfaResetItem, 'id' | 'status' | 'createdAt' | 'executesAt'> | null;
}
