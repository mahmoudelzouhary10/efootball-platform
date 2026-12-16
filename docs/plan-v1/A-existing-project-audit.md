# A. Existing project audit

- **Repo:** `mahmoudelzouhary10/efootball-platform`.
- **Audited:** 15 Dec 2026, `main` at `ccf3701`.
- **Inputs:** the code, `CLAUDE.md`, `docs/architecture.md`, `docs/design-system.md`, the Phase 1 and Phase 2 reports, and the cumulative spec (`claude/master-specification.md`).
- **Method:** read only. Nothing was changed.

## 1. Current architecture

- **Monorepo:** pnpm workspaces.
  - `apps/api`: NestJS 11 modular monolith.
  - `apps/web`: Next.js 16 App Router with React 19, Tailwind 4 and next-intl 4.
  - `packages/contracts`: Zod 4 schemas, response types and error codes, shared by API and web.
- **Data:**
  - PostgreSQL 16 through Drizzle ORM with hand-reviewed SQL migrations: `0000_init`, `0001_players_clans`.
  - Redis (ioredis) for rate limits.
- **Request path:**
  - Production (planned): a reverse proxy sends `/api/*` to the API and everything else to Next.js, on the same origin.
  - Development: Next.js rewrites `/api/*` to the API.
- **API modules (`apps/api/src/modules`):**

  | Module   | Owns                                                                                                   |
  | -------- | ------------------------------------------------------------------------------------------------------ |
  | identity | users, sessions, email verification and reset tokens, login, register, password                        |
  | access   | platform roles, permissions in code, the admin audit-log endpoint                                      |
  | audit    | audit log writes, inside the caller's transaction                                                      |
  | players  | player profiles, Game ID (unique on its normalized form; verification fields with no path to set them) |
  | clans    | applications, admin review, memberships, invitations, join requests, roles, leadership transfer        |
  | media    | image upload, server-side re-encoding to WebP, local-disk `Storage` port                               |
  | mail     | `smtp`, `log` and `file` transports                                                                    |
  | health   | `/health`                                                                                              |

- **Common layer:** `Clock`, `AppError` with RFC 9457 errors, `ZodPipe`, the Origin/Referer check, the Redis rate limiter, `helmet`.
- **Tables (12):** `users`, `sessions`, `auth_tokens`, `user_roles`, `audit_logs`, `media`, `player_profiles`, `clans`, `clan_applications`, `clan_memberships`, `clan_invitations`, `clan_join_requests`.
- **API surface:** 42 routes.
  - `auth/*`: 10.
  - Players: 4.
  - Clans: 19.
  - Admin: 6, of which 1 is `admin/audit-logs` and 5 are clan review.
  - Media: 2.
  - Health: 1.
- **Web:** 17 product routes under `[locale]`: home, auth (5), account, dashboard, my profile, player profile, clans (4), admin (3).

## 2. Implemented functionality (Phases 1–2)

- **Accounts:**
  - Register, verify email, log in by email or username, log out (one session or all), password reset and change.
- **Player profile:**
  - Display name in any script, 2–24 characters.
  - Country, avatar, bio.
  - A Game ID that is unique and never self-verified.
- **Clans:**
  - Apply, then an admin approves or rejects with a reason.
  - Public clan pages and discovery.
  - Invite, request to join, accept, decline, revoke.
  - Roles leader / co-leader / member, kick, leave, transfer leadership.
  - A cap of 50 members, one active clan per player, and name and TAG fixed after approval.
- **Admin:** overview, clan application queue and review page, audit-log API.
- **Locales:** Arabic RTL by default and English LTR, with no browser auto-detection.

## 3. Missing functionality (compared with Parts 01–10)

| Area          | Missing                                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Roles         | Owner role. Scoped roles: organizer, competition admin, referee, dispute moderator, broadcast operator, commentator, community moderator, dispute team. MFA and step-up. |
| Competitions  | Everything: organizer applications, competitions, rule versions, stages, entries, rosters, lineups, draw, fixtures, standings, brackets.                                 |
| Matches       | Match Rooms, scheduling, check-in, room code, submissions, confirmation, evidence, finalization.                                                                         |
| Integrity     | Disputes, appeals, corrections, reconciliation.                                                                                                                          |
| Communication | WebSocket layer, all 7 channel types, notification centre, production email.                                                                                             |
| Competition   | Ratings (Glicko-2 proposed), rankings, seasons, achievements, statistics, reputation.                                                                                    |
| Community     | Follow, feed, editorial content, highlights.                                                                                                                             |
| Broadcast     | All of Part 07.                                                                                                                                                          |
| Prizes        | All of Part 08's prize records.                                                                                                                                          |
| Operations    | Job system, object storage, structured logs, error tracking, metrics, staging, deployment, backups, runbooks.                                                            |
| Player        | Game ID verification workflow, availability, privacy settings, clan disband.                                                                                             |

