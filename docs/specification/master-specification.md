# Master Specification — eFootball Mobile Competitive Ecosystem

Cumulative specification built from the owner's 10-part Master Directive. Each part is added under its own heading, and nothing from an earlier part is removed. A later part changes an earlier one only when it says so, and the change is noted where it happens.

- **Status:** all ten parts received. The plan documents A–H are under `claude/plan/`. Nothing is implemented until the owner approves the execution plan.
- **Received so far:** Parts 01–10 of 10 — complete (15 Dec 2026), plus the **Post-Master Directive** (15 Dec 2026). That directive changes the interface language to **English only**. Superseded lines are struck through where they appear, and the change is recorded in the Post-Master Directive section.
- **Strategic review:** `claude/review/00-index.md`. **Owner response and second planning round (15 Dec, evening):** recorded below; the documents are in the repo on branch `docs/strategic-review` under `docs/`.
- **Related doc:** `claude/master-directive-draft-v0.md`, an earlier and longer draft the owner sent the same day. It covers sections 1–12 and stops at the heading of section 13 (Live Streaming). It is kept as reference material. Where a numbered part covers the same ground, the numbered part wins.

---

## Part 01 — Vision, scope and ground rules

### Role

Act as the technical leadership team of a major international esports platform. That team covers product management, software architecture, full-stack engineering, competitive integrity, cybersecurity, real-time communication, streaming infrastructure and UX.

### Vision

- A complete competitive ecosystem made only for the eFootball Mobile community. It is not a simple tournament management website.
- The ambition is to be the competitive home of eFootball Mobile, as professional as FACEIT, Battlefy and Challengermode, but designed around this community.
- The whole competitive journey happens inside the platform:
  Discovery → Registration → Scheduling → Communication → Match preparation → Gameplay inside eFootball → Result submission → Mutual confirmation → Dispute resolution → Advancement → Rankings → Achievements.
- Competition operations must not need WhatsApp, Discord, Telegram or external spreadsheets.
- Gameplay happens inside eFootball Mobile.
- Do not assume KONAMI offers a public API for gameplay, results, live statistics or account verification.

### Existing project

- Inspect the existing repository and project documentation.
- Read CLAUDE.md and the previously approved decisions.
- Preserve existing functionality.
- Preserve the approved visual design currently being developed. Do not redesign from scratch. Avoid generic AI-generated SaaS aesthetics.

### Architecture to preserve

- Next.js 16, React 19, TypeScript.
- NestJS 11, PostgreSQL, Drizzle ORM, Redis.
- Shared Zod contracts.
- Modular monolith.
- ~~Arabic-first RTL, with English LTR.~~ **Superseded by the Post-Master Directive:** English-only interface, LTR. User content may be in any language.
- Responsive desktop and mobile.
- API compatible with a future Flutter app.
- No unnecessary microservices. No technology is replaced without justification.

### Working rules

- Think proactively about missing workflows, edge cases, operational needs, security risks and scalability.
- Do not silently change previously approved business rules.
- Keep this specification cumulative across all ten parts. Never overwrite or forget earlier requirements.

---

## Part 02 — Accounts and permissions, player profiles, clan ecosystem

### Accounts and permissions

- **One account per person.** One account can hold several roles at once:
  - Registered user, competitive player.
  - Clan member, clan leader, clan co-leader.
  - Verified organizer, competition administrator, referee, dispute moderator.
  - Broadcast operator, commentator.
  - Community moderator.
  - Platform administrator, platform owner.
- **Authorization:** granular, role-based and scoped to the resource.
- **Competition staff** reach only the competitions and resources they are authorized to manage.
- **Separation of duties:**
  - Broadcast operators cannot change official results on their own authority.
  - Community moderators cannot manage competitions on their own authority.
- **Safeguards:**
  - Prevent privilege escalation and conflicts of interest.
  - Audit every sensitive administrative action.

### Player profiles

Every player has a persistent competitive identity with:

- **Identity:** unique username and display name, profile picture and country.
- **Game ID:** the eFootball Game ID and its verification status.
- **Clans:** current and past clan memberships.
- **History:** official match history and competition history.
- **Record:** wins, draws, losses and win percentage.
- **Standing:** competitive rating and ranking, and seasonal performance.
- **Honours:** achievements and trophies.
- **Reputation:** competitive reputation.
- **Settings:** availability and privacy settings.

Rules:

- Only officially finalized, eligible matches change competitive statistics.
- Prevent duplicate Game IDs and impersonation.
- If automatic Game ID verification is not available, design a manual verification workflow based on evidence.
- An identity is never marked verified just because the user typed an ID.

### Clan ecosystem

- **Clans are first-class competitive entities.**
- **Existing rules stay:** all approved clan rules, membership limits, leadership permissions and the creation approval requirement.
- **Membership:** one active clan membership per player.
- **Identity:** name, TAG and uploaded logo. No per-clan colour customization.

Support:

- **Joining:** discovery and recruitment, applications and invitations, membership approval.
- **Running the clan:** leadership transfers, member management, announcements, private clan chat.
- **Competing:** competitive rosters, lineups specific to a competition, substitute players, clan availability, competition registration.
- **Record:** match history, rankings and trophies, historical membership records.

Integrity:

- Roster locking, transfer restrictions, eligibility validation, and snapshots of historical rosters.
- A player who changes clan never rewrites historical competition records.

### What already exists (checked in the repo on 15 Dec, `main` at the end of Phase 2)

**Already in place:**

- One account per person, logging in by email or username.
- Usernames are unique, 3–20 characters, A–Z 0–9 _.
- A player profile holds:
  - Display name (2–24 characters, any script), country, avatar and bio.
  - Game ID, unique on its normalized form (duplicate Game IDs are already blocked at the database level).
  - Game ID verification, kept separate: `game_id_verified_at` and `game_id_verified_by`, null by default, with no self-service path.
- Clans:
  - Clan applications go to admin review.
  - Roles are leader, co-leader and member.
  - Invitations, join requests, kick, leave and leadership transfer are built.
  - Name and TAG are fixed after approval. The cap is 50 members.
- **Membership history already exists.** A membership row is kept with `left_at` and a leave reason, and is never deleted. Past clans can be shown from data we already have.
- Audit log table, with audit writes inside the same transaction.

**Missing:**

- Platform roles are only `admin` and `moderator`. There is no owner role.
- There are no resource-scoped roles: organizer, competition admin, referee, dispute moderator, broadcast operator, commentator.
- No rating, ranking, seasons, achievements, reputation, availability or privacy settings.
- No rosters, lineups, roster locks or roster snapshots. These belong to the competition engine.
- No clan announcements and no clan chat. These depend on the real-time module.
- No Game ID verification workflow (only the field exists).

### Dependencies

- Rosters, lineups, locks and snapshots → **competition engine** (Part 03).
- Statistics, rating, ranking, achievements → **finalized match results** (Match Room and integrity rules).
- Clan announcements and clan chat → **real-time messaging module**.
- Resource-scoped staff roles → a **competition staff assignment model**, built with the competition engine.
- Game ID verification → **evidence storage** (also needed for match evidence) and a **verifier role**.

---

## Part 03 — Competition engine

### Formats (support, or design the model so it can be added later)

- **Who plays:** individual 1v1, clan against clan, configurable team competitions.
- **Brackets:** single elimination, double elimination.
- **Leagues and groups:** round-robin leagues, group stages, groups followed by knockout rounds.
- **Swiss system.**
- **Structure:** multi-stage, seasonal, invitational, qualification tournaments.
- **One shared model** for every format: competition, stage, entry, fixture and match. No separate systems per format.
  This is already an approved architectural decision (`docs/architecture.md`): tournaments and leagues share one competition / stage / entry / match model, and an entry is a player or a clan.

### What organizers configure

- **Presentation:** name, description, artwork.
- **Format and rules:** format, rules, eligibility.
- **Registration:** registration periods, participant limits, waiting lists, check-in requirements.
- **Draw and schedule:** seeding and draws, group allocation, match schedules, time zones.
- **Encounters:** games per encounter, players per clan encounter.
- **Scoring:** points and tie-breaking rules.
- **Rosters:** roster restrictions, substitution rules.
- **Deadlines and policies:** result submission deadlines, no-show and disconnection policies, dispute and appeal policies.
- **Other:** prize information, staff assignments, visibility, broadcast eligibility.

Rule changes:

- Rules are versioned, and historical versions are kept.
- Critical rules cannot be changed silently after registration or after the competition starts.

### Lifecycle

- **States:** Draft → Published → Registration Open → Registration Closed → Check-in → Draw → Scheduled → In Progress → Completed → Archived.
- **Extra transitions:** authorized pause and cancel.
- **Validation:** every transition is validated on the server.
- **Integrity:** prevent duplicate registrations, invalid rosters, overbooking and unauthorized participant changes.
- **Generated automatically:** fixtures, groups, brackets and standings.
- **Advancement:** only officially finalized matches advance participants.
- **Disputes:** an unresolved dispute blocks dependent advancement where necessary.
- **Automation:** deterministic and transactional.

### Clan-versus-clan encounters

- **Structure:** a parent clan encounter holds several individual games. A five-player encounter is five individual matches.
- **Lineups:** controlled by the captain, with a submission deadline.
- **Hidden lineups:** submitted in secret and revealed to both sides at the same time.
- **Rosters:** locked rosters, configurable player pairing, substitutions.
- **Match Rooms:** one for each individual game, plus one for the parent clan encounter.
- **Individual games:** each is confirmed on its own and can be disputed on its own.
- **Clan score:** aggregate score plus decider games. Only confirmed individual results count toward the official clan score.
- **Approved rules to keep:**
  - In leagues and group stages a level encounter is a draw, 1 point each by default.
  - In knockouts a decider game is required.
  - The decider requirements are based on the clan leaders.

