# Competitive integrity and governance strategy

- **Date:** 15 Dec 2026.
- **Builds on:**
  - Part 05 (AC-1 to AC-28)
  - Part 10 (S1–S24)
  - `security/E-competitive-integrity-review.md` (threats, S25–S30)
- **Owner approvals it implements:**
  - O-24 evidence
  - O-104 organizer tiers
  - O-108 sanctions
  - the O-107 requirement
- **What it never changes:** no player gets an official automated win from a unilateral claim, from submitting first, or from the opponent's silence. Conflicting results always open a dispute case, with a private chat between both participants and an authorized official.

---

## 1. Evidence policy (configurable per competition)

The policy is part of the competition's **rule version**. It is shown to players in the room and on the upload screen, and it cannot be changed silently after registration opens (it is a critical rule).

### 1.1 Fields

| Field                  | Values                                                                                                                                   | Default (Community)      | Default (Verified / Official) |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ----------------------------- |
| `identities_required`  | Which identities must be visible: `in_game_names`, `team_names`, `both`                                                                  | `both`                   | `both`                        |
| `score_required`       | Final score visible                                                                                                                      | yes                      | yes                           |
| `match_identification` | `none` · `room_number` (typed by the host; it never appears on public pages) · `in_game_match_record` (only if the game shows one; O-18) | `none`                   | `room_number`                 |
| `screenshot`           | `none` · `final_result_each_side` · `final_result_plus_lineup`                                                                           | `final_result_each_side` | `final_result_each_side`      |
| `recording`            | `none` · `on_request` · `required_for_stages[...]` · `required_all`                                                                      | `on_request`             | `required_for_stages[final]`  |
| `official_witness`     | `none` · `spectated_for_stages[...]` (only if the spectate test passes)                                                                  | `none`                   | `spectated_for_stages[final]` |
| `evidence_deadline`    | Minutes after the result is submitted                                                                                                    | 30                       | 30                            |
| `recording_deadline`   | Hours after it is requested                                                                                                              | 24                       | 12                            |
| `retention`            | Legal policy (O-48); technical default: archive + appeal window + 90 days                                                                | default                  | default                       |
| `access`               | Fixed by role; not configurable (§1.3)                                                                                                   | —                        | —                             |

**Default limits:** screenshots up to 10 MB, recordings up to 300 MB or 10 minutes. Organizers may lower them, never raise them.

### 1.2 How evidence is handled

1. **Upload.** The file is uploaded to quarantine. The server checks the real file type from its bytes, scans it (ClamAV), computes its SHA-256, and stores the original unchanged in private storage.
2. **Revisions.** Evidence is never overwritten. A correction is a new revision linked to the old one (AC-18, AC-19).
3. **Required but missing.** A matching result does **not** auto-finalize (AC-8). The room keeps asking. When the deadline passes, an official decides.

### 1.3 Who may see evidence

| Who                                           | Sees                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The two sides of the game, and their captains | Both sides' evidence for that game                                                         |
| The assigned official                         | Everything for the game or case                                                            |
| Appeal reviewer                               | Everything in the appealed case                                                            |
| Competition moderator (not assigned)          | Nothing unless the case is assigned to them, or an escalation is open in their competition |
| Community moderator, broadcast roles          | **Never**                                                                                  |
| Spectators                                    | **Never**                                                                                  |
| Platform admin                                | Only through a case, with a reason; every view is logged                                   |

---

## 2. Organizer tiers (O-104, approved in principle)

### 2.1 What each tier may do

