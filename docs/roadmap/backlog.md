# Implementation backlog

- **Date:** 16 Dec 2026.
- **What it is:** the approved roadmap (v3) turned into engineering work. It **replaces the phase order** of `implementation-roadmap-v3.md` §2. The release milestones and their criteria (v3 §3) stay as they are.
- **Detail level:** Phase 01 is broken into tasks with every field. Later phases are listed as epics; each is broken into tasks at the start of that phase, after inspecting the code it touches (workflow step 1–3). This keeps the backlog true instead of guessed.
- **Status values:** `planned`, `in progress`, `blocked`, `done`, `failed`. A task is `done` only when it meets the Definition of Done (§4).

## 1. Final implementation sequence

The owner's proposed sequence (Phase 01–12), refined against the repository and the dependencies:

| Phase | Name                                                                          | Owner's proposal     | Change and reason                                                                                                                                                                                                               |
| ----- | ----------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P01   | Foundation, security, English-only stage 1                                    | 01                   | Same.                                                                                                                                                                                                                           |
| P02   | Organizer permissions, identity verification, English app shell and PWA shell | 02                   | **Accounts, profiles and clans already work** (tracker §3) and are not rebuilt. What remains: organizer tiers, Game ID verification, the English design on existing screens, the installable PWA shell.                         |
| P03   | Competition engine: registrations, fixtures, brackets                         | 03                   | Same.                                                                                                                                                                                                                           |
| P04   | Real-time communication, push notifications                                   | 05                   | **Moved before the Match Center.** A Match Room without chat, live status and deadline notifications is a screen with no working journey.                                                                                       |
| P05   | Match Rooms with result verification, evidence and disputes                   | 04 + 06              | **Merged.** Submissions, mutual confirmation, evidence and automatic disputes are the match lifecycle itself. A Match Room that cannot finalize a result would be a disconnected frontend. Owner rule: these form one workflow. |
| P06   | Clan encounters                                                               | 07 (part)            | Same as 07, minus progression, which needs integrity first.                                                                                                                                                                     |
| P07   | Appeals, corrections, sanctions, pilot operations                             | 06 (part), 10 (part) | Appeals need finalized results from P05 and P06. Staff "tournament day" tooling and runbooks come here, because the pilot needs them.                                                                                           |
| P08   | Owner-controlled broadcasting, basic                                          | 08 (part)            | Basic desk (YouTube embed, real status, overlays, emergency unpublish) **before the pilot**, as the owner asked.                                                                                                                |
| P09   | Rankings (shadow first), statistics, achievements, community                  | 09                   | Ratings start in shadow mode after integrity is complete. Global chat and DMs need named moderators (O-31).                                                                                                                     |
| P10   | Broadcast Control Room, professional                                          | 08 (part)            | After the basics have run real broadcasts.                                                                                                                                                                                      |
| P11   | Production hardening                                                          | 10                   | Hardening also runs inside every phase; this phase is the final load test, security review and legal pages.                                                                                                                     |
| —     | Closed alpha, pilot, public beta, launch                                      | 11, 12               | **Release gates, not phases.** They open when their measured criteria pass (roadmap v3 §3).                                                                                                                                     |

**Release gates on this sequence:** internal alpha after P05; closed pilot after P06, P07, P08 and the PWA and push from P02 and P04; public beta after P09 (shadow ratings) and part of P11; official launch after P11.

## 2. Dependencies

```text
P01 ──┬── P02 ── P03 ──┐
      └── P04 ─────────┴── P05 ── P06 ── P07 ──┬── P09 ── P11
                                 P05 ── P08 ───┴── P10
```

## 3. Phase 01 — Foundation, security, English-only stage 1

- **Branch:** `feat/phase-01-foundation` from `main`.
- **Requires:** O-4, O-45, O-111 (with O-40, O-11), O-8 approved. **Approved 16 Dec 2026. Done 16 Dec 2026; see tracker for results.**
- **Does not include:** new product features, the new visual design (waits for O-1), object storage, WebSockets, organizer tiers.
- **Size:** L. About 13 tasks, delivered as separate commits on one branch.

