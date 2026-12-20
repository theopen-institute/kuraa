---
status: done
area: people
changes: [0903]
---
# 0940 · A checkpoint is its signing key's

**Status: step 6 of the plan after the audit of 19 December ([0931](0931-three-holes-in-the-policys-reading-mended.md),
finding 6), asked for by the owner; built 2026-12-19. Not to be released before the plan's protocol bump: a device
from before refuses a checkpoint that names its key.**

## What there was

A checkpoint (0903) was signed by its device, and read as the word of whatever signing key that device last said it
signs with (`signs`). A device says that by itself, with any key that signs for it, and goes on being able to after
its signing key is revoked. So a later `signs` of a device, naming a key no one stated, took every checkpoint the
device had ever written out of the chain: the settled order ended before the first of them, and everything after it
was a tail again, to be ordered anew. A stolen device of the owner's could do it after it was revoked; so could the
owner's own device, by mistake, signing with a new key.

Building it showed a second hole beside it. A branch of the chain loses to another where a checkpoint of it is by a
key since revoked; but a checkpoint said alike by two devices counted as both's, and was a revoked key's only if
*every* device saying it was revoked. So a revoked device's branch stopped losing once any other device, a member's
say, said the same checkpoints beside it.

## What is decided

1. **A checkpoint names the signing key it is said with, and carries that key's signature** of it
   (`kuraa-checkpoint`, the workspace and the checkpoint's ID; `signer`, `proof`), under its device's as any
   record. One naming a key that did not sign it is no record. Its makers are those keys, whatever any device says
   later. *Built.*
2. **A branch is a revoked key's by the keys its checkpoints count by**: those of its signing keys that were the
   owner's, cut and dropped by nothing before. A key that is no one's, or someone else's, saying the same beside it
   changes nothing. *Built.*
3. **The checkpoints from before are said again.** One naming no key is read as before, by its device's latest
   `signs`, until 0.37 (`TRANSITION`). On the owner's device, each checkpoint of the chain that no record names a
   key for is said again as it is, the same ID, signed (a carry, `checkpoints-signed`, for workspaces and for your
   settings' store; thirty at once, the rest the next time it opens). From then the chain holds whatever is said
   later. *Built.*

On this Mac's workspaces, read with this and with main: the same chains (their checkpoints, from before, read as
before).

## What it gives up

- Until the owner's device has opened a workspace with this version, its checkpoints from before can be ended as
  before. A stolen device's own checkpoints are never said again by it once it is out; another device of the
  owner's says them, where they are in the chain it reads.
- A checkpoint is still taken only from a device that is or was someone's (0903), named key or not: whose it is has
  never been the device's to say, but who may fill a store with them is step 5's question.

## Not decided

- Its protocol number: with 0931's, one bump for the plan's steps, as the owner settled there.
  *Done in [0942](0942-a-handover-is-final.md): protocol 32.*