### How this lands on the existing code

- **Nothing of the competition engine exists yet.** Phase 3 ("Organizers & Competitions") was planned for it and never started.
- **The approved data model is already set** (one competition / stage / entry / match model, entries are a player or a clan). Part 03 fits it.
- **Organizer approval:**
  - Approved rule: organizer status goes through an admin-reviewed application.
  - There is no organizer table or flow yet. It is the first piece Phase 3 needs.
- **Already built pieces that the engine will reuse:**
  - The audit log, written inside the same transaction.
  - `db.transaction` with row locks (the lock order is already proven by the Phase 2 concurrency tests).
  - The `Clock` abstraction for deadlines.
  - Redis.

### Dependencies

- **Parts 02 and 03 share three pieces:** roster locking, lineups and historical roster snapshots. One model serves both parts.
- **The engine needs the integrity model first.** Advancement and standings depend on how results are finalized (the Match Room and result-integrity rules, Parts 04–05). The match state machine must therefore be designed before fixtures can advance anyone.
- **Staff assignments** need the competition-scoped roles from Part 02.
- **"Broadcast eligibility"** is only a flag here. Its meaning arrives with the streaming part.

---

## Part 04 — Match Center and Match Rooms

### Match Room (one is created automatically for every official match)

- **Identity:** unique match ID; competition, stage and round; the players' or clans' identities and the opponents' profiles.
- **Time:** scheduled time and a countdown.
- **Rules and staff:** the competition rules that apply, and the assigned referee or organizer.
- **Readiness:** readiness indicators for each player, and check-in controls.
- **Scheduling:** scheduling and rescheduling.
- **Communication:** a private real-time Match Chat.
- **Connecting:** sharing the eFootball room code, connection details that can be copied, and host assignment where it applies.
- **Results:** result submission, evidence upload and confirmation by the opponent.
- **Help:** reporting a technical issue, requesting assistance, and dispute management.
- **Status:** the official match status and a timeline of match activity.
- **Video:** an embedded player only when broadcasting is explicitly enabled.
- **Next action:** the room must make each participant's next step obvious.

### Scheduling

- **Time options:** fixed times, flexible match windows, time proposals and counter-proposals, and mutual confirmation of the schedule.
- **Changes:** rescheduling that the organizer approves, and match extensions.
- **Reminders and deadlines:** automatic reminders, check-in deadlines, and no-show reporting.
- **Time zones:** store UTC, and show each user their configured time zone.

### Match lifecycle

- **Conceptual states:** Scheduled, Awaiting check-in, Ready, In progress, Awaiting result, Result submitted, Awaiting opponent confirmation, Disputed, Under review, Finalized, Cancelled, Voided.
- **Implementation:** refine these into a consistent set without overlapping statuses.
- **Rules:** transitions are validated on the server, and the important events are kept in an immutable history.

### Player journey

1. Notification.
2. Open the Match Room.
3. Talk to the opponent and confirm availability.
4. Check in.
5. Exchange the eFootball room code.
6. Play inside eFootball.
7. Return to the room.
8. Submit and confirm the result.
9. The result is finalized or goes to dispute resolution.
10. Standings and progression change only after finalization.

Privacy and device:

- Room codes and private communication are never visible to spectators.
- Mobile-first, because the audience plays eFootball Mobile.

### Proposed refinement of the match states (for review, not decided)

Some of the conceptual states are really properties of the result submissions or of a dispute case, not of the match itself. The proposal keeps the match status small and derives the rest from that data:

| Match status | Covers the conceptual states                                      | Notes                                                                                         |
| ------------ | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `scheduled`  | Scheduled                                                         | Rescheduling and extensions are events. The status stays `scheduled`.                         |
| `check_in`   | Awaiting check-in                                                 | Opens at the check-in window. Who has checked in is shown per participant.                    |
| `ready`      | Ready                                                             | Every required participant has checked in. The room code can be shared.                       |
| `in_play`    | In progress                                                       | Starts when one side says "we're playing", or when the agreed time passes.                    |
| `reporting`  | Awaiting result, Result submitted, Awaiting opponent confirmation | The sub-state comes from the submissions: none, one side, both matching, or both conflicting. |
| `disputed`   | Disputed, Under review                                            | "Under review" is the status of the dispute case, not of the match.                           |
| `finalized`  | Finalized                                                         | Only this status advances a bracket or changes stats and rating.                              |
| `cancelled`  | Cancelled                                                         | Before play, for example by organizer decision. Removed from standings.                       |
| `voided`     | Voided                                                            | After play, by an official decision. The result is kept in history but never counts.          |

- A finalized result can still be corrected later by an appeal. The correction is a new event with a reconciliation step; the status never goes backwards silently.
- In clan encounters the parent match has its own status. It becomes `finalized` only when every individual game it needs is finalized, or when the decider is finalized.

### How this lands on the existing code (checked 15 Dec)

- **Available to reuse:**
  - The `mail` module, which sends email today (Mailpit in development).
  - The `media` module, which uploads and re-encodes images server-side, strips metadata and limits size. That makes it a starting point for evidence storage.
  - Redis.
- **Not available:**
  - No WebSocket gateway and no real-time layer.
  - No job scheduler or queue, which reminders, deadlines and escalations need.
  - No in-app notification center and no web push.

### Dependencies (Part 04)

- **Match Chat → the real-time module.** A Match Room without chat fails the directive's main goal ("no WhatsApp"). The real-time module therefore has to ship **with** the first Match Room release, not after it.
- **Reminders, check-in deadlines, confirmation deadlines and escalations → a job scheduler.** The proposal is one Redis-backed queue inside the monolith, not a new service. The choice gets justified in the architecture review.
- **Notifications → an in-app notification center plus email**, with web push as an option. A future Flutter app uses the same notification records.
- **Evidence upload → evidence storage** (Part 05 will most likely add hashes and revisions). Video evidence is a new storage and size problem that the current media module does not handle.
- **The embedded video player → the streaming part.**

---

## Part 05 — Competitive integrity (critical acceptance criteria)

> The owner marked this part **non-negotiable**. Each line below is an acceptance criterion. A release that fails any of them is not done. Each criterion needs at least one integration test on real Postgres and Redis, as `CLAUDE.md` already requires.

### Principle

- A dishonest losing player can never get an automated win by submitting a false result.
- Automation coordinates, validates, detects, escalates and processes. **It never decides the winner of a disputed match.**

### Result submission

- **AC-1** A submitted result is a **claim**, never an official result.
- **AC-2** Each participant can submit on their own:
  - Final score, claimed winner, and draw status where it applies.
  - Mandatory evidence, optional notes, and technical issues.
- **AC-3** Both submissions are normalized into one canonical score. "A 3–1 B" from A and "B 1–3 A" from B **agree**.
- **AC-4** The winner is **derived** from the validated score and the rules. A typed "winner" field is checked against the score, and a mismatch makes the claim invalid.
- **AC-5** The first submission never gets priority.

### Mutual confirmation

- **AC-6** When one side submits, the opponent is notified at once.
- **AC-7** The opponent can confirm, submit a matching result, reject, submit a contradictory result, or report a technical or competitive issue.
- **AC-8** A result is finalized **automatically only when all five hold**:
  - Both authorized parties explicitly agree.
  - The result is valid.
  - The mandatory evidence is present.
  - No dispute or integrity flag is open.
  - The competition's rules allow automatic finalization.
    Otherwise a human official decides.
- **AC-9** A blind mode where both sides submit independently is available for competitions that need stronger integrity.

### Contradictory results

- **AC-10** Any disagreement on the winner or the score immediately does all of the following, **inside one transaction**:
  1. Detects the contradiction.
  2. Freezes finalization.
  3. Blocks bracket advancement.
  4. Blocks standings and rating updates.
  5. Opens a dispute case.
  6. Keeps both original submissions.
  7. Keeps all evidence.
  8. Creates a private Dispute Chat.
  9. Adds both participants to it.
  10. Assigns an authorized official from that competition.
  11. Notifies everyone involved.
  12. Shows the dispute status and the next required action.
- **AC-11** Neither side gets an official win while the dispute is unresolved.

### Unresponsive opponents

- **AC-12** If the opponent does not respond: send reminders, show the confirmation deadline, keep all evidence, and escalate to competition staff when the deadline passes.
- **AC-13** Silence is **never** agreement.
- **AC-14** A timeout **never** awards a win on one side's claim alone.
- **AC-15** No-show and forfeit decisions need evidence, a published rule and an authorized official.

### Evidence

- **AC-16** Supported types:
  - Final-score screenshots, match recordings and screen recordings.
  - Game ID evidence and disconnection evidence.
  - Broadcast recordings.
  - Other approved material.
- **AC-17** Each item records the uploader, the timestamps, its metadata and a content hash.
- **AC-18** Evidence cannot be deleted or replaced without authorization.
- **AC-19** A correction creates a **new revision**. The original is kept.
- **AC-20** OCR or AI may assist reviewers but never decides the winner of a disputed match on its own.

### Dispute management

- **AC-21** Every dispute has:
  - A unique case ID, the related competition and match, and the participants.
  - The original claims and the evidence.
  - The assigned official and a private conversation.
  - An activity timeline, a priority and a resolution deadline.
  - A status and a final decision with **mandatory written reasoning** and references to the rules applied.
  - Appeal eligibility.
- **AC-22** Supported dispute types:
  - Conflicting results and false claims.
  - Missing or manipulated evidence.
  - Disconnections, abandonment and no-shows.
  - Ineligible players and incorrect lineups.
  - Technical problems, rule violations and misconduct.
