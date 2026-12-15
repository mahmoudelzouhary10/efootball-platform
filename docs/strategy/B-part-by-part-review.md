# B. Part-by-part strategic review

**Format.** Each of the ten directive parts gets 17 headings. The answers are short and specific to eFootball Mobile.

**IDs used:**

- REC-xxx: recommendation register.
- O-xx: owner decision register (doc L).
- AC- and S-: Part 05 acceptance criteria and Part 10 scenarios.

**Language.** The English-only decision applies to every part, so it is not repeated under each one.

---

## Part 01 — Product vision and architecture

1. **Assessment.** The vision is right and well bounded. It is honest about KONAMI: no API is assumed, and gameplay stays inside the game. The ambition ("competitive home", FACEIT-level) is credible only if integrity and the Match Room come first. The directive already says so.
2. **Strengths.**
   - Clear "no WhatsApp" goal.
   - A modular monolith with no microservices.
   - Flutter-ready API.
   - Explicit cumulative governance.
3. **Weaknesses.**
   - No target market size, success metrics or launch definition (now proposed in B §1 of the PRD; O-53).
   - No position on KONAMI's own new in-game Custom Tournament mode (v6.0). That mode is now a partial competitor and a possible tool.
4. **Missing features.**
   - An onboarding path.
   - A help centre.
   - A definition of "launch" (pilot first, then public).
5. **Missing business rules.**
   - What the platform guarantees versus what organizers guarantee (organizer tiers, REC-030).
   - What happens to data when a user leaves.
6. **Technical problems.** The first version of the source-of-truth architecture document is missing from the project (O-49).
7. **Operational problems.** One-person operation: the owner is also the only moderator, the only approver and the only broadcaster.
8. **Security.** Nothing specific to this part. Covered in Part 09.
9. **Scalability.** The year-1 assumptions (Part 09) are fine. Scale risk is people, not servers.
10. **UX.** "Match-first" belongs in the vision, not only in Part 10. The next action should be the first thing a signed-in player sees.
11. **Edge cases.**
    - eFootball season updates arriving in the middle of competitions (REC-026).
    - KONAMI changing the room or Friend Match flow.
12. **Simplify.** Treat "configurable team competitions" as clan encounters plus 1v1 until 2v2 is needed (REC-025).
13. **Expand.** Make the career record a stated pillar: every official match, across every organizer, forever.
14. **Remove or defer.** None.
15. **Alternatives.**
    - Position the platform as **complementary to KONAMI's official circuit**: a feeder and a community layer, not a rival.
    - Use the in-game Custom Tournament where it helps (spectating, REC-037).
