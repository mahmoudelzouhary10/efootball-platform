import type { PlatformRole } from '../../db/schema';

/**
 * Platform-level permissions, granted through platform roles.
 * Capability checks (verified organizer) and resource-scoped checks (clan leader, competition
 * staff) are separate policies in their own modules; they are not roles.
 */
export const Permission = {
  /** Open the admin area (overview, queues). Each queue also needs its own review permission. */
  ADMIN_ACCESS: 'admin.access',
  AUDIT_LOG_READ: 'audit_log.read',
  /** Grant and revoke the platform reviewer role. */
  ROLE_GRANT: 'role.grant',
  /** Appoint and remove admins. Owner only (governance Model A). */
  ADMIN_ROLE_MANAGE: 'role.admin.manage',
  STAFF_READ: 'staff.read',
  USER_DISABLE: 'user.disable',
  CLAN_APPLICATION_REVIEW: 'clan_application.review',
  ORGANIZER_APPLICATION_REVIEW: 'organizer_application.review',
  DISPUTE_ESCALATION_RESOLVE: 'dispute_escalation.resolve',
  /** Review two-step reset requests of players. Staff requests: owner only (checked in the service). */
  MFA_RESET_REVIEW: 'mfa_reset.review',
  /** Review Game ID verifications, appeals and ownership conflicts (P02-04). */
  GAME_ID_REVIEW: 'game_id.review',
  /** Revoke a verified Game ID or require it to be verified again. */
  GAME_ID_REVOKE: 'game_id.revoke',
  /** Approve, reject, suspend, reinstate and revoke Verified Organizers (O-114). */
  ORGANIZER_MANAGE: 'organizer.manage',
  /** Appoint and remove Official Organizers (O-115). Owner only. */
  ORGANIZER_OFFICIAL_APPOINT: 'organizer.official.appoint',
  /** Act on any competition as its organizer would (matrix §5, Admin ✓). */
  COMPETITION_MANAGE: 'competition.manage',
  /** Approve the capacity of Official or larger events before publishing (§13.1). Owner only. */
  COMPETITION_CAPACITY_REVIEW: 'competition.capacity.review',
  /** Approve or reject a critical rule change after the freeze (matrix §4: owner, admin, reviewer). */
  RULE_EXCEPTION_DECIDE: 'rule_exception.decide',
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

/** Permissions only the owner holds. */
export const OWNER_ONLY: readonly Permission[] = [
  Permission.ADMIN_ROLE_MANAGE,
  Permission.ORGANIZER_OFFICIAL_APPOINT,
  Permission.COMPETITION_CAPACITY_REVIEW,
];

/** Versioned with the code on purpose: permission changes go through review, not a UI. */
export const ROLE_PERMISSIONS: Record<PlatformRole, readonly Permission[]> = {
  owner: Object.values(Permission),
  admin: Object.values(Permission).filter((p) => !OWNER_ONLY.includes(p)),
  moderator: [
    Permission.ADMIN_ACCESS,
    Permission.CLAN_APPLICATION_REVIEW,
    Permission.ORGANIZER_APPLICATION_REVIEW,
    Permission.DISPUTE_ESCALATION_RESOLVE,
    Permission.GAME_ID_REVIEW,
    Permission.RULE_EXCEPTION_DECIDE,
  ],
};

/** Roles whose holders must use two-step verification for anything privileged. */
export const PRIVILEGED_ROLES: readonly PlatformRole[] = ['owner', 'admin', 'moderator'];

export function permissionsFor(roles: readonly PlatformRole[]): Set<Permission> {
  return new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r] ?? []));
}
