---
status: done
area: people
changes: [0073]
---
# 0778 · Every workspace sealed without asking: new ones from their start, the others by their owner's device

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0799](0799-a-device-held-back-under-load.md), [0830](0830-your-servers-carry-your-settings-sealed.md), [0914](0914-a-workspace-unsealed-by-its-owners-choice.md) and [1041](1041-a-persons-key-and-three-acts.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-14); built, but for step 4, dropped: a workspace is
unsealed unless its owner chose sealed since [0914](0914-a-workspace-unsealed-by-its-owners-choice.md).**

## Why

0073 made sealing universal, not a workspace's option (*Universal, not an option*), and let it come in by a marker the
owner's device signs (*Decided*, 15), "a way of moving, not a mode kept". The marker reached the app as **Seal…** in
Settings › Workspace › Permissions (0073, step 5), asked first, and every workspace, new ones too, began unsealed. The
owner: *"If all workspaces are going to be sealed, is there a reason we want to make it a manual button click? Shouldn't
we just seal all workspaces that aren't sealed automatically, and start all new workspaces as sealed? Soon, this whole
'seal' button interface could be dropped, like a carries?"*

There is none. The button asked one thing worth asking: everyone in a sealed workspace needs 0.31 or later to keep
syncing. With 0.31 out and Kuraa in no one's use but its makers' (merit over compatibility), that is said once, here,
and no longer asked of each owner, workspace by workspace.

## Decision

1. **A workspace is sealed from its start.** The start written when a workspace is first shared (0712, `found`) says it
   is sealed (`StartState.sealed`), with no marker after it. Its owner reads only where an audience names them; *the
   owner reads everything* is theirs to turn on in Permissions, as in any sealed workspace. *Built*
   (`PolicyMaking.ensureGenesis`).
2. **One made before is sealed by its owner's device, as it opens** (a carry, 0754: `carries/workspace-sealed`, until
   0.33). Needed where the records say the workspace is founded, followed (not `waiting`, 0712) and not sealed, and this
   device's person is its owner (`Peers.maySeal`); it seals it, as **Seal…** did, and is needed no more. Readers only,
   as (1): the owner who read everything by 0110 stops reading others' private files unless they turn the rule on, and
   each file's readers agree. A member's device, a server's, or the owner's device not yet updated, leaves it as it is;
   the owner's next opening seals it. *Built.* Shown as carried in the workspace's Health (0744), and by Permissions
   saying *Sealed*. No notice of its own: what the workspace now is is said where it is looked at (0690).
3. **Seal… goes.** Its button, its question, the app's call and the host's route (`POST /api/workspace/seal`) are
   removed; Permissions says how the workspace is read, and, while one made before is not yet sealed, that it will be
   when its owner opens it. Tests seal by the host's own `Peers.seal`. *Built.*
4. **The unsealed way goes at 0.33**, with the carry (0073, *Decided* 15): every workspace is then taken as sealed,
   marker or not, and the code that judges, syncs and keeps an unsealed one is removed, with the tests that try it
   (below). That is a record of its own, written then.

## A device held back, in a sealed workspace

Founding every workspace sealed ran the whole suite sealed, and found a hole in it, there on main since 0757 for any
workspace sealed by **Seal…**: a device that let this one in by a link it did not make is held back until another
device shows it in still (0670), but only plain git held it back. Its space keys and pack logs, which in a sealed
workspace carry the workspace's own history too (0757), were said and replicated to it as to any device, so this
device's work reached it. Now neither is said nor carried to a device held back, and both are said once the hold ends
(`PeerNode.sayKeys`, `SealedPacks.say` and `carry`). *Built*, tried by 0670's own test (`peers-forks`), now sealed: it
failed every time before, and passed six times alone after, but failed once among a dozen networked files run
together, so a slower way may be left (*Not decided*).

## Tests

Most of the networked tests run on a workspace sealed from its start now, and pass so. Those that tried
an unsealed workspace's ways, still there until (4), say so: `unsealed: true` in their peer options
(`NodeOptions.unsealed`, as `spacesSealedOnly` is), which founds the workspace unsealed and keeps the carry from
sealing it. They are those of a server that reads (`servers-network`, `past-versions-network`, and the server's own:
`server`, `publish`, `server-device-copy`, `web`, `your-servers`), the owner reading everything (`spaces`, 0110, and two of the browser's `spaces.spec`, 0687 among them), and the sealing of
a workspace made unsealed (`sealed-packs`). At (4) they are written again for a sealed workspace, or
go.

## Not decided

- **0670 under load.** Whether anything else of a device held back's work reaches it in a sealed workspace when devices
  are slow: the test that failed once, above, to be run under load with the peers' log before 0.33. *Done in
  [0799](0799-a-device-held-back-under-load.md).*

- **Your settings' store.** It is founded unsealed still (`YouStore`, `unsealed`), as before: it has one reader, you,
  and no Permissions to seal it from, and servers that keep it for a browser may read it. Whether it is sealed as a
  workspace is, and how a server then serves it, is for (4)'s record. *Settled by
  [0830](0830-your-servers-carry-your-settings-sealed.md): sealed, and carried by your servers.*
