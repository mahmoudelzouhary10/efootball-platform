import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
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
  type AnyPgColumn,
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

// ── competitions (P03-02; plan §1) ───────────────────────────────────────────

/**
 * Rule versions: insert-only (a trigger refuses UPDATE and DELETE). After the critical rules are
 * frozen, a version whose critical hash differs from the previous one needs an approved rule
 * exception (enforced by a trigger, plan §1.3).
 */
export const competitionRuleVersions = pgTable(
  'competition_rule_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    competitionId: uuid('competition_id')
      .notNull()
      .references((): AnyPgColumn => competitions.id, { onDelete: 'cascade' }),
    versionNo: integer('version_no').notNull(),
    rules: jsonb('rules').$type<Record<string, unknown>>().notNull(),
    criticalHash: text('critical_hash').notNull(),
    changelog: text('changelog'),
    exceptionId: uuid('exception_id').references((): AnyPgColumn => ruleExceptions.id, {
      onDelete: 'restrict',
    }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_rule_version').on(t.competitionId, t.versionNo),
    check('ck_rule_version_no', sql`${t.versionNo} >= 1`),
    check('ck_rule_version_changelog', sql`${t.versionNo} = 1 OR ${t.changelog} IS NOT NULL`),
    check('ck_rule_version_hash', sql`${t.criticalHash} ~ '^[0-9a-f]{64}$'`),
  ],
);