| ID     | Requirement                     | Description                                              | Depends on       | Expected implementation                                                                                                                                                                                                                                                                                                                                                                  | Acceptance criteria                                                                                                                                                    | Required tests                                                                                                                      | Security                                                                                    | Size | Status |
| ------ | ------------------------------- | -------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---- | ------ |
| P01-01 | Resumability; O-101             | Agent and engineering rules match the approved decisions | —                | Update `CLAUDE.md` (English LTR only, jobs, MFA rules). Add a root `AGENTS.md` that points every coding agent to `docs/tracker.md` and `docs/README.md`. Update `docs/architecture.md`.                                                                                                                                                                                                  | No document in the repo says "Arabic first". A new agent session can find the current state from `AGENTS.md` alone.                                                    | Format check                                                                                                                        | No secrets in docs                                                                          | S    | done   |
| P01-02 | NFR security; S24               | Structured logs with secret redaction                    | —                | Pino logger for Nest, JSON in production and pretty in development, a request ID on every line, a fixed redaction list: passwords, tokens, cookies, `authorization`, TOTP secrets, recovery codes, and the future room code and stream key fields.                                                                                                                                       | Logs from the full test run contain none of the redacted values.                                                                                                       | Log-capture test that runs login, reset and MFA flows and searches the output for each secret value                                 | Redaction is a deny list plus a test, so a new field is caught when its test is added       | S    | done   |
| P01-03 | O-45; NFR reliability           | Job runtime                                              | O-45             | pg-boss in its own Postgres schema, started by a `JobsModule`. Jobs enqueued **inside the same transaction** as the change that causes them. Job names and payloads typed in one place. Retries with backoff, a dead-letter queue, a singleton key for idempotent jobs.                                                                                                                  | A job enqueued in a transaction that rolls back never runs. A job that fails 3 times lands in the dead-letter queue. The API starts and stops cleanly with the worker. | Integration: rollback, retry, dead letter, **S10 duplicate execution** (two workers, one effect)                                    | Payloads carry IDs, never secrets                                                           | M    | done   |
| P01-04 | NFR reliability                 | Email through the outbox                                 | P01-03           | Verification, reset and security emails are enqueued in the request's transaction and sent by a worker. The request no longer waits for SMTP.                                                                                                                                                                                                                                            | All existing auth tests pass. An SMTP failure no longer fails registration; the email retries.                                                                         | Existing auth suite; new: SMTP down then up                                                                                         | Reset tokens stay hashed in the database; the email body is built in the worker from the ID | S    | done   |
| P01-05 | O-107; S16                      | Tamper-evident audit log                                 | —                | A trigger rejects `UPDATE` and `DELETE` on `audit_logs`. Each row stores `prev_hash` and `hash` (SHA-256 over the row and the previous hash), written under an advisory lock so concurrent writes stay ordered. CLI `audit:verify`. A daily job emails the head hash to the owner.                                                                                                       | Editing or deleting a row fails. Changing a row by superuser makes `audit:verify` report the exact row. 100 concurrent audit writes give one valid chain.              | Integration: trigger, chain verify, tampering detection, concurrency                                                                | The test harness keeps `TRUNCATE` (allowed); production has no truncate path                | M    | done   |
| P01-06 | O-11; O-8                       | Owner role and role model v2 (first part)                | O-11, O-8        | New role `owner`: at most one, enforced by a partial unique index. Only the owner grants or revokes `admin`. Nobody can revoke the owner through the API. `moderator` keeps its stored value and means **platform reviewer** in the UI. Role revoke endpoint, audited. CLI `owner:bootstrap` for the first owner. The other roles from matrix v2 are added in the phase that needs them. | An admin cannot grant admin. Nobody can remove the owner through any endpoint. Every grant and revoke is in the audit log.                                             | Authorization tests for every role against every role endpoint; unit tests of the permission table                                  | Bootstrap only from the server shell                                                        | M    | done   |
| P01-07 | O-40                            | MFA with an authenticator app                            | P01-06, O-40     | TOTP enrol (QR and manual key), confirm with a first code, 10 one-time recovery codes (hashed). Login asks for the code after the password. Required for owner, admin and platform reviewer before any admin action; optional for players. Secrets encrypted at rest with a key from the environment.                                                                                    | A staff account without MFA cannot open the admin area. A used recovery code fails the second time. Wrong codes are rate limited.                                      | Integration and e2e: enrol, login with code, recovery code, lockout, clock drift ±1 step                                            | Secrets encrypted; codes compared in constant time; rate limits                             | M    | done   |
| P01-08 | O-111                           | Step-up for sensitive actions                            | P01-07           | `@RequireStepUp()` on: role grant and revoke, user disable, MFA reset, security settings. A fresh code within 5 minutes is required; the session records when.                                                                                                                                                                                                                           | A sensitive call without a fresh code returns the stable `STEP_UP_REQUIRED` error, and the web app opens the code dialog and retries.                                  | Integration for each guarded endpoint; e2e for the dialog                                                                           | The step-up time lives on the server-side session, not in the client                        | S    | done   |
| P01-09 | O-111                           | Reasons and cooling-off delays                           | P01-03, P01-08   | Sensitive actions require a written reason. Appointing an admin is scheduled for +24 h as a pending action; the owner is emailed at once and can cancel. The job applies it after the delay. Durations in one config file.                                                                                                                                                               | A new admin has no permissions until 24 h pass. A cancelled appointment never applies. Reasons appear in the audit log.                                                | Integration with the injected `Clock`: schedule, cancel, apply after delay                                                          | The delay cannot be skipped through the API                                                 | M    | done   |
| P01-10 | O-107: never lock out the owner | Break-glass recovery                                     | P01-06, P01-07   | At owner bootstrap a recovery token is shown once; only its hash is stored. Server CLI `owner:recover` with that token resets the owner's MFA and revokes all sessions. Audited, and emailed to the owner.                                                                                                                                                                               | With the token and server access the owner gets back in. Without the token, nothing changes. The token works once.                                                     | Integration of the CLI path; test that no API route can reach it                                                                    | Needs both server access and the token; never exposed over HTTP                             | S    | done   |
| P01-11 | O-107                           | Session monitoring and admin notifications               | P01-04           | "Your sessions" page: device, browser, approximate location from IP, last seen, revoke one or all. Email to the owner on: a new admin login from a new device, any role change, MFA reset.                                                                                                                                                                                               | A revoked session is rejected at once. Notifications are sent through the outbox.                                                                                      | Integration and e2e                                                                                                                 | IP shown coarsely; full IP kept only in the audit log                                       | S    | done   |
| P01-12 | O-101, O-102 stage 1            | English-only, stage 1                                    | —                | next-intl set to `en` only with no URL prefix. Permanent redirects from `/ar/*` and `/en/*`. Delete `ar.json`. `lang="en"` and `dir="ltr"` on every page. English-only email templates. User text (names, clan names, bios) wrapped with `dir="auto"` or `<bdi>`. An Arabic-capable fallback font. Search keeps working for Arabic names.                                                | No `ar` route or Arabic interface string remains. An Arabic display name renders correctly inside an English table and header. Old links redirect.                     | E2E: the old "Arabic is default" test becomes "English LTR, Arabic user content isolated"; redirect tests; search with Arabic input | —                                                                                           | M    | done   |
| P01-13 | Definition of Done              | Web screens for the new security features                | P01-07 to P01-11 | MFA enrolment, code step at login, step-up dialog, recovery codes, sessions page, pending admin actions list for the owner. Existing Phase 2 design system, every state handled (loading, empty, error, permission denied, success).                                                                                                                                                     | Every new endpoint has a working screen. No button without a backend action.                                                                                           | E2E on mobile and desktop for each journey                                                                                          | —                                                                                           | M    | done   |

