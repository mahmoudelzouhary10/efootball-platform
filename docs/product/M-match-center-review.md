# M. Match Center: product review

The Match Room is where the platform wins or loses. Players will stop using WhatsApp only if the room is **faster** than WhatsApp for the four things they actually do:

1. Agree a time.
2. Swap the room details.
3. Report the score.
4. Get help when something breaks.

Everything below serves those four.

## 1. What players do today (the WhatsApp baseline)

- **Reaching the opponent:** the organizer posts pairings in a group. Players DM each other, and the opponent's number comes from the group.
- **Setting up the game:**
  - The host creates a Friend Match room in eFootball and sends the **room number and password**. Guides for the game describe Friend Match rooms protected by a room number and a password; the owner to confirm the current flow, O-18.
  - Match settings (time, extra time, penalties) are agreed by message, often wrongly.
- **Reporting:** the result is a screenshot posted in the group. Disputes are arguments in the group, and the organizer decides alone.

**Why it works:** instant push on the phone, zero setup, everyone is already there.

**Why it fails:**

- No record.
- No deadlines.
- No independent official.
- Lost screenshots.
- Organizers burn out.

**So the room must match** the instant reach (push notifications, REC-034) and beat WhatsApp on structure.

## 2. The journey, stage by stage

### Before the match

| Need                  | Proposal                                                                                                                                                           | Ref              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| Know there is a match | Push, email and an in-app notification, with a deep link straight to the room                                                                                      | REC-034          |
| Agree a time fast     | Weekly availability on the profile. The room suggests the 3 best overlapping slots, shown in both players' time zones; one tap to accept. Free proposals remain.   | REC-033          |
| Not forget            | Add to calendar (`.ics`). Reminders at T-24 h, T-1 h and T-15 min, in local time.                                                                                  | REC-035          |
| Know the rules        | A "Match settings" card: length, extra time and penalties, condition, team restrictions, the disconnection rule. Both players tick "settings checked" at check-in. | REC-021, REC-022 |
| Opponent context      | Their profile, verified Game ID badge, recent form and head-to-head. No private data.                                                                              | —                |

### Ready to play

| Need               | Proposal                                                                                                                                                                         | Ref     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Check in           | One button, which opens at the check-in window                                                                                                                                   | —       |
| Who hosts          | Shown clearly, with a one-tap "I'll host instead" swap if both agree                                                                                                             | O-19    |
| Room details       | Structured fields for room number and password, a copy button each, and a "Sent" signal to the opponent. Visible only to the two sides and officials; hidden after finalization. | REC-032 |
| Talk               | Match chat with quick replies ("Joining now", "Can't find the room", "Settings wrong")                                                                                           | REC-060 |
| Something is wrong | "Problem?" opens structured issue types. Each has the fields the rule needs and pings the official.                                                                              | REC-036 |

### During the match

- **No live claims.** The platform never says a game is "live" unless the host shared the code or the agreed time passed (O-20).
- **On a disconnect:** the room opens the disconnection report with the competition's rule shown ("Replay the remaining minutes with the same score", for example). Both sides confirm what happened, or it becomes a case.

### After the match

| Need                           | Proposal                                                                                                                   | Ref          |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Report in 20 seconds           | A score stepper (no keyboard) → attach a screenshot from camera or gallery → submit. The winner is derived from the score. | AC-4         |
| Evidence that holds up         | An example of a good screenshot is shown on the upload screen (both names, score, result screen)                           | REC-050      |
| Bad connection while reporting | The submission is queued on the device and replayed with the same key                                                      | REC-040, S19 |
| Opponent's turn                | They get a push: "Confirm 2–1?" A one-tap confirm, or a reject that asks for their score.                                  | AC-7         |
| Waiting                        | A countdown to the confirmation deadline, and what happens when it passes ("An official will review", never "You win")     | AC-13        |
| Done                           | A finalized banner, next match info, and a shareable result card                                                           | REC-038      |

### Disputes

- **How it opens:** the dispute opens in the room as a banner: "Results don't match — official assigned: R. Name". One tap to the case and its chat.
- **The case view:** both claims side by side, a deadline, and the next required action for each person.

## 3. The room layout (proposal for design)

```
Mobile (390px)
┌────────────────────────────┐
│ R16 · EFSC Winter Cup      │  competition, stage
│ NSR Ahmed  2 – 1  DHB Ali  │  score only when official
│ ● Awaiting opponent (11:42)│  status + deadline
├────────────────────────────┤
│ [  Confirm the result  ]   │  ONE next action, sticky
├────────────────────────────┤
│ Room │ Chat (3) │ Timeline │  tabs
│ Room no. 48213  [copy]     │
│ Password ****   [show/copy]│
│ Settings ✓ 10 min · ET+P   │
│ Problem?                   │
└────────────────────────────┘
```

**On desktop** the room sits on the left and chat on the right. The next action stays at the top.

## 4. Reducing staff work

- **Auto-finalize** only under AC-8. Most matches should never need staff.
- **Structured issues:** each issue type maps to a rule clause, so the official sees the right paragraph next to the claims.
- **Prepared decisions:** an official picks an outcome ("Replay the remaining 4 minutes") instead of writing from scratch. Written reasons are still required.
- **Tournament-day mode** for staff (REC-084).
- **Official-hosted, spectated matches** for finals (REC-037). This removes most final-day disputes.

## 5. Where this becomes our advantage

From help pages we checked:

- Battlefy and start.gg offer a match page with chat, score reporting by both sides and an admin call.
- Battlefy's help pages say it does not intervene in organizers' decisions.

Our room goes further in four ways that matter for eFootball Mobile:

1. **eFootball-specific structure:** room number and password fields, match settings, disconnection rules.
2. **Integrity by design:** two claims, blind mode, hashed evidence, no awards by timeout.
3. **Platform-backed appeal** above the organizer (REC-052).
4. **Mobile-first speed:** push, a stepper and one action at a time.

## 6. Open questions for the owner (eFootball facts we must not guess)

1. **The exact in-game flow** for a Friend Match room today (room number, password, who can host) (O-18).
2. **What the result screen shows:** do both in-game names appear? Is there an in-game match history players can screenshot?
3. **Spectating:**
   - Does Custom Tournament spectating work for 1v1 matches the organizer is not playing in?
   - On mobile?
   - Can it be screen-captured (REC-037, REC-070)?
4. **Editable profile text:** is there a free-text field (comment, nickname) that a player can edit, for the Game ID challenge code (REC-010)?
