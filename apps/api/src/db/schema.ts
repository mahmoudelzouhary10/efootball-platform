import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Database schema. Integrity rules live here (FKs, CHECKs, unique indexes) so that a bug in
 * application code cannot violate them. Each table is owned by one module (noted per table).
 */

/** Case-insensitive text. Requires `CREATE EXTENSION citext` (first migration). */
const citext = customType<{ data: string }>({
  dataType: () => 'citext',
});

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

// ── identity ────────────────────────────────────────────────────────────────

export const USER_STATUSES = ['active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: citext('email').notNull(),
    username: citext('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    status: text('status').$type<UserStatus>().notNull().default('active'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_users_email').on(t.email),
    uniqueIndex('uq_users_username').on(t.username),
    check('ck_users_status', sql`${t.status} IN ('active', 'disabled')`),
    check('ck_users_username_format', sql`${t.username} ~ '^[A-Za-z0-9_]{3,20}$'`),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** SHA-256 (hex) of the cookie token. The raw token is never stored. */
    tokenHash: text('token_hash').notNull(),
    createdAt: createdAt(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    /** Sliding idle expiry, pushed forward on use. */
    idleExpiresAt: timestamp('idle_expires_at', { withTimezone: true }).notNull(),
    /** Hard cap regardless of activity. */
    absoluteExpiresAt: timestamp('absolute_expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    ip: text('ip'),
    userAgent: text('user_agent'),
    /** Set when the session was opened (or upgraded) with a second factor. Staff need it. */
    mfaVerifiedAt: timestamp('mfa_verified_at', { withTimezone: true }),
    /** Last fresh code entry, for step-up on sensitive actions (valid for a few minutes). */
    stepUpAt: timestamp('step_up_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('uq_sessions_token_hash').on(t.tokenHash),
    index('ix_sessions_user_active')
      .on(t.userId)
      .where(sql`${t.revokedAt} IS NULL`),
  ],
);

/** `mfa_challenge`: the second step of a sign-in, issued after a correct password. */
export const AUTH_TOKEN_PURPOSES = [
  'email_verification',
  'password_reset',
  'mfa_challenge',
  'mfa_reset_confirm',
  'mfa_reset_cancel',
] as const;
export type AuthTokenPurpose = (typeof AUTH_TOKEN_PURPOSES)[number];

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose').$type<AuthTokenPurpose>().notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_auth_tokens_hash').on(t.tokenHash),
    index('ix_auth_tokens_user_purpose').on(t.userId, t.purpose),
    check(
      'ck_auth_tokens_purpose',
      sql`${t.purpose} IN ('email_verification', 'password_reset', 'mfa_challenge', 'mfa_reset_confirm', 'mfa_reset_cancel')`,
    ),
  ],
);

/**
 * Authenticator-app (TOTP) secret, encrypted with AES-256-GCM (MFA_ENCRYPTION_KEY, the user id
 * as associated data). `confirmed_at` is null while enrolment waits for the first code.
 * `last_used_step` blocks replay: a code is accepted only for a later time step.
 */
export const userMfa = pgTable('user_mfa', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  secretCiphertext: text('secret_ciphertext').notNull(),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  lastUsedStep: bigint('last_used_step', { mode: 'number' }),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** One-time recovery codes. Only a keyed one-way hash (HMAC-SHA256) is stored. */
export const mfaRecoveryCodes = pgTable(
  'mfa_recovery_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('uq_mfa_recovery_code').on(t.userId, t.codeHash)],
);

// ── access ──────────────────────────────────────────────────────────────────

/**
 * `owner`: exactly one, created by the server CLI, never granted or revoked through the API.
 * `moderator` is the stored value of the role shown as "Platform reviewer".
 */
export const PLATFORM_ROLES = ['owner', 'admin', 'moderator'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<PlatformRole>().notNull(),
    grantedBy: uuid('granted_by').references(() => users.id, { onDelete: 'set null' }),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.role] }),
    check('ck_user_roles_role', sql`${t.role} IN ('owner', 'admin', 'moderator')`),
    // At most one owner, enforced by the database.
    uniqueIndex('uq_user_roles_single_owner')
      .on(t.role)
      .where(sql`${t.role} = 'owner'`),
  ],
);