## 4. Technical debt and inconsistencies found

1. **The source-of-truth architecture doc is missing from the project.**
   - `CLAUDE.md` and `docs/architecture.md` say the source of truth is "Architecture Proposal v1.0" in the Claude project.
   - That doc is no longer in the project's doc list.
   - Fix: restore it, or name `docs/architecture.md` plus doc C as the source of truth. See H, decision O-49.
2. **Permissions defined but used by no endpoint:**
   - `ORGANIZER_APPLICATION_REVIEW`, `DISPUTE_ESCALATION_RESOLVE` and `USER_DISABLE` are defined but nothing uses them.
   - `moderator` already holds `DISPUTE_ESCALATION_RESOLVE`. That conflicts with the separation of duties in Parts 02 and 05, where disputes go to a dedicated dispute team.
   - Nothing is shipped against these permissions, so they can be remapped safely (doc E).
3. **A clan logo can be changed after approval with no review.**
   - Name and TAG are locked, but a leader can upload any logo after approval. The applied logo is reviewed; later ones are not.
   - This is a moderation gap for offensive or impersonating logos.
   - Proposal: logo changes go to a light review queue, or are reported and then hidden. See H, O-50.
4. **Local-disk storage** blocks running more than one instance. No cleanup of orphaned uploads.
5. **A sole leader cannot leave:** there is no clan disband.
6. **Logging:** the default Nest `Logger`. No JSON output, no redaction list, no request IDs.
7. **No job runner.** Deadlines, reminders, cleanup and reconciliation have nowhere to run.
8. **The shipped UI uses the Phase 2 design system** (Alexandria, Archivo, Barlow, on navy).
   - The design under review (dark v2, Kufam / Anybody / IBM Plex Sans Arabic) exists only as static HTML outside the repo.
   - Rolling out the approved direction is real work across the 17 existing screens.
9. **Design preview routes:**
   - `/design/...` exists only on the `design/*` branches, with sample data. It is gated by `DESIGN_PREVIEW=1` and turned off in production.
   - It must never be merged to `main` (Part 10: fixtures isolated).
10. **Untracked files in the working copy:** `apps/web/AGENTS.md`, `apps/web/dshot.mjs`, `efootball-platform-project.md`. Not committed; to be deleted or ignored.
11. **Lighthouse is not in CI.** The clan page scores 81–83 on performance (its LCP is the 512px logo).
12. **Fonts:** seven `@fontsource` families are installed in `apps/web`. That is more than one design needs, and it adds weight.

## 5. Security model (as built)

- **Sessions:**
  - The cookie: `__Host-` prefix, `Secure`, httpOnly, `SameSite=Lax`, holding a 256-bit token. Only its SHA-256 is stored.
  - Idle expiry 7 days (sliding), absolute limit 30 days.
  - A password change revokes the other sessions; a reset revokes all of them.
- **Passwords:**
  - Argon2id, rehashed on login when parameters change.
  - A local breached-password list, with HIBP optional and fail-open.
- **CSRF:** SameSite plus an Origin/Referer check on every non-GET request.
- **Authentication by default:** every route needs a session unless marked `@Public()`.
- **Rate limits** (Redis, shared across instances):

  | Rule                | Limit                                    |
  | ------------------- | ---------------------------------------- |
  | Login per IP        | 30 per 15 min                            |
  | Login per account   | 10 per 15 min                            |
  | Register per IP     | 10 per hour                              |
  | Reset request       | 10 per hour per IP, 3 per hour per email |
  | Resend verification | 3 per hour                               |
  | Token redeem        | 30 per 15 min                            |
  | Password change     | 10 per 15 min                            |

- **Login:** identical errors and equalized timing for unknown accounts and wrong passwords.
- **Errors:** RFC 9457 with stable codes and no stack traces.
- **Audit:** registration, verification, password events and role grants, written in the same transaction.
- **Uploads:** decoded and re-encoded on the server, metadata stripped, SVG refused, 2 MB limit, attachable only by the owner.
- **Concurrency:** a fixed lock order (clan → player → invitation or request), plus partial unique indexes for "one active clan", "one leader" and "one pending item".

**Gaps:**