**Phase 01 exit criteria (D1):**

- The 168 existing tests pass, with only the language test rewritten for English.
- The new tests above pass in CI.
- `pnpm typecheck`, `format:check`, drift check and both builds are green.
- A security review of every new endpoint against permission matrix v2, written in the phase report.
- The tracker is updated with real results.

**Expected files and modules:**

| Area               | Files                                                                                                                                                                                                            |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New API modules    | `apps/api/src/modules/jobs/`, `apps/api/src/modules/mfa/` (or inside `identity`), `apps/api/src/modules/governance/` (pending actions, break-glass)                                                              |
| Changed API        | `modules/access/*` (owner, revoke), `modules/audit/*` (hash chain), `modules/identity/*` (login second step, step-up, sessions), `modules/mail/*` (outbox), `main.ts` (logger), `app.module.ts`, `common/errors` |
| Database           | `apps/api/src/db/schema.ts`; new migration `0002_foundation_security.sql` (owner index, MFA tables, pending actions, audit hash columns and trigger); pg-boss's own schema                                       |
| CLI                | `apps/api/src/cli/` — `owner-bootstrap`, `owner-recover`, `audit-verify`                                                                                                                                         |
| Contracts          | `packages/contracts` — new request schemas and error codes (`STEP_UP_REQUIRED`, `MFA_REQUIRED`, and others). No shipped code is renamed.                                                                         |
| Web                | `apps/web/src/i18n/*`, `src/proxy.ts`, `src/messages/` (delete `ar.json`), the layout, account and admin pages, new security pages                                                                               |
| Tests              | `apps/api/test/*` new integration files; `apps/web/e2e/*` updated and new                                                                                                                                        |
| Docs               | `CLAUDE.md`, `AGENTS.md`, `docs/architecture.md`, `docs/tracker.md`                                                                                                                                              |
| Dependencies (new) | `pg-boss`, a Pino logger for Nest, a TOTP library, a QR code library. All free and open source.                                                                                                                  |

