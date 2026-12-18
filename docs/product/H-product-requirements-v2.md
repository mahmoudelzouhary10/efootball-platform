# H. Product requirements document — version 2

> **What changed from v1:**
>
> - The owner's **English-only** decision (post-master directive) is applied. It replaces every Arabic-first and RTL requirement.
> - Everything else in v1 stands.
> - New recommendations from the strategic review are **not** merged in. They are listed in §11 and in `decisions/recommendation-register.md`.
> - v1 stays at `claude/plan/B-product-requirements.md` as history.

**Sources:** the master specification, Parts 01–10 (`claude/master-specification.md`), and the decisions already approved (`docs/architecture.md`).

**How to read the IDs:**

- **FR-** is a functional requirement.
- **NFR-** is a non-functional requirement.
- **AC-** is a Part 05 acceptance criterion, kept word for word in the spec.
- **S-** is a Part 10 integrity scenario.
- Points marked **(proposal)** wait for approval in doc H.

## 1. Product vision

- **What it is:** the competitive home of eFootball Mobile. The interface is English-only and international by design. The first users come from the owner's Arabic-speaking community.
- **The whole journey happens inside it:** discovery, registration, scheduling, talking to the opponent, playing in eFootball, reporting, mutual confirmation, disputes, advancement, rankings, honours.
- **What it replaces:** WhatsApp groups, Discord and spreadsheets in competition operations.
- **What it never does:** pretends to see inside the game. There is no KONAMI API for results, statistics or accounts, and the platform never fabricates one.
- **The bar:** FACEIT, Battlefy, Challengermode, built around this community.

**Success measures (proposal):**

- More than 90% of official matches finalized without staff, meaning both sides agreed.
- Median time from match end to finalized result under 15 minutes.
- Dispute median resolution under 24 hours.
- No result ever changed without an audit record.
- No unresolved match ever affecting a bracket or rating. Measured by the reconciliation job.

## 2. User roles

One account per person, and one account can hold several roles. Scope is shown in brackets.

