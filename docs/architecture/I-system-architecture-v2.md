# I. System architecture — version 2

> **What changed from v1:**
>
> - §0 adds the English-only migration, based on an audit of the code on `main`.
> - §10 adds a critical review of every architecture area.
> - Recommendations are marked (rec.) and need approval.
> - v1 stays at `claude/plan/C-system-architecture.md`.

## 0. English-only: what exists today and how to remove it safely

**Audit of `main`, 15 Dec 2026:**

| Area              | What exists                                                                                                                                                                                         | Plan                                                                                                                                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routing           | next-intl with locales `ar` (default, no prefix) and `en` (`/en/...`). `localePrefix: as-needed`, detection off. `src/proxy.ts` runs the next-intl middleware. All pages sit under `app/[locale]/`. | Step 1: `locales: ['en']`, `localePrefix: 'never'`, and a 301 from `/en/:path*` to `/:path*`. Arabic URLs had no prefix, so existing links keep working. Step 2: move pages out of `[locale]` and drop the middleware. |
| Strings           | `src/messages/ar.json` and `en.json`, 387 lines each; 45 files call next-intl                                                                                                                       | Step 1: delete `ar.json`. Step 2: replace `useTranslations`/`getTranslations` with plain English, screen by screen during the 3B redesign, then remove the package.                                                    |
| Direction         | `directionOf(locale)` sets `dir` on `<html>`; many inputs carry `dir="ltr"`                                                                                                                         | `<html lang="en" dir="ltr">` fixed; remove the per-input `dir`. Add `dir="auto"` and `<bdi>` around user text (REC-003).                                                                                               |
| Fonts             | Self-hosted Arabic and Latin subsets (IBM Plex Sans Arabic, Readex Pro); the layout preloads by locale                                                                                              | A Latin UI family, plus an Arabic-capable fallback in the font stack for user text, loaded only when needed (`unicode-range`).                                                                                         |
| Locale-aware code | `Intl.DisplayNames` for countries, `Intl.Collator` for sorting                                                                                                                                      | Fix to `'en'`.                                                                                                                                                                                                         |
| Emails            | `mail/templates.ts`: bilingual plain text, Arabic first                                                                                                                                             | English-only templates (REC-006).                                                                                                                                                                                      |
| API               | Returns stable error codes; no language logic                                                                                                                                                       | No change. The web maps codes to English sentences.                                                                                                                                                                    |
| Contracts tests   | Use Arabic display names as valid input                                                                                                                                                             | **Keep.** User content stays any language.                                                                                                                                                                             |
| End-to-end tests  | `auth.spec.ts` asserts `lang="ar"`/`dir="rtl"`; `clans.spec.ts` asserts `dir="ltr"` on `/en/clans`                                                                                                  | Rewrite in step 1 to assert `lang="en"` and `dir="ltr"` on `/`. Add a bidi test with an Arabic display name.                                                                                                           |
| Design branches   | `design/*` preview routes include Arabic variants                                                                                                                                                   | Never merged; no action.                                                                                                                                                                                               |

**Why two steps:**

- Step 1 is small: config, one deleted file, tests. It makes the product English-only at once.
- Step 2 removes the library while each screen is touched anyway for the design rollout. That avoids a 45-file change with no design benefit.
- **Rollback:** each step is its own merge, with all existing tests green.

- **Base:** the approved architecture (`docs/architecture.md`): a modular monolith, NestJS and Next.js, PostgreSQL and Redis, with Zod contracts shared between them.
- **This doc extends it.** It replaces nothing.
- **Items marked (recommendation) need approval** (doc H).

## 1. Domain boundaries

Ten domains, each one or more NestJS modules. A module owns its tables. Other modules call its service, never its tables (`CLAUDE.md`).