export const competitions = pgTable(
  'competitions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizerUserId: uuid('organizer_user_id')
      .notNull()
      .references(() => organizerProfiles.userId, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    slug: citext('slug').notNull(),
    entryType: text('entry_type').$type<'individual' | 'clan'>().notNull(),
    visibility: text('visibility').$type<'public' | 'unlisted'>().notNull(),
    status: text('status').$type<CompetitionStatusValue>().notNull().default('draft'),
    pausedFromStatus: text('paused_from_status').$type<CompetitionStatusValue>(),
    cancelReason: text('cancel_reason'),
    organizerTierAtCreation: text('organizer_tier_at_creation')
      .$type<'community' | 'verified' | 'official'>()
      .notNull(),
    isOfficial: boolean('is_official').notNull().default(false),
    isRated: boolean('is_rated').notNull().default(false),
    requiresVerifiedGameId: boolean('requires_verified_game_id').notNull().default(false),
    capacity: integer('capacity').notNull(),
    confirmedCount: integer('confirmed_count').notNull().default(0),
    waitlistEnabled: boolean('waitlist_enabled').notNull().default(true),
    capacityReview: text('capacity_review')
      .$type<'not_needed' | 'pending' | 'approved'>()
      .notNull()
      .default('not_needed'),
    capacityReviewedBy: uuid('capacity_reviewed_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    /** The rule version the owner reviewed, and the workload it implied (capacity, format, games). */
    capacityReviewedVersionNo: integer('capacity_reviewed_version_no'),
    capacityReviewedWorkload: text('capacity_reviewed_workload'),
    timezone: text('timezone').notNull(),
    registrationOpensAt: timestamp('registration_opens_at', { withTimezone: true }).notNull(),
    registrationClosesAt: timestamp('registration_closes_at', { withTimezone: true }).notNull(),
    rosterLockAt: timestamp('roster_lock_at', { withTimezone: true }),
    entryCheckInOpensAt: timestamp('entry_check_in_opens_at', { withTimezone: true }),
    entryCheckInClosesAt: timestamp('entry_check_in_closes_at', { withTimezone: true }),
    currentRuleVersionNo: integer('current_rule_version_no'),
    rulesFrozenAt: timestamp('rules_frozen_at', { withTimezone: true }),
    seedsPublishedAt: timestamp('seeds_published_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_competition_slug').on(t.slug),
    index('ix_competition_organizer').on(t.organizerUserId),
    index('ix_competition_listing')
      .on(t.registrationOpensAt)
      .where(sql`${t.visibility} = 'public' AND ${t.status} NOT IN ('draft', 'cancelled')`),
    foreignKey({
      name: 'fk_competition_current_rules',
      columns: [t.id, t.currentRuleVersionNo],
      foreignColumns: [competitionRuleVersions.competitionId, competitionRuleVersions.versionNo],
    }),
    check(
      'ck_competition_status',
      sql`${t.status} IN ('draft', 'published', 'registration_open', 'registration_closed', 'entry_check_in', 'seeding', 'drawn', 'in_progress', 'completed', 'archived', 'paused', 'cancelled')`,
    ),
    check(
      'ck_competition_paused',
      sql`(${t.status} = 'paused') = (${t.pausedFromStatus} IS NOT NULL)`,
    ),
    check(
      'ck_competition_cancel',
      sql`(${t.status} = 'cancelled') = (${t.cancelReason} IS NOT NULL)`,
    ),
    check('ck_competition_entry_type', sql`${t.entryType} IN ('individual', 'clan')`),
    check('ck_competition_visibility', sql`${t.visibility} IN ('public', 'unlisted')`),
    check(
      'ck_competition_tier',
      sql`${t.organizerTierAtCreation} IN ('community', 'verified', 'official')`,
    ),
    check(
      'ck_competition_capacity_review',
      sql`${t.capacityReview} IN ('not_needed', 'pending', 'approved')`,
    ),
    check('ck_competition_capacity', sql`${t.capacity} >= 2`),
    check(
      'ck_competition_confirmed',
      sql`${t.confirmedCount} >= 0 AND ${t.confirmedCount} <= ${t.capacity}`,
    ),
    // O-122: official and rated competitions require a verified Game ID.
    check(
      'ck_competition_o122',
      sql`NOT (${t.isOfficial} OR ${t.isRated}) OR ${t.requiresVerifiedGameId}`,
    ),
    check('ck_competition_window', sql`${t.registrationOpensAt} < ${t.registrationClosesAt}`),
    check(
      'ck_competition_roster_lock',
      sql`${t.rosterLockAt} IS NULL OR (${t.entryType} = 'clan' AND ${t.rosterLockAt} >= ${t.registrationClosesAt})`,
    ),
    check(
      'ck_competition_rules_present',
      sql`${t.status} = 'draft' OR ${t.status} = 'cancelled' OR ${t.currentRuleVersionNo} IS NOT NULL`,
    ),
    check(
      'ck_competition_published',
      sql`${t.status} IN ('draft', 'cancelled') OR ${t.publishedAt} IS NOT NULL`,
    ),
    check(
      'ck_competition_frozen',
      sql`${t.status} IN ('draft', 'published', 'cancelled') OR ${t.rulesFrozenAt} IS NOT NULL`,
    ),
    check(
      'ck_competition_review_before_publish',
      sql`${t.status} IN ('draft', 'cancelled') OR ${t.capacityReview} <> 'pending'`,
    ),
    check('ck_competition_version', sql`${t.version} >= 1`),
    check(
      'ck_competition_capacity_approval',
      sql`${t.capacityReview} <> 'approved' OR (${t.capacityReviewedVersionNo} IS NOT NULL AND ${t.capacityReviewedWorkload} IS NOT NULL)`,
    ),
  ],
);

export type CompetitionStatusValue =
  | 'draft'
  | 'published'
  | 'registration_open'
  | 'registration_closed'
  | 'entry_check_in'
  | 'seeding'
  | 'drawn'
  | 'in_progress'
  | 'completed'
  | 'archived'
  | 'paused'
  | 'cancelled';

/**
 * The approved versioned exception process; for critical changes after the freeze only (plan §1.1,
 * matrix §4). A request carries the proposed rules; a decision is final (trigger). An approved
 * exception is applied by a job, after its notices are queued.
 */
export const ruleExceptions = pgTable(
  'rule_exceptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    competitionId: uuid('competition_id')
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    fromVersion: integer('from_version').notNull(),
    toVersion: integer('to_version').notNull(),
    requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason').notNull(),
    /** Rounds affected and what happens to them. */
    affected: text('affected').notNull(),
    /** Who is affected (entries, staff), in words. */
    affectedParticipants: text('affected_participants').notNull(),
    /** Confirmed entries when the request was made. */
    entrantsAtRequest: integer('entrants_at_request').notNull(),
    proposedRules: jsonb('proposed_rules').$type<Record<string, unknown>>().notNull(),
    proposedCriticalHash: text('proposed_critical_hash').notNull(),
    changedFields: jsonb('changed_fields').$type<string[]>().notNull(),
    changelog: text('changelog').notNull(),
    status: text('status')
      .$type<'pending' | 'approved' | 'rejected' | 'withdrawn'>()
      .notNull()
      .default('pending'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    /** The owner approved the new workload of an Official event with this decision. */
    capacityApproved: boolean('capacity_approved').notNull().default(false),
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
    appliedAt: timestamp('applied_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    check('ck_rule_exception_versions', sql`${t.toVersion} = ${t.fromVersion} + 1`),
    check(
      'ck_rule_exception_status',
      sql`${t.status} IN ('pending', 'approved', 'rejected', 'withdrawn')`,
    ),
    check(
      'ck_rule_exception_decided',
      sql`(${t.status} IN ('approved', 'rejected')) = (${t.decidedBy} IS NOT NULL AND ${t.decidedAt} IS NOT NULL AND ${t.decisionReason} IS NOT NULL)`,
    ),
    check(
      'ck_rule_exception_decider',
      sql`${t.decidedBy} IS NULL OR ${t.decidedBy} IS DISTINCT FROM ${t.requestedBy}`,
    ),
    check(
      'ck_rule_exception_applied',
      sql`${t.appliedAt} IS NULL OR (${t.status} = 'approved' AND ${t.notifiedAt} IS NOT NULL AND ${t.appliedAt} >= ${t.notifiedAt})`,
    ),
    check('ck_rule_exception_notified', sql`${t.notifiedAt} IS NULL OR ${t.status} = 'approved'`),
    check('ck_rule_exception_hash', sql`${t.proposedCriticalHash} ~ '^[0-9a-f]{64}$'`),
    // One open exception per competition: pending, or approved and not applied yet.
    uniqueIndex('uq_rule_exception_open')
      .on(t.competitionId)
      .where(sql`${t.status} = 'pending' OR (${t.status} = 'approved' AND ${t.appliedAt} IS NULL)`),
    index('ix_rule_exception_queue')
      .on(t.createdAt)
      .where(sql`${t.status} = 'pending'`),
  ],
);

/**
 * One rule-change notice per recipient (P03-03). A rule change takes effect only once every
 * notice is accepted by the mail provider, or waived by a decider with a reason (for example a
 * disabled account). Opening or reading the email is never required.
 */
export const ruleExceptionNotices = pgTable(
  'rule_exception_notices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    exceptionId: uuid('exception_id')
      .notNull()
      .references(() => ruleExceptions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status')
      .$type<'queued' | 'accepted' | 'failed' | 'waived'>()
      .notNull()
      .default('queued'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    failedAt: timestamp('failed_at', { withTimezone: true }),
    waivedBy: uuid('waived_by').references(() => users.id, { onDelete: 'set null' }),
    waivedAt: timestamp('waived_at', { withTimezone: true }),
    waiveReason: text('waive_reason'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_rule_exception_notice').on(t.exceptionId, t.userId),
    check('ck_rule_notice_status', sql`${t.status} IN ('queued', 'accepted', 'failed', 'waived')`),
    check(
      'ck_rule_notice_accepted',
      sql`(${t.status} = 'accepted') = (${t.acceptedAt} IS NOT NULL)`,
    ),
    check('ck_rule_notice_failed', sql`${t.status} <> 'failed' OR ${t.failedAt} IS NOT NULL`),
    check(
      'ck_rule_notice_waived',
      sql`(${t.status} = 'waived') = (${t.waivedAt} IS NOT NULL AND ${t.waiveReason} IS NOT NULL)`,
    ),
  ],
);

/**
 * Entries (P03-04; plan §1.1, §2.2). An entry is a player now, a clan from P03-05. The confirmed
 * count on the competition is maintained by a trigger from these rows, so the CHECK
 * `confirmed_count <= capacity` is the database's last word on capacity.
 */
export const entries = pgTable(
  'entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    competitionId: uuid('competition_id')
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    entrantType: text('entrant_type').$type<'individual' | 'clan'>().notNull(),
    playerProfileId: uuid('player_profile_id').references(() => playerProfiles.id, {
      onDelete: 'restrict',
    }),
    clanId: uuid('clan_id').references(() => clans.id, { onDelete: 'restrict' }),
    status: text('status')
      .$type<'pending' | 'confirmed' | 'waitlisted' | 'withdrawn' | 'rejected' | 'disqualified'>()
      .notNull(),
    /** Arrival order on the waiting list; set once, never reused. */
    waitlistSeq: integer('waitlist_seq'),
    registeredBy: uuid('registered_by').references(() => users.id, { onDelete: 'set null' }),
    registeredAt: timestamp('registered_at', { withTimezone: true }).notNull(),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    withdrawnBy: uuid('withdrawn_by').references(() => users.id, { onDelete: 'set null' }),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
    withdrawReason: text('withdraw_reason'),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
    /**
     * When this entry could first check in (check-in open and the entry confirmed or waiting).
     * Null while it never had that chance: such an entry is never withdrawn for missing check-in.
     */
    checkInAvailableAt: timestamp('check_in_available_at', { withTimezone: true }),
    /** Staff recorded attendance for an entry that had no check-in opportunity (with a reason). */
    checkInConfirmedBy: uuid('check_in_confirmed_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    checkInNote: text('check_in_note'),
    /** Clan entries (P03-05): editable before the lock, incomplete if below the minimum at lock. */
    rosterState: text('roster_state').$type<'editable' | 'incomplete' | 'locked'>(),
    /** Manual seeding (P03-06): 1..s, published before the draw. */
    seed: integer('seed'),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    check(
      'ck_entry_status',
      sql`${t.status} IN ('pending', 'confirmed', 'waitlisted', 'withdrawn', 'rejected', 'disqualified')`,
    ),
    check('ck_entry_type', sql`${t.entrantType} IN ('individual', 'clan')`),
    check(
      'ck_entry_entrant',
      sql`(${t.entrantType} = 'individual' AND ${t.playerProfileId} IS NOT NULL AND ${t.clanId} IS NULL) OR (${t.entrantType} = 'clan' AND ${t.clanId} IS NOT NULL AND ${t.playerProfileId} IS NULL)`,
    ),
    check('ck_entry_waitlist', sql`${t.status} <> 'waitlisted' OR ${t.waitlistSeq} IS NOT NULL`),
    check(
      'ck_entry_withdrawn',
      sql`(${t.status} = 'withdrawn') = (${t.withdrawnAt} IS NOT NULL AND ${t.withdrawReason} IS NOT NULL)`,
    ),
    check(
      'ck_entry_rejected',
      sql`${t.status} NOT IN ('rejected', 'disqualified') OR ${t.decisionReason} IS NOT NULL`,
    ),
    check('ck_entry_version', sql`${t.version} >= 1`),
    check(
      'ck_entry_roster_state',
      sql`(${t.entrantType} = 'clan') = (${t.rosterState} IS NOT NULL) AND (${t.rosterState} IS NULL OR ${t.rosterState} IN ('editable', 'incomplete', 'locked'))`,
    ),
    // One active entry per player and per clan in a competition (plan §1.2).
    uniqueIndex('uq_entry_player_active')
      .on(t.competitionId, t.playerProfileId)
      .where(sql`${t.status} IN ('pending', 'confirmed', 'waitlisted')`),
    uniqueIndex('uq_entry_clan_active')
      .on(t.competitionId, t.clanId)
      .where(sql`${t.status} IN ('pending', 'confirmed', 'waitlisted')`),
    uniqueIndex('uq_entry_seed')
      .on(t.competitionId, t.seed)
      .where(sql`${t.seed} IS NOT NULL AND ${t.status} = 'confirmed'`),
    check('ck_entry_seed', sql`${t.seed} IS NULL OR ${t.seed} >= 1`),
    uniqueIndex('uq_entry_waitlist_seq').on(t.competitionId, t.waitlistSeq),
    index('ix_entry_competition').on(t.competitionId, t.status),
  ],
);

/**
 * Competition rosters of clan entries (P03-05; plan §1.1, §7). One player sits on at most one
 * roster per competition; the row is kept after a departure, so the block holds (O-9). After the
 * lock the snapshot columns never change (trigger); departures are recorded separately.
 */
export const entryRosterMembers = pgTable(
  'entry_roster_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    competitionId: uuid('competition_id')
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    playerProfileId: uuid('player_profile_id')
      .notNull()
      .references(() => playerProfiles.id, { onDelete: 'restrict' }),
    addedBy: uuid('added_by').references(() => users.id, { onDelete: 'set null' }),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull(),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    removedBy: uuid('removed_by').references(() => users.id, { onDelete: 'set null' }),
    removalReason: text('removal_reason'),
    /** Added after the lock under the published substitution rule (visible, audited). */
    lateAddition: boolean('late_addition').notNull().default(false),
    lateAdditionReason: text('late_addition_reason'),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    clanRoleAtLock: text('clan_role_at_lock').$type<'leader' | 'co_leader' | 'member'>(),
    displayNameAtLock: text('display_name_at_lock'),
    /** Verification status only, never the Game ID (Game ID privacy). */
    gameIdVerifiedAtLock: boolean('game_id_verified_at_lock'),
  },
  (t) => [
    uniqueIndex('uq_roster_player_competition')
      .on(t.competitionId, t.playerProfileId)
      .where(sql`${t.removedAt} IS NULL`),
    index('ix_roster_entry').on(t.entryId),
    check(
      'ck_roster_removed',
      sql`(${t.removedAt} IS NULL) = (${t.removalReason} IS NULL) AND (${t.removedAt} IS NULL OR ${t.lockedAt} IS NULL)`,
    ),
    check(
      'ck_roster_snapshot',
      sql`(${t.lockedAt} IS NULL) = (${t.clanRoleAtLock} IS NULL AND ${t.displayNameAtLock} IS NULL AND ${t.gameIdVerifiedAtLock} IS NULL)`,
    ),
    check('ck_roster_late', sql`${t.lateAddition} = (${t.lateAdditionReason} IS NOT NULL)`),
    check('ck_roster_late_locked', sql`NOT ${t.lateAddition} OR ${t.lockedAt} IS NOT NULL`),
  ],
);

/** O-6: the clan's identity as it was at the lock. */
export const entryClanSnapshots = pgTable('entry_clan_snapshots', {
  entryId: uuid('entry_id')
    .primaryKey()
    .references(() => entries.id, { onDelete: 'cascade' }),
  clanName: text('clan_name').notNull(),
  clanTag: text('clan_tag').notNull(),
  logoMediaId: uuid('logo_media_id').references(() => media.id, { onDelete: 'set null' }),
  takenAt: timestamp('taken_at', { withTimezone: true }).notNull(),
});

/** O-9: a departure after the lock; the snapshot itself is never edited. Insert-only. */
export const entryRosterDepartures = pgTable(
  'entry_roster_departures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    rosterMemberId: uuid('roster_member_id')
      .notNull()
      .references(() => entryRosterMembers.id, { onDelete: 'cascade' }),
    departedAt: timestamp('departed_at', { withTimezone: true }).notNull(),
    kind: text('kind').$type<'left' | 'kicked'>().notNull(),
    kickedBy: uuid('kicked_by').references(() => users.id, { onDelete: 'set null' }),
    kickReason: text('kick_reason'),
    clanMembershipId: uuid('clan_membership_id').references(() => clanMemberships.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [
    uniqueIndex('uq_departure_member').on(t.rosterMemberId),
    check('ck_departure_kind', sql`${t.kind} IN ('left', 'kicked')`),
    check('ck_departure_kick_reason', sql`${t.kind} <> 'kicked' OR ${t.kickReason} IS NOT NULL`),
  ],
);

/** O-13: one named captain per clan entry, appointed and revoked by the leader. */
export const entryCaptains = pgTable(
  'entry_captains',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    rosterMemberId: uuid('roster_member_id')
      .notNull()
      .references(() => entryRosterMembers.id, { onDelete: 'cascade' }),
    appointedBy: uuid('appointed_by').references(() => users.id, { onDelete: 'set null' }),
    appointedAt: timestamp('appointed_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: uuid('revoked_by').references(() => users.id, { onDelete: 'set null' }),
    revokeReason: text('revoke_reason').$type<
      'leader_revoked' | 'departed' | 'removed_from_roster' | 'competition_ended'
    >(),
  },
  (t) => [
    uniqueIndex('uq_captain_active')
      .on(t.entryId)
      .where(sql`${t.revokedAt} IS NULL`),
    check('ck_captain_revoke', sql`(${t.revokedAt} IS NULL) = (${t.revokeReason} IS NULL)`),
    check(
      'ck_captain_revoke_reason',
      sql`${t.revokeReason} IS NULL OR ${t.revokeReason} IN ('leader_revoked', 'departed', 'removed_from_roster', 'competition_ended')`,
    ),
  ],
);

/** Competition-scoped staff (plan §1.1, matrix §5). The organizer is implicit, never a row here. */
export const competitionStaff = pgTable(
  'competition_staff',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    competitionId: uuid('competition_id')
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<'competition_moderator' | 'referee'>().notNull(),
    canDecideDisputes: boolean('can_decide_disputes').notNull().default(false),
    grantedBy: uuid('granted_by').references(() => users.id, { onDelete: 'set null' }),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull(),
    grantReason: text('grant_reason').notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: uuid('revoked_by').references(() => users.id, { onDelete: 'set null' }),
    revokeReason: text('revoke_reason'),
  },
  (t) => [
    uniqueIndex('uq_competition_staff_active')
      .on(t.competitionId, t.userId)
      .where(sql`${t.revokedAt} IS NULL`),
    check('ck_competition_staff_role', sql`${t.role} IN ('competition_moderator', 'referee')`),
    check(
      'ck_competition_staff_disputes',
      sql`NOT ${t.canDecideDisputes} OR ${t.role} = 'referee'`,
    ),
    check(
      'ck_competition_staff_revoke',
      sql`(${t.revokedAt} IS NULL) = (${t.revokeReason} IS NULL)`,
    ),
  ],
);

// ── Stages, draws and fixtures (P03-06) ─────────────────────────────────────

export type StageType = 'single_elimination' | 'round_robin' | 'groups' | 'knockout' | 'playoff';
export type StageStatus = 'pending' | 'drawn' | 'in_progress' | 'completed';

export const stages = pgTable(
  'stages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    competitionId: uuid('competition_id')
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    order: smallint('order').notNull(),
    type: text('type').$type<StageType>().notNull(),
    config: jsonb('config').$type<Record<string, unknown>>().notNull(),
    status: text('status').$type<StageStatus>().notNull().default('pending'),
    authoritativeDrawRevision: smallint('authoritative_draw_revision'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_stage_order').on(t.competitionId, t.order),
    check(
      'ck_stage_type',
      sql`${t.type} IN ('single_elimination', 'round_robin', 'groups', 'knockout', 'playoff')`,
    ),
    check('ck_stage_status', sql`${t.status} IN ('pending', 'drawn', 'in_progress', 'completed')`),
    check(
      'ck_stage_authoritative',
      sql`(${t.status} = 'pending') = (${t.authoritativeDrawRevision} IS NULL)`,
    ),
  ],
);

/** A redraw follows the approved exception policy: requested with a reason, decided by another person. */
export const redrawRequests = pgTable(
  'redraw_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    competitionId: uuid('competition_id')
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    /** The authoritative revision when the request was made; a stale request cannot be approved. */
    fromRevision: smallint('from_revision').notNull(),
    requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason').notNull(),
    status: text('status')
      .$type<'pending' | 'approved' | 'rejected' | 'withdrawn'>()
      .notNull()
      .default('pending'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'restrict' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_redraw_request_pending')
      .on(t.competitionId)
      .where(sql`${t.status} = 'pending'`),
    check(
      'ck_redraw_request_status',
      sql`${t.status} IN ('pending', 'approved', 'rejected', 'withdrawn')`,
    ),
    check(
      'ck_redraw_request_decided',
      sql`(${t.status} IN ('approved', 'rejected')) = (${t.decidedBy} IS NOT NULL AND ${t.decidedAt} IS NOT NULL AND ${t.decisionReason} IS NOT NULL)`,
    ),
    check(
      'ck_redraw_request_decider',
      sql`${t.decidedBy} IS NULL OR ${t.decidedBy} IS DISTINCT FROM ${t.requestedBy}`,
    ),
  ],
);

/** Insert-only: one row per draw revision of a stage. */
export const draws = pgTable(
  'draws',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    stageId: uuid('stage_id')
      .notNull()
      .references(() => stages.id, { onDelete: 'cascade' }),
    revision: smallint('revision').notNull(),
    algorithm: text('algorithm').notNull(),
    algorithmVersion: text('algorithm_version').notNull(),
    /** 32 bytes from a CSPRNG, published with the result. */
    randomness: text('randomness').notNull(),
    inputs: jsonb('inputs').$type<Record<string, unknown>>().notNull(),
    result: jsonb('result').$type<Record<string, unknown>>().notNull(),
    /** The caller's key: a retried request returns the same draw instead of drawing again. */
    requestKey: uuid('request_key').notNull(),
    performedBy: uuid('performed_by').references(() => users.id, { onDelete: 'set null' }),
    performedAt: timestamp('performed_at', { withTimezone: true }).notNull(),
    redrawRequestId: uuid('redraw_request_id').references(() => redrawRequests.id, {
      onDelete: 'restrict',
    }),
    supersedesRevision: smallint('supersedes_revision'),
  },
  (t) => [
    uniqueIndex('uq_draw_revision').on(t.stageId, t.revision),
    uniqueIndex('uq_draw_request_key').on(t.stageId, t.requestKey),
    // At most two redraws per stage.
    check('ck_draw_revision', sql`${t.revision} BETWEEN 1 AND 3`),
    check('ck_draw_randomness', sql`${t.randomness} ~ '^[0-9a-f]{64}$'`),
    check(
      'ck_draw_redraw',
      sql`(${t.revision} = 1) = (${t.redrawRequestId} IS NULL AND ${t.supersedesRevision} IS NULL)`,
    ),
    check(
      'ck_draw_supersedes',
      sql`${t.supersedesRevision} IS NULL OR ${t.supersedesRevision} = ${t.revision} - 1`,
    ),
  ],
);

export type FixtureStatus = 'awaiting_sources' | 'scheduled' | 'bye' | 'final' | 'void' | 'retired';

/** A fixture's side: an entry, the winner of another fixture, a group place, or a bye. */
export type FixtureSource =
  | { entry: string }
  | { winner_of: string }
  | { loser_of: string }
  | { group_rank: [string, number, number] }
  | { bye: true };

export const fixtures = pgTable(
  'fixtures',
  {
    id: uuid('id').primaryKey(),
    stageId: uuid('stage_id')
      .notNull()
      .references(() => stages.id, { onDelete: 'cascade' }),
    drawRevision: smallint('draw_revision').notNull(),
    round: smallint('round').notNull(),
    groupNo: smallint('group_no').notNull().default(0),
    position: smallint('position').notNull(),
    leg: smallint('leg').notNull().default(1),
    /** The engine's stable key, e.g. `R2-M1` or `GAL1-R3-M2`. */
    key: text('key').notNull(),
    homeEntryId: uuid('home_entry_id').references(() => entries.id, { onDelete: 'restrict' }),
    awayEntryId: uuid('away_entry_id').references(() => entries.id, { onDelete: 'restrict' }),
    homeSource: jsonb('home_source').$type<FixtureSource>().notNull(),
    awaySource: jsonb('away_source').$type<FixtureSource>().notNull(),
    status: text('status').$type<FixtureStatus>().notNull(),
    windowOpensAt: timestamp('window_opens_at', { withTimezone: true }).notNull(),
    windowClosesAt: timestamp('window_closes_at', { withTimezone: true }).notNull(),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    retiredByRevision: smallint('retired_by_revision'),
    /** League and group fixtures only, by staff under the published policy: no points for anyone. */
    voidReason: text('void_reason'),
    voidedBy: uuid('voided_by').references(() => users.id, { onDelete: 'set null' }),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_fixture_position')
      .on(t.stageId, t.round, t.groupNo, t.position)
      .where(sql`${t.retiredAt} IS NULL`),
    uniqueIndex('uq_fixture_key').on(t.stageId, t.drawRevision, t.key),
    index('ix_fixtures_home').on(t.homeEntryId),
    index('ix_fixtures_away').on(t.awayEntryId),
    check(
      'ck_fixture_status',
      sql`${t.status} IN ('awaiting_sources', 'scheduled', 'bye', 'final', 'void', 'retired')`,
    ),
    check(
      'ck_fixture_sides',
      sql`${t.homeEntryId} IS DISTINCT FROM ${t.awayEntryId} OR ${t.homeEntryId} IS NULL`,
    ),
    check(
      'ck_fixture_bye',
      sql`${t.status} <> 'bye' OR (${t.homeEntryId} IS NOT NULL AND ${t.awayEntryId} IS NULL)`,
    ),
    check(
      'ck_fixture_scheduled',
      sql`${t.status} NOT IN ('scheduled', 'final', 'void') OR (${t.homeEntryId} IS NOT NULL AND ${t.awayEntryId} IS NOT NULL)`,
    ),
    check(
      'ck_fixture_retired',
      sql`(${t.status} = 'retired') = (${t.retiredAt} IS NOT NULL AND ${t.retiredByRevision} IS NOT NULL)`,
    ),
    check('ck_fixture_window', sql`${t.windowClosesAt} > ${t.windowOpensAt}`),
    check(
      'ck_fixture_void',
      sql`(${t.status} = 'void') = (${t.voidReason} IS NOT NULL AND ${t.voidedAt} IS NOT NULL)`,
    ),
    check('ck_fixture_numbers', sql`${t.round} >= 1 AND ${t.groupNo} >= 0 AND ${t.position} >= 1`),
  ],
);

// ── Results, advancement and standings (P03-07) ─────────────────────────────

export type ResultSource = 'mutual_confirmation' | 'official_ruling' | 'encounter_aggregate';

/**
 * Authoritative finalized results, written only by the finalization service. Revisioned: exactly
 * one current revision per fixture; rows are never edited except `is_current` turning false when a
 * later revision supersedes it.
 */
export const fixtureResults = pgTable(
  'fixture_results',
  {
    fixtureId: uuid('fixture_id')
      .notNull()
      .references(() => fixtures.id, { onDelete: 'restrict' }),
    revision: smallint('revision').notNull(),
    isCurrent: boolean('is_current').notNull(),
    outcome: text('outcome').$type<'home' | 'away' | 'draw'>().notNull(),
    /** Individuals: goals. Clans: individual games won (the only clan figure that counts). */
    homeScore: smallint('home_score').notNull(),
    awayScore: smallint('away_score').notNull(),
    /** Clans only, shown and never used to decide an encounter or a standing. */
    homeGameGoals: smallint('home_game_goals'),
    awayGameGoals: smallint('away_game_goals'),
    source: text('source').$type<ResultSource>().notNull(),
    sourceRef: text('source_ref').notNull(),
    ruleVersionNo: integer('rule_version_no').notNull(),
    finalizedBy: uuid('finalized_by').references(() => users.id, { onDelete: 'set null' }),
    finalizedAt: timestamp('finalized_at', { withTimezone: true }).notNull(),
    supersedeReason: text('supersede_reason'),
  },
  (t) => [
    primaryKey({ columns: [t.fixtureId, t.revision] }),
    uniqueIndex('uq_fixture_result_current')
      .on(t.fixtureId)
      .where(sql`${t.isCurrent}`),
    check('ck_result_revision', sql`${t.revision} >= 1`),
    check('ck_result_outcome', sql`${t.outcome} IN ('home', 'away', 'draw')`),
    check(
      'ck_result_source',
      sql`${t.source} IN ('mutual_confirmation', 'official_ruling', 'encounter_aggregate')`,
    ),
    check('ck_result_scores', sql`${t.homeScore} >= 0 AND ${t.awayScore} >= 0`),
    check(
      'ck_result_consistent',
      sql`(${t.outcome} <> 'draw' OR ${t.homeScore} = ${t.awayScore})
        AND (${t.outcome} <> 'home' OR ${t.homeScore} >= ${t.awayScore})
        AND (${t.outcome} <> 'away' OR ${t.awayScore} >= ${t.homeScore})`,
    ),
    check('ck_result_correction', sql`(${t.revision} = 1) = (${t.supersedeReason} IS NULL)`),
  ],
);

/** The exactly-once guard: one row per (fixture, result revision) applied. Revision 0 = void. */
export const advancementLedger = pgTable(
  'advancement_ledger',
  {
    fixtureId: uuid('fixture_id')
      .notNull()
      .references(() => fixtures.id, { onDelete: 'restrict' }),
    resultRevision: smallint('result_revision').notNull(),
    appliedAt: timestamp('applied_at', { withTimezone: true }).notNull(),
    jobId: text('job_id').notNull(),
    downstream: jsonb('downstream').$type<Record<string, unknown>>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.fixtureId, t.resultRevision] }),
    check('ck_ledger_revision', sql`${t.resultRevision} >= 0`),
  ],
);

