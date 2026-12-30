---
status: done
area: people
changes: [0035, 0903, 0918]
---
# 0939 · A key's first claim stands

**Status: step 8 of the plan after the audit of 19 December ([0931](0931-three-holes-in-the-policys-reading-mended.md),
finding 8), settled by the owner (2026-12-19: the checkpoints place the claims, as the more robust of the two ways);
built 2026-12-19. Not to be released before the plan's protocol bump: a device from before refuses a checkpoint that
places a claim.**

## What there was

A signing key is a person's by their identity's statement for it, signed by the key too (0035, 0702). A key two
identities stated was no one's, as only whoever holds it could make that so. But it was no one's from the start: all
it had ever signed counted for nothing. So whoever held a key, by stating it under a second identity made for the
purpose, took back everything the key had done:

- someone taken out, everyone they had let in while an admin;
- whoever held a stolen device of the owner's, after its key was revoked: the founding, every checkpoint the device
  wrote, and so the whole settled order.

Since 0918 an operation names the person it is made as, which did not help: the key was still no one's.

## What is decided

1. **Checkpoints place claims.** An identity's claim on a signing key (`c:` and the two, `claimKey`) is placed by the
   chain of checkpoints as operations are, by the owner's device, the claims not placed first in what it places
   next, as they came to it. The claim is placed, not the statement making it: a later statement of the same key by
   the same identity replaces the earlier in the store, and the claim stays where it was placed. A claim waits for
   no record: a checkpoint placing one counts on a device that holds no statement for it yet. *Built.*
2. **The first claim placed stands.** Of several identities' claims on one key, the first the chain places is the
   key's: the others' statements for it are left out of the order and of who is who (`standing`), so the key is that
   identity's, or was, whatever is stated for it later, and nothing of a later claim waits to be placed. Where the
   chain places none of them, the key is no one's as before, until the owner's device places them. *Built.*
3. **Whose device writes a checkpoint is its own identity's to say.** Reading the chain asks whether the owner's
   identity states the key (`holds`), whatever other identity claims it too, and whether a revocation is by an
   identity that states the key: so the chain is read without the order of claims it gives, and a second claim on
   the owner's key ends no checkpoint. The policy at a checkpoint is judged again after one placing a claim on a key
   more than one identity claims. *Built.*
4. **Every reader of who is who reads it so**: the policy, which devices are in, whose commits a key's are, sealing
   (`Identity.who`, by the claims the order of the same records places). *Built.*

With this, the rule proposed for finding 8 in 0931 (an operation judged by the person it names alone) is not needed:
an operation naming a person counts where that person's claim on its key stands, and the operations from before 0.34
that name no one are their key's person's, as that claim stands too.

On this Mac's workspaces, read with this and with main: the same members, owner and operations counting; each
workspace's claims wait to be placed, by its owner's device at its next checkpoint.

## What it gives up

- **Until a workspace's claims are placed**, a second claim on a key does what it did before. They are placed by the
  owner's device the first time it runs this version, in the order its store holds them. Where the owner's own one
  device's key has a second claim by then, that device reads its key as no one's and places nothing, as before:
  the workspace is claimed again (0753).
- **The owner's device says which came first.** Two claims on a key not placed yet are placed as they came to it,
  which whoever reaches it first decides. Only whoever holds the key makes either.
- A key that really passes from one identity to another (none does: a new identity signs with new keys) stays the
  first's.

## Not decided

- Its protocol number: with 0931's, one bump for the plan's steps, as the owner settled there.
  *Done in [0942](0942-a-handover-is-final.md): protocol 32.*

## Later

- The owner's device writing by the chain's own word of whose its key is (`holds`), so it places its own claim
  where a second one came before any was placed.
  *Settled by [1052](1052-a-persons-devices-are-the-persons-to-say.md): claims on keys are no longer in the log.*
