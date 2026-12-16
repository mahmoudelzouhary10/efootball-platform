# D. State machines

**Rules that hold for every machine:**

- The server checks each transition inside a transaction, with the row locked.
- A transition not listed here is refused with `INVALID_STATE_TRANSITION`.
- Each transition writes an event row (an immutable history) and, where marked †, an audit record with a reason.
- "System" means a job or the server reacting to data, never a guess about the game.

The match states refine the Part 04 list, as the spec proposes.

## 1. Competition

**States:**
`draft` → `published` → `registration_open` → `registration_closed` → `check_in` → `draw` → `scheduled` → `in_progress` → `completed` → `archived`.

Plus `paused` and `cancelled`.

| From                            | To                  | Who                                          | Guard                                                                        | Effects                                                                            |
| ------------------------------- | ------------------- | -------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| draft                           | published           | organizer                                    | rules valid; at least one stage; an approved rule version                    | visible by its visibility setting                                                  |
| published                       | registration_open   | organizer, or system at the opening time     | the registration window is set                                               | accepts entries                                                                    |
| registration_open               | registration_closed | organizer, or system at the closing time     | —                                                                            | the waiting list freezes                                                           |
| registration_closed             | check_in            | organizer, or system                         | check-in required by the rules                                               | opens check-in for each entry                                                      |
| registration_closed or check_in | draw                | organizer                                    | minimum entries met; check-in closed when required                           | no-shows at check-in removed by the rule †; roster snapshots taken; rosters locked |
| draw                            | scheduled           | organizer                                    | seeding done; fixtures generated                                             | creates matches and rooms for the first round                                      |
| scheduled                       | in_progress         | system at the first match time, or organizer | —                                                                            | —                                                                                  |
| in_progress                     | completed           | organizer                                    | every match finalized, cancelled or voided; no open dispute or appeal window | final standings written; prizes become allocatable                                 |
| completed                       | archived            | organizer or admin, or system after N days   | appeal window closed                                                         | read-only                                                                          |
| any active state                | paused †            | organizer or admin                           | a reason                                                                     | deadlines stop; jobs hold                                                          |
| paused                          | the earlier state † | organizer or admin                           | —                                                                            | deadlines shifted by the paused time                                               |
| any state before completed      | cancelled †         | organizer (before draw) or admin             | a reason                                                                     | entries notified; no ratings; matches cancelled                                    |

A rule-version change after `registration_open` needs an admin's approval † and notifies every entry. Matches keep the version they started under.

## 2. Match (the encounter: a 1v1 match, or a clan encounter)

**States:** `scheduled`, `check_in`, `ready`, `in_play`, `reporting`, `disputed`, `finalized`, `cancelled`, `voided`.

| From                         | To                      | Who                                                    | Guard                                                                                                                                             | Effects                                             |
| ---------------------------- | ----------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| scheduled                    | scheduled (reschedule)  | both sides agree, or staff †                           | within the rules' window                                                                                                                          | reminders moved                                     |
| scheduled                    | check_in                | system at the check-in opening                         | —                                                                                                                                                 | notifications                                       |
| check_in                     | ready                   | system                                                 | every required side checked in (and, for a clan encounter, both lineups revealed)                                                                 | the room code field opens to the host               |
| check_in                     | disputed                | system at the check-in deadline when a side is missing | —                                                                                                                                                 | a no-show case is opened. **No automatic forfeit.** |
| ready                        | in_play                 | system                                                 | the host shared the code, or the scheduled time plus grace passed                                                                                 | —                                                   |
| in_play or ready             | reporting               | system on the first submission                         | —                                                                                                                                                 | the opponent is notified                            |
| reporting                    | finalized               | system                                                 | **1v1:** the game's official result exists. **Clan:** all games needed are finalized, including the decider when the score is level in a knockout | job set: advance, standings, ratings, notify        |
| reporting                    | disputed                | system                                                 | any game has an open dispute                                                                                                                      | advancement blocked                                 |
| disputed                     | reporting or finalized  | system                                                 | the dispute is decided                                                                                                                            | as above                                            |
| scheduled, check_in or ready | cancelled †             | staff                                                  | before play                                                                                                                                       | removed from standings                              |
| finalized                    | voided †                | official decision or appeal                            | a reason                                                                                                                                          | reconciliation job                                  |
| finalized                    | finalized (corrected) † | an appeal outcome                                      | a new official result replaces the old one                                                                                                        | reversal and recompute (S13)                        |

**Database guard:** advancement code reads only `official_results` with `superseded_by` null for matches in `finalized`. A unique "one live official result" constraint backs it (S11).

## 3. Individual game

**States:** `pending`, `awaiting_results`, `awaiting_confirmation`, `agreed`, `disputed`, `official`, `void`.

| From                  | To                    | Trigger                                                                                                               | Guard                                                                                   |
| --------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| pending               | awaiting_results      | the match reaches `ready` or `in_play`                                                                                | —                                                                                       |
| awaiting_results      | awaiting_confirmation | the first claim (open mode)                                                                                           | the claim is valid, and the winner field matches the score                              |
| awaiting_results      | agreed or disputed    | both claims arrive (blind mode)                                                                                       | compare the two                                                                         |
| awaiting_confirmation | agreed                | the opponent confirms or submits a matching claim                                                                     | —                                                                                       |
| awaiting_confirmation | disputed              | the opponent rejects or submits a different claim, or the confirmation deadline passes (escalation, **not** an award) | —                                                                                       |
| agreed                | official              | system                                                                                                                | AC-8: evidence present and clean, no integrity flag, rules allow automatic finalization |
| agreed                | disputed              | system                                                                                                                | evidence missing past its deadline, or an integrity flag (review, not punishment)       |
| disputed              | official or void      | a dispute decision                                                                                                    | —                                                                                       |
| official              | official (corrected)  | an appeal outcome                                                                                                     | a new row; the old one is superseded                                                    |

