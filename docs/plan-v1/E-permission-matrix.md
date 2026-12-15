# E. Permission matrix

**Key:**

- ✓ means allowed.
- S means only inside the user's own scope (their competition, clan or match).
- — means denied.
- 🔐 means step-up MFA within 10 minutes.
- R means a written reason is required.

Every row marked R or 🔐 writes an audit record in the same transaction.

**How checks are enforced:**

- Platform permissions go through `@RequirePermissions` (`modules/access/permissions.ts`).
- Scoped checks live in each module's policy and are re-checked inside the transaction.

**Short names used in the tables:**

- **Owner**: platform owner.
- **Admin**: platform admin.
- **Reviewer**: platform reviewer (today's `moderator`).
- **Dispute team**: the higher-level reviewers.
- **Community mod**: community moderator.
- **Organizer**: the organizer of that competition.
- **Comp admin**: competition admin.
- **Referee and dispute mod**: referee and dispute moderator, both scoped to a competition.
- **Operator**: broadcast operator.

## 1. Platform-level

| Operation                                             | Owner                              | Admin   | Reviewer      | Dispute team                       | Community mod        | Others              |
| ----------------------------------------------------- | ---------------------------------- | ------- | ------------- | ---------------------------------- | -------------------- | ------------------- |
| Grant or revoke admin                                 | ✓ 🔐 R                             | —       | —             | —                                  | —                    | —                   |
| Grant or revoke reviewer, dispute team, community mod | ✓ 🔐 R                             | ✓ 🔐 R  | —             | —                                  | —                    | —                   |
| Grant broadcast operator or commentator               | ✓ 🔐 R                             | —       | —             | —                                  | —                    | —                   |
| Transfer ownership                                    | ✓ 🔐 R (plus a confirmation email) | —       | —             | —                                  | —                    | —                   |
| Disable or ban a user (platform)                      | ✓ 🔐 R                             | ✓ 🔐 R  | —             | —                                  | suspend chat only, R | —                   |
| Review clan applications                              | ✓                                  | ✓       | ✓ R on reject | —                                  | —                    | —                   |
| Review organizer applications                         | ✓                                  | ✓ R     | —             | —                                  | —                    | —                   |
| Revoke organizer status                               | ✓ 🔐 R                             | ✓ 🔐 R  | —             | —                                  | —                    | —                   |
| Verify a Game ID                                      | ✓ R                                | ✓ R     | ✓ R           | —                                  | —                    | —                   |
| Read the audit log                                    | ✓                                  | ✓       | —             | —                                  | —                    | —                   |
| Feature flags, system configuration                   | ✓ 🔐 R                             | —       | —             | —                                  | —                    | —                   |
| Job dashboard: view / replay a dead job               | ✓ / ✓ R                            | ✓ / ✓ R | —             | —                                  | —                    | —                   |
| Homepage featured content, global announcements       | ✓                                  | ✓ R     | —             | —                                  | —                    | —                   |
| Editorial: publish                                    | ✓                                  | ✓       | —             | —                                  | —                    | authors: draft only |
| Moderate global chat (delete, slow mode, pin)         | ✓                                  | ✓       | —             | —                                  | ✓ R on delete        | —                   |
| Handle reports                                        | ✓                                  | ✓       | —             | —                                  | ✓                    | —                   |
| Take escalated disputes                               | ✓ 🔐 R                             | ✓ 🔐 R  | —             | ✓ 🔐 R                             | —                    | —                   |
| Decide appeals                                        | ✓ 🔐 R                             | —       | —             | ✓ 🔐 R (not the original official) | —                    | —                   |
| Approve a critical rule change after registration     | ✓ R                                | ✓ R     | —             | —                                  | —                    | —                   |
| Cancel any competition                                | ✓ 🔐 R                             | ✓ 🔐 R  | —             | —                                  | —                    | —                   |
| Prize release, distribution record                    | ✓ 🔐 R                             | ✓ 🔐 R  | —             | —                                  | —                    | —                   |

**Changes to existing permissions** (none of them is used by an endpoint yet, so nothing shipped breaks):

- `moderator` loses `DISPUTE_ESCALATION_RESOLVE`, which moves to the dispute team.
- `moderator` loses `ORGANIZER_APPLICATION_REVIEW`, which becomes admin only.
- Both points are recorded in H, O-8.

## 2. Competition-level

| Operation                                         | Organizer     | Comp admin                 | Referee              | Dispute mod         | Participant  | Platform admin     |
| ------------------------------------------------- | ------------- | -------------------------- | -------------------- | ------------------- | ------------ | ------------------ |
| Edit draft competition                            | S             | S                          | —                    | —                   | —            | ✓                  |
| Publish, open or close registration               | S             | S                          | —                    | —                   | —            | ✓                  |
| Change non-critical rules                         | S R           | S R                        | —                    | —                   | —            | ✓ R                |
| Propose a critical rule change after registration | S R           | —                          | —                    | —                   | —            | (approves)         |
| Appoint staff                                     | S             | S (not another comp admin) | —                    | —                   | —            | ✓                  |
| Approve or reject entries                         | S R on reject | S R                        | —                    | —                   | —            | ✓                  |
| Run the draw, seeding, groups                     | S             | S                          | —                    | —                   | —            | ✓                  |
| Reschedule a match                                | S R           | S R                        | S R                  | —                   | propose only | ✓                  |
| Cancel a match                                    | S R           | S R                        | —                    | —                   | —            | ✓                  |
| Pause or resume the competition                   | S R           | S R                        | —                    | —                   | —            | ✓ R                |
| See room codes                                    | —             | —                          | S (assigned matches) | S (cases)           | own match    | —                  |
| Assign or reassign a dispute                      | S             | S                          | —                    | S                   | —            | ✓                  |
| Decide a dispute                                  | —             | —                          | S 🔐 R, no conflict  | S 🔐 R, no conflict | —            | through escalation |
| Forfeit, replay or void by decision               | —             | —                          | S 🔐 R               | S 🔐 R              | —            | through escalation |
| Disqualify inside the competition                 | S 🔐 R        | S 🔐 R                     | —                    | —                   | —            | ✓                  |
| Export participants                               | S (logged)    | S (logged)                 | —                    | —                   | —            | ✓                  |
| Mark the competition completed                    | S             | S                          | —                    | —                   | —            | ✓                  |

**Who can be made staff:** only a user who is not an entrant of the competition. That is a database check plus the policy.

**Conflict of interest (S8):** an official is ineligible for a case if any of these is true:

- They are on a roster of either side.
- They are a member of either clan.
- They are the opponent.
- They have a declared conflict link.

## 3. Clan-level

| Operation                                 | Leader                        | Co-leader        | Captain              | Member                        |
| ----------------------------------------- | ----------------------------- | ---------------- | -------------------- | ----------------------------- |
| Edit logo, description, contact           | ✓ (logo goes to review, O-50) | —                | —                    | —                             |
| Invite, approve requests                  | ✓                             | ✓                | —                    | —                             |
| Kick                                      | ✓                             | ✓ (members only) | —                    | —                             |
| Promote or demote co-leader               | ✓                             | —                | —                    | —                             |
| Transfer leadership, disband              | ✓ R (disband)                 | —                | —                    | —                             |
| Post announcements                        | ✓                             | ✓                | —                    | —                             |
| Register the clan for a competition       | ✓                             | ✓                | —                    | —                             |
| Edit the competition roster (before lock) | ✓                             | ✓                | ✓ (that competition) | —                             |
| Submit a lineup                           | ✓                             | ✓                | ✓                    | —                             |
| Clan chat: read and write                 | ✓                             | ✓                | ✓                    | ✓ (ends when they leave, S14) |

## 4. Match, game and dispute (resource-level)

| Operation                                     | Side player                          | Opponent               | Captain of the side       | Assigned official | Spectator        |
| --------------------------------------------- | ------------------------------------ | ---------------------- | ------------------------- | ----------------- | ---------------- |
| View the room                                 | ✓                                    | ✓                      | ✓                         | ✓                 | public page only |
| Match chat                                    | ✓                                    | ✓                      | ✓                         | ✓                 | —                |
| Check in                                      | own                                  | own                    | own side                  | —                 | —                |
| Set or see the room code                      | host sets; both see                  | as left                | ✓ see                     | ✓ see             | — (S24)          |
| Submit a claim                                | own side                             | own side               | own side                  | —                 | —                |
| Confirm or reject                             | —                                    | the other side's claim | for their own clan's game | —                 | —                |
| Upload evidence                               | own                                  | own                    | own side                  | —                 | —                |
| View evidence                                 | own and the opponent's for this game | as left                | ✓                         | ✓                 | —                |
| Withdraw own claim (before the opponent acts) | ✓                                    | ✓                      | ✓                         | —                 | —                |
| Open a technical, no-show or help case        | ✓                                    | ✓                      | ✓                         | —                 | —                |
| Dispute chat                                  | ✓ (party)                            | ✓ (party)              | ✓ (party)                 | ✓                 | — (S15)          |
| File an appeal                                | own side, within the window          | as left                | ✓                         | —                 | —                |

## 5. Broadcast-level

| Operation                       | Owner                                                                                                 | Delegate with a grant | Operator (assigned)    | Commentator | Organizer    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------- | ---------------------- | ----------- | ------------ |
| Enable broadcasting on a match  | ✓                                                                                                     | ✓ R                   | —                      | —           | request only |
| Schedule, feature, publish      | ✓                                                                                                     | ✓                     | —                      | —           | —            |
| Link the source, start and stop | ✓                                                                                                     | ✓                     | ✓                      | —           | —            |
| Emergency stop                  | ✓                                                                                                     | ✓                     | ✓ R                    | —           | —            |
| Manual provisional score        | ✓                                                                                                     | ✓                     | ✓ (marked provisional) | —           | —            |
| Spectator chat moderation       | ✓                                                                                                     | ✓                     | ✓                      | —           | —            |
| Create or revoke overlay tokens | ✓                                                                                                     | ✓                     | ✓                      | —           | —            |
| See stream keys                 | none: keys stay in OBS and in the provider's dashboard, and the platform never stores them in Stage 1 |                       |                        |             |              |

No broadcast role can change a match status or a result (principle 9).

## 6. Personal

- **Own data:** edit profile, availability and privacy; delete account (🔐 if MFA is on); export data; block users; mute notifications.
- **Direct messages:** a message request first unless the recipient follows the sender. Off by default for accounts with no official match (O-32).
