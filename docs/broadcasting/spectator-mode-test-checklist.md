# Spectator mode: test checklist for three devices

**Purpose.** Before the platform relies on it in any way, check what eFootball Mobile's Custom Tournament and spectating really allow. KONAMI's v6.0 announcement (13 Aug 2026) describes Custom Tournaments for up to 8 participants, with organizer spectating. Nothing beyond that has been verified.

**Rule.** The platform is designed so that every core competition operation works without this feature (governance strategy §8). This test decides only whether spectating becomes an **optional** witness and broadcast source.

## Setup

| Device | Role                   | Account                                                 | Needs                                                                                       |
| ------ | ---------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **A**  | Player 1               | Test account A                                          | Charged, eFootball updated, notifications off, screen recording available                   |
| **B**  | Player 2               | Test account B                                          | Same as A                                                                                   |
| **C**  | Organizer or spectator | Test account C (the organizer of the Custom Tournament) | Same, plus a USB cable to a PC with OBS, and scrcpy (Android) or QuickTime (iPhone and Mac) |
| PC     | Capture                | —                                                       | OBS, a stopwatch app on screen, a stable network                                            |

- **Accounts:** use test accounts only. Never a real competition.
- **Recording:** note the device models, OS versions, the eFootball version and the network (Wi-Fi or 4G) for every test.
- **A second spectator:** if possible, add a device D. It is needed for test T07.

## Test list

For each test, record **Pass / Fail / Partial**, plus notes, screenshots and recordings.

### Availability and format

| ID  | Test                                   | How                                                                          | Record                         |
| --- | -------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------ |
| T01 | Custom Tournament exists on **mobile** | Search the game menus on A, B and C                                          | Menu path, screenshots         |
| T02 | Who can create one                     | Try to create it from C. Note any level or account requirements.             | Requirements                   |
| T03 | Formats offered                        | List them: knockout? league? groups? match length? extra time and penalties? | Full list                      |
| T04 | Maximum participants                   | Try 2, 4 and 8. Is 8 the cap?                                                | Numbers                        |
| T05 | How players join                       | Invitation? Code? Friend list?                                               | Steps, what is shown on screen |
| T06 | Organizer controls                     | Start, pause, remove a player, replay a match, change settings mid-event     | List                           |

### Spectating

| ID  | Test                                                 | How                                                                                                                         | Record                            |
| --- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| T07 | Can someone **not playing** watch a match?           | C creates a tournament with A and B and does not play. Then try D joining as a spectator.                                   | Yes or no for C; yes or no for D  |
| T08 | Can a spectator switch between simultaneous matches? | Needs 4 players (A, B, D, E)                                                                                                | Yes or no, how                    |
| T09 | Spectating outside Custom Tournament                 | Try a Friend Match between A and B: can C watch?                                                                            | Yes or no                         |
| T10 | What the spectator screen shows                      | Screenshot C during a match                                                                                                 | Names, score, clock, overlays     |
| T11 | **Private information on the spectator screen**      | Look for room numbers, passwords, account IDs, friend codes, notifications, chat                                            | Anything private seen             |
| T12 | Extra latency                                        | Start the stopwatch visible on A's screen and record A and C at the same time. Compare the moment of a goal on A against C. | Delay in seconds (repeat 3 times) |
| T13 | Quality and stability                                | 10 minutes of spectating: stutters, drops, resolution                                                                       | Notes                             |
| T14 | Does spectating affect the players?                  | Ask A and B about lag, then compare with a match without a spectator                                                        | Players' notes                    |

### Recording and broadcasting from the spectator device

| ID  | Test                                                      | How                                                                                             | Record                                                                               |
| --- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| T15 | Screen recording on C                                     | Built-in screen recorder while spectating                                                       | Does the video include game sound and picture? Any black screen (protected content)? |
| T16 | Capture to PC (Android)                                   | scrcpy over USB into OBS                                                                        | Works? Resolution, frame rate, delay                                                 |
| T17 | Capture to PC (iPhone)                                    | Wired to a Mac with QuickTime or OBS, or an HDMI adapter and capture card                       | Works? Delay                                                                         |
| T18 | Live stream test                                          | OBS → **an unlisted YouTube stream** on a test channel, 5 minutes                               | Stream health, end-to-end delay                                                      |
| T19 | Game sound and music                                      | Is in-game BGM at zero, as KONAMI's guidelines require on mobile? Is commentary audio separate? | Settings used                                                                        |
| T20 | Spectator stays connected for a full match and extra time | Full match                                                                                      | Drops                                                                                |

### Fit for our use

| ID  | Test                    | How                                                                                       | Record            |
| --- | ----------------------- | ----------------------------------------------------------------------------------------- | ----------------- |
| T21 | Clan encounter fit      | With 8 players: can 4 parallel 1v1 games be run and watched? Can a decider be added?      | Yes or no, limits |
| T22 | Independent referee fit | Could a referee confirm the result from the spectator view alone? Are both names visible? | Yes or no         |
| T23 | Results inside the game | Does the Custom Tournament show results or a bracket that can be screenshot as evidence?  | Screenshot        |
| T24 | Disconnects             | Disconnect A mid-match: what do C, A and B see? What does the game record?                | Behaviour         |
| T25 | Repeatability           | Repeat T07, T12 and T16 on a second day                                                   | Same results?     |

## Decision rules after the test

| Result                       | Decision                                                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| T07 + T22 pass               | Spectated official matches become an option for Verified and Official stages (REC-037). They are never mandatory for Community events. |
| T07 + T15 or T16 + T11 clean | The spectator device becomes the recommended broadcast source (REC-070)                                                                |
| T11 shows private data       | The operator checklist covers what to hide, or spectator capture is rejected                                                           |
| T09 fails                    | Spectating works only for Custom Tournament events. The room flow must support both "Friend Match room" and "Custom Tournament".       |
| Anything fails               | The platform keeps the screenshot and recording evidence path, and player capture for broadcasts                                       |

## What to send back

1. The filled tables.
2. The screenshots and short clips.
3. The device and version list.
4. The facts for O-18:
   - The Friend Match room flow.
   - What the result screen shows.
   - Whether an editable profile text field exists.
