# O. Design system gap review

**Rule for this doc:** the selected design direction is not replaced or restarted here. This review checks whether it can carry everything in the ten directives, and lists what is missing.

**One open item:** the dark v2 direction ("Dawrix", 15 Dec) still waits for the owner's approval (O-1). Everything below assumes v2 is the direction. If another direction is chosen, the same gap list applies.

## 1. Effect of the English-only decision on v2

| v2 element                     | Effect                                                                                | Recommendation                                                                                                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kufam (Arabic display)         | No longer needed for the interface                                                    | Drop it from the UI type stack. Keep Anybody (Latin display) and a Latin text face.                                                                                              |
| IBM Plex Sans Arabic (text)    | Not needed for the UI, but user content will contain Arabic (names, clan names, chat) | Keep an Arabic-capable fallback for user text only. IBM Plex Sans Arabic pairs with IBM Plex Sans, so **IBM Plex Sans plus Plex Arabic as fallback** keeps one family (REC-003). |
| RTL mirroring, score direction | Not needed for the layout                                                             | Fixed LTR. Isolate user text with `dir="auto"` and `<bdi>` so an Arabic display name never reorders the score line.                                                              |
| Arabic screens (6 of 12)       | Out of scope                                                                          | Keep them as reference only; build English.                                                                                                                                      |
| Copy                           | Written Arabic-first, with English as a translation                                   | Rewrite the English as primary copy (plain, sports-broadcast tone), not as a translation                                                                                         |

## 2. What v2 already covers well

- **Broadcast scorebug and score presentation:** score direction, official versus provisional.
- **Strong display typography and a single accent.** It avoids the neon-purple gaming template.
- **Crest plate** with a TAG fallback, as clan identity without per-clan colours.
- **Tables, brackets, groups, facts, results** for competition screens.
- **Masthead, tracker and status chips**, plus a mobile dock.
- **An admin queue and review pattern.**

## 3. Missing components

The REC column points to the recommendation register (P0 = before Phase 6 at the latest).

| Component                                                                                                              | Needed for                                | Priority | REC              |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------- | ---------------- |
| **Next-action bar** (sticky, state-driven, with a countdown)                                                           | Match Room, dashboard                     | P0       | REC-031          |
| **Deadline countdown** (server time; warning and expired states)                                                       | Rooms, disputes, check-in, registration   | P0       | REC-100          |
| **State set:** loading skeleton, empty, error with retry, 403 with reason, 404, offline banner, reconnecting           | Every page (Part 10)                      | P0       | REC-100          |
| **Status chip set** for every machine in doc D (competition, match, game, dispute, broadcast)                          | Everywhere                                | P0       | —                |
| **Provisional / official marker**                                                                                      | Scores, standings, broadcasts             | P0       | —                |
| **Room details card** (room number, password, copy, reveal, "sent")                                                    | Match Room                                | P0       | REC-032          |
| **Match settings card** with a "checked" tick                                                                          | Match Room                                | P0       | REC-021          |
| **Score stepper and evidence uploader** (camera or gallery, example screenshot, progress, quarantine status)           | Result submission                         | P0       | REC-050          |
| **Claims comparison** (both claims side by side, differences highlighted)                                              | Dispute case, official view               | P0       | —                |
| **Dispute banner and case timeline**                                                                                   | Room, case                                | P0       | —                |
| **Decision form** (outcome picker, reasons field, rule reference picker, step-up prompt)                               | Officials                                 | P0       | —                |
| **Chat** (messages with bidi isolation, quick replies, system messages, read-only and slow-mode states, report action) | Match, dispute, clan and competition chat | P0       | REC-060          |
| **Notification centre and toasts**                                                                                     | Global                                    | P0       | —                |
| **Lineup builder** (slots, substitutes, hidden until reveal, reveal animation once)                                    | Clan encounters                           | P1       | —                |
| **Schedule proposals** (three suggested slots shown in two time zones)                                                 | Room                                      | P1       | REC-033          |
| **Availability grid** (weekly)                                                                                         | Profile, clan                             | P1       | REC-033          |
| **Registration flow** (eligibility checks, waiting list position)                                                      | Competitions                              | P1       | —                |
| **Organizer task list** (grouped by urgency)                                                                           | Organizer workspace                       | P1       | —                |
| **Wizard** (competition from a template)                                                                               | Organizer                                 | P1       | REC-020          |
| **MFA screens** (enrol, recovery codes, step-up modal)                                                                 | Account, staff                            | P1       | —                |
| **Verified badges** (player, clan, organizer tier)                                                                     | Profiles, lists                           | P1       | REC-015          |
| **Rating tier badge and rating chart**                                                                                 | Profiles, rankings                        | P1       | REC-080, REC-102 |
| **Form guide, head-to-head bar**                                                                                       | Profiles, match pages, overlays           | P1       | REC-102          |
| **Broadcast player frame** (status from the provider, viewer count hidden when unknown, follow button)                 | Watch                                     | P1       | —                |
| **Overlay set at 1920×1080** (scorebug, player and clan cards, series, bracket, up next)                               | OBS                                       | P1       | REC-072          |
| **Result share card** (an image generated on the server)                                                               | Post-match                                | P1       | REC-038          |
| **Confirm dialogs for destructive actions** (typed confirmation for disband, step-up for decisions)                    | Clan, staff                               | P1       | —                |

