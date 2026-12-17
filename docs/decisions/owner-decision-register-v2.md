# Owner decision register — version 2

- **Date:** 15 Dec 2026, evening. Updated 16 Dec 2026 with the Phase 02 authorization, and 17 Dec 2026 with O-124, O-1 and the P02-06 authorization.
- **What it does:** records the owner's response to the strategic review, then lists every decision still open.
- **What it replaces:** `decisions/L-owner-decision-register.md` (v1). v1 is kept as history.
- **IDs:** unchanged from v1. New items start at O-111.
- **Approved means approved by the owner in writing.** A recommendation stays a recommendation until it is approved.

---

## Part 0 — Pre-implementation checkpoint (16 Dec 2026)

Every open decision below, sorted into three groups. The detail for each one stays in Part 3.

### Approved by the owner on 16 Dec 2026 (Phase 01 approval)

| ID                | Decision as approved                                                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| O-4               | **Approved.** The revised, dependency-aware sequence (backlog §1).                                                                     |
| O-45              | **Approved**, subject to a successful transactional test with our Postgres and Drizzle. The test passed (P01-03).                      |
| O-111, O-40, O-11 | **Approved.** Governance Model A for the single-owner period: MFA for staff, owner role, step-up, reasons, 24-hour delay, break-glass. |
| O-8               | **Approved.** The owner role in Phase 01; other roles and permissions added when their modules need them.                              |
| Phase 01 scope    | **Approved:** all 13 tasks. Done; see `tracker.md`.                                                                                    |

### Approved by the owner on 16 Dec 2026 (Phase 01 integration and Phase 02 authorization)

| ID             | Decision as approved                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 01 merge | **Approved conditionally.** PR #1 may be merged when all of these hold: CI passes on the latest commit; the branch is up to date with `main`; no conflicts; no open critical or high-severity finding; migration and operations docs complete; no untracked or unrelated files. Then the merge commit is recorded in the tracker. No deployment.                                                                                                                                                     |
| O-1            | **Not approved yet.** v2.1 needs a revision (owner design review, 16 Dec): three distinct directions, mobile first. The production design system stays as it is until the owner approves one. Other Phase 02 work continues with the current design. English-only UI; temporary name unchanged.                                                                                                                                                                                                      |
| O-5, O-18      | **Approved in principle.** These requirements apply:                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
|                | – The six states: Unverified, Pending Verification, Verified, Rejected, Verification Revoked, Reverification Required.                                                                                                                                                                                                                                                                                                                                                                               |
|                | – A single-use challenge that an authorized reviewer observes independently in the game. The exact in-game mechanism is configurable and must be validated in practice before use.                                                                                                                                                                                                                                                                                                                   |
|                | – Nothing is assumed about which fields other players can see, and no team-name length limit is hard-coded.                                                                                                                                                                                                                                                                                                                                                                                          |
|                | – The challenge expiry is configurable, 48 h by default, and the challenge format is configurable too.                                                                                                                                                                                                                                                                                                                                                                                               |
|                | – A fallback by continuous recording or live human verification. Screenshots alone never prove ownership.                                                                                                                                                                                                                                                                                                                                                                                            |
|                | – Never ask for KONAMI or email passwords, login details, authentication codes, or access to the account.                                                                                                                                                                                                                                                                                                                                                                                            |
|                | – History is kept. One active claim per Game ID. Conflicts go to a controlled review. A verified Game ID is never transferred automatically.                                                                                                                                                                                                                                                                                                                                                         |
|                | – Reviewers have no conflict of interest, and every decision has a recorded reason.                                                                                                                                                                                                                                                                                                                                                                                                                  |
|                | – No claim that verification prevents account sharing.                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| O-122          | **Approved.** A verified Game ID is required for official competitions, rated competitions run by Verified organizers, official competitive clan rosters, and official global rankings. Unverified users can still: create an account and profile, browse, use permitted community features, follow, apply to clans, and play Community competitions that don't require verification. Clan membership and official-roster eligibility are kept separate. Requirements are shown before registration. |
| O-114          | **Approved.** Requirements:                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
|                | – A verified Game ID, MFA, the organizer integrity policy accepted, no disqualifying integrity sanction, demonstrated experience, and manual approval.                                                                                                                                                                                                                                                                                                                                               |
|                | – Experience means 2 external competitions with evidence, or 3 successfully completed Community competitions here, against objective criteria.                                                                                                                                                                                                                                                                                                                                                       |
|                | – 30-day account age and a 12-month clean integrity history are standard review criteria.                                                                                                                                                                                                                                                                                                                                                                                                            |
|                | – The owner may grant exceptions to account age and experience, with a written reason and an audit record. An exception never bypasses identity, MFA or active sanctions.                                                                                                                                                                                                                                                                                                                            |
|                | – Workflows: apply, approve, reject, suspend, revoke, appeal. Free. Never automatic.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| O-115          | **Approved.** Appointed by the owner only, with step-up, a written reason, a verified identity, MFA and an audit record. Revocable at once. Never grants platform administration. Official competitions need an independent authorized referee. Delay: see the evaluation below.                                                                                                                                                                                                                     |
| O-120          | **Approved.** Human-reviewed MFA reset:                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
|                | – Players: reviewed by an authorized admin, with proof of ownership, never on discretion alone.                                                                                                                                                                                                                                                                                                                                                                                                      |
|                | – Staff: the owner only, with step-up and a reason. Privileged roles are removed, and come back only through normal appointment.                                                                                                                                                                                                                                                                                                                                                                     |
|                | – Every reset revokes sessions, challenges and recovery codes, notifies the user, is audited, and requires a new MFA enrollment before privileged access.                                                                                                                                                                                                                                                                                                                                            |
|                | – A cancellation window is considered. Recovery can't be used as a takeover tool. `owner:recover` is unchanged.                                                                                                                                                                                                                                                                                                                                                                                      |
| P02-02, P02-03 | **Approved** as proposed (backlog §3b).                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Phase 02       | **Authorized:** P02-01 to P02-05 on `feat/phase-02-identity-organizers-pwa`, branched from the merged `main`. P02-06 waits for O-1. Anything that depends on unconfirmed in-game capabilities stays configurable or blocked. Phase 02 isn't merged without approval.                                                                                                                                                                                                                                 |

