# Broadcast architecture and cost comparison

- **Date:** 15 Dec 2026.
- **Builds on:** Part 07, `broadcasting/F-broadcasting-strategy.md`, and the owner's additional requirements (post-review §9–10).
- **Restrictions:** no paid service is subscribed to or activated.

**Fixed rules:**

- The owner decides every broadcast.
- The broadcast lifecycle is independent of the match lifecycle.
- A failed stream never invalidates a result.
- No gameplay data is invented.

---

## 1. The production workflow, and the alternatives

**Target workflow (owner's request):**

```
Player A (phone) ─┐                       eFootball match
Player B (phone) ─┴──► eFootball servers ───────────────┐
                                                        ▼
            Spectator / referee / operator device (if spectating works, T07)
                         │ USB / capture
                         ▼
   Commentators ──► OBS (operator PC)  ◄── Our overlay pages (browser sources, token)
   (remote guest      │
    feed or mic)      │ RTMP/SRT
                      ▼
          Provider (YouTube now; managed provider later)
                      │ HLS / LL-HLS
                      ▼
   Our Broadcast Center player + our spectator chat + official/provisional score
```

| Workflow                                  | How the gameplay is captured                                                                                                 | Strengths                                                                                       | Weaknesses                                                                                                                                           | Verdict                           |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| **1. Spectator device** (target)          | An authorized device watching through in-game spectating, captured into OBS                                                  | Players need nothing; no room codes on screen; easy delay; the official can watch the same feed | **Depends on spectating working on mobile and being capturable** (T07, T15–T17). Spectator latency is unknown (T12).                                 | **Preferred, if the test passes** |
| 2. Player screen to the operator          | One player's phone mirrored or captured to the operator PC (scrcpy, cable, capture card), or a remote stream from the player | Works today; no game feature needed                                                             | One player's view only. The player needs equipment or a strong upload. Risk of room codes and notifications on screen. The player can see the delay. | **Fallback**                      |
| 3. Player streams from the phone directly | The player uses a phone streaming app to the platform channel                                                                | No operator capture needed                                                                      | Quality and battery vary. The player holds the stream key, so key control is weak. Hard to add our overlays.                                         | Only for low-stakes shows         |
| 4. On-site LAN finals                     | Phones in one venue, capture cards into a switcher                                                                           | Best quality and control                                                                        | Cost, travel, venue                                                                                                                                  | For major finals only             |

The platform design is the **same for all four**: only the "source" changes. That is why the control room tracks _sources_ as data, not as code.

---

## 2. Who does what

| Feature                                                          | Our platform                                                                                                                                     | OBS (operator)                  | Provider (YouTube / managed)     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | -------------------------------- |
| Owner selects and authorizes matches; schedule                   | **✓**                                                                                                                                            | —                               | —                                |
| Broadcast session lifecycle and status display                   | **✓** (status read from the provider)                                                                                                            | —                               | Reports the real status          |
| Multiple authorized sources: registry, labels, who operates them | **✓** (records and checklists)                                                                                                                   | Takes the actual feeds          | —                                |
| Source preview                                                   | **✓** (provider preview player or embed, when available)                                                                                         | ✓ (local preview)               | —                                |
| Source switching                                                 | — (we don't build a video switcher)                                                                                                              | **✓** (scenes)                  | —                                |
| Match intro, player and clan graphics, competition branding      | **✓** (overlay pages from official data)                                                                                                         | Places them in scenes           | —                                |
| Scoreboard, series score                                         | **✓** (official, or provisional marked)                                                                                                          | Shows them                      | —                                |
| Commentator graphics                                             | **✓** (names and handles from assignments)                                                                                                       | Shows them                      | —                                |
| Commentator audio                                                | —                                                                                                                                                | ✓ (mic, or a remote guest feed) | —                                |
| Sponsor graphics                                                 | **✓** (off gameplay until O-34)                                                                                                                  | Shows them                      | —                                |
| Intermission and technical interruption screens                  | **✓** (overlay pages; "technical break" triggered from the control room)                                                                         | Scene switch                    | —                                |
| Upcoming match and final result graphics                         | **✓**                                                                                                                                            | Shows them                      | —                                |
| Stream delay                                                     | Shows the configured value                                                                                                                       | ✓ (render delay)                | ✓ (provider latency settings)    |
| Ingest, transcoding, delivery, CDN                               | —                                                                                                                                                | Sends the feed                  | **✓**                            |
| Recording and VOD                                                | Links and metadata                                                                                                                               | Optional local recording        | **✓**                            |
| Replay management                                                | **✓** (library, visibility, links)                                                                                                               | —                               | Hosts the video                  |
| Highlight management                                             | **✓** (timestamps and titles; clips later in Stage C)                                                                                            | —                               | Hosts the VOD                    |
| Spectator chat                                                   | **✓**                                                                                                                                            | —                               | — (provider chat stays separate) |
| Stream health                                                    | **✓** (provider API status and our checks)                                                                                                       | ✓ (OBS stats)                   | ✓                                |
| Emergency termination                                            | **✓** (unpublish on our site at once, stop the session record, notify the operator; ends the provider broadcast through its API where supported) | Stops the stream                | Ends the broadcast               |
| Analytics                                                        | **✓** (our page views and chat; provider stats through its API)                                                                                  | —                               | ✓                                |

**We do not rebuild video production software.** Switching, mixing, encoding and audio belong to OBS and the provider.

---

## 3. Costs at different audience sizes

### 3.1 Assumptions

- **8 broadcasts a month, 2 hours each**, so 960 broadcast minutes a month.
- **Viewer numbers are averages across the broadcast.** Peaks are higher, but billing follows minutes watched.
- **Monthly viewer-minutes = average viewers × 960.**
  - 50 viewers: 48,000
  - 100 viewers: 96,000
  - 500 viewers: 480,000
  - 1,000 viewers: 960,000
  - 5,000 viewers: 4,800,000
- **Quality:** 720p for Mux and Cloudflare. HD output for IVS.
- **The operator's upload** is the operator's own internet (typically about 4–6 Mbps for 720p60, 6–9 Mbps for 1080p60). That is a common streaming recommendation, not checked against a provider document.
- **Our own servers carry no video**, so no bandwidth cost falls on our hosting.
- **Recordings** are kept for one month (960 minutes stored).
- **Price check dates:** prices were read from provider pages fetched on 14 and 15 Dec 2026 (UTC). Recheck them on the day of any decision.

### 3.2 Prices used

**YouTube Live, embedded**

- No infrastructure charge for streaming or embedding.

**Cloudflare Stream**

- Storage: prepaid at $5 a month per 1,000 minutes stored.
- Delivery: $1 per 1,000 minutes delivered.
- Live ingest and encoding: free.

**Mux**

- Live encoding at 720p: from $0.025 a minute (Plus tier).
- Storage up to 720p: $0.0024 per minute per month.
- Delivery up to 720p: $0.0008 a minute.
- 100,000 delivery minutes free each month.
- The pay-as-you-go plan carries a $20 monthly usage credit.
- Custom domains cost $100 a month.

**Amazon IVS (low latency)**

- Input on a basic channel: $0.20 an hour.
- Output, first tier: $0.036 an hour for SD, $0.072 an hour for HD.
- Rates fall with volume.
- The free tier for the first 12 months includes 5 hours of basic input and 100 hours of SD output a month.

### 3.3 Monthly cost (USD, before tax)

| Average viewers | YouTube embed | Cloudflare Stream                    | Mux (720p, after the $20 credit)                   | Amazon IVS (HD output)                |
| --------------- | ------------- | ------------------------------------ | -------------------------------------------------- | ------------------------------------- |
| 50              | **$0**        | $48 delivery + $5 storage = **~$53** | $24 encoding + $2 storage, delivery free → **~$6** | $3 input + $58 output = **~$61**      |
| 100             | **$0**        | **~$101**                            | **~$6** (delivery still under 100k)                | **~$118**                             |
| 500             | **$0**        | **~$485**                            | $24 + $2 + $304 delivery → **~$310**               | **~$579**                             |
| 1,000           | **$0**        | **~$965**                            | $24 + $2 + $688 → **~$694**                        | **≤ ~$1,155** (volume tiers lower it) |
| 5,000           | **$0**        | **~$4,805**                          | $24 + $2 + $3,760 → **~$3,766**                    | **≤ ~$5,763** (volume tiers lower it) |

**How to read this:**

- Mux is cheapest at small audiences because of its free delivery minutes.
- At large audiences Mux and Cloudflare are of the same order.
- YouTube costs nothing in infrastructure at any size.
- A managed provider makes sense only when **branding, own replays, control or KONAMI's permission** justify it, not to save money.

### 3.4 Free-tier limits and hidden costs

**YouTube**

- KONAMI's guidelines allow it as a listed platform.
- YouTube's own terms apply: ads, branding, takedown and copyright claims.
- Its live latency is higher than LL-HLS.
- The viewer count comes only from the API, and the API has quota limits.

**Cloudflare Stream**

- No free tier for Stream itself.
- Storage is prepaid in 1,000-minute blocks.
- Recordings of live streams count toward storage.

**Mux**

- The free plan is on-demand only. Live needs pay-as-you-go.
- A custom domain costs $100 a month.
- DRM is extra.
- Live encoding is billed for every minute live, even with zero viewers.

**IVS**

- Basic channels may not offer multiple quality levels (check before use).
- Recording to S3 adds S3 storage and request costs.
- The free tier lasts only 12 months.

**Everyone**

- Operator internet and PC.
- Capture hardware: rough estimate $0–200 per station. Not checked against stores.
- Commentator time.
- A moderator for chat.
- Re-streams.
- Rights risk (O-34).

---

## 4. The three operating levels

|                        | Zero or minimal cost (pilot)                                   | Scalable managed (growth)                                                                           | Professional production (major finals)                         |
| ---------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Delivery               | YouTube on the platform channel, embedded on our site          | A managed provider behind the same `BroadcastProvider` port. Only with KONAMI's written permission. | Managed provider, plus an optional YouTube or Twitch simulcast |
| Capture                | Spectator device (if T07 passes) or player capture with scrcpy | 1–2 spectator stations per broadcast                                                                | Dedicated stations, or on-site capture cards                   |
| Production             | 1 operator, OBS, our overlays                                  | 2 operators, a replay helper, the graphics pack                                                     | Crew, switcher, studio or remote production                    |
| Commentary             | 1–2 remote commentators                                        | 2–3 commentators plus a host                                                                        | Desk, analysts                                                 |
| Monthly infrastructure | **$0**                                                         | **~$50–700** at 50–1,000 viewers (table above)                                                      | Thousands, mostly people and venue                             |
| Our engineering        | Phase 7B (basic)                                               | Phase 9 (control room, graphics, provider adapter)                                                  | Small additions                                                |
| Moving up              | No rebuild: add a provider adapter                             | No rebuild: more sources and people                                                                 | —                                                              |

---

## 5. Basic broadcasting at the initial launch (O-117, recommended)

**Scope of Phase 7B (before the pilot):**

- Owner broadcast desk: authorize a match, schedule, assign an operator.
- A YouTube link per session.
- An embed on the match page and on `/watch`.
- Real status from the YouTube API, with nothing shown when unknown.
- An overlay page set: scorebug (official or provisional), intro card, technical break, final result.
- Emergency unpublish.
- Spectator chat with slow mode.
- The operator checklist: do-not-disturb, no room codes on screen, BGM at zero, delay set.

**Not in 7B:**

- Multi-source management.
- The graphics pack beyond the four overlays.
- Highlights.
- Analytics.
- A managed provider.

These come in Phase 9.

**Cost:** $0 infrastructure. Its only needs are one operator, one PC and the capture method chosen after the spectate test.
