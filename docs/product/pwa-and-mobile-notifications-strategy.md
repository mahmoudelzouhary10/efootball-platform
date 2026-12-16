# PWA and mobile notification strategy

- **Status:** approved by the owner (O-105). Push and the installable app are required before the first community pilot.
- **This document:** a plan. Nothing here is implemented yet.
- **Date facts were checked:** 15 Dec 2026, from public documentation and articles. Browser behaviour changes often, so every claim below goes into the device test matrix (§7) before the pilot.

## 1. The principle

**Push helps people reach their match. It is never what the competition depends on.**

- Every deadline is visible inside the platform.
- Every critical notification has a second channel.
- Deadlines are long enough that a missed push does not decide a match.
- A missed notification never counts as silence or as agreement (AC-13).

## 2. What the platforms allow (checked 15 Dec 2026; to be tested)

| Platform                              | Install                                                                               | Web push                                                                                                                                  | Limits that matter                                                                                                                                               |
| ------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android, Chrome and Chromium browsers | Install prompt (`beforeinstallprompt`) and an install banner                          | Yes, also from a normal tab                                                                                                               | Battery savers and OEM "app killers" can delay delivery. Users may block notifications for the site.                                                             |
| Android, Firefox                      | Add to home screen                                                                    | Yes                                                                                                                                       | Same                                                                                                                                                             |
| iOS and iPadOS 16.4+                  | **Manual only:** Share → Add to Home Screen. There is no programmatic install prompt. | **Only for web apps added to the Home Screen, not from a Safari tab.** Permission must be asked from a user tap inside the installed app. | The install step is the main loss of users. Storage can be cleared more readily than on Chrome. Background sync is not available.                                |
| iOS, EU                               | Sources conflict about whether Home Screen web apps and push work in the EU           | Unknown                                                                                                                                   | **Must be tested on a device with an EU region** before relying on it. The core audience is in the Middle East and North Africa, so it does not block the pilot. |
| Desktop Chrome, Edge, Firefox, Safari | Optional install                                                                      | Yes                                                                                                                                       | Only delivered while the browser is running (OS dependent)                                                                                                       |

## 3. Architecture

| Part              | Design                                                                                                                                                                                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web app manifest  | Name, short name (placeholder until O-52), icons, `display: standalone`, `start_url: /dashboard?source=pwa`, `scope: /`, theme colours from the design system. `lang: en`, `dir: ltr`.                                                                                                               |
| Service worker    | One worker, scope `/`, built with the web app and versioned with every release. Precaches the app shell and the offline page. Network-first for API calls, never caching private API responses. Handles `push` and `notificationclick`.                                                              |
| Offline behaviour | The shell loads offline. The Match Room shows the last known state with an "Offline, last updated hh:mm" banner. Result submissions wait in IndexedDB with their idempotency key, and are re-sent when the app is open again; there is no Background Sync on iOS (S19).                              |
| Push protocol     | Standard Web Push with VAPID keys. **No paid push service needed.** The browsers' own push services deliver the messages. The VAPID private key lives in the secret store and never in logs.                                                                                                         |
| Subscriptions     | Table `push_subscriptions`: user, endpoint (unique), keys, user agent class, created, last success, failure count. The API runs on Phase 3A's foundations and gets its own module, `notifications/push`, in Phase 5.                                                                                 |
| Sending           | A pg-boss job per notification and channel. The payload is small and carries a type, a title, short text and a deep link. Retries with backoff. A 404 or 410 from the push service deletes the subscription.                                                                                         |
| Payload privacy   | **Never in a push payload:** room codes, evidence, private message text from match or dispute chats, scores before they are official. A chat push says "New message from {name} in your match room", without the message text by default; showing it is a user setting, and never for dispute chats. |
| Deep links        | Every notification opens the exact screen. For example `/matches/{id}/room#confirm` or `/disputes/{no}`. If the session has expired, the user logs in and is returned to the same screen.                                                                                                            |
| Grouping          | The `tag` replaces older notifications for the same match ("Your match starts in 15 min" replaces "in 1 h"). At most one chat push per room every 2 minutes.                                                                                                                                         |

## 4. Asking for permission

1. **Never on the first visit.**
2. **The first ask comes with value.** After registering for a competition, or opening a first Match Room: "Get a phone alert when your match is ready and when your opponent reports the score."
3. **On iOS the install comes first.** A short guide (`/install`): Share → Add to Home Screen → open the app → tap "Turn on alerts". Detection uses `navigator.standalone` and the display mode, so it is never shown to people who already installed.
4. **A refusal is respected.** The prompt is offered again later from settings, not by nagging.
5. **A status chip** on the dashboard shows "Alerts: on / off / not supported", with a fix link.