- **AC-23** Authorized officials can:
  - Review evidence and request more.
  - Talk to both sides.
  - Reassign or escalate the case.
  - Confirm the correct result, order a replay, declare a forfeit based on evidence, or void the match.
  - Apply authorized disciplinary actions.
  - Close the case with mandatory reasoning.
- **AC-24** Conflicts of interest are prevented. An official tied to either side cannot rule on the case.
- **AC-25** If no eligible official is available, the case goes to an authorized higher-level reviewer.
- **AC-26** There is a controlled appeal process.
- **AC-27** Correcting a finalized result safely reconciles standings, ratings, statistics and the bracket progression that depends on it. Historical decisions are never silently overwritten.

### Finalization mechanics

- **AC-28** Finalization is **atomic, transactional, idempotent, and safe against concurrent requests**. For example, two confirmations arriving at once produce exactly one finalization, one bracket advancement and one rating change.

### How this lands on the existing code (checked 15 Dec)

- **The existing media pipeline conflicts with AC-17 and AC-18.**
  - Today every upload is re-encoded to WebP and its metadata is stripped. That is right for avatars and logos.
  - For evidence it destroys the original bytes, so the original hash and metadata are lost. The metadata (capture time, device) can itself be evidence.
  - Evidence needs its own path:
    - Keep the **original file** in private storage, untouched, with its SHA-256 hash.
    - Allow access only to the participants and the assigned officials.
    - Make a re-encoded preview only for display.
  - This is a new design, not a change to the avatar and logo pipeline.
- **No video handling exists.** Recordings need storage limits, a maximum length and size, and a retention policy.
- **The idempotency pattern is not in the API yet.** Concurrency-safe locking is already proven, by the Phase 2 lock order and race tests.

---

## Part 06 — Real-time communication and notifications

### Channels

**Global Chat**

- **Messaging:** real-time messages, replies, mentions, reactions.
- **Presence:** online presence and unread indicators.
- **Safety:** message reporting, user blocking, moderator controls.
- **Pinned announcements.**
- **Abuse control:** slow mode, spam prevention, rate limiting.
- **Language channels:** optional, one per language.
- **Scale:** built for large concurrent communities.

**Direct messages**

- Private conversations, with message requests where needed.
- Message history, read status and unread counts.
- Blocking, reporting and privacy preferences.
- Attachments only within set limits.

**Clan Chat**

- Private to the clan, with access by membership.
- Announcements, and permissions the leader controls.
- Access is revoked when a player leaves the clan.

**Competition Chat**

- For eligible participants and authorized staff of that competition.
- Organizer announcements, and read-only announcement channels.

**Match Chat**

- Created automatically for every official match.
- Used to arrange the match, swap room codes, confirm availability, report technical issues, ask for help and coordinate the result.
- Access is defined for players, captains and assigned officials.

**Dispute Chat**

- Created automatically when a dispute opens.
- Members are both participants and the assigned official.
- It is kept as part of the dispute record.
- Private match and dispute chats are **never** visible to spectators.

**Broadcast Chat**

- A separate spectator chat for each broadcast that has been explicitly enabled.
- Broadcast operators and moderators get moderation controls.

### Real-time infrastructure

- **Connections:** authenticated WebSocket connections.
- **Authorization:** checked per channel and per resource. Knowing a channel ID never grants access.
- **Delivery:** persisted messages, reconnection with recovery of missed messages, cursor pagination, and delivery acknowledgments.
- **Duplicates:** prevented with idempotency IDs that the client generates.
- **Scaling:** Redis spreads events across instances. Connection limits, backpressure and horizontal scaling are part of the design.
- **No aggressive polling.**

### Notifications

- **Channels:** one central system for in-app, real-time and email. Web push and native mobile push come later.
- **Triggers:**
  - Matches: scheduled and upcoming matches, check-in opening, the opponent being ready, match messages.
  - Results: result submissions, required confirmations, finalized results.
  - Disputes: new disputes, official assignments, evidence requests, decisions, appeals.
  - Clans and competitions: clan invitations, registration decisions, competition advancement.
  - Broadcasts: upcoming featured broadcasts.
- **Features:** preferences, unread counts, deep links, deduplication, delivery tracking, quiet hours.
- **Deadlines:** critical deadlines always stay visible inside the platform.

### How this lands on the existing code (checked 15 Dec)

- **Auth for WebSockets:**
  - Sessions are an httpOnly `__Host-efp_session` cookie, `SameSite=Lax`, served from the same origin as the web app.
  - A browser WebSocket on the same origin sends that cookie, so the handshake can reuse the existing session check without a new auth system.
- **A future Flutter app cannot use that cookie well.**
  - It needs a token transport for both REST and WebSocket: the same session token sent as a bearer header, with the same revocation.
  - This was not in Phases 1–2. It should be designed now so the WebSocket protocol does not assume cookies.
- **Email:**
  - The mail module supports `smtp`, `log` and `file` transports.
  - No production email provider is chosen yet. Deliverability (SPF, DKIM, a sending domain) has to be settled before notifications depend on email.
- **No real-time layer, no notification store and no job queue yet** (see Part 04).

### Proposed technical approach (to justify in the architecture review; not decided)

- **Gateway:** a WebSocket gateway inside the existing NestJS API, as a new `realtime` module. No separate chat service.
- **Persistence:** messages in PostgreSQL as the record. Redis pub/sub fans out live events between API instances. Reconnects recover from Postgres by cursor (the last message ID).
- **Channel model:** one model for every channel type. Each channel points to a resource: global, user pair, clan, competition, match, dispute or broadcast. Membership is resolved through that resource's policy on every join and every send. Leaving a clan or being removed from a case closes live access at once.
- **Record keeping:**
  - Match and dispute messages are **append-only**. Edits and deletions are new events that keep the original, because these chats are evidence.
  - Global chat and DMs allow normal edit and delete, with moderation logs.
- **Load:** the global chat is the heaviest load. It needs slow mode, rate limits per user and per IP, limits for new accounts, and paging for history. Clients receive only the channels they have open.
- **Notifications module:** one record per notification, used by every channel (in-app, real-time, email, and push later). Deduplication by key. Quiet hours never hide a critical deadline inside the platform.

---

## Part 07 — Live streaming and the Broadcast Center

### Owner-controlled broadcasting

- **No match is streamed automatically.** The **platform owner** decides which matches are broadcast.
- **Broadcast Management.** The owner can:
  - Choose matches, and enable or disable broadcasting for each one.
  - Schedule broadcasts.
  - Assign broadcast operators and commentators.
  - Configure the streaming sources.
  - Set visibility and spectator access.
  - Feature a broadcast on the homepage, and publish or unpublish it.
  - Start and stop sessions.
  - Turn spectator chat on or off.
  - Set the broadcast delay and replay availability.
- **Delegation** needs explicit authorization from the owner. Players and organizers cannot publish platform-wide broadcasts without permission.
- **Broadcast status is completely separate from competitive match status.**

### Broadcast lifecycle

- **States:** Disabled, Scheduled, Awaiting source, Ready, Live, Interrupted, Ended, Replay processing, Replay available, Cancelled.
- **Status shown:** the status the streaming provider actually reports.
- **Never fake it:** no invented LIVE badges and no invented viewer counts.

### Architecture requirements

- **Options to evaluate:**
  - YouTube Live embed and Twitch embed.
  - OBS, and ingest over RTMP or SRT.
  - Managed providers.
  - HLS and LL-HLS playback.
  - Mobile screen-broadcast apps.
  - WebRTC, only where it is justified.
- **What to compare:** cost, bandwidth, reliability, latency, viewer capacity, mobile support, recording, scaling, security, provider restrictions, content rights, and operational complexity.
- **Constraints:**
  - Use a provider abstraction.
  - Do not build our own transcoding and CDN.
  - Raw video never passes through the NestJS API.
  - Never claim the platform captures eFootball gameplay without a supported, authorized source.

### Spectator experience — Broadcast Center

- **Discovery:** featured live matches, upcoming broadcasts and the schedule.
- **Viewing:** an embedded player, fullscreen, playback that works on mobile, quality controls where the provider supports them, and a replay library.
- **Match information:** player and clan identities, competition and stage, the official score, and the commentators.
- **Community:** spectator chat, and viewer counts when the provider supplies them.
- **Watch on-site** whenever the provider allows embedding.
- **No invented match data.** No live statistics, possession, shots, goals or match minutes. Show only data from supported integrations or entered by authorized staff.

### Broadcast Control Room

- **Setup:** match selection, source configuration, scheduling and commentator assignments.
- **Monitoring:** stream connection status, a preview player and stream health.
- **On-air controls:** scoreboard, overlays and sponsor graphics.
- **Operations:** chat moderation, recording controls, an emergency stop and an activity log.
- **Manual scores** stay marked **provisional** until the result is officially confirmed.

### OBS overlays (browser sources)

- **Overlays:** player introductions, clan introductions, scoreboard, series progress, tournament branding, bracket, upcoming matches, final results, and sponsor graphics.
- **Access:** each overlay URL uses a revocable credential that is scoped to it.
- **Never exposed:** ingest credentials, stream keys, admin tokens, room codes and private chat.

### Privacy and integrity

- **Consent:** participant consent, and the competition's broadcast rules.
- **Stream sniping:** prevention through a configurable delay.
- **Protected on screen:** private notifications and room codes.
- **Recordings:** a retention policy.
- **Rights:** copyright and takedown procedures, provider terms, and unauthorized rebroadcasting.
- **A broadcast interruption never changes or finalizes a competitive result.**
- **Streaming is its own domain**, with its own scaling and operational needs.

---

### Preliminary streaming recommendation (for approval — not decided)

#### 1. The rights finding that shapes everything

KONAMI's _Guidelines for Posting eFootball Videos and Screenshots_ (Date of Effect 02/12/2026, checked 15 Dec 2026, https://www.konami.com/efootball/en/page/video-guidelines):

