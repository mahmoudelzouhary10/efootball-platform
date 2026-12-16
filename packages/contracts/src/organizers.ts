import { z } from 'zod';
import { reasonSchema } from './security';

// ── Organizer tiers (P02-05, O-114, O-115) ────────────────────────────────────

export const ORGANIZER_TIERS = ['community', 'verified', 'official'] as const;
export type OrganizerTier = (typeof ORGANIZER_TIERS)[number];
export const ORGANIZER_STATUSES = ['active', 'suspended'] as const;
export type OrganizerStatus = (typeof ORGANIZER_STATUSES)[number];

/** Bump when the policy text changes; everyone must accept the new version again. */
export const ORGANIZER_POLICY_VERSION = '2026-12-16';

/** O-114 standard review criteria. Owner exceptions may waive the last two, nothing else. */
export const ORGANIZER_CRITERIA = {
  minAccountAgeDays: 30,
  /** No integrity sanction within this many months. */
  cleanHistoryMonths: 12,
  /** External competitions organized before, with evidence. */
  minExternalCompetitions: 2,
  /** OR successfully completed Community competitions on this platform (from Phase 03). */
  minPlatformCompetitions: 3,
  /** A rejected applicant can apply again after this many days. */
  reapplyAfterDays: 30,
  /** Appeals within this many days of the decision. */
  appealWithinDays: 30,
} as const;

/**
 * A Community competition counts towards Verified Organizer experience only if ALL of these hold
 * (objective criteria, O-114). Evaluated from Phase 03, when competitions exist:
 *  - it finished with status `completed` (not cancelled or abandoned);
 *  - at least 8 players (individual) or 4 clans (clan format) took part;
 *  - at least 75% of the scheduled matches have a confirmed result;
 *  - no dispute about the organizer's conduct was upheld;
 *  - the organizer did not play in it;
 *  - it finished at least 7 days before the application.
 * Creating competitions, or the number created, never counts by itself.
 */
export const QUALIFYING_COMPETITION_RULES = {
  minPlayers: 8,
  minClans: 4,
  minConfirmedMatchShare: 0.75,
  minDaysSinceFinish: 7,
} as const;

export const acceptPolicySchema = z.strictObject({ version: z.literal(ORGANIZER_POLICY_VERSION) });

const evidenceItemSchema = z.strictObject({
  name: z.string().trim().min(3).max(120),
  url: z.url({ protocol: /^https$/ }).max(500),
  role: z.string().trim().min(3).max(200),
});

export const organizerApplicationSchema = z.strictObject({
  experience: z.enum(['external', 'platform']),
  /** For `external`: the competitions organized before. */
  evidence: z.array(evidenceItemSchema).max(10).default([]),
  statement: z.string().trim().min(50).max(2000),
});
export type OrganizerApplicationInput = z.infer<typeof organizerApplicationSchema>;

export const organizerApproveSchema = z.strictObject({
  reason: reasonSchema,
  /** Owner only (O-114): waive account age and/or experience, with a written reason. */
  exceptions: z
    .strictObject({
      accountAge: z.boolean().default(false),
      experience: z.boolean().default(false),
      reason: reasonSchema,
    })
    .optional(),
});
export type OrganizerApproveInput = z.infer<typeof organizerApproveSchema>;

export const organizerDecisionSchema = z.strictObject({ reason: reasonSchema });
export const organizerAppealSchema = z.strictObject({
  statement: z.string().trim().min(20).max(1000),
});
export const organizerAppealDecisionSchema = z.strictObject({
  outcome: z.enum(['upheld', 'overturned']),
  reason: reasonSchema,
});

export type CriterionKey =
  'gameIdVerified' | 'mfa' | 'policy' | 'cleanHistory' | 'accountAge' | 'experience';

export interface Criterion {
  key: CriterionKey;
  met: boolean;
  /** Whether the owner may grant an exception for it. */
  waivable: boolean;
  detail: string | null;
}

export interface MyOrganizerResponse {
  tier: OrganizerTier | null;
  status: OrganizerStatus | null;
  policyVersion: string;
  policyAccepted: boolean;
  criteria: Criterion[];
  application: {
    id: string;
    status: string;
    createdAt: string;
    decisionReason: string | null;
  } | null;
  /** Set when the latest decision can be appealed. */
  appealable: { kind: string; at: string } | null;
  appealOpen: boolean;
  history: { action: string; reason: string | null; at: string }[];
}

export interface OrganizerApplicationItem {
  id: string;
  username: string;
  status: string;
  experience: 'external' | 'platform';
  evidence: { name: string; url: string; role: string }[];
  statement: string;
  createdAt: string;
  criteria: Criterion[];
  decidedBy: string | null;
  decisionReason: string | null;
  exceptions: { accountAge: boolean; experience: boolean; reason: string } | null;
  conflictOfInterest: boolean;
}

export interface OrganizerItem {
  username: string;
  tier: OrganizerTier;
  status: OrganizerStatus;
  since: string;
}

export interface OrganizerAppealItem {
  id: string;
  username: string;
  kind: string;
  statement: string;
  createdAt: string;
  decidedBy: string | null;
  decisionReason: string | null;
  conflictOfInterest: boolean;
}

export interface OrganizerAdminResponse {
  applications: OrganizerApplicationItem[];
  organizers: OrganizerItem[];
  appeals: OrganizerAppealItem[];
}
