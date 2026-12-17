# Game ID privacy

**Owner policy, 17 Dec 2026:** a public profile shows whether the Game ID is verified, never the ID.
Branch `feat/game-id-privacy`, from `main` `a9a80f2`. Draft PR; merging needs the owner's approval.

## What changed

- **Contracts.** `PlayerProfileResponse` is split in two:
  - `PublicPlayerProfileResponse`: id, username, display name, `gameIdVerified`, country, avatar, bio, clan, created date. No `gameId`.
  - `OwnPlayerProfileResponse` extends it with `gameId`.
- **Server projection.** `PlayersService.publicProfile` builds the public shape field by field (an allow-list), so a new column cannot leak by default. `ownProfile` adds the ID.
  - `GET /players/:username` returns the public shape to everyone, the owner included.
  - `GET|POST|PATCH /me/player-profile` return the owner's shape.
- **Web.** The public player page shows the status and the line "The ID itself is private. Others see only whether it is verified." The owner also gets a link to `/me/profile`. The dashboard and `/me/profile` (signed-in, owner only) still show the full ID.
- **Unchanged.** Identity history and ownership claims (`/me/game-id`), verification states, organizer eligibility (reads the verification status, not the ID), the reviewer queue (permission + MFA session, existing scope), O-18 and the live challenge (still off). No schema change, no migration.

## Evidence

| Actor                       | What was checked                                                                  | Result                                                         |
| --------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Signed-out visitor          | `/players/:u` JSON; public page HTML and RSC payload; `/clans` HTML and RSC       | no `gameId` key; ID absent as typed, normalized and lowercased |
| Another player              | same                                                                              | same                                                           |
| The owner                   | public page: same as above, plus the link; `/me/player-profile` and the dashboard | public page hides it; private pages show it; PATCH still works |
| Scoped reviewer (moderator) | `/admin/game-id/queue`                                                            | sees the ID of a pending request; a player gets 403            |
| Clan roster                 | `/clans/:tag` and `/clans` for all three viewers                                  | no ID                                                          |
| History                     | `game_identities` rows after an ID change                                         | old and new rows kept in order                                 |

Tests: `apps/api/test/game-id-privacy.int.test.ts` (5), `apps/web/e2e/game-id-privacy.spec.ts` (1, mobile and desktop).

**How the e2e check avoids a false pass (owner condition, 18 Dec 2026):** every response is checked before the absence check. It must be status 200 with redirects not followed, have the expected content type (`application/json`, `text/html`, `text/x-component`), and contain a marker of the page it should be (the display name, "ID verified", the clan name). An empty, error, redirect or sign-in page therefore fails the test. The player is **verified** and on the roster of a real clan, so the clan detail page, the roster JSON and `/clans` are checked for the signed-out, unrelated and owner views, in raw, upper, lower and normalized forms of the ID.

- The first version of the RSC check requested the page with only an `RSC: 1` header. Next.js answers that with a 307 to `?_rsc`, so the absence check was reading a redirect. The stronger test caught it. It now requests `?_rsc` directly and requires a 200 `text/x-component`.
- **Mutation check:** with the Game ID added back to the public projection on purpose, the test failed (`"Prv-…-Id" leaked`). After reverting, it passed.
- `PlayersService.loadProfile` (whose row carries the ID) is now private, so only the two projections can reach it.

**One test moved, not weakened:** `long-values.spec` checked the 24-character ID on the public page. The public page no longer has it, so the "whole and copyable" check now runs on the dashboard (the owner's view), and the public page asserts the ID is absent from its HTML.

## Limits

- Pages cached by a browser or a proxy before this change may still hold the old public page until they expire. The service worker never cached player pages.
- Real-device checks for P02-06 (Android and iPhone install) are still pending.
