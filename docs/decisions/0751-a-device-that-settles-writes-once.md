---
status: done
area: sync
changes: [0504]
---
# 0751 · A device that settles writes once, not each time it opens

Changes [0504](0504-the-policy-settled.md)'s step 3, where a device newly an indexer writes something of its own at once.

**Status: built.** Found in the review of 2026-12-14, after the 0.29 releases' loops (0731 to 0737), reading the owner's
records.

## What was wrong

A device that settles a workspace's policy (an indexer) wrote its own latest `signs` into the base again each time the
base opened on it, not only when it became an indexer: the keeper took every first reading after opening for a device
newly made one. The record, byte for byte the same, went into the order, and so into every device's copy of it, for
good. It counted once, so nothing worked otherwise; but a hub closed and opened again while memory was short (some
twenty times a day on the owner's computer), and the iPhone sent to the background and back, each added one. On
2026-12-14, 48 of aging-project's 66 base records were such copies, 38 of kuraakhani's 54, and 41 of 60 in the owner's
settings.

## What changed

- **Only where it becomes an indexer while the base is open here**, or opens as one having written nothing to it yet,
  does the device write: a device already one has written before, and Autobase lets it settle as it was.
- **An empty node**, as Autobase's own acknowledgement is (PolicyBase.nudge), not a record: it counts as the device
  writing, which is all the step needed (Autobase leaves an indexer named beside a former one idle until it writes), and
  goes in no order, so nothing is kept of it but the node in the device's own log.

## Later

- The copies already in the bases stay, as the loops' bases do (0731): letting go of what the order holds twice is for
  every device at once, by a rule on record. *Settled by [0747](0747-left-behind-by-the-break-said-and-mended.md): the order read carries each once; the base's log keeps them.*
