---
status: proposed
area: sync
changes: []
---
# 0744 · A workspace's health in Settings › Workspace

**Status: proposed.** Asked by the owner (2026-12-14): *"I'd like to give workspace owners more view into the health and
well being of their workspaces, too. Perhaps, for example, the workspace records indicator that we recently added to the
device panel should go here? Are there other diagnostics that would be useful?"*

## Where it stands

[0742](0742-disk-use-in-settings-host.md) put *Disk use* in Settings › Host: each workspace's folder, history and Kuraa's
records, in bytes and a count, for the host's owner. That answers a question about the computer (what is taking its
disk). Two of its counts are about the workspace instead: its records and its history's versions are the same on each of
its devices, as they sync, and how they grow says how the workspace is doing wherever it is looked at.

Most of what says how a workspace is doing is already known to the host and shown, but in many places, and most of it only
once something is badly wrong:

| What | Where it is said now |
|---|---|
| Waiting for its owner (0712), founded again (0688, 0738), this device out | The top of People |
| Changes to who is in it settled: how many of how many, since when, stopped, held back (0504, 0733) | A line in People, once it is long or stopped |
| Each device: last synced (0551), the release it runs (0155), on a Kuraa that does not sync with this one | Its row in People |
| Servers: holding your latest work, free space, last fetch (0112, 0121) | The sync light (0666) and the server's row |
| Online copies failing | The sync light |
| Changes that did not count (0504, 0078) | Rules › Clashes |
| Removals not yet confirmed by everyone (0072) | The removal's own view |
| Records no longer taken, too large (0136) | A line in People |
| No other device in contact since… | A line in People |

What no one can see without reading the files:

- **How many records the workspace has, of which kinds, and how fast they come.** The base-record loop of 2026-12-13
  ([0731](0731-a-device-on-another-log-is-not-out.md) to [0737](0737-a-start-not-to-follow-let-go.md)) made about 1,300
  `base` records in each of three workspaces before anyone knew; it was found from the logs.
- **Records that say again what was said.** In one workspace's base, 48 of 66 records were a device's `signs` made again
  with nothing in it changed. The record store keeps only the latest of what says the same, so its count hides them; the
  base's order keeps each where it fell, so it shows them.
- **Which releases the workspace's devices run, side by side**: who keeps the rest from what a newer release brings, and
  who will stop syncing at the next break, before it comes.
- **The history's versions**, for anyone but the host's owner (0742).

## What is proposed

1. **A part of Settings › Workspace, *Health***, its first: how the workspace stands, before its people. A part, not a
   section ([0722](0722-settings-in-parts-under-headings.md)); nothing moved out of the parts it is in now.
2. **Quiet when all is well**: one line, as the sync icon says nothing when there is nothing to say
   ([0279](0279-the-sync-icon-only-when-it-has-something-to-say.md)). For example: *All well · 5 devices, 4 up to date ·
   212 records, all settled · 1,840 versions.*
3. **A line for each thing wrong**, in words, each going to where it is told in full (a device's row, Clashes, a
   removal's view): Health gathers, it does not say twice. The lines, from facts the client already reads (`peers`,
   `rules`, the online copies), except where said:
   - **Started and settled**: waiting for its owner; changes to who is in it not settled since a time, stopped for good,
     or held back (0733).
   - **Devices**: how many of how many hold the latest; each behind for longer than People already counts as long (ten minutes, `LONG_BEHIND_MS`); each on a
     Kuraa that does not sync with this one; and **the releases**, where they differ: *2 devices run 0.28, the rest 0.29*,
     the devices named under it.
   - **Servers**: not holding your latest work, low on space, not fetched lately.
   - **Online copies**: failing, with their first line.
   - **Changes that did not count**: how many, lately.
   - **Removals** waiting on someone's confirmation; **records too large** to be taken; **no contact** since a time.
   - **Records** (new): see 4.
   - **History** (new): its versions; and its bytes, for the host's owner alone, as in 0742.
4. **The records, by kind**, folded under their line (*212 records · 3 lately · details*): for each kind (people's
   devices `signs`/`vouch`, the policy's changes, the base, links, secrets, removals), how many this device holds, how
   many are in the base's order, and how many came in the last day and week. Two warnings, each a line of its own above
   the fold:
   - **Coming fast**: more `base` records in a day than a base begun again by itself may make (0733: three an hour, so
     more than a handful a day is a loop or a fault), or more records of any kind in a day than in the week before it.
   - **Said again**: records in the base's order that say what an earlier record by the same maker said, but for when
     it was made. These are kept forever and synced to every device, so each says *a fault in Kuraa, not anything you
     did*, and is worth reporting.
5. **For everyone in the workspace**, as the facts are theirs already (each device holds the records and the history).
   What may be done about a line stays where it is, for whoever may do it: Found again…, a device removed, a clash made
   again.
6. **Read as the section opens, never kept**, as 0742's disk use is: one new call, `GET /api/health` (the workspace's,
   not the hub's), for what the client cannot read already (the records counted, the history's versions, its bytes
   where the host's owner asks). Nothing is logged, watched or notified: the sync light stays what warns, and Health is
   what tells you more when you look.

## Steps

1. The host's `GET /api/health`: records by kind, held and in the base's order, the last day's and week's, those said
   again; the history's versions; bytes for the host's owner. A unit test on made records and a made history.
2. The *Health* part: the summary, a line for each thing wrong, the records folded; its strings; the wiki's
   [Working together](../wiki/Working-together.md) told of it.

## Not decided

- Where the part goes: first in Settings › Workspace (recommended: how it stands, before who is in it), or after the
  slot choices, before *Send a copy*.
- Who sees it: everyone in the workspace (recommended: the facts are theirs already), or its owner and admins alone.
- How fast is *coming fast*: the numbers in 4 are a start, to be set once real workspaces have been counted.

## Later

- The sync light warning of records coming fast, as it warns of a sync failing.
- Which files make a large history large, and a way to make it smaller (0742's *Later*).
- The same health for each workspace a server holds, in the server's settings, for its owner
  ([0638](0638-a-servers-settings-from-the-app.md)).