|                                                      | Community                                                                 | Verified                                            | Official                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------ |
| Who                                                  | Any registered user with a verified email and a player profile            | A Community organizer approved through verification | Appointed by platform administration             |
| Create and run competitions                          | Yes                                                                       | Yes                                                 | Yes (platform competitions and seasons)          |
| Manage participants, schedules, competition disputes | Yes                                                                       | Yes                                                 | Yes                                              |
| Changes official global ratings                      | **No**                                                                    | Yes, if the integrity requirements are met          | Yes                                              |
| Evidence standard                                    | Platform minimum or higher                                                | Platform Verified standard (§1.1) or higher         | Official standard                                |
| Platform appeal for players                          | No (organizer's decision is final; it is labelled "Run by the organizer") | **Yes**, under §4                                   | **Yes**                                          |
| Broadcast                                            | Request only                                                              | Request only                                        | Request only. The owner decides every broadcast. |
| Badge                                                | "Community"                                                               | "Verified"                                          | "Official"                                       |
| Cost                                                 | Free                                                                      | **Free (never a paid privilege by default)**        | —                                                |

### 2.2 Verification criteria (proposal, O-114)

An application for Verified status needs **all** of these. It never depends on the number of events alone.

1. **Identity:** Game ID verified, MFA on, account at least 60 days old.
2. **Track record:** at least 3 completed competitions as Community organizer in the last 6 months, with at least 16 entries each, and no overdue unresolved disputes.
3. **Quality signals:**
   - Dispute rate under 10% of matches.
   - Median dispute resolution under 48 h.
   - No decision overturned for misconduct.
4. **Staff:** at least one named referee other than the organizer.
5. **Rules:** uses a platform template or rules reviewed by a platform reviewer.
6. **Declarations:** conflicts of interest declared (clan membership, sponsor ties). The organizer accepts the Verified code of conduct.
7. **Review:** a platform reviewer checks it, with a written decision and an appeal route.

### 2.3 Promotion and demotion

- **Promotion:** only by application and review. Hitting a metric never promotes automatically.
- **Monitoring:** a monthly organizer scorecard, visible to the organizer and to platform staff, never public. It covers dispute rate, resolution time, overturned decisions, no-show handling and player reports.
- **Automatic review triggers** (they never demote automatically): dispute rate over 20% in a competition, any overturned decision for bias, 3 or more upheld player complaints in 90 days.
- **Demotion:** by a platform reviewer with written reasons. Running competitions continue under platform oversight, or are reassigned. Appeal to an appeal reviewer.
- **Suspension:** for serious abuse of organizer permissions. It is temporary, needs a written reason, can be appealed, and is confirmed by the owner (§5).

### 2.4 Organizer reputation

- **Public:** completed competitions, total entries, average time to finalize matches, and appeal outcomes (counts only).
- **Never public:** individual complaints, or scorecard detail.

### 2.5 Conflict-of-interest policy

- **Staff of a competition:**
  - Cannot be entrants.
  - Cannot officiate a game involving their own clan, a declared relative or friend, or a team they sponsor.
- **Organizers:** cannot decide disputes in their own competition when they are linked to either side. The case goes to another staff member, or escalates.
- **Declarations:**
  - Made when the role is granted, and updated at any time.
  - A false declaration is misconduct.
- **Checks:** run by the database and the policy at assignment time **and** at decision time (S8, S26).

---

## 3. Automated analysis: flags, never verdicts (O-24)

| Technique                                | What it does                                                                                         | Limits                                                                                                                                | Output                                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Exact hash (SHA-256)                     | Finds the same file uploaded twice, anywhere                                                         | A re-saved or cropped file has a different hash                                                                                       | `exact_duplicate` flag                                                           |
| Perceptual hash (pHash or dHash, 64-bit) | Finds visually similar images (re-saved, recompressed, slightly cropped) using a distance threshold  | Different matches can look similar (same teams, same score), so false positives happen                                                | `near_duplicate` flag with the distance                                          |
| Image similarity (region compare)        | Compares the score and name regions of two screenshots                                               | Needs a stable layout of the game screen; may break after game updates                                                                | `similar_result_screen` flag                                                     |
| Metadata                                 | Capture time compared with match time, device model where present                                    | Screenshots shared through messaging apps lose metadata. Metadata is easy to edit.                                                    | `metadata_inconsistent` advisory                                                 |
| Patterns                                 | Repeated pairings, lopsided scores in dead rubbers, disconnects while losing, frequent lost disputes | Correlation, not proof                                                                                                                | `pattern_*` flags for review                                                     |
| Cross-match reuse                        | The same image used in two different matches                                                         | **Legitimate reuse exists:** the same screenshot in a match and its own dispute or appeal, or a re-submission after a rejected upload | Reuse inside the same match or case is ignored. Reuse across matches is flagged. |

**Rules:**

- **A flag never changes a result, a rating or an account status.** It puts an item in an official's queue, with the evidence side by side.
- **Serious sanctions need a human review.** That review has written reasons and records which evidence was examined. It is never based on a flag alone.
- **Error rates:** thresholds are tuned on pilot data, and the false-positive rate is reported to staff each month.

---

## 4. Platform escalation and appeal (O-108, approved in principle)

### 4.1 When the platform can step in

The platform can intervene in **Verified and Official competitions**, and in **any** competition when there is:

- fabricated evidence,
- account impersonation,
- account sharing,
- match fixing,
- serious competitive fraud,
- abuse of organizer permissions,
- a referee conflict of interest,
- a serious breach of platform integrity policy.

### 4.2 Who reviews

- **Appeal reviewers** are platform-scoped, granted by the owner or an admin, with MFA. Doc `security/permission-matrix-v2.md` lists them.
- **Independence:**
  - Never the official who decided the case.
  - Never someone linked to either side.

### 4.3 Steps

1. **Filing.** A player files an appeal within the window (default 72 h after the decision). It gives a reason type and new evidence, or names the procedural error.
2. **Admissibility check.** Within 24 h the appeal is accepted for review, or rejected as inadmissible, with written reasons.
3. **Review.** The reviewer reads the case file (claims, evidence, chat, timeline) and may ask both sides and the official for statements.
4. **Outcome.** Upheld, or overturned, with written reasons and the rules applied.
5. **If overturned:** a correction with reconciliation (AC-27, S13). Both sides and the organizer are notified.
6. **Limit:** one platform appeal per decision. An appeal about a sanction follows §5.

---

## 5. Sanctions taxonomy (kept distinct)

| Type                                    | Scope                                              | Examples                                                                        | Who issues                                                                    | Evidence and reasons                     | Appeal                                                                      | Visibility                |
| --------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------- | ------------------------- |
| **Competition penalty**                 | One competition                                    | Warning, game forfeit, match forfeit, disqualification                          | Official, organizer or competition moderator                                  | Written reasons plus the rule clause     | To the competition's dispute route; platform appeal if Verified or Official | That competition's record |
| **Competitive eligibility restriction** | Competitive play across the platform, time-limited | Barred from Verified and Official events for N days after proven evidence fraud | Appeal reviewer, confirmed by the owner (Model A) or a second admin (Model B) | Case file with the human review recorded | Yes, to a different reviewer, then to the owner                             | The player and staff      |
| **Community moderation sanction**       | Chat and social features                           | Message removal, mute, chat ban                                                 | Community moderator                                                           | Reason and the message reference         | Yes, to an admin                                                            | The user                  |
| **Temporary platform suspension**       | Whole account, time-limited (max 90 days, O-113)   | Account sharing, impersonation, repeated fraud                                  | Appeal reviewer plus owner confirmation                                       | Full case file                           | Yes                                                                         | The user and staff        |
| **Permanent platform ban**              | Whole account                                      | Proven severe fraud after a suspension, or illegal content                      | **Owner only**, after the appeal has been heard                               | Full case file, two reviews on record    | Yes, once, to the owner                                                     | The user                  |

**Safeguards against false accusations:**

- Nothing permanent comes from automated detection.
- Proportionality: a first offence starts at the lowest level that fits, unless the evidence shows deliberate forgery.
- The accused sees the evidence against them, unless it would expose another user's private data. In that case it is summarized.
- Coordinated reporting is grouped and flagged (E §2.17). Reports alone never sanction anyone.
- Every sanction carries a review date. Temporary sanctions end automatically, through a job with audit.

---

## 6. Administrative governance (O-107 requirement, O-111 mechanism)

**Starting rule:** the platform must keep working with one administrator, and the legitimate owner can never be locked out.

### 6.1 Controls in both models

| Control               | Detail                                                                                                                                                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MFA                   | TOTP required for owner, admins and all staff. Ten one-time recovery codes. A passkey is an extra option later.                                                                                                                                                                 |
| Step-up               | Enter the TOTP again within 10 minutes before a sensitive action (doc E list)                                                                                                                                                                                                   |
| Reasons               | Mandatory free-text reason (minimum 10 characters) for every critical action, stored in the audit log                                                                                                                                                                           |
| Audit log             | Append-only. The app database role cannot update or delete it. Each row stores the previous row's hash. A **daily anchor** (the latest hash) is emailed to the owner and written to a separate storage bucket, so tampering is detectable even by someone with database access. |
| Session monitoring    | Staff sessions list device, IP region and last activity. A new privileged login from a new device notifies the owner. Privileged sessions have a 12-hour idle limit.                                                                                                            |
| Notifications         | Every high-risk action notifies the owner, and in Model B also the other admins, by email and push                                                                                                                                                                              |
| Revocable permissions | Every grant can be revoked at once; revoking closes live sessions and sockets                                                                                                                                                                                                   |
| Account recovery      | Lost device → recovery code. Lost codes → the **break-glass procedure** (§6.4). Staff accounts are recovered by the owner. The owner is recovered only through break-glass.                                                                                                     |

### 6.2 Model A — single owner, early stage

High-risk actions need **step-up, a reason and a cooling-off delay**, and the owner is notified, instead of a second person.

| Action                                                                          | Model A                                                                                                                                                                                    |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Appoint a platform admin                                                        | Step-up, reason, **24 h delay** before it takes effect; cancellable by the owner. Owner notified.                                                                                          |
| Reverse a finalized result                                                      | Step-up and reason. It takes effect at once, because competitions cannot wait. Participants are notified, the result is labelled "corrected by platform", and the appeal route stays open. |
| Bulk deletion (over 20 items)                                                   | Step-up, reason, **24 h delay**, soft delete first, hard delete after 30 days                                                                                                              |
| Permanent ban                                                                   | Owner only, after the appeal (§5)                                                                                                                                                          |
| Critical security configuration (MFA policy, roles, rate limits, provider keys) | Step-up, reason, **1 h delay**, owner notified                                                                                                                                             |

### 6.3 Model B — several administrators, mature platform

- **When it starts:** at least 2 admins have had MFA on for 30 days. The owner switches the model with step-up.
- **Dual approval:** the actions in §6.2 need a second admin's approval through `/admin/approvals`. The requester cannot approve their own request.
- **Waiting requests:** a request expires after 72 h without approval.
- **No deadlock:** if no second admin responds within 24 h, the owner may approve alone through break-glass. That is logged and every admin is notified.
- **Switching back:** the owner can return to Model A with step-up and a 24 h delay (for example if admins leave).

### 6.4 Break-glass and emergency access (owner never locked out)

1. **Sealed recovery kit.** Created at owner MFA enrolment. It holds recovery codes and a one-time **owner recovery token**. The server stores only the token's hash. The owner keeps it offline, for example printed in two places.
2. **Server-side recovery.** A CLI command run on the server with database access (`pnpm --filter @efp/api owner:recover`) resets the owner's MFA after the recovery token is entered. It writes an audit row and emails all admins. Using it needs server access **and** the token, so neither a stolen password nor a database leak alone is enough.
3. **Emergency lock-down.** The owner can freeze all staff actions except their own (incident mode). It is logged and notifies everyone.
4. **Testing.** The break-glass procedure is tested on staging every quarter (runbook).

---

## 7. Accountability reports

| Report                   | Audience                       | Contents                                                              |
| ------------------------ | ------------------------------ | --------------------------------------------------------------------- |
| Staff activity           | Owner (and admins in Model B)  | Every privileged action, reasons, cooling-off status, break-glass use |
| Official performance     | Owner, admins                  | Decisions, overturn rate, time to decide                              |
| Organizer scorecard      | Each organizer; platform staff | §2.3                                                                  |
| Integrity flags          | Integrity staff                | Flags raised, reviewed, false-positive rate                           |
| Competition transparency | Public                         | Rule-version history, dispute count, overturned results (counts only) |

---

## 8. Platform independence from spectator mode

Spectating (REC-037) is an **optional extra witness** that a rule can require. The rules still define what happens without it, so no competition depends on it:

- The `official_witness` policy falls back to `none`, and the evidence policy still requires screenshots or recordings.
- If KONAMI removes spectating, competitions requiring it switch, by a rule-version change approved by an admin, to `recording: required_for_stages[...]`.
