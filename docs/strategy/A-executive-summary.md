# A. Executive summary

## Overall assessment

The vision is strong and, for once in this market, honest. It does not pretend to read the game. It puts fairness before speed, and it treats clans as first-class. The directives are detailed enough to build from, and the existing code (Phases 1–2: accounts, players, clans, review, 168 tests) is a sound base. **No change of stack is needed.**

The product can become the place where eFootball Mobile careers are recorded. Two things make that possible:

- **No general platform owns this niche.** Several stopped trying: ESL Play shut down in 2026.
- **The owner brings a distribution channel competitors lack:** a 316k-member community and the EFSC clan network.

## Where I disagree with, or would change, the current plan

1. **Push notifications are not a "later" feature.** WhatsApp wins because it reaches the phone. Without web push and an installable app shell, the Match Room will not replace it. Move them into Phase 5, before the pilot (O-105).
2. **Integrity has a gap at the top.** Part 05 assigns officials from inside the competition. When the organizer is the problem, the players have nowhere to go. Add organizer tiers and platform appeal (O-104).
3. **Evidence needs a standard.** "A screenshot" is not enough. It must show both names and the score, be checked for reuse, and be backed by an independent witness where possible (REC-050, REC-051, REC-037).
4. **The no-sanctions rule needs one narrow exception:** an appealable platform suspension for forged evidence, account sharing and impersonation. Fraud moves between organizers (O-108).
5. **The owner should not be the only root of trust.** A two-person rule for the most sensitive actions protects the owner as much as the players (O-107).
6. **Capture is the broadcast problem, not delivery.** KONAMI's new in-game Custom Tournament lets an organizer spectate. If that works on mobile, broadcasts and officials can use one spectator device, and players need no equipment. Test it this week. It costs nothing (O-106).
7. **KONAMI's Custom Tournament (up to 8 players, v6.0) is now a partial competitor.** Our answer is what it lacks: clans, scale, ratings, history, disputes, broadcasts. We should use it where it helps.
8. **Community-tier events should not feed the global rating**, or fake cups will farm it (O-104).

## Greatest strengths

- **Integrity rules that are testable:** AC-1 to AC-28 and S1 to S24.
- **Clan-first competition design:** hidden lineups, the leader-based decider, roster snapshots.
- **Honest data:** no fake live data, no auto-awards.
- **A right-sized architecture:** a monolith, Postgres, Redis, outbox jobs.

## Biggest risks

From doc D, highest scores first:

1. Players do not leave WhatsApp (R-P1).
2. Scope delays the launch (R-P4).
3. Forged or reused screenshots (R-I1).
4. The owner as a single point of failure for operations (R-O1).
5. Minors in public chat (R-L3).
6. KONAMI's position on tournaments and broadcasting (R-L1).

## The English-only decision

It is applied across the plan.

- **The code holds a full Arabic and RTL layer:** next-intl, Arabic messages, an Arabic default locale, RTL direction, Arabic fonts and bilingual emails.
- **Recommended removal: two safe steps** (I §0).
- **One important correction:** English-only applies to the interface. Users will still write in Arabic, so names and chat need bidi isolation, a fallback font and Arabic-aware search (REC-003, REC-004). Otherwise an Arabic name will scramble a score line.

## Ten most important recommendations

| #   | Recommendation                                                                                                                  | Priority | Decision |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | -------- | -------- |
| 1   | English-only in two safe steps, with bidi support for user content                                                              | P0       | O-102    |
| 2   | Web push and PWA before the pilot                                                                                               | P0       | O-105    |
| 3   | Match Room built for eFootball: one next action, room number and password fields, settings card, structured disconnection rules | P0       | —        |
| 4   | Evidence standard, plus reused-image detection                                                                                  | P0, P1   | O-24     |
| 5   | Organizer tiers, with platform appeal and ratings only from Verified and Official events                                        | P0       | O-104    |
| 6   | Game ID verification by challenge code, with an ID lock                                                                         | P0       | O-5      |
| 7   | Test spectating for officials and broadcasts                                                                                    | P1       | O-106    |
| 8   | Two-person rule, plus a hash-chained audit log                                                                                  | P1       | O-107    |
| 9   | eFootball rule templates (EFSC standard) and recurring cup blueprints                                                           | P0, P1   | —        |
| 10  | A pilot after Phase 7 with platform-run weekly open cups                                                                        | P1       | O-4      |

## Ten proposed names (doc G)

| Rank | Name                                          | Score |
| ---- | --------------------------------------------- | ----- |
| 1    | Kopa                                          | 85    |
| 2    | **Onside** (my personal choice, if it clears) | 84    |
| 3    | Rondo                                         | 84    |
| 4    | Fixtura                                       | 81    |
| 5    | Tifo                                          | 80    |
| 6    | Overlap                                       | 79    |
| 7    | Libero                                        | 77    |
| 8    | Final Whistle                                 | 76    |
| 9    | Duelo                                         | 74    |
| 10   | Dawrix                                        | 73    |

**Not verified:** domain, handle and trademark availability. Quick searches found existing "Onside" and "Rondo" apps.

## Decisions needed now

Doc L has the full list. These block the start:

- O-4: the roadmap.
- O-1: the design direction.
- O-102: the English-only migration method.
- O-101: the English-only scope.
- O-45: pg-boss.
- O-46: hosting and staging.
- O-40: MFA scope.
- O-11: the owner role.
- O-8: the reviewer and moderator roles.

**Free owner actions to start this week:** the spectate test, the letter to KONAMI, brand clearance, the eFootball facts, naming staff, and the EFSC rule text.
