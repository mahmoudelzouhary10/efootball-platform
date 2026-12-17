# E. Competitive integrity review

**Scope:** an independent, critical review of result verification, fraud prevention, dispute resolution and staff accountability.

**What it builds on:** Part 05 (AC-1 to AC-28) and the 24 scenarios of Part 10, both kept in full. Nothing here weakens them.

**The rule that stays fixed:** no player gets an official automated win because they submitted first, or because the opponent failed to respond. Conflicting results always open a dispute case with a private chat between both sides and an authorized official.

## 1. The honest starting point

eFootball gives us **no trusted data source**:

- No results API.
- No match IDs we can check.
- No account verification.

Every fact the platform holds about a match comes from a participant or from staff. So integrity has to come from four things:

1. **Two independent claims** that must agree.
2. **Evidence that is hard to fake and easy to check.**
3. **Humans who are accountable and have no conflict of interest.**
4. **A record nobody can quietly rewrite.**

The current spec covers 1, 3 and 4 well. Evidence (2) and staff accountability are the weakest areas, and most of what follows strengthens them.

**What the platform cannot do, said plainly:** it cannot detect cheating inside the game (modified clients, lag switches). Only the rules and the dispute process can address it. The competition rules must say so, so nobody expects detection.

## 2. Threat by threat

**Columns:**

- **Prevent** stops it happening.
- **Detect** notices it.
- **Evidence** is what an official needs.
- **Escalate** is who handles it next.
- **Penalty** is the proposal; the scale is in §4, and O-27 and O-108 decide it.
- **Appeal** is the route to challenge the decision.
- **Audit** is what gets recorded.

### 2.1 False victory claim (the loser says "I won")

|          |                                                                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prevent  | Two claims required (AC-1). Blind mode for knockouts and clan encounters (O-25), so nobody can simply copy the other side. The winner is derived from the score, never typed (AC-4). |
| Detect   | The claims disagree, which opens a dispute at once (AC-10).                                                                                                                          |
| Evidence | The final-result screenshot from each side, to the standard in REC-050.                                                                                                              |
| Escalate | Assigned official, then the dispute team (AC-25).                                                                                                                                    |
| Penalty  | If the claim is shown to be knowingly false: a game forfeit, plus a fraud flag. A second offence becomes a platform-level fraud case.                                                |
| Appeal   | One appeal (D §7).                                                                                                                                                                   |
| Audit    | Both claims are kept unchanged. The decision records its reasons and the rule applied.                                                                                               |

### 2.2 Manipulated screenshot

|          |                                                                                                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent  | Screenshots must follow REC-050 (both names, score, result screen). Uploads come straight from the camera or gallery, and the original bytes are kept and hashed. |
| Detect   | Reused-image detection by perceptual hash across matches (REC-051). Mismatch with the opponent's screenshot. Advisory metadata checks (REC-059).                  |
| Evidence | Both screenshots. Ask for a short recording or the in-game match history screen if the game shows one; the owner to confirm what eFootball shows (O-18).          |
| Escalate | Official. Confirmed forgery goes to the dispute team as a fraud case.                                                                                             |
| Penalty  | Forged evidence is the most serious offence. Forfeit, removal from the competition, and a platform fraud suspension with appeal (O-108).                          |
| Appeal   | Platform dispute team.                                                                                                                                            |
| Audit    | The original file stays in evidence permanently while a fraud case exists.                                                                                        |

### 2.3 Edited recording

|                                  |                                                                                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Prevent                          | Recordings are needed only in high-stakes stages. Prefer an **official spectator** (REC-037) over player recordings. |
| Detect                           | Gaps or cuts, a clock that does not run, and comparison with the opponent's version.                                 |
| Evidence                         | Both sides' recordings. Spectator notes from the official.                                                           |
| Escalate, penalty, appeal, audit | As in 2.2.                                                                                                           |

### 2.4 Missing evidence

