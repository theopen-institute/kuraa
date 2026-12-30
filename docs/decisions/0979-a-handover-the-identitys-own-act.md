---
status: done
area: people
changes: [0942, 0974, 0070, 0862]
---
# 0979 · A handover the identity's own act

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1012](1012-the-policy-reviewed-settled-work-judged-once.md) and [1050](1050-a-change-of-owner-is-a-new-beginning.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-20), the first item left under *Not decided* in
[0974](0974-a-handover-final-whoever-reads-and-junk-kept-from-the-policy.md), after the security audit of that day.
Built.**

## What there was

The owner handed the workspace on (`owner`, 0070) by an operation their device's signing key signed, as every
operation is. So whoever held one of the owner's devices, not yet revoked, could hand the workspace to anyone, and the
devices that followed that handover kept it for good (0942). And the rule of 0974 had to leave a gap: a handover by a
key its own person revoked since was no reason for another branch to lose, or a stolen device, revoked, would still
take the workspace from every device. The records of a stolen device's handover and of a giver who revokes the key that
made their handover, and forks from before it, were the same, and the giver's was read.

## What is decided

1. **A handover is the giver's identity's own act**, as a key's revocation is. Besides the device's signature over
   the operation, it carries the giver's identity's word (`personKey`, `given`): their identity's key signs
   `kuraa-handover` with the workspace, the genesis it is pinned to, to whom (their identity's ID), which handover of
   the workspace's it is (`n`: 1 the first), and the signing key making the operation (`handoverText`). It counts only
   where that key is the giver's identity's key now, with no dispute, and `n` is the next (one more than the handovers
   that counted before it). So a word is for one handover, of one workspace, made by one key: given again later (after
   the workspace came back to the giver, say), it counts for nothing. *Built.*
2. **Asked with the person there.** The app asks for it as it asks for a revocation: in an act of its own (`owner`:
   "make “Bo” the owner of a workspace", the words the system's dialog finishes "Kuraa is trying to …" with), whose key,
   read from the key store with Touch ID, Face ID or the password, signs that handover and nothing else (the host's
   signer and the app's, core/signer, by the same rules and vectors). Where a server keeps the identity (0611), the
   server signs it, once the person's passkey on its page approves it (an account act, `owner`). A device that does not
   hold the identity says so, as for a revocation, and the handover is done on the one that does. Every way the app
   hands a workspace on goes so: Make owner in People, `kuraa owner`, and a Notes app giving what its own identity owns
   to the person it becomes a device of, as the person pairs it. What people read is as it was, but for that dialog.
   *Built.*
3. **A claim handed back by its link (0862)** hands the owner's role on as the owner's new identity joins, with no one
   there to ask. So the word is given as the link is made, when the claim's owner is there: to `l:` and the link's ID,
   whoever joins by that link for one person; such a handover counts only for whom the join by that link let in. The
   word is kept with the link on that device alone. A hand-back link made before this hands back the places only: its
   maker makes a new one for the owner's role. *Built.*
4. **Final whatever is said since of device keys.** A handover by the identity's act, placed by a checkpoint, is final
   (0942), and in comparing branches (0974, `givenAway`) it counts whether or not the key that made it, or the
   checkpoint placing it, has since been revoked: no device's key alone made it, so no revocation of one undoes it. A
   giver who revokes the key that handed over and forks from before it loses on every device, as any giver's fork does.
   The limit 0974 left is closed, and the giver's way back by revoking with it. A stolen device, not revoked, can hand
   nothing on: it does not hold the identity's key. *Built.*
5. **Handovers by a device's key alone** (made before this, or by an app made to make one) are read as 0974 reads
   them: they count where the owner's device makes them; final once placed; and in comparing branches, not where their
   key or the checkpoint placing them is a revoked key's. And one thing more: such a handover is no reason for a branch
   to lose that makes a handover by an identity's act final, which no device made before this. No Kuraa makes one from
   now on. *Built.*

   The owner asked that one already placed in a checkpoint count and a new one not. The records cannot tell the two:
   both are an `owner` operation signed by the owner's device's key, placed by a checkpoint that key or another of the
   owner's devices writes, and a modified app on a stolen device, not yet revoked, can make one and place it at once.
   No mark in the checkpoint or the operation tells them, as the same key would make it. So,
   until 0.37, every handover by a device's key alone is read as 0974 reads it, placed or not (`TRANSITION(0979, until
   0.37)` in judging.ts and checkpoints.ts); what changes now is that no Kuraa makes one, and that the app cannot. The
   replay of this Mac's 27 workspaces found two holding one, by a device's key, in copies with no checkpoint at all:
   both read as v0.35.1 reads them.
6. **Part of protocol 33**, as 0974 ([0959](0959-cutoffs-for-spaces-the-remover-cannot-read.md)): the release before
   (0.35, protocol 32) never syncs with a device of this one, which reads the new form and makes no other. Nothing is
   raised further. *Built.*

## Not decided

- **When the transition goes (0.37)**, a handover by a device's key alone counts for nothing, and a workspace whose
  owner's role was handed on so is its giver's again, until they hand it on anew, by their identity. Whether that is
  so, or the current owner's device asks the giver to give their word for it before then, is for the owner. Of this
  Mac's workspaces, the two holding one are copies with no checkpoint at all. A giver who hands the workspace over on
  two branches (0974) is as it was: both handovers may now be their identity's word.
  *Settled by [1013](1013-one-log-read-from-the-top.md).*
