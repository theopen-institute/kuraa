---
status: done
area: sync
changes: [0073, 0756, 0803]
---
# 0829 · Carrying apart from past versions

**Status: decided by the owner (2026-12-15); built.** Told that a device keeping past versions *fetched when opened*
(experimental, 0803) carried nothing for others in a sealed workspace, the owner asked: *"Wait, I thought "fetch when
opened" was just for histories. It also applies to carriers?"*, and, offered to keep them tied or to separate them,
chose: *"Option 2, separate them."*

## Why

0073 (*Decided* 16) made carrying follow a device's mode: a device of full history a whole copy of the workspace, in
plain of what it reads and sealed of what it does not; a device of current content keeping only what it needs, and
carrying nothing for others. 0756 then gave that mode as a setting about past versions of large files, and 0803 made its
second choice experimental. So a setting that says, in words, which earlier versions of PDFs and pictures this device
keeps also decided, unsaid, whether it held its colleagues' sealed spaces for them. A person who chose to save room
took away, without knowing it, what a colleague's recovery (0828) or a reader's catch-up through that device needed.

The two cannot be one setting anyway. What a device carries it cannot open: a sealed block holds versions it cannot
tell apart, so it could never let go of the past versions within it as it lets go of its own. A device of current
content could only carry everything or nothing; and nothing is a loss to others the setting never names.

## Decided

1. **Every device of a sealed workspace carries**, a person's as a server's: every log of the spaces its person does not
   read, and the lockboxes of their epochs, whole, as 0073 step 6 says of a device of full history. Whatever it keeps
   of its own past versions.
2. ***Fetched when opened* is about this device's own past versions alone**: of what it reads, it lets go of earlier
   versions of large files a whole copy has shown it holds, as 0756 says. It lets go of nothing it carries. The
   setting's words say so (*Either way, in a sealed workspace it carries, sealed and whole, what others read*).
3. **What it costs**: a device of current content in a sealed workspace holds the sealed spaces it does not read whole,
   bounded as any carrier's are (20 GiB of one signer's logs: 0073 step 4). Its own past versions it still lets go of.
   A carrier that let go of its own may still be the whole copy another relies on for what it carries, as a server is.

## Steps

1. **Carrying no longer asks the mode**: `carriesForOthers` (SealedPacks) and `carries` (SpaceKeyring) are any device
   of a sealed workspace, not one of full history (nodeHistory.ts). A device that carried nothing because of its mode
   begins to on its next round. *Built.*
2. **The setting's hint and the wiki** (*Using Kuraa*) say it. *Built.*

## Not decided

- Whether a person may still choose that a device carry nothing for others (a phone short of room), as a setting of its
  own, named for what it does, and shown to the workspace's owner in Health as a device that carries nothing.