|          |                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent  | Evidence rules are set per competition (O-24), and the upload screen shows them. The room's next-action bar keeps asking until the evidence is in. |
| Detect   | A matching result without the required evidence **does not auto-finalize** (AC-8). It waits until the evidence deadline.                           |
| Evidence | Whatever exists, plus the chat log.                                                                                                                |
| Escalate | When the deadline passes, the official decides.                                                                                                    |
| Penalty  | None on its own. The rule may say the side without evidence loses the tie-break in a dispute; that must be published in advance.                   |
| Audit    | The deadline and every reminder are logged.                                                                                                        |

### 2.5 Opponent refuses to confirm

|         |                                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent | Confirmation deadline and reminders (AC-12).                                                                                          |
| Detect  | The deadline passes.                                                                                                                  |
| Result  | **Escalation, never an award** (AC-13, AC-14). The official reviews the one claim with its evidence, and may contact the silent side. |
| Penalty | A repeated pattern counts as delay abuse (2.20).                                                                                      |
| Audit   | Reminders and the deadline are logged.                                                                                                |

### 2.6 Intentional disconnection

|          |                                                                                                                                                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent  | A structured disconnection rule in every competition (REC-022): who disconnected, the minute and the score, and what follows (replay the remainder, replay the whole game, or award by score at the disconnect when one side was leading by N). |
| Detect   | A structured technical report (REC-036). A pattern of disconnects while losing, tracked privately per player.                                                                                                                                   |
| Evidence | Screenshots of the disconnect screen with the score and minute. Chat log.                                                                                                                                                                       |
| Escalate | Official.                                                                                                                                                                                                                                       |
| Penalty  | As the published rule says. Repeated patterns get a warning, then a forfeit.                                                                                                                                                                    |
| Appeal   | Normal.                                                                                                                                                                                                                                         |
| Audit    | The pattern counter is visible to officials only.                                                                                                                                                                                               |

### 2.7 False no-show report

|          |                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| Prevent  | A no-show report only opens a case (O-21). Check-in records and the room's join timeline are the evidence. |
| Detect   | The other side's check-in exists, and chat shows contact.                                                  |
| Evidence | Check-in log, chat, schedule proposals.                                                                    |
| Penalty  | A knowingly false report is a false-claim offence (2.1).                                                   |

### 2.8 Account sharing (a stronger player plays on someone's account)

|          |                                                                                                                                                                                                |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent  | The Game ID is bound to one account, with a change cooldown (REC-011). Lineups name players, not accounts. Officials may ask for a quick live check (REC-037, the official watching the game). |
| Detect   | Sudden skill jumps (rating against history), sessions from new devices or IPs at match time (REC-012), and reports.                                                                            |
| Evidence | Signals are grounds for review, never proof. Ask for an identity check through the game (for example a requested in-game action during a spectated match).                                     |
| Escalate | Dispute team.                                                                                                                                                                                  |
| Penalty  | When proven: results voided, removal from the competition, platform fraud suspension for both accounts.                                                                                        |
| Appeal   | Platform dispute team.                                                                                                                                                                         |
| Audit    | Signals are kept with a retention limit (privacy policy).                                                                                                                                      |

### 2.9 Smurf accounts (a strong player on a new account in lower tiers)

|         |                                                                                                                                                                                                |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent | Game ID verification (REC-010) makes a second account need a second Game ID, which takes real effort in eFootball. Eligibility rules can require a verified Game ID and a minimum account age. |
| Detect  | Provisional-rating players winning far above their rating, and overlapping signals with an existing account.                                                                                   |
| Penalty | A duplicate account is a breach of "one account per person". The new account is closed, and its results are reviewed.                                                                          |

### 2.10 Game ID impersonation (claiming someone else's Game ID)

|            |                                                                                                                                                          |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent    | The Game ID is unique on its normalized form (already built). Verification by challenge code (REC-010). An unverified ID always shows as "not verified". |
| Detect     | The real owner reports it. A verification attempt conflicts with an existing claim.                                                                      |
| Resolution | The verified owner keeps the ID. The other account's claim is removed.                                                                                   |
| Audit      | Verification decisions with the evidence.                                                                                                                |

### 2.11 Unauthorized substitution (an ineligible player plays a clan game)

