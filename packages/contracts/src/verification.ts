import { z } from 'zod';
import { gameIdSchema } from './players';
import { reasonSchema } from './security';

// ── Game ID verification (P02-04, O-5, O-18, O-122) ──────────────────────────

export const GAME_ID_STATUSES = [
  'unverified',
  'pending_verification',
  'verified',
  'rejected',
  'verification_revoked',
  'reverification_required',
] as const;
export type GameIdStatus = (typeof GAME_ID_STATUSES)[number];

export const GAME_ID_STATUS_LABELS: Record<GameIdStatus, string> = {
  unverified: 'Not verified',
  pending_verification: 'Verification pending',
  verified: 'Verified',
  rejected: 'Verification rejected',
  verification_revoked: 'Verification revoked',
  reverification_required: 'Verify again',
};

/**
 * live_challenge: a reviewer sees the code on the player's game profile from their own game
 *   account. Off until the in-game facts it relies on are confirmed (O-18).
 * recording: one continuous screen recording of the player putting the code in place.
 * live_call: the player does it on a video call with a reviewer.
 * None of them ever asks for a KONAMI password, a login, an email password or a code.
 */
export const VERIFICATION_METHODS = ['live_challenge', 'recording', 'live_call'] as const;
export type VerificationMethodName = (typeof VERIFICATION_METHODS)[number];

export const startVerificationSchema = z.strictObject({ method: z.enum(VERIFICATION_METHODS) });

export const EVIDENCE_MAX_FILES = 4;
export const submitVerificationSchema = z.strictObject({
  evidenceMediaIds: z.array(z.uuid()).max(EVIDENCE_MAX_FILES).default([]),
  recordingUrl: z
    .url({ protocol: /^https$/ })
    .max(500)
    .nullable()
    .optional(),
  note: z.string().trim().max(500).nullable().optional(),
});
export type SubmitVerificationInput = z.infer<typeof submitVerificationSchema>;

export const verificationDecisionSchema = z.strictObject({ reason: reasonSchema });

export const STATEMENT_MIN = 20;
export const STATEMENT_MAX = 1000;
const statementSchema = z.string().trim().min(STATEMENT_MIN).max(STATEMENT_MAX);

export const appealSchema = z.strictObject({ statement: statementSchema });

export const conflictClaimSchema = z.strictObject({
  gameId: gameIdSchema,
  statement: statementSchema,
});
export type ConflictClaimInput = z.infer<typeof conflictClaimSchema>;

export const CONFLICT_OUTCOMES = ['dismissed', 'reverification_required', 'revoked'] as const;
export const conflictDecisionSchema = z.strictObject({
  outcome: z.enum(CONFLICT_OUTCOMES),
  reason: reasonSchema,
});

export interface VerificationConfigResponse {
  methods: { method: VerificationMethodName; enabled: boolean }[];
  challengeTtlHours: number;
}

export interface GameIdentityEvent {
  from: GameIdStatus | null;
  to: GameIdStatus;
  reason: string | null;
  at: string;
}

export interface MyVerificationResponse {
  identity: {
    id: string;
    gameId: string;
    status: GameIdStatus;
    statusChangedAt: string;
  } | null;
  /** The open or most recent request. The challenge code is shown only to the player. */
  request: {
    id: string;
    method: VerificationMethodName;
    status: string;
    challengeCode: string;
    expiresAt: string;
    decisionReason: string | null;
    appealStatus: string | null;
    canAppeal: boolean;
  } | null;
  history: GameIdentityEvent[];
  config: VerificationConfigResponse;
}

export interface VerificationQueueItem {
  id: string;
  username: string;
  displayName: string;
  gameId: string;
  method: VerificationMethodName;
  status: string;
  challengeCode: string;
  createdAt: string;
  submittedAt: string | null;
  expiresAt: string;
  evidenceUrls: string[];
  recordingUrl: string | null;
  note: string | null;
  /** Earlier identities of this profile and other profiles that claimed this ID. */
  priorIdentities: number;
  /** The viewer can't decide this one (self or clan mate). */
  conflictOfInterest: boolean;
}

export interface AppealQueueItem {
  id: string;
  username: string;
  displayName: string;
  gameId: string;
  kind: 'rejection' | 'revocation';
  statement: string;
  createdAt: string;
  /** The original decision. */
  decidedBy: string | null;
  decisionReason: string | null;
  priorIdentities: number;
  /** Self, clan mate, or the person who took the original decision. */
  conflictOfInterest: boolean;
}

export interface VerificationQueueResponse {
  verifications: VerificationQueueItem[];
  appeals: AppealQueueItem[];
}

export const appealDecisionSchema = z.strictObject({
  outcome: z.enum(['upheld', 'overturned']),
  reason: reasonSchema,
});

export interface ConflictItem {
  id: string;
  claimant: string;
  holder: string;
  gameId: string;
  holderStatus: GameIdStatus;
  statement: string;
  status: string;
  createdAt: string;
  decisionReason: string | null;
  conflictOfInterest: boolean;
}

export interface ConflictListResponse {
  items: ConflictItem[];
}

/** Where a verified Game ID is required (O-122). Everything else is open to everyone. */
export const VERIFICATION_REQUIRED_CONTEXTS = [
  'official_competition',
  'verified_organizer_rated_competition',
  'official_clan_roster',
  'official_ranking',
  'verified_organizer_status',
] as const;
export type VerificationContext =
  (typeof VERIFICATION_REQUIRED_CONTEXTS)[number] | 'community_competition' | 'clan_membership';
