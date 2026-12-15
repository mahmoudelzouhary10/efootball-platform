# D. Risk register

## How to read it

- **Likelihood (L)** and **impact (I):** each rated 1 (low) to 3 (high).
- **Score:** L × I.
- **Owner:** who acts on the risk.
  - "Eng" means engineering.
  - "Owner" means the platform owner.

## Product and market

| ID   | Risk                                                                                 | L   | I   | Score | Mitigation                                                                                                    | Owner      |
| ---- | ------------------------------------------------------------------------------------ | --- | --- | ----- | ------------------------------------------------------------------------------------------------------------- | ---------- |
| R-P1 | Players keep using WhatsApp because the room is slower or does not reach their phone | 3   | 3   | 9     | Push and PWA before the pilot (REC-034). Next-action bar. Pilot with EFSC.                                    | Eng, Owner |
| R-P2 | KONAMI's in-game Custom Tournament (v6.0, up to 8 players) satisfies small groups    | 2   | 2   | 4     | Compete on what it lacks: clans, scale, ratings, history, disputes, broadcasts. Use its spectating as a tool. | Owner      |
| R-P3 | An empty platform at launch                                                          | 2   | 3   | 6     | Platform-run weekly cups (REC-082). Launch to the owner's community first.                                    | Owner      |
| R-P4 | Scope is too large, so launch is late                                                | 3   | 3   | 9     | Pilot after Phase 7. Strict phase gates. Defer community, DMs and Stage C.                                    | Eng, Owner |
| R-P5 | English-only interface puts off part of the Arabic-speaking core audience            | 2   | 2   | 4     | Simple English copy, icons, clear states, Arabic user content fully supported. Measure in the pilot.          | Owner      |
| R-P6 | Brand name collision found late                                                      | 2   | 2   | 4     | Clearance before design (doc G).                                                                              | Owner      |

## Competitive integrity

| ID   | Risk                                       | L   | I   | Score | Mitigation                                                             | Owner          |
| ---- | ------------------------------------------ | --- | --- | ----- | ---------------------------------------------------------------------- | -------------- |
| R-I1 | Forged or reused screenshots               | 3   | 3   | 9     | Evidence standard, perceptual hash, spectated finals, fraud suspension | Eng, Officials |
| R-I2 | Account sharing and smurfing               | 3   | 2   | 6     | Challenge-code verification, ID lock, risk signals for review          | Eng            |
| R-I3 | Biased or corrupt organizers               | 2   | 3   | 6     | Tiers, platform appeal, conflict checks, public rule history           | Owner          |
| R-I4 | Staff or owner abuse of power              | 1   | 3   | 3     | Two-person rule, hash-chained audit, staff activity report             | Owner          |
| R-I5 | Dispute backlog on big nights              | 3   | 2   | 6     | Named staff, queues with deadlines, tournament-day mode, escalation    | Owner          |
| R-I6 | Rating farming through Community-tier cups | 2   | 2   | 4     | Only Verified and Official events rated (O-104), anti-farming cap      | Eng            |

## Technical

| ID   | Risk                                                   | L   | I   | Score | Mitigation                                                             | Owner |
| ---- | ------------------------------------------------------ | --- | --- | ----- | ---------------------------------------------------------------------- | ----- |
| R-T1 | Removing next-intl breaks pages                        | 2   | 2   | 4     | Two-step migration (REC-002), with end-to-end tests at each step       | Eng   |
| R-T2 | Arabic user content renders badly in an English layout | 2   | 2   | 4     | Bidi isolation and a fallback font (REC-003). Tests with Arabic names. | Eng   |
| R-T3 | Web push limits on iOS                                 | 2   | 2   | 4     | Install prompt, email fallback, in-app centre                          | Eng   |
| R-T4 | Concurrency bugs in finalization                       | 2   | 3   | 6     | Locks, unique constraints, S5, S9, S11, S22 tests                      | Eng   |
| R-T5 | WebSocket limits on the chosen host                    | 2   | 2   | 4     | Test on staging early in Phase 5                                       | Eng   |
| R-T6 | A single engineer as a bottleneck                      | 3   | 2   | 6     | Docs, tests, small phases, conventions in `CLAUDE.md`                  | Owner |

## Security

| ID   | Risk                            | L   | I   | Score | Mitigation                                                     | Owner |
| ---- | ------------------------------- | --- | --- | ----- | -------------------------------------------------------------- | ----- |
| R-S1 | Takeover of privileged accounts | 2   | 3   | 6     | MFA, step-up, passkeys later                                   | Eng   |
| R-S2 | Room code or stream key leaks   | 2   | 2   | 4     | Encryption, redaction, payload tests (S24), operator checklist | Eng   |
| R-S3 | Malicious uploads               | 2   | 2   | 4     | Quarantine, check of the real file type, ClamAV                | Eng   |
| R-S4 | Spam and bots in chat           | 3   | 2   | 6     | Rate limits, new-account limits, filters, DMs off by default   | Eng   |

## Operational

| ID   | Risk                                                                       | L   | I   | Score | Mitigation                                          | Owner |
| ---- | -------------------------------------------------------------------------- | --- | --- | ----- | --------------------------------------------------- | ----- |
| R-O1 | Owner as a single point of failure for moderation, disputes and broadcasts | 3   | 3   | 9     | Name staff before the pilot. Delegation with audit. | Owner |
| R-O2 | No broadcast equipment or crew                                             | 2   | 2   | 4     | Stage A with free tools; spectator capture          | Owner |
| R-O3 | Late-night peaks with no moderation                                        | 3   | 2   | 6     | Shifts across time zones, slow mode, filters        | Owner |

## Legal and financial

| ID   | Risk                                                  | L   | I   | Score | Mitigation                                                                                         | Owner |
| ---- | ----------------------------------------------------- | --- | --- | ----- | -------------------------------------------------------------------------------------------------- | ----- |
| R-L1 | KONAMI objects to tournaments, broadcasts or sponsors | 2   | 3   | 6     | Written request before Phase 9. Stage A on listed platforms only. No sponsor graphics on gameplay. | Owner |
| R-L2 | Data protection rules differ by country               | 2   | 2   | 4     | Legal advice, minimum data, retention, export and deletion                                         | Owner |
| R-L3 | Minors in public chat and DMs                         | 3   | 3   | 9     | Age floor, DM defaults, moderation, legal text                                                     | Owner |
| R-L4 | Cash prizes and tax or identity duties                | 2   | 2   | 4     | Records only; non-cash first; legal advice                                                         | Owner |
| R-L5 | Hosting costs grow without a revenue plan             | 2   | 2   | 4     | Free tiers first; costs approved one by one; monetization options (O-109)                          | Owner |
