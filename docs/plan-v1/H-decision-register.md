# H. Decision register

- **Numbering:** `O-n` matches open point _n_ in the master specification. Points 49 and later are new in this register.
- **What counts as approved:** a recommendation is **not** a decision until the owner approves it. Each item's status says which one it is.
- **Statuses:** ✅ approved · 🆕 required by the directive · 💡 recommendation (not approved) · ❓ needs the owner · ⏸ deferred · 🌐 external.

## 1. Previously approved decisions ✅

| ID    | Decision                                                                                                                                    | Source                              |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| AP-1  | Modular monolith with NestJS, Next.js, PostgreSQL, Redis, TypeScript, and shared Zod contracts                                              | Architecture Proposal v1.0 (21 Nov) |
| AP-2  | Web first. The API serves a future Flutter app without change.                                                                              | same                                |
| AP-3  | Login by email or username with a password. Email is required and verified. No OAuth at launch.                                             | same                                |
| AP-4  | One player profile per account. One clan per player at a time.                                                                              | same                                |
| AP-5  | Clan creation and organizer status go through admin-reviewed applications                                                                   | same                                |
| AP-6  | Tournaments and leagues share one competition / stage / entry / match model. An entry is a player or a clan.                                | same                                |
| AP-7  | Clan matches: players per side set per competition. The winner has the most individual games won.                                           | same                                |
| AP-8  | A level encounter in a league or group stage is a draw (1 point each by default). A knockout needs a decider game, set by the clan leaders. | same, and Part 03                   |
| AP-9  | Arabic is the default (RTL), English second. No browser language detection.                                                                 | same                                |
| AP-10 | Drizzle with SQL migrations instead of Prisma. Real Postgres and Redis in tests. HIBP optional.                                             | Phase 1 deviation, accepted         |
| AP-11 | Cookie sessions (`__Host-`, hashed, 7-day idle and 30-day absolute), Argon2id, SameSite plus an Origin check                                | Phase 1                             |
| AP-12 | Game ID is never self-verified. It is unique on its normalized form.                                                                        | Phase 2                             |
| AP-13 | Name and TAG are fixed after approval. Cap of 50 members. Roles leader / co-leader / member. The leader transfers before leaving.           | Phase 2                             |
| AP-14 | Clan identity is the uploaded logo, name and TAG only. No per-clan colours.                                                                 | owner, 15 Dec                       |
| AP-15 | Not a federation or sanctions system                                                                                                        | earlier owner decision              |
| AP-16 | Never deploy or merge without explicit authorization. Never work on `main` directly.                                                        | owner standing rule, Part 09        |
| AP-17 | Times stored in UTC, shown in the user's time zone (closes open point 17)                                                                   | Part 04                             |

## 2. Explicit new requirements 🆕

Everything in the master specification Parts 01–10. They are traced in this pack as follows:

| Part | Topic                                                 | Where it is covered                 |
| ---- | ----------------------------------------------------- | ----------------------------------- |
| 01   | Vision, scope, ground rules                           | B §1, A                             |
| 02   | Accounts, roles, profiles, clans                      | B §3.1–3.3, E                       |
| 03   | Competition engine                                    | B §3.4, C §2, D §1, G Phase 4       |
| 04   | Match Rooms                                           | B §3.5, D §2–3, F §2, G Phase 6     |
| 05   | Integrity (AC-1 to AC-28)                             | B §3.6 and §7, D §3–7, G Phases 6–7 |
| 06   | Real-time and notifications                           | B §3.7, C §4, G Phase 5             |
| 07   | Streaming                                             | B §3.9, C §6, D §8, G Phase 9       |
| 08   | Rankings, community, workspaces, admin, prizes        | B §3.8, E, F, G Phases 8 and 10     |
| 09   | Automation, security, database, scale, operations     | C, G Phases 3A and 11               |
| 10   | UX states, testing (S1–S24), deliverables, principles | B §4 and §7, F, G                   |

## 3. Technical recommendations 💡 (not approved)

