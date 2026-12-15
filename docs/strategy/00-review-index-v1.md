# Strategic review — master index

- **Prepared:** 15 Dec 2026, after all 10 Master Directive parts and the Post-Master Directive.
- **Status:** planning documents only. Nothing is implemented. Nothing is renamed or deployed, and no paid service is used.

## How the documents relate

| Layer                                | Document                                                                  | Path                             |
| ------------------------------------ | ------------------------------------------------------------------------- | -------------------------------- |
| Requirements (owner)                 | Master specification, Parts 01–10 plus the post-directive language change | `claude/master-specification.md` |
| Plan v1 (superseded where v2 exists) | A–H plan documents                                                        | `claude/plan/`                   |
| **This review**                      | The 12 required deliverables (A–L) plus 4 supporting documents            | `claude/review/`                 |

## The deliverables

| Ref | Document                                                                               | Path                                         |
| --- | -------------------------------------------------------------------------------------- | -------------------------------------------- |
| A   | Executive summary                                                                      | `strategy/A-executive-summary.md`            |
| B   | Part-by-part strategic review (17 points × 10 parts)                                   | `strategy/B-part-by-part-review.md`          |
| C   | Missing features register                                                              | `product/C-missing-features-register.md`     |
| D   | Risk register                                                                          | `security/D-risk-register.md`                |
| E   | Competitive integrity review (threat by threat, penalty scale, tests S25–S30)          | `security/E-competitive-integrity-review.md` |
| F   | Broadcasting strategy (stages A, B, C)                                                 | `broadcasting/F-broadcasting-strategy.md`    |
| G   | Brand naming report (10 names, scored and ranked)                                      | `branding/G-brand-naming-report.md`          |
| H   | Product requirements document v2 (English-only applied; recommendations kept separate) | `product/H-product-requirements-v2.md`       |
| I   | System architecture v2 (English-only migration; architecture challenge)                | `architecture/I-system-architecture-v2.md`   |
| J   | Page and route inventory v2                                                            | `product/J-page-route-inventory-v2.md`       |
| K   | Implementation roadmap v2                                                              | `roadmap/K-implementation-roadmap-v2.md`     |
| L   | Owner decision register (options, trade-offs, recommendation, cost of delay)           | `decisions/L-owner-decision-register.md`     |

## Supporting documents

| Ref | Document                                                       | Path                                                  |
| --- | -------------------------------------------------------------- | ----------------------------------------------------- |
| M   | Match Center product review                                    | `product/M-match-center-review.md`                    |
| N   | Users, opportunities, competitive differentiation              | `strategy/N-users-and-competitive-differentiation.md` |
| O   | Design system gap review                                       | `design/O-design-system-gap-review.md`                |
| R   | Recommendation register (REC-001 to REC-110, priorities P0–P3) | `decisions/recommendation-register.md`                |

## Traceability

The documents use one set of identifiers:

| ID        | What it marks                                                         | Defined in           |
| --------- | --------------------------------------------------------------------- | -------------------- |
| Part NN   | A directive part                                                      | Master spec          |
| AC-n      | Integrity acceptance criterion                                        | Master spec, Part 05 |
| S-n       | Integrity scenario: S1–S24 from Part 10, S25–S30 new                  | Part 10; E §6        |
| FR-, NFR- | Product requirement                                                   | Doc H                |
| REC-nnn   | Recommendation, with its directive, priority, phase and approval need | Doc R                |
| O-n       | Owner decision                                                        | Doc L                |
| Phase N   | Implementation phase                                                  | Doc K                |
| R-xx      | Risk                                                                  | Doc D                |
| MF-nn     | Missing feature, linked to a REC                                      | Doc C                |

**Rule:** a REC becomes a requirement only when the owner approves its O-decision. Doc H §11 lists the recommendations still under review.

## Repository

**The docs are not in the repository yet.** On approval (REC-094) they will be committed under `docs/`, on a branch, never on `main`:

| Repository folder    | Contents                                |
| -------------------- | --------------------------------------- |
| `docs/product/`      | H, J, M, C                              |
| `docs/architecture/` | I, plus the existing `architecture.md`  |
| `docs/strategy/`     | A, B, N                                 |
| `docs/security/`     | D, E                                    |
| `docs/broadcasting/` | F                                       |
| `docs/branding/`     | G                                       |
| `docs/roadmap/`      | K                                       |
| `docs/decisions/`    | L, R                                    |
| `docs/design/`       | O, plus the existing `design-system.md` |
