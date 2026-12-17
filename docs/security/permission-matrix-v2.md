# Permission matrix — version 2

- **Date:** 15 Dec 2026.
- **Replaces:** `plan/E-permission-matrix.md` (v1). v1 is kept as history.
- **Approval:** this is a recommendation (O-8), not yet approved.

## 1. The roles, kept small

The owner's list was: community moderator, competition moderator, referee, dispute reviewer, appeal reviewer, broadcast moderator, broadcast operator, platform administrator, platform owner.

Two rules keep the list from growing:

- **Platform roles** are few and are granted by the owner or an admin.
- **Competition roles** are scoped to a single competition, through `role_grants` with `scope = competition:<id>`.

### Platform roles (scope: the whole platform)

| Role                    | Purpose                                                                                      | Notes                                                                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Platform owner**      | Final authority; break-glass                                                                 | Exactly one. Cannot be removed through the API.                                                                                               |
| **Platform admin**      | Runs the platform                                                                            | Granted by the owner (24 h cooling-off in Model A)                                                                                            |
| **Platform reviewer**   | Verification queues: clans, logos, Game IDs, organizer applications                          | Today's `moderator`. The stored value is kept, so no shipped code is renamed.                                                                 |
| **Appeal reviewer**     | Platform escalations, appeals, integrity flags, platform sanctions (with owner confirmation) | Merges "dispute team" and "appeal reviewer" into one role, since the work and the trust level are the same                                    |
| **Community moderator** | Global chat, DMs (on reports), profiles, reports, community sanctions                        | **No access** to results, evidence, competitions or private match and dispute chats                                                           |
| **Broadcast operator**  | Runs assigned broadcast sessions                                                             | Scoped further to the assigned sessions                                                                                                       |
| **Broadcast moderator** | Moderates spectator chat of broadcasts                                                       | **Recommendation: not a separate role.** It is a community moderator scoped to `broadcast:<id>`. It can also be granted alone, to volunteers. |

### Competition roles (scope: one competition)

| Role                      | Purpose                                                                                         | Notes                                                                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Organizer**             | Owns the competition                                                                            | Tier comes from the organizer record (Community, Verified or Official)                                                                  |
| **Competition moderator** | Runs operations: entries, schedule, staff, reschedules, match monitor, case assignment          | Replaces "competition admin" in v1                                                                                                      |
| **Referee**               | Assigned matches: room help, rulings on technical issues, decides disputes **assigned to them** | —                                                                                                                                       |
| **Dispute reviewer**      | Decides disputes assigned to them in that competition                                           | **Recommendation:** a referee permission flag (`can_decide_disputes`), not a separate role. Small competitions use one person for both. |

### Resource roles (no grant needed)

| Role                           | Comes from                                                                                         |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| Participant (side player)      | Being in the match                                                                                 |
| Captain                        | Named by the clan leader, one per competition, from the locked roster (O-13, approved 18 Dec 2026) |
| Clan leader, co-leader, member | Clan membership                                                                                    |

**The result:**

- 7 platform roles, of which one can be expressed as a scope.
- 3 competition roles plus a flag.
- 0 new resource roles.

## 2. Key

- ✓ means allowed.
- **S** means only within the user's own scope or assignment.
- — means denied.
- 🔐 means step-up MFA within 10 minutes.
- **R** means a written reason is required.
- **⏱** means a cooling-off delay applies in governance Model A, or a second approver in Model B (governance strategy §6).

Short names in the tables:

| Short name | Role                  |
| ---------- | --------------------- |
| Admin      | Platform admin        |
| Reviewer   | Platform reviewer     |
| Appeal     | Appeal reviewer       |
| Comm. mod  | Community moderator   |
| Comp. mod  | Competition moderator |
| Bcast op   | Broadcast operator    |

## 3. Platform administration

