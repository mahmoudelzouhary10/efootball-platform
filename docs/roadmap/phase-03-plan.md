# Phase 03 plan — competition engine (P03-E1, P03-E2)

- **Status:** direction **approved by the owner on 18 Dec 2026, with the corrections recorded here** (§13). Only **P03-01** is authorized for implementation. Every implementation PR needs the owner's separate approval before merging, and P03-02 onwards need their own authorization.
- **Date:** 18 Dec 2026. Base: `main` at `c9e71e7`.
- **Decisions this plan applies (approved 18 Dec 2026):** O-16 B, O-13 C with player-only score authority, O-9 B, and the section 13 decisions (pilot caps, roster lock, ranking and sporting playoffs). Full text in `docs/decisions/owner-decision-register-v2.md`.
- **Decisions it preserves:** O-122 (verified Game ID eligibility), Game ID privacy (public views show verification status only), O-6 (roster snapshot), O-14 (slot-to-slot, hidden lineups), O-15 (critical rules), O-114/O-115 (organizer tiers), FR-CO-9 (standings from finalized results only).
- **Left pending, not assumed:** O-12 (decider participants, P06), O-18 (the live challenge stays off), O-106, O-21, O-23 to O-28 (P05), O-31, and every engineering proposal marked as such in §14.

## 0. Scope

**In Phase 03:**

- **P03-E1:** competitions, organizer tier limits and pilot caps, versioned rules with an evidence policy, the critical-rule freeze and the versioned exception process, competition staff, templates.
- **P03-E2:** registration (individual and clan), waiting list, entry check-in, eligibility, clan rosters and locking with snapshots, captains, departures, seeding, audited draws, fixtures, single elimination, round robin, groups then knockout, round windows, standings, sporting playoffs, and advancement from finalized results.

**Not in Phase 03, kept in their phases:**

| Item                                                                                                                                        | Phase |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Live chat, presence, push                                                                                                                   | P04   |
| Match Room, match check-in, result submission and confirmation, evidence storage, disputes, officials' rulings (including walkover rulings) | P05   |
| Clan encounter execution: lineup submission and reveal, game rooms, decider (O-12)                                                          | P06   |
| Appeals, corrections, reversal of a finalized result                                                                                        | P07   |
| Broadcasting, including any in-platform streaming of playoffs                                                                               | P08   |
| Ratings, official global rankings                                                                                                           | P09   |

Phase 03 defines the interfaces those phases plug into, so nothing in P05 to P07 needs a schema rewrite: the revisioned finalized-result record, the dependency model for advancement, and the lineup version rule.

**Consequence to know:** at the end of P03 a competition can be created, filled, locked, drawn and scheduled, but no match can produce a result, because result reporting is P05. Advancement is built and tested in P03 through the finalization service's internal interface (no route, no button). No staff "enter a result" shortcut is added.

## 1. Data model

One engine for individual and clan entries: **competition → stage → entry → fixture**. A fixture is one pairing. In a clan competition the fixture is the clan encounter; its individual games arrive in P06 as `fixture_games`. Matches and their rooms (P05) hang off fixtures and games.

All tables are owned by a new `competitions` module. Other modules are called through their services (clans, players, organizers, verification, access), never through their tables. The pure rules (draws, brackets, round robin, groups, standings, playoffs, caps) live in `packages/competition-engine` (P03-01) and are called by the module.

### 1.1 Tables

**`competitions`**

- `id`, `organizer_user_id` → `organizer_profiles`, `name`, `slug` (unique), `entry_type` (`individual` | `clan`), `visibility` (`public` | `unlisted`).
- `status` (§2), `paused_from_status` (nullable), `cancel_reason`.
- `organizer_tier_at_creation`: `community` | `verified` | `official`, kept for history. Caps and permissions are checked against the tier current at each transition.
- `is_official`, `is_rated` (flags that drive O-122, §4).
- `requires_verified_game_id` (bool). Forced `true` when O-122 applies (§4); otherwise the organizer chooses.
- `capacity` (int, > 1), `confirmed_count` (int, ≥ 0, ≤ `capacity`), `waitlist_enabled`, `capacity_review` (`not_needed` | `pending` | `approved`, for Official and larger events, §13.1).
- `timezone` (IANA name, validated), `registration_opens_at`, `registration_closes_at`, `roster_lock_at` (nullable; §7), `entry_check_in_opens_at`, `entry_check_in_closes_at` (nullable; §2.2).
- `current_rule_version_id`, `rules_frozen_at`, `seeds_published_at`.
- `version` (optimistic lock), `created_at`, `updated_at`.

**`competition_rule_versions`** (insert-only)

- `id`, `competition_id`, `version_no` (unique per competition).
- `rules` (jsonb, validated by a strict Zod schema in `@efp/contracts`; §1.3).
- `critical_hash`: a hash of the critical subset only.
- `changelog` (required after the first version), `created_by`, `created_at`, `published_at`.
- `exception_id` (nullable) → `rule_exceptions`. **Required only when the version is created after the freeze and its `critical_hash` differs from the previous version's** (a database CHECK through a trigger compares the two hashes). Non-critical edits after the freeze are new versions with a changelog and an audit row, without an exception.