**Risks:**

| Risk                                                                    | Mitigation                                                                                            |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| pg-boss's transactional enqueue does not fit the Drizzle version we use | Check first (task P01-03 starts with a spike). Fallback: pass the transaction's `pg` client directly. |
| The audit trigger or hash chain slows writes under load                 | Measured in the concurrency test; audit writes are rare compared with reads.                          |
| MFA locks the owner out                                                 | Break-glass (P01-10) is built and tested in the same phase, before MFA is enforced.                   |
| English stage 1 breaks old links                                        | No real users yet; redirects cover old URLs anyway.                                                   |
| The phase grows                                                         | Anything not in the table goes to a later phase or a new decision, not into this branch.              |

## 3b. Phase 02 — exact scope (approved 16 Dec 2026; P02-01 to P02-05 done, P02-06 waits for O-1)

- **Branch:** `feat/phase-02-identity-organizers`, from `feat/phase-01-foundation` (or from `main` once Phase 01 is merged).
- **Builds on, does not rebuild:** accounts, sessions, MFA, roles, governance, jobs, audit, profiles, clans, media.
- **Decisions needed first:** O-5 and O-18 for P02-04; O-114 and O-115 for P02-05; O-1 for P02-06; O-120 for P02-01. P02-02 and P02-03 need none.

### Task inventory and order

| ID     | Task                                                                                                | Depends on                        | Size | Blocking decision |
| ------ | --------------------------------------------------------------------------------------------------- | --------------------------------- | ---- | ----------------- |
| P02-01 | Owner-reviewed MFA reset for users who lost their phone and recovery codes                          | P01                               | S    | O-120             |
| P02-02 | English-only stage 2: remove next-intl and the `[locale]` segment                                   | P01                               | M    | none              |
| P02-03 | PWA foundation: manifest, icons, service worker, safe caching, updates, offline page, install guide | P02-02                            | M    | none              |
| P02-04 | Game ID verification lifecycle                                                                      | P02-01 (private evidence storage) | L    | O-5, O-18, O-122  |
| P02-05 | Organizer tiers: Community, Verified (application), Official (appointment)                          | P02-04                            | L    | O-114, O-115      |
| P02-06 | Design v2.1 on the existing screens (no new features)                                               | P02-02, O-1                       | L    | O-1               |

The release gates do not change: the closed pilot still needs P04 (Web Push) on top of P02-03.

### P02-01 Lost-MFA recovery (closes the Phase 01 limitation)

- **Flow:** the user asks through a "Can't use my authenticator" link on the sign-in code step. This creates a request; no reset happens yet. The owner (for staff accounts) or an admin (for players) verifies the person outside the platform, then resets with step-up and a reason.
- **Effect of a reset:**
  - The factors are removed and every session is revoked.
  - For a staff account, every staff role is removed too. It is granted again only after the person is identified again; an admin again waits 24 hours. Someone who stole a staff password therefore can't gain staff access by asking for a reset.
  - The account's email gets a notice. The owner gets a notice for any staff reset.