| ID    | Recommendation                                                                                                                             | Why                                                      | Doc         |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | ----------- |
| TR-1  | pg-boss for jobs, enqueued in the business transaction (the outbox)                                                                        | Atomic with the change, no new infrastructure            | C §5 (O-45) |
| TR-2  | WebSocket gateway inside the API with the `ws` adapter and Redis pub/sub                                                                   | No separate service. A native Flutter client can use it. | C §4        |
| TR-3  | Messages in Postgres, cursor paging, monthly partitions later                                                                              | One source of truth. Recovery on reconnect.              | C §2, §4    |
| TR-4  | Cloudflare R2 with public, private and quarantine buckets, signed URLs valid 5 minutes                                                     | No egress fees. S3 API.                                  | C §7 (O-46) |
| TR-5  | ClamAV as a worker job                                                                                                                     | Free                                                     | C §7 (O-47) |
| TR-6  | pino logs with a redaction list, plus error tracking (Sentry or equivalent)                                                                | Part 09 observability, S24                               | C §8        |
| TR-7  | A refined match state set (9 states) and a game state set (7 states)                                                                       | No overlapping statuses                                  | D §2–3      |
| TR-8  | Separate `official_results` with one live row per game, plus app-role privileges with no update or delete on evidence and official results | Enforced by the database, not only by code               | C §2        |
| TR-9  | `Idempotency-Key` on state-changing match, result and admin POSTs. `expectedVersion` on decisions.                                         | S9, S19, S22                                             | C §3        |
| TR-10 | Scoped `role_grants` table next to `user_roles`                                                                                            | No breaking change to shipped roles                      | C §2        |
| TR-11 | Remap unused permissions: moderator → platform reviewer only                                                                               | Separation of duties                                     | E §1 (O-8)  |
| TR-12 | Glicko-2 with the Part 08 rules table                                                                                                      | Confidence-aware, handles inactivity                     | O-39        |
| TR-13 | Room codes and MFA secrets encrypted at the application level                                                                              | Least exposure                                           | C §8        |
| TR-14 | Arabic search normalization, and a confusables check for featured and verified names                                                       | Search quality, anti-impersonation                       | A §8        |
| TR-15 | Pilot after Phase 7, before ratings and community                                                                                          | Real feedback early, with a correction path              | G           |
| TR-16 | Phase 6 may split into 6a and 6b                                                                                                           | Size                                                     | G           |

## 4. Decisions requiring the owner's approval ❓

Ordered by the phase each one blocks. "Rec." is the recommendation.

### Blocks approval of the plan or Phase 3

| ID   | Question                                                                                                                                              | Rec.                           | Blocks        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------- |
| O-4  | **Approve this roadmap (doc G) and its order** (the scope and phasing question)                                                                       | as written                     | everything    |
| O-22 | Size of the Match Room release (real-time, jobs, notifications, evidence together)                                                                    | as in G: Phases 3A, 5, 6       | the plan      |
| O-1  | Is the dark v2 design the approved direction?                                                                                                         | Your feedback on the 6 screens | 3B and all UI |
| O-45 | pg-boss as a new dependency                                                                                                                           | approve                        | 3A            |
| O-46 | Hosting: a managed platform, or a VPS                                                                                                                 | managed at first               | 3A staging    |
| O-40 | MFA required for owner, admin, dispute team, organizers and staff; optional for players                                                               | approve                        | 3A            |
| O-11 | Owner role: one owner, not removable through the API                                                                                                  | approve                        | 3A            |
| O-8  | Moderator → "platform reviewer"; add community moderator and the dispute team                                                                         | approve                        | 3A            |
| O-47 | Malware scanning: ClamAV or a paid API                                                                                                                | ClamAV                         | late 3A       |
| O-49 | Source of truth: "Architecture Proposal v1.0" is missing from the project. Restore it, or make `docs/architecture.md` plus doc C the source of truth. | the latter                     | —             |

### Blocks Phase 4

| ID   | Question                                                      | Rec.                                                                                                                                                                                                                   |
| ---- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O-5  | Game ID verification: what proof, who reviews it              | a screenshot of the in-game profile that shows the Game ID, plus a one-time code from the platform placed wherever the game lets a player write text (the owner confirms where, O-18), reviewed by a platform reviewer |
| O-9  | Leaving a clan during a locked competition                    | may leave; cannot play for another clan in that competition                                                                                                                                                            |
| O-12 | Decider: always the two leaders? Fallback order?              | leader → co-leader → captain's named player                                                                                                                                                                            |
| O-13 | Captain                                                       | leader and co-leader, plus one named lineup captain per competition                                                                                                                                                    |
| O-14 | Pairing default                                               | slot to slot, with hidden lineups                                                                                                                                                                                      |
| O-15 | Critical rules list                                           | format, games and players per encounter, points and tie-breaks, eligibility, deciders, deadlines, dispute policy                                                                                                       |
| O-16 | First formats                                                 | single elimination, round robin, groups then knockout                                                                                                                                                                  |
| O-6  | Clan identity at match time                                   | roster snapshots store the name, TAG and logo as they were (C §2)                                                                                                                                                      |
| O-50 | Clan logo changes after approval                              | a light review queue; the old logo stays until approved                                                                                                                                                                |
| O-51 | Import existing community data (EFSC rosters, Tournex users)? | start empty; offer opt-in clan import later                                                                                                                                                                            |

### Blocks Phase 5

| ID   | Question                                                  | Rec.                                       |
| ---- | --------------------------------------------------------- | ------------------------------------------ |
| O-33 | Email provider and sending domain                         | owner picks; the brand domain first (O-52) |
| O-52 | Final product name and domain ("Dawrix" is a placeholder) | decide before email setup                  |
| O-29 | Bearer-token transport for the future app                 | design now, build with the app             |