**`rule_exceptions`** (the approved versioned exception process; critical changes only)

- `id`, `competition_id`, `from_version`, `to_version`.
- `requested_by`, `reason`, `approved_by`, `approved_at`.
- `notified_at`, `affected` (which rounds; what happens to them).
- Approval follows matrix §4: owner, admin or reviewer, with a reason. Every entry is notified before the version takes effect.

**`competition_staff`**

- `competition_id`, `user_id`, `role` (`competition_moderator` | `referee`), `can_decide_disputes`.
- `granted_by`, `granted_at`, `revoked_at`, `revoked_by`, `reason`.
- The organizer is implicit from `competitions.organizer_user_id`.
- **Conflict checks run both ways, inside the transaction** (§3): a staff appointment is refused when the person is an entrant or on a roster of that competition, and a roster addition or individual registration is refused while the person holds a staff role there.

**`stages`**

- `id`, `competition_id`, `order` (unique per competition).
- `type` (`single_elimination` | `round_robin` | `groups` | `playoff`).
- `config` (jsonb, validated by the engine): legs, group count, group size (≤ 8), qualifiers per group, crossover map, bye policy.
- `status` (`pending` | `seeded` | `drawn` | `in_progress` | `completed`), `authoritative_draw_revision` (nullable).

**`entries`**

- `id`, `competition_id`, `entrant_type`, `player_profile_id` (nullable), `clan_id` (nullable).
- **CHECK:** exactly one entrant, matching `entrant_type`.
- `status` (`pending` | `confirmed` | `waitlisted` | `withdrawn` | `rejected` | `disqualified`), `waitlist_position`, `roster_state` (`editable` | `incomplete` | `locked`, clan entries).
- `checked_in_at` (entry check-in, §2.2), `seed` (nullable), `registered_by`, `registered_at`, `withdrawn_by`, `withdrawn_at`, `withdraw_reason`, `version`.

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

**`draws`** (insert-only; one row per draw revision)

- `id`, `stage_id`, `revision` (1, 2, …), **unique `(stage_id, revision)`**.
- `algorithm`, `algorithm_version`, `randomness` (32 bytes from a CSPRNG, published), `inputs` (jsonb: ordered entry ids, seeds, pots), `result` (jsonb).
- `performed_by`, `performed_at`, `exception_id` (required for revision ≥ 2), `supersedes_revision`.
- `stages.authoritative_draw_revision` names the one authoritative revision. Prior revisions stay, unchanged, for the audit trail.
- **Redraw limits:** a redraw is allowed only before any fixture of that stage has a match started (P05) or a result, only through an approved rule exception with a reason, and at most **two redraws per stage** (revision ≤ 3, CHECK). After that, only an owner-approved exception with a new stage can change pairings.

**`fixtures`**

- `id`, `stage_id`, `draw_revision`, `round`, `group_no` (**NOT NULL, `0` when the stage has no groups**), `position`.
- `home_entry_id`, `away_entry_id` (nullable until their sources resolve).
- `home_source`, `away_source` (jsonb), one of:
  - `{entry}`,
  - `{winner_of: fixture_id}`, `{loser_of: fixture_id}`,
  - `{group_rank: [stage_id, group_no, rank]}`,
  - `{bye}`.
- `status` (§2.3), `window_opens_at`, `window_closes_at`, `retired_at`, `retired_by_revision`, `void_reason`, `version`.
- **Unique `(stage_id, round, group_no, position) WHERE retired_at IS NULL`**: no duplicate position, with or without groups.
- **CHECK:** a bye fixture has exactly one entry. **CHECK:** home ≠ away.

**`fixture_results`** (authoritative finalized results; P03 defines it, P05 writes it, P07 may add revisions)

- `fixture_id`, `revision` (1, 2, …), **PK `(fixture_id, revision)`**, plus a partial unique index on `fixture_id WHERE is_current`: exactly one current revision.
- `outcome` (`home` | `away` | `draw`), the score fields:
  - individuals: `home_goals`, `away_goals`;
  - clans: `home_games_won`, `away_games_won`, `home_game_goals`, `away_game_goals` (shown, **never** used to decide a clan encounter or a clan standing).
- `finalized_at`, `source` (`mutual_confirmation` | `official_ruling`), `source_ref`, `rule_version_id`.
- **CHECK:** `outcome = 'draw'` only when the stage allows draws. A knockout clan encounter needs its decider (P06) before it can be final.
- Revision 1 comes from P05. A later revision exists only through an approved correction (P07); the earlier one stays, marked not current.

**`advancement_ledger`**

- **PK `(fixture_id, result_revision)`**, `applied_at`, `job_id`, `downstream` (jsonb: the slots it set).
- The exactly-once guard (§6). Keying by revision lets a future approved correction be reconciled against what revision 1 did.

**`standing_groups`** (one row per `(stage_id, group_no)`; the lock target)