- **Rules:** nobody resets their own MFA this way. The owner uses `owner:recover`. Admins cannot reset staff.
- **Database:** `mfa_reset_requests` (user, status, reason, decided_by, decided_at).
- **API:** `POST /auth/mfa/reset-request` (public, rate limited, no account enumeration), `GET /admin/mfa-resets`, `POST /admin/mfa-resets/:id/approve|reject` (reason, step-up).
- **Tests:**
  - A player reset by an admin.
  - A staff reset by the owner removes the roles.
  - An admin cannot reset staff.
  - No self-reset.
  - Enumeration-safe request.
  - Audit and notices.
  - The role re-grant obeys the 24-hour delay.

### P02-02 English-only, stage 2

- Move `app/[locale]/*` to `app/*`. Remove next-intl, `i18n/`, and the locale handling in `proxy.ts`. Keep the permanent `/ar` and `/en` redirects in `next.config.ts`.
- Keep one copy catalogue, `messages/en.json` (450 strings). Consistent wording and the error-code sentences still live in one file. Read it through a small typed helper (about 80 lines): `{name}` interpolation, plurals via `Intl.PluralRules`, and `t.has`. **No translation infrastructure, no locale switching.**
- Dates and times: one `formatDate` helper with en-GB, 24-hour clock and an explicit time zone label (O-103).
- Keep `isolate()`, `<bdi>`, `dir="auto"` and the Arabic-capable fonts for user content.
- **Acceptance:**
  - `next-intl` gone from `package.json` and the source.
  - All 42 e2e tests and the user-content tests pass unchanged, except where a time format changes (assertions on times change from 12-hour to 24-hour).
  - Every old URL still redirects.
  - No visual change.

### P02-03 PWA foundation

- **Manifest** (`app/manifest.ts`):
  - Name, short name.
  - `display: standalone`, `start_url: /dashboard?source=pwa`, `scope: /`, theme and background colours.
  - Icons 192, 512 and maskable 512, plus a 180 apple-touch icon, generated from `app/icon.svg`.
- **Service worker** (`public/sw.js`, hand-written, about 150 lines, no new dependency):
  - Precache only the offline page and its assets.
  - `/_next/static/*` (content-hashed): cache first.
  - Fonts and icons: stale-while-revalidate.
  - **Page navigations: network only, with the offline page as the fallback.** No HTML is ever cached.
  - **Never cached:**
    - `/api/*`.
    - Any request with credentials.
    - Any `/admin`, `/account`, `/me` or `/dashboard` response.
    - Any response with `Cache-Control: private` or `no-store`.
    - Future chat, evidence and case routes. They fall under `/api/*` and are private by rule.
  - The API sends `Cache-Control: no-store` on every authenticated response, as a second line of defence.
- **Updates:** a new worker waits. The page shows "A new version is available — Reload", and reload sends `SKIP_WAITING` and refreshes. A worker never takes over a page in the middle of a form.
- **Offline page:** English, explains that live data needs a connection, and offers retry. It shows nothing private.
- **Install guide** `/install`:
  - Android Chrome: the install prompt, offered only after the user acts, never on first visit.
  - iOS: Share → Add to Home Screen, with the iOS 16.4+ note that notifications will need the installed app.
- **Preparation for P04 push:**
  - Scope `/` and one registration, so P04 adds a `push` listener and VAPID keys without a second worker.
  - The permission prompt only after an explicit "Turn on notifications" tap.
  - No push code ships in P02.
- **Tests:**
  - Manifest fields and icons served.
  - The worker registers.
  - Offline navigation shows the offline page.
  - After visiting `/account` and calling the API, **Cache Storage holds no HTML and no `/api` response** (Playwright reads `caches`).
  - The update flow shows the prompt and reloads.
  - Lighthouse PWA installability on a production build.
  - A manual check on one Android and one iPhone.

### P02-04 Game ID verification (O-5, O-18)

**Facts found (16 Dec), to confirm in the game (O-18):**

- The in-game username can reportedly be changed at any time, without a limit or a cost, so it is not an identity.
- The User ID is the stable 13-digit identifier.
- The team name and abbreviation are editable any time in Game Plan → Base Team Settings.
- Other users can open your User Details from Match History. That is KONAMI's own reporting path.

**Not confirmed:**

- Whether User Details shows the team name and the User ID to another player.
- The team-name length limit.
- Whether a friend-search result shows them.

**Recommended method: a live challenge, observed by staff.**

