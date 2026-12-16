---
status: done
area: people
changes: [0078]
---
# 0163 · Workspaces from before 0078 no longer read; shapes by zod; small helpers from libraries

> Supersedes in part [0078](0078-restrictive-wins.md) (workspaces from before 0066 founded again,
> and the operations retired then read so a history that has them stays whole) and
> [0066](0066-permissions-without-a-centre.md) (trustees). [Policy in full](../wiki/Policy-in-full.md) says what
> is read now.

**Status: built.** The owner: *"it's fine to drop legacy.ts — we're in active prototyping and nobody
is on old versions"*, and of code written by hand where an established library does the job: replace
it.

## What is gone

- **Founding a workspace from before 0066 again** (0078): `legacy.ts`, its `legacy.json` and
  `legacy-last.json`, `kuraa-host refound`, `POST /api/peers/refound`, and **Found this workspace
  again** in Settings › Workspace. A workspace with no genesis pinned has no policy, as one being
  made has, and none can be made in it (*This workspace has no policy yet*).
- **Operations made before 0078, read until now and counting for nothing:** `seal`, `verifier`,
  `witness`, a legacy genesis (`legacy: true`), and an operation naming someone by email
  (`email:`). Each is refused now, as an operation of no known kind. A genesis still says
  `legacy: false`, as every one has since 0066: its signature covers it, and devices on the release
  before read it so.
- **Grants signed before links were let in by** (`kuraa-grant`, before 0071, and `kuraa-grant/2`,
  before 0075). A join counts only with a grant of `kuraa-grant/3` (let in by an `admit`) or
  `kuraa-grant/4` (a link of its own key, 0121), and always says the link's maker and expiry. This
  closes the hole 0078 left open: a `/2` grant for anyone could be made into a join by whoever held
  the policy.
- **Trustees named in a rotation** (before 0078): such a rotation is refused; its signature covered
  them.

Pairing records (`add`) and removals from before 0072 (`remove`) are still read, as before.

## The protocol stays 14

Nothing a device says changes: every operation, event and record is signed as before, from its
fields. A device on the release before (protocol 13 or 14) never makes what is refused now, so for a
workspace made since 0078 both work the policy out alike, and they sync as before. `PROTOCOL` stays
14 and `MIN_PROTOCOL` 13. Only a workspace whose history holds an operation refused now (one from
before 23 November) would be worked out differently: there, that operation and those after it no
longer count. For the next release this is a break only for such workspaces.

## Shapes checked by zod

What devices send each other is checked for shape by zod schemas (zod 4; the choice for the whole
repository): records (`readRecord`: what every record carries, and per kind what it must and may
carry, refusing a field its kind does not), policy operations (`readOp`), identity events
(`readEvent`), branches and run outputs (`readHeads`, `readOutputs`). Pieces they share are in
`peers/shapes.ts`. Signatures cover bodies built from the fields, never the JSON as sent, so
nothing is signed differently, and a field a schema does not know of is left out, as before.

They accept and refuse what the hand-written checks did: `shapes.test.ts` was written against
those first (about two hundred cases, each signed as it is, so only the shape decides) and passes on
both. Two differences, neither reachable from JSON: a time that is not finite, and a state in an
awareness update that is not UTF-8 (below).

Not moved to zod: an invite link (`decodeLink`) is fields apart by `|` in a string, each checked by
a pattern, which a schema would only wrap; the control channel's messages are read field by field
where they are used, a field that is wrong ignored rather than the message refused, which a schema
of the whole message would change.

## Small helpers from libraries

- **Awareness updates** (rooms.ts) are read and written with `lib0/decoding` and `lib0/encoding`,
  the library y-protocols itself uses, in place of a varint codec of our own. A state that is not
  UTF-8 is refused now (y-protocols would refuse it as the update is applied).
- **The policy's one order** (parents first, then the least ID among those ready) takes the least
  from `tinyqueue`, in place of a heap of our own. IDs are each operation's own, so which is least
  never depends on how the queue holds them; a test puts operations made side by side, and after
  them, in random orders and finds the one order each time.
- **Private files written whole** (`writePrivate`, keys.ts) by `write-file-atomic`: records, invite
  links made here, and a server's `server.json`, each before a file beside it renamed into place by
  hand. It also flushes the file first, and keeps writes to one file in the order made.
  `renameOver` (files.ts, retrying while Windows holds a file) and `createOnly` (a key made only
  where there is none) stay.

Added to `@kuraa/host`: `zod` 4.6.7, `lib0` 0.2.120 (the version yjs brings), `tinyqueue` 3.0.0,
`write-file-atomic` 8.0.0 (with `@types/write-file-atomic` 4.0.3).