export const ROLE_CHANGE_STATUSES = ['pending', 'cancelled', 'applied'] as const;
export type RoleChangeStatus = (typeof ROLE_CHANGE_STATUSES)[number];

/**
 * Delayed role grants (governance Model A): an admin appointment waits 24 hours, during which
 * the owner is notified and can cancel it. The pending admin has no privilege until applied.
 * Applying and cancelling both lock the row, so exactly one of them wins.
 */
export const pendingRoleChanges = pgTable(
  'pending_role_changes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    targetUserId: uuid('target_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    role: text('role').$type<'admin'>().notNull(),
    requestedBy: uuid('requested_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: text('reason').notNull(),
    status: text('status').$type<RoleChangeStatus>().notNull().default('pending'),
    createdAt: createdAt(),
    effectiveAt: timestamp('effective_at', { withTimezone: true }).notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'restrict' }),
    cancelReason: text('cancel_reason'),
  },
  (t) => [
    check('ck_pending_role_change_role', sql`${t.role} IN ('admin')`),
    check('ck_pending_role_change_status', sql`${t.status} IN ('pending', 'cancelled', 'applied')`),
    check('ck_pending_role_change_delay', sql`${t.effectiveAt} > ${t.createdAt}`),
    uniqueIndex('uq_pending_role_change_open')
      .on(t.targetUserId, t.role)
      .where(sql`${t.status} = 'pending'`),
    index('ix_pending_role_change_due')
      .on(t.effectiveAt)
      .where(sql`${t.status} = 'pending'`),
  ],
);

/**
 * Break-glass recovery for the owner (O-107: the owner is never locked out). Only the SHA-256
 * of the token is stored. Used only by the server CLI `owner:recover`; no HTTP route reads it.
 * At most one live token: issuing a new one revokes the old.
 */
export const ownerRecoveryTokens = pgTable(
  'owner_recovery_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    tokenHash: text('token_hash').notNull(),
    createdAt: createdAt(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('uq_owner_recovery_token_hash').on(t.tokenHash),
    uniqueIndex('uq_owner_recovery_live')
      .on(t.userId)
      .where(sql`${t.usedAt} IS NULL AND ${t.revokedAt} IS NULL`),
  ],
);

// ── platform ────────────────────────────────────────────────────────────────

/**
 * Append-only, hash-chained audit trail (migration 0003).
 *
 * `seq`, `prev_hash` and `hash` are set by the `audit_logs_chain` trigger, never by the app:
 * each row's hash covers its content and the previous row's hash, in `seq` order. Triggers
 * reject UPDATE, DELETE and TRUNCATE. See docs/operations/audit-log.md for what this does and
 * does not protect against.
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /**
     * Null for system actions (jobs, CLI). Accounts are anonymized, never deleted, so this
     * reference never changes after the row is written.
     */
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'restrict' }),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    ip: text('ip'),
    createdAt: createdAt(),
    seq: bigint('seq', { mode: 'number' }),
    prevHash: text('prev_hash'),
    hash: text('hash'),
  },
  (t) => [
    index('ix_audit_target').on(t.targetType, t.targetId),
    index('ix_audit_actor').on(t.actorUserId),
    index('ix_audit_created').on(t.createdAt.desc(), t.id.desc()),
    uniqueIndex('uq_audit_seq').on(t.seq),
    // Two rows can never claim the same predecessor: the chain cannot fork.
    uniqueIndex('uq_audit_prev_hash').on(t.prevHash),
    check(
      'ck_audit_chained',
      sql`${t.seq} IS NOT NULL AND ${t.prevHash} IS NOT NULL AND ${t.hash} IS NOT NULL`,
    ),
  ],
);

/**
 * One anchor per UTC day: the chain head emailed to the owner. The email is the copy outside the
 * database; this row records that it was made and which job delivered it, for monitoring.
 */
export type MfaResetStatus =
  | 'awaiting_email'
  | 'pending_review'
  | 'approved'
  | 'completed'
  | 'rejected'
  | 'cancelled'
  | 'expired';

