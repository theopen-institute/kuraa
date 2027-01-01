---
status: done
area: people
changes: [0078, 0293, 0856, 0923]
---
# 0937 · A tester's seventh round: a server's name, and changes that had no effect

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0953](0953-a-testers-reports-of-20-december.md), [1012](1012-the-policy-reviewed-settled-work-judged-once.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-19), from the two reports of 19 December; built.** *"Build both fixes, and add
Dismiss too. The message is also completely unclear. Be clearer about what it actually means."*

## Decided

1. **A server left behind by an update is named as the server is.** *"Wrong name for the server"*: the desktop app's
   notice of an update held (0293) said *srv824089* four times and *consolidated-feb2024-2* once. It named each server by
   its remote here, which takes the name the server's device had when this device first met it, deduplicated, and
   never follows it; so 0856's name, the server's own, never reached it. It now names a server as People does (0895):
   by what its newest device here calls itself. *Built* (serverWord.ts).
2. **Each server once, and what holding the update means.** The same server holding four workspaces was listed four
   times, each with its release. It is now named once, with its workspaces, and the notice says what it means and what
   to do: *Kuraa 0.34.0 can't sync with the server kuraa.mateo.lol (Past Papers, SAT, IPQ and Misc.): it runs an older
   Kuraa and doesn't update itself. Update the server first, or those workspaces stop syncing with it. Kuraa updates
   anyway in a week.* The updates window says the same. *Built* (the client's and the desktop app's strings).
3. **A change asked for is tried before it is made.** *"It's stuck. I can't do anything to get rid of this"*: Health
   said three times that the tester had put the owner among those who may change the workspace, and that it did not
   count, as they were not in it; Make it again answered *You may not make that change*. Make it again, and every
   admin's change (a grant, a removal, a rule, a permission, those chosen to change things), made the change, kept it,
   and only then judged it: one refused stayed on record, refused, and was said as one more line. Each is now judged
   with the rest before it is made, and not made where it would have no effect; what is said is why, as of now:
   *That would have no effect: Peter Graif isn't in the workspace. Invite them first.* *Built* (Identity.tryPolicy,
   PolicyMaking's `mustCount`, members.ts).
4. **Make it again only where it would count.** A change refused as whom it put in was not in the workspace is offered
   again only once they are. *Built* (clashes.ts, mayRedo).
5. **What a change that had no effect means, said plainly.** Each line says when the change was made, that it had no
   effect (it changed nothing in the workspace), why, and what to do first where something must be done before it can
   be made: *You let Peter Graif change things on 19 Dec, but it had no effect: they weren't in the workspace at that
   point. They need to be invited to the workspace first.* *Built* (clashes.ts).
6. **Dismiss.** Each such line has Dismiss beside Make it again: the line is no longer shown on this device; nothing in
   the workspace changes, and the change stays on record. Kept in the repository's own settings
   (`kuraa.dismissedclashes`), so per device, not per person. *Built* (config.ts, pathRules.ts, WorkspaceHealth.vue).

## Why

- **Only what happened is on record.** A change made to see whether it counts is a change: once refused it can only be
  said again, never taken back. Judging it first is the same judging, with nothing kept.
- **A line no one can act on should be possible to put away.** A refusal that will never count (a change by someone
  since gone, a reason that still holds) is history, not a fault to mend; Health is for what is wrong (0876).
- **The likely cause of the tester's lines** is 0.34.0's reading, which cut what the owner's earlier key had signed
  (fixed in 0.34.1): in one of the tester's own workspaces the owner's joining no longer counted, so the tester's
  grant to them did not either, and each Make it again added one more. 0.34.1 reads them in again.

## Later

- Dismissed lines kept per person, across their devices, if one device's choice proves not enough. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