| Domain                | Modules                                                               | Owns                                                                                                       |
| --------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Identity and access   | `identity`, `access`, `mfa` (new)                                     | users, sessions, tokens, platform roles, MFA factors                                                       |
| Audit                 | `audit`                                                               | the audit log (append-only)                                                                                |
| Players               | `players`, `verification` (new)                                       | profiles, Game ID verification requests                                                                    |
| Clans                 | `clans`                                                               | clans, applications, memberships, invitations, requests, announcements                                     |
| Competition           | `organizers`, `competitions`, `registration`, `fixtures`, `standings` | organizers, competitions, rule versions, stages, entries, rosters, lineups, fixtures, standings            |
| Match                 | `matches`, `results`, `evidence`, `disputes`                          | matches, games, check-ins, schedule, submissions, official results, evidence, disputes, decisions, appeals |
| Communication         | `realtime`, `chat`, `notifications`, `mail`                           | the gateway, channels, messages, notifications, email                                                      |
| Ratings and honours   | `ratings`, `achievements`                                             | the rating ledger, ratings, seasons, achievements                                                          |
| Community and content | `community`, `content`                                                | follows, feed, editorial articles                                                                          |
| Broadcast             | `broadcast`                                                           | broadcast sessions, provider links, overlay tokens, operator grants                                        |
| Platform              | `jobs`, `media`, `storage`, `flags`, `health`                         | the job runner, uploads, the object store, feature flags                                                   |

**How the domains talk:**

- **Synchronous:** direct service calls inside the same transaction. For example, `results` calls `matches.lockForFinalize(tx)`.
- **Asynchronous:** a job enqueued in the same transaction (§5). For example, after finalization:
  - `fixtures.advance(match)`
  - `standings.recompute(stage)`
  - `ratings.enqueue(game)`
  - `notifications.send(...)`
- **Live updates:** `realtime.publish(channel, event)` after commit, carried by Redis pub/sub.
- **A rule:** no module listens to another module's database changes. Every cross-domain effect is an explicit call or a named job.

## 2. Database design

- **Base:** PostgreSQL 16. The 12 existing tables stay.
- **New tables by domain.** Unique keys are underlined in words. Every table has `id uuid`, `created_at` and, where it changes, `updated_at`.

**Access**

- `role_grants`
  - Columns: user, role, `scope_type` (platform, competition or broadcast), `scope_id`, `granted_by`, `revoked_at`.
  - Replaces nothing. `user_roles` stays for platform roles, and the new table covers scoped roles.
  - Unique on (user, role, scope) where `revoked_at` is null.
- `mfa_factors`: TOTP secret, encrypted with a key from the secret store.
- `mfa_recovery_codes`: hashed.
- `platform_owner`: a single-row table that enforces exactly one owner.

**Players**

- `game_id_verifications`: player, `game_id` as submitted, status, evidence, reviewer, reason, `decided_at`.

**Clans**

- `clan_announcements`.
- `clans.disbanded_at`.

**Organizers**

- `organizer_applications`: mirrors clan applications.
- `organizers`: user, verified and revoked times.

**Competitions**

- `competitions`: organizer, slug (unique), status, home time zone, visibility, entry kind (player or clan), `current_rule_version_id`.
- `competition_rule_versions`: competition, version (unique per competition), rules as JSON validated by a Zod schema, `approved_by`, `effective_at`.
- `competition_staff`: a view over `role_grants` where `scope_type` is competition.
- `stages`: competition, order, format (single elimination, round robin, groups then knockout, and later double elimination and Swiss), settings.
- `stage_groups`.
- `entries`: competition, kind, player or clan (exactly one, enforced by a check), status (registered, waitlisted, checked in, withdrawn, disqualified), seed. Unique on (competition, player) and on (competition, clan).
- `entry_rosters`: entry, player, role (starter or substitute), `locked_at`. Unique on (competition, player) across entries, so a player cannot be on two rosters.
- `roster_snapshots`: an immutable copy taken at the lock: entry, a JSON list of players, the clan name, TAG and logo media as they were.
- `lineups`: encounter, entry, slots as JSON, `submitted_at`, `revealed_at`. Hidden until both are submitted or the deadline passes.

**Matches**

- `fixtures`: stage, group, round, bracket position, the entries for side A and side B (null until a feeder decides), feeder fixtures.
- `matches`: the encounter.
  - Columns: fixture, competition (denormalized for locks and queries), kind (solo or clan encounter), status, `scheduled_at`, the check-in window, the host side, `rule_version_id`, `broadcast_enabled`.
  - Unique on fixture.