/**
 * Human-reviewed two-step resets (P02-01, O-120).
 * Only the account holder can open one, right after entering the password; the email link
 * confirms control of the account's address. A reviewer approves with a reason, then the reset
 * waits `executes_at` (a cancellation window) before factors, sessions and roles are removed.
 * At most one open request per account. Owned by the governance module.
 */
export const mfaResetRequests = pgTable(
  'mfa_reset_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').$type<MfaResetStatus>().notNull().default('awaiting_email'),
    statement: text('statement').notNull(),
    createdAt: createdAt(),
    emailConfirmedAt: timestamp('email_confirmed_at', { withTimezone: true }),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    executesAt: timestamp('executes_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    /** Roles removed by the reset (staff). Kept for the record; regranting is a normal appointment. */
    removedRoles: jsonb('removed_roles').$type<string[]>(),
  },
  (t) => [
    check(
      'ck_mfa_reset_status',
      sql`${t.status} IN ('awaiting_email', 'pending_review', 'approved', 'completed', 'rejected', 'cancelled', 'expired')`,
    ),
    check('ck_mfa_reset_statement', sql`char_length(${t.statement}) BETWEEN 20 AND 1000`),
    check(
      'ck_mfa_reset_decided',
      sql`${t.status} NOT IN ('approved', 'completed', 'rejected') OR (${t.decidedBy} IS NOT NULL AND ${t.decisionReason} IS NOT NULL)`,
    ),
    check(
      'ck_mfa_reset_window',
      sql`${t.status} NOT IN ('approved', 'completed') OR ${t.executesAt} > ${t.decidedAt}`,
    ),
    check('ck_mfa_reset_not_self', sql`${t.decidedBy} IS NULL OR ${t.decidedBy} <> ${t.userId}`),
    uniqueIndex('uq_mfa_reset_open')
      .on(t.userId)
      .where(sql`${t.status} IN ('awaiting_email', 'pending_review', 'approved')`),
    index('ix_mfa_reset_due')
      .on(t.executesAt)
      .where(sql`${t.status} = 'approved'`),
  ],
);

export const auditAnchors = pgTable('audit_anchors', {
  day: date('day', { mode: 'string' }).primaryKey(),
  seq: bigint('seq', { mode: 'number' }).notNull(),
  hash: text('hash').notNull(),
  ownerUserId: uuid('owner_user_id').references(() => users.id, { onDelete: 'restrict' }),
  emailJobId: text('email_job_id'),
  createdAt: createdAt(),
});

/** The newest chain position. One row (id = 1), written only by the audit_logs_chain trigger. */
export const auditChainHead = pgTable(
  'audit_chain_head',
  {
    id: smallint('id').primaryKey(),
    seq: bigint('seq', { mode: 'number' }).notNull(),
    hash: text('hash').notNull(),
  },
  (t) => [check('ck_audit_chain_head_single', sql`${t.id} = 1`)],
);

// ── mail ────────────────────────────────────────────────────────────────────

/**
 * One row per email the provider accepted, keyed by the job that sent it. Makes the email job
 * idempotent: a retried or duplicated job finds its row and does not send again.
 */
export const emailDeliveries = pgTable(
  'email_deliveries',
  {
    jobId: text('job_id').primaryKey(),
    kind: text('kind').notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('ix_email_deliveries_user').on(t.userId, t.sentAt.desc())],
);

// ── media ───────────────────────────────────────────────────────────────────

/**
 * `verification_evidence` is private: never served by the public media route, only through the
 * verification module to the player and its reviewers (P02-04).
 */
export const MEDIA_KINDS = ['clan_logo', 'avatar', 'verification_evidence'] as const;
export const PRIVATE_MEDIA_KINDS: readonly string[] = ['verification_evidence'];
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** Uploaded images. Files are always re-encoded server-side; the original upload is never stored. */
export const media = pgTable(
  'media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerUserId: uuid('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
    kind: text('kind').$type<MediaKind>().notNull(),
    storageKey: text('storage_key').notNull(),
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_media_storage_key').on(t.storageKey),
    index('ix_media_owner').on(t.ownerUserId),
    check('ck_media_kind', sql`${t.kind} IN ('clan_logo', 'avatar', 'verification_evidence')`),
    check('ck_media_size', sql`${t.byteSize} > 0 AND ${t.width} > 0 AND ${t.height} > 0`),
  ],
);

