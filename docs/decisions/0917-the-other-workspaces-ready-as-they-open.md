---
status: done
area: sync
changes: [0741, 0562]
---
# 0917 · The other workspaces shown ready as they open

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0986](0986-the-starts-other-work-after-the-first-screen.md).
<!-- /made -->

> Changes [0741](0741-the-workspace-shown-opened-first.md), whose hub kept a workspace chosen before the one shown had
> opened waiting for it, and [0562](0562-a-workspace-not-ready-greyed-with-a-sync-icon.md), whose workspaces' menu
> greyed one still opening.

**Status: built, and measured on the owner's iPhone.** Asked by the owner (2026-12-19), of Kuraa on the iPhone: at each
launch the workspaces other than the one on screen were shown as still loading for about five seconds, and the owner
wondered whether they were properly on the phone. They were.

## Where it stood

The phone's host log, three launches (2026-12-18), timed from the host starting: the hub opened the shown workspace
first (0741), at 1.6–2.1 s, then the other three all at once, each in about 3.6 s, all three open at 5.4–7.2 s and
within 0.2 s of each other. Most of each one's time was starting to sync: reading the workspace's policy (about 1 s, in
parts), saying whose this device is (0.7 s), looking the workspace up (0.5 s). The workspaces' menu greyed each, with a
turning sync icon, until then.

## What is decided

1. **A workspace merely opening is not shown as loading.** The workspaces' menu draws it as it draws one open: its name,
   as the list keeps it, neither greyed nor marked. Chosen before it has opened, it says so in its place ("Opening…"),
   as a pane does while it waits. A copy still coming here (0376, 0846) is greyed as before, with its step, as it is not
   here yet.
2. **One chosen before it has opened is opened at once** (`openingTurns.ts`): one a page asks to show (its own file
   list, `?shown=1`, asked as it switches to it) no longer waits for the one shown last to open first. The others still
   wait for it, then open together, as 0741 has them.
3. **A request held for a workspace opening is answered as soon as it can be:** what is read from disk (0741's GETs)
   as soon as its host answers early, not only once it has opened, so a workspace chosen as it opens shows its files once
   its host has begun, not seconds later once it has opened.

For every device, a computer's hub too, as a phone is not a special case.

## Opened one at a time: tried and taken out

The others were first opened one at a time, in the list's order, after the one shown: each once the one before it had
opened, or three seconds after it began. Alone, a workspace had been seen to open in about a second, so the three were
to be ready at about 2.5, 3.5 and 4.5 s. On the owner's iPhone (three launches, 2026-12-18, the same workspaces):

| | all at once (before) | one at a time |
|---|---|---|
| the shown workspace open | 1.6–2.1 s | 1.5–2.0 s |
| the first of the others | 5.4–7.0 s | 4.7–5.4 s |
| the last of the others | 5.5–7.2 s | 9.1–10.5 s |
| the shown workspace's slowest page request | 7.4 s | 7.5–8.1 s |

Each took about three seconds alone, not one, so each turn ran to its limit: in the first seconds the host's one thread
is as busy with the shown workspace's page (its features' and links' first requests, 5–7.5 s each) whatever order the
others open in. The last of them, opened once the page had what it asked for, took 1.4 s. So, as with
[0726](0726-workspaces-opened-in-turn.md), the order only said who waited: the others open together again, and are
shown ready meanwhile, which is what the owner saw wrong. As built (four launches, the same phone): the shown workspace
open at 1.4–2.2 s, the others at 4.5–5.5 s.

## Later

- The shown workspace's first page requests take 5–7.5 s on the phone (`/api/features/links/ids`,
  `/api/features/details/documents`, `/api/features/shapes/shapes`, `/api/outside-links`), on a thread shared with the
  others opening: what the start's time goes to now, to look into.
  *Done in [0981](0981-a-start-timed-and-the-iphones-host-started-first.md) and [0983](0983-what-links-read-of-each-document-kept-between-starts.md): on the owner's iPhone (2026-12-20/21), 1–2.4 s, the editor ready 2.4–2.8 s after the app began.*