- **Allowed platforms.** Posting and streaming are allowed on a listed set of platforms: Discord, Facebook, Instagram, Mirrativ, Niconico, SHOWROOM, TikTok, TwitCasting, Twitch, X, YouTube, Threads, 17LIVE. **Our own website is not on the list.**
- **Commercial use.** Posting for commercial reasons, including paid or restricted streams, is prohibited. So is using the content as advertising for other companies, products or services. Monetization through the host platform's own system is excepted.
- **Tournaments.** The guidelines **do not apply to hosting tournaments with the game**. They give no rules for that case.
- **Music.** In-game music may not be used. On iOS and Android the in-game background music must be set to zero.

What this means for us:

- **(a)** Streaming eFootball gameplay through **our own video infrastructure** is not covered by KONAMI's public permission.
- **(b)** Running and broadcasting **tournaments** falls outside the public guidelines.
- **(c)** **Sponsor graphics** on gameplay may count as "advertising for other companies".
- **Before any streaming is built, the owner should ask KONAMI in writing** what is allowed for a tournament platform. This is a legal and business question, not an engineering one.

#### 2. Recommended initial architecture (Stage 1): owner's YouTube channel, embedded

- **Video path:**
  - A broadcast operator streams with OBS to the **platform's own YouTube channel**, which is a listed platform. Twitch is the alternative.
  - The source is the player's phone, via a capture card or a supported mirroring setup, or a phone streaming app that pushes RTMP.
  - Gameplay with the BGM at zero, as KONAMI's guidelines require.
- **On our site:**
  - The Broadcast Center embeds the YouTube player.
  - A broadcast record stores the provider and the video ID.
  - No video touches our servers.
- **Real status and viewer counts** come from the provider's API: YouTube's live broadcast lifecycle and its concurrent viewer count. When the API gives nothing, the UI shows nothing.
- **What we build ourselves:**
  - **Spectator chat** on our real-time module (Part 06), separate from YouTube chat.
  - **OBS overlays** as our own browser-source pages, fed by the official score (provisional when entered by hand), with scoped, revocable overlay tokens.
- **Stream delay** is set in OBS (render delay) or in the provider's settings. The control room shows the configured delay. A delay of several minutes is recommended for competitive matches, against stream sniping.
- **Replays** are the provider's VOD. Our replay library links to them.
- **Cost:**
  - Infrastructure costs almost nothing.
  - The real cost is people and equipment: an operator PC, capture hardware, and staff time.
- **Limits:**
  - YouTube's terms and ads apply.
  - Latency is several seconds, or less in low-latency mode.
  - The branding is not ours.

#### 3. Later option (Stage 2): a managed provider behind the same abstraction, only with KONAMI's written permission

| Provider          | Public pricing seen on 15 Dec 2026                                                                                         | Notes                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Cloudflare Stream | $1 per 1,000 minutes delivered; $5 per 1,000 minutes stored; ingest and encoding free                                      | RTMPS and SRT ingest, LL-HLS down to about 3 s                  |
| Mux               | Live encoding from $0.032 per minute (720p); the first 100k delivery minutes each month free, then from $0.0008 per minute | Live up to 1080p                                                |
| Amazon IVS        | Input from $0.20 per hour (basic channel); output billed per hour by resolution                                            | Low-latency 3–5 s; real-time under 300 ms for up to 25k viewers |

- **Example (Cloudflare):** a 2-hour final watched by 1,000 people on average is about 120,000 delivered minutes, roughly **$120** per broadcast, plus storage for the replay. Costs grow with watch time, so a popular stream costs more.
- **Integration:** the provider calls our API through webhooks for state changes. Video goes straight from the provider to the viewer.

#### 4. Not recommended

- **Self-built transcoding and CDN.**
- **WebRTC** for spectators. It only helps for sub-second latency, which esports viewing does not need, and it raises cost.
- **Routing video through NestJS.**
- **"Automatic" capture of eFootball.** It does not exist.

#### Dependencies (Part 07)

- **Spectator chat** → the real-time module (Part 06).
- **Overlays and official score** → finalized results (Parts 04–05). Manual scores are always marked provisional.
- **Owner-only control and delegation** → the owner role (open point 11) and a broadcast-operator role that the owner grants.
- **Provider status and viewer counts** → provider API credentials, stored server-side only.

---

## Part 08 — Rankings, community, organizer workspace, owner administration, prizes

### Competitive rankings — requirements

- **Rankings for:**
  - Individual players and clans.
  - Global, country and seasonal rankings.
  - Standings within a single competition.
- **Rating method:** evaluate Elo, Glicko-2 and other suitable methods.
- **Document recommendations for:**
  - Starting rating, provisional players, and opponent strength.
  - The minimum number of matches to be ranked, uncertainty, and inactivity.
  - Seasonal resets.
  - Collusion and farming the same opponent.
  - Forfeits, replays and result corrections.
- **The rating ledger:**
  - It must be auditable.
  - No update is ever applied twice.
  - Only eligible, officially finalized results change ratings.
- **Competition standings stay separate from global skill ratings.**
- **No formula is adopted without approval.**

### Rating recommendation (for approval — not decided)

**Method: Glicko-2 for players and for clans, as two separate ladders.**

- Elo has one number and no idea of confidence. A new player and a 300-match veteran with the same Elo move the same amount, which is wrong for a community with many casual or returning players.
- Glicko-2 adds a rating deviation (RD), the uncertainty, and a volatility value:
  - New and inactive players move faster, and settled players move slower.
  - Inactivity is handled naturally: RD grows over time.
  - The rank table can show a cautious figure instead of a lucky streak.
- TrueSkill-type methods suit team matchmaking. They are patented (Microsoft) or more complex, and give little benefit here, because every game is 1v1.

Rule proposals:

| Topic                     | Proposal                                                                                                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What is rated (players)   | Every **finalized individual game**, from 1v1 competitions and from inside clan encounters. One game is one result (win, draw or loss) between two players.                                                            |
| What is rated (clans)     | Every **finalized clan encounter**: win, draw or loss for the clan. Individual games do not count again on the clan ladder.                                                                                            |
| Starting values           | Rating 1500, RD 350, volatility 0.06 (the Glicko-2 defaults).                                                                                                                                                          |
| Provisional               | A player is provisional until **10 rated games** and RD below 110. Provisional players are rated but not shown in public rank tables.                                                                                  |
| Rank tables               | Ordered by a **cautious rating = rating − 2×RD**, so an uncertain high rating cannot top the table. The plain rating shows on the profile.                                                                             |
| Rating periods            | Glicko-2 updates in periods. Proposal: one **daily period**, computed by a scheduled job. Standings inside a competition update immediately; global ratings update daily.                                              |
| Inactivity                | RD grows each period without games, up to 350. There is no rating decay; uncertainty grows and the cautious rating falls on its own.                                                                                   |
| Seasons                   | A **soft reset** at the start of a season: everyone's RD rises (for example to max(RD, 200)) and the rating is kept. Each season keeps its own final table, and an all-time table exists alongside.                    |
| Forfeits and no-shows     | **Not rated.** They count in competition standings by the rule, but no game was played, so skill is unknown.                                                                                                           |
| Voided matches            | Not rated. If rated before the void, they are reversed (see corrections).                                                                                                                                              |
| Replays                   | Only the replayed game is rated. The original is voided.                                                                                                                                                               |
| Corrections               | A ledger **reversal entry**, then a **recalculation from the corrected period forward** for the players affected. The old ledger rows are never edited.                                                                |
| Farming the same opponent | Within a rolling 30 days, only the **first 3 games** between the same two players change rating. Later games still count in their competition.                                                                         |
| Collusion                 | Detection only: unusual result patterns between linked accounts (frequent mutual games, lopsided scores, shared devices or IPs) **raise a review flag** for the dispute team. The system never punishes automatically. |
| Country table             | Uses the player's profile country. Changing country is limited (for example once per season) so players cannot hop to a weaker table.                                                                                  |
| Ledger                    | Append-only rows: match, player, period, rating before and after, RD before and after, reason. A unique key on (rated game, player, kind) makes a double update impossible at the database level.                      |

### Community ecosystem

- **Discovery and following:** discover players and clans, and follow them.
- **Feed and announcements:** a community activity feed, recruitment, competition announcements.
- **Highlights:** achievement sharing, featured players and clans, match highlights.
- **Content and events:** news and editorial content, community events.
- **Safety:** reporting and moderation.
- **Social popularity stays separate from competitive skill.**

### Organizer workspace (verified organizers)

- **Getting started:** the organizer application and verification.
- **Building a competition:** creation, templates, staff management.
- **Participants:** participant management, registration approvals, waiting lists, roster validation.
- **Draw and schedule:** seeding and draws, fixture scheduling.
- **Running it:** match monitoring, pending result confirmations, dispute queues, announcements.
- **Results and close:** standings and brackets, analytics, exports, prize tracking, competition completion.
- **Actionable tasks first:** overdue matches, missing check-ins, unconfirmed results, open disputes, unassigned disputes, upcoming rounds, broadcast requests.

### Platform owner administration

- **People and access:** users, roles and permissions.
- **Verification:** organizer verification, Game ID verification, clan applications.
- **Competitions:** competition oversight and match monitoring.
- **Disputes:** dispute escalation, appeals and evidence review.
- **Broadcast and content:** broadcast management, featured homepage content, global announcements.
- **Moderation:** community moderation and reports.
- **System:** feature flags, system configuration, audit logs.
- **Monitoring:** operational analytics, background job monitoring, service health.
- **Safeguards:**
  - Sensitive actions need authorization, a mandatory reason and an immutable audit record.
  - Consider MFA and step-up authentication for privileged accounts.

### Prize management

