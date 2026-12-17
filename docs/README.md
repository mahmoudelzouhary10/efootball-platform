# Documentation — master index

Planning and engineering documentation for the eFootball Mobile competitive platform. The product name is still a placeholder; see O-52.

- **Branch:** `docs/strategic-review`. Documentation only. Not merged into `main`, not deployed.
- **The same documents** also live in the Claude project, under `claude/`.

This is the **single authoritative index**. Where two documents disagree, the latest owner decision in the register wins, then the newest document.

## Status

See [`tracker.md`](tracker.md). It is kept current; this index is not.

## Start here

| Read first                                               | Document                                                                                                                     |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Where the project stands, and what to do next**        | [**tracker.md**](tracker.md)                                                                                                 |
| **The engineering backlog and phase order**              | [**roadmap/backlog.md**](roadmap/backlog.md)                                                                                 |
| What the owner decided, and what is open                 | [decisions/owner-decision-register-v2.md](decisions/owner-decision-register-v2.md) (Part 0: blocking, engineering, deferred) |
| Release milestones and their criteria                    | [roadmap/implementation-roadmap-v3.md](roadmap/implementation-roadmap-v3.md) §3                                              |
| **Phase 03 plan (competition engine; pending approval)** | [roadmap/phase-03-plan.md](roadmap/phase-03-plan.md)                                                                         |
| Every requirement from the owner                         | [specification/master-specification.md](specification/master-specification.md)                                               |
| The summary of the strategic review                      | [strategy/A-executive-summary.md](strategy/A-executive-summary.md)                                                           |

## Documentation that existed before (unchanged)

| Document                                       | Purpose                                               |
| ---------------------------------------------- | ----------------------------------------------------- |
| [architecture.md](architecture.md)             | The approved architecture, in effect since Phases 1–2 |
| [design-system.md](design-system.md)           | The design system shipped in Phase 2                  |
| [quality/lighthouse.md](quality/lighthouse.md) | Lighthouse audit notes                                |

## Requirements

| Document                                                                       | Contents                                                                                                                             |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| [specification/master-specification.md](specification/master-specification.md) | Master Directive Parts 01–10, the Post-Master Directive (English only), the owner's response of 15 Dec evening, and open points 1–48 |

## Plan, version 1 (history; superseded where a v2 or v3 exists)

[plan-v1/](plan-v1/):

- A: audit
- B: PRD
- C: architecture
- D: **state machines (still current)**
- E: permission matrix (replaced by v2)
- F: routes
- G: roadmap
- H: decision register

## Strategic review and second planning round

| Area                   | Documents                                                                                                                                                                                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strategy               | [A executive summary](strategy/A-executive-summary.md) · [B part-by-part review](strategy/B-part-by-part-review.md) · [N users and differentiation](strategy/N-users-and-competitive-differentiation.md) · [first review index](strategy/00-review-index-v1.md)                                                     |
| Product                | [H PRD v2](product/H-product-requirements-v2.md) · [J routes v2](product/J-page-route-inventory-v2.md) · [M Match Center](product/M-match-center-review.md) · [C missing features](product/C-missing-features-register.md) · [**PWA and notifications strategy**](product/pwa-and-mobile-notifications-strategy.md) |
| Architecture           | [I architecture v2](architecture/I-system-architecture-v2.md) · [**pg-boss compared with BullMQ**](architecture/jobs-pg-boss-vs-bullmq.md) · [**infrastructure and hosting**](architecture/infrastructure-and-hosting.md)                                                                                           |
| Security and integrity | [D risk register](security/D-risk-register.md) · [E integrity review](security/E-competitive-integrity-review.md) · [**integrity and governance strategy**](security/integrity-and-governance-strategy.md) · [**permission matrix v2**](security/permission-matrix-v2.md)                                           |
| Broadcasting           | [F strategy](broadcasting/F-broadcasting-strategy.md) · [**architecture and costs**](broadcasting/broadcast-architecture-and-costs.md) · [**spectator-mode test checklist**](broadcasting/spectator-mode-test-checklist.md)                                                                                         |
| Branding               | [G naming report](branding/G-brand-naming-report.md) · [**name screening**](branding/name-screening-2026-12-15.md)                                                                                                                                                                                                  |
| Roadmap                | [K roadmap v2](roadmap/K-implementation-roadmap-v2.md) · [**roadmap v3 and releases**](roadmap/implementation-roadmap-v3.md)                                                                                                                                                                                        |
| Decisions              | [L register v1](decisions/L-owner-decision-register.md) · [**owner register v2**](decisions/owner-decision-register-v2.md) · [recommendation register](decisions/recommendation-register.md)                                                                                                                        |
| Design                 | [O design gap review](design/O-design-system-gap-review.md)                                                                                                                                                                                                                                                         |

The documents in **bold** are new in the second round.

## Traceability

| ID           | Meaning                            | Defined in                                                                                   |
| ------------ | ---------------------------------- | -------------------------------------------------------------------------------------------- |
| Part NN      | Master Directive part              | Specification                                                                                |
| AC-n         | Integrity acceptance criterion     | Specification, Part 05                                                                       |
| S-n          | Integrity scenario                 | S1–S24 in Part 10; S25–S30 in the integrity review E §6; S31–S32 in permission matrix v2 §7  |
| FR- / NFR-   | Product requirement                | PRD v2                                                                                       |
| REC-nnn      | Recommendation                     | Recommendation register                                                                      |
| O-n          | Owner decision                     | Owner register v2 (O-1 to O-54 follow the specification's open points; O-101 and up are new) |
| D1–D4, R1–R6 | Development and release milestones | Roadmap v3                                                                                   |
| R-xx         | Risk                               | Risk register                                                                                |
| MF-nn        | Missing feature                    | Missing features register                                                                    |

**Rule:** a recommendation (REC) becomes a requirement only when its decision (O) is approved by the owner.

**A note on paths:** some documents refer to Claude-project paths such as `claude/review/...` or `claude/plan/...`. In this repository those are the folders listed above. `claude/plan/` is `plan-v1/`.
