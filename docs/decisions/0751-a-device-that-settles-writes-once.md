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
- **Its own `signs` again, once**, as before, not an empty node: the first version wrote an empty node (as Autobase's
  own acknowledgement is, PolicyBase.nudge), which counts as the device writing but did not make a server named the
  only indexer beside the owner's device the one (servers-network.test's *settled by the server alone*, found on
  0.29.3's candidate); the record does. The order read carries it once
  ([0747](0747-left-behind-by-the-break-said-and-mended.md)), so the copy written there costs nothing. An empty node
  only where the device has no `signs` of its own to write.

## Later

- The copies already in the bases stay, as the loops' bases do (0731): letting go of what the order holds twice is for
  every device at once, by a rule on record. *Settled by [0747](0747-left-behind-by-the-break-said-and-mended.md): the order read carries each once; the base's log keeps them.*