- **Records:** prize pool information, prize allocation, eligible winners, prize claims, distribution records.
- **Holds:** prizes are held while a related dispute is open.
- **Control:** an admin confirms each step.
- **No entry fees, wallets, crypto, betting or financial transactions.** Monetization later needs its own approval and legal review.

### How this lands on the existing code (checked 15 Dec)

- **Already in place:**
  - An admin area: overview, review queue, review page.
  - Audit logs inside transactions.
  - Profile country (ISO code).
- **Not in place:**
  - **No MFA or step-up authentication.** Privileged roles (owner, admin, dispute team, organizers) today sign in with a password only. This is the most important security gap for Part 08.
  - No feature flags, job monitoring or health dashboard beyond `/health`.
  - No follow or feed model, and no editorial CMS.

---

## Part 09 — Automation, security, database, scalability, operations

### Automation

**What is automated:**

- Registration: registration validation and waiting-list promotion.
- Scheduling: check-in reminders, fixture generation and schedule notifications.
- Match setup: Match Room creation and Match Chat creation.
- Results: result-confirmation requests, contradiction detection, dispute creation, official assignment, and deadline escalation.
- Progress: standings, bracket advancement and ratings once a result is finalized, achievement unlocking, and competition progress tracking.

**How it runs:** background jobs with retries, idempotency, failure recovery and observability.

**Automation NEVER:**

- Decides a disputed winner.
- Awards a win on one unconfirmed claim.
- Treats silence as confirmation.
- Advances an unresolved match.
- Invents gameplay data.
- Changes an official result without an audit trail.
- Bypasses permissions or competition rules.

### Security — threats to address

- **Sessions and access:** authentication and sessions, authorization, CSRF, XSS, SQL injection, IDOR, WebSocket authorization.
- **Accounts:** account takeover, privilege escalation, duplicate accounts, Game ID impersonation, spam and bots.
- **Files and evidence:** malicious uploads, evidence tampering.
- **Competition:** result manipulation, ranking manipulation, collusion.
- **Abuse of power:** unauthorized broadcasting, administrative abuse.
- **Concurrency:** race conditions.

Controls:

- **Validation:** on the server, backed by database constraints.
- **Uploads:** secure object storage, signed URLs, validation of file contents, upload limits, malware scanning and quarantine.
- **Private data:** private evidence and communications are protected.
- **Logs:** never contain passwords, tokens, stream keys or room codes.
- **Policies:** privacy, retention, account deletion and moderation policies are defined.

### Database architecture — requirements

- **Conceptual entities:**
  - Users, sessions, roles and permissions.
  - Players and Game ID verification.
  - Clans and membership history.
  - Organizers.
  - Competitions and their rule versions.
  - Stages, entries, rosters and fixtures.
  - Matches and individual games, with check-ins and scheduling.
  - Result submissions and confirmations, official results, and evidence.
  - Disputes, decisions and appeals.
  - Conversations, members and messages.
  - Broadcast sessions and their permissions.
  - Notifications.
  - Rating events, standings and achievements.
  - Audit logs.
- **Rules:**
  - Extend the existing schema.
  - Define foreign keys, unique and check constraints, indexes, transactions, concurrency control and lock order.
  - Plan historical snapshots, retention and the migration strategy.
- **Finalization is atomic.**
- **To evaluate:** transactional outbox and reliable event processing, plus reconciliation and recovery procedures.

### Scalability — requirements

- **Capacity scenarios:**
  - Concurrent users and WebSocket connections.
  - Global chat throughput.
  - Simultaneous matches.
  - Registration spikes and evidence uploads.
  - Broadcast viewers.
  - Notifications and rating updates.
- **Techniques:**
  - Efficient queries, indexes and cursor pagination.
  - Redis, a CDN for assets, and object storage.
  - Background processing and connection pooling.
  - Controlled caching, rate limits and backpressure.
- **Constraints:**
  - Do not overengineer the first deployment.
  - Give realistic costs, assumptions, bottlenecks and scaling thresholds.
  - Video scales independently of the platform.

### Production operations — requirements

- **Environments and delivery:** dev, staging and production; CI/CD; safe migrations; environment variables; secrets management; rollbacks.
- **Observability:** structured logs, error tracking, metrics, health checks, job monitoring, monitoring of the streaming provider.
- **Recovery:** backups, point-in-time recovery, disaster recovery, incident response.
- **Runbooks for:**
  - Big tournament days and registration spikes.
  - Chat abuse and stream interruptions.
  - Database failure.
  - A backlog of disputes and failed jobs.
  - Security incidents.
- **Branch rules:** never deploy or merge without explicit authorization. Never work directly on `main`.
  This matches the owner's existing standing rule.

---

### Current state (checked in the repo on 15 Dec)

**Security already implemented (`docs/architecture.md`):**

- **Sessions:**
  - A 256-bit random token in an httpOnly, `SameSite=Lax`, `__Host-` + `Secure` cookie. Only its SHA-256 is stored.
  - A 7-day sliding idle expiry and a 30-day absolute limit.
  - Changing the password revokes the other sessions. A reset revokes all of them.
- **Passwords:** Argon2id, with a transparent rehash on login.
- **CSRF:** SameSite cookies plus an Origin/Referer check on every non-GET request (`origin-check.middleware`).
- **Defaults:** every route needs a session unless it is marked `@Public()`. `helmet` is in place.
- **Login:** identical errors and equalized timing for unknown accounts and wrong passwords.
- **Rate limits:** stored in Redis, shared across instances.
- **Errors:** RFC 9457 problem+json, with no stack traces.
- **Audit:** logged for registration, verification, password changes and role grants.
- **Uploads:** decoded on the server and re-encoded, SVG refused, a 2 MB limit, and only the owner can attach them.

**Gaps against Part 09:**

- No MFA (open point 40).
- No object storage: uploads go to local disk only. An S3/R2 driver is already tracked as outstanding.
- No malware scanning and no upload quarantine.
- No structured logging: NestJS `Logger` only, no pino or JSON output.
- No error tracking and no metrics.
- No job system and no outbox.
- No staging environment and no deployment. CI exists (`ci.yml`, plus the `docker-dev-env` job).
- No backup or point-in-time-recovery setup, because nothing is deployed yet.

### Proposals (for review, not decided)

**1. Background jobs and outbox: one mechanism inside Postgres.**

- **The proposal:** **pg-boss**, a job queue stored in PostgreSQL.
- **Why it fits:**
  - A job is enqueued **in the same transaction** as the change that causes it, through the same `tx`. So "the result is finalized" and "advance the bracket, update ratings, notify" either all commit or none do.
  - That is a transactional outbox without a separate relay process.
  - It gives retries, backoff, scheduled and cron jobs, and dead-letter handling.
  - No new infrastructure.
- **Alternative:** BullMQ on Redis is faster for very high volumes, but it cannot join a Postgres transaction. It would need its own outbox table and a relay. That is not justified at our expected volume. It can be revisited if job volume grows a lot.
- **Every job handler is idempotent:**
  - A unique key per effect, for example (`match_id`, `advance`).
  - A database unique constraint stops a double effect even if a job runs twice.
- **Reconciliation job (nightly, and on demand):**
  - Recomputes standings and checks bracket state against finalized results.
  - Checks that each finalized game has exactly one rating entry.
  - Reports any difference to the admin dashboard. It **never** fixes official data silently.

**2. Lock order (extends the Phase 2 order: clan → player → invitation or request).**

- **The order:** competition → stage → match (the parent encounter, then the individual game) → submissions and evidence → dispute → standings and rating rows.
- **Finalization** takes `SELECT … FOR UPDATE` on the match row first, then checks the status inside the transaction. That makes double finalization impossible, together with a unique "official result per match" constraint.

**3. Uploads and evidence storage.**

- **Storage:** S3-compatible object storage. Cloudflare R2 is suggested: no egress fees, and it pairs with Cloudflare if Stream is chosen later. Private buckets, **short-lived signed URLs**, and no public URLs for evidence.
- **Upload flow:**
  1. The upload goes to a **quarantine** prefix first.
  2. The server checks the real file type from its bytes, not its name.
  3. A malware scan runs (ClamAV as a container job is the free option).
  4. Only then does the file move to its final place.
- **Size limits:** images 10 MB, video 300 MB or 10 minutes. To confirm.
- **Logs** never contain room codes, tokens, stream keys or evidence URLs. A redaction list is enforced in the logger.

**4. Capacity assumptions and cost (rough; to validate after launch).**

Assumption for the first year, based on the owner's community reach of about 316k members:

- 30k registered accounts, 3k daily actives, and up to **1.5k concurrent users** on big nights.
- Up to **300 simultaneous matches**.
- Global chat at peak around 20 messages per second.

| Area             | What it means at that size                                             | First bottleneck and threshold                                                                                             |
| ---------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| API and web      | 1–2 small instances behind a reverse proxy                             | Above about 1.5k concurrent WebSocket connections per instance, add an instance. The Redis adapter already spreads events. |
| WebSockets       | 1.5k connections is light for Node                                     | Fan-out in global chat: send only to clients who have the channel open, and throttle typing and presence events.           |
| PostgreSQL       | One managed instance with point-in-time recovery                       | Chat message volume. Partition messages by month when a table passes tens of millions of rows.                             |
| Redis            | One small managed instance                                             | Fine at this size.                                                                                                         |
| Jobs (pg-boss)   | Thousands of jobs a day                                                | Fine. Revisit above about 1M jobs a day.                                                                                   |
| Evidence storage | For example 300 matches × 2 screenshots × 1 MB a night ≈ 18 GB a month | Storage cost grows with retention (point 23).                                                                              |
| Video            | Not on our servers at all (Part 07)                                    | Scales with the provider.                                                                                                  |

