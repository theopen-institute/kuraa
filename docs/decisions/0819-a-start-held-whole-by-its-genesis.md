---
status: done
area: sync
changes: [0121, 0712]
---
# 0819 · A fresh start held whole by its genesis

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0915](0915-the-genesis-carries-its-state.md).
<!-- /made -->

The owner's settings stopped coming in from their iPhone on 13 December: every round, the computer logged *iphone's
work on master is waiting for the workspace's policy (8e6ef188) before bringing this work in*, though its own commits
named that same operation, the settings' fresh start (0712).

Work names the policy it was made under (`Kuraa-Policy`), and a device brings it in only once it holds that much of the
policy whole (0121, `rootedOps`): each operation with all its parents, back to a genesis. A `start`'s parents are the
heads of the policy before it. Since 0712's step 5 a start is followed without judging any of that (start.ts), and a
device may have let it go (0737, 0747: the base's order, carried once, holds the genesis and the start). The computer
held the start, and the policy it worked out went on from it, but not the start's past: so the start was never whole,
and no other device's work naming it was ever brought in. Asking the iPhone for it changed nothing: the start was held,
and what came before it is no one's to send any more.

**Decided.** A `start` is held whole by the genesis it goes on from (`op.from`), not its parents (`wholeOps`). Every
other operation is held whole as before. Done.