1. The player enters their User ID and current in-game username. The platform checks the format and uniqueness and creates a **Pending** request with a one-time code, for example `EFP4K7Q`, valid for 48 hours.
2. The player sets their **team name** to the code. The code is new for every request, so an old or stolen screenshot can't contain it.
3. A platform reviewer uses the **platform's own verifier eFootball account**. They find the player by username, play a short friend match or open User Details from match history, and see the code on that User ID **live, in the game**. The reviewer takes the evidence screenshot themselves. Evidence the player uploads doesn't count as proof.
4. The reviewer records the decision with a reason. The player restores their team name.

**Fallback if the facts don't hold:** the player records one continuous screen recording that shows User Information → User Details with the User ID, then changes the team name to the code live, then shows the changed name. A reviewer can also ask for a short live video call. A screenshot of a Game ID alone is never enough.

**Lifecycle:**

| From                    | To                      | Who / what                                                                               |
| ----------------------- | ----------------------- | ---------------------------------------------------------------------------------------- |
| Unverified              | Pending Verification    | Player starts a request                                                                  |
| Pending                 | Verified                | Reviewer, with evidence and a reason                                                     |
| Pending                 | Rejected                | Reviewer, with a reason. The player can appeal once.                                     |
| Pending                 | Unverified              | Expired after 48 h, or cancelled by the player                                           |
| Verified                | Reverification Required | The player changes their Game ID, staff ask for a recheck, or a conflict claim is opened |
| Verified                | Verification Revoked    | Admin or owner, with a reason and step-up. Appeal once, decided by someone else.         |
| Reverification Required | Pending                 | Player starts a new request                                                              |

**Safeguards:**

| Risk                              | Safeguard                                                                                                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duplicate Game IDs                | One active (pending or verified) claim per normalized User ID across all accounts, enforced by a partial unique index. A second claim on a verified ID opens a **conflict case**: it never transfers the ID, the current holder is notified, and both are reviewed. |
| Impersonation, stolen screenshots | A one-time code seen live by staff. Player uploads are supporting material only.                                                                                                                                                                                    |
| Account sharing                   | A rule in the player policy with sanctions. Detection is limited: KONAMI blocks the same User ID playing on two devices at once, but nothing more. **Stated as a limitation.**                                                                                      |
| Unauthorised Game ID change       | Changing the ID needs step-up if MFA is on, keeps the old identity in history, sets Reverification Required, and notifies organizers of the competitions the player is entered in.                                                                                  |
| Verification fraud                | Codes expire; requests are rate limited per account and per User ID; repeated rejections are flagged for an admin.                                                                                                                                                  |
| Reviewer abuse                    | No reviewing yourself, your clan mates or your own competition's players. Every decision carries a reason in the audit log. The owner sees a weekly sample. Revocation needs admin or owner plus step-up. An appeal goes to a different person.                     |

**History and matches:**

- Identities are never rewritten. A changed Game ID is a new identity row; the old row keeps its status and dates.
- P05 match records will store the identity row's id, so a past match always shows the Game ID used at the time.

**Eligibility:**

- A Verified identity is required to register for competitions run by Verified or Official organizers, and for official clan rosters (O-122).
- When the identity moves to Reverification Required, new registrations stop. Existing entries are flagged to the organizer, never removed automatically.

**Database:**

- `game_identities`: user, User ID, normalized ID, in-game username snapshot, status, timestamps, `superseded_by`.
- `game_id_verifications`: identity, method, code, expiry, status, reviewer, decision reason, evidence media ids, appeal fields.
- Partial unique indexes as above.
- The existing `player_profiles.game_id` becomes a view of the current identity. Its data is migrated, not deleted.

**Private evidence:** evidence images are stored outside the public media path and served only through an authorized endpoint to the player, the reviewers and the owner. They are never in public URLs, logs or the PWA cache.

**API:**

- Player:
  - `POST /me/game-identity`: start, or change the ID.
  - `POST /me/game-identity/verification`.
  - `DELETE` (cancel).
  - `POST .../appeal`.
- Staff:
  - `GET /admin/game-id-verifications` (queue).
  - `POST .../:id/claim|approve|reject`.
  - `POST /admin/game-identities/:id/revoke|require-reverification`.

**Permissions:** `game_id.review` (reviewer, admin, owner) and `game_id.revoke` (admin, owner).

**Tests:**