## 5. What gets a notification

**Priority:**

- **C** (critical) always has a second channel and ignores quiet hours.
- **N** (normal) follows the user's preferences and quiet hours.

| Event                                                           | Priority        | Push                       | Email  | In-app   | Notes                                       |
| --------------------------------------------------------------- | --------------- | -------------------------- | ------ | -------- | ------------------------------------------- |
| Match scheduled or time confirmed                               | N               | ✓                          | ✓      | ✓        | Adds an `.ics` link                         |
| Reminders T-24 h, T-1 h                                         | N               | ✓                          | T-24 h | ✓        | In the user's time zone                     |
| Check-in opens; T-15 min before it closes                       | **C**           | ✓                          | ✓      | ✓ banner | —                                           |
| Opponent checked in or ready                                    | N               | ✓                          | —      | ✓        | —                                           |
| Room code shared                                                | **C**           | ✓ (no code in the payload) | —      | ✓        | —                                           |
| New match chat message                                          | N               | ✓ (throttled)              | —      | ✓        | —                                           |
| Result confirmation requested                                   | **C**           | ✓                          | ✓      | ✓ banner | Repeated at T-50% and T-10% of the deadline |
| Result finalized                                                | N               | ✓                          | —      | ✓        | —                                           |
| Dispute opened, official assigned, evidence requested, decision | **C**           | ✓                          | ✓      | ✓        | —                                           |
| Appeal window closing                                           | **C**           | ✓                          | ✓      | ✓        | —                                           |
| Organizer help: help request, overdue match, unassigned dispute | **C** for staff | ✓                          | ✓      | ✓        | To on-duty staff                            |
| Registration decision, waiting-list promotion                   | N               | ✓                          | ✓      | ✓        | —                                           |
| Clan invitation or request                                      | N               | ✓                          | ✓      | ✓        | —                                           |
| Broadcast you follow is going live                              | N               | ✓                          | —      | ✓        | Only from real provider status              |

## 6. Fallbacks for critical deadlines

1. **In-app.** A persistent banner and a dashboard task. It is shown until the user acts.
2. **Email.** Sent for every C item. Email deliverability (SPF and DKIM) is set up in Phase 5.
3. **Push delivery is visible to staff, not to opponents.** If push was not delivered or not clicked, the official sees it in the case. This stops "I never got the notice" from being a hidden factor.
4. **Generous defaults.** For example, a 60-minute confirmation deadline, check-in opening 30 minutes before. An official can extend.
5. **Optional later:** a Telegram bot that sends links only (O-116). Free API. Never used for coordination itself.
6. **SMS and WhatsApp:** not used. They are paid, and WhatsApp is what the platform replaces.

## 7. Test matrix (before the pilot)

| Device                                             | OS and browser                       | Install | Push in background | Push with the phone locked | Deep link | Offline submit |
| -------------------------------------------------- | ------------------------------------ | ------- | ------------------ | -------------------------- | --------- | -------------- |
| Mid-range Android (e.g. Samsung A-series)          | Android 13+ Chrome                   |         |                    |                            |           |                |
| Low-end Android (2–3 GB RAM)                       | Android 11+ Chrome                   |         |                    |                            |           |                |
| Xiaomi or Oppo device (aggressive battery manager) | MIUI or ColorOS                      |         |                    |                            |           |                |
| iPhone                                             | iOS 17 / 18 / 26 Safari, home screen |         |                    |                            |           |                |
| iPhone set to an EU region                         | iOS current                          |         |                    |                            |           |                |
| Desktop                                            | Chrome, Safari                       |         |                    |                            |           |                |

**Measured in the pilot:**

- Opt-in rate per platform.
- Delivery success rate (push service accepted).
- Click-through rate.
- Share of critical items acted on before the deadline.

**Target:** at least 90% of confirmation requests acted on before the deadline. If iOS opt-in stays under 40%, add the Telegram fallback (O-116).

## 8. Where it lands in the roadmap

| Phase      | Work                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------- |
| 3B         | Manifest, service worker shell, install guide page, offline page, notification status chip (design) |
| 5          | Push subscriptions, VAPID, sending jobs, preferences, quiet hours, email for critical items         |
| 6          | Match Room events wired in, offline result queue, deep links into rooms and cases                   |
| Pilot gate | The test matrix in §7 passes on at least one Android and one iPhone                                 |
