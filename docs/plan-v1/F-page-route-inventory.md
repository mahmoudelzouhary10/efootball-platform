# F. Page and route inventory

## Conventions

**Prefixes**

- Every product route sits under `/{locale}`. `ar` is the default and RTL; `en` is LTR.
- Overlays live under `/overlay`. They have no locale prefix and are set by a token parameter.

**Status column**

- _Built_ means the page exists on `main`.
- _Phase N_ means doc G delivers it.

**Every page handles these states**

- loading
- empty
- error (with a retry)
- 403 (with the reason and what to do)
- 404
- offline or disconnected (a banner, plus a reconnect status for live pages)
- success

The tables add page-specific states: expired deadline, pending confirmation, dispute, waiting list and so on.

**Navigation**

- Desktop: a top bar with Home, Matches, Competitions, Clans, Rankings and Watch, then the notification bell and the user menu. Staff areas open from the user menu.
- Mobile: a bottom bar with Home, Matches, Competitions, Chat and Me. Watch sits inside Home, and staff areas open from Me.
- **Match first:** if the user has a live or upcoming match, Home opens with its card. The Matches tab carries a badge when a match needs an action.

**Layout rules**

- Desktop width runs from 1024 to 1440+.
- Mobile is 360–430 wide and every flow can be finished one-handed.
- Tables turn into stacked rows on mobile. They never scroll sideways, except brackets, which pan.

## 1. Public

| Route                                                                     | Purpose                                                                                             | Desktop                                                   | Mobile                                | Extra states                                                                          | Status                         |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------ |
| `/`                                                                       | Home: live and upcoming broadcasts, featured competitions, recent official results, your next match | Hero for the next live or featured item; two-column below | Single column; your match card first  | Nothing live (shows upcoming); nothing at all (onboarding)                            | Built (to redesign)            |
| `/competitions`                                                           | Discover: filter by format, status, entry kind, region                                              | Filters on the side                                       | A filter sheet                        | No results                                                                            | Phase 4                        |
| `/competitions/[slug]`                                                    | Overview, rules (versioned), schedule, prizes, staff                                                | Tabs: Overview / Bracket / Standings / Matches / Rules    | Tabs scroll; sticky register button   | Registration closed or full (waiting list), paused, cancelled                         | Phase 4                        |
| `/competitions/[slug]/bracket`                                            | Bracket from official results only                                                                  | Full bracket, pan and zoom                                | Round-by-round swipe                  | Undecided slots show "to be decided", not a guess                                     | Phase 4                        |
| `/competitions/[slug]/standings`                                          | Groups and league tables                                                                            | Full table                                                | Rank, entry, points, plus expand      | Provisional while games are disputed: a marker                                        | Phase 4                        |
| `/matches/[id]`                                                           | Public match page: official result, games, status, broadcast if enabled                             | Score header, games list                                  | The same, stacked                     | Disputed (no score shown as official), provisional broadcast score marked             | Phase 6                        |
| `/players/[username]`                                                     | Profile, Game ID status, clans, history, record, rating, honours                                    | Two columns                                               | Stacked                               | Private history (respects settings), provisional rating                               | Built (expand in Phases 7–8)   |
| `/clans` · `/clans/[tag]`                                                 | Discovery and clan page (members, history, trophies)                                                | —                                                         | —                                     | Disbanded                                                                             | Built (expand)                 |
| `/rankings` · `/rankings/clans`                                           | Global, country and season ladders                                                                  | Table with filters                                        | Stacked rows                          | Provisional players hidden, with a note                                               | Phase 8                        |
| `/watch` · `/watch/[id]`                                                  | Broadcast Center and player                                                                         | Player with chat beside it                                | Player on top, chat below, fullscreen | Not live yet, interrupted, ended, replay processing; viewer count hidden when unknown | Phase 9                        |
| `/news` · `/news/[slug]`                                                  | Editorial                                                                                           | Article                                                   | Article                               | —                                                                                     | Phase 10                       |
| `/login` `/register` `/forgot-password` `/reset-password` `/verify-email` | Auth                                                                                                | —                                                         | —                                     | Locked by rate limit, expired token                                                   | Built                          |
| `/legal/privacy` `/legal/terms` `/legal/rules`                            | Policies and default competition rules                                                              | —                                                         | —                                     | —                                                                                     | Phase 11 (text from the owner) |