- `match_games`: the individual game.
  - Columns: match, game number, `is_decider`, the player on side A and side B (for clan games), status, host.
  - Unique on (match, game number).
- `check_ins`: match, entry or player, time. Unique per side.
- `schedule_proposals`: match, `proposed_by`, time, status.
- `room_codes`: game, code encrypted at rest, `set_by`. Separate from the game row, so the code is never selected by accident.

**Results**

- `result_submissions`: the claims.
  - Columns: game, `submitted_by_side`, `submitted_by_user`, `score_a`, `score_b` (normalized to side A first), notes, technical issue flag, `client_request_id`, `supersedes_id`.
  - Unique on (game, side, `client_request_id`).
  - Only one active claim per side. A new claim replaces the old one only before the other side acts, and is a new row.
- `result_confirmations`: game, side, action (confirm or reject), user, time.
- `official_results`: game or match, `score_a`, `score_b`, winner side or draw, source (agreement, official decision, forfeit by decision), `decision_id`, `superseded_by`.
  - Unique on game where `superseded_by` is null, so a game has exactly one live official result.

**Evidence**

- `evidence`: owner game or dispute, `uploaded_by`, kind, storage key, SHA-256 (unique per object), size, MIME type checked from the bytes, the original filename, status (quarantine, clean, rejected), `revision_of`.
- There is no update or delete path. Permissions are revoked at the database level for the app role (recommendation).

**Disputes**

- `disputes`: case number (unique, readable, for example D-2026-000123), game or match, type, priority, status, `assigned_official_id`, deadline, `opened_by` (system or user).
- `dispute_events`: an append-only timeline.
- `dispute_decisions`: dispute, outcome (confirm result, replay, forfeit, void), resulting score, reasons (required, non-empty check), rule references, `decided_by`. Unique per dispute while it is live.
- `appeals`: decision, `filed_by`, reasons, status, reviewer (must differ from the original decider, enforced by a check plus policy), outcome.
- `conflict_links`: optional, for declared conflicts such as a referee who belongs to a clan.

**Communication**

- `channels`: kind, resource type and ID (unique per kind and resource), settings (slow mode, read-only).
- `channel_members`: for kinds with membership (DM, dispute, match). Clan and competition membership is resolved from the resource.
- `messages`: channel, author, body, `reply_to`, `client_msg_id` (unique per author), `created_at`, `edited_at`, `deleted_at` (not allowed on match and dispute channels).
  - Indexed on (channel, id) for cursor paging.
  - Partitioned by month (recommendation, when the table grows large).
- `message_reactions`, `message_reports`, `user_blocks`, `read_cursors`.
- `notifications`: user, kind, payload, `dedupe_key` (unique per user), `read_at`, delivery states per channel.
- `notification_preferences`.

**Ratings and honours**

- `rating_periods`.
- `rating_ledger`: game or encounter, subject (player or clan), kind (normal, reversal), rating and RD before and after, volatility, period. Unique on (rated item, subject, kind).
- `ratings`: the current value per subject and ladder. Derived from the ledger, so it can always be rebuilt.
- `seasons`, `season_standings`, `achievements`, `user_achievements`.

**Community and content**

- `follows`, `feed_items` (fact events only), `articles` with versions per language.

**Broadcast**

- `broadcast_sessions`: match (optional), provider, `provider_ref`, status, `scheduled_at`, delay seconds, featured, visibility, `chat_enabled`.
- `broadcast_assignments`: operators and commentators.
- `overlay_tokens`: session, overlay kind, token hash, `revoked_at`.
- `broadcast_events`.

**Prizes:** `prizes`, `prize_allocations`, `prize_distribution_records`.

**Platform**

- `feature_flags`.
- pg-boss's own schema (`pgboss.*`).

