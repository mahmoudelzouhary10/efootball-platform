# Phase 03 plan — competition engine (P03-E1, P03-E2)

- **Status:** plan for the owner's review. **No Phase 03 application code or migration exists or may be written until the owner approves this plan.**
- **Date:** 18 Dec 2026. Base: `main` at `c9e71e7` (after Game ID privacy, PR #5).
- **Decisions this plan applies (approved 18 Dec 2026):** O-16 B, O-13 C with the narrower result permission, O-9 B. Full text in `docs/decisions/owner-decision-register-v2.md`.
- **Decisions it preserves:** O-122 (verified Game ID eligibility), Game ID privacy (public views show verification status only), O-6 (roster snapshot), O-14 (slot-to-slot, hidden lineups), O-15 (critical rules), O-114/O-115 (organizer tiers), FR-CO-9 (standings from finalized results only).
- **Left pending, not assumed:** O-12 (decider participants, P06), O-18 (live challenge stays off), O-21, O-23 to O-28 (P05), and the points in §13.

## 0. Scope

**In Phase 03:**

- **P03-E1:** competitions, organizer tier limits, versioned rules with an evidence policy, critical-rule freeze and the versioned exception process, competition staff, templates.
- **P03-E2:** registration (individual and clan), waiting list, eligibility, clan rosters and locking with snapshots, captains, departures, seeding, audited draws, fixtures, single elimination, round robin, groups then knockout, round windows, standings, playoffs, and advancement from finalized results.

**Not in Phase 03, kept in their phases:**

| Item                                                                                                     | Phase |
| -------------------------------------------------------------------------------------------------------- | ----- |
| Live chat, presence, push                                                                                | P04   |
| Match Room, check-in, result submission and confirmation, evidence storage, disputes, officials' rulings | P05   |
| Clan encounter execution: lineup submission and reveal, game rooms, decider (O-12)                       | P06   |
| Appeals, corrections, reversal of a finalized result                                                     | P07   |
| Broadcasting                                                                                             | P08   |
| Ratings                                                                                                  | P09   |

Phase 03 defines the interfaces those phases plug into, so nothing in P05 to P07 needs a schema rewrite: the finalized-result record, the dependency model for advancement, and the lineup version rule.

**Consequence to know:** at the end of P03 a competition can be created, filled, locked, drawn and scheduled, but no match can produce a result, because result reporting is P05. Advancement is built and tested in P03 through the finalization service's internal interface (no route, no button). No staff "enter a result" shortcut is added, since that would be result entry outside the P05 integrity model.

## 1. Data model

One engine for individual and clan entries: **competition → stage → entry → fixture**. A fixture is one pairing. In a clan competition the fixture is the clan encounter; its individual games arrive in P06 as `fixture_games`. Matches and their rooms (P05) hang off fixtures and games.

All tables are owned by a new `competitions` module. Other modules are called through their services (clans, players, organizers, verification), never through their tables.

### 1.1 Tables

**`competitions`**

- `id`, `organizer_user_id` → `organizer_profiles`, `name`, `slug` (unique), `entry_type` (`individual` | `clan`), `visibility` (`public` | `unlisted`).
- `status` (see §2), `paused_from_status` (nullable), `cancel_reason`.
- `organizer_tier_at_creation`: `community` | `verified` | `official`. Limits are checked against the tier current at each transition; this column is for history.
- `requires_verified_game_id` (bool). Forced `true` when O-122 applies: official competitions, and rated competitions run by Verified organizers. Otherwise the organizer chooses.
- `capacity` (int, > 1), `confirmed_count` (int, ≥ 0, ≤ `capacity`), `waitlist_enabled`.
- `timezone` (IANA name, validated), `registration_opens_at`, `registration_closes_at`, `check_in_opens_at`, `check_in_closes_at` (nullable).
- `current_rule_version_id`, `rules_frozen_at`, `seeds_published_at`.
- `version` (optimistic lock), `created_at`, `updated_at`.

**`competition_rule_versions`** (insert-only)

- `id`, `competition_id`, `version_no` (unique per competition).
- `rules` (jsonb, validated by a strict Zod schema in `@efp/contracts`; see §1.3).
- `critical_hash`: a hash of the critical subset, used to detect critical changes.
- `created_by`, `created_at`, `published_at`.
- `exception_id` (nullable) → `rule_exceptions`. Required for any new version after the freeze.

**`rule_exceptions`** (the approved versioned exception process)

- `id`, `competition_id`, `from_version`, `to_version`.
- `requested_by`, `reason`, `approved_by`, `approved_at`.
- `notified_at`, `affected` (which rounds; what happens to them).
- Approval follows matrix §4: owner, admin or reviewer, with a reason. Every entry is notified before the version takes effect.

**`competition_staff`**

- `competition_id`, `user_id`, `role` (`competition_moderator` | `referee`), `can_decide_disputes`.
- `granted_by`, `granted_at`, `revoked_at`, `revoked_by`, `reason`.
- The organizer is implicit from `competitions.organizer_user_id`.
- A conflict check refuses an assignment when the staff member is an entrant or on a roster of the competition.

**`stages`**

- `id`, `competition_id`, `order` (unique per competition).
- `type` (`single_elimination` | `round_robin` | `groups` | `playoff`).
- `config` (jsonb, validated): legs, group count, group size, qualifiers per group, cross-seeding map, bye policy.
- `status` (`pending` | `seeded` | `drawn` | `in_progress` | `completed`).

**`entries`**

- `id`, `competition_id`, `entrant_type`, `player_profile_id` (nullable), `clan_id` (nullable).
- **CHECK:** exactly one entrant, matching `entrant_type`.
- `status` (`pending` | `confirmed` | `waitlisted` | `withdrawn` | `rejected` | `disqualified`), `waitlist_position`.
- `seed` (nullable), `registered_by`, `registered_at`, `withdrawn_by`, `withdrawn_at`, `withdraw_reason`, `version`.

**`entry_roster_members`** (clan entries; insert-only after lock)

- `id`, `entry_id`, `competition_id` (denormalized, for the uniqueness rule), `player_profile_id`.
- `added_by`, `added_at`, `removed_at` (only before lock).
- At lock: `locked_at`, plus the snapshot fields:
  - `clan_role_at_lock`, `display_name_at_lock`;
  - `game_id_verified_at_lock` (a boolean only, never the Game ID, per Game ID privacy).
- **Unique** `(competition_id, player_profile_id) WHERE removed_at IS NULL`: one player cannot sit on two entries of one competition. The row survives a departure, so the block holds after leaving (O-9).

**`entry_clan_snapshots`** (O-6)

- `entry_id` (PK), `clan_name`, `clan_tag`, `logo_media_id`, `taken_at`.

**`entry_roster_departures`** (O-9; the snapshot itself is never edited)

- `id`, `roster_member_id` (unique), `departed_at`, `kind` (`left` | `kicked`).
- `kicked_by` (nullable), `kick_reason` (**required** when `kicked`; CHECK), `clan_membership_id` (the membership row that ended).

**`entry_captains`** (O-13)

- `id`, `entry_id`, `roster_member_id`, `appointed_by`, `appointed_at`.
- `revoked_at`, `revoked_by`, `revoke_reason` (`leader_revoked` | `departed` | `competition_ended`).
- **Unique** `(entry_id) WHERE revoked_at IS NULL`: one captain at a time.

**`draws`** (insert-only)

- `id`, `stage_id` (unique; a redraw needs a rule exception and adds a row with `supersedes`).
- `algorithm`, `algorithm_version`, `seed` (32 bytes from a CSPRNG), `inputs` (jsonb: ordered entry ids, seeds, pots).
- `result` (jsonb), `performed_by`, `performed_at`, `supersedes`.

**`fixtures`**

- `id`, `stage_id`, `round`, `group_no` (nullable), `position`.
- `home_entry_id`, `away_entry_id` (nullable until their sources resolve).
- `home_source`, `away_source` (jsonb), one of:
  - `{entry}`,
  - `{winner_of: fixture_id}`, `{loser_of: fixture_id}`,
  - `{group_rank: [stage_id, group_no, rank]}`,
  - `{bye}`.
- `status` (§2), `window_opens_at`, `window_closes_at`, `version`.
- **CHECK:** a bye fixture has exactly one entry and is never `final`.
- **CHECK:** home ≠ away.

**`fixture_results`** (the authoritative finalized result; P03 defines it, P05 writes it)

- `fixture_id` (**PK**: at most one current result per fixture).
- `outcome` (`home` | `away` | `draw`).
- Individual: `home_goals`, `away_goals`. Clan: `home_games_won`, `away_games_won`, `home_game_goals`, `away_game_goals` (shown, never used to decide a clan encounter).
- `finalized_at`, `source` (`mutual_confirmation` | `official_ruling` | `forfeit_ruling`), `source_ref`, `rule_version_id`.
- **CHECK:** `outcome = 'draw'` only when the fixture's stage allows draws. A knockout clan encounter needs its decider (P06) before it can be final.
- A reversal (P07) archives the row into `fixture_result_history` and recomputes. It never edits in place.

**`advancement_ledger`**

- `fixture_id` (PK), `result_finalized_at`, `applied_at`, `job_id`.
- The exactly-once guard (§6).

**`standings`** (derived cache, rebuilt, never incremented)

- `stage_id`, `group_no`, `entry_id`, `rank` (nullable while unresolved), `shared_rank`, the computed columns, `computed_from` (count of results), `computed_at`.

**`playoffs`**

- `id`, `stage_id`, `group_no`, `tied_entries`, `purpose` (`title` | `qualification` | `seed`), `playoff_stage_id`.

### 1.2 Database constraints (beyond the ones above)

- `confirmed_count <= capacity`, maintained in the same transaction as entry status changes. The row lock on `competitions` serializes the last place.
- Partial unique `(competition_id, player_profile_id)` and `(competition_id, clan_id)` on `entries WHERE status IN ('pending','confirmed','waitlisted')`: no duplicate registration.
- `fixtures`: unique `(stage_id, round, group_no, position)`.
- `stages`: one `in_progress` stage per competition at a time unless the config allows parallel groups (partial unique).
- Triggers refuse `UPDATE`/`DELETE` on the insert-only tables: rule versions, draws, the snapshot columns of locked roster members, and departures.
- Status transitions are validated in the service (§2) and protected by a `version` compare-and-set, so two concurrent transitions cannot both win.

### 1.3 The rules document (versioned; the critical subset marked)

Critical fields (O-15) are frozen when registration opens:

- format and stages;
- eligibility, including `requires_verified_game_id`;
- capacity;
- points (default 3/1/0);
- the tiebreak order and the playoff procedure;
- qualification slots and cross-seeding;
- the bye policy;
- the seeding method and the draw procedure;
- roster size min/max;
- substitution limits and the reserve rule;
- games per encounter;
- deadline policies (result, no-show, disconnection);
- the evidence policy.

Non-critical fields can change with a new version and a changelog, without an exception: description, artwork, prize text, contact link.

## 2. States

**Competition**

```
draft → published → registration_open → registration_closed → [check_in] → seeding → drawn → in_progress → completed → archived
any of published..in_progress → paused → (back to paused_from_status)
any before completed → cancelled
```

- `published` requires a complete rule version, including the seeding method (published before registration).
- `registration_open` sets `rules_frozen_at`. From then on, a critical change needs an approved `rule_exception` and a new version.
- `seeding` ends with `seeds_published_at`. Actual seeds are published **before** the draw can run.
- `drawn` requires one `draws` row per stage that can be drawn now. A groups→knockout stage is drawn from its sources, not randomly, unless the rules say otherwise.
- Every transition: permission check in the transaction, `version` compare-and-set, audit row in the same `tx`, jobs enqueued in the same `tx`.

**Entry:** `pending → confirmed | rejected (reason)`; `confirmed ↔ waitlisted` (capacity); `confirmed → withdrawn` (before lock: leader or the individual; after lock: as the rules say); `confirmed → disqualified` (staff, 🔐 R).

**Clan roster:** `editable` (before lock) → `locked` (snapshot taken, at `registration_closed` or the rules' lock time). After lock only departures are recorded; the snapshot never changes.

**Fixture:** `awaiting_sources → scheduled → (P05: in_play, awaiting_result, disputed) → final`. Also `bye` (terminal; advances without a result) and `void` (staff, 🔐 R, only before play).

**Stage:** `pending → seeded → drawn → in_progress → completed`. A group is complete when all its fixtures are `final`.

## 3. Permissions (enforced in the transaction)

Competition operations follow matrix §5 (organizer and competition moderator **S**, admin ✓). Clan side, per O-13:

| Action                                                         | Leader                                 | Co-leader                   | Captain                     | Member                      | Individual entrant |
| -------------------------------------------------------------- | -------------------------------------- | --------------------------- | --------------------------- | --------------------------- | ------------------ |
| Register the clan                                              | ✓                                      | ✓                           | —                           | —                           | —                  |
| Edit the roster before lock                                    | ✓                                      | ✓                           | —                           | —                           | —                  |
| Withdraw the clan                                              | ✓                                      | —                           | —                           | —                           | —                  |
| Appoint or revoke the captain (one per competition)            | ✓                                      | —                           | —                           | —                           | —                  |
| Manage the lineup before its deadline (P06)                    | ✓ (explicit override before lock only) | ✓                           | ✓                           | —                           | —                  |
| Flag a problem; open a clan-level challenge                    | ✓                                      | ✓                           | ✓                           | —                           | —                  |
| Submit, confirm or reject an individual game's score (P05/P06) | only when playing that game            | only when playing that game | only when playing that game | only when playing that game | own game           |
| Register or withdraw self                                      | —                                      | —                           | —                           | —                           | ✓                  |

- The captain must be an eligible member of the locked roster with no departure when acting. This is checked on every action, not only at appointment.
- A captain cannot register or withdraw, change the roster, appoint a substitute captain, or overwrite a player's report.
- No role gains access to private evidence or chats beyond the existing matrix §6 and §7.
- `docs/security/permission-matrix-v2.md` §1 and §6 are updated to match.

## 4. Registration

1. Check eligibility in the transaction:
   - account active;
   - player profile present;
   - `requires_verified_game_id` → current identity `verified` (O-122);
   - the organizer's tier allows the size;
   - the clan is active;
   - the roster minimum can be met.

   The requirements are shown before the user submits.

2. `SELECT … FOR UPDATE` on the competition row. If `confirmed_count < capacity`, confirm and increment. Otherwise waitlist (if enabled) at the next position, or refuse with `COMPETITION_FULL`.
3. A withdrawal before lock promotes the first waitlisted entry in the same transaction (audited).
4. The unique partial indexes are the last line against duplicates. A violation maps to `ALREADY_REGISTERED`.

## 5. Draw and scheduling

**Seeding** (published method):

- `manual` (staff; each seed with a reason in the audit);
- `rating` (later, P09);
- `random_draw` (all unseeded).

The actual seeds are published before the draw.

**Reproducible draws:**

- Each algorithm is a pure function `(algorithm_version, seed, inputs) → result` in `packages/competition-engine` (no I/O, no clock).
- The `seed` comes from a CSPRNG at draw time, and is stored and published with the result.
- Anyone with the published inputs and seed can recompute; a test asserts the stored result equals the recomputation.
- No silent randomness anywhere else. No database id, registration time or insertion order is ever a tie-break.

**Algorithms:**

- **Single elimination:**
  - Bracket size is the next power of two.
  - Standard seed placement: 1 v 16, 8 v 9, 5 v 12, 4 v 13 … top half / bottom half.
  - Byes go to the top seeds (the published bye policy), and unseeded positions are drawn with the seed.
- **Round robin (Berger / circle method):**
  - With an odd count, one entry rests each round.
  - A rest is not a fixture and not a bye win.
  - Home/away alternate; `legs: 2` mirrors the rounds.
- **Groups:**
  - Pots by seed.
  - Snake or pot draw, as published.
  - Same-clan or same-country separation only if the rules publish it.
- **Groups → knockout:** knockout slots are `{group_rank}` sources with the published cross-seeding (A1 v B2, B1 v A2 …).

**Byes:**

- The bye fixture is `bye` from creation; the entry moves on.
- No game, score, win, goal, standing point or rating is created for it.

**Scheduling in P03:**

- Each round gets a window (`window_opens_at`, `window_closes_at`) in UTC.
- Times are shown in the viewer's zone (P02-06), with the competition's zone named in the rules.
- Exact match times and check-in are the Match Room (P05).
- Changing a published window is a rule exception when it is critical.

## 6. Results, standings and advancement

**Only authoritative finalized results move anything:**

- A finalized result is a `fixture_results` row, written only by the finalization service.
- In P05 that service is called by mutual confirmation and by an official's ruling; in P06 by the clan encounter aggregate. In P03 it has no route.

**Exactly once:**

1. The finalization service inserts `fixture_results` and enqueues `competition.advance` with `singletonKey = fixture_id`, in the **same transaction**.
2. The handler opens a transaction, locks the fixture and the dependent fixtures, then runs `INSERT INTO advancement_ledger (fixture_id) … ON CONFLICT DO NOTHING RETURNING`.
   - No row returned means the fixture was already applied, so the handler stops.
   - Otherwise it resolves every fixture whose source is `winner_of` / `loser_of` this one. When this result completes a group, it computes the group's standings and resolves `group_rank` sources, or creates a playoff when a tie decides a title, qualification or a consequential seed.
3. Standings are always **recomputed** from all finalized results of the group (pure function), never incremented. A duplicate job or a replay cannot double count.

**A dispute blocks only what depends on it:**

- A disputed or unresolved fixture simply has no `fixture_results` row.
- Fixtures whose sources point at it stay `awaiting_sources`.
- Every other branch, group and round continues.
- A group with an unresolved fixture shows provisional standings, marked provisional, and resolves none of its `group_rank` sources.

**Standings order (O-16, as approved):**

1. Points (3/1/0 by default; finalized fixtures only). A tied clan encounter in league or group play is a draw.
2. Head-to-head points among the tied entries. With three or more, a mini-table of the matches among them.
   - If this splits the set, each remaining smaller tied subset restarts from step 2, but **only when the set has shrunk**.
3. Overall difference:
   - individuals: goal difference, then goals scored;
   - clans: individual games won minus lost, then games won.
   - Football goals are never used to decide a clan encounter or a clan's rank.
4. If still tied:
   - for a title, a qualification place or a consequential seed: the pre-published sporting playoff (below);
   - otherwise, a **shared rank** (shown as "=3").

**Playoff procedure (published in the rules before registration):**

- **Two entries:** one decisive playoff fixture. An individual game must produce a winner by the game's own extra time and penalties. A clan playoff uses the decider (O-12, P06).
- **Three or more:**
  - Round 1: a single round robin of decisive games among the tied entries, ranked by wins, then by applying §6 step 2 to the playoff games.
  - Round 2: if all of them are still level (a cycle), the round is played once more.
  - Round 3: if still level after that, a knockout among them whose bracket is set by a **public, live, recorded draw**: announced in advance, seed published, audited. This is the only random step, and it is published in the rules, never silent.
  - Owner confirmation requested, §13.

## 7. Clan rosters, captains and departures (O-13, O-9)

**Lock:**

- The roster is locked at `registration_closed` (or the rules' lock time).
- The snapshot copies:
  - name, display name and role at lock;
  - verification **status** (never the ID);
  - the clan name, TAG and logo (O-6).

**Captain:**

- **Appointment:** leader only, from the locked roster (or the current roster before lock; it is re-checked at lock).
- **Revocation:** leader only, at any time, with a reason.
- **Automatic revocation** happens in the same transaction as a departure, and when the competition ends.

**Departure:**

- Leaving or a kick is a clan-module action. In the same transaction, the clans service calls `competitions.recordDeparture(membership)`, which for every locked roster row of that player in an unfinished competition:
  - inserts `entry_roster_departures` (a kick carries its reason, required);
  - revokes captain powers;
  - writes the audit row.
- The existing leadership-transfer rule still applies: a leader cannot leave without transferring.
- **Effects:**
  - no new appearance for the old clan, from the moment of departure;
  - the `(competition_id, player_profile_id)` unique index blocks any other entry in that competition;
  - joining a new clan for other competitions is allowed.
- **What a departure never does:**
  - edit completed results;
  - remove the player's right to report and dispute a game already under way (P05 keeps it);
  - erase a claim;
  - block the player's access to their own open case;
  - auto-forfeit.

**Unstarted game after departure (P06 executes; P03 provides the data):**

- Before lineup reveal: the captain or co-leader picks an eligible reserve from the locked roster.
- After reveal: an official authorizes the affected slot only. Other slots stay frozen, so there is no tactical reshuffle.
- No eligible reserve: the case goes to an official under the published substitution rule. Nothing is automatic.

**Lineup versions (rule defined now, used in P06):**

- A lineup carries `version`, and every edit sends the version it was based on.
- A mismatch is refused with `LINEUP_STALE`.
- A leader override is an explicit action, allowed only before lock, and audited.
- Opposing lineups stay hidden until a simultaneous reveal.

## 8. Worked examples

### 8.1 Knockout with 13 entries and three byes

- Bracket of 16, 3 byes (16 − 13), given to seeds 1, 2 and 3 by the published policy.
- **Round 1 (5 fixtures):** 8 v 9, 5 v 12, 4 v 13, 6 v 11, 7 v 10.
- **Byes:** 1, 2 and 3 have `bye` fixtures (1 v –, 3 v –, 2 v –). They create no score, no win and no rating.
- **Round 2 (4 fixtures), with sources:**
  - 1 v W(8/9);
  - W(4/13) v W(5/12);
  - 3 v W(6/11);
  - 2 v W(7/10).
- Seeds 1, 2 and 3 enter round 2 directly. Their round 2 opponents wait on round 1.
- **If 5 v 12 is disputed:** W(4/13) v W(5/12) stays `awaiting_sources`. The other three round 2 fixtures are scheduled as their sources finish.

### 8.2 League of five entries, ten fixtures

- Circle method with a rest slot: 5 rounds × 2 fixtures = **10** fixtures = C(5,2). Each entry rests exactly once.

| Round | Fixtures     | Rests |
| ----- | ------------ | ----- |
| 1     | B v E, C v D | A     |
| 2     | E v A, B v C | D     |
| 3     | A v D, E v C | B     |
| 4     | C v A, D v B | E     |
| 5     | A v B, D v E | C     |

- Every pair meets exactly once (10 fixtures), each entry rests exactly once, and no entry plays twice in a round. The letters are draw positions, so the published seed and draw decide who is A to E. A test (`round-robin.spec`) fixes this table and checks the same invariants for 2 to 20 entries, with home and away balanced within ±1.
- A rest is shown as "Rest", never as a win.

### 8.3 Three-way tie in a group (individuals)

- **Group of four.** A, B and C have 6 points each; D has 0. Head-to-head: A beat B, B beat C, C beat A.
- **Step 2:** the mini-table gives A 3, B 3, C 3. The set did not shrink.
- **Step 3:** overall goal difference: A +5, B +5, C +3. C is third. The set shrank from 3 to 2.
- **Restart step 2 for {A, B}:** A beat B, so A is first and B second.
- If A and B had drawn and had the same goal difference and goals scored, and 1st or 2nd decides qualification order (a consequential seed), they play the two-entry playoff. If both qualify and the order changes nothing, they share the rank.

### 8.4 TGU player leaves after the lineup reveal

- **Setting:** clan TGU v clan NRD, a five-game encounter. Lineups were revealed at 20:00. TGU's slot 3 player, Karim, who is also TGU's captain, leaves TGU at 20:10.
  1. In one transaction: membership ends (`left`), `entry_roster_departures` is inserted, the captain is revoked (`departed`), and the audit row is written. The locked snapshot is unchanged.
  2. Games 1 and 2 are already under way. Karim plays in neither, so nothing changes. If Karim's own game 3 had been under way, he would keep the right to report and dispute it.
  3. Game 3 has not started. Karim cannot appear. TGU's leader or co-leader asks for a reserve, and an official authorizes an eligible reserve **for slot 3 only**. Slots 4 and 5 cannot change.
  4. With no eligible reserve, the case goes to an official under the published substitution rule. No automatic forfeit.
  5. Karim may join another clan, but cannot be added to any entry of this competition.
- TGU now has no captain until the leader appoints one from the locked roster.

### 8.5 Two registrations for the last place

- Capacity 16, 15 confirmed. Clans X and Y submit at the same moment.
- Both transactions `SELECT … FOR UPDATE` the competition row. X takes the lock, confirms, and sets `confirmed_count = 16`. Y waits, reads 16, and is waitlisted at position 1 (or refused with `COMPETITION_FULL` without a waiting list).
- The CHECK `confirmed_count <= capacity` stops any path that skips the lock.
- **Test:** 20 parallel registrations for 1 place → exactly 1 confirmed, 19 waitlisted in a stable order, no gaps.

### 8.6 Stale lineup edit

- The captain and a co-leader both open lineup v3.
- The co-leader saves (v3 → v4).
- The captain saves based on v3 → `409 LINEUP_STALE`, with the current version shown. Nothing is overwritten. The captain reloads v4 and edits again.

### 8.7 Duplicate finalization

- **Two attempts to write the same result** (a retried request, or two officials): `fixture_results` has the fixture as PK, so the second insert fails. The finalization service maps it to "already final" when identical, and refuses it when different (only a P07 appeal can replace a final result).
- **The advance job runs twice** (pg-boss retry after a crash): the second `INSERT … ON CONFLICT DO NOTHING RETURNING` on `advancement_ledger` returns nothing and the job ends. The next round fixture has its entry set once.
- **Test:** run the handler 10 times in parallel → one ledger row, the downstream slot set once, standings equal a fresh recomputation.

### 8.8 One unresolved fixture

- Group B: 6 of 6 fixtures played, one disputed (no `fixture_results`).
- Group B standings show "provisional", and B1 and B2 stay unresolved.
- The knockout fixtures A1 v B2 and B1 v A2 stay `awaiting_sources`. Group A is final and its slots resolve.
- Every fixture that depends on neither keeps going.
- When the dispute is ruled (P05), the result is finalized, the advance job runs once, and B1 and B2 resolve.

## 9. Test cases (integration tests on real Postgres and Redis unless marked)

**Lifecycle**

- Every allowed transition.
- Every forbidden transition refused, with a stable code.
- Concurrent transitions: exactly one wins.
- Pause/resume returns to the right state.
- Cancel is audited.

**Rules**

- A version is created.
- A critical change after the freeze is refused without an exception.
- An exception creates a new version, notifies entries and is audited.
- Non-critical changes go through.
- The hash detects changes.

**Organizer tiers**

- Community size cap.
- Verified listing.
- Official: always an assigned referee who is not the organizer.
- A suspended organizer cannot create.

**Eligibility (O-122)**

- An unverified player is refused where verification is required and accepted elsewhere.
- A clan roster member who is unverified is refused for official competitions.
- The requirements are visible before submit.

**Registration**

- Duplicate registration.
- Last place under concurrency (8.5).
- Waitlist promotion on withdrawal.
- Withdraw permissions: leader only for clans.

**Rosters**

- Edits before lock by leader or co-leader; a captain or member is refused.
- The lock snapshots fields; the snapshot is immutable (a trigger refuses).
- No Game ID in the snapshot.
- The same player on two entries of one competition is refused.

**Captain**

- Leader-only appointment and revocation.
- One captain at a time.
- Revoked on departure in the same transaction.
- Captain powers refused when the captain has departed.

**Departures (O-9)**

- Leave and kick record a departure.
- A kick without a reason is refused.
- The snapshot is unchanged.
- The player is blocked from another entry in the same competition and allowed in a new clan for other competitions.
- The leadership-transfer rule still holds.

**Draw**

- Byes for 3 to 64 entries (property test, unit).
- The seed placement table.
- Reproducibility: stored result = recomputation.
- Seeds must be published before the draw.
- A draw is insert-only; a redraw only with an exception.

**Round robin**

- Invariants for 2 to 20 entries (unit, property).
- The 5-entry table (8.2).
- Two legs.

**Groups → knockout**

- Cross-seeding sources.
- Unresolved groups do not resolve slots.

**Standings (unit, pure)**

- 3/1/0.
- Head-to-head two-way.
- Mini-table three-way (8.3).
- The subset restart only on shrink.
- The clan variant ignores football goals.
- Shared rank.
- A playoff is created only for title, qualification or consequential seed.

**Advancement**

- Exactly once (8.7).
- A dispute blocks only dependents (8.1, 8.8).
- A bye advances with no result row.
- Replay after a crash.

**Privacy**

- Competition, entry, roster and standings responses never contain a Game ID (the PR #5 pattern: JSON, HTML and RSC with markers).

**Permissions**

- A table test of every §3 and matrix §5 cell (allowed and refused).

**e2e**

- Organizer creates and publishes.
- A player registers.
- A clan registers, locks and appoints a captain.
- The draw is shown.
- The bracket and table render on a phone.
- A bye shows as "Bye", a rest as "Rest".

## 10. Small PR boundaries (each its own draft PR, merged only with approval)

| PR     | Content                                                                                                                                                                       | Depends on       |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| P03-01 | `packages/competition-engine` (pure): seeding, bracket with byes, round robin, groups, standings, tiebreaks, playoff planning. Unit and property tests only; no schema        | —                |
| P03-02 | Schema and module skeleton: competitions, rule versions, exceptions, staff; lifecycle to `published`; organizer tier limits; audit                                            | P03-01           |
| P03-03 | Rule freeze and the versioned exception process; matrix §4 approval                                                                                                           | P03-02           |
| P03-04 | Individual registration, eligibility (O-122), capacity and waiting list with concurrency tests                                                                                | P03-02           |
| P03-05 | Clan registration, roster edits, lock and snapshots (O-6), captain (O-13), departures (O-9) through the clans service                                                         | P03-04           |
| P03-06 | Seeding publication, draws (insert-only, reproducible), stage and fixture generation, byes, round windows                                                                     | P03-01, P03-05   |
| P03-07 | Finalization interface, `fixture_results`, advancement job and ledger, standings cache, playoffs, groups → knockout                                                           | P03-06           |
| P03-08 | Web: organizer create and manage, public competition page, registration, roster and captain, bracket and table views (English UI, `<bdi>` for user content, viewer time zone) | P03-04 to P03-07 |

Each PR:

- updates `docs/tracker.md`;
- adds its integration tests;
- runs the full CI.

No PR merges without the owner's approval.

## 11. Security and integrity checks for every P03 PR

- Permission and resource checks inside the transaction.
- `AppError` codes from `@efp/contracts`, never renamed.
- Strict Zod schemas.
- Audit rows in the same `tx`.
- Jobs enqueued in the same `tx`.
- `Clock`, never `new Date()`.
- No Game ID in any public or competition response.
- No secret in job payloads, audit metadata or logs.

## 12. What changes in other documents

- `docs/decisions/owner-decision-register-v2.md`: O-16, O-13 and O-9 recorded as approved, with the owner's text.
- `docs/security/permission-matrix-v2.md`: §1 (captain) and §6 (results: only the two players; captain row narrowed).
- `docs/security/E-competitive-integrity-review.md`: "(or a captain)" removed from game submission.
- `docs/product/H-product-requirements-v2.md`: the captain and O-9 lines move from "proposal" to the approved rules.
- `docs/tracker.md`: points here.

## 13. Owner input still needed before or during P03

Only these block a part of implementation. Everything else in this plan follows approved decisions.

1. **Approval of this plan** — blocks all of P03.
2. **Multi-way playoff fallback (§6):** after two cycles of a round robin playoff, a public, recorded draw sets a knockout bracket. Confirm, or choose another sporting method. Blocks only the playoff part of P03-07.
3. **Organizer tier size caps (O-114):** the number for Community and Verified competitions. Blocks P03-02's cap check; a placeholder number will not be invented.
4. **Roster lock time default:** at `registration_closed` (proposed) or a separate published time. Organizers may choose within the rules either way. Blocks P03-05 defaults only.

Pending and **not** blocking P03: O-12 (P06), O-18, O-21, O-23 to O-28, O-31, O-106.
