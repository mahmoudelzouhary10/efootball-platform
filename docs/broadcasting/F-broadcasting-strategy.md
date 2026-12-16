# F. Broadcasting strategy

This document builds on Part 07 and on the preliminary recommendation in the master specification. It keeps every rule from them:

- The owner controls which matches are broadcast.
- No public broadcast goes out without that permission.
- Video never passes through our API.
- No gameplay data is made up.
- Broadcast status and match status stay separate.

## 1. Three things decide the whole design

1. **Rights (blocker O-34).**
   - KONAMI's public video guidelines (effective 2 Dec 2026, checked 15 Dec 2026) allow streaming only on a listed set of platforms. YouTube and Twitch are on the list. Our own website is not.
   - Commercial use and advertising for other companies are not allowed.
   - The guidelines do not cover hosting tournaments.
   - Until KONAMI answers in writing, every plan below streams **to the platform's own YouTube channel (or Twitch) and embeds it on our site**.
2. **Capture is a phone problem.**
   - eFootball Mobile runs on players' phones, and capturing two phones in two cities is the hard part.
   - Our best opening is **spectating**. KONAMI's v6.0 update (13 Aug 2026) added Custom Tournaments, where the organizer can watch participants' matches live.
   - If a broadcast operator can spectate on one device and capture that device, the players need nothing.
   - This has to be tested (O-106).
3. **We are not a video company.** Ingest, transcoding and delivery stay with providers. We build the product around the video: control room, graphics, chat, scheduling, records.

## 2. The building blocks

| Block                        | Stage A (low budget)                                                                                                                           | Stage B (growing)                                              | Stage C (professional)                                                                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gameplay capture             | Spectator device (if REC-070 works), otherwise the player's phone mirrored to the operator PC                                                  | As A, plus a second spectator device for replays and close-ups | Dedicated spectator stations, and on-site finals with capture cards                                                                                             |
| Phone to PC                  | Android: scrcpy (free, open-source mirroring over USB or Wi-Fi). iOS: wired capture into OBS on a Mac, or an HDMI adapter with a capture card. | Capture cards for each station                                 | Studio capture                                                                                                                                                  |
| Production                   | OBS on one PC (free)                                                                                                                           | OBS plus a second operator                                     | Broadcast switcher, multi-PC, replay operator                                                                                                                   |
| Commentary                   | Remote guests via a browser link into OBS (for example VDO.Ninja, free), or the operator mic                                                   | 2 remote commentators plus an on-air host                      | Studio desk                                                                                                                                                     |
| Graphics                     | Our overlay pages (scorebug, player and clan cards, bracket)                                                                                   | Plus head-to-head, form, stage graphics                        | Plus an animated package and sponsor slots (after O-34)                                                                                                         |
| Ingest and delivery          | YouTube Live on the platform channel, embedded on our site                                                                                     | YouTube, plus Twitch as a second outlet                        | Managed provider (Cloudflare Stream, Mux or Amazon IVS) behind the same port, **only with KONAMI's permission**, so the player sits on our site under our brand |
| Latency                      | YouTube normal, low or ultra-low latency settings                                                                                              | Same                                                           | LL-HLS from the provider (about 3–5 s)                                                                                                                          |
| Delay against stream sniping | OBS render delay or the provider delay, e.g. 3 min for live competitive matches (O-37)                                                         | Same                                                           | Same, enforced in the control room                                                                                                                              |
| Spectator chat               | Our real-time module (Part 06)                                                                                                                 | Plus moderation shifts                                         | Plus multiple language channels                                                                                                                                 |
| Replays                      | YouTube VOD links                                                                                                                              | Clip list with timestamps (REC-073)                            | Hosted VOD and clipping, Stage C provider                                                                                                                       |
| Analytics                    | YouTube Analytics plus our page views                                                                                                          | Plus per-broadcast reports (REC-074)                           | Plus sponsor reports (our surfaces only)                                                                                                                        |

## 3. Cost by scenario (estimates; to recheck on the day of decision)

**What the prices rest on:**