// ── players ─────────────────────────────────────────────────────────────────

export const playerProfiles = pgTable(
  'player_profiles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** As typed by the player (for display). */
    gameId: text('game_id').notNull(),
    /** Uppercase, separators removed. Uniqueness is enforced on this. */
    gameIdNormalized: text('game_id_normalized').notNull(),
    displayName: text('display_name').notNull(),
    countryCode: text('country_code').notNull(),
    avatarMediaId: uuid('avatar_media_id').references(() => media.id, { onDelete: 'set null' }),
    bio: text('bio'),
    /**
     * Mirror of the current game identity being Verified (game_identities). Written only by the
     * verification module, in the same transaction as the status change, so profile and clan
     * pages can read it cheaply. Null = not verified (the default). Konami offers no API.
     */
    gameIdVerifiedAt: timestamp('game_id_verified_at', { withTimezone: true }),
    gameIdVerifiedBy: uuid('game_id_verified_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_player_user').on(t.userId),
    uniqueIndex('uq_player_game_id').on(t.gameIdNormalized),
    check('ck_player_country', sql`${t.countryCode} ~ '^[A-Z]{2}$'`),
    check('ck_player_display_name', sql`char_length(${t.displayName}) BETWEEN 2 AND 24`),
    check('ck_player_bio', sql`${t.bio} IS NULL OR char_length(${t.bio}) <= 280`),
    check('ck_player_game_id', sql`${t.gameIdNormalized} ~ '^[A-Z0-9]{4,24}$'`),
  ],
);

// ── clans ───────────────────────────────────────────────────────────────────

export const CLAN_STATUSES = ['active', 'disbanded'] as const;
export type ClanStatus = (typeof CLAN_STATUSES)[number];

export const clans = pgTable(
  'clans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: citext('name').notNull(),
    tag: citext('tag').notNull(),
    logoMediaId: uuid('logo_media_id').references(() => media.id, { onDelete: 'set null' }),
    description: text('description').notNull(),
    contactUrl: text('contact_url').notNull(),
    status: text('status').$type<ClanStatus>().notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_clans_name').on(t.name),
    uniqueIndex('uq_clans_tag').on(t.tag),
    check('ck_clans_status', sql`${t.status} IN ('active', 'disbanded')`),
    check('ck_clans_tag', sql`${t.tag} ~ '^[A-Z0-9]{2,5}$'`),
    check('ck_clans_name', sql`char_length(${t.name}) BETWEEN 3 AND 32`),
    check('ck_clans_contact_url', sql`${t.contactUrl} LIKE 'https://%'`),
    index('ix_clans_name_trgm').using('gin', sql`${t.name} gin_trgm_ops`),
  ],
);

export const CLAN_APPLICATION_STATUSES = ['pending', 'approved', 'rejected', 'withdrawn'] as const;
export type ClanApplicationStatus = (typeof CLAN_APPLICATION_STATUSES)[number];

export const clanApplications = pgTable(
  'clan_applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicantPlayerId: uuid('applicant_player_id')
      .notNull()
      .references(() => playerProfiles.id, { onDelete: 'cascade' }),
    name: citext('name').notNull(),
    tag: citext('tag').notNull(),
    logoMediaId: uuid('logo_media_id').references(() => media.id, { onDelete: 'set null' }),
    description: text('description').notNull(),
    contactUrl: text('contact_url').notNull(),
    status: text('status').$type<ClanApplicationStatus>().notNull().default('pending'),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    clanId: uuid('clan_id').references(() => clans.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // One open application per player, and no two open applications for the same name/tag.
    uniqueIndex('uq_clan_app_pending_applicant')
      .on(t.applicantPlayerId)
      .where(sql`${t.status} = 'pending'`),
    uniqueIndex('uq_clan_app_pending_name')
      .on(t.name)
      .where(sql`${t.status} = 'pending'`),
    uniqueIndex('uq_clan_app_pending_tag')
      .on(t.tag)
      .where(sql`${t.status} = 'pending'`),
    uniqueIndex('uq_clan_app_clan').on(t.clanId),
    index('ix_clan_app_status_created').on(t.status, t.createdAt, t.id),
    check(
      'ck_clan_app_status',
      sql`${t.status} IN ('pending', 'approved', 'rejected', 'withdrawn')`,
    ),
    check('ck_clan_app_tag', sql`${t.tag} ~ '^[A-Z0-9]{2,5}$'`),
    check(
      'ck_clan_app_rejection',
      sql`(${t.status} = 'rejected') = (${t.rejectionReason} IS NOT NULL)`,
    ),
    check('ck_clan_app_approved_clan', sql`(${t.status} = 'approved') = (${t.clanId} IS NOT NULL)`),
  ],
);