## 4. Missing screens

**Designed nowhere yet:**

- Match Room (1v1 and clan game).
- Dispute case: party view and official view.
- Officials' case queue.
- Organizer workspace: task list, competition settings, draw, match monitor.
- Registration and check-in.
- Lineup submission.
- Notification centre.
- Chat inbox and channel.
- Account security (MFA).
- Game ID verification.
- Broadcast desk and control room.
- Watch page.
- Rankings.
- Help and rules.
- Admin: users, roles, jobs, flags, audit.

**Already in v2 but needing a rework:**

- The v2 "match centre". It shows one side submitting and the other confirming. It needs to become the Match Room (O-2), and the decider wording must be corrected (open point 12).

## 5. Interaction patterns to define once

- **One primary action per screen state.** Secondary actions sit behind "More".
- **Optimistic updates only where the server cannot refuse.** Never optimistic for results or decisions.
- **Real-time updates** arrive as a calm in-place change with a short highlight, never a jump or reload.
- **Errors** sit next to the field or action, and every error code has a plain English sentence.
- **Destructive actions** use a typed confirmation or a step-up, never just a red button.
- **Keyboard:** every control is reachable; the focus ring shows; Escape closes dialogs; arrow keys work in lineup and score steppers.

## 6. Responsive rules

| Rule                                                                                                                | Applies to   |
| ------------------------------------------------------------------------------------------------------------------- | ------------ |
| Mobile (360–430): one column, the next-action bar at the bottom within thumb reach, tabs for Room / Chat / Timeline | Rooms, cases |
| Tablet (768–1023): room plus chat side by side if the width allows                                                  | Rooms        |
| Desktop (≥1024): room on the left, chat on the right, timeline under the room                                       | Rooms, cases |
| Tables turn into stacked rows on mobile; brackets pan and zoom                                                      | Competitions |
| The control room is desktop only, with a clear notice on mobile                                                     | Broadcast    |

## 7. Accessibility

- **Contrast:** check the orange accent `#ff4a1f` on graphite `#18191b` for small text. Use it for large text, icons and fills; body text stays ink. Measure before approval.
- **Status is never colour alone:** chips carry a word ("Disputed") and an icon.
- **Motion:** respect reduced motion. The lineup reveal and the god-rays effect turn off.

## 8. What needs the owner

- **O-1:** approve v2 as the direction, in its English-only form.
- **REC-101:** allow the missing core screens (Match Room, dispute, official case) to be designed in v2's language before Phase 6. This adds screens and changes nothing already approved.
