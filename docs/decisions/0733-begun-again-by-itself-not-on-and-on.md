---
status: done
area: sync
---
# 0733 · Begun again by itself, not on and on

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0745](0745-what-kuraa-writes-by-itself.md).
<!-- /made -->

Interprets [0504](0504-the-policy-settled.md)'s step 4, settling begun again by the owner's device by itself where most
of those it counts on are out; follows [0731](0731-a-device-on-another-log-is-not-out.md).

**Status: built.**

## Why

0731 fixed a loop in which the owner's two devices each began a new base every few seconds, by turns: some 900 `base`
records an hour, each kept and carried to every device for good, and nothing said so anywhere a person would look. It was
found only by reading the iPhone's log while looking into something else. Whatever the next fault of its kind, beginning
again by itself is something a device should do rarely; doing it often is itself the sign that something is wrong.

## Decided

- **At most three times an hour by itself.** Where settling has stopped for good, the owner's device begins again by
  itself only if it has begun fewer than three bases after another in the last hour. It counts them from the `base`
  records it signed (`by` itself, with a `previous`, `at` within the hour), so a restart does not reset the count. Those
  the owner began from Settings count too: they are bases begun all the same.
- **Then it holds back, and says so once**: in the log ("not again by itself"), and in Settings › This workspace, under
  the line that says settling has not moved, a line saying that Kuraa began again three times in the last hour and holds
  off now. The owner's **Begin settling again…** there still works as before: holding back is only about beginning by
  itself.
- Once an hour has passed since enough of those, it may begin by itself again.

## Later

- Telling the owner on their other devices, not only on the one holding back.
  *Dropped: settling begun again went with Autobase ([0903](0903-the-policy-settled-by-checkpoints.md)).*