/** One row per league or group: the lock target for its standings and its completion. */
export const standingGroups = pgTable(
  'standing_groups',
  {
    stageId: uuid('stage_id')
      .notNull()
      .references(() => stages.id, { onDelete: 'cascade' }),
    groupNo: smallint('group_no').notNull(),
    /** open → complete (every fixture final or void) → locked (ties resolved, places final). */
    status: text('status').$type<'open' | 'complete' | 'locked'>().notNull().default('open'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    /** Final order once locked (entry ids, best first). */
    finalOrder: jsonb('final_order').$type<string[]>(),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.stageId, t.groupNo] }),
    check('ck_standing_group_status', sql`${t.status} IN ('open', 'complete', 'locked')`),
    check(
      'ck_standing_group_locked',
      sql`(${t.status} = 'locked') = (${t.lockedAt} IS NOT NULL AND ${t.finalOrder} IS NOT NULL)`,
    ),
  ],
);

/** Derived cache, rebuilt from current results on every change; never incremented. */
export const standings = pgTable(
  'standings',
  {
    stageId: uuid('stage_id')
      .notNull()
      .references(() => stages.id, { onDelete: 'cascade' }),
    groupNo: smallint('group_no').notNull(),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'restrict' }),
    /** The engine's position (tied entries share the first of their block). */
    position: smallint('position').notNull(),
    tied: boolean('tied').notNull(),
    /** The settled place once the group is locked (after any playoff). */
    finalRank: smallint('final_rank'),
    played: smallint('played').notNull(),
    won: smallint('won').notNull(),
    drawn: smallint('drawn').notNull(),
    lost: smallint('lost').notNull(),
    scoreFor: smallint('score_for').notNull(),
    scoreAgainst: smallint('score_against').notNull(),
    difference: smallint('difference').notNull(),
    points: smallint('points').notNull(),
    provisional: boolean('provisional').notNull(),
    computedAt: timestamp('computed_at', { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.stageId, t.groupNo, t.entryId] })],
);