- Provider prices were seen on 15 Dec 2026 (Part 07 table).
- Hardware prices are rough market estimates. They were **not** checked against a store.
- No paid service is used without the owner's approval.

|                      | Stage A                                                                            | Stage B                                                       | Stage C                                                                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Video infrastructure | $0 (YouTube and Twitch are free to stream to)                                      | $0                                                            | Provider usage. Example from Part 07: a 2-hour final watched by 1,000 people on average is about 120,000 delivered minutes, roughly $120 on Cloudflare Stream, plus storage. |
| One-off equipment    | Existing PC plus a USB cable: about $0. Add a headset mic (rough estimate $30–80). | 1–2 capture cards and a second PC (rough estimate $300–1,500) | Studio and on-site gear (thousands, venue-dependent)                                                                                                                         |
| People               | 1 operator, plus 1 commentator (volunteer or paid, owner's choice)                 | 2 operators, 2–3 commentators, 1 chat moderator               | A full crew                                                                                                                                                                  |
| Our engineering      | Phase 9 Stage 1                                                                    | Small additions (graphics, analytics)                         | A provider adapter and on-site playback (Phase 9 Stage 2)                                                                                                                    |

## 4. Moving between stages without a rebuild

- **One `BroadcastProvider` port** (C §6). YouTube is the first adapter, and a managed provider is the second. Sessions, the control room, overlays, chat and analytics do not change.
- **The broadcast session is the unit everywhere.** A session links a match (optional), a provider reference, the delay and the staff. The move from A to C changes only the provider and the capture.
- **Overlays read official data** through a read-only channel, so they work the same for every provider.
- **Capture is operations, not code.** Better capture gear needs no platform change.

## 5. Product features beyond "an embedded video"

**Owner's broadcast desk**

- A calendar of authorized broadcasts.
- A request queue from organizers ("feature my final").
- Approve or decline, with a reason.
- Assign the operator and commentators.
- Homepage feature toggle.

**Control room**

- Status from the provider, with no invented LIVE badge.
- Delay shown.
- Preview.
- Scoreboard: a provisional score typed by the operator, which turns "official" automatically once the match is finalized.
- Graphics queue (next match, head-to-head).
- Emergency stop.
- Chat moderation.
- Activity log.

**Graphics pack** (REC-072), from official data only

- Scorebug.
- Series progress (clan encounter games 1–5).
- Player card: verified badge, rating tier, form.
- Clan card: logo, TAG, record.
- Bracket path.
- "Up next".
- Final results.

**Viewer experience**

- `/watch` with the live player.
- Spectator chat.
- The match card with the official or provisional score, clearly labelled.
- Follow a broadcast to get a push when it goes live.
- Replay library.
- Highlight timestamps.

**Commentator kit**

- A pre-match sheet from official data: head-to-head, recent form, path to this round, clan history.
- No invented statistics.

**Sponsor graphics**

- Off gameplay until O-34 is answered: competition pages, intro and outro cards, the prize partner line.
- No sponsor graphic sits over gameplay before KONAMI says it may.

## 6. Privacy and safety

- **Consent:** registration in a competition with broadcast eligibility includes broadcast consent (O-36). Faces are never required on stream.
- **Room codes:**
  - With spectator capture, room codes never appear on stream.
  - With phone capture, the operator checklist says: start capture **after** joining the room.
  - The control room shows a reminder.
- **Notifications on the captured phone:** "Do not disturb" is on the operator checklist.
- **Stream sniping:** a delay on every live competitive broadcast. Finals played as a show may use 0.
- **Minors:** players under the age floor (O-32) are not broadcast without a guardian's consent. The legal text for this comes from the owner's advisers.

## 7. Recommendation

1. **Run the spectate test first** (O-106). It costs nothing and changes the whole capture strategy.
2. **Launch Stage A with the pilot.** Its job is to show finals on the platform's YouTube channel, embedded on our site, with our graphics and our chat.
3. **Grow to Stage B** once there are regular broadcasts every week.
4. **Stage C waits for KONAMI's written permission and a sponsor or budget.** The architecture is ready for it on day one, so waiting costs nothing.
