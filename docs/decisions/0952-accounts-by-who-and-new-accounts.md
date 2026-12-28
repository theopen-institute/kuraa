---
status: done
area: servers
changes: [0611, 0642, 0697, 0699, 0702, 0950]
---
# 0952 · Accounts said by who can make one, what each starts with apart, and a new computer always by email

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1072](1072-one-place-for-each-answer.md).
<!-- /made -->

> Changes [0611](0611-server-held-identities.md) and [0642](0642-people-added-by-a-servers-owner.md) (accounts on, and by
> invitation, as two boxes), [0697](0697-a-server-keeps-its-accounts-workspaces.md) (*Keep the workspaces of people with
> accounts* among Accounts' boxes), [0699](0699-what-a-server-sets-for-its-people.md) and
> [0950](0950-who-uses-a-server-from-a-browser.md) (its card, *For people using it*), and
> [0702](0702-one-holder-and-devices.md) (a passkey added by a code mailed only where its person, or the server's
> admins for every account, chose that).

**Status: asked for by the owner (2026-12-20)**, of a server's Accounts card: *"Refactor this section. It's
disorganized and confusing now. Propose a clearer structure, with more parallel language to the User Login settings.
Move 'Keep the workspaces of people with accounts' down to the For People with Accounts section, and refactor that to
be a way to preconfigure user accounts."* Then, of the emailed code: *"People whose identities are stored on the server
should always be able to generate a passkey by email, shouldn't they?"*, and *"build and merge"*. Built.

## What it was

Accounts was four boxes, each a sentence of its own grammar: accounts on (*People can keep their identity key here…*),
*Only people the owner invites* (meaningful only under the first), *Keep the workspaces of people with accounts* (what
an account gets, not who may make one), and *A code mailed to an account's address signs in a new computer*, with the
recovery key's note between them, and the addresses allowed last. Each person had the emailed code's switch too, in
Settings › You.

## Decision

- **Accounts, as User Login.** **Who can make an account**: **No one** (accounts off), **People the owner invites**, or
  **Anyone at an allowed address**, the last two offered once Mail is set up; then **Allowed addresses** (empty: any),
  for invited people too, while accounts are on; and, where the server has no recovery key, one line: *No recovery key:
  someone who loses every computer can't get their account back by email*, the rest behind its (?). Kept as before:
  `accounts` and `accountsByInvitation`, said as one in what waits for a restart and in the changes.
  *Amended 2026-12-21 (owner):* a fourth choice, **Anyone**, apart from **Anyone at an allowed address**, and
  **Allowed addresses** shown only under the latter. Choosing **People the owner invites** or **Anyone** lets the
  addresses go (hidden, they would still limit who signs in); choosing **Anyone at an allowed address** saves nothing
  until some are given, and emptying them waits for others, so it never opens to anyone unasked. Built.
  In the same spirit, User Login (0950): **Anyone using Kuraa**, even someone in none of its workspaces, besides its
  three; offered only by a server that says it understands it (`devicesForAnyone`, from 0.37), as one before refuses
  it, and an older app shows the choice blank and sends it back unchanged; moved back to an older release, the server
  reads it as the default. No protocol bump. And where accounts are on, as people with them always can, **No one**
  reads **Only people with accounts**, and the other choices carry *People with accounts always can.* Built.
- **New accounts**, below People with accounts and above Workspaces given: what each account starts with. **Keep their
  workspaces on this server** (moved from Accounts; a setting of the server's, in effect once it restarts), the
  components (with *Components also apply to anyone using it from a browser.*, 0950), the two limits, and **Send their
  error logs and crash reports here**. Where accounts are off, it is **For people using it from a browser**, its
  components alone.
- **A code mailed to an account's address always signs in a new computer.** The account is its address's: proved by mail
  as it was made, and it is how nearly every service lets someone back in. What keeps it safe is 0805's: a computer
  added by mail waits three days where another remembers them, which is told and can stop it; codes last ten minutes
  and five tries. The server's recovery key still decides what it opens: with one, everything; without, it signs in,
  and the account opens once a computer that remembers them does. Gone: the server's setting
  (`accountsEmailPasskeys`, `--accounts-email-passkeys`), each person's switch in Settings › You, and its route. An app
  before this one still sends the act and reads the answer: taken, and answered as on (`TRANSITION(0952, until 0.38)`);
  a flag still given says it is gone.

## Not decided

- **A person's own way to refuse the emailed code**, for someone careful: decided against for now, as it was what left
  people locked out; for later, if one asks. *Answered in the item itself: decided against for now.*