- Every lifecycle transition and its forbidden transitions.
- Duplicate and conflict claims.
- Concurrent claims of the same ID.
- Conflict of interest.
- Expiry through a job.
- Appeal by a different reviewer.
- History preserved after a change.
- Evidence access by role.
- No evidence in caches or logs.
- The e2e journey on desktop and mobile.

### P02-05 Organizer tiers (O-114, O-115)

|                         | Community                             | Verified                                  | Official                                                                                                                                           |
| ----------------------- | ------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| How                     | Accept the Organizer Integrity Policy | Apply; manual review                      | Appointed by the owner                                                                                                                             |
| Requires                | Verified Game ID, MFA on              | See O-114 criteria                        | Owner's choice, plus all Verified criteria                                                                                                         |
| Shown as                | "Community"                           | "Verified organizer" badge                | "Official" badge                                                                                                                                   |
| Can (enforced from P03) | Community competitions, size cap      | Public listing, higher caps, own referees | Official platform competitions and templates                                                                                                       |
| Cannot                  | —                                     | —                                         | Platform administration, role grants, deciding disputes in their own competitions alone, changing finalized results without the correction process |

**Recommended Verified criteria (O-114):**

- A Verified Game ID.
- MFA on.
- An account at least 30 days old.
- No active sanction, and no upheld integrity sanction in the last 12 months.
- Accepted the current Organizer Integrity Policy (versioned; a new version must be accepted again).
- Experience: at least 2 tournaments organized before (on any platform), with evidence such as links, screenshots or references, **or** at least 3 completed Community competitions on this platform with no upheld organizer-fault disputes.
- A clean competitive and moderation history, checked by the reviewer.
- A manual decision by an admin or the owner, with a reason.

Never paid. Never automatic. The number of competitions alone is never enough.

**Workflows:**

- **Apply:** a form with experience, evidence and acceptance of the policy.
- **Review:** approve or reject with a reason. A rejected applicant can apply again after 30 days.
- **Suspend:** admin or owner, with a reason and step-up. They can't create new competitions; running ones continue under staff oversight (P03).
- **Revoke:** admin or owner, with a reason and step-up.
- **Appeal:** once, decided by someone who didn't take the decision.
- **History:** every change is kept in an append-only event table and audited.

**Official (O-115):**

- Only the owner appoints, with step-up and a reason. The appointment waits **24 hours**, like an admin appointment, with the same owner notices and cancel (recommended).
- Removal is immediate, by the owner, with a reason.
- An Official organizer has no platform staff permission unless separately granted one.
- Official competitions always have an assigned referee who is not the organizer.

**Database:**

- `organizer_profiles`: user, tier, status, timestamps.
- `organizer_applications`.
- `organizer_events`: history.
- `policy_acceptances`: user, policy, version, accepted_at.

**Tests:**

- The criteria are enforced on the server.
- Each transition.
- Only the owner appoints an Official organizer, with the delay.
- An Official organizer gains no staff permission.
- Appeal by a different person.
- Suspension effects (checked again in P03).

### P02-06 Design v2.1 rollout (only after O-1)

Apply the v2.1 tokens, type and components to the existing screens: home, clans, clan page, player page, dashboard, account, sign-in, admin. Keep every behaviour and test, with visual-regression screenshots at 390 and 1440. New screens (Match Room, cases, organizer workspace) come with their features in later phases.

### Phase 02 security requirements

- Every new staff route: a permission, MFA, and step-up where it changes someone's standing (revoke, suspend, reset).
- Every decision: a reason, the audit log, a notice to the person concerned.
- Evidence is private.
- Nothing private in the service worker cache.
- `Cache-Control: no-store` on authenticated API responses.
- Rate limits on every new request type.

### Phase 02 acceptance criteria

1. Every Phase 01 test still passes.
2. The new tests above pass in CI.
3. `next-intl` removed.
4. The app installs on Android and iOS (manual check recorded).
5. Cache Storage is proven free of private data.
6. A Game ID can be verified, rejected, appealed, changed and revoked, with history kept.
7. An organizer can apply and be approved, rejected, suspended, revoked and can appeal; the owner can appoint an Official organizer.
8. The tracker is updated with real results.

### Phase 02 risks

