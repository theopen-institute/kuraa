---
status: done
area: people
changes: [1057]
---
# 1064 · One answer each: a key of yours that is out, a link's state, a join under way

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1065](1065-let-in-before-leaving.md).
<!-- /made -->

**Status: done (2026-12-28).** An audit of the policy and identity code (28 December) found three questions
each answered in several places, not always alike; several of the faults [1057](1057-the-reviews-of-27-december.md)
mended were one copy answering narrower than another. Each gets one answer, in a merge of its own. Before the copies
are replaced, where they differ today is listed: a difference is a fault, or a reason to keep two questions apart.

## 1. Which of your keys are out

One function, `keysOut` (`peers/person.ts`): the keys this device revoked itself and those any of its workspaces
knows as cut. It was written out three times alike (`keysRemoved`, `yourKeysCut`, the list of your computers), and
read narrower, from this device's own list alone, in two places:

- **The keys a move of your identity keeps** (`keysKept`). A fault: a key revoked on another device of yours, and
  heard in one workspace here, was still known as yours in another and kept by the move, whose list is the later
  word, so the device was in again. It keeps none that is out by either word now.
- **How many other devices hold your keys**, said as you sign out (`keysHere`): counted such a key. The same answer now.

Kept apart, as only this device's own word may count there: a recovery choosing what to keep (`recoverPerson`: what
a workspace says was cut may be what the recovery undoes), and whether a revocation just made was kept
(`removeDevice`). Apart too, another question: whether a device is out of one workspace (`isOut`). *Built*
(`audit-1227-devices.test.ts`).

## 2. A link's state

One function, `linkState` (`peers/inviting.ts`): used, revoked, expired or active, from what shuts links as this
device knows (`linksShut`: used by a join that counts; revoked here or unlinked in the policy) and the link's expiry,
the time passed in. The app's list of links and `kuraa invites` wrote it out twice, alike. Read narrower, by use and
expiry alone, in three places, each a fault:

- **A link to invite someone back in their place, still shown as sent** after it was revoked (People).
- **A link to hand a claim back to its owner**, the same.
- **How many links are open**, said of a workspace: counted those revoked.

The links closed at a removal and the topics announced read it too. Kept apart: admission, which says why it refuses
in words of its own and lets the one a link was used by in again ([1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md));
and the log's own judging of a join, which reads no clock. *Built* (`link-state.test.ts`).

## 3. A join under way

A device welcomed before it has said whose it is cannot make its join yet, and makes it once it has. The link and
the word that let it in were kept in memory only: after a restart the device had the workspace's secret and its
history, and was in no one's People, with nothing to make the join from. They are kept on disk now
(`join-waiting.json`, beside the workspace's other state on the device) until the join is made or refused for
another reason, and a restart goes on from there. *Built* (`Identity.joinWaiting`, `Welcomes.joinAgain`;
`join-waiting.test.ts`).

## Later

- One kept record of a join and how far it has got, read by every way in: the hub's notes of a join it started
  (`hub-joins.ts`) and the node's own are still apart.
- A third answer, *not known*: a device no key of the identity's now vouches for is neither in nor out, and is told
  nothing on its own page.
- Admission asking the policy whether the join it is about to allow would be refused, so who may join is written
  once: it changes the path every join takes.
- `identity.ts` in parts (beginning again, handovers, the checks on a beginning), once the forms read until 0.41 are
  gone.
