# C. Missing features register

This register lists workflows and features that the directive and plan **do not yet cover**. Each one is a recommendation and nothing is approved. The REC column points to the recommendation register; "new" means the item appears only here.

**Priority:** P0 critical · P1 before launch · P2 after launch · P3 long term.

## Onboarding and identity

| #     | Feature                                                                                     | Who it serves          | Pri | REC       |
| ----- | ------------------------------------------------------------------------------------------- | ---------------------- | --- | --------- |
| MF-01 | **Onboarding checklist:** email, profile, Game ID verification, first open cup, first match | New players            | P1  | new       |
| MF-02 | **Game ID challenge-code verification**                                                     | Everyone               | P0  | REC-010   |
| MF-03 | Game ID change cooldown and lock during competitions                                        | Integrity              | P1  | REC-011   |
| MF-04 | Verified badges (player, clan, organizer tier)                                              | Trust                  | P1  | REC-015   |
| MF-05 | Free-agent status                                                                           | Players without a clan | P1  | REC-013   |
| MF-06 | Look-alike name and profanity filter                                                        | Safety                 | P1  | REC-018   |
| MF-07 | Weekly availability on the profile                                                          | Scheduling             | P1  | REC-033   |
| MF-08 | Account data export and deletion flows                                                      | Privacy                | P1  | FR-ID-6/7 |

## Clans

| #     | Feature                                                              | Pri | REC     |
| ----- | -------------------------------------------------------------------- | --- | ------- |
| MF-10 | Recruitment board, applications with requirements, tryout friendlies | P1  | REC-014 |
| MF-11 | Roster availability grid for lineup planning                         | P1  | new     |
| MF-12 | Clan season table and honours cabinet                                | P1  | REC-081 |
| MF-13 | Clan friendlies and scrims (unranked)                                | P2  | REC-083 |
| MF-14 | Logo change review                                                   | P1  | REC-017 |
| MF-15 | Clan disband (already in the plan)                                   | P1  | FR-CL-7 |

## Competitions and organizers

| #     | Feature                                                                      | Pri | REC     |
| ----- | ---------------------------------------------------------------------------- | --- | ------- |
| MF-20 | eFootball rule templates                                                     | P0  | REC-020 |
| MF-21 | Match settings checklist                                                     | P0  | REC-021 |
| MF-22 | Structured disconnection rules                                               | P0  | REC-022 |
| MF-23 | Draw preview and dry run before publishing; the recorded seed                | P1  | new     |
| MF-24 | Import a seeded list (CSV)                                                   | P2  | new     |
| MF-25 | Recurring blueprints (daily or weekly cups)                                  | P1  | REC-023 |
| MF-26 | Series and circuits with points across events                                | P1  | REC-024 |
| MF-27 | Game version per competition, with an update prompt                          | P1  | REC-026 |
| MF-28 | Organizer tiers: Community, Verified, Official                               | P0  | REC-030 |
| MF-29 | Tournament-day mode for staff                                                | P1  | REC-084 |
| MF-30 | Tie-break rule editor (head-to-head, goal difference, goals scored, decider) | P0  | new     |
| MF-31 | Public rule-version history on the competition page                          | P1  | E §5    |

## Match Center

| #     | Feature                                | Pri | REC     |
| ----- | -------------------------------------- | --- | ------- |
| MF-40 | One next-action bar                    | P0  | REC-031 |
| MF-41 | Structured room number and password    | P0  | REC-032 |
| MF-42 | Suggested time slots from availability | P1  | REC-033 |
| MF-43 | Web push and an installable PWA        | P0  | REC-034 |
| MF-44 | Add to calendar (`.ics`)               | P1  | REC-035 |
| MF-45 | Structured technical issue reports     | P1  | REC-036 |
| MF-46 | Official-hosted, spectated matches     | P1  | REC-037 |
| MF-47 | Shareable result card                  | P1  | REC-038 |
| MF-48 | Offline-safe result submission         | P1  | REC-040 |
| MF-49 | Quick replies in match chat            | P1  | REC-060 |

## Integrity

| #     | Feature                                                            | Pri | REC     |
| ----- | ------------------------------------------------------------------ | --- | ------- |
| MF-50 | Screenshot evidence standard, with an example on the upload screen | P0  | REC-050 |
| MF-51 | Reused-screenshot detection                                        | P1  | REC-051 |
| MF-52 | Platform appeal for Verified and Official events                   | P0  | REC-052 |
| MF-53 | Two-person rule for the most sensitive actions                     | P1  | REC-053 |
| MF-54 | Dispute abuse tracking and frivolous marking                       | P1  | REC-054 |
| MF-55 | Anti-delay scheduling deadlines                                    | P1  | REC-055 |
| MF-56 | Penalty scale and fraud suspension                                 | P1  | REC-056 |
| MF-57 | Hash-chained audit log and staff activity report                   | P1  | REC-058 |
| MF-58 | Transparency counts per competition                                | P2  | E §5    |
| MF-59 | Match-fixing and dead-rubber flags                                 | P2  | REC-057 |

## Communication, broadcasting, community

| #     | Feature                                                  | Pri                 | REC     |
| ----- | -------------------------------------------------------- | ------------------- | ------- |
| MF-60 | Multi-language profanity and spam filter                 | P1                  | REC-063 |
| MF-61 | Telegram notification bot (optional)                     | P2                  | REC-061 |
| MF-62 | Spectator-device capture workflow and operator checklist | P0 for broadcasting | REC-070 |
| MF-63 | Remote commentary set-up                                 | P1                  | REC-071 |
| MF-64 | Broadcast graphics pack                                  | P1                  | REC-072 |
| MF-65 | Highlights as VOD timestamps                             | P2                  | REC-073 |
| MF-66 | Broadcast analytics                                      | P2                  | REC-074 |
| MF-67 | Commentator kit                                          | P2                  | F §5    |
| MF-68 | Follow a broadcast to get "live" push                    | P1                  | F §5    |
| MF-69 | Rating tiers                                             | P1                  | REC-080 |
| MF-70 | Seasons on the game's calendar                           | P1                  | REC-081 |
| MF-71 | Platform-run weekly open cups                            | P1                  | REC-082 |
| MF-72 | In-app help centre and rules                             | P1                  | REC-085 |
| MF-73 | Sponsor inventory outside gameplay                       | P2                  | REC-087 |

## Platform

| #     | Feature                                                             | Pri | REC              |
| ----- | ------------------------------------------------------------------- | --- | ---------------- |
| MF-80 | API versioning `/api/v1`                                            | P1  | REC-090          |
| MF-81 | Postgres search with Arabic normalization of user content           | P1  | REC-004, REC-091 |
| MF-82 | Cache revalidation for public pages                                 | P1  | REC-092          |
| MF-83 | Bidi isolation and an Arabic-capable fallback font for user content | P0  | REC-003          |
| MF-84 | Low-end Android performance budget in CI                            | P1  | REC-039          |