| Operation                                                                       | Owner                | Admin                       | Reviewer | Appeal      | Comm. mod   | Bcast op    |
| ------------------------------------------------------------------------------- | -------------------- | --------------------------- | -------- | ----------- | ----------- | ----------- |
| Grant or revoke admin                                                           | ✓ 🔐 R ⏱             | —                           | —        | —           | —           | —           |
| Grant or revoke reviewer, appeal reviewer, community moderator, broadcast roles | ✓ 🔐 R               | ✓ 🔐 R                      | —        | —           | —           | —           |
| Switch governance model A ↔ B                                                   | ✓ 🔐 R ⏱             | —                           | —        | —           | —           | —           |
| Break-glass recovery, incident lock-down                                        | ✓ (server and token) | —                           | —        | —           | —           | —           |
| Critical security configuration                                                 | ✓ 🔐 R ⏱             | — (proposes)                | —        | —           | —           | —           |
| Feature flags                                                                   | ✓ 🔐 R               | ✓ 🔐 R (non-security flags) | —        | —           | —           | —           |
| Read the audit log and staff activity report                                    | ✓                    | ✓                           | —        | own actions | own actions | own actions |
| Job dashboard: replay a failed job                                              | ✓ R                  | ✓ R                         | —        | —           | —           | —           |
| Bulk deletion                                                                   | ✓ 🔐 R ⏱             | ✓ 🔐 R ⏱                    | —        | —           | —           | —           |

## 4. Verification and organizer governance

| Operation                                         | Owner  | Admin  | Reviewer             | Appeal | Others |
| ------------------------------------------------- | ------ | ------ | -------------------- | ------ | ------ |
| Clan applications and logo changes                | ✓      | ✓      | ✓ R on reject        | —      | —      |
| Game ID verification                              | ✓ R    | ✓ R    | ✓ R                  | —      | —      |
| Organizer verification (Community → Verified)     | ✓ R    | ✓ R    | ✓ R                  | —      | —      |
| Appoint an Official organizer                     | ✓ 🔐 R | ✓ 🔐 R | —                    | —      | —      |
| Demote or suspend an organizer                    | ✓ 🔐 R | ✓ 🔐 R | ✓ 🔐 R (demote only) | ✓ 🔐 R | —      |
| Approve a critical rule change after registration | ✓ R    | ✓ R    | ✓ R                  | —      | —      |

## 5. Competition operations

**S** below means the user's own competition, or the matches and cases assigned to them.

| Operation                                                | Organizer                                                          | Comp. mod                             | Referee | Referee with dispute flag | Admin          | Appeal               | Comm. mod |
| -------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------- | ------- | ------------------------- | -------------- | -------------------- | --------- |
| Edit the draft; publish; open and close registration     | S                                                                  | S                                     | —       | —                         | ✓              | —                    | —         |
| Appoint competition staff                                | S                                                                  | S (not another competition moderator) | —       | —                         | ✓              | —                    | —         |
| Approve or reject entries                                | S R on reject                                                      | S R                                   | —       | —                         | ✓              | —                    | —         |
| Draw and seeding                                         | S                                                                  | S                                     | —       | —                         | ✓              | —                    | —         |
| Reschedule or extend a match                             | S R                                                                | S R                                   | S R     | S R                       | ✓              | —                    | —         |
| Assign or reassign a case                                | S                                                                  | S                                     | —       | —                         | ✓              | ✓ (escalated)        | —         |
| Rule on a technical issue (replay a remainder, settings) | —                                                                  | —                                     | S R     | S R                       | —              | —                    | —         |
| **Decide a dispute**                                     | — (unless they are also the assigned referee and have no conflict) | —                                     | —       | **S 🔐 R**, no conflict   | via escalation | escalated cases 🔐 R | **—**     |
| Competition penalty (warning, forfeit)                   | —                                                                  | —                                     | S R     | S 🔐 R                    | —              | —                    | —         |
| Disqualify from the competition                          | S 🔐 R                                                             | S 🔐 R                                | —       | —                         | ✓ 🔐 R         | —                    | —         |
| Export participants (logged)                             | S                                                                  | S                                     | —       | —                         | ✓              | —                    | —         |
| Request a broadcast                                      | S                                                                  | S                                     | —       | —                         | —              | —                    | —         |

## 6. Results and evidence