**Lock order** (extends Phase 2's clan → player → invitation):

1. competition
2. stage
3. fixture
4. match
5. match game
6. submissions and evidence
7. dispute
8. entry and standings rows
9. rating rows

Every finalization starts with `SELECT … FOR UPDATE` on the match, then re-checks status inside the transaction.

**Migrations:**

- Forward-only, generated by Drizzle and reviewed by hand.
- Anything Drizzle cannot express (partial uniques, checks, revoked privileges) is edited into the SQL.
- Breaking changes go expand → backfill → contract, over two releases.

## 3. API design

- **Style:** REST under `/api`, with JSON.
- **Errors:** RFC 9457 with stable `ErrorCode`s from `@efp/contracts`.
- **Bodies:** strict Zod schemas via `ZodPipe`.
- **Resource-oriented paths:**
  - `/competitions/:slug`
  - `/competitions/:slug/entries`
  - `/matches/:id`
  - `/matches/:id/games/:n/submissions`
  - `/disputes/:caseNo`
  - `/disputes/:caseNo/decision`
  - `/broadcasts/:id`
- **Commands as sub-resources** (`POST /matches/:id/check-in`, `POST /disputes/:no/assign`), matching the existing clans style.
- **Idempotency:** every state-changing POST in the match, result, dispute and admin domains accepts an `Idempotency-Key` header, or `clientRequestId` in the body. A replay returns the first response. Keys are kept 24 h in Redis, plus database uniqueness where an effect must never repeat.
- **Concurrency:** decision endpoints take `expectedVersion`. A stale version gets `409 STATE_CONFLICT` with the current state (S22).
- **Paging:** cursor-based (`?after=`), never offset, on lists that can grow.
- **Time:** ISO 8601 UTC on the wire. The client formats it.
- **Authentication:** cookie today, plus a bearer token for the native app later (the same session table).
- **Authorization:** platform permissions through `@RequirePermissions`. Scoped checks go in each module's policy and are re-checked inside the transaction.
- **Visibility:** the server shapes every response by role. Spectator views never include room codes, private chat, evidence URLs or unconfirmed claims.

## 4. Real-time communication

- **Gateway:** a `realtime` module inside the API, using `@nestjs/websockets` over a plain WebSocket.
  - Authenticated at the handshake from the session cookie (same origin) or a bearer token.
  - The session is checked again periodically (every 5 min) and closed on revocation.
- **Protocol:** small JSON frames.
  - `join` (channel and `lastSeenId`) → server replies with what was missed, from Postgres.
  - `send` (`clientMsgId`, body) → `ack` with the stored ID.
  - Server events: `message`, `presence`, `typing`, `notification`, `room.state` (status changes for match rooms and disputes).
- **Authorization:** a `ChannelPolicy` resolves access from the resource (clan membership, competition staff, match participant, dispute member) on every join and every send.
  - On a membership change, `realtime.revoke(user, channel)` closes the live subscription at once (S14).
- **Fan-out:** a Redis pub/sub adapter between instances. Clients get only the channels they have open.
- **Limits:**
  - Per-user and per-IP send rates.
  - Slow mode per channel.
  - Typing and presence events throttled.
  - A cap on open channels per socket.
  - Backpressure: slow clients are dropped once their buffer passes its limit, and they reconnect and catch up.
- **Library (recommendation):** the `ws` adapter, not socket.io. It is smaller, and a Flutter client speaks it natively.

## 5. Background jobs

- **Runner (recommendation, O-45):** pg-boss in PostgreSQL. A worker process uses the same code base (`main.worker.ts`) and the same modules.
- **Outbox:** jobs are inserted in the business transaction through the same `tx`, so they exist only when the change committed.
- **Rules for every job:**
  - It has a deterministic singleton key, for example `advance:{matchId}`.
  - Its handler is idempotent and protected by database uniqueness (S10).
  - Retries with exponential backoff, then dead-letter.
  - Failed jobs show on the admin job dashboard with a replay button that needs a permission and a reason.
- **Scheduled jobs:**
  - Check-in open and close.
  - Reminders: T-24 h, T-1 h, T-15 min, in each user's time zone and quiet hours, except critical ones.
  - Confirmation deadline escalation.
  - Dispute deadline escalation.
  - Waiting-list promotion.
  - Daily rating period.
  - Nightly reconciliation (report only).
  - Orphaned upload cleanup.
  - Evidence and chat retention.
  - Session cleanup.
- **The clock:** jobs use the injected `Clock`. Tests run deadlines with a fake clock.

## 6. Streaming

Video never passes through our servers.

- **`BroadcastProvider` port** with these methods:
  - `link(ref)`
  - `getStatus(ref)` (maps the provider's states onto ours)
  - `getViewerCount(ref)` (returns `null` when unknown)
  - `embedUrl(ref)`
  - `verifyWebhook(req)`
- **Stage 1 adapter:** YouTube Data API (the live broadcast lifecycle, concurrent viewers), checked every 30 s by a job while a session is live. Twitch is optional.
- **Stage 2 adapters** (Cloudflare Stream, Mux or IVS): only after KONAMI's written permission. They use webhooks.
- **Overlays:** Next.js routes under `/overlay/:kind?t=token`. The token is checked server-side and is read-only. Overlays read official results and provisional manual scores over a read-only WebSocket channel.
- **Separation:**
  - Broadcast sessions store a `match_id` but never write to match tables.
  - The match never reads broadcast state (principle 9).

## 7. Storage

- **`Storage` port** (exists) with drivers:
  - `local` for development and tests.
  - `s3` for R2 or any S3-compatible store (recommendation, O-46).
- **Buckets:**
  - `public-media`: avatars and logos (re-encoded), served through the CDN.
  - `private-evidence`: originals, Game ID proofs.
  - `quarantine`: the upload landing area.
- **Upload flow for evidence:**
  1. The client asks for a presigned upload URL with size and type limits.
  2. The client uploads to `quarantine`.
  3. A job checks the real type from the bytes, scans it (ClamAV, O-47), hashes it, and copies it to `private-evidence`.
  4. The evidence row is marked clean. Only then does it count as "mandatory evidence present".
- **Access:** signed GET URLs valid for 5 minutes, issued only after a policy check. They are never logged and never cached publicly.
- **Previews:** the media pipeline makes a re-encoded preview for display. The original is never modified.

## 8. Security

**What exists stays:** `docs/architecture.md`, Security model.

**Additions:**

- **MFA:** TOTP required for owner, admin, dispute team, organizers and staff. Step-up within 10 minutes before the actions marked in doc E.
- **Policies inside transactions** for every scoped action. IDOR is prevented by always loading resources through the caller's scope.
- **Conflict-of-interest rule** for officials: not a member of either clan, not a roster player, and not an entry's player in that match.
- **Log redaction:** pino with a redaction list (passwords, tokens, cookies, `Authorization` headers, room codes, stream keys, signed URLs, MFA secrets). A test feeds known secrets through every log path and checks the output (S24).
- **Encryption at rest:** room codes and MFA secrets are encrypted at the application level, with a key from the secret store.
- **Rate limits** extended to chat, submissions, uploads, reports and search.
- **Content Security Policy** for the web: no inline scripts. YouTube embed and CDN in the frame and image sources.
- **Dependencies:** audited in CI (`pnpm audit`, at high severity).

## 9. Deployment

- **Processes:** web (Next.js), api (NestJS HTTP and WebSocket), worker (pg-boss handlers). They build from one image per app.
- **Year-1 shape:** one or two api instances, one worker, one web instance, managed Postgres with point-in-time recovery, managed Redis, R2, a CDN, an email provider and an error tracker.
- **Hosting:** a managed platform at first (recommendation, O-46).
- **Environments:**
  - dev (compose).
  - staging (production settings, synthetic data only, never production data).
  - production.
- **Pipeline:** CI on every push → automatic staging deploy from `main` → manual production promotion by the owner.
  - Migrations run before the new version starts.
  - Expand-and-contract keeps rollback safe.
  - Per the rule: never deploy or merge without the owner's explicit authorization.
- **Backups:** managed point-in-time recovery plus a daily logical dump to a separate bucket. A restore drill every month.
- **Runbooks:** the pilot set before the pilot (Phase 7), the full set from the spec's Part 09 in Phase 11.

## 10. Architecture challenge

The question for each area: does the current choice still fit the full vision? The answer is yes everywhere, with targeted fixes. **No major architectural change is recommended.**

| Area              | Today / planned                             | Problem as we grow                                                         | Recommendation                                                                                                                                                 |
| ----------------- | ------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend          | Next.js 16 App Router, React 19, Tailwind 4 | Heavy client bundles on low-end Android; real-time pages need client state | Server components by default; client islands only for the room, chat and live pages. A JS budget enforced in CI (REC-039). PWA shell and push (REC-034).       |
| Backend           | NestJS modular monolith                     | Module boundaries erode as features pile up                                | Keep the rule that a module owns its tables. Add a lint rule banning cross-module table imports. One worker process.                                           |
| Module boundaries | 10 domains (§1)                             | `matches`, `results`, `disputes` and `evidence` are tightly coupled        | Keep them as separate modules in one "match" domain with a narrow service API. The lock order is documented (§2).                                              |
| Database          | PostgreSQL 16, Drizzle                      | Chat messages are the largest table; audit grows forever                   | Monthly partitions for messages when needed. Audit archived by year. Read replica only if p95 reads suffer (not year 1).                                       |
| Authentication    | Cookie sessions, Argon2id                   | Native app; account takeover of staff                                      | Bearer transport later (O-29). MFA (3A). Passkeys later (REC-016).                                                                                             |
| Authorization     | Code permissions plus module policies       | Scoped roles multiply                                                      | `role_grants` (§2) plus a permission matrix test sweep (Phase 11)                                                                                              |
| Real-time         | WS gateway in the API, Redis pub/sub        | Fan-out in global chat                                                     | Clients receive only open channels; slow mode; if global chat outgrows one instance, split the gateway into its own **process** (same code), not a new service |
| Jobs              | pg-boss (rec.)                              | Job volume past ~1M a day                                                  | Revisit BullMQ only then. Idempotent handlers make a switch safe.                                                                                              |
| Object storage    | Local disk today; R2 or S3 (rec.)           | Multi-instance needs shared storage                                        | The S3 driver behind the existing port (3A)                                                                                                                    |
| Evidence          | Private originals, hash, revisions (rec.)   | Storage cost with retention                                                | Retention rule (O-23); perceptual hashes (REC-051); thumbnails for review                                                                                      |
| Streaming         | Provider port; YouTube first                | Provider lock-in                                                           | The port keeps providers swappable (F §4)                                                                                                                      |
| Caching           | None yet                                    | Public bracket and standings reads                                         | Next.js revalidation on finalization (REC-092). A Redis cache for hot standings only if measured.                                                              |
| Search            | None yet                                    | Arabic names; typos                                                        | Postgres full text plus `pg_trgm` with normalization (REC-091). No separate search engine at this size.                                                        |
| Notifications     | Record plus channels (rec.)                 | Push delivery failures; iOS limits                                         | Web Push with VAPID (free); retry through jobs; email fallback                                                                                                 |
| Observability     | Nest Logger only                            | Can't debug production                                                     | pino JSON with redaction, request IDs, error tracking on a free tier or self-hosted (REC-093), basic metrics                                                   |
| Security          | Strong baseline                             | Staff abuse; tampering                                                     | Hash-chained audit (REC-058); two-person rule (REC-053); dependency audit in CI                                                                                |
| Deployment        | None yet                                    | Cost and complexity                                                        | One image per app; staging only once approved (O-46); production at the pilot                                                                                  |
| Scalability       | Year 1: 1.5k concurrent                     | People, not servers, are the limit                                         | Measure in the pilot; scale by adding instances behind the existing Redis adapter                                                                              |
| Maintenance cost  | One engineer                                | Too many moving parts                                                      | No new infrastructure beyond Postgres, Redis and object storage. Every new dependency needs a written reason.                                                  |

**Decisions that could cause trouble later, and the guard against each:**

1. **Unversioned API before the Flutter app** → `/api/v1` now (REC-090).
2. **Cookie-only authentication assumed in the WebSocket protocol** → keep the protocol transport-neutral (§4).
3. **Rules JSON without a schema version** → version the Zod schema of the rules from day one.
4. **One owner account as the root of trust** → two-person rule (REC-053).
5. **Unbounded chat and audit tables** → partition and archive plans (above).
