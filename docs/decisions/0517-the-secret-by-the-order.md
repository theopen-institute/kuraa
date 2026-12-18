---
status: done
area: people
changes: [0050, 0136, 0504]
---
# 0517 · The workspace's secret chosen by the base's order

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0916](0916-the-removal-carries-the-secret.md).
<!-- /made -->

Changes how the current secret is chosen ([0050](0050-networking-review.md)'s secret made anew when a
device is removed; [0136](0136-what-a-review-of-the-whole-application-found.md): the latest of a device not out), using
[0504](0504-the-policy-settled.md)'s base. Gives [0473](0473-the-second-identity-review.md) M7's check (`secretSince`)
the same footing.

**Status: asked for by the owner (2026-12-08); built.**

## What was there

The workspace's secret (a `secret` record, its subject the secret) is what devices find each other by: the swarm's
topics, the local network's key, the `belongs` proof in a hello. Whoever removes a device makes a new one, withheld from
the removed device by gossip. Which one counts was the latest by its maker's clock (`at`, then `sig`), of makers not
out. A device whose clock ran ahead made a secret that stayed "latest": an admin who had not yet taken it (a record
dated more than ten minutes ahead waits, `FUTURE_MS`; or it had not reached them) removed someone and made a new one
dated earlier, and once the one dated ahead reached them every device went back to it. The removed device knew it, so it
could still find the workspace's devices (who is online, and from where), though they refuse its links.

## What is decided

- **The base orders the secrets; it never holds one.** Every device ever let in holds the base's key, one removed later
  too, so a secret in the base would reach it. The secret travels as it did, by gossip, withheld from removed devices.
- **With each secret, its maker marks that it made one**: a `rekey` record, made by the same device in the same step
  (`Identity.newSecret`, one batch), whose subject names the secret's record: a hash of that record's signature
  (`rekeyOf`: sha256 of `kuraa-rekey`, the signature). A signature says nothing of what it signs to whoever lacks the
  message, and the secret is 32 random bytes, so the hash gives nothing away. Not the secret's own hash
  (`secretHashOf`): that one is in links handed to outsiders, and names the secret, not the record (its maker, its
  date). `rekey` is one of the base's kinds (`BASE_KINDS`); judged as a `secret` is (from a device in; a person's
  device's, not a server's); not withheld from a removed device, which holds the base anyway.
- **The secret that counts** (`policyOrder.ts`, `currentSecret`): the one named by the last mark in the order (the
  base's order, then what has come that is not in it yet, placed as the policy places it, `movingOrder`) whose maker is
  not out, made by that maker, and whose secret record this device holds. A device that has the mark but not yet the
  record keeps the one before it until the record comes, as it will by gossip. A mark naming another device's secret
  counts for nothing.
- **Where there is no order** (a workspace with no base yet, a device still joining, whose host opens the base after),
  or no mark in it names a secret held (a workspace from before: its secrets have no marks, which are made for new
  secrets only), **the latest by its maker's clock, as before.** `newSecret` still dates a new secret after any held,
  for that rule.
- **Made anew since a lost device's revocation** (0473 M7, `secretSince`, `Peers.lostHere`): where the revocation is in
  the order, a mark after it by a device still in; otherwise a secret dated at or after it, as before.
- **A server's welcome** (`secretMatches`, 0099): a device joining has no order yet, so the secret a server hands it is
  taken where it is the latest by the clock a person's device made, as before, or one a person's device made and
  marked. Which of those counts is the order's to say; a server could as well leave the later ones out of the records
  it sends, so nothing is lost.
- **Starting afresh** (0138) lets go of the marks with the secrets (`LET_GO`), and of the order; its new secret is made
  with its mark.

## What it does not settle

- **Two secrets made at the same time** (neither maker had the other's mark) are ordered by Autobase, the same on every
  device, by no merit (0504). The one ordered last counts, even where it was made before a removal its maker had not
  heard of yet. Today's clock rule had the same case, decided by clocks; it is rare, and the next removal ends it.
- **An older device** (from before this) reads `rekey` as no known kind and takes none, as it did `base` (0504 step 3:
  no new protocol, every device updated together); it keeps the clock rule, so where a clock ran ahead it may be on
  another secret than the rest until it is updated. Its links by key still reach them, so it syncs; it is found by
  the others' topics only once it is.
