/**
 * Stable machine-readable error codes returned in RFC 9457 problem+json bodies (`code` field).
 * The web app maps these to translated messages. Never rename a code once shipped.
 */
export const ErrorCode = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  RATE_LIMITED: 'RATE_LIMITED',
  CSRF_REJECTED: 'CSRF_REJECTED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  USERNAME_TAKEN: 'USERNAME_TAKEN',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  // Phase 2 — media
  MEDIA_INVALID: 'MEDIA_INVALID',
  // Phase 2 — players
  PROFILE_REQUIRED: 'PROFILE_REQUIRED',
  PROFILE_EXISTS: 'PROFILE_EXISTS',
  GAME_ID_TAKEN: 'GAME_ID_TAKEN',
  // Phase 2 — clans
  CLAN_NAME_TAKEN: 'CLAN_NAME_TAKEN',
  CLAN_TAG_TAKEN: 'CLAN_TAG_TAKEN',
  ALREADY_IN_CLAN: 'ALREADY_IN_CLAN',
  NOT_IN_CLAN: 'NOT_IN_CLAN',
  APPLICATION_PENDING: 'APPLICATION_PENDING',
  APPLICATION_NOT_PENDING: 'APPLICATION_NOT_PENDING',
  CLAN_FULL: 'CLAN_FULL',
  INVITATION_EXISTS: 'INVITATION_EXISTS',
  INVITATION_NOT_PENDING: 'INVITATION_NOT_PENDING',
  JOIN_REQUEST_EXISTS: 'JOIN_REQUEST_EXISTS',
  JOIN_REQUEST_NOT_PENDING: 'JOIN_REQUEST_NOT_PENDING',
  LEADER_MUST_TRANSFER: 'LEADER_MUST_TRANSFER',
  CANNOT_TARGET_SELF: 'CANNOT_TARGET_SELF',
  // Phase 01 — governance and security
  /** A staff action needs two-step verification set up on the account first. */
  MFA_ENROLLMENT_REQUIRED: 'MFA_ENROLLMENT_REQUIRED',
  /** This session was not opened with two-step verification; sign in again. */
  MFA_SESSION_REQUIRED: 'MFA_SESSION_REQUIRED',
  MFA_CODE_INVALID: 'MFA_CODE_INVALID',
  MFA_ALREADY_ENABLED: 'MFA_ALREADY_ENABLED',
  MFA_NOT_ENABLED: 'MFA_NOT_ENABLED',
  /** Staff cannot turn two-step verification off while they hold a role. */
  MFA_REQUIRED_FOR_ROLE: 'MFA_REQUIRED_FOR_ROLE',
  /** Re-enter a code: the action needs a recent confirmation. */
  STEP_UP_REQUIRED: 'STEP_UP_REQUIRED',
  OWNER_IMMUTABLE: 'OWNER_IMMUTABLE',
  ROLE_NOT_HELD: 'ROLE_NOT_HELD',
  ROLE_ALREADY_HELD: 'ROLE_ALREADY_HELD',
  ROLE_CHANGE_PENDING: 'ROLE_CHANGE_PENDING',
  ROLE_CHANGE_NOT_PENDING: 'ROLE_CHANGE_NOT_PENDING',
  // Phase 02 — MFA recovery
  /** The account already has an open two-step reset request. */
  MFA_RESET_EXISTS: 'MFA_RESET_EXISTS',
  /** The request is not in a state that allows this action. */
  MFA_RESET_NOT_OPEN: 'MFA_RESET_NOT_OPEN',
  // Phase 02 — Game ID verification
  /** A verification request for this Game ID is already open. */
  VERIFICATION_OPEN: 'VERIFICATION_OPEN',
  /** The request or appeal is not in a state that allows this action. */
  VERIFICATION_NOT_OPEN: 'VERIFICATION_NOT_OPEN',
  /** This method is switched off until the in-game behaviour it relies on is confirmed. */
  VERIFICATION_METHOD_DISABLED: 'VERIFICATION_METHOD_DISABLED',
  /** The Game ID's current status doesn't allow starting a verification. */
  VERIFICATION_NOT_ALLOWED: 'VERIFICATION_NOT_ALLOWED',
  /** Another profile is verifying or holds this Game ID. Open a conflict claim instead. */
  GAME_ID_CLAIMED: 'GAME_ID_CLAIMED',
  /** The reviewer has a conflict of interest with this player. */
  REVIEWER_CONFLICT: 'REVIEWER_CONFLICT',
  /** An appeal was already made, or this decision can't be appealed. */
  APPEAL_NOT_ALLOWED: 'APPEAL_NOT_ALLOWED',
  /** This competition, roster or ranking needs a verified Game ID. */
  GAME_ID_VERIFICATION_REQUIRED: 'GAME_ID_VERIFICATION_REQUIRED',
  CONFLICT_EXISTS: 'CONFLICT_EXISTS',
  // Phase 02 — organizers
  /** Accept the current Organizer Integrity Policy first. */
  ORGANIZER_POLICY_REQUIRED: 'ORGANIZER_POLICY_REQUIRED',
  /** One or more Verified Organizer criteria are not met (listed in `errors`). */
  ORGANIZER_NOT_ELIGIBLE: 'ORGANIZER_NOT_ELIGIBLE',
  ORGANIZER_APPLICATION_OPEN: 'ORGANIZER_APPLICATION_OPEN',
  /** The organizer is not in a state that allows this action. */
  ORGANIZER_STATE: 'ORGANIZER_STATE',
  /** A rejected applicant can apply again after the waiting period. */
  ORGANIZER_REAPPLY_WAIT: 'ORGANIZER_REAPPLY_WAIT',
  /** Not available until competitions exist on the platform (Phase 03). */
  NOT_AVAILABLE_YET: 'NOT_AVAILABLE_YET',
  // Phase 03 — competitions
  /** Only an active organizer of a suitable tier can do this (listed in `detail`). */
  ORGANIZER_REQUIRED: 'ORGANIZER_REQUIRED',
  /** The competition configuration is invalid or over the approved caps (issues in `errors`). */
  COMPETITION_INVALID: 'COMPETITION_INVALID',
  /** The competition is not in a state that allows this action. */
  COMPETITION_STATE: 'COMPETITION_STATE',
  /** The competition or its rules changed since you loaded them. Reload and try again. */
  COMPETITION_STALE: 'COMPETITION_STALE',
  COMPETITION_SLUG_TAKEN: 'COMPETITION_SLUG_TAKEN',
  /** The owner must approve this competition's capacity before it can be published. */
  CAPACITY_REVIEW_REQUIRED: 'CAPACITY_REVIEW_REQUIRED',
  /** Critical rules are frozen; a change needs an approved rule exception. */
  RULES_FROZEN: 'RULES_FROZEN',
  /** The person cannot hold this competition role (conflict of interest or already staff). */
  COMPETITION_STAFF_CONFLICT: 'COMPETITION_STAFF_CONFLICT',
  /** A rule exception is already open (pending, or approved and not applied yet). */
  RULE_EXCEPTION_OPEN: 'RULE_EXCEPTION_OPEN',
  /** The player already has an entry in this competition. */
  ALREADY_REGISTERED: 'ALREADY_REGISTERED',
  /** Every place is taken and the competition has no waiting list. */
  COMPETITION_FULL: 'COMPETITION_FULL',
  /** The registration or check-in window is not open. */
  REGISTRATION_CLOSED: 'REGISTRATION_CLOSED',
  /** The player is already on a roster in this competition (O-9: also after leaving it). */
  PLAYER_ALREADY_ON_ROSTER: 'PLAYER_ALREADY_ON_ROSTER',
  /** The roster is locked; only an audited late addition by staff can change it. */
  ROSTER_LOCKED: 'ROSTER_LOCKED',
  /** The draw cannot run yet: the details list every unmet condition (P03-06). */
  DRAW_NOT_READY: 'DRAW_NOT_READY',
  /** A stage has had its two redraws (revision 3 is the last). */
  REDRAW_LIMIT: 'REDRAW_LIMIT',
  /** Seeds are published and can no longer change. */
  SEEDS_PUBLISHED: 'SEEDS_PUBLISHED',
  /** The fixture already has a different final result; only an official correction changes it. */
  RESULT_CONFLICT: 'RESULT_CONFLICT',
  /** The fixture cannot take a result: a bye, void, retired, or waiting for its sides. */
  FIXTURE_NOT_PLAYABLE: 'FIXTURE_NOT_PLAYABLE',
  /** The group's places are settled; its results and fixtures no longer change. */
  GROUP_LOCKED: 'GROUP_LOCKED',
  /** Kicking a player from a locked competition roster needs a written reason (O-9). */
  KICK_REASON_REQUIRED: 'KICK_REASON_REQUIRED',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: ErrorCode;
  detail?: string;
  /** Field-level validation issues, keyed by dotted path. */
  errors?: Record<string, string[]>;
}
