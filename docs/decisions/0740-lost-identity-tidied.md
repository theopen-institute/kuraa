---
status: done
area: people
changes: [0138, 0689, 0712, 0738]
---
# 0740 · A lost identity, tidied: one Found again, no claim

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0753](0753-recovery-made-simple.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-13); built.** After 0738 the owner asked whether the way back from a lost
identity was clean, and to tidy what was left: *"yes, do all that, and also merge start afresh and found again if they
really are redundant"*.

## What is decided

- **No claim.** 0689's request, a new identity saying whom it was for an admin to see, is taken out: its record kind
  (`claims`), its route, and *Lost an identity you had here?* on your own view. An admin who is sure who someone is
  invites them back in their place (0738), or gives a new identity already in the workspace the old one's place (0686).
  The claim told the admin nothing they could trust, so they had to make sure another way all the same. Records of
  the kind already made are dropped as unknown, as any device drops a kind it does not know.
- **A link waiting is said.** The lost identity's page says when a link this device made to invite them back has not
  been used yet, so a second link is made only when it is meant.
- **Sealed stays sealed.** A workspace founded again keeps its sealed marker (0073, *Decided* 15). In each space, whom
  the new beginning names in the lost owner's place is added the way someone who does not read the space adds a reader
  (0073, step 2b): the founder reads it, and the space's key is sealed for them, only once one of its readers who follows
  agrees. Found again's help says so.
- **One Found again.** Start afresh (0138) and Begin again (0712, step 5) are both Found again, in no one's place:
  - Found again in the owner's place, as 0688 and 0738 have it, for anyone with a copy but its owner;
  - Found again alone where this copy may not take part any more: a device out of its workspace with no way back in,
    whose key is still its person's (0138), or the owner of a workspace waiting to be begun again (0712). It names no
    one in anyone's place and tells no one in the old workspace, so a removed or stolen device can't send them a
    notice. Its files, history, permissions and spaces go on as they were.

  One operation (`Identity.foundAgain`, `Host.foundAgain`, `POST /api/peers/found-again`), which works out which of
  the two it is (`Members.founding`: alone where `mayFoundAlone`). `startAfresh` and `POST /api/peers/afresh` are gone.
  The buttons keep their places: **Found again…** in the workspace's settings, **Found again…** under the notice that
  this device was removed (*Start afresh…* before), and **Begin again…** for a workspace waiting for you.

## Steps

1. The claim taken out; a link waiting said. *Built.*
2. Sealing kept by a workspace founded again (`foundedState`, start.ts). *Built.*
3. Start afresh and Begin again made Found again, alone. *Built.*
4. Browser tests: an invite-back link joined in the app; the owner's new identity founding again from the old folder.
   *Built.*
