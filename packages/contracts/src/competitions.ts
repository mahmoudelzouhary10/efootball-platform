import { z } from 'zod';
import { clanTagSchema, contactUrlSchema } from './clans';
import { OrganizerTier } from './organizers';
import { reasonSchema } from './security';

// ── Competitions (Phase 03, P03-02) ────────────────────────────────────────────

/** Every status of the lifecycle (plan §2.1). P03-02 moves competitions only up to `published`. */
export const COMPETITION_STATUSES = [
  'draft',
  'published',
  'registration_open',
  'registration_closed',
  'entry_check_in',
  'seeding',
  'drawn',
  'in_progress',
  'completed',
  'archived',
  'paused',
  'cancelled',
] as const;
export type CompetitionStatus = (typeof COMPETITION_STATUSES)[number];

export const COMPETITION_ENTRY_TYPES = ['individual', 'clan'] as const;
export type CompetitionEntryType = (typeof COMPETITION_ENTRY_TYPES)[number];
export const COMPETITION_VISIBILITIES = ['public', 'unlisted'] as const;
export const CAPACITY_REVIEW_STATES = ['not_needed', 'pending', 'approved'] as const;
export type CapacityReviewState = (typeof CAPACITY_REVIEW_STATES)[number];
export const COMPETITION_STAFF_ROLES = ['competition_moderator', 'referee'] as const;
export type CompetitionStaffRole = (typeof COMPETITION_STAFF_ROLES)[number];

/** The approved ranking order and sporting playoff procedure (O-16 and plan §6.2, §6.3). */
export const RANKING_RULESET = 'o16-2026-12-18';

const legs = z.union([z.literal(1), z.literal(2)]);
const groupSource = z.strictObject({
  group: z.number().int().min(1).max(26),
  rank: z.number().int().min(1).max(8),
});

export const competitionFormatSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('single_elimination') }),
  z.strictObject({ type: z.literal('round_robin'), legs }),
  z.strictObject({
    type: z.literal('groups_knockout'),
    groupCount: z.number().int().min(2).max(26),
    groupLegs: legs,
    qualifiersPerGroup: z.number().int().min(1).max(7),
    groupDraw: z.enum(['snake', 'pot_draw']),
    /** An explicit, published seed order of qualifiers for the knockout (optional). */
    crossoverSeedOrder: z.array(groupSource).max(208).optional(),
  }),
]);
export type CompetitionFormat = z.infer<typeof competitionFormatSchema>;

/**
 * The rules document of one version. Every field except `description`, `prizeText` and
 * `contactUrl` is critical (O-15, plan §1.3): frozen when registration opens, after which a change
 * needs an approved rule exception.
 */
export const competitionRulesSchema = z.strictObject({
  format: competitionFormatSchema,
  /** Maximum confirmed entries; one clan uses one place. */
  capacity: z.number().int().min(2).max(1024),
  /** Individual games per clan encounter; 1 for individual competitions. */
  gamesPerEncounter: z.number().int().min(1).max(9),
  points: z
    .strictObject({
      win: z.number().int().min(1).max(10),
      draw: z.number().int().min(0).max(10),
      loss: z.number().int().min(0).max(10),
    })
    .refine((p) => p.win > p.draw && p.draw >= p.loss, 'needs win > draw ≥ loss')
    .default({ win: 3, draw: 1, loss: 0 }),
  seedingMethod: z.enum(['manual', 'random_draw']),
  /** Clan competitions only. */
  roster: z
    .strictObject({
      min: z.number().int().min(1).max(30),
      max: z.number().int().min(1).max(30),
      lock: z.enum(['registration_close', 'scheduled']),
      /** Late additions allowed after the lock, each visible and audited (0 = none). */
      lateAdditions: z.number().int().min(0).max(5),
    })
    .refine((r) => r.max >= r.min, 'max must be at least min')
    .optional(),
  deadlines: z.strictObject({
    resultSubmissionHours: z.number().int().min(1).max(168),
    noShowMinutes: z.number().int().min(5).max(120),
    postponement: z.enum(['not_allowed', 'within_round_window']),
  }),
  evidencePolicy: z.enum(['screenshot', 'recording', 'screenshot_or_recording']),
  /** How entries are accepted, and whether a full competition keeps a waiting list (P03-04). */
  registration: z
    .strictObject({
      approval: z.enum(['automatic', 'manual']),
      waitingList: z.boolean(),
    })
    .default({ approval: 'automatic', waitingList: true }),
  /** Competition-level check-in before the draw (not match check-in). */
  entryCheckIn: z.boolean().default(false),
  // Non-critical: editable after the freeze with a new version and a changelog.
  description: z.string().trim().max(4000).default(''),
  prizeText: z.string().trim().max(1000).default(''),
  contactUrl: contactUrlSchema.optional(),
});
export type CompetitionRulesInput = z.input<typeof competitionRulesSchema>;
export type CompetitionRules = z.infer<typeof competitionRulesSchema> & {
  ranking: typeof RANKING_RULESET;
};