- `stage_id`, `group_no`, `results_applied` (count), `complete` (bool), `computed_at`, `version`.

**`standings`** (derived cache, rebuilt, never incremented)

- `stage_id`, `group_no`, `entry_id`, `rank` (nullable while unresolved), `shared_rank`, the computed columns, `provisional`.

**`playoffs`**

- `id`, `stage_id`, `group_no`, `span_start`, `span_size`, `tied_entries`, `classes` (§6.3), `playoff_stage_id`, `created_from_results` (the set of result revisions it was computed from).
- **Unique `(stage_id, group_no, span_start)`**: two concurrent last results cannot create two playoffs for one tie.

### 1.2 Database constraints (beyond the ones above)

- `confirmed_count <= capacity`, maintained in the same transaction as entry status changes. The row lock on `competitions` serializes the last place.
- Partial unique `(competition_id, player_profile_id)` and `(competition_id, clan_id)` on `entries WHERE status IN ('pending','confirmed','waitlisted')`: no duplicate registration.
- `stages`: one `in_progress` stage per competition at a time unless the config allows parallel groups (partial unique).
- Triggers refuse `UPDATE`/`DELETE` on the insert-only tables: rule versions, draws, results (except flipping `is_current` through the correction path), the snapshot columns of locked roster members, and departures.
- Status transitions are validated in the service (§2) and protected by a `version` compare-and-set, so two concurrent transitions cannot both win.

### 1.3 The rules document (versioned; the critical subset marked)

Critical fields (O-15) are frozen when registration opens:

- format and stages;
- eligibility, including `requires_verified_game_id`;
- capacity;
- points (default 3/1/0);
- the ranking order and the playoff procedure (§6.2, §6.3);
- qualification slots and the crossover map;
- the bye policy;
- the seeding method and the draw procedure;
- roster size min/max, the roster lock time and the insufficient-roster policy (§7);
- substitution limits and the reserve rule;
- games per encounter and legs;
- deadline policies (result, no-show, disconnection, postponement);
- the evidence policy.

After the freeze, a change to any critical field needs an approved `rule_exception`. Any other edit (description, artwork, prize text, contact link) is a new version with a changelog and an audit row, with no exception. The same rule is stated in §1.1 and §2.1.

## 2. States

### 2.1 Competition

```
draft → published → registration_open → registration_closed → [entry_check_in] → seeding → drawn → in_progress → completed → archived
any of published..in_progress → paused → (back to paused_from_status)
any before completed → cancelled
```

- `published` requires a complete rule version (including the seeding method) and a passing engine validation: caps, formats and the projected schedule (§13.1). An Official event, or any event above the Verified caps, also needs `capacity_review = approved` by the owner.
- `registration_open` sets `rules_frozen_at`. From then on, only critical changes need an exception (§1.3).
- `registration_closed` locks clan rosters by default (§7). A separately published `roster_lock_at` may come later, but before the draw.
- `seeding` ends with `seeds_published_at`. Actual seeds are published **before** the draw can run.
- `drawn` requires an authoritative draw revision for every stage that can be drawn now. A groups → knockout stage is filled from its sources, not drawn randomly, unless the rules say otherwise.
- Every transition: permission check in the transaction, `version` compare-and-set, audit row in the same `tx`, jobs enqueued in the same `tx`.

### 2.2 Entry

- `pending → confirmed | rejected (reason)`; `confirmed ↔ waitlisted` (capacity); `confirmed → withdrawn` (before lock: leader or the individual; after lock: as the rules say); `confirmed → disqualified` (staff, 🔐 R).
- **Entry check-in** (optional, competition level, before the draw): a confirmed entry confirms it will take part. An entry that does not check in is withdrawn **before the draw**, with notice and an audit row, and the waiting list is promoted. No fixture exists yet, so nothing is forfeited. This is different from **match check-in** (P05 Match Room), which concerns one fixture or game.

### 2.3 Fixture, and what completes a group or stage

```
awaiting_sources → scheduled → (P05: in_play, awaiting_result, disputed) → final
                   scheduled → postponed → scheduled
bye (terminal)       void (terminal, league and group only)       retired (superseded draw revision)
```

- **Bye:** knockout only. Complete from creation; it moves its entry forward and creates no game, score, win, goal, point or rating.
- **Postponed:** the window moves (non-critical if the published deadline policy allows it; otherwise an exception). The fixture is incomplete, so its group or its dependents wait.
- **Void:** league and group fixtures only, staff with 🔐 R, under the published deadline policy (for example both sides absent). It completes the fixture with **no points and no result for anyone**, so it can never award an invented win, and the group can complete.
- **A void cannot strand a group:** the group is complete when every non-retired fixture is `final` or `void`.
- **Knockout fixtures are never voided:** a dependent slot needs a winner, so the fixture is resolved by a result or by an official's ruling under the published rules (P05). Until then only its dependents wait.
- **Retired:** fixtures of a superseded draw revision. They keep their rows, never count, and never block completion.
- **Stage:** `pending → seeded → drawn → in_progress → completed`. A stage is complete when all its groups, or all its knockout fixtures, are complete and every consequential tie has been resolved.

