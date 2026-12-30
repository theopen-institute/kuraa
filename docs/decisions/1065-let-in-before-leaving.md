---
status: done
area: people
changes: [0753, 0933, 1059, 1064]
---
# 1065 · Let in before leaving, and nothing lost on the way

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1069](1069-a-fork-is-a-workspace-of-its-own.md).
<!-- /made -->

**Status: done (2026-12-28).** An audit of the policy and identity code found six ways honest work, or a place in a
workspace, was lost as a copy moved between beginnings: joining a claim, away while the log began again, or a
server asked back. Each was shown by running or by reading; none needs a new rule. What forks still lack is another
record's (*Later*).

## 1. A copy joins a claim before it leaves

Joining a claim ([0753](0753-recovery-made-simple.md)) said in the workspace that the person left, let go of its
policy and secret, and only then asked to be let in. With no one there to, or the link used, the copy was in neither:
it had left for good, and started again under a workspace ID drawn anew, with no policy, which the same link no longer
found.

It is let in first, beside what it is in: into an empty repository in its own state (`going-on/`), as the same device,
the claim's records, genesis and secret. Not let in, that is taken away and the copy is as it was, nothing said. Let
in, it starts in the workspace once more to say where it goes and that it leaves, then takes what it was let in with.
Stopped anywhere after it was let in, it goes on as it next starts; each step may run twice. The workspace left hears
nothing where it is stopped before it said so. *Built* (`peers/going-on.ts`, `Syncing.goOnIn`; `going-on.test.ts`).

## 2. A link from before the log began again is no claim's

Any link for this workspace with another genesis was taken for a claim's. Each tidying and handover makes a genesis
([1020](1020-the-log-begun-again-in-place.md)), so a member who opened an old invite was asked to move their copy
over, and to leave the workspace they were in. The geneses held tell which is which: one this copy's log has gone on
from is a link that has ended, and said so; one held and not followed is the same workspace, gone on in without
asking. One nothing here knows is a claim, or a beginning not heard of yet: once let in, the records say which, and in
the same workspace nothing is left. *Built* (`Identity.genesisStands`, `asideIsClaim`; `begun-again.test.ts`,
`going-on.test.ts`, `hub-joins-gone.test.ts`).

## 3. A server's copy stays until the new one is in

A server asked again into a workspace it held deleted its copy before it tried to join, also where that copy had only
failed to open. It may hold work no other device has. It stays on the list until the join is done, and its folder is
then kept thirty days (`Deleted workspaces`), as a folder put away is; the server's sweep deletes it after. *Built* (`hub-joins-gone.test.ts`,
`server.test.ts`).

## 4. Changes made while away kept across several beginnings

What a device is to make again ([1059](1059-nothing-lost-at-a-beginning.md)) was written over at each beginning it
went on under, and a device away across two goes on under both at once: someone it had let in was out. Those not made
yet are carried on, before the new ones. *Built* (`begun-again.test.ts`).

## 5. A space's readers made again, before the rule that names it

A private folder made while away had its rule made again and its space not, so the policy let no one read it, its maker
neither, and a list of readers made shorter was as long as before. A space's changes are made again too, in the order
made. A rule for a space not known is not made again. *Built* (`begun-again.test.ts`, `reacting.test.ts`).

## 6. A join that waits, waits

A join kept until its device has said whose it is ([1064](1064-one-answer-each.md)) was let go of at any error. It is
let go of only where it can never be made: the link damaged or without its key, or the device's key out for good.
*Built* (`join-waiting.test.ts`).

## Later

- A beginning not heard of here is still asked about in a claim's words before the copy is let in, though nothing is
  left if it proves the same workspace. *Known limit.*
- What a server's join, a link, a page published, or a reader's yes lost at a beginning is still only said.
  *Known limit.*
- A server that holds the workspace as it was cannot hold its claim, and answers the claim's link as if it had joined.
  *Done in [1069](1069-a-fork-is-a-workspace-of-its-own.md).*
- A fork's own identity (the workspace's ID and its first beginning, the same across tidyings and handovers), where it
  came from said in its genesis, a record of the forks known kept on both sides, and two forks held side by side. *Done in [1069](1069-a-fork-is-a-workspace-of-its-own.md), but
  for the record of the forks known, left open there.*