## 4. Result submission (a claim)

**States:** `active`, `superseded`, `withdrawn`, `matched`, `contradicted`.

- **Created** with `client_request_id`. A duplicate returns the first one (S9).
- `active` → `superseded`: the same side resubmits before the opponent acts. The new row links to the old one.
- `active` → `withdrawn`: the submitter withdraws before the opponent acts.
- `active` → `matched` or `contradicted`: set once the comparison runs. Locked from then on.
- **Only the participant for that side may submit.** In a clan game, that is the player in the slot or a captain (S6).

## 5. Confirmation

- An action, not a long-lived state. It is one row per side and game: `confirm` or `reject`, made by an authorized user of the **other** side.
- A side cannot confirm its own claim (S6). A captain may confirm for a game of its own clan.
- `reject` with no counter-claim opens a dispute at once (open point 26).

## 6. Dispute

**States:** `open`, `assigned`, `awaiting_evidence`, `under_review`, `escalated`, `decided`, `closed`.

| From                                | To                | Who                                               | Guard                                                                          |
| ----------------------------------- | ----------------- | ------------------------------------------------- | ------------------------------------------------------------------------------ |
| (new)                               | open              | system                                            | a contradiction, rejection, no-show, report, or integrity flag                 |
| open                                | assigned          | system auto-assignment, or staff                  | the official has no conflict of interest (S8)                                  |
| open                                | escalated         | system                                            | no eligible official, or the deadline passed                                   |
| assigned                            | awaiting_evidence | the official                                      | a request sent with a deadline                                                 |
| awaiting_evidence                   | under_review      | evidence arrives, or the deadline passes          | —                                                                              |
| assigned or under_review            | escalated †       | the official, or system at the deadline           | —                                                                              |
| escalated                           | assigned          | the dispute team                                  | a new official with no conflict                                                |
| assigned, under_review or escalated | decided †         | the assigned official, or the dispute team        | written reasons; rule references; `expectedVersion` matches (S22); step-up MFA |
| decided                             | closed            | system when the appeal window ends with no appeal | —                                                                              |
| decided                             | (appeal filed)    | a participant                                     | within the window                                                              |

The dispute chat is created with the case and becomes read-only at `closed`.

## 7. Appeal

**States:** `filed`, `accepted_for_review`, `rejected_inadmissible`, `upheld`, `overturned`, `withdrawn`.

- **Reviewer:** the dispute team, or a higher reviewer than the original official. **Never** the official who decided (a database check).
- `overturned` → a new official result, then the reconciliation jobs:
  - The bracket: if a later match already started, staff choose replay or keep, by the published rule †.
  - Standings recompute.
  - Rating reversal and recompute.
  - Statistics.
  - Prize hold.
- **One appeal per decision**, unless the rules allow more.

## 8. Broadcast session

**States:** `disabled`, `scheduled`, `awaiting_source`, `ready`, `live`, `interrupted`, `ended`, `replay_processing`, `replay_available`, `cancelled`.

| From                  | To                                   | Who                                                   | Guard                 |
| --------------------- | ------------------------------------ | ----------------------------------------------------- | --------------------- |
| disabled              | scheduled                            | owner, or a delegate with a grant (S17)               | —                     |
| scheduled             | awaiting_source                      | system at T-30 min                                    | provider linked       |
| awaiting_source       | ready                                | the provider reports the stream is receiving          | —                     |
| ready                 | live                                 | the operator publishes, and the provider reports live | the provider confirms |
| live                  | interrupted                          | the provider reports a lost stream                    | —                     |
| interrupted           | live                                 | the provider reports live again                       | —                     |
| live or interrupted   | ended                                | the operator, emergency stop †, or the provider       | —                     |
| ended                 | replay_processing → replay_available | the provider's VOD status                             | —                     |
| any state before live | cancelled †                          | owner or delegate                                     | —                     |

Every status shown to viewers comes from the provider or from an operator action recorded in the activity log. **Nothing in this machine ever writes to a match or a result** (S18).

## 9. Supporting machines (short)

- **Entry:**
  - `registered` → `checked_in` → `active` → `eliminated` or `finished`.
  - Also `waitlisted` → `registered` (promotion job), `withdrawn`, `disqualified` † (decision of an official, inside that competition only).
- **Lineup:** `draft` → `submitted` → `revealed`. Reveal happens when both are submitted or at the deadline. A side that misses the deadline gets its default lineup by the rule, or a case if the rules have none.
- **Game ID verification:** `submitted` → `approved` or `rejected` †. Changing the Game ID sets it back to unverified.
- **Organizer and clan applications:** `pending` → `approved` or `rejected` or `withdrawn`. Already built for clans.
- **Prize:** `allocated` → `held` (open dispute) → `released` † → `distributed` (record only) †.