## 3. Permissions (enforced in the transaction)

Competition operations follow matrix §5 (organizer and competition moderator **S**, admin ✓). Clan side, per O-13 (matrix §6b):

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
- **Staff conflicts, both directions:** becoming staff while an entrant or roster member, or joining a roster (or registering) while staff, are both refused in the transaction. Clearing the conflict needs the staff grant revoked first, with a reason.
- **Official competitions** keep at least one assigned referee who is not the organizer and has no conflict. The check runs at `registration_open`, at the draw, and whenever staff or rosters change.
- No role gains access to private evidence or chats beyond the existing matrix §6 and §7.

## 4. Registration and eligibility

1. Check eligibility in the transaction:
   - account active, player profile present;
   - **O-122:** `requires_verified_game_id` is forced on for official competitions, for rated competitions run by Verified organizers, and for official competitive clan rosters (every roster member must hold a verified Game ID when added and again at lock). Official global rankings follow in P09. Community competitions that don't require verification stay open to unverified players.
   - the organizer's tier and the pilot caps allow the size (§13.1);
   - the clan is active; the person holds no staff role in the competition (§3);
   - the roster minimum can be met.

   The requirements are shown before the user submits.

2. `SELECT … FOR UPDATE` on the competition row. If `confirmed_count < capacity`, confirm and increment. Otherwise waitlist (if enabled) at the next position, or refuse with `COMPETITION_FULL`. Only confirmed entries count toward the cap; one clan uses one place.
3. A withdrawal before lock promotes the first waitlisted entry in the same transaction (audited), after its eligibility is checked again.
4. The unique partial indexes are the last line against duplicates. A violation maps to `ALREADY_REGISTERED`.

## 5. Draw and scheduling

**Seeding** (method published before registration):

- `manual` (staff; each seed with a reason in the audit);
- `rating` (later, P09);
- `random_draw` (all unseeded).

The actual seeds are published before the draw.

**Reproducible draws:**

- Each algorithm is a pure function `(algorithm_version, randomness, inputs) → result` in `packages/competition-engine` (no I/O, no clock, no hidden randomness). Inputs are not mutated.
- The randomness is 32 bytes from a CSPRNG at draw time, stored and published with the result. The engine expands it deterministically (SHA-256 in counter mode, with a context label per use) and shuffles with Fisher–Yates using unbiased rejection sampling.
- Anyone with the published inputs and randomness can recompute; a test asserts the stored result equals the recomputation.
- No database id, registration time or insertion order is ever a tie-break. Inputs are put in a canonical order (by entry id) before any draw, so the caller's order cannot change the result.

**Algorithms:**

- **Single elimination:**
  - Bracket size is the next power of two; byes = size − entries.
  - Standard seed placement (1 v 16, 8 v 9, 5 v 12, 4 v 13 …).
  - Seeded entries take seed numbers 1..s. Unseeded entries are drawn into the remaining seed numbers. Byes are the absent seed numbers at the bottom, so they fall to the top seed numbers: seeded entries first, then drawn unseeded entries when there are more byes than seeds ("unseeded byes").
  - Played fixtures = entries − 1.
- **Round robin (circle method):**
  - With an odd count, one entry rests each round; a rest is not a fixture and not a bye win.
  - Pairings per round come from the circle method. Home and away come from a fixed balance rule, so each entry's home and away totals differ by at most one in a single leg (exactly equal when the count is odd), and are exactly equal with two legs (the second leg mirrors the first). Strict alternation is not required.
- **Groups:** pots by seed, snake or pot draw as published, at most 8 entries per group. Same-clan or same-country separation only if the rules publish it.
- **Groups → knockout:** knockout slots are `{group_rank}` sources. The default crossover seeds all group winners, then all runners-up, and so on, into the standard bracket (two groups: A1 v B2, B1 v A2). If the default would pair two entries of the same group in the first round, the configuration is refused until an explicit, published crossover map is supplied.

**Byes:** the bye fixture is `bye` from creation; the entry moves on. No game, score, win, goal, standing point or rating is created for it.

**Scheduling in P03:**

- Each round gets a window (`window_opens_at`, `window_closes_at`) in UTC.
- Times are shown in the viewer's zone (P02-06), with the competition's zone named in the rules.
- Exact match times and match check-in are the Match Room (P05).

## 6. Results, standings and advancement

### 6.1 Advancement: only authoritative finalized results, exactly once

