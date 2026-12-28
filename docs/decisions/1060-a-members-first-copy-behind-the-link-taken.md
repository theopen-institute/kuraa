---
status: done
area: people
changes: [0970]
---
# 1060 · A member's first copy, behind the link, taken

**Status: done (2026-12-28).** Left open by [1058](1058-what-only-fraud-asked-for-taken-out.md), decided by the
owner (2026-12-28): keep the check for servers, drop it for members.

A link says the commit its maker had, signed. A device joining took a first copy only from a device whose history
held that commit ([0970](0970-what-a-device-serves-and-what-it-takes-first.md)): what came before it is vouched
for, and only what came after is judged. A member's device that was merely behind the link's maker (it had not
synced yet) was so refused as stale, and with no other device on the joiner started with nothing.

A member's copy that does not hold the link's commit is now judged whole, as that member's work coming in, and taken
where it counts. A server's is still not taken: nothing else checks a server's plain copy. *Built*
(`firstCopyRefused`; `gate.test.ts`).
