---
status: in progress
area: people
changes: [0903, 0918, 0942, 1012]
---
# 1013 · One log, read from the top

**Status: decided by the owner (2026-12-22); step 1 built, apart from the app; the rest not.** The owner, after the
review of [1012](1012-the-policy-reviewed-settled-work-judged-once.md): *"I think what I want should be extremely simple:
an ongoing log of membership policy changes. It should be possible for everyone to build them from scratch, producing a
common understanding of the status quo. If we need a single authority to determine sequencing, that's fine. If it's
useful to have snapshots to protect against erratic behavior in the case of future bugs, that's also fine."* And: an
admin's change does not wait for the owner; old policy histories may be begun again, as this is a prototype; nothing
of the reader of before is kept; a full review by the owner before the release.

## What was wrong

Until 0.33 everything who is in a workspace was worked out from lay in one order, and each operation was judged by who
was who before it. [0903](0903-the-policy-settled-by-checkpoints.md) had the checkpoints place operations and
revocations alone, who is who read "first"; [0918](0918-an-operation-names-its-person.md) then worked who is who out
once, from all the records, and estimated where each key's word had ended. So what an identity did later changed what
had counted before (0.34.0's loss of a member; a handover undone by its giver's move), and each such case was mended by
a rule of its own (0939, 0942, 0945, 0974, 0979, 1011, 1012).

## Decided

1. **One log.** Everything who is in the workspace, and what they may do, is worked out from has a place in it: the
   policy's operations, each person's changes of their identity, their claims on their devices' keys, their
   revocations of those keys.
2. **Read from the top, once.** An entry counts if its maker might make it as the log stood just before it: the policy
   all before it makes, who was who as the entries before it say. Nothing after an entry is asked about it. So the same
   log, with more after it, judges it the same; and undoing is a new entry.
3. **The owner's checkpoints fix the order, and say the result.** Each places what came since the one before, and says
   the state after it (who is in, as what, with which keys). Any device works that state out from the log; one that
   reads another says so and does not follow the checkpoint. What no checkpoint places yet counts at once, in an order
   every device works out alike.
4. **Nothing of before is read.** Each workspace's log begins again in 0.37 from how it stands; the reader of before
   (who.ts's `policyInOrder`, policyOrder.ts's `arrange`, the handovers made final, what a device followed, the
   transitions) is deleted.

## The rules where two things were done apart

Kept few, and each for a reason that can be said in a line:

- **Placed stays placed.** A checkpoint's order is the order.
- **Not placed yet:** who someone is first (their identity's changes, their claims on keys: theirs to say, needing no
  one's leave), then the operations, each after those its maker had seen, then by ID; a revocation after the last
  operation its maker had seen.
- **A signing key is the first identity's that claims it** (0939).
- **Of two checkpoints after one, the longer chain, then the least ID** (0903). What a handover adds to this (0974) is
  looked at again in step 3.

Not adopted: an order by rank (the owner's first, then admins'), and removals before all else. Neither is needed for
what is above; each is a rule more.

## Where two things clash, the careful one

The owner (2026-12-22): *"In cases of conflict, we should fall back to the more conservative case. Requiring an action
to be repeated is not a huge deal, especially if the UI can indicate it coherently and clearly. Likewise, we don't need
to automatically undo actions done with stolen keys. They can be undone as new records if it makes things simpler."* So
where a rule would have to choose, the entry is refused, said plainly to whoever made it, and made again; no rule is
kept only to save someone that.

## What it gives up

- **A revocation reaches back no more** (0708): what a stolen device did before its key was revoked stands until
  someone undoes it, by a new entry. The app can offer that as the key is revoked (what the key did since a date); the
  log does not do it by itself.
- **What a device did beside a recovery of its person's identity that left it behind**, neither placed yet, is refused
  (the recovery is read first), and made again.

## What the log holds, looked at again

The owner: *make sure the record keeps track of everything that is important, that the rules for resolving
contradictions are as simple and clear as possible, and audit the kinds of records, as 1003 turned out to need no rule
of the policy at all (1010).* A first reading, each to be confirmed against the code and the app before it is built;
the owner decides each.

| Kind | What it is for | Proposed |
| --- | --- | --- |
| `genesis` | the state the log begins from | keep |
| `grant`, `revoke` | someone in or out of the workspace or a group, as what | keep |
| `owner` | the owner's role handed on, by their identity's own key | keep |
| `join` + `admit` + the link's grant | two operations and a signed grant to let one person in | **one entry**: whoever lets them in (who could have made the link) grants the place; only a server letting in needs the link's grant (1012, 3) |
| `unlink` (operation) and `revoke-link` (record) | an invite link ended, said twice | **one** |
| `rule` | who may change a path: the same as `perm`'s `write` | **gone** |
| `perm`, `space` | who changes and who reads what | keep |
| `sealed`, `owner-reads`, `sealed-refs`, `private-sealed` | four settings of the owner's | **one** `settings` entry |
| `drop` | someone else's device key cut by an admin | **to look at**: none in any real workspace; a person revokes their own, an admin takes a person out |
| `cutoff` | a private space's readers say which of a removed person's work counts | **to look at**: about commits, not about who is in |
| `publish`, `unpublish` | which pages a server shows to anyone | **to look at**: no one's place depends on it; may be a file's setting |
| `key-event`, statement (`vouch`), `revoke-key` | who someone is, their devices | keep, in the log |
| `xwing`, `backup-xwing` | a device's second key, said apart from its statement | **to look at**: a field of the statement |
| `signs` | the key a device signs with, apart from the device's own key | **to look at**: why a device has two |
| `secret`, `rekey` | from before 0916 | **gone** (their transition was due at 0.36) |
| `continues`, `founded`, `joined`, `goes-on` | marks for people (a place taken by a new identity, a workspace founded again) | keep: they change no one's place |
| `ack` | which operations a device holds | keep: read by no rule |

Rules of judging to go with them: once an admin, only the owner changes their place (`everAdmins`: from when things
were judged side by side); the rules written four times (`refusal`, `adminOp`, `mayRedo`, `refuseGrant`: one
`refuses(op, by)`).

## Steps

1. **The reader.** `log.ts`: `logOrder` (the log from the records and what the chain places) and `policyByLog` (each
   operation judged by who was who before it). `log.test.ts`: the past bugs as logs; for any log, more after it changes
   nothing before; every device reads the same log. *Built, apart: nothing in the app reads by it yet.*
2. **The checkpoints place the whole log**, and say the state after them; a device that reads another state does not
   follow.
3. **The app reads by it; the reader of before deleted**, with its tests brought over or dropped, each said.
4. **Each workspace's log begun again** from how it stands (the owner's device, as it opens it on 0.37).
5. **The kinds made fewer**, as the table above is decided, one at a time.
6. **The owner's review**, then the release.

## Not decided

- Each row of the table marked *to look at*.
- Whether the app offers, as a key is revoked, to undo what it did since.
- How the others take up a log begun again: by themselves, or joining again by a link.