- A finalized result is the current `fixture_results` revision, written only by the finalization service (P05 mutual confirmation or an official's ruling; P06 the clan encounter aggregate). In P03 it has no route.
- **Enqueue:** the finalization service inserts the result revision and enqueues `competition.advance` with `singletonKey = fixture_id:revision`, in the **same transaction**.
- **Apply:** the handler opens a transaction and:
  1. takes the row lock on the affected `standing_groups` row (or, for a knockout fixture, on the fixture and its dependent fixtures), so updates to one group are serialized;
  2. runs `INSERT INTO advancement_ledger (fixture_id, result_revision) … ON CONFLICT DO NOTHING RETURNING`; no row returned → already applied, stop;
  3. resolves fixtures whose source is `winner_of` / `loser_of` this one;
  4. recomputes the whole group's standings from all current results (engine, pure), never incrementally;
  5. if the group is now complete, resolves `group_rank` sources, or creates a playoff. The `playoffs` unique key makes a second creation for the same tie a no-op.
- **Out-of-order and duplicate jobs:** every step reads the current state under the lock and recomputes, so the order in which jobs arrive does not matter, and a duplicate delivery stops at the ledger. Tests cover duplicates, reversed order, and two last results arriving at the same moment for one group.
- **Only dependents wait:** a fixture without a current result produces no advancement; slots that point at it stay `awaiting_sources`; every other branch, group and round continues. A group with an incomplete fixture shows provisional standings and resolves no `group_rank` source.
- **Corrections (P07):** a new result revision is a new ledger key. P07 reconciles its downstream against the `downstream` recorded for the earlier revision. Only dependent slots are affected.

### 6.2 Ranking order (O-16, as approved)

1. **Points:** 3 / 1 / 0 by default, from finalized fixtures only (void fixtures give none). A tied clan encounter in league or group play is a draw.
2. **Head-to-head points** among the tied entries: a mini-table of their meetings when there are three or more.
3. **Difference:** individuals, overall goal difference; clans, individual games won minus lost.
4. **Scored:** individuals, overall goals scored; clans, individual games won.

**How the criteria are applied:** within a tied set, criteria are tried in order from step 2.

- **The set separates:** when a criterion separates some entries, their places are frozen. Each strictly smaller set that is still tied restarts at **head-to-head**.
- **The set does not shrink:** the next criterion is used.

So when difference narrows three entries to two, those two go back to head-to-head before goals scored (§8.3). Football goals are never used for clan standings or to decide a clan encounter.

### 6.3 Unresolved ties and sporting playoffs

- A tie is resolved only when it affects a **title, a qualifying place or a consequential seed**. Each position carries a published class (for example `title`, `seed-2`, `qualify`, `out`). A tie whose positions all have the same class is a **shared rank** ("=5").
- **Two tied entries:** one decisive fixture.
- **Three or four tied entries:** a decisive mini-league (every game must produce a winner by the game's own rules).
  - Rank by wins, then head-to-head wins, with the same restart rule as §6.2.
  - Any subset of at least three that is still tied, cyclic and consequential plays the mini-league **once more, at most**. Settled positions are never replayed. The two-round limit is counted for the whole tie and is **not reset** when the subset shrinks.
  - When only two remain tied, they play one decisive fixture.
- **Five or more, or still tied after the mini-league limit:** a published knockout with the placement matches needed to resolve every consequential slot.
  - A public, recorded, reproducible draw sets **pairings only**.
  - In each round the pool is paired; with an odd pool, one entry sits out that round.
  - If fewer winners than remaining places: the winners take places, and the losers, plus the one sitting out, play on for the rest.
  - Otherwise: the losers are out, and the winners, plus the one sitting out, play on for the same places.
  - The entry that sits out therefore always plays again before it can take or lose a place. No lottery or bye alone ever awards a contested place.
  - Once the qualifiers are known, they play for their order only if the order matters (different classes).
- In-platform streaming of playoffs is outside P03.

The owner's cases are the engine's tests (§8.9).

## 7. Clan rosters, captains and departures (O-13, O-9)

**Roster lock (approved policy, §13.2):**

- Rosters lock by default when registration closes. A separately published `roster_lock_at` may follow registration close, but must come before the draw. The policy is frozen when registration opens.
- **At the lock, under the competition row lock and before the snapshot:**
  1. waitlist promotions are resolved;
  2. eligibility, clan membership, Game ID verification (O-122) and staff conflicts are checked again for every roster member;
  3. only then is the snapshot taken.
- **No silent late additions:** any addition after the lock is a visible, audited exception under the published substitution rule.
- **The roster lock is not the lineup deadline.** The roster lock is once per competition. Each fixture has its own later lineup deadline (P06), and a lineup can only use the locked roster.

**Snapshot:**

- name, display name and role at lock;
- verification **status** (never the ID);
- the clan name, TAG and logo (O-6).

**Insufficient roster (no automatic forfeit):**

- **At the lock:** an entry below the roster minimum is marked `incomplete`. The draw cannot run until staff resolve each such entry with an audited decision under the published rule: withdraw it before the draw (no fixture exists, so nothing is forfeited, and the waiting list is promoted), or approve a listed, eligible late addition if the rules allow it.
- **After the lock:** if departures leave a clan with fewer eligible players than a fixture needs, the case goes to an official before that fixture's lineup deadline. The official decides under the published rule (reserves, a permitted late addition, a reschedule within the window, or a ruling) with a cited rule and a written reason. Nothing is decided by the system alone.

**Captain:**

- **Appointment:** leader only, from the locked roster (or the current roster before lock; it is re-checked at lock).
- **Revocation:** leader only, at any time, with a reason.
- **Automatic revocation:** in the same transaction as a departure, and when the competition ends.

**Departure (O-9 rights, confirmed):**

- Leaving or a kick is a clan-module action. In the same transaction, the clans service calls `competitions.recordDeparture(membership)`, which for every locked roster row of that player in an unfinished competition:
  - inserts `entry_roster_departures` (a kick carries its reason, required);
  - revokes captain powers;
  - writes the audit row.
- The existing leadership-transfer rule still applies: a leader cannot leave without transferring.
- **Effects:**
  - no new appearance for the old clan, from the moment of departure;
  - the `(competition_id, player_profile_id)` unique index blocks any other entry in that competition;
  - joining a new clan for other competitions is allowed.
- **The departed player keeps:**
  - completed results, unchanged;
  - the right to report and dispute a game already under way (P05);
  - every claim they made (a kick cannot erase it);
  - access to their own open cases.
- Nothing forfeits automatically.

**Unstarted game after departure (P06 executes; P03 provides the data):**

- **Before lineup reveal:** the captain or co-leader picks an eligible reserve from the locked roster.
- **After reveal:** an official authorizes the affected slot only. Other slots stay frozen, so there is no tactical reshuffle.
- **No eligible reserve:** the insufficient-roster rule above.

**Lineup versions** (rule defined now, used in P06):

- A lineup carries `version`, and every edit sends the version it was based on.
- A mismatch is refused with `LINEUP_STALE`.
- A leader override is an explicit action, allowed only before lock, and audited.
- Opposing lineups stay hidden until a simultaneous reveal.

## 8. Worked examples

The engine outputs for these are produced and fixed by P03-01's tests.

### 8.1 Knockout with 13 entries and three byes

- Bracket of 16, 3 byes (16 − 13), given to seed numbers 1, 2 and 3 by the published policy.
- **Round 1 (5 played fixtures):** 8 v 9, 5 v 12, 4 v 13, 6 v 11, 7 v 10.
- **Byes:** 1, 2 and 3 each have a `bye` fixture. They create no score, no win and no rating.
- **Round 2 (4 fixtures), with sources:**
  - 1 v W(8/9);
  - W(4/13) v W(5/12);
  - 3 v W(6/11);
  - 2 v W(7/10).
- Rounds 3 and 4 have 2 and 1 fixtures: **12 played fixtures** in all (13 − 1).
- **If 5 v 12 is disputed:** W(4/13) v W(5/12) stays `awaiting_sources`; the other branches continue.

### 8.2 League of five entries, ten fixtures

Circle method with a rest slot: 5 rounds × 2 fixtures = **10** fixtures = C(5,2), and each entry rests exactly once.

| Round | Pairings | Rests |
| ----- | -------- | ----- |
| 1     | B–E, C–D | A     |
| 2     | A–E, B–C | D     |
| 3     | A–D, C–E | B     |
| 4     | A–C, B–D | E     |
| 5     | A–B, D–E | C     |

- Home and away come from the balance rule, so every entry has exactly two home and two away fixtures. The engine's output, with orientation, is fixed by a test.
- The letters are draw positions; the published randomness decides who is A to E.
- A rest is shown as "Rest", never as a win.

### 8.3 Ranking with a restart at head-to-head (the owner's example)

- **Results:** A 1–0 B, B 3–2 C, C 1–0 A, A 5–0 D, B 5–0 D, C 3–0 D.
- **Points:** A, B and C have 6 each; D has 0.
- **Head-to-head among A, B, C:** 3 points each. The set does not shrink.
- **Goal difference:** A +5 (6 for, 1 against), B +5 (8 for, 3 against), C +3 (6 for, 3 against). C is third; the set shrinks to {A, B}.
- **Restart at head-to-head for {A, B}:** A beat B, so A is first, even though B scored more overall (8 against 6).

### 8.4 A player of TGU (The GhostUnit) leaves after the lineup reveal

- **Setting:** TGU v NRD, a five-game encounter. Lineups were revealed at 20:00. TGU's slot 3 player, Karim, who is also TGU's captain, leaves TGU at 20:10.
  1. **One transaction:** membership ends (`left`), the departure is recorded, the captain is revoked (`departed`), and the audit row is written. The locked snapshot is unchanged.
  2. **Games already under way:** games 1 and 2 are under way, and Karim plays in neither, so nothing changes. Had his own game 3 been under way, he would keep the right to report and dispute it.
  3. **Karim's unstarted game:** game 3 has not started, and Karim cannot appear. An official authorizes an eligible reserve **for slot 3 only**. Slots 4 and 5 cannot change.
  4. **No eligible reserve:** the insufficient-roster rule (§7). No automatic forfeit.
  5. **Karim's position:** he may join another clan, but cannot be added to any entry of this competition.
- **After the departure:** TGU has no captain until its leader appoints one from the locked roster.

### 8.5 Two registrations for the last place

- **Setting:** capacity 16, with 15 confirmed. Clans X and Y submit at the same moment.
- **Under the lock:** both transactions `SELECT … FOR UPDATE` the competition row. X takes the lock, confirms, and sets `confirmed_count = 16`. Y waits, reads 16, and is waitlisted at position 1 (or refused with `COMPETITION_FULL` if there is no waiting list).
- **Safety net:** the CHECK `confirmed_count <= capacity` stops any path that skips the lock.
- **Test:** 20 parallel registrations for 1 place → exactly 1 confirmed, 19 waitlisted in a stable order with no gaps.

### 8.6 Stale lineup edit

- The captain and a co-leader both open lineup v3. The co-leader saves first (v3 → v4).
- The captain's save, based on v3, gets `409 LINEUP_STALE`, and nothing is overwritten.

### 8.7 Duplicate finalization and out-of-order jobs

- **Same result written twice:** the second insert of revision 1 for the same fixture fails on the PK. The service reports "already final" when the two are identical, and refuses when they differ (only a P07 correction adds revision 2).
- **Advance job run twice:** the second run stops at the `advancement_ledger` key `(fixture_id, 1)`.
- **Two group fixtures finalized at the same moment, each the group's last:** both handlers queue on the `standing_groups` row lock. The first one sees the group incomplete. The second sees it complete and creates the playoff once, and a third attempt is a no-op on the `playoffs` key.

### 8.8 One unresolved fixture

- **The situation:** group B has one disputed fixture, which has no current result.
- **Group B:** standings are provisional, and B1 and B2 stay unresolved. The knockout fixtures A1 v B2 and B1 v A2 stay `awaiting_sources`.
- **Everything else continues:** group A is complete and its slots resolve. Every fixture that depends on neither group keeps going.
- **When the dispute is ruled (P05):** the advance job runs once, and B1 and B2 resolve.

### 8.9 The owner's playoff cases (engine tests)

1. **Four tied for two places, one clear winner:**
   - Mini-league: D beats A, B and C; A beats B, B beats C, C beats A. D qualifies with 3 wins.
   - A, B and C are a cyclic subset of three, still tied for the one remaining place, so only they play the mini-league once more.
2. **Three still tied for two places after the limit:**
   - The draw pairs A v B, and C sits out. One winner is fewer than two places, so the winner qualifies.
   - The loser plays C for the remaining place.
   - The two qualifiers play for their order only if seed order matters.
3. **Four still tied for three places, knockout fallback:**
   - Two semifinals are drawn. Two winners are fewer than three places, so both advance.
   - The two semifinal losers play for third.
4. **Ranking:** the §8.3 example. A is ahead of B on their direct meeting, although B scored more overall.

## 9. Test cases

P03-01 (pure engine): unit and property tests. P03-02 onwards: integration tests on real Postgres and Redis.

- **Engine (P03-01):**
  - **Caps:** the approved caps and their boundaries (64 / 65, 16 / 17 clans, 256 / 257, 64 / 65 clans, round robin 16 / 17 and 32 / 33, group of 8 / 9). Official events are flagged for capacity review, not refused.
  - **Projected schedule:** legs and games per clan encounter.
  - **Formats:** odd leagues, double legs, balanced home and away totals. Non-power-of-two brackets, seeded and unseeded byes, 13 entries giving 3 byes and 12 played fixtures.
  - **Groups:** allocation, and crossover with refusal of same-group first-round pairs.
  - **Standings:** the restart rule, clan scoring that ignores football goals, incomplete results (provisional), void fixtures, shared ranks.
  - **Playoffs:** every §8.9 case.
  - **Determinism:** reproducibility for identical inputs and randomness, and inputs never mutated.
- **Lifecycle and rules (P03-02/03):**
  - transitions;
  - critical change refused without an exception, while a non-critical change is versioned without one;
  - the hash comparison.
- **Registration, eligibility and caps (P03-04):** O-122 cases (official, rated Verified, official clan rosters), the last place under concurrency, waitlist promotion with an eligibility recheck, and entry check-in.
- **Rosters, captain and departures (P03-05):**
  - the lock recheck sequence and no silent late additions;
  - an incomplete roster blocks the draw until it is resolved;
  - snapshot immutability, and no Game ID in it;
  - staff conflicts both ways;
  - the O-9 rights.
- **Draws (P03-06):**
  - revisions and the single authoritative revision;
  - the redraw limit;
  - superseded fixtures retired;
  - no duplicate positions with `group_no = 0`.
- **Advancement (P03-07):**
  - exactly once;
  - duplicate and out-of-order deliveries;
  - two concurrent last results with one playoff;
  - result revisions;
  - a void league fixture completes its group;
  - only dependents wait.
- **Privacy:** competition, entry, roster and standings responses never contain a Game ID (the PR #5 pattern).
- **Permissions:** a table test of every §3 and matrix §5 and §6b cell.

## 10. Small PR boundaries (each its own draft PR; each merge and each next PR needs the owner's approval)

| PR         | Content                                                                                                                                                                                                                                                                                                                    | Depends on       |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| **P03-01** | `packages/competition-engine` (pure TypeScript): caps and configuration validation, projected schedule, draw randomness, brackets with byes, round robin, groups and crossover, standings and ranking, the playoff procedure. Unit and property tests. No API, database, migration, UI or job. **Authorized 18 Dec 2026.** | —                |
| P03-02     | Schema and module skeleton: competitions, rule versions, exceptions, staff; lifecycle to `published`; caps through the engine; audit                                                                                                                                                                                       | P03-01           |
| P03-03     | Rule freeze and the versioned exception process (critical changes only); matrix §4 approval                                                                                                                                                                                                                                | P03-02           |
| P03-04     | Individual registration, eligibility (O-122), capacity, waiting list and entry check-in with concurrency tests                                                                                                                                                                                                             | P03-02           |
| P03-05     | Clan registration, roster edits, lock sequence and snapshots (O-6), insufficient rosters, captain (O-13), departures (O-9), staff conflicts both ways                                                                                                                                                                      | P03-04           |
| P03-06     | Seeding publication, draw revisions, stage and fixture generation, byes, round windows, retirement of superseded fixtures                                                                                                                                                                                                  | P03-01, P03-05   |
| P03-07     | Finalization interface, result revisions, advancement job and ledger, group locks, standings cache, playoffs, groups → knockout; database and job retry tests                                                                                                                                                              | P03-06           |
| P03-08     | Web: organizer create and manage, public competition page, registration, roster and captain, bracket and table views (English UI, `<bdi>` for user content, viewer time zone)                                                                                                                                              | P03-04 to P03-07 |

Each PR updates `docs/tracker.md`, adds its tests and runs the full CI.

## 11. Security and integrity checks for every P03 PR

- Permission and resource checks inside the transaction.
- `AppError` codes from `@efp/contracts`, never renamed.
- Strict Zod schemas.
- Audit rows in the same `tx`; jobs enqueued in the same `tx`.
- `Clock`, never `new Date()`.
- No Game ID in any public or competition response.
- No secret in job payloads, audit metadata or logs.

## 12. What changed in other documents

- `docs/decisions/owner-decision-register-v2.md`: O-16, O-13 and O-9 approved; the section 13 decisions of 18 Dec 2026 recorded.
- `docs/security/permission-matrix-v2.md`: §1 (captain), §6 (results: only the two players) and §6b (clan entries).
- `docs/security/E-competitive-integrity-review.md` and `docs/product/H-product-requirements-v2.md`: reconciled with O-13 and O-9.
- `docs/tracker.md`: points here.

## 13. Owner decisions on the plan (approved 18 Dec 2026)

### 13.1 Pilot caps (configurable; operating limits pending load tests)

| Format                                                | Community                  | Verified                    |
| ----------------------------------------------------- | -------------------------- | --------------------------- |
| Single elimination, or groups followed by knockout    | 64 individuals or 16 clans | 256 individuals or 64 clans |
| Standalone round robin (either entry type)            | 16 entries                 | 32 entries                  |
| One group within a multi-stage competition (any tier) | at most 8 entries          | at most 8 entries           |

- Only confirmed entries count; one clan uses one place.
- The projected schedule (rounds, fixtures, and games, including legs and games per clan encounter) is validated before publishing.
- Official events stay under the owner's control. Any Official event, and any event larger than these caps, is flagged for an explicit capacity review before it can be published.

### 13.2 Roster lock

- Rosters lock by default when registration closes. A separately published lock time may follow registration close, but must precede the draw. The policy is frozen when registration opens.
- At the lock, in order:
  1. waitlist promotions are resolved;
  2. eligibility, membership, verification and staff conflicts are checked again;
  3. the snapshot is taken.
- No silent late additions.
- The lock is distinct from each fixture's later lineup deadline.
- The O-9 rights after departure and the insufficient-roster policy without automatic forfeits are in §7.

### 13.3 Ranking and sporting playoffs

As in §6.2 and §6.3, with the owner's four cases as tests (§8.9).

### 13.4 Still needed from the owner

Nothing blocks P03-01. Before P03-02 starts: the owner's review of the P03-01 draft PR and a separate authorization for P03-02.

## 14. Status of each item

- **Approved owner policy:**
  - O-16, O-13, O-9 and the §13 decisions;
  - O-122;
  - Game ID privacy;
  - O-6, O-14 and O-15 as recorded engineering defaults;
  - independent referees for Official competitions (O-115).
- **Engineering proposals inside this plan, reversible by the owner:**
  - table and column names;
  - the redraw limit of two per stage;
  - the default crossover;
  - the home and away balance rule;
  - SHA-256 counter mode for expanding draw randomness;
  - the knockout pairing mechanics in §6.3;
  - the lock targets.
- **Future work, not part of P03:** lineups and deciders (P06), result reporting and disputes (P05), corrections (P07), streaming (P08), ratings and official global rankings (P09).
- **Pending, not assumed:** O-12, O-18 (the live challenge stays off), O-106, O-21, O-23 to O-28, O-31, O-123, O-125 to O-128.