export const CLAN_ROLES = ['leader', 'co_leader', 'member'] as const;
export type ClanRole = (typeof CLAN_ROLES)[number];

export const clanMemberships = pgTable(
  'clan_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clanId: uuid('clan_id')
      .notNull()
      .references(() => clans.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => playerProfiles.id, { onDelete: 'cascade' }),
    role: text('role').$type<ClanRole>().notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    leftAt: timestamp('left_at', { withTimezone: true }),
    leaveReason: text('leave_reason').$type<'left' | 'kicked'>(),
  },
  (t) => [
    // Approved rule: a player is in at most one clan at a time.
    uniqueIndex('uq_one_active_membership')
      .on(t.playerId)
      .where(sql`${t.leftAt} IS NULL`),
    // Exactly one active leader per clan (at most one here; services keep it at least one).
    uniqueIndex('uq_one_leader')
      .on(t.clanId)
      .where(sql`${t.role} = 'leader' AND ${t.leftAt} IS NULL`),
    index('ix_memberships_clan_active')
      .on(t.clanId)
      .where(sql`${t.leftAt} IS NULL`),
    check('ck_membership_role', sql`${t.role} IN ('leader', 'co_leader', 'member')`),
    check('ck_membership_leave', sql`(${t.leftAt} IS NULL) = (${t.leaveReason} IS NULL)`),
    check(
      'ck_membership_leave_reason',
      sql`${t.leaveReason} IS NULL OR ${t.leaveReason} IN ('left', 'kicked')`,
    ),
  ],
);

export const INVITATION_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'revoked',
  'cancelled',
] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export const clanInvitations = pgTable(
  'clan_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clanId: uuid('clan_id')
      .notNull()
      .references(() => clans.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => playerProfiles.id, { onDelete: 'cascade' }),
    invitedByPlayerId: uuid('invited_by_player_id').references(() => playerProfiles.id, {
      onDelete: 'set null',
    }),
    status: text('status').$type<InvitationStatus>().notNull().default('pending'),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('uq_invitation_pending')
      .on(t.clanId, t.playerId)
      .where(sql`${t.status} = 'pending'`),
    index('ix_invitation_player_pending')
      .on(t.playerId)
      .where(sql`${t.status} = 'pending'`),
    check(
      'ck_invitation_status',
      sql`${t.status} IN ('pending', 'accepted', 'declined', 'revoked', 'cancelled')`,
    ),
  ],
);

export const JOIN_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type JoinRequestStatus = (typeof JOIN_REQUEST_STATUSES)[number];

export const clanJoinRequests = pgTable(
  'clan_join_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clanId: uuid('clan_id')
      .notNull()
      .references(() => clans.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => playerProfiles.id, { onDelete: 'cascade' }),
    message: text('message'),
    status: text('status').$type<JoinRequestStatus>().notNull().default('pending'),
    decidedByPlayerId: uuid('decided_by_player_id').references(() => playerProfiles.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('uq_join_request_pending')
      .on(t.clanId, t.playerId)
      .where(sql`${t.status} = 'pending'`),
    index('ix_join_request_player_pending')
      .on(t.playerId)
      .where(sql`${t.status} = 'pending'`),
    check(
      'ck_join_request_status',
      sql`${t.status} IN ('pending', 'approved', 'rejected', 'cancelled')`,
    ),
    check('ck_join_request_message', sql`${t.message} IS NULL OR char_length(${t.message}) <= 280`),
  ],
);

// ── Game ID verification (P02-04, O-5, O-18, O-122). Owned by the verification module. ──