| Operation                    | Side player                    | Opponent               | Captain                                        | Assigned referee | Comp. mod                                         | Appeal              | Admin                            | Comm. mod | Bcast op         | Spectator |
| ---------------------------- | ------------------------------ | ---------------------- | ---------------------------------------------- | ---------------- | ------------------------------------------------- | ------------------- | -------------------------------- | --------- | ---------------- | --------- |
| Submit a claim               | own game                       | own game               | **— (only as one of that game's two players)** | —                | —                                                 | —                   | —                                | **—**     | **—**            | —         |
| Confirm or reject            | —                              | the other side's claim | **— (only as one of that game's two players)** | —                | —                                                 | —                   | —                                | —         | —                | —         |
| Upload evidence              | own                            | own                    | **— (only as one of that game's two players)** | on request       | —                                                 | —                   | —                                | —         | —                | —         |
| View evidence                | this game                      | this game              | this game                                      | ✓                | only if the case is assigned to them or escalated | in case             | in case, R, logged               | **—**     | **—**            | —         |
| Overwrite or delete evidence | **— (nobody; revisions only)** |                        |                                                |                  |                                                   |                     |                                  |           |                  |           |
| Reverse a finalized result   | —                              | —                      | —                                              | —                | —                                                 | through appeal 🔐 R | ✓ 🔐 R ⏱ (notifies participants) | **—**     | **—**            | —         |
| Manual broadcast score       | —                              | —                      | —                                              | —                | —                                                 | —                   | —                                | —         | provisional only | —         |

**O-13 (approved 18 Dec 2026), applied to this table:**

- Only the two actual players of an individual game can submit, confirm or reject that game's score, and upload evidence for it. A captain, leader or co-leader can do so **only when personally playing that game**. Nobody can overwrite a player's report.
- "View evidence" for the captain is unchanged ("this game"). O-13 does not expand anyone's access to private evidence or chats.
- The official clan score is derived from finalized individual games, never entered by a clan official.
- Ordinary automatic confirmation needs both players' valid matching reports, the required evidence, no open flags and permission under the rules. A contradiction opens one private case with both players and an assigned impartial official. Silence never awards a win. An authorized official rules with evidence, a cited rule and a written reason.

### 6b. Clan entries in a competition (O-13 and O-9, approved 18 Dec 2026)

| Operation                                           | Leader                                     | Co-leader            | Captain              | Member               |
| --------------------------------------------------- | ------------------------------------------ | -------------------- | -------------------- | -------------------- |
| Register the clan                                   | ✓                                          | ✓                    | —                    | —                    |
| Edit the roster before lock                         | ✓                                          | ✓                    | —                    | —                    |
| Withdraw the clan                                   | ✓                                          | —                    | —                    | —                    |
| Appoint or revoke the captain (one per competition) | ✓                                          | —                    | —                    | —                    |
| Manage the lineup before its deadline               | ✓ (an explicit override, before lock only) | ✓                    | ✓                    | —                    |
| Flag a problem; open a clan-level challenge         | ✓                                          | ✓                    | ✓                    | —                    |
| Appoint a substitute captain                        | —                                          | —                    | **—**                | —                    |
| Submit, confirm or reject a game's score            | only when playing it                       | only when playing it | only when playing it | only when playing it |

- The captain must be an eligible member of the locked roster, with no departure, at the moment of each action.
- A departure (leave or kick, O-9) revokes captain powers in the same transaction, blocks new appearances for the old clan and blocks any other entry in the same competition. It never erases a claim or blocks the player's access to their own open case. A kick records its reason.
- Every action is audited, permissions are checked inside the transaction, and a stale lineup version is refused.

## 7. Private conversations

| Channel                   | Who may read                                  | Staff access rule                                                                                                                                                          |
| ------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Match chat                | The two sides, captains, the assigned referee | A competition moderator may join **only** when a help request or case is open for that match. The join is logged and visible in the chat ("Moderator joined").             |
| Dispute chat              | Parties, the assigned official                | An appeal reviewer may read it when the case is escalated or appealed, and the access is logged                                                                            |
| Clan chat                 | Current members only                          | **No staff access**, except a community moderator investigating a **report about a specific message**, which shows only the reported message and its context and is logged |
| Competition chat          | Entrants and that competition's staff         | Staff of other competitions: none                                                                                                                                          |
| DMs                       | The two users                                 | A community moderator sees **only reported messages**, never full DM history. Logged.                                                                                      |
| Global and broadcast chat | Public                                        | Moderators of that scope                                                                                                                                                   |

**Guarantees, each with a test:**

1. **A community moderator cannot change results.** No result, evidence or dispute permission is attached to the role. A test checks that every result endpoint returns 403 for it (S31).
2. **Competition staff cannot read unrelated private conversations.** The channel policy checks scope plus assignment on every join and every read (S15, plus a new S32: a staff member of competition A requests a match chat from competition B and gets 403).
3. **Broadcast roles cannot touch match status or results** (principle 9, S17).

## 8. Personal

These are as in v1:

- **Own data:** edit, delete (🔐 if MFA is on), export, block, mute.
- **DMs:** message requests between strangers. DMs are off until the user's first official match (O-32).