/** Fields of the rules document that are not critical. */
export const NON_CRITICAL_RULE_FIELDS = ['description', 'prizeText', 'contactUrl'] as const;

export const competitionSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/, 'slug_format');

const isoInstant = z.iso.datetime({ offset: true });

const validTimeZone = z
  .string()
  .trim()
  .max(64)
  .refine((tz) => {
    try {
      new Intl.DateTimeFormat('en-GB', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, 'time_zone');

export const createCompetitionSchema = z.strictObject({
  name: z.string().trim().min(3).max(80),
  slug: competitionSlugSchema,
  entryType: z.enum(COMPETITION_ENTRY_TYPES),
  visibility: z.enum(COMPETITION_VISIBILITIES),
  isOfficial: z.boolean().default(false),
  isRated: z.boolean().default(false),
  requiresVerifiedGameId: z.boolean().default(false),
  timezone: validTimeZone,
  registrationOpensAt: isoInstant,
  registrationClosesAt: isoInstant,
  rosterLockAt: isoInstant.nullable().default(null),
  entryCheckInOpensAt: isoInstant.nullable().default(null),
  entryCheckInClosesAt: isoInstant.nullable().default(null),
  rules: competitionRulesSchema,
});
export type CreateCompetitionInput = z.input<typeof createCompetitionSchema>;

export const updateCompetitionSchema = z.strictObject({
  /** The competition version the edit is based on (stale edits are refused). */
  version: z.number().int().min(1),
  name: z.string().trim().min(3).max(80).optional(),
  visibility: z.enum(COMPETITION_VISIBILITIES).optional(),
  timezone: validTimeZone.optional(),
  registrationOpensAt: isoInstant.optional(),
  registrationClosesAt: isoInstant.optional(),
  rosterLockAt: isoInstant.nullable().optional(),
  entryCheckInOpensAt: isoInstant.nullable().optional(),
  entryCheckInClosesAt: isoInstant.nullable().optional(),
});
export type UpdateCompetitionInput = z.infer<typeof updateCompetitionSchema>;

export const newRuleVersionSchema = z.strictObject({
  /** The rule version the change is based on (stale edits are refused). */
  baseVersionNo: z.number().int().min(1),
  rules: competitionRulesSchema,
  changelog: z.string().trim().min(3).max(500),
});
export type NewRuleVersionInput = z.input<typeof newRuleVersionSchema>;

export const competitionTransitionSchema = z.strictObject({
  version: z.number().int().min(1),
});

export const cancelCompetitionSchema = z.strictObject({
  version: z.number().int().min(1),
  reason: reasonSchema,
});

export const appointCompetitionStaffSchema = z.strictObject({
  username: z.string().trim().min(3).max(20),
  role: z.enum(COMPETITION_STAFF_ROLES),
  canDecideDisputes: z.boolean().default(false),
  reason: reasonSchema,
});
export type AppointCompetitionStaffInput = z.input<typeof appointCompetitionStaffSchema>;

export const competitionReasonSchema = z.strictObject({ reason: reasonSchema });

/** The owner approves the capacity of exactly the rule version they reviewed. */
export const capacityApprovalSchema = z.strictObject({
  ruleVersionNo: z.number().int().min(1),
  reason: reasonSchema,
});

/** A critical change after the freeze (plan §1.1, matrix §4). */
export const ruleExceptionRequestSchema = z.strictObject({
  baseVersionNo: z.number().int().min(1),
  rules: competitionRulesSchema,
  changelog: z.string().trim().min(3).max(500),
  reason: reasonSchema,
  /** Which rounds are affected and what happens to them. */
  affectedRounds: z.string().trim().min(3).max(1000),
  /** Who is affected (entries, staff), in words. */
  affectedParticipants: z.string().trim().min(3).max(1000),
});
export type RuleExceptionRequestInput = z.input<typeof ruleExceptionRequestSchema>;

export const RULE_EXCEPTION_STATUSES = ['pending', 'approved', 'rejected', 'withdrawn'] as const;
export type RuleExceptionStatus = (typeof RULE_EXCEPTION_STATUSES)[number];

export interface RuleExceptionItem {
  id: string;
  competition: { slug: string; name: string; status: CompetitionStatus };
  status: RuleExceptionStatus;
  fromVersion: number;
  toVersion: number;
  changedFields: string[];
  changelog: string;
  reason: string;
  affectedRounds: string;
  affectedParticipants: string;
  entrantsAtRequest: number;
  requestedBy: string | null;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  notifiedAt: string | null;
  appliedAt: string | null;
  proposedRules: CompetitionRules;
  /** Rule-change notices: the change takes effect once none is queued or failed. */
  notices: {
    queued: number;
    accepted: number;
    failed: number;
    waived: number;
    failures: { id: string; username: string; attempts: number; lastError: string | null }[];
  };
}

export interface RuleExceptionQueueResponse {
  items: RuleExceptionItem[];
}

// ── entries (P03-04) ──────────────────────────────────────────────────────────

export const ENTRY_STATUSES = [
  'pending',
  'confirmed',
  'waitlisted',
  'withdrawn',
  'rejected',
  'disqualified',
] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export const entryDecisionSchema = z.strictObject({ reason: reasonSchema });
export const withdrawEntrySchema = z.strictObject({
  reason: z.string().trim().min(3).max(300).optional(),
});

export interface RosterMemberItem {
  username: string;
  displayName: string;
  /** Verification status only; never the Game ID. After the lock: as it was at the lock. */
  gameIdVerified: boolean;
  clanRole: 'leader' | 'co_leader' | 'member';
  captain: boolean;
  locked: boolean;
  lateAddition: boolean;
  departed: { kind: 'left' | 'kicked'; at: string } | null;
}

export interface EntryItem {
  id: string;
  status: EntryStatus;
  /** 1-based place on the waiting list, while waitlisted. */
  waitlistPosition: number | null;
  /** Individual entries. */
  player: {
    username: string;
    displayName: string;
    countryCode: string;
    gameIdVerified: boolean;
  } | null;
  /** Clan entries: after the lock, the identity as it was at the lock (O-6). */
  clan: { name: string; tag: string; logoUrl: string | null } | null;
  rosterState: 'editable' | 'incomplete' | 'locked' | null;
  roster: RosterMemberItem[] | null;
  registeredAt: string;
  checkedInAt: string | null;
}

export const clanUsernameSchema = z.string().trim().min(3).max(20);

export const registerClanSchema = z.strictObject({
  clanTag: clanTagSchema,
  roster: z.array(clanUsernameSchema).min(1).max(30),
});
export type RegisterClanInput = z.infer<typeof registerClanSchema>;

export const rosterPlayerSchema = z.strictObject({ username: clanUsernameSchema });

export const lateAdditionSchema = z.strictObject({
  username: clanUsernameSchema,
  reason: reasonSchema,
});

export interface EntryListResponse {
  confirmed: EntryItem[];
  waitlisted: EntryItem[];
}

export interface ManageEntryItem extends EntryItem {
  decisionReason: string | null;
  withdrawReason: string | null;
}

export interface ManageEntryListResponse {
  items: ManageEntryItem[];
}

// ── responses ─────────────────────────────────────────────────────────────────

export interface CompetitionSummary {
  id: string;
  slug: string;
  name: string;
  entryType: CompetitionEntryType;
  visibility: (typeof COMPETITION_VISIBILITIES)[number];
  status: CompetitionStatus;
  isOfficial: boolean;
  isRated: boolean;
  requiresVerifiedGameId: boolean;
  capacity: number;
  confirmedCount: number;
  timezone: string;
  registrationOpensAt: string;
  registrationClosesAt: string;
  rosterLockAt: string | null;
  entryCheckInOpensAt: string | null;
  entryCheckInClosesAt: string | null;
  organizer: { username: string; tier: OrganizerTier };
  publishedAt: string | null;
}

export interface RuleHistoryItem {
  versionNo: number;
  changelog: string | null;
  createdAt: string;
  /** A critical field changed in this version (O-15). */
  critical: boolean;
}

export interface CompetitionResponse extends CompetitionSummary {
  version: number;
  rules: { versionNo: number; rules: CompetitionRules; createdAt: string };
  /** Published versions up to the current one (P03-08: public). */
  ruleHistory: RuleHistoryItem[];
}

export interface CompetitionStaffItem {
  id: string;
  username: string;
  role: CompetitionStaffRole;
  canDecideDisputes: boolean;
  grantedAt: string;
}

export interface CompetitionScheduleProjection {
  rounds: number;
  fixtures: number;
  games: number;
  maxFixturesPerEntry: number;
}

/** What organizers, competition moderators and admins see. */
export interface CompetitionManageResponse extends CompetitionResponse {
  capacityReview: CapacityReviewState;
  cancelReason: string | null;
  projection: CompetitionScheduleProjection | null;
  staff: CompetitionStaffItem[];
  ruleExceptions: RuleExceptionItem[];
  canManage: boolean;
}

export interface CompetitionListResponse {
  items: CompetitionSummary[];
}

// ── Seeding, draws and fixtures (P03-06) ───────────────────────────────────

export const setSeedsSchema = z.strictObject({
  version: z.number().int().min(1),
  /** Seeds 1..s for some confirmed entries; the rest stay unseeded and are drawn. */
  seeds: z
    .array(z.strictObject({ entryId: z.uuid(), seed: z.number().int().min(1).max(1024) }))
    .max(1024),
  reason: reasonSchema,
});
export type SetSeedsInput = z.infer<typeof setSeedsSchema>;

export const runDrawSchema = z.strictObject({
  version: z.number().int().min(1),
  /** Chosen by the caller once; a retried request returns the same draw. */
  requestKey: z.uuid(),
  /** Round windows, stored in UTC: round n opens at startsAt + (n − 1) × roundHours. */
  schedule: z.strictObject({
    startsAt: isoInstant,
    roundHours: z
      .number()
      .int()
      .min(1)
      .max(24 * 14),
  }),
});
export type RunDrawInput = z.infer<typeof runDrawSchema>;

export type FixtureSourceItem =
  | { entry: string }
  | { winner_of: string }
  | { loser_of: string }
  | { group_rank: [string, number, number] }
  | { bye: true };

export interface FixtureItem {
  id: string;
  key: string;
  round: number;
  groupNo: number;
  position: number;
  leg: number;
  status: 'awaiting_sources' | 'scheduled' | 'bye' | 'final' | 'void' | 'retired';
  home: string | null;
  away: string | null;
  homeSource: FixtureSourceItem;
  awaySource: FixtureSourceItem;
  windowOpensAt: string;
  windowClosesAt: string;
  drawRevision: number;
}

export interface DrawItem {
  revision: number;
  authoritative: boolean;
  algorithm: string;
  algorithmVersion: string;
  randomness: string;
  inputs: Record<string, unknown>;
  result: Record<string, unknown>;
  performedAt: string;
  redrawReason: string | null;
}

export interface StageItem {
  id: string;
  order: number;
  type: 'single_elimination' | 'round_robin' | 'groups' | 'knockout' | 'playoff';
  status: 'pending' | 'drawn' | 'in_progress' | 'completed';
  config: Record<string, unknown>;
  authoritativeDrawRevision: number | null;
  draws: DrawItem[];
  fixtures: FixtureItem[];
}

/** Public: the draw is published in full, so anyone can recompute it. Entry ids name entrants. */
export interface CompetitionDrawResponse {
  seedsPublishedAt: string | null;
  seeds: { entryId: string; seed: number }[];
  entrants: { entryId: string; name: string }[];
  stages: StageItem[];
}

export interface RedrawRequestItem {
  id: string;
  competitionSlug: string;
  fromRevision: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  decisionReason: string | null;
  createdAt: string;
}

// ── Results and standings (P03-07) ────────────────────────────────────────

/** The current authoritative result of a fixture (no route writes it in P03). */
export interface FixtureResultItem {
  fixtureId: string;
  revision: number;
  outcome: 'home' | 'away' | 'draw';
  homeScore: number;
  awayScore: number;
  /** Clans: shown only; never decides an encounter or a standing. */
  homeGameGoals: number | null;
  awayGameGoals: number | null;
  source: 'mutual_confirmation' | 'official_ruling' | 'encounter_aggregate';
  finalizedAt: string;
}

export interface StandingRowItem {
  entryId: string;
  name: string;
  position: number;
  tied: boolean;
  finalRank: number | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scoreFor: number;
  scoreAgainst: number;
  difference: number;
  points: number;
}

export interface PlayoffItem {
  id: string;
  spanStart: number;
  entries: string[];
  classes: string[];
  stageId: string;
  randomness: string;
  status: 'open' | 'complete';
  blocks: { start: number; entries: string[]; class: string }[] | null;
}

export interface StandingGroupItem {
  groupNo: number;
  status: 'open' | 'complete' | 'locked';
  provisional: boolean;
  rows: StandingRowItem[];
  playoffs: PlayoffItem[];
}

export interface CompetitionStandingsResponse {
  stages: {
    id: string;
    order: number;
    type: string;
    status: string;
    groups: StandingGroupItem[];
  }[];
  results: FixtureResultItem[];
}

// ── The viewer's participation (P03-08) ───────────────────────────────────

/** Why the viewer cannot register now; `message` is shown as written. */
export interface ParticipationBlocker {
  code:
    | 'sign_in'
    | 'verify_email'
    | 'no_profile'
    | 'game_id_unverified'
    | 'account_inactive'
    | 'staff_conflict'
    | 'registration_not_open'
    | 'registration_closed'
    | 'full'
    | 'no_clan'
    | 'not_clan_official'
    | 'clan_inactive'
    | 'already_registered';
  message: string;
}

/**
 * What the viewer can do in a competition, computed on the server with the same checks as the
 * actions (the page never decides eligibility itself).
 */
export interface ParticipationResponse {
  signedIn: boolean;
  registration: {
    state: 'not_open' | 'open' | 'closed';
    full: boolean;
    waitingList: boolean;
    approval: 'automatic' | 'manual';
  };
  canRegister: boolean;
  /** Registering now would join the waiting list. */
  wouldWaitlist: boolean;
  blockers: ParticipationBlocker[];
  /** Individual competitions: the viewer's entry, if any. */
  entry: ManageEntryItem | null;
  /** Clan competitions: the viewer's clan, their role, and the clan's entry. */
  clan: {
    tag: string;
    name: string;
    logoUrl: string | null;
    role: 'leader' | 'co_leader' | 'member';
    entry: ManageEntryItem | null;
    /** The viewer is on that entry's roster (and not departed). */
    rostered: boolean;
    captain: boolean;
  } | null;
  /** Staff of this competition (or its organizer) see the manage link. */
  canManage: boolean;
}

/** The organizer creation wizard's preview: the same checks as creation, nothing written. */
export interface CompetitionPreviewResponse {
  capacityReview: 'not_needed' | 'required';
  projection: CompetitionScheduleProjection;
}