## 2. Signed-in player

| Route                                                                            | Purpose                                                                                                                                    | Desktop                              | Mobile                                                                                | Extra states                                                                                                                                                                | Status                                    |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `/dashboard`                                                                     | Task list: actions needed, next matches, invitations, verification status                                                                  | Columns                              | List ordered by urgency                                                               | Nothing to do                                                                                                                                                               | Built (rework in Phase 6)                 |
| `/matches`                                                                       | My matches: action needed / upcoming / finished                                                                                            | Grouped list                         | Tabs                                                                                  | —                                                                                                                                                                           | Phase 6                                   |
| `/matches/[id]/room`                                                             | **Match Room**: header, countdown, next-action panel, check-in, schedule proposals, room code, chat, submissions, evidence, timeline, help | Room on the left, chat on the right  | Next action on top, then tabs for Room / Chat / Timeline, plus a sticky action button | Check-in open or closed, waiting for the opponent, awaiting confirmation, disputed (link to the case), finalized, cancelled or voided, deadline passed, socket reconnecting | Phase 6                                   |
| `/matches/[id]/games/[n]`                                                        | The room for one game inside a clan encounter                                                                                              | As the room                          | As the room                                                                           | As the room                                                                                                                                                                 | Phase 6                                   |
| `/disputes/[caseNo]`                                                             | Dispute case (party view): claims, evidence, chat, timeline, decision, appeal                                                              | Case on the left, chat on the right  | Tabs                                                                                  | Awaiting evidence (with its deadline), decided, appeal window open or closed                                                                                                | Phase 6 (appeal in Phase 7)               |
| `/chat` · `/chat/[channel]`                                                      | Inbox: DMs, clan, competition channels; global chat                                                                                        | Channel list beside the conversation | List, then the conversation                                                           | Blocked, message request pending, slow mode, read-only                                                                                                                      | Phase 5 (global chat and DMs in Phase 10) |
| `/notifications`                                                                 | All notifications                                                                                                                          | List                                 | List                                                                                  | —                                                                                                                                                                           | Phase 5                                   |
| `/me/profile`                                                                    | Edit profile, Game ID, availability                                                                                                        | —                                    | —                                                                                     | Verification pending, rejected (with reason)                                                                                                                                | Built (expand in Phase 4)                 |
| `/me/verification`                                                               | Submit Game ID proof                                                                                                                       | —                                    | —                                                                                     | —                                                                                                                                                                           | Phase 4                                   |
| `/me/competitions`                                                               | Registrations, waiting list, check-in                                                                                                      | —                                    | —                                                                                     | —                                                                                                                                                                           | Phase 4                                   |
| `/account` · `/account/security` · `/account/privacy` · `/account/notifications` | Password, sessions, MFA, privacy, delete, export, notification preferences                                                                 | —                                    | —                                                                                     | MFA required (privileged roles)                                                                                                                                             | Built in part; Phases 3, 5, 11            |

## 3. Clan

| Route                              | Purpose                                                       | Status                           |
| ---------------------------------- | ------------------------------------------------------------- | -------------------------------- |
| `/clans/apply`                     | Apply for a clan                                              | Built                            |
| `/clans/[tag]/manage`              | Members, invitations, requests, roles, announcements, disband | Built (expand in Phases 5 and 7) |
| `/clans/[tag]/competitions/[slug]` | Roster, substitutes, lineups (hidden until reveal), deadlines | Phase 4 (lineups in Phase 6)     |
| `/chat/clan-[tag]`                 | Clan chat and announcements                                   | Phase 5                          |

## 4. Organizer workspace