export const GAME_IDENTITY_STATUSES = [
  'unverified',
  'pending_verification',
  'verified',
  'rejected',
  'verification_revoked',
  'reverification_required',
] as const;
export type GameIdentityStatus = (typeof GAME_IDENTITY_STATUSES)[number];

/**
 * Every Game ID a profile has ever claimed, one row per claim period. The current one has
 * `superseded_at` NULL. Changing the Game ID closes the row (keeping its status and history)
 * and opens a new one, so a past match can always point at the identity used at the time.
 */
export const gameIdentities = pgTable(
  'game_identities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    playerProfileId: uuid('player_profile_id')
      .notNull()
      .references(() => playerProfiles.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    gameId: text('game_id').notNull(),
    gameIdNormalized: text('game_id_normalized').notNull(),
    status: text('status').$type<GameIdentityStatus>().notNull().default('unverified'),
    createdAt: createdAt(),
    statusChangedAt: timestamp('status_changed_at', { withTimezone: true }).notNull().defaultNow(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verifiedBy: uuid('verified_by').references(() => users.id, { onDelete: 'set null' }),
    supersededAt: timestamp('superseded_at', { withTimezone: true }),
  },
  (t) => [
    check(
      'ck_game_identity_status',
      sql`${t.status} IN ('unverified', 'pending_verification', 'verified', 'rejected', 'verification_revoked', 'reverification_required')`,
    ),
    check('ck_game_identity_id', sql`${t.gameIdNormalized} ~ '^[A-Z0-9]{4,24}$'`),
    // One current identity per profile.
    uniqueIndex('uq_game_identity_current')
      .on(t.playerProfileId)
      .where(sql`${t.supersededAt} IS NULL`),
    // No two active claims on the same Game ID, ever (O-5).
    uniqueIndex('uq_game_identity_active_claim')
      .on(t.gameIdNormalized)
      .where(
        sql`${t.supersededAt} IS NULL AND ${t.status} IN ('pending_verification', 'verified', 'reverification_required')`,
      ),
    index('ix_game_identity_user').on(t.userId),
    index('ix_game_identity_game_id').on(t.gameIdNormalized),
  ],
);

/** Append-only history of every status change, with who and why. */
export const gameIdentityEvents = pgTable(
  'game_identity_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    identityId: uuid('identity_id')
      .notNull()
      .references(() => gameIdentities.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status').$type<GameIdentityStatus>(),
    toStatus: text('to_status').$type<GameIdentityStatus>().notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason'),
    createdAt: createdAt(),
  },
  (t) => [index('ix_game_identity_event').on(t.identityId, t.createdAt)],
);

export const VERIFICATION_METHODS = ['live_challenge', 'recording', 'live_call'] as const;
export type VerificationMethod = (typeof VERIFICATION_METHODS)[number];
export type VerificationRequestStatus =
  'awaiting_player' | 'submitted' | 'approved' | 'rejected' | 'expired' | 'cancelled';
export type AppealStatus = 'open' | 'upheld' | 'overturned';

/**
 * One verification attempt: a single-use challenge code, the method, the evidence and the
 * decision with its reason.
 */
export const gameIdVerifications = pgTable(
  'game_id_verifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    identityId: uuid('identity_id')
      .notNull()
      .references(() => gameIdentities.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    method: text('method').$type<VerificationMethod>().notNull(),
    /** The identity status before this request, restored if it expires or is cancelled. */
    previousStatus: text('previous_status').$type<GameIdentityStatus>().notNull(),
    challengeCode: text('challenge_code').notNull(),
    status: text('status').$type<VerificationRequestStatus>().notNull().default('awaiting_player'),
    createdAt: createdAt(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    /** Supporting material only. Never proof by itself. Reviewer-only. */
    evidenceMediaIds: jsonb('evidence_media_ids').$type<string[]>().notNull().default([]),
    recordingUrl: text('recording_url'),
    playerNote: text('player_note'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
  },
  (t) => [
    check(
      'ck_verification_method',
      sql`${t.method} IN ('live_challenge', 'recording', 'live_call')`,
    ),
    check(
      'ck_verification_status',
      sql`${t.status} IN ('awaiting_player', 'submitted', 'approved', 'rejected', 'expired', 'cancelled')`,
    ),
    check(
      'ck_verification_decided',
      sql`${t.status} NOT IN ('approved', 'rejected') OR (${t.decidedBy} IS NOT NULL AND ${t.decisionReason} IS NOT NULL)`,
    ),
    check('ck_verification_not_self', sql`${t.decidedBy} IS NULL OR ${t.decidedBy} <> ${t.userId}`),
    check(
      'ck_verification_url',
      sql`${t.recordingUrl} IS NULL OR (${t.recordingUrl} ~ '^https://' AND char_length(${t.recordingUrl}) <= 500)`,
    ),
    uniqueIndex('uq_verification_open')
      .on(t.identityId)
      .where(sql`${t.status} IN ('awaiting_player', 'submitted')`),
    uniqueIndex('uq_verification_code').on(t.challengeCode),
    index('ix_verification_queue')
      .on(t.status, t.createdAt)
      .where(sql`${t.status} IN ('awaiting_player', 'submitted')`),
  ],
);

/**
 * One appeal per decision (a rejection or a revocation), decided by someone other than the
 * player and the person who took the original decision.
 */
export const gameIdAppeals = pgTable(
  'game_id_appeals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    identityId: uuid('identity_id')
      .notNull()
      .references(() => gameIdentities.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'rejection' | 'revocation'>().notNull(),
    /** The event being appealed; one appeal each. */
    eventId: uuid('event_id')
      .notNull()
      .references(() => gameIdentityEvents.id, { onDelete: 'cascade' }),
    originalDecidedBy: uuid('original_decided_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    statement: text('statement').notNull(),
    status: text('status').$type<AppealStatus>().notNull().default('open'),
    createdAt: createdAt(),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
  },
  (t) => [
    check('ck_appeal_kind', sql`${t.kind} IN ('rejection', 'revocation')`),
    check('ck_appeal_status', sql`${t.status} IN ('open', 'upheld', 'overturned')`),
    check('ck_appeal_statement', sql`char_length(${t.statement}) BETWEEN 20 AND 1000`),
    check(
      'ck_appeal_decider',
      sql`${t.decidedBy} IS NULL OR (${t.decidedBy} <> ${t.userId} AND ${t.decidedBy} IS DISTINCT FROM ${t.originalDecidedBy})`,
    ),
    check(
      'ck_appeal_decided',
      sql`${t.status} = 'open' OR (${t.decidedBy} IS NOT NULL AND ${t.decisionReason} IS NOT NULL)`,
    ),
    uniqueIndex('uq_appeal_event').on(t.eventId),
  ],
);

export type ConflictStatus = 'open' | 'dismissed' | 'reverification_required' | 'revoked';

/**
 * Someone says a Game ID held by another profile is theirs. Reviewed by a person; the ID is
 * never transferred automatically (O-5).
 */
export const gameIdConflicts = pgTable(
  'game_id_conflicts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    claimantUserId: uuid('claimant_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    holderIdentityId: uuid('holder_identity_id')
      .notNull()
      .references(() => gameIdentities.id, { onDelete: 'cascade' }),
    gameIdNormalized: text('game_id_normalized').notNull(),
    statement: text('statement').notNull(),
    status: text('status').$type<ConflictStatus>().notNull().default('open'),
    createdAt: createdAt(),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
  },
  (t) => [
    check(
      'ck_conflict_status',
      sql`${t.status} IN ('open', 'dismissed', 'reverification_required', 'revoked')`,
    ),
    check('ck_conflict_statement', sql`char_length(${t.statement}) BETWEEN 20 AND 1000`),
    check(
      'ck_conflict_decided',
      sql`${t.status} = 'open' OR (${t.decidedBy} IS NOT NULL AND ${t.decisionReason} IS NOT NULL)`,
    ),
    uniqueIndex('uq_conflict_open')
      .on(t.claimantUserId, t.gameIdNormalized)
      .where(sql`${t.status} = 'open'`),
  ],
);

// ── Organizers (P02-05, O-114, O-115). Owned by the organizers module. ───────

/** Versioned acceptance of a platform policy. A new version must be accepted again. */
export const policyAcceptances = pgTable(
  'policy_acceptances',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    policy: text('policy').$type<'organizer_integrity'>().notNull(),
    version: text('version').notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.policy, t.version] }),
    check('ck_policy_name', sql`${t.policy} IN ('organizer_integrity')`),
  ],
);

