# Phase 02 integration report (P02-01 to P02-05)

- **PR:** #2, `feat/phase-02-identity-organizers-pwa`, branched from `main` at `c755122`.
- **Merge approval:** O-124 (17 Dec 2026), on conditions, all checked below.
- **Not included:** P02-06, the design rollout, which waits for O-1. Phase 02 is therefore **not complete**.
- **Nothing deployed.**

## Pre-merge checks (17 Dec 2026)

| Condition                     | Result                                                                                                                                                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CI on the exact latest commit | Passed on `e9775b1`. Jobs `check` and `docker-dev-env`: format, typecheck, unit and integration tests (contracts 2 files, web 1 file, API 27 files), migration sync, build, end-to-end 56/56.                                                                                |
| Up to date with `main`        | Yes. `main` (`c755122`) is an ancestor, and GitHub reports `mergeable_state: clean`.                                                                                                                                                                                         |
| Tests removed or weakened     | None. Changes to existing test files are additions only: truncating the new tables in the harness, the migration backfill check, and the e2e helper keeping its TOTP step in a file.                                                                                         |
| Design exploration files      | None. Design work lives only on `design/exploration`. The only images in the diff are the app icons (`apps/web/public/icons`).                                                                                                                                               |
| Dependencies                  | Added `vitest` (dev, web unit tests). Removed `next-intl`. No runtime dependency added.                                                                                                                                                                                      |
| Vulnerabilities               | `pnpm audit --prod`: none. Full audit: 6 moderate advisories (8 paths), all in development tools: esbuild through drizzle-kit; glob and minimatch through `@nestjs/cli` and `@swc/cli`. The same advisories are on `main`; nothing new introduces them. No high or critical. |
| Authorization review          | Every new route checked (list below).                                                                                                                                                                                                                                        |
| Migration safety              | 0009 to 0011 are additive. Two check constraints are widened (`auth_tokens.purpose`, `media.kind`). 0010 backfills one identity and one event per existing profile, covered by the migration test. No data is changed or removed.                                            |
| Matches the decision register | Yes (see "Decisions").                                                                                                                                                                                                                                                       |

## Routes

| Kind       | Routes                                                                                                                                                                                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public     | Only `POST /auth/mfa/reset-request`, which needs a live sign-in challenge (proof of the password) and is rate limited per IP and per account, plus `.../confirm` and `.../cancel`, which need single-use email tokens.                                                                          |
| Signed in  | `/me/game-id*`, `/me/organizer*`, `/me/mfa-reset*`, `POST /game-id/conflicts`, `GET /verification/evidence/:id`. Evidence is served only to the uploader, or to a reviewer with an MFA-verified session and no conflict of interest.                                                            |
| Staff      | Every `/admin/*` route has a permission (`MFA_RESET_REVIEW`, `GAME_ID_REVIEW`, `GAME_ID_REVOKE`, `ORGANIZER_APPLICATION_REVIEW`, `ORGANIZER_MANAGE`, `ORGANIZER_OFFICIAL_APPOINT`), and the guard requires an MFA-verified session. **Every** decision also needs step-up and a written reason. |
| Owner only | `ORGANIZER_OFFICIAL_APPOINT`, staff MFA resets and organizer exceptions, all checked on the server.                                                                                                                                                                                             |

## Decisions

- **O-120:**
  - Done:
    - Requests need the password and email confirmation.
    - Players are reviewed by an admin or the owner; staff by the owner only; nobody decides their own request.
    - The owner's own case stays on `owner:recover` only.
    - There is a 24-hour cancellation window (configurable), with a link in the email and a button on every session.
    - The reset removes sessions, open challenges, recovery codes and staff roles. Roles come back only through a normal appointment, and the guard requires MFA again.
    - The owner is emailed on every approval.
    - Everything is audited.
- **O-5 and O-18:**
  - Done:
    - Six states.
    - The challenge expiry (48 h) and format are configurable.
    - The live in-game check is built but off.
    - Recording and live call are the fallbacks; a screenshot is never proof.
    - No credentials are ever requested; the strict schemas reject extra fields.
    - History rows are never rewritten.
    - One active claim per ID, enforced in the database.
    - Conflicts are reviewed by a person and never transferred.
    - Reviewer conflicts of interest are checked in the service and in database CHECKs.
    - Every decision has a reason.
- **O-122:**
  - Done:
    - The policy contexts are in place.
    - Verified Game ID is enforced for Verified and Official organizers.
    - Unverified users keep all other access.
  - From Phase 03 (the features don't exist yet), enforced through `assertEligible`:
    - competitions;
    - official rosters;
    - rankings;
    - showing requirements before registration.
- **O-114:**
  - Done:
    - All criteria are checked when applying and again when deciding.
    - The owner may waive account age or experience, with a reason, audited. Identity, MFA and sanctions can never be waived.
    - The objective criteria for a completed Community competition are fixed in contracts; that path is blocked until Phase 03.
    - Free, and never automatic.
    - Every workflow is in place.
- **O-115:**
  - Done:
    - Owner only, with step-up, a reason, a verified Game ID and MFA; audited.
    - Effective at once with an owner email (evaluation in the register).
    - Revocable at once.
    - No platform permission (tested).
  - From Phase 03: independent referees for official competitions.
- **P02-02, P02-03:** as approved. Cache Storage is tested to hold no private data. Updates wait for the user. The site works without installing.

## Environment variables (all optional)

| Variable                         | Default                                       |
| -------------------------------- | --------------------------------------------- |
| `MFA_RESET_WINDOW_HOURS`         | `24`                                          |
| `GAME_ID_CHALLENGE_TTL_HOURS`    | `48`                                          |
| `GAME_ID_CHALLENGE_PREFIX`       | `EFP`                                         |
| `GAME_ID_CHALLENGE_LENGTH`       | `5`                                           |
| `GAME_ID_LIVE_CHALLENGE_ENABLED` | `false`. Keep it off until O-18 is confirmed. |

## Remaining limitations

1. **Revocation is per Game ID, not per person.** Someone whose verification was revoked can change to a different Game ID and verify that one. Banning a person belongs to the sanctions system (Phase 06/07). Until then, admins see earlier claims in the review queue ("earlier claims on this profile or ID").
2. **A squatted Game ID can't be released to its real owner yet.** The holder can be made to verify again, or have their verification revoked (O-123).
3. **Account sharing can't be detected.** It is a policy rule only.
4. **Recordings are links, not uploads.** Screenshots are private uploads.
5. **MFA reset:** an attacker with both the password and the email inbox passes the automatic checks. The defences are the reviewer, the owner's email and the cancellation window.
6. **Times are shown in UTC.**
7. **No Web Push until Phase 04.**
8. **Rollback:**
   - Revert the merge commit.
   - Migrations 0009 to 0011 are additive and can stay. If they must go, drop the new tables and restore the two check constraints by hand.
   - Never run that on a database that isn't a `_test` database without the owner's approval.
