---
status: done
area: sync
changes: []
---
# 0744 · A workspace's health in Settings › Workspace

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0771](0771-one-whole-copy-not-warned-of.md), [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md), [0876](0876-the-invite-and-move-pages-say-less.md), [0895](0895-a-testers-fifth-round-later-reports.md), [0900](0900-a-testers-fifth-round-second-quick-batch.md), [0923](0923-health-said-plainly.md), [0924](0924-every-health-line-said-plainly.md), [0929](0929-the-policy-read-checked.md), [0962](0962-health-says-a-device-not-in-step.md), [1026](1026-the-reports-of-25-december.md), [1084](1084-changes-not-kept-said-wherever-you-are.md), [1085](1085-once-each-and-said-plainly.md), [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) and [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).
<!-- /made -->

**Status: built.** Asked by the owner (2026-12-14): *"I'd like to give workspace owners more view into the health and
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

## What is decided

The owner's answers (2026-12-14): in Settings › Workspace; for the workspace's owner and admins, for now; the thresholds
as recommended. Asked too: *"In addition to problem diagnoses, I want stats displayed so users have a better
understanding of the underpinnings of their system."* So two parts, one saying what is wrong, the other what the
workspace is made of.

1. **Two parts of Settings › Workspace** ([0722](0722-settings-in-parts-under-headings.md): parts, not a section;
   nothing moved out of the parts it is in now):
   - ***Health***, its first: how the workspace stands, before its people. Short, as it is quiet when all is well.
   - ***How it is kept***, after the slot choices, before *Send a copy*: what it is made of, layer by layer. Longer, so
     not where it would push People down.
2. **For the workspace's owner and admins, for now**: those who can do something about what Health says; anyone's where
   there is no policy yet (everyone has the same say) or it does not sync; no one's on a device removed. What may be
   done about a line stays where it is, for whoever may do it.
3. **Read as the section opens, never kept**, as 0742's disk use is: one new call, `GET /api/health` (the workspace's,
   refused to anyone else), for what the client cannot read already. Nothing is logged, watched or notified: the sync
   light stays what warns.

### Health: what is wrong

4. **Quiet when all is well**: one line, as the sync icon says nothing when there is nothing to say
   ([0279](0279-the-sync-icon-only-when-it-has-something-to-say.md)): *All well · 4 of 5 devices connected · all changes
   to who is in it settled · 1,840 versions.*
5. **A line for each thing wrong**, the failing (red) first, then the delayed (yellow), as the sync light's lines; a line
   People tells in full has *See People*, which brings it into view. Health gathers, it does not say twice:
   - **Started and settled**: waiting for its owner (0712); changes to who is in it not settled for an hour, as People
     counts it; stopped for good; held back (0733).
   - **Records too large** to be taken (0136); **something in People yours to decide** (0702, H5).
   - **What the sync light warns of** (syncTrouble.ts, 0666): a device on a Kuraa that does not sync with this one, a
     server behind or full, an online copy failing, no server in contact; and, where there is no server, **no device in
     contact** for long, as People says it.
   - **Records growing unusually fast**, from `/api/health`: more than three `base` records in a day (`BASES_A_DAY`: a
     workspace begins its order once, and again only when its settling stops for good, by itself at most three times
     an hour, 0733), *failing*; or at least 50 records in a day (`FAST_FLOOR`: people joining a new workspace make a few
     dozen) and more than in the seven days before, *delayed*.
   - **Records in the order more than once**, from `/api/health`: the same record (its signature, `recordKey`) where it
     fell before. Said as *a fault in Kuraa, not anything you did*, worth reporting.

   Left out, once built: devices merely away are not wrong (0377: off is not trouble, unless a server); changes that
   did not count are not either (a race lost stays listed for good), so they are counted under *How it is kept*;
   removals waiting on someone's confirmation are not, as who must still confirm is not known to the page.

### How it is kept: what it is made of

6. **A row for each layer Kuraa keeps a workspace in**, in the order they build on each other: its name, its numbers,
   and one plain sentence saying what that layer is. What runs long is folded under a line saying what is in it, so the part
   stays within a window's height, with no headings stacked inside it:
   - **Files**: *the workspace's folder, as you see it on the disk.* Documents, pictures, PDFs, data files and others,
     counted, and their size in all (hidden files, a name beginning with a dot, left out); folded: the five largest.
   - **History**: *every version of every file, kept beside the folder, so nothing saved is lost.* How many versions,
     since when, how many in the last week; folded: how many by each person (versions joining work from different
     devices counted in all, not by person). Its size on the disk stays in Settings › Host (0742), the host's owner's,
     as a workspace's routes do not know who that is.
   - **Records**: *signed statements of who is in the workspace, which devices are theirs and what each may do, kept by
     every device and put in one order everyone agrees on.* How many, and how many of the order's settled; when the
     order began, and how often it has begun again; folded: by kind, in words, each with how many are here, in the order
     and from the last week.
   - **People and permissions**: *who is in it, and the rules that say what they may change and read.* People (and how
     many admins besides the owner), their devices, the servers; groups, rules, files or folders read by only some; and
     changes that did not count, as another came first.
   - **Sync**: *how changes travel: from device to device directly, and to any server or online copy.* How many devices
     are connected now and how (on this network, over the internet, through another device); this computer's network
     (0053); each online copy and when it last took changes. Folded: **the releases the devices run, side by side**
     (*3 devices run 0.29.1; 2 devices run 0.28.2*), then each device, its release and when it last synced.

## Steps

1. The host's `GET /api/health` (health.ts), for the owner and admins: records by kind, held and in the base's order,
   the last day's and the week before's, those in the order again, when the order began and how often it began again;
   the history's versions, since when, the last week's, by person; the folder's files by kind and the largest. *Built*,
   with a unit test.
2. The *Health* part (WorkspaceHealth.vue, its lines in workspaceHealth.ts). *Built*, with a unit test.
3. The *How it is kept* part (WorkspaceKept.vue); the wiki's [Using Kuraa](../wiki/Using-Kuraa.md) told of both. *Built*.

## Not decided

- Whether the thresholds hold: three `base` records a day, and 50 records a day more than the week before, are a start,
  to be set again once the owner's workspaces have been counted.

## Later

- Health and *How it is kept* for everyone in the workspace, not its owner and admins alone.
  *Decided against by the owner (2026-12-30): they can do nothing about most of it.*
  *Partly built in [1084](1084-changes-not-kept-said-wherever-you-are.md); left: the rest of Health, and Statistics,
  for everyone.*
- Removals waiting on someone's confirmation, said in Health, once the page knows who must still confirm.
  *Settled by [1013](1013-one-log-read-from-the-top.md): a removal waits for the primary device alone, and Health
  says so.*
- How much each device has sent and taken while syncing: nothing counts it now. *Done in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
- The sync light warning of records growing unusually fast, as it warns of a sync failing.
- Which files make a large history large, and a way to make it smaller (0742's *Later*).
  *Done in [0756](0756-past-versions-of-large-files-fetched-when-opened.md) and [1147](1147-ten-more-open-questions-tiff-components-and-looking.md), which says
  which files they are.*
- The same for each workspace a server holds, in the server's settings, for its owner
  ([0638](0638-a-servers-settings-from-the-app.md)).
  *Partly built in [0638](0638-a-servers-settings-from-the-app.md); left: its records, history and Health's lines.*