/**
 * Organizer standing. Separate from platform roles on purpose (O-115): no tier ever grants a
 * platform permission. `verified_at` remembers a Verified approval, so removing Official
 * status returns the person to Verified rather than Community.
 */
export const organizerProfiles = pgTable(
  'organizer_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    tier: text('tier')
      .$type<'community' | 'verified' | 'official'>()
      .notNull()
      .default('community'),
    status: text('status').$type<'active' | 'suspended'>().notNull().default('active'),
    tierSince: timestamp('tier_since', { withTimezone: true }).notNull().defaultNow(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    check('ck_organizer_tier', sql`${t.tier} IN ('community', 'verified', 'official')`),
    check('ck_organizer_status', sql`${t.status} IN ('active', 'suspended')`),
    check(
      'ck_organizer_verified',
      sql`${t.tier} = 'community' OR ${t.verifiedAt} IS NOT NULL OR ${t.tier} = 'official'`,
    ),
  ],
);

export type OrganizerApplicationStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export const organizerApplications = pgTable(
  'organizer_applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').$type<OrganizerApplicationStatus>().notNull().default('pending'),
    experience: text('experience').$type<'external' | 'platform'>().notNull(),
    evidence: jsonb('evidence').$type<{ name: string; url: string; role: string }[]>().notNull(),
    statement: text('statement').notNull(),
    policyVersion: text('policy_version').notNull(),
    createdAt: createdAt(),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    /** Owner-approved exceptions (O-114). Never identity, MFA or sanctions. */
    exceptions: jsonb('exceptions').$type<{
      accountAge: boolean;
      experience: boolean;
      reason: string;
    }>(),
  },
  (t) => [
    check(
      'ck_org_app_status',
      sql`${t.status} IN ('pending', 'approved', 'rejected', 'withdrawn')`,
    ),
    check('ck_org_app_experience', sql`${t.experience} IN ('external', 'platform')`),
    check(
      'ck_org_app_decided',
      sql`${t.status} NOT IN ('approved', 'rejected') OR (${t.decidedBy} IS NOT NULL AND ${t.decisionReason} IS NOT NULL)`,
    ),
    check('ck_org_app_not_self', sql`${t.decidedBy} IS NULL OR ${t.decidedBy} <> ${t.userId}`),
    uniqueIndex('uq_org_app_pending')
      .on(t.userId)
      .where(sql`${t.status} = 'pending'`),
  ],
);

