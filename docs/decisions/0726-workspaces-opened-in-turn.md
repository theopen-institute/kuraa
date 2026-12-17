---
status: withdrawn
area: servers
---
# 0726 · Workspaces opened in turn, the one asked for first

Would have changed [0103](0103-workspaces-out-of-cloud-folders.md), whose hub opens every workspace at once as it starts, so
that one slow to open kept no one from the others.

**Status: withdrawn,** built and measured on the owner's iPhone the same day, then taken out: it did not open the
workspace on screen any sooner, and opened the others later. The step times (`slowSteps.ts`, below) are kept. Asked
for by the owner (2026-12-13): Kuraa on the iPhone took 3–4 s to start.

## Why it was withdrawn

Three launches of it on the owner's iPhone, from the app starting, against one before it:

| | before | in turn |
|---|---|---|
| the host's code running | 0.65 s | 0.7–0.8 s |
| the workspace on screen open | 2.4 s | 2.5–2.7 s |
| the page's first answers | 4.15 s | 4.2–4.8 s |
| every workspace open | 2.4 s | 4.9 s |

A workspace opening alone took about 1.1 s, so the five had not mostly been waiting on each other: opened together they
took little longer than one. Opened in turn, the others only began syncing later. The hub opens them all at once
again, as 0103 has it. What a start's time goes to, as the step times now say, is each workspace's own work (starting
to sync: reading the workspace's policy 0.4–0.95 s, looking it up 0.2–0.6 s, saying whose the device is 0.15–0.4 s),
and the page's first requests after it.

## What was slow

A launch on the owner's iPhone, timed from the app starting: 0.65 s until the host's code ran; 1.75 s opening the
hub's five workspaces (four, and your settings), each in about 1.6 s, all ending within a tenth of a second of each
other; then about 1.7 s for the page's first requests, answered while the workspaces' syncing began. Of each
workspace's 1.6 s, 1.1 s was starting to sync with its devices, none of whose steps waits on the network. The five
share the host's thread and libgit2's (0266), so each took as long as all of them, and the one on screen waited for
the other four.

## What changed

- **The hub opens its workspaces in turn as it starts** (`openInTurn.ts`): each once the one before it has opened (or
  could not), or half a second after that one began, whichever is sooner. One slow to open (its folder kept by a cloud
  service, its devices out of reach) holds the others up by half a second at most, not until it opens: 0103's reason
  for opening them all at once still holds.
- **One asked for opens at once**, whatever its place: a request or a socket for a workspace still waiting for its turn
  (`hub-pass.ts`, through `openingWait`) gives it its turn. The page asks for the workspace it shows as it loads, so
  that one opens first, alone.
- Every workspace is listed as opening from the start, as before, and a hub closing gives each waiting its turn at
  once (where `openNow` stops it).
- **A slow start says where its time went:** the line `… took N ms in all` lists each step of 50 ms or more
  (`slowSteps.ts`), as no one step of the 1.1 s took a second.

For every device (a computer's hub too), as a phone is not a special case.

## Not decided

- Whether a workspace is served before it starts syncing with its devices (the 1.1 s), which a document opened
  meanwhile would then join live editing without: to measure on the phone with the steps' times first.
- Two workspaces on the owner's iPhone began settling in a new base and stopped for good, again and again every second
  or two (`peers: settling begun again … stopped for good`), work that never ends while the app runs: to look into.
  *Settled by [0735](0735-not-begun-again-where-the-base-counts-this-device-out.md) and
  [0737](0737-a-start-not-to-follow-let-go.md): the base loop of the same day (a device pinned to a fresh start its
  records do not follow), held by [0733](0733-begun-again-by-itself-not-on-and-on.md)'s limit; the phone's log has had
  none since 2026-12-13.*