### Approved by the owner on 17 Dec 2026

| ID              | Decision as approved                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O-124           | **Approved.** P02-01 to P02-05 merged to `main` separately from P02-06 (PR #2, merge commit `1c6cd8c`, CI passed on `main`).                                                                                                                                                                                                                                                                                                                                                                                     |
| O-1             | **Approved: Direction D v2** as the visual direction, under the owner's corrections (applied on `design/exploration`, `design/d2/REVIEW.md` §0). Keep the layout, typography and English-only interface; keep multilingual user content and bidi isolation; keep the project name; no other design direction.                                                                                                                                                                                                    |
| P02-06          | **Authorized** on its own branch from the latest `main`: D v2 components on existing functional screens only (authentication, account, profiles, clans, verification, organizer, admin, PWA install). Local fonts with licences and fallbacks. Visible dates, deadlines and labels in the viewer's time zone from full UTC instants. No demo data, placeholder controls, unearned trophies or future features. No Phase 03, no schema change, live Game ID challenge stays off. The design branch is not merged. |
| Game ID privacy | **Approved (owner policy, 17 Dec 2026; merge of PR #5 conditionally approved 18 Dec 2026):** public profiles show the Game ID's verification status only. The full ID stays with its owner (private account pages) and with authorized reviewers inside their existing scope. Enforced in the server's public projection, not only in the browser.                                                                                                                                                               |

**Owner-proposed policies, pending the owner's separate approval (17 Dec 2026).** These are the owner's own proposals. Nothing below is approved or implemented.

| ID    | Proposed policy                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O-125 | Match evidence: keep the original file and its hash. Warn the uploader before submission. After both reports are locked, the opponent may see only a privacy-screened copy of the result, when needed for a challenge. Originals stay restricted to the uploader and the assigned referee. Exceptional admin access needs a reason, fresh MFA and notice to both players. A missing second report never unlocks evidence. Game ID evidence stays separate. |
| O-123 | After a successful ownership claim: an independent owner or authorized second reviewer, a reason and fresh MFA. Revoke the previous claim and reserve the ID for the claimant atomically, pending normal verification. Keep historical results for review. Adjudicate fraud separately.                                                                                                                                                                    |
| O-126 | Achievements start with verified competition placements only. "Clean record" is removed from launch examples.                                                                                                                                                                                                                                                                                                                                              |
| O-127 | Rescheduling: one proposal per side until three hours before kick-off, with a documented exception for late fixtures. Only explicit acceptance moves the match. Organizer overrides are logged.                                                                                                                                                                                                                                                            |
| O-128 | Configurable 24-hour correction and appeal defaults. Shorter windows for fast knockouts are published before registration, with what happens to affected downstream rounds.                                                                                                                                                                                                                                                                                |

**Still open, not assumed:** O-18 (in-game verification facts), O-106 (spectator-source test), O-31 (named moderators before any public chat).

**Open after Phase 02 implementation (16 Dec 2026):**

| ID    | Question                                                              | Recommendation                                                                                                                                  |
| ----- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| O-1   | Design direction                                                      | **Decided 17 Dec 2026: Direction D v2 with corrections** (see above). Earlier recommendation was B with parts of C.                             |
| O-18  | In-game facts for the live challenge                                  | The owner checks them with two accounts. Until then: recording and live call only.                                                              |
| O-123 | Releasing a Game ID squatted on another profile after an upheld claim | The owner approves a release, with a reason. The holder's profile keeps a record that the ID was released. The claimant then verifies normally. |
| O-124 | Merge Phase 02 before or after P02-06                                 | **Decided 17 Dec 2026:** merged separately (PR #2); P02-06 in its own PR                                                                        |

**Engineering evaluation of O-115 (the appointment delay):**

- An Official appointment takes effect **immediately**. There is no 24-hour wait, for three reasons:
  1. Only the owner can appoint, and every appointment already needs a fresh MFA step-up.
  2. The role grants no platform administration, so a wrongly appointed organizer cannot grant roles, change settings or hide their tracks.
  3. The harm is reversible: immediate revocation, plus the result-correction process for anything they ran.
- The 24-hour delay stays for Platform Administrators, whose powers can't be undone this way.
- Compensating control: every appointment sends the owner an email notice, so a stolen owner session is noticed.

**Engineering design of O-120 (proof and cancellation window):**

- **Who can start a request:** only someone who has just passed the password step at sign-in. Admins can't start a request for someone else.
- **Mandatory proof:** a confirmation link sent to the account's verified email address, plus a written statement. A verified Game ID challenge or a live check can be added as further proof.
- **Who decides:** players are reviewed by an admin or the owner; staff only by the owner. Nobody approves their own request.
- **After approval:** the reset waits in a **cancellation window**, 24 h by default and configurable. During that time the account's email gets a notice with a cancel link, and the user can cancel from any signed-in session.
- **Stated limit:** if one attacker controls both the password and the email inbox, the window only helps if the real owner reads that email.

### A. Blocking: needed before Phase 01 starts (4) — all approved above

| ID                      | Question                                                                                  | Recommendation                                                                         | If not approved                                                                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| O-4                     | The implementation sequence (backlog §1) and release gates (roadmap v3 §3)                | Approve                                                                                | No phase can be planned against a fixed order                                                                                      |
| O-45                    | Job system                                                                                | pg-boss                                                                                | BullMQ needs Redis persistence settings and cannot enqueue inside a Postgres transaction; P01-03, P01-04 and P01-09 are redesigned |
| O-111 (with O-40, O-11) | Governance Model A: owner role, MFA for staff, step-up, reasons, cooling-off, break-glass | Approve Model A now; Model B (dual approval) when 2+ admins have had MFA for 30 days   | Dual approval from day one blocks every high-risk action while there is only one admin                                             |
| O-8                     | Role model (permission matrix v2)                                                         | Approve. Phase 01 adds only `owner`; other roles arrive with the phase that needs them | Role endpoints in P01-06 cannot be finalized                                                                                       |

### A2. Not blocking Phase 01, but needed while it runs

They block Phase 02 or 03. Phase 01 takes about the time needed to settle them.

| ID              | Question                                                         | Blocks   |
| --------------- | ---------------------------------------------------------------- | -------- |
| O-1             | Design v2 as the direction, so the English screens can start     | P02-E3   |
| O-5 and O-18    | Game ID verification method, and the in-game facts               | P02-E2   |
| O-114, O-115    | Verified organizer criteria; Official organizers at launch       | P02-E1   |
| O-16, O-13, O-9 | First formats; captain; leaving a clan in a locked competition   | P03      |
| O-106, O-34     | The spectate test and the KONAMI letter (owner actions, no code) | P08, P10 |

### B. Engineering judgment (no owner action; the owner can override)

Part 2 below, plus: the logging library, the TOTP library, the cooling-off durations (24 h admin appointment, 1 h security settings), the step-up window (5 min), and the recovery-code count (10).

### C. Deferred until their phase

O-21, O-23 legal part, O-25, O-27, O-28 (P05) · O-12 (P06) · O-113, O-48 (P07 and the pilot) · O-117, O-35 to O-38 (P08) · O-39, O-112, O-118, O-30 to O-32, O-10 (P09) · O-33 and O-46 production choice (before staging) · O-52 brand (before the pilot) · O-41 to O-44, O-51, O-53, O-109, O-110, O-116 (later).

---

## Part 1 — What the owner decided (recorded)

| ID      | Decision                                              | Owner's wording, summarized                                                                                                                                                                       | Status                                                         | Limits                                                              |
| ------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------- |
| O-101   | English-only interface; user content in any language  | "English-only does not mean ASCII-only." Arabic usernames, display names, clan names and chat stay supported, with Unicode, bidi isolation, font fallback and multilingual search.                | **Approved**                                                   | —                                                                   |
| O-102   | Two-stage migration off Arabic and RTL                | Approves the safe two-stage plan.                                                                                                                                                                 | **Approved for planning only**                                 | No code until implementation is authorized                          |
| O-105   | PWA and web push before the first community pilot     | Installable PWA, push, service worker, Android, iOS within its limits, permission onboarding, deep links, and the listed notification types. Fallbacks are required for critical deadlines.       | **Approved**                                                   | Push is never assumed to reach every device                         |
| O-104   | Three organizer tiers (Community, Verified, Official) | Rules as stated: verification is never paid by default; no automatic promotion on event count alone.                                                                                              | **Approved in principle**                                      | Detailed rules: doc `security/integrity-and-governance-strategy.md` |
| O-24    | Stronger evidence standards                           | A policy each competition can configure. Automated analysis raises flags, never verdicts. Human review before serious sanctions.                                                                  | **Approved**                                                   | The mutual confirmation principle is unchanged                      |
| O-108   | Platform-level appeals and sanctions                  | For Verified and Official competitions. Sanction types kept distinct. Serious sanctions need evidence, written reasons, authorized review and appeal. Nothing permanent from automated detection. | **Approved in principle**                                      | Detail: governance strategy §4–5                                    |
| O-107   | Owner authority and dual approval                     | Keep owner authority. The platform must work with only one administrator. Never lock out the legitimate owner. Design two governance models (A and B).                                            | **Requirement approved. The mechanism is still open (O-111).** | —                                                                   |
| REC-094 | Strategic review documents committed to the repo      | Separate docs branch. Documentation only. No merge. No deploy.                                                                                                                                    | **Approved**                                                   | Done: see `README` in `docs/`                                       |
| O-52    | Brand name                                            | None approved. Screening first. Keep the current name.                                                                                                                                            | **Open**                                                       | Doc `branding/name-screening-2026-12-15.md`                         |
| O-45    | pg-boss                                               | "Open, not unconditional." A comparison was asked for.                                                                                                                                            | **Open**                                                       | Doc `architecture/jobs-pg-boss-vs-bullmq.md`                        |
| O-46    | Hosting                                               | Undecided. Three configurations asked for.                                                                                                                                                        | **Open**                                                       | Doc `architecture/infrastructure-and-hosting.md`                    |
| O-1     | Design v2                                             | Direction D v2 approved with corrections (17 Dec 2026).                                                                                                                                           | **Approved**                                                   | P02-06 only; other policies stay proposals                          |

**New owner requirements that are now part of the specification:**

- **Spectator mode is validated before it is relied on.** The core platform must work if KONAMI changes or removes the feature.
- **Basic owner-controlled broadcasting is considered for the initial launch.** Broadcasting is never pushed into a distant release.
- **Competitive integrity is in place before official ratings.**
- **Match Rooms, real-time communication, evidence, mutual confirmation and disputes form one complete workflow** before any official competition.
- **Release milestones:** development, internal alpha, closed pilot, public beta, official launch, professional broadcasting, long-term expansion. Each has measurable acceptance criteria.
- **Role model:**
  - A community moderator cannot change results.
  - Competition staff cannot read unrelated private conversations.
  - Avoid role proliferation; use permissions and scopes.

---

## Part 2 — Decisions handled by engineering judgment (no owner action)

These are defaults engineers can set and reverse cheaply. The owner can override any of them later. They are listed so nothing disappears silently.

| ID    | Item                                  | Engineering default                                                                         |
| ----- | ------------------------------------- | ------------------------------------------------------------------------------------------- |
| O-6   | Clan identity at match time           | Roster snapshot stores name, TAG and logo as they were                                      |
| O-14  | Default pairing                       | Slot to slot, hidden lineups. Organizers may change it.                                     |
| O-19  | Who hosts                             | Higher seed. Per-competition rule.                                                          |
| O-20  | What starts `in_play`                 | The room code is shared, or the scheduled time plus a grace period                          |
| O-22  | Size of the Match Room release        | As in roadmap v3                                                                            |
| O-26  | A rejection with no counter-claim     | Opens a dispute                                                                             |
| O-29  | Bearer token for the future app       | Designed now, built with the app                                                            |
| O-47  | Malware scanning                      | ClamAV (free, self-hosted). Revisited only if memory is a problem.                          |
| O-49  | Source-of-truth architecture document | `docs/architecture.md` plus `architecture/I-system-architecture-v2.md`                      |
| O-103 | Date and time format                  | en-GB, 24-hour, user's time zone, Western digits                                            |
| O-15  | Critical rules list                   | As in the spec, point 15                                                                    |
| O-23  | Evidence retention, technical default | Archive + appeal window + 90 days. The legal retention policy still needs the owner (O-48). |

---

## Part 3 — All remaining owner decisions, grouped

**Columns:**

- **Blocks:** what cannot start until this is decided.
- **Defer?:** whether waiting is safe, and until when.

### 3.1 Product and business rules

| ID    | Question                                    | Options                                                                          | Recommendation and reasoning                                         | Trade-offs                    | Depends on  | Blocks     | Defer?                 |
| ----- | ------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------- | ----------- | ---------- | ---------------------- |
| O-4   | Approve roadmap v3 and release milestones   | (a) As written (b) Re-order                                                      | **(a).** It follows every ordering rule the owner set.               | —                             | —           | Everything | No                     |
| O-53  | Success measures                            | PRD §1, or adjust                                                                | **Approve.** Without them no release can be judged.                  | —                             | —           | Pilot exit | Until the pilot        |
| O-51  | Import existing community data              | (a) Start empty (b) Opt-in clan import later                                     | **(a), then (b) after the pilot.** Clean data, and consent is clear. | Slower start                  | —           | —          | Yes                    |
| O-110 | Position towards KONAMI's Custom Tournament | (a) Use it as an optional tool (b) Ignore it                                     | **(a), after the spectate test.** Never a dependency.                | —                             | O-106       | —          | Yes                    |
| O-109 | Monetization path                           | Pro tools, sponsored official leagues, cosmetics; never fees, betting or wallets | **Decide after the pilot, with data**                                | No revenue plan before launch | Legal, O-34 | —          | Yes, until public beta |

### 3.2 Competition formats

| ID   | Question                                   | Options                                                                              | Recommendation                                       | Trade-offs                         | Depends on | Blocks            | Defer?         |
| ---- | ------------------------------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------- | ---------------------------------- | ---------- | ----------------- | -------------- |
| O-16 | First formats                              | Single elimination, round robin, groups then knockout                                | **Approve.** Covers EFSC needs.                      | Swiss and double elimination later | —          | Phase 4           | No             |
| O-12 | Knockout decider players                   | (a) Always the leaders (b) Leader, then co-leader, then a named player               | **(b).** The leader may be absent.                   | Slightly more rules text           | —          | Phase 6b          | Until Phase 6b |
| O-13 | Captain                                    | Leader, co-leader, plus one named per competition                                    | **Approve**                                          | —                                  | —          | Phase 4           | Until Phase 4  |
| O-9  | Leaving a clan during a locked competition | (a) Blocked (b) May leave, cannot play for another clan in that competition (c) Free | **(b).** Keeps the approved "can always leave" rule. | —                                  | —          | Phase 4           | Until Phase 4  |
| —    | Rule template text (EFSC standard)         | Owner or EFSC writes; engineering structures it                                      | **EFSC ruleset as template 1**                       | —                                  | —          | Phase 4 templates | Until Phase 4  |

### 3.3 Match operations

| ID   | Question                                                                        | Options                           | Recommendation                               | Trade-offs                                 | Depends on | Blocks               | Defer?          |
| ---- | ------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------- | ------------------------------------------ | ---------- | -------------------- | --------------- |
| O-18 | eFootball facts: room flow, result screen contents, editable profile text field | Owner confirms in the game        | **Confirm during the spectate test session** | Without it, the room design guesses labels | —          | Phase 6 UI copy, O-5 | Until 3B design |
| O-21 | No-show handling                                                                | Opens a case; an official decides | **Approve.** It is the integrity principle.  | Slower than auto-forfeit                   | —          | Phase 6              | Until Phase 6   |
| O-25 | Blind mode default                                                              | Clan encounters and knockouts     | **Approve**                                  | One more step for players                  | —          | Phase 6              | Until Phase 6   |
| O-2  | Match Room screens replace the v2 match centre                                  | Yes / no                          | **Yes**                                      | —                                          | O-1        | 3B design            | No              |

### 3.4 Competitive integrity

| ID         | Question                                                                                            | Options                                                                                                                   | Recommendation                                                                                      | Trade-offs                        | Depends on  | Blocks  | Defer?        |
| ---------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------- | ----------- | ------- | ------------- |
| O-5        | Game ID verification method                                                                         | (a) Challenge code in an editable in-game field plus a screenshot (b) Screenshot only (c) Live check on a spectated match | **(a) if the field exists (O-18); otherwise (b) plus (c) for Verified and Official events**         | (c) costs staff time              | O-18, O-106 | Phase 4 | Until Phase 4 |
| O-27 / O-3 | Competition-level penalty scale                                                                     | Warning → game forfeit → match forfeit → disqualification                                                                 | **Approve** (E §4)                                                                                  | —                                 | —           | Phase 6 | Until Phase 6 |
| O-28       | Higher-level reviewer                                                                               | Platform appeal reviewers (see roles)                                                                                     | **Approve**                                                                                         | —                                 | —           | Phase 6 | Until Phase 6 |
| O-112      | Which events change global ratings                                                                  | (a) Verified and Official only (b) All                                                                                    | **(a).** Closes farming through fake cups.                                                          | Community cups feel less valuable | O-104       | Phase 8 | Until Phase 8 |
| O-113      | Penalty and fraud thresholds: who may issue a temporary platform suspension, and its maximum length | See governance strategy §5                                                                                                | **Appeal reviewer plus owner confirmation; up to 90 days; permanent bans owner only, after appeal** | —                                 | O-111       | Phase 7 | Until Phase 7 |

### 3.5 Organizer governance

| ID    | Question                      | Options                                   | Recommendation                           | Trade-offs          | Depends on | Blocks    | Defer?          |
| ----- | ----------------------------- | ----------------------------------------- | ---------------------------------------- | ------------------- | ---------- | --------- | --------------- |
| O-114 | Verified organizer criteria   | Governance strategy §2.2                  | **Approve the criteria list**            | Slower verification | —          | Phase 4   | Until Phase 4   |
| O-115 | Official organizers at launch | (a) Owner only (b) Owner plus named staff | **(b), with 1–3 people the owner names** | —                   | —          | The pilot | Until the pilot |

### 3.6 Communication

| ID                | Question                           | Options                                                | Recommendation                                                                 | Trade-offs                   | Depends on | Blocks                   | Defer?         |
| ----------------- | ---------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------ | ---------------------------- | ---------- | ------------------------ | -------------- |
| O-33 / O-52       | Email provider and sending domain  | Free tier first; domain after the brand                | **Choose the brand first.** Until then, a placeholder domain for staging only. | —                            | O-52       | Phase 5 production email | Until Phase 5  |
| O-32              | Minimum age, DM defaults           | DMs off until a first official match; message requests | **Approve, with legal advice**                                                 | —                            | O-48       | Phase 10                 | Until Phase 10 |
| O-30 / O-31 / O-7 | Chat retention; named moderators   | As in the spec                                         | **Approve; name the team before global chat**                                  | —                            | —          | Phase 10                 | Until Phase 10 |
| O-116             | Telegram notification fallback bot | (a) Yes, optional, links only (b) No                   | **(a) after the pilot, if push opt-in on iOS is low**                          | One more channel to maintain | Phase 5    | —                        | Yes            |

### 3.7 Broadcasting

| ID                        | Question                                        | Options                                                                     | Recommendation                     | Trade-offs             | Depends on                                    | Blocks                              | Defer?          |
| ------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------- | ---------------------- | --------------------------------------------- | ----------------------------------- | --------------- |
| O-34                      | Written guidance from KONAMI                    | Ask now                                                                     | **Send the request now.**          | —                      | —                                             | Managed streaming, sponsors, prizes | No (start now)  |
| O-106                     | Run the spectate test                           | Checklist ready                                                             | **Run it this week**               | One evening, 3 devices | —                                             | Broadcast design, REC-037           | No              |
| O-35 / O-36 / O-37 / O-38 | Channel ownership, consent, delay default, crew | As in the spec                                                              | **Approve**                        | —                      | —                                             | Phase 7B                            | Until Phase 7B  |
| O-117                     | Basic broadcasting at the pilot                 | (a) Yes: YouTube on the platform channel, embedded, owner-controlled (b) No | **(a).** Zero infrastructure cost. | Needs one operator     | O-34 (Stage A is allowed on listed platforms) | Phase 7B                            | Until the pilot |

### 3.8 Rankings

| ID    | Question                       | Options                                                                   | Recommendation                                        | Trade-offs                                               | Depends on | Blocks  | Defer?        |
| ----- | ------------------------------ | ------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------- | ---------- | ------- | ------------- |
| O-39  | Rating method                  | Glicko-2 with the Part 08 rules                                           | **Approve**                                           | —                                                        | —          | Phase 8 | Until Phase 8 |
| O-118 | Ratings before official launch | (a) Computed in shadow mode, shown as provisional (b) Hidden until launch | **(a).** It tests the integrity chain with real data. | Players may read provisional as final, so it is labelled | Phase 8    | —       | Until Phase 8 |
| O-10  | Reputation                     | Positive signals only                                                     | **Approve; build after the pilot**                    | —                                                        | —          | —       | Yes           |

### 3.9 Security

| ID    | Question                                   | Options                                                                                                                                                                   | Recommendation                                                                 | Trade-offs                         | Depends on | Blocks      | Defer?          |
| ----- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------- | ---------- | ----------- | --------------- |
| O-40  | MFA scope                                  | Required for owner, admin, staff and organizers; optional for players                                                                                                     | **Approve**                                                                    | —                                  | —          | 3A          | No              |
| O-11  | Owner role                                 | One owner, not removable through the API                                                                                                                                  | **Approve**                                                                    | —                                  | —          | 3A          | No              |
| O-111 | Governance mechanism for high-risk actions | (a) Model A now: step-up, reason, cooling-off delay, notifications, break-glass recovery; Model B (dual approval) once there are 2+ admins (b) Dual approval from day one | **(a).** It meets "operational with one admin" and "never lock out the owner". | A delay instead of a second person | —          | 3A, Phase 7 | No              |
| O-8   | Role model                                 | Permission matrix v2                                                                                                                                                      | **Approve**                                                                    | —                                  | —          | 3A          | No              |
| O-48  | Terms, privacy, rules, deletion texts      | Legal advice                                                                                                                                                              | **Before the pilot**                                                           | —                                  | —          | The pilot   | Until the pilot |

### 3.10 Infrastructure

| ID   | Question   | Options                | Recommendation                                                                   | Trade-offs | Depends on | Blocks  | Defer?        |
| ---- | ---------- | ---------------------- | -------------------------------------------------------------------------------- | ---------- | ---------- | ------- | ------------- |
| O-45 | Job system | pg-boss / BullMQ       | **pg-boss** (comparison doc)                                                     | —          | —          | 3A      | No            |
| O-46 | Hosting    | Configurations A, B, C | **Config A now (free).** Approve config B's monthly budget when the alpha nears. | —          | —          | Staging | Until Phase 5 |

### 3.11 UX and design

| ID  | Question                             | Options          | Recommendation                                                     | Trade-offs | Depends on | Blocks | Defer? |
| --- | ------------------------------------ | ---------------- | ------------------------------------------------------------------ | ---------- | ---------- | ------ | ------ |
| O-1 | Design v2 as the direction (English) | Approve / revise | **Approve, so the English versions of the core screens can start** | —          | —          | 3B     | No     |

### 3.12 Branding

| ID   | Question   | Options          | Recommendation                                                                                                                                                               | Trade-offs | Depends on | Blocks              | Defer?          |
| ---- | ---------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------- | ------------------- | --------------- |
| O-52 | Brand name | Screening report | **Drop Kopa, Onside and Rondo.** Screening found registered or pending marks in our field. Run professional clearance on Fixtura, or ask for a second round of coined names. | —          | —          | Domain, email, logo | Until the pilot |

### 3.13 Future expansion

| ID            | Question              | Options                             | Recommendation | Defer?         |
| ------------- | --------------------- | ----------------------------------- | -------------- | -------------- |
| O-41          | Prizes                | Records only; non-cash first        | **Approve**    | Until Phase 10 |
| O-42          | Highlights            | Links only until O-34               | **Approve**    | Until Phase 9  |
| O-43          | Editorial             | Later; owner names writers          | **Approve**    | Until Phase 10 |
| O-44          | Export fields         | Minimum fields, every export logged | **Approve**    | Until Phase 6  |
| REC-025 / 027 | 2v2 and other formats | Later                               | **Defer**      | Yes            |

---

## Part 4 — Batch 1: the critical decisions to take now

These eight unblock the start of implementation once the owner authorizes it, plus the two free tests that change the design.

| #   | ID                  | Decision to take                                                                     | My recommendation         |
| --- | ------------------- | ------------------------------------------------------------------------------------ | ------------------------- |
| 1   | O-4                 | Approve roadmap v3 and its seven release milestones                                  | Approve                   |
| 2   | O-45                | pg-boss as the only job system                                                       | Approve                   |
| 3   | O-46                | Hosting configuration A now (free, local plus CI). Config B's budget approved later. | Approve                   |
| 4   | O-111 + O-40 + O-11 | Governance Model A (single owner, with safeguards), MFA scope, owner role            | Approve                   |
| 5   | O-8                 | Role model from permission matrix v2                                                 | Approve                   |
| 6   | O-1                 | Design v2 as the direction, for English versions of the core screens                 | Approve, or give feedback |
| 7   | O-106 + O-18        | Run the 3-device spectate test and note the eFootball facts                          | Do it this week           |
| 8   | O-34                | Send the written request to KONAMI                                                   | Send it now               |

**Batch 2** follows once batch 1 is answered: O-5, O-104 detail (O-114, O-115), O-12, O-13, O-9, O-16, O-112, O-117.