| Role                                    | Scope                 | Gets it by                                      |
| --------------------------------------- | --------------------- | ----------------------------------------------- |
| Visitor                                 | none                  | —                                               |
| Registered user                         | platform              | signing up and verifying email                  |
| Player                                  | platform              | creating a player profile                       |
| Clan member, co-leader, leader          | clan                  | membership (approved rules)                     |
| Lineup captain                          | clan × competition    | named by the leader (O-13, approved)            |
| Verified organizer                      | platform capability   | an organizer application approved by an admin   |
| Competition admin                       | competition           | appointed by that competition's organizer       |
| Referee                                 | competition           | appointed by the organizer or competition admin |
| Dispute moderator                       | competition           | appointed by the organizer or competition admin |
| Broadcast operator, commentator         | broadcast or platform | granted by the owner only                       |
| Community moderator                     | platform              | granted by the owner or an admin                |
| Platform reviewer (today's `moderator`) | platform              | granted by the owner or an admin                |
| Dispute team (higher-level reviewer)    | platform              | granted by the owner or an admin                |
| Platform admin                          | platform              | granted by the owner                            |
| Platform owner                          | platform              | exactly one. Cannot be removed through the API. |

## 3. Functional requirements

### 3.1 Accounts and identity (Part 02)

| ID      | Requirement                                                                                                      | Status                          |
| ------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| FR-ID-1 | Register, verify email, log in by email or username, log out, reset and change the password                      | built                           |
| FR-ID-2 | One account can hold several platform roles and scoped roles at once                                             | partly built (2 platform roles) |
| FR-ID-3 | Owner role: one account, cannot be revoked through the API, every grant audited                                  | new                             |
| FR-ID-4 | TOTP MFA required for privileged roles, with recovery codes. Step-up before sensitive actions (doc E marks them) | new (proposal)                  |
| FR-ID-5 | The same server session usable as a bearer token for a future native app                                         | design only (proposal)          |
| FR-ID-6 | Account deletion anonymizes the person and keeps official results                                                | new                             |
| FR-ID-7 | Personal data export on request                                                                                  | new (proposal)                  |

### 3.2 Player profiles (Part 02)

| ID      | Requirement                                                                                                                                                                               | Status                |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| FR-PL-1 | Username, display name, avatar, country, bio                                                                                                                                              | built                 |
| FR-PL-2 | Game ID unique on its normalized form, never self-verified                                                                                                                                | built                 |
| FR-PL-3 | Game ID verification by evidence: the player uploads proof, a platform reviewer approves or rejects with a reason, and the decision is audited. Changing the Game ID clears verification. | new (process: H, O-5) |
| FR-PL-4 | Current and past clans, from membership history                                                                                                                                           | data exists; UI new   |
| FR-PL-5 | Official match history, competition history, W-D-L and win %, from finalized games only                                                                                                   | new                   |
| FR-PL-6 | Rating, ranking, season record, achievements, trophies                                                                                                                                    | new                   |
| FR-PL-7 | Reputation from positive, checkable signals only (proposal: completion rate, results confirmed on time)                                                                                   | new (H, O-10)         |
| FR-PL-8 | Availability (days and hours) and privacy settings (who may DM; whether history is public)                                                                                                | new                   |

### 3.3 Clans (Part 02)

| ID      | Requirement                                                                                               | Status                          |
| ------- | --------------------------------------------------------------------------------------------------------- | ------------------------------- |
| FR-CL-1 | Application → admin review → approval. Name and TAG fixed after approval. Cap of 50. One clan per player. | built                           |
| FR-CL-2 | Invitations, join requests, roles, kick, leave, transfer leadership                                       | built                           |
| FR-CL-3 | Discovery and recruitment status ("recruiting": yes or no, with a short note)                             | discovery built; recruiting new |
| FR-CL-4 | Clan announcements and private clan chat. Access ends the moment a member leaves.                         | new                             |
| FR-CL-5 | Competition rosters, lineups per competition, substitutes, availability                                   | new                             |
| FR-CL-6 | Roster locks, transfer restrictions, roster snapshots. Leaving never rewrites history.                    | new                             |
| FR-CL-7 | Disband by the leader (with confirmation). History is kept and the clan page shows "disbanded".           | new                             |
| FR-CL-8 | Clan identity is the uploaded logo, name and TAG only. No per-clan colours.                               | rule                            |
| FR-CL-9 | Logo changes after approval are reviewed (proposal)                                                       | new (H, O-50)                   |

### 3.4 Organizers and competitions (Part 03)

| ID       | Requirement                                                                                                                                                                                                                                                                                                                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-CO-1  | Organizer application → admin review → verified organizer capability                                                                                                                                                                                                                                                                                                                                      |
| FR-CO-2  | Competition draft with name, description, artwork, format, rules, eligibility, registration window, limits, waiting list, check-in, seeding, schedule, home time zone, games per encounter, players per clan encounter, points and tie-breaks, roster and substitution rules, deadlines, no-show, disconnection, dispute and appeal policies, prize information, staff, visibility, broadcast eligibility |
| FR-CO-3  | One model for every format: competition → stage → entry → fixture → match → game. First release: single elimination, round robin, groups then knockout, for players and clans (proposal). Double elimination, Swiss and seasons later.                                                                                                                                                                    |
| FR-CO-4  | Rule versions. Critical rules change after registration opens only through a new version approved by an admin, and every entry is notified.                                                                                                                                                                                                                                                               |
| FR-CO-5  | Lifecycle state machine (doc D, §1). Every transition is checked on the server. Pause and cancel need authorization.                                                                                                                                                                                                                                                                                      |
| FR-CO-6  | Registration for players and clans: eligibility, duplicate prevention, capacity, waiting list with automatic promotion, withdrawal                                                                                                                                                                                                                                                                        |
| FR-CO-7  | Check-in for each entry, with a deadline                                                                                                                                                                                                                                                                                                                                                                  |
| FR-CO-8  | Seeding (manual, by rating, or random), group allocation, and automatic generation of fixtures and brackets                                                                                                                                                                                                                                                                                               |
| FR-CO-9  | Standings and brackets computed from finalized results only                                                                                                                                                                                                                                                                                                                                               |
| FR-CO-10 | Staff assignment per competition, with roles from doc E                                                                                                                                                                                                                                                                                                                                                   |
| FR-CO-11 | Clan encounters: hidden lineups revealed to both sides at once, pairing (default: slot to slot), substitutions, a deadline for lineups, one room per game plus one for the encounter, a decider for knockouts led by the clan leaders (H, O-12)                                                                                                                                                           |
| FR-CO-12 | A level encounter in a league or group stage is a draw worth 1 point by default. A knockout needs a decider.                                                                                                                                                                                                                                                                                              |

### 3.5 Match Rooms (Part 04)

| ID      | Requirement                                                                                                                                                                                                |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-MR-1 | A room is created automatically for every official match, and for every game inside a clan encounter                                                                                                       |
| FR-MR-2 | The room shows identity, schedule and countdown, rules, the assigned official, readiness, check-in, chat, room code, submissions, evidence, help, status, timeline, and video only when broadcasting is on |
| FR-MR-3 | A next-action panel shows each participant one obvious next step                                                                                                                                           |
| FR-MR-4 | Scheduling: fixed times, flexible windows, proposal and counter-proposal, mutual confirmation, reschedules and extensions approved by staff, reminders                                                     |
| FR-MR-5 | The host types the room code, which is visible only to that match's participants and officials. Copy button. The code is never logged and never shown to spectators.                                       |
| FR-MR-6 | Times are stored in UTC and shown in the user's time zone, with the competition's zone beside them                                                                                                         |
| FR-MR-7 | Report a technical issue, ask for help, report a no-show. Each opens a case for staff. None of them decides a result.                                                                                      |

### 3.6 Results, evidence and disputes (Part 05)

**AC-1 to AC-28 apply in full.** The spec keeps them word for word, and every one has an integration test. In summary:

- **Claims, not results:** each side's submission is a claim. Claims are normalized to one canonical score, and the winner is derived from the score.
- **Automatic finalization** only under the five conditions of AC-8. Blind mode is available.
- **Any contradiction** opens a dispute in one transaction: freeze, block advancement, block stats, keep both claims and the evidence, open a dispute chat, assign an official, notify everyone.
- **Silence** is never agreement, and a timeout never awards a win.
- **Evidence:** originals kept, hashed, never overwritten. A correction is a new revision.
- **Disputes:** case ID, assigned official with no conflict of interest, decision with written reasons and rule references, escalation, appeal.
- **A correction after an appeal** reconciles standings, ratings, statistics and the bracket. History is never overwritten.
- **Finalization** is atomic, idempotent and safe under concurrency.

### 3.7 Communication and notifications (Part 06)

| ID      | Requirement                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| FR-RT-1 | Authenticated WebSocket. Access checked per channel on join and on every send. Knowing a channel ID grants nothing.                                                                  |
| FR-RT-2 | Channels: global, direct message, clan, competition (and announcement-only), match, dispute, broadcast spectator                                                                     |
| FR-RT-3 | Messages persist. Missed messages are recovered by cursor on reconnect. Client message IDs prevent duplicates. Delivery acknowledgements.                                            |
| FR-RT-4 | Match and dispute chats are append-only, kept as evidence, and never visible to spectators                                                                                           |
| FR-RT-5 | Global chat: replies, mentions, reactions, presence, unread counts, reports, blocking, moderator tools, pinned messages, slow mode, spam and rate limits, optional language channels |
| FR-RT-6 | DMs: message requests between strangers, history, read status, blocking, reporting, privacy settings, limited attachments                                                            |
| FR-NT-1 | One notification record per event, delivered in-app, in real time and by email. Web push and native push later.                                                                      |
| FR-NT-2 | Triggers from Part 06. Preferences, unread counts, deep links, deduplication, delivery tracking, quiet hours. Critical deadlines always stay visible in the platform.                |

### 3.8 Rankings, community, organizer workspace, administration, prizes (Part 08)

| ID      | Requirement                                                                                                                                                                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-RK-1 | Player and clan ladders: global, by country, by season. Standings inside a competition are kept separate.                                                                                                                                                                  |
| FR-RK-2 | Glicko-2 with the rules in the spec's Part 08 table (proposal, H, O-39). An append-only ledger with a unique key per rated game, player and kind.                                                                                                                          |
| FR-RK-3 | Only eligible, finalized games are rated. Forfeits are not rated. Anti-farming: within 30 days only the first 3 games between the same two players count for rating. Collusion is flagged for review, never punished automatically.                                        |
| FR-CM-1 | Follow players and clans. An activity feed of facts only: results, joins, honours. Recruitment posts. Featured players and clans.                                                                                                                                          |
| FR-CM-2 | News and editorial content with a draft → review → publish flow, in English (later release)                                                                                                                                                                                |
| FR-CM-3 | Popularity, such as followers, is never mixed into skill                                                                                                                                                                                                                   |
| FR-OW-1 | The organizer workspace opens on a task list: overdue matches, missing check-ins, unconfirmed results, open and unassigned disputes, upcoming rounds, broadcast requests                                                                                                   |
| FR-OW-2 | Participants, approvals, waiting list, roster checks, draw, schedule, monitoring, announcements, standings, exports (minimum fields, every export logged), analytics, prize tracking, completion                                                                           |
| FR-AD-1 | Owner administration: users and roles; organizer, Game ID and clan verification; competition oversight; disputes, escalations and appeals; broadcasts; homepage features; global announcements; moderation; feature flags; configuration; audit; job and health monitoring |
| FR-AD-2 | Every sensitive action needs a permission, a written reason, an audit record and, where marked, step-up MFA                                                                                                                                                                |
| FR-PZ-1 | Prize records only: pool, allocation, eligible winners, claims, distribution records. Held while a related dispute is open. Each step confirmed by an admin. No money moves through the platform.                                                                          |

### 3.9 Broadcasting (Part 07)

| ID      | Requirement                                                                                                                                                                                           |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-BC-1 | Only the owner, or someone the owner delegates to, enables broadcasting on a match. No match is streamed automatically.                                                                               |
| FR-BC-2 | Broadcast sessions follow their own state machine (doc D, §8), separate from the match status                                                                                                         |
| FR-BC-3 | Stage 1: the platform's own YouTube channel (or Twitch), embedded. Real status and viewer counts come from the provider API, and nothing is shown when the provider gives nothing.                    |
| FR-BC-4 | Broadcast Center: featured live broadcasts, upcoming broadcasts, schedule, player, replays, match info with the official score, commentators, spectator chat                                          |
| FR-BC-5 | Control room: match selection, source, schedule, commentators, connection status, preview, scoreboard, overlays, chat moderation, emergency stop, activity log. Manual scores are marked provisional. |
| FR-BC-6 | OBS overlay pages, each with its own revocable token. They never expose keys, room codes or private chat.                                                                                             |
| FR-BC-7 | Configurable delay. A broadcast interruption never touches a result.                                                                                                                                  |

## 4. Non-functional requirements

| ID                               | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NFR-1 Security                   | Everything in Part 09's threat list. Server validation backed by database constraints. Authentication by default. Permission and policy checks inside the transaction. Secrets never in git or logs (a redaction list covers passwords, tokens, stream keys, room codes and signed URLs).                                                                                                                                                                                                             |
| NFR-2 Integrity                  | Principles 1–4 and 9–10. AC-1 to AC-28. S1 to S24.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| NFR-3 Performance                | Web: Lighthouse mobile ≥ 90 performance and 100 accessibility on public pages, enforced in CI. API: p95 under 300 ms for reads and under 600 ms for writes at the year-1 load. Chat: delivered to online members within 1 s at p95.                                                                                                                                                                                                                                                                   |
| NFR-4 Capacity (year 1, assumed) | 1,500 concurrent users, 300 simultaneous matches, global chat at 20 messages a second at peak (Part 09 table). The load test runs at 2× these figures.                                                                                                                                                                                                                                                                                                                                                |
| NFR-5 Availability               | 99.5% monthly at first. Tournament nights are announced to operations ahead of time.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| NFR-6 Recovery                   | Point-in-time recovery. RPO ≤ 5 minutes, RTO ≤ 2 hours. A restore test every month.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| NFR-7 Accessibility              | WCAG 2.2 AA. Full keyboard use. Visible focus. Screen-reader names. Reduced motion respected. Status never shown by colour alone.                                                                                                                                                                                                                                                                                                                                                                     |
| NFR-8 Language                   | **English only, LTR, everywhere:** UI, system messages, notifications, emails, errors, validation, help, rules, legal pages, onboarding. No language selector, no translation catalogues, no multilingual infrastructure. **User content in any language:** display names, clan names, bios and chat may be in any script. That text is isolated for bidi (`dir="auto"`, `<bdi>`), rendered with an Arabic-capable fallback font, and searchable with Arabic normalization. Usernames stay A–Z 0–9 _. |
| NFR-9 Mobile                     | Every flow can be finished on a 360px-wide phone. Tap targets 44px. Room code and chat reachable with one thumb.                                                                                                                                                                                                                                                                                                                                                                                      |
| NFR-10 UI states                 | Every screen handles loading, empty, error, permission denied, disconnected, expired deadline, pending confirmation, dispute and success (doc F lists them per page).                                                                                                                                                                                                                                                                                                                                 |
| NFR-11 Honest UI                 | No decorative controls. No fake data. Fixtures exist only in tests and in the design preview, which is never on `main` or in production. Seed scripts refuse to run when `NODE_ENV=production`.                                                                                                                                                                                                                                                                                                       |
| NFR-12 Observability             | JSON logs with a request ID, error tracking, metrics (latency, WebSocket connections, queue depth, failed jobs), health checks, job dashboard                                                                                                                                                                                                                                                                                                                                                         |
| NFR-13 Maintainability           | Modules own their tables. Shared Zod contracts. Shipped error codes are never renamed. Migrations are forward-only (expand, then contract).                                                                                                                                                                                                                                                                                                                                                           |
| NFR-14 Compatibility             | The API serves a future Flutter app without change (bearer transport, FR-ID-5)                                                                                                                                                                                                                                                                                                                                                                                                                        |
| NFR-15 Privacy                   | Minimum data, retention rules (H, O-23 and O-30), deletion by anonymization, minimal export fields, an age floor (H, O-32)                                                                                                                                                                                                                                                                                                                                                                            |

## 5. User journeys

1. **Solo player, 1v1 tournament.**
   1. Finds the tournament.
   2. Registers (eligibility is checked).
   3. Checks in.
   4. Gets the "match ready" notification and opens the Match Room.
   5. Agrees the time in chat.
   6. The host shares the room code, and both play in eFootball.
   7. Each player submits the score and a screenshot.
   8. The claims match, and the result is finalized automatically.
   9. The bracket advances, and the rating updates in the next daily period.
2. **Contradiction.** As in journey 1, but the claims differ.
   1. A dispute opens automatically.
   2. A dispute chat opens with both players and the assigned referee.
   3. The referee asks for a recording.
   4. The referee decides, with reasons and rule references.
   5. The result is finalized, and the other side may appeal within the window.
3. **Clan captain, clan encounter.**
   1. Submits a hidden lineup before the deadline.
   2. Both lineups are revealed at the same moment.
   3. Five game rooms open.
   4. Each game is confirmed or disputed on its own.
   5. The encounter is finalized when every game it needs is finalized.
   6. In a knockout, a level encounter triggers the decider set by the leaders' rule.
4. **Organizer.**
   1. Applies and is approved.
   2. Creates a competition from a template.
   3. Appoints a referee and a dispute moderator.
   4. Opens registration and approves clans.
   5. Runs the draw.
   6. Watches the task list: overdue matches, open disputes.
   7. Completes the competition, then records prize distribution.
5. **Official.** Gets a case → reviews the evidence → talks to both sides in the dispute chat → decides or escalates. If the official is linked to either side, the system will not assign them.
6. **Owner, broadcast.**
   1. Picks a final.
   2. Assigns an operator and a commentator.
   3. Links the YouTube broadcast.
   4. Sets the delay.
   5. Features it on the homepage.
   6. Spectators watch on-site with spectator chat. The match status is never driven by the stream.
7. **Spectator.** Home → live and upcoming → a broadcast or a public match page showing official results and provisional scores marked as such.
8. **Player verifying a Game ID.** Uploads proof → waits → is approved (badge shown) or rejected (reason shown, may retry).

## 6. Business rules

**Approved earlier. They do not change.**

- One account per person.
- One clan per player, a cap of 50 members, name and TAG fixed after approval.
- Clan creation and organizer status go through admin review.
- One competition / stage / entry / match model. An entry is a player or a clan.
- Clan encounter winner: the side with the most individual games won.
- A level encounter in a league or group stage is a draw (1 point each by default). A knockout needs a decider.
- Game ID is never self-verified.
- ~~Arabic is the default language.~~ **Replaced on 15 Dec 2026 by the owner's decision: English-only interface** (user content stays free in any language).
- Clan identity is the logo, name and TAG only.
- Not a federation or sanctions system. Discipline stays inside a competition (H, O-3 and O-27).

**New from the directive:** everything in §3 and §4, and the 13 principles of Part 10.

## 7. Acceptance criteria

1. **Integrity:** AC-1 to AC-28 (spec, Part 05), each with at least one integration test on real Postgres and Redis.
2. **Integrity scenarios S1–S24** (spec, Part 10). Each is a named test in the phase shown:

| S   | Scenario                                  | Expected                                                                                | Phase (doc G)       | Test kind                       |
| --- | ----------------------------------------- | --------------------------------------------------------------------------------------- | ------------------- | ------------------------------- |
| 1   | Both submit matching results              | Finalized once, if evidence and rules allow; else waits for an official                 | 6                   | integration                     |
| 2   | Both claim victory                        | Dispute opened in one transaction, nothing advances                                     | 6                   | integration                     |
| 3   | Same winner, different score              | Counts as a contradiction: dispute                                                      | 6                   | integration                     |
| 4   | One submits, opponent silent              | Reminders, then escalation at the deadline. Never awarded.                              | 6                   | integration with the fake clock |
| 5   | Both submit at the same moment            | One finalization, one advancement, one job set                                          | 6                   | concurrency                     |
| 6   | A player confirms for the opponent        | 403. The claim is unchanged and the attempt is audited.                                 | 6                   | authorization                   |
| 7   | Unauthorized organizer resolves a dispute | 403 (not staff of that competition)                                                     | 6                   | authorization                   |
| 8   | Official with a conflict of interest      | Not assignable, and cannot decide even through the API                                  | 6                   | authorization                   |
| 9   | Duplicate submission                      | Idempotent: the same claim back, never a second row                                     | 6                   | integration                     |
| 10  | Duplicate job execution                   | The effect happens once (unique key)                                                    | 3 (framework) and 6 | integration                     |
| 11  | Disputed match tries to advance           | Refused by the transition guard and by the database                                     | 6                   | integration                     |
| 12  | Clan encounter with unresolved games      | Parent not finalized. No clan points.                                                   | 6                   | integration                     |
| 13  | Correction after an appeal                | Reversal plus recompute. Bracket and standings fixed. Audit trail kept.                 | 7                   | integration                     |
| 14  | Removed clan member opens clan chat       | Join refused. A live socket is closed at once.                                          | 5                   | WebSocket                       |
| 15  | Unauthorized dispute chat access          | Refused. A guessed channel ID does not help.                                            | 6                   | WebSocket                       |
| 16  | Evidence overwrite                        | Refused. A correction becomes a new revision.                                           | 6                   | integration                     |
| 17  | Unauthorized broadcast publishing         | 403 without the owner's grant                                                           | 9                   | authorization                   |
| 18  | Broadcast interrupted mid-match           | Status "interrupted". The match and the result are untouched.                           | 9                   | integration                     |
| 19  | Reconnect during submission               | The client retries with the same ID and gets one claim back                             | 6                   | WebSocket and end-to-end        |
| 20  | Notification fails during finalization    | Finalization commits. The notification job retries, then goes to the dead-letter queue. | 6                   | integration                     |
| 21  | Ranking manipulation                      | Anti-farming cap works, collusion is flagged, no automatic penalty                      | 8                   | integration                     |
| 22  | Concurrent admin decisions                | The first decision wins. The second gets a 409 conflict with the current state.         | 6                   | concurrency                     |
| 23  | Ineligible roster registration            | Refused with a stable error code, and nothing is written                                | 4                   | integration                     |
| 24  | Room code or stream key exposure          | Absent from logs, spectator payloads, overlays and the audit log                        | 6 and 9             | log capture and payload tests   |

3. **UI:** every page in doc F shows its listed states, which end-to-end tests check at 1440px and 390px in English, including pages that show Arabic user content (names, chat) to check bidi isolation. axe finds no serious or critical issue.
4. **Phase completion:** a phase is done only when its integration tests pass on real Postgres and Redis (`CLAUDE.md`) and its report gives the actual results.

## 8. Dependencies

The full chain is in doc G. The main ones:

- Rooms need real-time, jobs, notifications and evidence storage.
- Ratings need finalized results and corrections.
- Broadcasting needs the owner role, real-time and KONAMI's answer.
- Production use needs hosting, email and the legal policies.

## 9. Edge cases (beyond S1–S24)

- **Leaving a clan during a locked competition.** The player may leave but cannot appear for another clan in that competition (O-9, approved 18 Dec 2026; full rule in the decision register).
- **Player banned from the platform mid-competition.** Open matches go to staff. No automatic result.
- **Organizer loses verification.** Their running competitions are frozen until an admin reassigns or completes them.
- **Rule version changed after a match was played.** The match keeps the rule version it was played under.
- **Daylight-saving shifts.** Stored in UTC, shown in local time. A competition's home zone moves with its region's rules.
- **A clan reaches its cap while invitations are open.** Accepting fails with a clear error; it is already enforced.
- **Both sides no-show.** Staff decide: double forfeit or replay, by the published rule.
- **Decider with no leader available.** Order is co-leader, then the player the captain named (proposal, O-12).
- **Bye or withdrawal in a bracket.** Advancement is the organizer's recorded decision, never a fabricated score.
- **Game ID reused after account deletion.** Released after anonymization. Verification is not carried over.
- **Same person, two accounts.** Detected only by reports and patterns. Staff decide, and the evidence goes into a case.
- **Evidence file too large or the wrong type.** Rejected before storage, and the user is told the limit.
- **Clock skew on phones.** Every deadline is the server's time, shown as a countdown from the server.

## 10. Changes from v1

| Area               | v1                               | v2                                                                          |
| ------------------ | -------------------------------- | --------------------------------------------------------------------------- |
| Interface language | Arabic RTL first, English second | English only, LTR (owner decision, 15 Dec 2026)                             |
| User content       | Any language                     | Unchanged: any language, now with explicit bidi isolation and font fallback |
| Tests              | RTL and LTR checks               | English UI checks, plus bidi checks with Arabic user content                |
| Emails             | Bilingual                        | English only                                                                |
| Editorial          | Arabic and English               | English                                                                     |

## 11. Recommendations under review (not approved)

These come from the strategic review. They are **not** requirements until the owner approves them in doc L. The main ones, by area:

- **Identity:**
  - Game ID challenge-code verification (REC-010).
  - Game ID lock (REC-011).
  - Badges (REC-015).
  - Free agents (REC-013).
  - Recruitment board (REC-014).
- **Competitions:**
  - eFootball rule templates, settings checklist, disconnection rules (REC-020 to REC-022).
  - Blueprints (REC-023), series (REC-024), game version (REC-026).
  - Organizer tiers (REC-030).
- **Match Rooms:**
  - Next-action bar, structured room details, availability scheduling (REC-031 to REC-033).
  - Web push and PWA (REC-034), calendar (REC-035), structured issues (REC-036).
  - Spectated official matches (REC-037), share cards (REC-038), low-end budgets (REC-039), offline-safe submission (REC-040).
- **Integrity:**
  - Evidence standard (REC-050), reused-image detection (REC-051), platform appeal (REC-052).
  - Two-person rule (REC-053), dispute abuse controls (REC-054), anti-delay (REC-055), penalty scale (REC-056), hash-chained audit (REC-058).
  - Extra tests S25–S30 (E §6).
- **Broadcasting:** spectator-device capture (REC-070), remote commentary (REC-071), graphics pack (REC-072).
- **Rankings and community:** tiers (REC-080), seasons (REC-081), platform open cups (REC-082), tournament-day mode (REC-084), help centre (REC-085).
- **Platform:**
  - API versioning (REC-090), Postgres search (REC-091), cache revalidation (REC-092).
  - No paid services without approval (REC-093).