- No MFA.
- No bearer-token transport for a future app.
- No WebSocket authorization (no WebSockets yet).
- No upload quarantine or malware scan.
- No secrets manager (nothing deployed).
- Rate limits cover identity only; clans and media have none.

## 6. Existing tests

| Suite                                                           | Kind                                             | Count   |
| --------------------------------------------------------------- | ------------------------------------------------ | ------- |
| `apps/api/test/auth.int.test.ts`                                | integration (real Postgres and Redis)            | 27      |
| `apps/api/test/clans.int.test.ts`                               | integration, including concurrency races         | 35      |
| `apps/api/test/players.int.test.ts`                             | integration                                      | 16      |
| `apps/api/test/security.int.test.ts`                            | integration (CSRF, headers, auth by default)     | 15      |
| API unit specs (validation pipe, env, permissions, clan policy) | unit                                             | 5 files |
| `packages/contracts`                                            | unit                                             | 11      |
| `apps/web/e2e/auth.spec.ts`, `clans.spec.ts`                    | Playwright end-to-end, including mobile overflow | 15      |

- **Total:** 168 at the end of Phase 2.
- **CI:** two jobs.
  - `check`: format, typecheck, tests with service containers, build, end-to-end.
  - `docker-dev-env`: compose up, migrate, boot, a Mailpit email, tests against compose.
- **Not covered yet:** WebSocket, load, accessibility (axe), RTL/LTR visual checks, Lighthouse.

## 7. Risks and blockers

| #   | Risk or blocker                                                       | Effect                                                                                     | Owner                                                     |
| --- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| B1  | **Visual direction not approved** (v2 waiting for feedback)           | Blocks UI work from Phase 3 on                                                             | Owner                                                     |
| B2  | **KONAMI's position on tournaments and broadcasting** (spec point 34) | Blocks Stage 2 streaming, prizes, highlights. Stage 1 is allowed only on listed platforms. | Owner, legal                                              |
| B3  | **Hosting not chosen** (point 46)                                     | Blocks staging, and so any pilot                                                           | Owner                                                     |
| B4  | **Policies not written** (privacy, terms, retention, age)             | Blocks the public launch of chat and DMs                                                   | Owner, legal                                              |
| R1  | Scope is large (8+ phases)                                            | A long time before players use it                                                          | Mitigated by a pilot after Phase 7 (doc G)                |
| R2  | One-person operations (moderation, disputes, broadcasting)            | Disputes stall, and chat abuse goes unhandled                                              | Owner to name staff before the pilot                      |
| R3  | Users cannot be verified with KONAMI                                  | Duplicate accounts and impersonation stay possible                                         | Manual Game ID verification, reports, rating anti-farming |
| R4  | Young audience                                                        | Child-safety duty for DMs and chat                                                         | Age floor, DMs off by default (point 32)                  |
| R5  | Single-region hosting                                                 | Latency for Gulf and North African users                                                   | Acceptable at first. A CDN carries static assets.         |

## 8. Things the directive does not mention (proactive list)

- **Existing community data.**
  - EFSC and other clans already exist outside the platform, and Tournex has real users.
  - Decide whether to import clans and rosters (with each person's consent) or start empty.
  - Starting empty is simpler and cleaner. Importing speeds adoption.
- **Arabic search.**
  - Player and clan search needs Arabic normalization: alef forms, ta marbuta, ya and alef maqsura, tatweel, diacritics.
  - Without it "أحمد" and "احمد" do not match.
- **Impersonation through look-alike names.**
  - Display names allow any script, so "Mahmoud" with a Cyrillic "о" looks identical.
  - Proposal: a confusables check for verified and featured names, and a verified badge for real ones.
- **eFootball season and version changes.** A game update can change balance mid-competition. Competitions record the game version, and organizers may pause.
- **Ramadan and late-night peaks.** Arab players play late. Reminder schedules, staffing and quiet hours should follow the user's local night, not UTC.
- **Recovering privileged accounts.**
  - An owner who loses an MFA device must not be locked out.
  - Recovery codes, plus a documented offline recovery path.
- **Account deletion against history.** Deleting an account anonymizes the person but keeps official results, so brackets stay valid.
- **Personal data export.** Several Arab countries' data laws allow users to request their data. A simple export is cheap if planned now.
- **Name and domain.** "Dawrix" is a placeholder. The final name, domain and email sending domain are needed before email deliverability is set up.
- **Cheating inside the game** (modified clients, lag switching) cannot be detected by the platform. The rules and the dispute process are the only tool. This should be stated in the competition rules so nobody expects detection.
