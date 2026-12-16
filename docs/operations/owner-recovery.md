# Owner bootstrap and emergency recovery

- **Since:** Phase 01, tasks P01-06 and P01-10.
- **Code:** `apps/api/src/modules/governance/owner-recovery.service.ts`, `apps/api/src/cli/owner-*.ts`.
- **Rule (O-107):** the legitimate owner must never be locked out, and recovery must never be an undocumented way around sign-in.

## How the owner exists

There is exactly one owner. The database enforces it (`uq_user_roles_single_owner`). The API cannot create, grant or remove the owner role. Only the server command line can create it, once.

## Initial bootstrap (once, at the first deployment)

1. Register the owner's account on the website and verify its email.
2. On the server, with the production environment loaded:

   ```bash
   pnpm --filter @efp/api build
   node apps/api/dist/cli/owner-bootstrap.js <owner-username>
   ```

3. The command prints an **emergency recovery token** once. Copy it onto paper or into an offline password manager entry. Do not keep it on the server, in chat, or in email.
4. Sign in on the website, open **Account → Two-step verification**, and set it up. Save the 10 recovery codes the same way.
5. Only now use the admin area. Staff accounts cannot use it without two-step verification.

The bootstrap is atomic: either the owner and the token both exist, or neither does. A second bootstrap is refused.

## The three ways back in, in order

| You lost                                                                 | Use                                      | Needs                                           |
| ------------------------------------------------------------------------ | ---------------------------------------- | ----------------------------------------------- |
| Your phone, but not the recovery codes                                   | A recovery code at the sign-in code step | One unused recovery code                        |
| Your password only                                                       | "Forgot password" on the sign-in page    | Access to the owner's email                     |
| The authenticator **and** every recovery code (or the email account too) | Emergency recovery below                 | Server shell access **and** the emergency token |

## Emergency recovery

```bash
# The token goes on standard input, never on the command line (shell history, process list).
node apps/api/dist/cli/owner-recover.js <owner-username>
#   paste the token, press Enter

# Also set a new password (token on the first line, new password on the second):
node apps/api/dist/cli/owner-recover.js <owner-username> --set-password
```

What it does, in one transaction:

1. Checks the token against its stored hash, and that the account still holds the owner role.
2. Removes the owner's authenticator secret and recovery codes.
3. Signs out every session of the owner.
4. Optionally sets the new password (the normal password rules apply).
5. Writes `owner.recovered` to the audit log and emails the owner.
6. Prints a **new** emergency token. The old one is now useless. Store the new one offline.

Then sign in with the password and set up two-step verification again.

## Why this is not a bypass

- It needs two things an outsider does not have together: shell access to the server **and** the token, which only the owner received.
- There is no HTTP route to it. A test lists every API route and checks.
- The token works once, is bound to the owner account, and is useless for any other account (tested).
- Wrong tokens change nothing, are written to the audit log as `owner.recovery_failed`, and after 5 failures in an hour the command refuses even the right token for that hour.
- Every use is emailed to the owner. An unexpected email means someone has the server **and** the token: treat it as an incident.

## Rotating the token while you still have access

If the token may have been seen, sign in as owner and issue a new one from **Admin → Staff → Emergency token** (it asks for a fresh code). The old token stops working at once.

## If the encryption key is lost

`MFA_ENCRYPTION_KEY` encrypts authenticator secrets. If it is lost or changed, no stored secret can be read: every user with two-step verification must set it up again. The owner does this through emergency recovery. Staff and players: the owner or an admin removes their factors (not built yet; until then, an owner-run database script). Keep the key in the same secret store as the database password.