Rough monthly cost for the first deployment, assumed and before any provider quotes:

- **Total: about $60–150 a month.** That covers two small app servers or containers, managed Postgres with backups and PITR, small managed Redis, R2 storage, error tracking on a free or small plan, and email on a low tier.
- **Streaming in Stage 1** (the YouTube embed) adds about $0 in infrastructure.
- **Exact figures need the hosting choice**, which is an owner decision. The pricing should be checked on the day of the decision.

**5. Operations baseline.**

- **Environments:** dev (compose), **staging** (a copy of production, with seeded data and the same migrations), and production.
- **Migrations:** forward-only, and expand-then-contract for breaking changes. They run in CI against a copy of the schema. CI already fails on schema drift.
- **Secrets:** stored in the hosting provider's secret store, never in git.
- **Monitoring:**
  - Structured JSON logs with redaction.
  - Error tracking (Sentry or an equivalent).
  - Basic metrics: request latency, WebSocket connections, job queue depth, failed jobs.
  - An uptime check on `/health`.
- **Backups:** daily backups and point-in-time recovery from the managed database, with a **restore test every month**.
- **Runbooks** to write before the first big tournament:
  - Tournament-day checklist.
  - Registration spike.
  - Chat abuse (slow mode, lockdown).
  - Stream interruption (show the true status, never touch results).
  - Database failover and restore.
  - Dispute backlog (reassign, escalate).
  - Failed jobs (replay from the dead-letter queue).
  - Security incident (revoke sessions, rotate keys, notify).

---

## Part 10 — UX completeness, testing, deliverables, principles

### UX completeness

- **Direction:** continue the approved visual direction (see open point 1: v2 is not approved yet).
- **Avoid:** generic SaaS dashboards, too many rounded cards, decorative gradients, neon-purple gaming templates.
- **Feel:** a professional football competition and sports broadcasting product.
- **Priorities:**
  - Clear hierarchy, match-first navigation, mobile usability.
  - ~~Correct Arabic RTL and English LTR.~~ **Superseded:** English LTR only. User content in any script is isolated for bidi.
  - Accessible type and contrast, keyboard navigation.
  - Clear status indicators, consistent interactions, few clicks.
- **Every interface handles:** loading, empty, error, permission denied, disconnected, expired deadline, pending confirmation, dispute, and success.
- **Never:** buttons that do nothing, or fake statistics, users, notifications or live broadcasts.
- **Development fixtures stay isolated from production.**

### Testing

- **Kinds:** unit, integration, database, Redis, WebSocket, authorization, concurrency, end-to-end, mobile viewport, accessibility, ~~RTL/LTR~~ (superseded: English LTR plus bidi checks of user content), and critical load tests.
- **Mandatory integrity scenarios (S1–S24):**
  1. Both players submit matching results.
  2. Both players claim victory.
  3. Same winner, different score.
  4. One submits, the opponent stays silent.
  5. Both submit at the same moment.
  6. A player tries to confirm for the opponent.
  7. An unauthorized organizer tries to resolve a dispute.
  8. An official has a conflict of interest.
  9. Duplicate result submission.
  10. Duplicate background job execution.
  11. A disputed match tries to advance in the bracket.
  12. A clan encounter has unresolved games.
  13. A finalized result is corrected after an appeal.
  14. A removed clan member tries to reach clan chat.
  15. Unauthorized access to a dispute chat.
  16. Attempts to overwrite evidence.
  17. Unauthorized broadcast publishing.
  18. A broadcast is interrupted during a match.
  19. WebSocket reconnection during result submission.
  20. A notification fails during finalization.
  21. Ranking manipulation.
  22. Concurrent administrative decisions.
  23. Registration with an ineligible roster.
  24. Accidental exposure of room codes or stream keys.

### Required deliverables before implementation

- **A.** Existing project audit.
- **B.** Complete product requirements document.
- **C.** System architecture.
- **D.** State machines: competitions, matches, individual games, result submissions, confirmations, disputes, appeals, broadcast sessions.
- **E.** Permission matrix: platform, competition and resource level, for every sensitive operation.
- **F.** Complete page and route inventory, desktop and mobile.
- **G.** Implementation roadmap in dependency-aware phases. Priority: competition foundations, Match Rooms, communication, integrity, result verification, disputes. Live streaming is its own major phase. Each phase lists scope, dependencies, database, API, UI, security, tests, acceptance criteria, risks and complexity.
- **H.** Decision register: approved decisions, new requirements, technical recommendations, decisions needing the owner, deferred features, external dependencies. Recommendations are never treated as approved.

These are written as separate project docs under `claude/plan/`.

### Engineering execution (after approval)

- **Method:** one coherent phase at a time, on isolated feature branches.
- **Keep:** working functionality and repo conventions.
- **Every phase:** safe migrations, shared contracts, automated tests, running the existing tests, recorded architecture decisions, a security review, and actual test results.
- **Report after each phase:** what was built; changed files and modules; database, API and UI changes; tests and their real results; security; known limits; remaining decisions; the next phase.
- **Never** claim untested work is complete, and never fake an implementation to make the UI look finished.

### Non-negotiable principles

1. Fairness before automation speed.
2. A submitted result is not an official result.
3. Both sides agree, or an authorized human decides.
4. Unresolved matches never affect rankings or advancement.
5. All match coordination happens inside the platform.
6. Every official match has its own Match Room.
7. A dispute connects the participants with the competition's staff automatically.
8. Broadcasting is enabled selectively, under the owner's control.
9. Gameplay, broadcast information and official results are separate concerns.
10. No fabricated eFootball integrations or competitive data.
11. Security, maintainability, scalability and reliability are mandatory.
12. Keep the existing project and the approved visual direction.
13. Architecture quality is never traded for impressive demos.

### Approval gate

Feature implementation starts only after the owner approves the execution plan (doc G) and the decisions in doc H that block the first phase.

---

## Post-Master Directive — strategic review, product refinement, branding, final planning (15 Dec 2026)

### 1. Language decision (approved by the owner; supersedes earlier language requirements)

- **Explicit product decision:** the whole platform interface is **English only**, LTR throughout. This covers:
  - Website and mobile interfaces, navigation, buttons and labels.
  - Auth pages, profiles, clans, tournaments, Match Rooms, results, disputes.
  - Global chat UI, Broadcast Center, organizer and admin dashboards.
  - System messages, notifications, emails, errors, validation.
  - Help centre, rules, legal pages, onboarding.
- **Removed:** Arabic-first and RTL requirements. No language selector, translation dictionaries, multilingual infrastructure or Arabic interface, unless the owner asks for them in the future.
- **Kept:** users may communicate in any language in chats, DMs, clan conversations and other user content. English-only applies to the interface and system content only.
- **Existing code:** the audit found a full Arabic and RTL layer. The safe migration plan is in `claude/review/architecture/I-system-architecture-v2.md` §0.

### 2. Review requested from the owner

- **Stance:** a critical, independent review of all ten parts, as technical co-founder and CTO. No agreeing for its own sake.
- **For every part, 17 points:** assessment, strengths, weaknesses, missing features, missing rules, technical, operational, security, scalability, UX, edge cases, simplify, expand, remove or defer, alternatives, dependencies, decisions.
- **Every user type:** needs, pain points, why they would join, why they would stay, what frustrates them, why they would leave.
- **Lifecycle opportunities:** retention, growth, reputation, recruitment, seasons, progression, discovery, onboarding, spectators, broadcasting, sponsors, organizer productivity, trust, integrity, international expansion, sustainable monetization. These are for investigation, not automatic approval.
- **Competitor comparison:** FACEIT, Battlefy, Challengermode, start.gg, Toornament, ESL Play, football esports communities. Only verified facts; limits stated.
- **Integrity review:** every exploit path, with prevention, detection, evidence, escalation, human review, penalties, appeals and audit. **The core principle cannot be weakened.**
- **Match Center:** innovation review.
- **Live streaming:** strategic review, with three scenarios (low budget, growing, large scale) and evolution without a rebuild.
- **Ten brand names,** scored on memorability 20, originality 20, pronunciation 15, football relevance 15, visual 15, scalability 15. Ranked, top three, and a personal pick. No claims of availability or clearance; nothing registered; no renaming.
- **Design:** keep the selected direction. Review it for gaps only; no redesign without permission.
- **Recommendations:** P0–P3, with full fields, kept separate from approved requirements.
- **Architecture challenge:** no premature microservices. Any major change must be justified.
- **Deliverables:** documents A–L, persistent, with a master index and traceability.

### 3. Restrictions (in force)

- No new features.
- No changes to the approved visual design.
- No renaming.
- **No paid external services.**
- No deployment.
- No merging.
- No irreversible architectural decisions.
- Implementation waits for the owner's explicit approval.

### 4. Where the answer lives

`claude/review/00-index.md` and the documents it links.

---

## Owner response to the strategic review (15 Dec 2026, evening)

Recorded word for word in meaning. Every decision is in `decisions/owner-decision-register-v2.md`.

### Approved

- **Documentation in the repository** on a separate docs branch. Docs only, no app code, no merge, no deploy.
- **English-only interface.** The two-stage migration is approved **for planning only**. User content stays in any language: Arabic usernames, display names, clan names and chat; Unicode; bidi isolation so mixed-direction text never breaks scoreboards, tables, navigation or match layouts; font fallback; multilingual search. **"English-only does not mean ASCII-only."**
- **PWA and mobile notifications before the first real community pilot:**
  - Installable PWA, Web Push, a service worker, Android, and iOS within its limits.
  - Permission onboarding and deep links.
  - Notifications for match reminders, match chat messages, confirmation requests, disputes, organizer assistance and upcoming broadcasts.
  - Push is never assumed to reach every device, and critical deadlines have fallbacks.