export type OrganizerEventAction =
  | 'policy_accepted'
  | 'community_joined'
  | 'verified_approved'
  | 'application_rejected'
  | 'suspended'
  | 'reinstated'
  | 'verified_revoked'
  | 'official_appointed'
  | 'official_removed'
  | 'appeal_overturned';

/** Append-only history of organizer standing, with who and why. */
export const organizerEvents = pgTable(
  'organizer_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: text('action').$type<OrganizerEventAction>().notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason'),
    createdAt: createdAt(),
  },
  (t) => [index('ix_organizer_event_user').on(t.userId, t.createdAt)],
);

/** One appeal per rejection, suspension, revocation or removal; decided by someone else. */
export const organizerAppeals = pgTable(
  'organizer_appeals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id')
      .notNull()
      .references(() => organizerEvents.id, { onDelete: 'cascade' }),
    originalDecidedBy: uuid('original_decided_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    statement: text('statement').notNull(),
    status: text('status').$type<'open' | 'upheld' | 'overturned'>().notNull().default('open'),
    createdAt: createdAt(),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
  },
  (t) => [
    check('ck_org_appeal_status', sql`${t.status} IN ('open', 'upheld', 'overturned')`),
    check(
      'ck_org_appeal_decider',
      sql`${t.decidedBy} IS NULL OR (${t.decidedBy} <> ${t.userId} AND ${t.decidedBy} IS DISTINCT FROM ${t.originalDecidedBy})`,
    ),
    uniqueIndex('uq_org_appeal_event').on(t.eventId),
  ],
);
