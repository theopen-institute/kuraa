---
status: done
area: people
changes: [0942]
---
# 0945 · A handover placed with its key's revocation, and a lost one said

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md) and [1013](1013-one-log-read-from-the-top.md).
<!-- /made -->

**Status: what [0942](0942-a-handover-is-final.md) left open, taken up at the owner's word (2026-12-19). Built
2026-12-19.**

## What there was

A handover is final once a checkpoint places it (0942). The owner accepted what that costs: a handover made on a
stolen device of theirs is final too, unless the revocation that had not seen it is placed in the same checkpoint.
Three things were left.

- **Final by accident.** The owner's other device, settling, placed the stolen device's handover without the
  revocation wherever the revocation could not be placed with it: it named a change that device did not hold yet (the
  phone that revoked had seen more), or lay more than a checkpoint's worth further on. The owner had done everything
  right, in time, and lost the workspace by how the records happened to fall.
- **A device waiting for a handover said nothing of it.** One that followed a handover and holds no chain with it
  (it followed the wrong chain first, or lost its records) reads no chain at all. Health said only that a change had
  not arrived.
- **A device that never followed the handover** was left "not decided".

## What is decided

1. **A handover is never placed without its key's revocation.** Where the tail holds a handover, and after it a
   revocation of the key that signed it by that key's own person (one that counts: anyone signs a revocation naming
   any key, 0931), a checkpoint places the handover only together with the revocation. Where it cannot yet, the tail
   settles up to the handover and waits (`recordOrder`'s `settles`). Placed together, the handover counts or not as
   the revocation says: a stolen device's, which the revoker had not seen, does not. Someone else's revocation of
   the key holds nothing back. *Built.*
2. **Health and People say what a device waiting for its handover waits for, and the way out**: after an hour, "this
   device has not been shown the handover of this workspace it followed", and to join again with a new invite link.
   *Built.*
3. **A device trusts the first handover it follows, as it trusts the genesis it is given.** No rule prefers a chain
   that makes a handover final over one that makes none: a former owner's chain can place a handover of its own, so
   the rule would buy nothing against the one it is meant for. Invite links carry the handover; a device that was
   away follows what it is shown first, and joins again where that was wrong. *Decided; nothing to build.*
4. **A copy made from your settings or a backup takes the handover from the records your own device gives it**, as
   it takes the genesis and the secret from them. *Decided; as it is.*

## Later

- The handover first in the tail, and its revocation more than 500 records after it: placed without it still, as
  waiting would never mend it.
  *Settled by [1052](1052-a-persons-devices-are-the-persons-to-say.md): a handover is no operation of the log.*