|          |                                                                                                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent  | Lineups only from the locked roster. Game rooms name the two players. Only those two players can submit for that game (O-13, 18 Dec 2026: a captain, leader or co-leader only when playing it). |
| Detect   | The opponent reports it, with evidence of the in-game name.                                                                                                                                     |
| Evidence | The in-game name on the result screen does not match the lineup player's verified Game ID. **This is why REC-050 asks for names on the screenshot.**                                            |
| Penalty  | The game is forfeited, and repeated cases mean a match forfeit.                                                                                                                                 |

### 2.12 Collusion and match fixing

|          |                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Prevent  | No betting, wallets or cash flows on the platform, which removes most of the motive. Prizes are recorded and held while disputes are open. |
| Detect   | Flags only (Part 08): repeated pairings, lopsided results in dead rubbers (REC-057), linked-account signals.                               |
| Escalate | Dispute team review.                                                                                                                       |
| Penalty  | Proven fixing means removal from the competition and a platform suspension.                                                                |
| Audit    | The flag, the review and the outcome.                                                                                                      |

### 2.13 Rating farming (beating a friend's second account over and over)

|         |                                                                                                                                                                                               |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent | Only official competition games are rated. The 3-games-per-30-days cap between the same two players (Part 08). Forfeits are not rated.                                                        |
| Detect  | Repeated pairings in small events created by the same organizer.                                                                                                                              |
| Rec.    | Community-tier events may be **unrated by default**, with rating earned only from Verified and Official tiers (REC-030; decision O-104). This closes the "organizer runs fake cups" loophole. |

### 2.14 Biased referee

|          |                                                                                                                                                                                  |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent  | Conflict-of-interest checks (AC-24, E §2): not a member of either clan, not on a roster, plus declared links. Auto-assignment rotates officials, so nobody can pick their cases. |
| Detect   | Officials whose decisions are often overturned on appeal. Reports from parties. The owner's staff activity report (REC-058).                                                     |
| Escalate | Dispute team. The official is removed from the case.                                                                                                                             |
| Penalty  | Removal from staff. Official roles are not a right.                                                                                                                              |
| Appeal   | The appeal is always heard by someone else (database check).                                                                                                                     |

### 2.15 Corrupt organizer (favours a clan, changes rules, ignores disputes)

|         |                                                                                                                                                                                                                                                               |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent | Organizers cannot decide disputes in their own competition unless they appoint themselves, and staff cannot be entrants. Critical rule changes after registration need a platform admin (FR-CO-4). Verified and Official tiers get platform appeal (REC-052). |
| Detect  | Rule-change history is public on the competition page. Appeal rate per organizer. Reports.                                                                                                                                                                    |
| Penalty | Downgrade of tier, or loss of verification (E §1, with reason and step-up).                                                                                                                                                                                   |
| Audit   | Every organizer action is audited.                                                                                                                                                                                                                            |

### 2.16 Abuse of admin permissions

|                         |                                                                                                                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prevent                 | Least privilege (E). MFA with step-up. A **two-person rule** for overturning finalized results, granting admin and releasing prizes (REC-053). Admins cannot act on cases they are involved in. |
| Detect                  | A hash-chained audit log (REC-058) and an owner-visible staff activity report. Alerts on unusual volume, such as many decisions in a short time.                                                |
| The owner is not exempt | Owner actions are audited too, and visible to admins. A transparency log of overturned results can be published per competition.                                                                |

### 2.17 Coordinated false reporting (a clan mass-reports a rival)

|         |                                                                                                           |
| ------- | --------------------------------------------------------------------------------------------------------- |
| Prevent | Reports never act automatically, so there are no auto-mutes from report counts. Rate limits per reporter. |
| Detect  | Many reports from members of one clan against one target are grouped and flagged as coordinated.          |
| Penalty | Abuse of reports is a moderation offence.                                                                 |

### 2.18 Dispute system abuse (opening disputes to stall or tilt opponents)

- **Prevent:** REC-054. Disputes need a reason type and evidence. A rate limit applies per competition.
- **Detect:** officials can mark a dispute frivolous. A private count per user.
- **Penalty:** a warning, then a competition-level penalty.

