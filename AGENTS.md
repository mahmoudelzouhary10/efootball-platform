# Instructions for coding agents

This file is read automatically by Codex and other coding agents. Claude reads `CLAUDE.md`,
which holds the same rules.

## Start here, in this order

1. `docs/tracker.md` — the current phase, task status, branch, commits, failing tests, the next
   action. **This is the single source of truth for progress.**
2. `CLAUDE.md` — the engineering rules. They apply to every agent.
3. `docs/README.md` — the index of the specification, decisions, roadmap and backlog.
4. `docs/roadmap/backlog.md` — the tasks of the current phase and their acceptance criteria.
5. `docs/decisions/owner-decision-register-v2.md` — what the owner approved. A recommendation is
   **not** a decision until the register says it is approved.

## Hard limits (set by the owner)

- Never commit to `main`, never merge into `main`, never deploy.
- Never activate a paid service, buy a domain, or rename the project.
- Work only inside the approved phase. Do not start the next phase without the owner's approval.
- Never commit secrets (`.env`) and never weaken or delete tests to make a suite pass.
- The interface is English-only. User content in any language must keep working.

## When you finish a piece of work

Update `docs/tracker.md` with what changed, the commit, and the real test results.
