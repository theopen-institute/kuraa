---
status: done
area: components
---
# 0319 · Device data: each device's own, shared, for any component

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0934](0934-device-data-signed-again-after-a-key-change.md) and [0978](0978-whose-device-on-a-shelf.md).
<!-- /made -->

> Follows [0316](0316-the-link-bubble-the-links-components.md): the second review of the core (3 December 2026, kept
> outside the repository), its section 2, and the run outputs it found the core's. Generalises
> [0058](0058-shared-outputs.md) (run outputs shared between devices) and [0062](0062-outputs-as-they-happen.md) (as
> they happen); keeps [0066](0066-permissions-without-a-centre.md)'s rule that what goes to every device holds nothing of a space's.

**Status: built.** The owner, asked how run outputs should leave the core: *"Do 1"*: a general service of each device's
own data in the core, for any component, and run outputs on it, the code component's.

## Why

Sharing run outputs was the core's alone: a ref of each device's own (`refs/kuraa/outputs/<device>`), signed, fetched
beside the branches, the newest of each taken, and a channel of the link for what happens meanwhile. What it does with
them (which runs, their plots, clearing) is the code component's business; how a device's own data reaches the others,
checked, is not, and other components want it too (where a device's reMarkable is, a voice's state, what a device is
doing). So the second half stays in the core, for any component, and the first leaves it.

## Device data, the core's

Each component may keep a **shelf** (named by its id) of each device's data. On each device, the device's own is a ref,
`refs/kuraa/data/<shelf>/<device key>`: no parent (each publish replaces the last), signed with the device's signing key,
dated after the last it published. Devices fetch each other's (`+refs/kuraa/data/*:refs/kuraa/fetched/<remote>/*`, in a
queue of its own beside the branches'), and of each member's take the newest they hear of, from it or passed on by
another, if that member signed it and it holds no more than the shelf allows (64 MiB at the most). A device no longer
a member: its data goes, on every shelf. Hellos and `refs` messages say what a device has (`data`:
`"<shelf>/<device key>"` → commit); the link's `kuraa/data/1` channel carries a shelf's messages as they happen (8 MiB
at the most), to the devices with a document open or to every one, the link proving which device sent it.

The core judges signatures, dates, sizes and membership, moves the refs and announces them; what the files say is the
component's. While a workspace is not synced, a shelf publishes nothing and has no one else's; when syncing starts, the
component is told (`onReady`).

## What the contracts gain (unreleased)

- **`HostFeature.deviceData: { maxBytes }`** and **`FeatureContext.deviceData`** (feature 4.3): the shelf, a
  `DeviceDataShelf`: `publish(files)`, `mine()`, `others()`, `read(oids)`, `members()`, told `onTaken`, `onGone`,
  `onReady`; messages `send(message, path)`, `sendTo(device, message)`, told `onMessage`, `onOpened` (a device opening a
  document here), `onDisconnected`. A feature's listeners are stopped as it closes.
- **The core's `runs` service** (run 3.1, `RUNS_SERVICE`, `uses: ['runs']`): this device's runs (`cached`, `pending`,
  `forget`, told `onRun`, `onCacheChanged`), `changed` to tell those with a document open, and `share(SharedRuns)`:
  what a component shares shown with this device's own, cleared with them. `RunRecord` and its parts (`ChunkRef`,
  `RunState`, `RunStep`, `RunBasis`, `MadeFrom`) and `checkMadeFrom` are run-kit's now; the session's model passes them
  on.

## Run outputs, the code component's

`@kuraa/code`'s host half (`outputs.ts`, moved from the core) publishes on its `code` shelf what it published before
(`runs/…`, `images/…`, `hidden.json`), sends runs as they happen on it, and keeps the runs cleared here in its store
(`outputs-hidden`) where they were a file of the host's. The core's `runsOf`, `pendingOf` and `clearRuns` ask what it
shares. With the code component off, runs are this device's alone.

## What it costs

Devices of an older Kuraa and of this one no longer see each other's outputs (other refs, another hello field, another
channel) until both are updated; nothing else between them changes, and no protocol bump is needed. A device's old
`refs/kuraa/outputs/*` are deleted as syncing starts; those fetched from others go with the next fetch (`--prune`).
