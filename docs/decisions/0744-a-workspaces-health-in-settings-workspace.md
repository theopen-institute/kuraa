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

The owner's answers (2026-12-14): in Settings › Workspace; for the workspace's owner and admins, for now. Asked too:
*"In addition to problem diagnoses, I want stats displayed so users have a better understanding of the underpinnings
of their system."* So two parts, one saying what is wrong, the other what the workspace is made of.

1. **Two parts of Settings › Workspace** ([0722](0722-settings-in-parts-under-headings.md): parts, not a section;
   nothing moved out of the parts it is in now):
   - ***Health***, its first: how the workspace stands, before its people. Short, as it is quiet when all is well.
   - ***How it is kept***, after the slot choices, before *Send a copy*: what it is made of, layer by layer. Longer, so
     not where it would push People down.
2. **For the workspace's owner and admins, for now**: those who can do something about what Health says. What may be
   done about a line stays where it is, for whoever may do it: Found again…, a device removed, a clash made again.
   Opening it to everyone in the workspace is for later (the facts are theirs already: each device holds the records
   and the history).
3. **Read as the section opens, never kept**, as 0742's disk use is: one new call, `GET /api/health` (the workspace's,
   not the hub's, owner and admins alone), for what the client cannot read already. Nothing is logged, watched or
   notified: the sync light stays what warns.

### Health: what is wrong

4. **Quiet when all is well**: one line, as the sync icon says nothing when there is nothing to say
   ([0279](0279-the-sync-icon-only-when-it-has-something-to-say.md)). For example: *All well · 4 of 5 devices up to
   date · all changes to who is in it settled.*
5. **A line for each thing wrong**, in words, each going to where it is told in full (a device's row, Clashes, a
   removal's view): Health gathers, it does not say twice. From facts the client already reads (`peers`, `rules`, the
   online copies), except where said:
   - **Started and settled**: waiting for its owner; changes to who is in it not settled since a time, stopped for good,
     or held back (0733).
   - **Devices**: each behind for longer than People already counts as long (ten minutes, `LONG_BEHIND_MS`); each on a
     Kuraa that does not sync with this one.
   - **Servers**: not holding your latest work, low on space, not fetched lately.
   - **Online copies**: failing, with their first line.
   - **Changes that did not count**: how many, lately.
   - **Removals** waiting on someone's confirmation; **records too large** to be taken; **no contact** since a time.
   - **Records growing unusually fast** (new, from `/api/health`): more `base` records in a day than a workspace makes
     when something has gone wrong and it begins its order again (0733 lets it do so at most three times an hour, so
     more than a few a day means it is doing so over and over); or more records of any kind in a day than in the whole
     week before. Either is a fault to look into, as records are kept for good and carried to every device.
   - **Records said again** (new, from `/api/health`): records in the base's order that say what an earlier record by
     the same device said, but for when it was made. The line says *a fault in Kuraa, not anything you did*, worth
     reporting.

### How it is kept: what it is made of

6. **A block for each layer Kuraa keeps a workspace in**, in the order they build on each other, each opening with one
   plain sentence saying what that layer is, then its numbers, each with a HelpTip saying what it counts. What runs
   long (a list by person, by kind) is folded under the line that sums it, so the part stays within a window's height.
   - **Files**: *the workspace's folder, as you see it on the disk.* How many documents, how many other files (pictures,
     PDFs, data), their size; folded: the five largest.
   - **History**: *every version of every file, kept beside the folder, so nothing saved is lost.* How many versions,
     since when, how many in the last week; folded: how many by each person. Its size, for the host's owner alone (as
     in 0742).
   - **Records**: *signed statements of who is in the workspace, which devices are theirs, and what each may do, kept
     by every device and put in one order everyone agrees on.* How many, and how many of them settled; when the order
     began, and how often it has begun again; folded: by kind, in words (*devices said to be someone's*, *changes to
     people and permissions*, *the order's own records*, *invite links*, *keys made anew after a removal*), each with how
     many this device holds and how many came in the last week.
   - **People and permissions**: *who is in it, and the rules that say what they may change and read.* How many people
     (owner, admins, members), their devices, the servers; how many groups, rules and private files.
   - **Sync**: *how changes travel: from device to device directly, and to any server or online copy.* How many devices
     are connected now and how (on the same network, over the internet, through a relay); this computer's network as it
     finds it (0053); each online copy and when it last took changes. Folded: each device and when it last synced, and
     **the releases they run**, side by side (*3 devices run 0.29, 2 run 0.28*): who will stop syncing at the next
     break, before it comes.

## Steps

1. The host's `GET /api/health`, for the owner and admins: records by kind, held and in the base's order, the last
   day's and week's, those said again, when the order began and how often it has begun again; the history's versions,
   since when, the last week's, by person; the folder's files by kind and the largest; bytes for the host's owner. A
   unit test on made records and a made history.
2. The *Health* part: the summary, a line for each thing wrong.
3. The *How it is kept* part: the five blocks, their sentences and folds; the wiki's
   [Working together](../wiki/Working-together.md) told of both.

## Not decided

- How fast is *unusually fast*: the numbers in 5 are a start (more than a few `base` records a day; a day with more
  records than the week before), to be set once the owner's workspaces have been counted.

## Later

- Health and *How it is kept* for everyone in the workspace, not its owner and admins alone.
- How much each device has sent and taken while syncing: nothing counts it now.
- The sync light warning of records growing unusually fast, as it warns of a sync failing.
- Which files make a large history large, and a way to make it smaller (0742's *Later*).
- The same for each workspace a server holds, in the server's settings, for its owner
  ([0638](0638-a-servers-settings-from-the-app.md)).