| Route                                     | Purpose                                                                                                                               | Desktop and mobile                              | Status                          |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------- |
| `/organizer/apply`                        | Organizer application                                                                                                                 | Form                                            | Phase 4                         |
| `/organizer`                              | **Task list**: overdue matches, missing check-ins, unconfirmed results, open and unassigned disputes, next rounds, broadcast requests | Desktop first. Mobile is read and act on tasks. | Phase 4 (tasks grow in Phase 6) |
| `/organizer/competitions/new`             | Create from a template (wizard)                                                                                                       | Desktop first; works on mobile                  | Phase 4                         |
| `/organizer/competitions/[slug]`          | Settings and rule versions, entries and approvals, waiting list, draw, schedule, staff, announcements                                 | Tabs                                            | Phase 4                         |
| `/organizer/competitions/[slug]/matches`  | Match monitor, filtered by state                                                                                                      | Table, or stacked on mobile                     | Phase 6                         |
| `/organizer/competitions/[slug]/disputes` | Dispute queue                                                                                                                         | —                                               | Phase 6                         |
| `/organizer/competitions/[slug]/results`  | Standings, exports (logged), prizes, completion                                                                                       | —                                               | Phases 6 and 10                 |

## 5. Officials (referee and dispute moderator)

| Route                       | Purpose                                                                                                                                | Status  |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `/officials/cases`          | My cases by deadline and priority                                                                                                      | Phase 6 |
| `/officials/cases/[caseNo]` | Official view: claims side by side, evidence viewer, request evidence, chat, decision form (written reasons, rule references), step-up | Phase 6 |

## 6. Broadcast

| Route                     | Purpose                                                                                                                | Status                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `/broadcast`              | Owner's broadcast management: requests, schedule, sessions, grants                                                     | Phase 9                                                |
| `/broadcast/[id]/control` | Control room: source, status, preview, scoreboard, overlays and tokens, chat moderation, emergency stop, activity log  | Phase 9 (desktop only, with a notice on mobile)        |
| `/overlay/[kind]?t=…`     | OBS browser sources: scoreboard, intros, series, bracket, upcoming, final, sponsor (sponsor held until KONAMI answers) | Phase 9. Transparent background, 1920×1080, no chrome. |

## 7. Moderation

| Route                 | Purpose                                  | Status   |
| --------------------- | ---------------------------------------- | -------- |
| `/moderation/reports` | Chat and profile reports queue           | Phase 10 |
| `/moderation/chat`    | Global chat tools: slow mode, pins, lock | Phase 10 |

## 8. Platform administration

| Route                                      | Purpose                                                 | Status                                       |
| ------------------------------------------ | ------------------------------------------------------- | -------------------------------------------- |
| `/admin`                                   | Overview: queues, health, failed jobs                   | Built (expand in Phase 3)                    |
| `/admin/clan-applications` (+`/[id]`)      | Clan review                                             | Built                                        |
| `/admin/clan-logos`                        | Logo change review (O-50)                               | Phase 4                                      |
| `/admin/organizer-applications` (+`/[id]`) | Organizer review                                        | Phase 4                                      |
| `/admin/game-id`                           | Game ID verification queue                              | Phase 4                                      |
| `/admin/users` · `/admin/users/[id]`       | Users, roles, grants (step-up), disable                 | Phase 3                                      |
| `/admin/competitions`                      | Oversight of every competition; critical rule approvals | Phase 4                                      |
| `/admin/disputes`                          | Escalations and appeals (dispute team)                  | Phases 6 and 7                               |
| `/admin/featured` · `/admin/announcements` | Homepage features, global announcements                 | Phase 9 (features), Phase 10 (announcements) |
| `/admin/content`                           | Editorial CMS                                           | Phase 10                                     |
| `/admin/prizes`                            | Prize records                                           | Phase 10                                     |
| `/admin/jobs` · `/admin/health`            | Job dashboard (replay with a reason), service health    | Phase 3                                      |
| `/admin/flags` · `/admin/audit`            | Feature flags (owner), audit log                        | Phase 3                                      |

## 9. Removed or never shipped

- `/design/...` preview routes exist on `design/*` branches only. They are never merged into `main` (Part 10, fixtures isolated).