| Risk                                     | Mitigation                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| The in-game facts (O-18) don't hold      | Evidence-recording fallback, already designed                                                   |
| Reviewer workload for Game IDs           | Queue with claim; expiry; batch by time slot; measure in the pilot                              |
| A service worker bug caches private data | Network-only navigations, an explicit deny list, `no-store` headers, and the Cache Storage test |
| Removing next-intl breaks pages          | Done first and alone, with the full e2e suite as the check                                      |
| The design rollout grows into a redesign | Only existing screens; no behaviour change; screenshots reviewed by the owner                   |

## 4. Definition of Done (every task, every phase)

A task is `done` only when all apply: business rules on the server; database constraints where possible; a working API; a working screen when users touch it; authorization enforced and tested; loading, empty, error and success states; works on a phone; automated tests pass; security reviewed; docs and this backlog updated; works with the modules it depends on. A screen with mock data is not done. A green build alone is not done.

## 5. Later phases (epics)

Each epic is split into tasks, with every field above, when its phase starts.

| Epic                        | Phase | Requirement        | Content                                                                                                             | Depends on     | Blocking decisions        |
| --------------------------- | ----- | ------------------ | ------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------- |
| P02-E1 (now P02-05)         | P02   | O-104, O-114       | Organizer tiers (Community, Verified, Official), applications, verification, demotion, audit                        | P01            | O-114, O-115              |
| P02-E2 (now P02-04)         | P02   | O-5, O-18          | Game ID verification by evidence, reviewed by a platform reviewer                                                   | P01            | O-5, O-18                 |
| P02-E3 (now P02-02, P02-06) | P02   | O-1, O-102 stage 2 | English design on all existing screens, state components, remove next-intl, bidi checks                             | P01            | O-1                       |
| P02-E4 (now P02-03)         | P02   | O-105              | PWA manifest, service worker shell, install guide for Android and iOS                                               | P02-E3         | —                         |
| P03-E1                      | P03   | Part 03, O-16      | Competitions, rule versions with an evidence policy, templates                                                      | P02-E1         | O-16, O-13, O-9           |
| P03-E2                      | P03   | Part 03            | Registration, rosters and locking, draw, fixtures, brackets, groups                                                 | P03-E1         | —                         |
| P04-E1                      | P04   | Part 06            | WebSocket gateway, presence, clan and competition chat                                                              | P01            | —                         |
| P04-E2                      | P04   | O-105              | Web push, subscriptions, deep links, quiet hours, email fallback for critical deadlines                             | P02-E4, P04-E1 | O-33 (staging only first) |
| P05-E1                      | P05   | Part 04            | Match Room: check-in, schedule, room details, host, match chat, deadlines                                           | P03, P04       | O-21                      |
| P05-E2                      | P05   | Part 05, O-24      | Submissions (open and blind), mutual confirmation, evidence with object storage, quarantine and flags, finalization | P05-E1         | O-25, O-23                |
| P05-E3                      | P05   | Part 05            | Automatic disputes, private dispute chat, officials, decisions, competition penalties                               | P05-E2         | O-27, O-28                |
| P06-E1                      | P06   | Part 03            | Clan encounters: hidden lineups, game rooms, parent status, decider                                                 | P05            | O-12                      |
| P07-E1                      | P07   | O-108              | Appeals, corrections and reconciliation, platform escalation, sanctions taxonomy                                    | P05, P06       | O-113                     |
| P07-E2                      | P07   | Pilot readiness    | Staff tournament-day view, runbooks, backup restore drill                                                           | P07-E1         | O-48                      |
| P08-E1                      | P08   | Part 07, O-117     | Owner broadcast desk, YouTube embed, real status, overlays, emergency unpublish, spectator chat                     | P05            | O-117, O-35–O-38          |
| P09-E1                      | P09   | Part 08            | Glicko-2 ledger in shadow mode, seasons, statistics, achievements                                                   | P07            | O-39, O-112, O-118        |
| P09-E2                      | P09   | Part 06            | Global chat, DMs, reports queue, follows                                                                            | P04            | O-30, O-31, O-32          |
| P10-E1                      | P10   | Part 07            | Control room, graphics pack, replays and highlights, managed provider adapter                                       | P08            | O-34                      |
| P11-E1                      | P11   | NFR                | Load tests at 2× assumptions, external security review, legal pages, account deletion and export                    | all            | O-48                      |