### 2.19 Clan-level fraud (clan registers a roster, then plays outsiders)

Covered by 2.11, plus roster locks and snapshots. An appeal can void the whole encounter.

### 2.20 Intentional delays (never confirming a time, late check-ins)

- **Prevent:** REC-055. Scheduling deadlines; after the deadline the official assigns a time.
- **Detect:** the room records every proposal and response with times.
- **Penalty:** under the published delay rule. **Never** an automatic forfeit; always an official with the log.

## 3. Gaps found in the current spec

1. **Evidence quality is not defined.** "One screenshot from each side" (O-24) needs a content standard (REC-050), or every screenshot dispute becomes an argument about what the image shows.
2. **No platform-level answer to a corrupt organizer.** Part 05 assigns officials "from that competition". If the organizer is the problem, the parties have nowhere to go. REC-030 and REC-052 fix this with tiers and platform appeal.
3. **No rule for fraud beyond one competition.** The no-sanctions principle (AP-15) is right for competitive discipline. Fraud (forged evidence, account sharing, impersonation) threatens everyone, and the only remedy today is a platform ban through general moderation. Recommendation: a narrow, appealable **fraud suspension** that is not a public sanctions register (O-108).
4. **The owner is a single point of trust.** One owner can grant admins and overturn results. Recommendation: a two-person rule for the most sensitive actions, with an admin or a second owner-delegate (REC-053, O-107).
5. **Unrated community events.** Rating integrity depends on who runs the event (2.13).
6. **An independent witness.** The game's Custom Tournament spectate feature offers the first source of truth that does not come from the players (REC-037). That has to be tested.

## 4. Proposed penalty scale (for O-27 and O-108)

| Level            | Scope                  | Examples                                              | Who decides                                  | Appeal                                       |
| ---------------- | ---------------------- | ----------------------------------------------------- | -------------------------------------------- | -------------------------------------------- |
| Warning          | One competition        | Late without notice, abusive chat in the room         | Official                                     | No (recorded)                                |
| Game forfeit     | One game               | Ineligible player, a breach of the disconnection rule | Official, with reasons                       | Yes                                          |
| Match forfeit    | One encounter          | Repeated game-level offences, no-show proven          | Official, with reasons                       | Yes                                          |
| Disqualification | One competition        | False claim proven, repeated delay abuse              | Organizer or competition admin, with step-up | Yes, platform appeal if Verified or Official |
| Fraud suspension | Platform, time-limited | Forged evidence, account sharing, impersonation       | Dispute team, two-person rule                | Yes, to the owner                            |
| Account closure  | Platform               | Duplicate account                                     | Dispute team                                 | Yes                                          |

There is no public "blacklist". A penalty is visible only in that competition's record and to staff. This keeps the approved "not a sanctions system" rule.

## 5. Accountability built into the data

- **Every claim, confirmation, decision and correction** is append-only (D, C §2).
- **Every staff action** is audited in the same transaction, and the audit log is hash-chained (REC-058).
- **Public transparency per competition:** the rule-version history, plus the number of disputes and the number of overturned results (counts only, no private details).
- **Owner reports:** staff activity, overturn rates by official, dispute ages.

## 6. Tests to add to S1–S24

| ID  | Scenario                                                               | Expected                                                        |
| --- | ---------------------------------------------------------------------- | --------------------------------------------------------------- |
| S25 | The same screenshot is uploaded for two different matches              | Flagged to both officials. Nothing is decided automatically.    |
| S26 | An official from the opponent's clan is assigned by hand               | Refused by the database check and the policy                    |
| S27 | An organizer edits a critical rule after registration without approval | Refused. The request is queued for an admin.                    |
| S28 | An admin overturns a finalized result alone                            | Blocked until a second approver confirms (if O-107 is approved) |
| S29 | A player changes their Game ID during an active competition            | Refused (if REC-011 is approved)                                |
| S30 | Mass reports from one clan against one user                            | Grouped and flagged. No automatic action.                       |
