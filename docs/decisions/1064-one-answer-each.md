---
status: in progress
area: people
changes: [1057]
---
# 1064 · One answer each: a key of yours that is out, a link's state, a join under way

**Status: in progress (2026-12-28).** An audit of the policy and identity code (28 December) found three questions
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

One function giving used, revoked, expired or active from the unlinks, the uses and the expiry, the time passed in,
for the app's list and the command line's: today the app counts a link used when someone is in by it, and
`kuraa invites` does not.

## 3. A join under way

One kept record of a join and how far it has got, which a restart goes on from: a join waiting for its person's
statement is kept in memory only, and a restart loses it (1057, *Later*).

## Later

- A third answer, *not known*: a device no key of the identity's now vouches for is neither in nor out, and is told
  nothing on its own page.
- Admission asking the policy whether the join it is about to allow would be refused, so who may join is written
  once: it changes the path every join takes.
- `identity.ts` in parts (beginning again, handovers, the checks on a beginning), once the forms read until 0.41 are
  gone.