/** A sporting playoff for one consequential tie; its games are the fixtures of its own stage. */
export const playoffs = pgTable(
  'playoffs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    stageId: uuid('stage_id')
      .notNull()
      .references(() => stages.id, { onDelete: 'cascade' }),
    groupNo: smallint('group_no').notNull(),
    /** 1-based first position of the tied block, and its size. */
    spanStart: smallint('span_start').notNull(),
    spanSize: smallint('span_size').notNull(),
    tiedEntries: jsonb('tied_entries').$type<string[]>().notNull(),
    classes: jsonb('classes').$type<string[]>().notNull(),
    playoffStageId: uuid('playoff_stage_id')
      .notNull()
      .references(() => stages.id, { onDelete: 'restrict' }),
    /** Published: sets pairings only, never a place. */
    randomness: text('randomness').notNull(),
    /** The current result revisions the tie was computed from: fixture id → revision. */
    createdFromResults: jsonb('created_from_results').$type<Record<string, number>>().notNull(),
    status: text('status').$type<'open' | 'complete'>().notNull().default('open'),
    /** The engine's placing once complete. */
    blocks: jsonb('blocks').$type<{ start: number; entries: string[]; class: string }[]>(),
    createdAt: createdAt(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('uq_playoff_span').on(t.stageId, t.groupNo, t.spanStart),
    uniqueIndex('uq_playoff_stage').on(t.playoffStageId),
    check('ck_playoff_randomness', sql`${t.randomness} ~ '^[0-9a-f]{64}$'`),
    check('ck_playoff_size', sql`${t.spanSize} >= 2 AND ${t.spanStart} >= 1`),
    check('ck_playoff_status', sql`${t.status} IN ('open', 'complete')`),
    check(
      'ck_playoff_complete',
      sql`(${t.status} = 'complete') = (${t.blocks} IS NOT NULL AND ${t.completedAt} IS NOT NULL)`,
    ),
  ],
);