- **Organizer hierarchy, approved in principle:**
  - **Community organizer:** creates and runs eligible community competitions. Cannot grant official global rating changes. Cannot publish platform-wide broadcasts without authorization.
  - **Verified organizer:** passes approval and verification. May run competitions eligible for official ratings, subject to integrity requirements. Follows platform evidence and competition standards. Decisions can be appealed to the platform under defined conditions.
  - **Official organizer:** appointed by platform administration. Runs official platform competitions and seasons, to the highest standards, and stays subject to audit and independent review.
  - **To design:** application requirements, verification criteria, promotion and demotion, permission boundaries, organizer reputation, performance monitoring, suspension and appeal, conflict-of-interest policy.
  - **Never:** verification as a paid privilege by default, or automatic promotion based only on the number of events.
- **Stronger evidence standards:**
  - A policy each competition configures: identities, score, match identification where available, screenshot and recording requirements, deadlines, retention, access.
  - To investigate: exact and perceptual hashing, duplicate and similarity detection, metadata, suspicious patterns, reuse across matches.
  - **Automated analysis produces flags, never verdicts.** Legitimate reuse exists. Human review comes before serious sanctions.
  - The mutual confirmation principle stays non-negotiable.
- **Platform-level appeals and sanctions, approved in principle:**
  - Especially for Verified and Official competitions.
  - Grounds: fabricated evidence, impersonation, account sharing, match fixing, serious fraud, abuse of organizer permissions, referee conflicts of interest, serious integrity violations.
  - Kept distinct: competition penalties, eligibility restrictions, community moderation sanctions, temporary suspensions, permanent bans.
  - Serious sanctions need evidence, written reasons, authorized review and appeal. Nothing permanent comes from automated detection. Enforcement is proportional, with safeguards against false accusations.

### Requirements with the mechanism still open

- **Owner authority.**
  - Unrestricted, unaudited admin actions are a risk.
  - The platform must stay operational with no second admin.
  - Required: MFA, step-up, mandatory reasons, append-only tamper-protected audit, session monitoring, account recovery, emergency access, revocable permissions, admin action notifications.
  - Dual approval to be **evaluated** for: appointing a super admin, reversing finalized results, bulk deletion, permanent sanctions, critical security configuration.
  - Two models: (A) single owner early on, and (B) several admins later, with a path between them.
  - **No mechanism may permanently lock the legitimate owner out.**
- **KONAMI Custom Tournament and spectator mode.**
  - Validate before relying on it, using a three-device checklist.
  - Never build the platform around an unverified game feature.
  - Core operations work even if KONAMI changes or removes it.
- **Professional broadcasting is a distinguishing feature.**
  - Workflow to evaluate: players play → an authorized spectator, referee or operator watches on another device (if supported) → OBS → commentators → our overlays → delivered in our integrated player. The owner decides which matches.
  - The control room should eventually support: multiple sources, previews, switching where supported, intros, player and clan graphics, branding, scoreboard, series score, commentator graphics, sponsor graphics, intermission, technical interruption, upcoming and final graphics, replay and highlight management, scheduling, emergency termination.
  - Separate what the platform builds from what OBS and providers do. Do not recreate production software. A failed stream never invalidates a result.
- **Broadcast cost strategy:** zero or minimal cost, scalable managed, professional. Scenarios at 50, 100, 500, 1,000 and 5,000 viewers. Assumptions and price dates stated. **No paid subscriptions.**
- **pg-boss:** open, not unconditional. Compare it with BullMQ and the existing architecture. No two competing job systems.
- **Hosting:** undecided. Three configurations (development and testing, initial launch, growing community) with costs. Cost-effective during development, without sacrificing security or integrity. Nothing purchased.
- **Staff roles:** community moderator, competition moderator, referee, dispute reviewer, appeal reviewer, broadcast moderator, broadcast operator, platform admin, owner. Avoid role proliferation by using permissions and scopes.
  - A community moderator cannot change results.
  - Competition staff cannot access unrelated private conversations.
- **Brand:**
  - Not renamed.
  - Screening of companies, domains, handles, trademarks, language problems and search before any choice.
  - Preliminary screening is not legal clearance.
  - Nothing is registered.
- **Design v2:**
  - Still subject to approval.
  - Continue the direction with English-only versions, avoid the generic SaaS look, and cover the full product (Match Rooms, chats, evidence, confirmation, operations, clan encounters, Broadcast Center and control room, organizer workspace, admin).
  - **Attractive mockups are not proof that a workflow is complete.**
- **Roadmap:**
  - Push before the pilot.
  - Integrity before official ratings.
  - The full match workflow before official competitions.
  - Basic owner-controlled broadcasting considered for the initial launch.
  - Releases kept separate: development, internal alpha, closed pilot, public beta, official launch, professional broadcasting, long-term expansion, each with measurable criteria.
- **Decisions:** all remaining decisions grouped, in batches of 5–10, most critical first. Technical details are left to engineering judgment.

### Restrictions (in force)

Allowed: inspect, research, analyze, plan and update documentation.

Not allowed:

- Full feature implementation.
- Changing application code.
- Renaming.
- Replacing the stack.
- Activating paid services.
- Buying domains.
- Deploying.
- Merging into main.
- Irreversible architecture changes.

### Pillars

Competitive integrity, player communication, tournament operations, and professional owner-controlled broadcasting.

---

## Conflicts and open points (to settle with the owner)

1. **"The approved visual design" is not approved yet.**
   - The MATCHNIGHT direction was approved for exploration on 2 Dec. The owner then asked to drop it.
   - Two new directions followed. The light Dawrix v1 was rejected as "a blog". The dark Dawrix v2 was delivered on 15 Dec as six screens in Arabic and English and is waiting for his feedback.
   - To settle: is v2 now "the selected direction" that the directive refers to?
2. **The match model in the v2 screens is older than the directive.**
   - The v2 Match Centre shows one side submitting a game result and the other confirming or disputing it.
   - The draft (sections 9–11) asks for more:
     - Independent submissions from both sides, normalised to one result.
     - Blind mode as an option.
     - An automatic dispute case when the results conflict.
     - Silence never counts as agreement.
     - A full Match Room: check-in, room code, match chat, evidence, the assigned official, and "what you do next".
   - This does not break an approved rule. "The official score counts confirmed games only" still holds. The screen needs redesigning as a Match Room, and a dispute case screen needs adding.
3. **"Not a federation or sanctions system"** (approved earlier) against **"issue competition-specific disciplinary actions when authorized"** (draft, section 11).
   - These can coexist if discipline stays inside a single competition (warnings, forfeits, disqualification from that event) and never becomes a platform-wide sanctions register.
   - Needs the owner's confirmation.
4. **Scope.**
   - Phases 1–2 are done on `main`: accounts, players, clans, admin review.
   - The directive adds several systems, each the size of a phase: the competition engine, match rooms with dual submission, disputes, evidence storage, six chat channel types on WebSockets, ratings and seasons, extra staff roles, and live streaming.
   - These need ordering into phases. Phase 3 was "Organizers & Competitions".
5. **Game ID verification.**
   - Today the system has a `verified` field with no self-service path, and only admins can set it.
   - The directive asks for an evidence-based manual process.
   - The process itself (what evidence, who reviews it, how it is re-checked) needs the owner's decision.
6. ~~Clan history: check the schema~~ **Checked (Part 02).**
   - Membership history exists, because rows are kept with `left_at`. No migration is needed for "past clans".
   - Still open: **the clan's identity at the time of a match.** Name and TAG cannot change after approval, but the logo can. A historical roster snapshot should store the logo as it was, or results will show today's logo on old matches. Decide whether that matters.
7. **Chat moderation.**
   - Global chat and DMs need human moderators and a reporting policy.
   - Who moderates is an operational decision for the owner.
8. **The existing `moderator` role against the new "community moderator" and "dispute moderator" (Part 02).**
   - Today `moderator` reviews clan applications.
   - The directive names two different kinds of moderator.
   - Proposal:
     - Rename today's role in meaning only to **platform reviewer** (clan applications, Game IDs). The stored value stays the same, so no shipped code is renamed.
     - Add _community moderator_ (chat) as a separate platform role.
     - Add _dispute moderator_ as a role scoped to a competition.
   - Needs approval.
9. **Leaving a clan during a locked competition (Part 02).**
   - Today a player can leave or be kicked at any time. The leader must transfer leadership first.
   - Roster locking adds a question: while a clan is in a running competition, does the player
     - (a) stay blocked from leaving,
     - (b) leave the clan but stay locked out of joining another clan's lineup in that competition, or
     - (c) leave and the clan plays short or uses a substitute?
   - Option (a) changes an approved behaviour. Proposal: **(b)**. Leaving is always possible, and a player cannot appear for two clans in the same competition or season window.
   - Needs approval.
10. **"Competitive reputation" (Part 02) and the no-sanctions rule.**
    - If reputation counts no-shows, lost disputes or reports, it turns into a public sanctions score.
    - Proposal: reputation shows only positive, factual signals that a player can check: match completion rate and results confirmed on time. It is never a punishment ranking.
    - Needs the owner's definition.
11. **Platform owner role.**
    - It does not exist yet.
    - Proposal: one owner, able to grant and revoke platform admins, and it cannot be removed through the API. Every grant is audited.
12. **Who plays the knockout decider (Part 03).**
    - Approved rule: a knockout clan encounter that ends level needs a decider. The directive calls this "leader-based".
    - Earlier work recorded it as a decider "between the two leaders".
    - The v2 screens of 15 Dec say "between the two leading players". That is wrong, and the screens will be corrected.
    - To confirm:
      - Is it always the two **clan leaders**?
      - What happens if a leader is not in that encounter's lineup or is unavailable? Proposal: the co-leader, then a player the captain names before the deadline.