### Blocks Phase 6

| ID         | Question                                                                 | Rec.                                                 |
| ---------- | ------------------------------------------------------------------------ | ---------------------------------------------------- |
| O-2        | Redesign the Match Centre as a Match Room, and add a dispute case screen | yes                                                  |
| O-18       | What eFootball offers for rooms (room ID and password?)                  | owner confirms the in-game flow                      |
| O-19       | Who hosts                                                                | the higher seed                                      |
| O-20       | What starts `in_play`                                                    | the code is shared, or the scheduled time plus grace |
| O-21       | No-show handling                                                         | opens a case; an official decides                    |
| O-24       | Mandatory evidence default                                               | one final-score screenshot from each side            |
| O-25       | Blind mode default                                                       | clan encounters and knockouts                        |
| O-26       | A rejection with no counter-claim                                        | opens a dispute at once                              |
| O-27 / O-3 | Discipline scope                                                         | inside one competition only; appealable              |
| O-28       | Higher-level reviewer                                                    | the platform dispute team                            |
| O-23       | Evidence retention                                                       | until archive, plus the appeal window, plus 90 days  |
| O-54       | Named dispute staff for testing and the pilot                            | owner names them                                     |

### Blocks Phases 7 and 8

| ID   | Question                                                             | Rec.                   |
| ---- | -------------------------------------------------------------------- | ---------------------- |
| O-48 | Terms, privacy, retention, deletion, rules texts (with legal advice) | before the pilot       |
| O-39 | Rating method and rules                                              | Glicko-2 as in Part 08 |
| O-10 | Reputation definition                                                | positive signals only  |
| O-53 | Success measures (B §1)                                              | approve or adjust      |

### Blocks Phases 9 and 10

| ID         | Question                                                                                 | Rec.                                                   |
| ---------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| O-34       | **KONAMI's written guidance** on tournaments, broadcasting, own infrastructure, sponsors | ask before Phase 9                                     |
| O-35       | Platform's YouTube channel                                                               | one official channel, owned by the owner               |
| O-36       | Broadcast consent                                                                        | in the competition rules                               |
| O-37       | Delay default                                                                            | 3 minutes for live competitive matches                 |
| O-38       | Operator equipment and staff                                                             | owner budget                                           |
| O-30       | Chat retention                                                                           | as in the spec, point 30                               |
| O-31 / O-7 | Global chat and DM moderators                                                            | a named team before launch                             |
| O-32       | Minimum age, DM defaults                                                                 | DMs off until a first official match; message requests |
| O-41       | Prizes                                                                                   | records only; non-cash first; legal advice             |
| O-42       | Highlights                                                                               | link to the official channel until KONAMI answers      |
| O-43       | Editorial content                                                                        | a later release; owner names the writers               |
| O-44       | Export fields                                                                            | minimum fields; every export logged                    |

## 5. Deferred features ⏸

- Double elimination, Swiss, seasons as a format, qualifier chains (the model supports them; built after the first formats).
- Web push and native push.
- Flutter app (the API is ready).
- Stage 2 streaming with a managed provider (after O-34).
- Sponsor overlays on gameplay (after O-34).
- On-platform replays and highlight clips.
- OCR or AI assistance for reviewers (AC-20: assist only).
- Entry fees, wallets, betting, any money movement: **excluded**, and it needs its own approval and legal review.
- Language-specific global channels beyond Arabic and English.
- Clan data import (O-51).
- External penetration test (budget).

## 6. External service dependencies 🌐

| Service                                                        | Needed for                       | Phase            | Notes                    |
| -------------------------------------------------------------- | -------------------------------- | ---------------- | ------------------------ |
| Hosting (managed platform or VPS)                              | staging, production              | 3A               | O-46                     |
| Managed PostgreSQL with point-in-time recovery                 | data                             | 3A               | —                        |
| Managed Redis                                                  | rate limits, real-time, cache    | 3A               | —                        |
| Object storage (R2 or S3-compatible)                           | uploads, evidence                | 3A               | TR-4                     |
| Error tracking (Sentry or equivalent)                          | operations                       | 3A               | free tier first          |
| Email provider with SPF and DKIM                               | notifications, auth              | 5                | O-33                     |
| CDN                                                            | static assets, public media      | 3A               | Cloudflare pairs with R2 |
| YouTube Data API, platform channel                             | Stage 1 broadcasting             | 9                | API quota, O-35          |
| Cloudflare Stream, Mux or Amazon IVS                           | Stage 2 broadcasting             | 9+               | only after O-34          |
| KONAMI (written guidance)                                      | broadcasting, prizes, highlights | before 9         | O-34, blocker            |
| Legal advice (data and consumer law in several Arab countries) | policies, prizes, age            | before the pilot | O-48                     |
| HIBP (optional)                                                | breached-password check          | built            | fails open               |