16. **Dependencies.** Everything below.
17. **Decisions.** O-53 (success measures), O-49 (source of truth), O-110 (position towards KONAMI's in-game tournaments).

## Part 02 — Accounts, players and clans

1. **Assessment.** Solid. Much of it is already built and tested (Phases 1–2). The new requirements are mostly scoped roles, Game ID verification and clan competition features.
2. **Strengths.**
   - One account per person.
   - Membership history kept.
   - The Game ID is never self-verified.
   - Separation of duties.
3. **Weaknesses.**
   - The verification method is undefined.
   - "Reputation" has no definition and can drift into a sanctions score (O-10).
   - Nothing prevents account sharing or swapping the Game ID.
4. **Missing features.**
   - Free-agent status (REC-013).
   - Recruitment board and tryouts (REC-014).
   - Badges (REC-015).
   - Clan disband (already in the plan).
   - A roster availability grid.
5. **Missing business rules.**
   - Game ID change cooldown (REC-011).
   - What a clan's identity at match time means (O-6).
   - Rules for leaving during a locked competition (O-9).
   - Minimum age (O-32).
6. **Technical problems.**
   - Display names in any script inside an English UI need bidi isolation (REC-003).
   - Search needs Arabic normalization (REC-004).
7. **Operational problems.** A verification queue needs reviewers and a turnaround target.
8. **Security.**
   - Impersonation through look-alike names (REC-018).
   - Logo changes without review (REC-017).
   - Account takeover of privileged users (MFA, Phase 3A).
9. **Scalability.** None at this size.
10. **UX.**
    - The profile should lead with a verified badge and recent form.
    - Clan pages should look like a club page, not a member list.
11. **Edge cases.**
    - A sole leader leaving.
    - A Game ID reused after deletion.
    - A clan reaching its cap with invitations still open (handled).
    - A player banned during a competition.
12. **Simplify.** Keep one platform reviewer role for clan, Game ID and logo reviews.
13. **Expand.**
    - Clan season table.
    - Clan honours and trophies.
    - Clan history of rosters per season.
14. **Remove or defer.** Reputation until there is data (P2). Passkeys (REC-016, P2).
15. **Alternatives.** Verification by challenge code (REC-010) instead of a plain screenshot.
16. **Dependencies.**
    - Storage (verification evidence).
    - Real-time (clan chat).
    - Competition engine (rosters).
17. **Decisions.** O-5, O-6, O-8, O-9, O-10, O-11, O-32, O-50.

## Part 03 — Tournament and league engine

1. **Assessment.** The model is correct: one engine, many formats, versioned rules, a lifecycle checked on the server. The risk is scope. Every format at once would delay everything.
2. **Strengths.**
   - A shared model.
   - Hidden lineups.
   - The leader-based decider.
   - Critical-rule protection.
3. **Weaknesses.**
   - No rule templates, so every organizer writes rules from scratch.
   - Disconnection rules are not structured, though they cause most eFootball disputes.
   - No "game settings" concept.
4. **Missing features.**
   - Templates (REC-020).
   - Settings checklist (REC-021).
   - Disconnection rule options (REC-022).
   - Recurring blueprints (REC-023).
   - Series and circuits (REC-024).
   - Game version (REC-026).
5. **Missing business rules.**
   - Tie-breaks for groups (head-to-head first, or goal difference?).
   - What a bye or a withdrawal does to standings.
   - Late registration.
   - Substitutions inside an encounter.
6. **Technical problems.**
   - Bracket edge cases: odd counts, byes, withdrawals after the draw.
   - The rules JSON schema needs versioning.
7. **Operational problems.** Organizers need a dry-run or preview of the draw before publishing it.
8. **Security.** Organizers editing rules after registration (covered: admin approval). Draw manipulation needs a recorded seed and an audit trail.
9. **Scalability.** Fixture generation is cheap. Large round robins (for example 20 clans, 190 encounters) need paging in the UI.
10. **UX.** A wizard from a template. Bracket and standings pages that read well on a phone.
11. **Edge cases.**
    - A clan disbanding mid-competition.
    - A player banned mid-competition.
    - Both clans failing to submit lineups.
    - A decider needed when a leader is not on the roster.
12. **Simplify.** The first release has three formats (O-16).
13. **Expand.** Series with points across events (EFSC seasons).
14. **Remove or defer.** Double elimination, Swiss and GSL (REC-027).
15. **Alternatives.** Let organizers import a seeded list (CSV) for the first events, since EFSC already has rosters.
16. **Dependencies.**
    - Results interface (Phase 6).
    - Staff roles (3A).
    - Game ID verification (eligibility).
17. **Decisions.** O-12 to O-16, O-110, plus the template text (REC-020).

## Part 04 — Match Center

The full review is in doc M.

1. **Assessment.** This is the most important product surface, and the directive describes it well. What it lacks is eFootball-specific structure and speed on mobile.
2. **Strengths.**
   - A room per match.
   - Next action.
   - Room-code privacy.
   - UTC storage.
3. **Weaknesses.**
   - No push notifications before "later", even though push is what WhatsApp wins on.
   - Room codes are free text.
   - No match settings in the room.
4. **Missing features.** REC-031 to REC-040: next-action bar, structured room details, availability scheduling, push, calendar, structured issues, official-hosted spectated matches, share card, low-end phone budgets, offline-safe submission.
5. **Missing business rules.** The rescheduling window, who hosts (O-19), and what starts `in_play` (O-20).
6. **Technical problems.**
   - Push on iOS requires the app to be installed to the home screen.
   - Unreliable mobile connections, handled by idempotent retries (REC-040).
7. **Operational problems.** Officials need a live queue on tournament nights (REC-084).
8. **Security.** Room codes on screenshots and streams. Handled by REC-032, the operator checklist and redaction.
9. **Scalability.** 300 simultaneous rooms is fine for one instance.
10. **UX.** One action, a stepper, quick replies, a countdown. The layout is in M §3.
11. **Edge cases.**
    - The host's game crashes before sharing the code.
    - Wrong settings discovered after kick-off.
    - Both sides report a disconnect at once.
    - The opponent never joins the room.
12. **Simplify.** One room layout for 1v1 and for clan games. The parent encounter page is a summary.
13. **Expand.** Spectated official matches for finals (REC-037).
14. **Remove or defer.** None.
15. **Alternatives.** Fold in KONAMI's Custom Tournament for 8-player groups as an option once it has been tested (O-110).
16. **Dependencies.** Real-time, jobs, notifications, evidence storage, engine.
17. **Decisions.** O-18 to O-21, O-105, O-106.

## Part 05 — Result verification and dispute resolution

The full review is in doc E.

1. **Assessment.** The strongest part of the directive. The principles are right and the acceptance criteria are testable.
2. **Strengths.**
   - Claims are not results.
   - Silence is never agreement.
   - A dispute opens in one transaction.
   - Conflict-of-interest checks.
   - Appeals.
   - Atomic finalization.
3. **Weaknesses.**
   - No evidence standard.
   - No answer to a corrupt organizer.
   - No rule for platform-level fraud.
   - The owner is a single point of trust.
4. **Missing features.** Evidence standard (REC-050), reused-image detection (REC-051), platform appeal (REC-052), two-person rule (REC-053), abuse controls (REC-054), anti-delay rules (REC-055).
5. **Missing business rules.** The penalty scale (E §4), what counts as fraud (O-108), and frivolous disputes.
6. **Technical problems.**
   - Perceptual hashing needs a small worker job.
   - The two-person rule needs a pending-approval state on decisions.
7. **Operational problems.** Dispute staff on tournament nights, response targets, burnout. Name the staff before the pilot (O-54).
8. **Security.** Covered threat by threat in E §2.
9. **Scalability.** Disputes scale with staff, not servers. Target fewer than 5% of matches disputed.
10. **UX.** Claims side by side; prepared outcomes for officials; clear "what happens next" for the players.
11. **Edge cases.** See E §2 and the new scenarios S25 to S30.
12. **Simplify.** One dispute flow, with types as data, not separate flows.
13. **Expand.** Public transparency counts per competition (E §5).
14. **Remove or defer.** OCR or AI help (AC-20 allows it): defer to P3.
15. **Alternatives.** The official as witness through spectating (REC-037).
16. **Dependencies.** Storage, real-time, jobs, roles.
17. **Decisions.** O-23 to O-28, O-104, O-107, O-108.

## Part 06 — Real-time chat and notifications

1. **Assessment.** The design is good: one channel model, persistence, authorization on every send. The risk is launching global chat and DMs before moderation exists.
2. **Strengths.**
   - Append-only match and dispute chats.
   - Idempotent messages.
   - Recovery on reconnect.
3. **Weaknesses.**
   - Push is deferred, which undermines the main goal.
   - No multi-language moderation for user content in Arabic and other languages.
4. **Missing features.** Web push and the PWA (REC-034), quick replies (REC-060), filters (REC-063), an optional Telegram bot (REC-061).
5. **Missing business rules.** Who may DM whom (O-32), retention (O-30), how reports are handled.
6. **Technical problems.**
   - iOS web push limits.
   - Fan-out to everyone in global chat.
   - Bidi rendering of user text in an English UI.
7. **Operational problems.** Moderation shifts across time zones (late nights are the peak).
8. **Security.**
   - Channel authorization (S14, S15).
   - Spam bots.
   - Phishing links in DMs: show link previews only for trusted domains.
9. **Scalability.** Global chat is the heaviest load (Part 09 table).
10. **UX.** Calm live updates; unread counts; "jump to latest".
11. **Edge cases.**
    - A user blocked mid-conversation.
    - A dispute chat after the case closes (read-only).
    - A clan chat when the clan is disbanded.
12. **Simplify.** Launch with match, dispute, clan and competition chat only. Global chat and DMs come later (already in the plan).
13. **Expand.** Pushes that take you straight to the action ("Confirm 2–1?").
14. **Remove or defer.** Reactions and presence in global chat: P2.
15. **Alternatives.** None. The design is right.
16. **Dependencies.** 3A (notifications), the Redis adapter, the email provider.
17. **Decisions.** O-29 to O-33, O-105.

## Part 07 — Live streaming and Broadcast Center

The full review is in doc F.

1. **Assessment.** The control and integrity rules are right. The weakest point is capture from phones. The biggest unknown is KONAMI's position.
2. **Strengths.**
   - Owner control.
   - Separate broadcast status.
   - No fabricated data.
   - Provider abstraction.
3. **Weaknesses.** It assumes player capture, which is the hardest part for amateurs.
4. **Missing features.** Spectator-device capture (REC-070), remote commentary (REC-071), graphics pack (REC-072), highlights (REC-073), analytics (REC-074).
5. **Missing business rules.** Consent for minors; who owns the VODs; the rule that no sponsor graphic appears over gameplay before O-34.
6. **Technical problems.** YouTube API quota; the provider's status lags behind reality.
7. **Operational problems.** People and equipment (O-38). A checklist for every broadcast.
8. **Security.**
   - Stream keys never stored in Stage 1.
   - Overlay tokens.
   - Room codes on screen.
9. **Scalability.** Video scales with the provider. Our load is chat plus overlays.
10. **UX.** The Watch page shows the real status and the official score next to the video.
11. **Edge cases.**
    - The stream drops during a decider.
    - A wrong match is broadcast.
    - The provider takes the VOD down.
12. **Simplify.** Stage A only for the pilot.
13. **Expand.** Commentator kit generated from official data.
14. **Remove or defer.** Stage C until KONAMI answers and there is a budget.
15. **Alternatives.** The official's spectator device as the source.
16. **Dependencies.** Real-time, finalized results, the owner role.
17. **Decisions.** O-34 to O-38, O-106.

## Part 08 — Rankings, community and administration

1. **Assessment.** Glicko-2 is the right base. The community and administration scope is large, so it should be phased.
2. **Strengths.**
   - An auditable ledger.
   - Anti-farming.
   - Detect, don't punish.
   - Prizes recorded only.
3. **Weaknesses.**
   - Ratings without visible tiers are hard to read.
   - Community-tier events can feed fake ratings.
4. **Missing features.** Tiers (REC-080), seasons on the game's calendar (REC-081), open cups (REC-082), scrims (REC-083), tournament-day mode (REC-084), help centre (REC-085).
5. **Missing business rules.**
   - Which events are rated (O-104).
   - Tier names and boundaries.
   - Season rewards: badges only.
6. **Technical problems.** Recomputation after corrections (handled in Phase 7 and 8).
7. **Operational problems.** Editorial staffing; sponsor sales.
8. **Security.**
   - Ranking manipulation (S21).
   - Exports containing personal data (O-44).
9. **Scalability.** A daily rating job is fine.
10. **UX.** Ladders with tier bands; profiles with rating history.
11. **Edge cases.**
    - A player changing country to farm a weaker table (already limited).
    - A clan ladder after a disband.
12. **Simplify.** Community feed: facts only, no posts at first.
13. **Expand.** Season awards and broadcasts.
14. **Remove or defer.** Editorial CMS (Phase 10). Monetization (P3, O-109).
15. **Alternatives.** None.
16. **Dependencies.** Finalized results, corrections.
17. **Decisions.** O-39 to O-44, O-104, O-109.

## Part 09 — Security, automation and infrastructure

The full review is in doc I.

1. **Assessment.** A mature list. The proposals (pg-boss, R2, pino, staging) fit the size.
2. **Strengths.**
   - "Automation never decides."
   - Outbox in the same transaction.
   - Reconciliation that reports and never fixes.
   - Realistic costs.
3. **Weaknesses.**
   - Paid services were proposed before the owner's budget rule. The owner now forbids paid services without approval (REC-093).
   - The audit log is not tamper-evident.
4. **Missing features.** Hash-chained audit (REC-058), API versioning (REC-090), Postgres search (REC-091), cache revalidation (REC-092).
5. **Missing business rules.** Who holds production secrets; who may restore a backup.
6. **Technical problems.** None blocking.
7. **Operational problems.** One person on call. A runbook alone will not fix that.
8. **Security.** The two-person rule (REC-053) and the owner audited like everyone else.
9. **Scalability.** Fine for year 1.
10. **UX.** None.
11. **Edge cases.** A restore that overwrites newer data (keep restores separate and replay from the audit log).
12. **Simplify.** One worker process; no separate search engine.
13. **Expand.** None.
14. **Remove or defer.** Paid scanning API (use ClamAV first).
15. **Alternatives.** A VPS for staging to keep it free (O-46).
16. **Dependencies.** Hosting decision.
17. **Decisions.** O-45 to O-48, O-107.

## Part 10 — Final execution directive

1. **Assessment.** Clear, testable, and the 24 scenarios are good.
2. **Strengths.**
   - UI states required.
   - No fake data.
   - Fixtures isolated.
   - Phase reports with real test results.
3. **Weaknesses.**
   - RTL and LTR tests are now replaced by English-only, with bidi isolation of user content.
   - The test list misses evidence fraud and staff abuse (S25 to S30).
4. **Missing features.** None.
5. **Missing business rules.** A definition of done for the pilot versus the public launch.
6. **Technical problems.** None.
7. **Operational problems.** None.
8. **Security.** Add S25 to S30.
9. **Scalability.** None.
10. **UX.** Add "low-end Android" to the device test matrix (REC-039).
11. **Edge cases.** None beyond the above.
12. **Simplify.** None.
13. **Expand.** Visual regression in English at 1440 and 390.
14. **Remove or defer.** RTL test requirements (removed by REC-001).
15. **Alternatives.** None.
16. **Dependencies.** None.
17. **Decisions.** None beyond the plan's approval.