13. **Who is the "captain" (Part 03).** Proposal: the clan leader and co-leader by default. The leader can name one more lineup captain for each competition. Needs approval.
14. **Player pairing (Part 03).** Configurable, but the default needs choosing:
    - (a) slot 1 plays slot 1 in the submitted order,
    - (b) random pairing at reveal, or
    - (c) each captain picks in turn.
    - Proposal: (a) with hidden submission, because it is simple and fair once both lineups are hidden.
15. **Which rules count as "critical" (Part 03).**
    - Proposal: format, games per encounter, players per encounter, points and tie-breaks, eligibility, deciders, result deadline and dispute policy.
    - After registration opens, these change only by a new rule version that a platform admin approves. Every registered entry is notified.
16. **Scope for the first engine release (Part 03).**
    - Proposal: single elimination, round-robin and groups-then-knockout first, for players and clans.
    - Double elimination, Swiss, seasons and qualifiers come later. The model supports them from the start.
    - Needs approval.
17. **Time zone (open since November, now answered by the directive).**
    - Store UTC.
    - Each competition has a home time zone for its schedule.
    - Each user sees times in a time zone they chose, with the competition's time zone shown beside it where it matters.
18. **The eFootball room code (Part 04).**
    - We cannot create or check a room inside eFootball, because no API exists.
    - The Match Room can only offer a field for the host to type, plus a copy button.
    - What the game actually offers players (room ID and password in Friend Match, or adding each other as friends) should be confirmed by the owner, who knows the game. The field's label and help text follow from that.
19. **Who hosts (Part 04).**
    - Proposal: the higher seed hosts by default. A rule per competition can change this.
    - In clan encounters each individual game has its own host.
20. **What starts `in_play` (Part 04).**
    - There is nothing the platform can detect.
    - Proposal: the room moves to `in_play` when the host shares the code, or at the scheduled time plus a grace period, whichever comes first. The room never claims a game is live without that signal.
21. **No-show (Part 04).**
    - A no-show report only opens a case, with the check-in record and chat log as evidence.
    - A forfeit always needs an official's decision under the published rule. This matches the integrity rule that silence is never agreement.
22. **Release order affected by Part 04.**
    - The first Match Room release needs four things together: the real-time layer, the job scheduler, notifications, and evidence storage.
    - That is larger than "Phase 3" was. It should be planned as its own phase after the competition engine's core.
23. **Evidence originals and the media pipeline (Part 05).**
    - Evidence keeps the original bytes privately, with a hash. A re-encoded preview is made only for display.
    - Avatars and logos keep today's pipeline.
    - Retention needs deciding. Proposal: keep evidence until the competition is archived, plus the appeal window, plus 90 days; keep it longer while a case is open.
    - Needs approval, because it affects storage cost.
24. **What "mandatory evidence" means (Part 05).**
    - Proposal: per competition, as one of:
      - none,
      - **one final-score screenshot from each side** (the default), or
      - a screenshot plus a recording for finals or high-stakes stages.
    - Without the required evidence, a matching result still waits. It does not auto-finalize.
25. **Blind mode (Part 05).**
    - In blind mode neither side sees the other's claim before submitting their own, so "confirm the opponent's result" is disabled.
    - Proposal: blind mode is the **default for clan encounters and knockout stages**, and an option elsewhere.
    - Needs approval.
26. **A rejection with no counter-claim (Part 05).** Proposal: it opens a dispute at once (type: rejected claim). There is no "rejected and then nothing" state.
27. **Disciplinary actions (Part 05, and again point 3).**
    - Part 05 lists "apply authorized disciplinary actions" again.
    - Proposal, kept inside the approved "not a sanctions system" rule:
      - Actions are scoped to one competition: warning, game forfeit, encounter forfeit, removal from that competition.
      - Each action carries a written reason and can be appealed.
      - There is no platform-wide ban list from competition disputes. Platform bans remain a separate moderation tool for abuse.
    - Needs the owner's confirmation.
28. **Who the "higher-level reviewer" is (Part 05).**
    - Proposal: a platform **dispute team**, a platform role granted by the owner or an admin.
    - It takes escalated cases and appeals.
    - An official who ruled on a case can never hear its appeal.
29. **Token transport for the future Flutter app (Part 06).**
    - The current session cookie works for the website and for same-origin WebSockets.
    - A native app needs the same session sent as a bearer token.
    - Proposal: add it next to the cookie, with the same server-side session and revocation. Design it now, build it when the app starts.
    - Needs approval, because it touches the approved auth design.
30. **Chat retention and privacy (Part 06).**
    - Chat holds personal data.
    - Proposal:
      - Match and dispute chats are kept as long as the evidence they belong to (point 23).
      - DMs are kept until a user deletes their account, then anonymized.
      - Global chat is kept for 90 days, with reported messages kept until their report is handled.
    - A privacy policy and terms of use are needed before the chats launch.
    - Needs the owner's decision. Legal advice is recommended, because users are in several Arab countries with different data laws.
31. **Who moderates global chat and DMs (Part 06, and point 7 again).**
    - This must be settled before global chat goes live.
    - It needs a named team, working hours, and a response target for reports.
    - Proposal: global chat launches **after** the competition, match and dispute flows, with a small team of moderators chosen by the owner.
32. **Age (Part 06).**
    - Public chat and DMs between strangers raise child-safety questions, since many mobile players are young.
    - Proposal:
      - A minimum age in the terms of use.
      - DMs off by default for new accounts until they have played an official match.
      - Message requests always required between strangers.
    - Needs the owner's decision.
33. **Production email provider (Part 06).**
    - Needed before notifications rely on email.
    - The owner chooses the provider and the sending domain.
34. **KONAMI permission for broadcasting (Part 07). This is a blocker.**
    - KONAMI's public guidelines cover streaming only on listed platforms, and they do not cover tournament hosting.
    - The owner should get written guidance from KONAMI on four things:
      - (a) Running tournaments on our platform.
      - (b) Broadcasting them.
      - (c) Streaming through our own player or infrastructure.
      - (d) Sponsor graphics on gameplay.
    - Until then: Stage 1 only (the platform's YouTube or Twitch channel, embedded). No sponsor overlays on gameplay.
35. **Who owns the broadcast channel (Part 07).** Proposal: one official platform YouTube channel that the owner controls. Operators get access to that channel, never its credentials. A Twitch channel is optional as a second outlet.
36. **Broadcast consent (Part 07).**
    - Proposal: a competition's rules say whether its matches may be broadcast, and registering means accepting that.
    - For any individual match, a player can raise a privacy concern with staff (for example their face on camera). Showing faces is never required.
37. **Stream delay default (Part 07).**
    - Proposal: 3 minutes for broadcasts of matches still in progress in a competition, and 0 for finals watched only as a show.
    - Needs approval.
38. **Equipment and people (Part 07).**
    - Stage 1 needs at least one operator with a PC and OBS, and a way to capture the phone screen.
    - Budget and staffing are the owner's decision.
39. **Rating method and rules (Part 08).**
    - The Glicko-2 proposal and the rules table above need the owner's approval before any rating code is written.
    - The most visible choices are:
      - Player ratings count games played inside clan encounters.
      - Forfeits are not rated.
      - Repeat games between the same two players count for rating only 3 times in 30 days.
      - Seasons use a soft reset.
40. **MFA for privileged accounts (Part 08).**
    - Proposal:
      - **TOTP authenticator apps are required** for owner, admin, dispute-team and organizer accounts, with one-time recovery codes.
      - **Step-up** (enter the code again) before the most sensitive actions: granting roles, overturning a finalized result, deciding an appeal, releasing a prize, and the broadcast emergency stop.
      - Optional MFA for players.
    - This adds to the approved auth design, so it needs approval.
41. **Prizes and the law (Part 08).**
    - The platform only **records** prizes. Money and items move outside it.
    - Cash prizes in several countries raise tax and identity checks, and KONAMI's position on prize tournaments is unknown (point 34).
    - Proposal: launch with non-cash or sponsor-provided prizes, recorded only, after legal advice.
42. **Match highlights and editorial video (Part 08).** These are gameplay video, so they fall under the same KONAMI question as broadcasting (point 34). Until it is answered, highlights only link to the official platform channel.
43. **Editorial content (Part 08).**
    - News needs authors, review and a light CMS inside the admin area: draft, review, publish, with Arabic and English versions.
    - Proposal: a later release. Who writes is the owner's decision.
44. **Exports and analytics privacy (Part 08).**
    - Organizer exports contain personal data.
    - Proposal: exports limit fields to what is needed (usernames, display names, results). No emails. Every export is logged.
45. **Job system: pg-boss inside Postgres (Part 09).**
    - Proposal: pg-boss for every background job, enqueued in the same transaction as the change that causes it, which acts as the outbox.
    - It is a new dependency, so it needs approval. The justification is in Part 09, proposal 1.
46. **Hosting (Part 09).**
    - Nothing is deployed yet.
    - Options:
      - (a) A managed platform (for example Railway, Render or Fly) plus managed Postgres and Redis. Least work, slightly more cost.
      - (b) A VPS (for example Hetzner) with Docker. Cheapest, but we run the database ourselves.
    - Proposal: (a) at first, so backups and point-in-time recovery are handled for us.
    - The owner chooses, because this is recurring cost.
47. **Malware scanning (Part 09).**
    - Proposal: ClamAV as a job. It is free, but it needs memory (about 1–2 GB).
    - The alternative is a paid scanning API.
    - Needs a decision when evidence upload is built.
48. **Policies to write before launch (Part 09, with points 30 and 32).**
    - A privacy policy, terms of use, retention, account deletion (anonymize while keeping competition history), moderation and appeals.
    - These need the owner and legal advice. Engineering builds the controls, not the legal text.
