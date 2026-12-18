---
status: in progress
area: sync
changes: [0741, 0562]
---
# 0916 · The other workspaces shown ready as they open, and opened one at a time

> Changes [0741](0741-the-workspace-shown-opened-first.md), whose hub opened the others all at once after the one shown,
> and [0562](0562-a-workspace-not-ready-greyed-with-a-sync-icon.md), whose workspaces' menu greyed one still opening.

**Status: built; not yet measured on the phone.** Asked by the owner (2026-12-19), of Kuraa on the iPhone: at each launch
the workspaces other than the one on screen were shown as still loading for about five seconds, and the owner wondered
whether they were properly on the phone. They were.

## Where it stood

The phone's host log, at each launch: the hub opened the shown workspace first (0741), in about 1.5 s, then the other
three all at once, each in about 3.6 s. Most of that was starting to sync: reading the workspace's policy (about 1 s, in
parts), saying whose this device is (0.7 s), looking the workspace up (0.5 s). Alone, each took about 1 s; together they
shared the phone's one JavaScript thread. So all three were ready about 5.4 s after launch, and none sooner, and the
workspaces' menu greyed each, with a turning sync icon, until then.

## What is decided

1. **A workspace merely opening is not shown as loading.** The workspaces' menu draws it as it draws one open: its name,
   as the list keeps it, neither greyed nor marked. Chosen before it has opened, it says so in its place ("Opening…"),
   as a pane does while it waits, and its file list and documents come as soon as it answers what is read from disk
   (0741's second step). A copy still coming here (0376, 0846) is greyed as before, with its step, as it is not here yet.
2. **The other workspaces open one at a time, in the list's order**, after the one shown (`openingTurns.ts`): each once
   the one before it has opened, or three seconds after that one began, so a slow one (a cloud service's folder) holds
   the next up by three seconds at most, as 0103 wants. One a page asks to show (its own file list, `?shown=1`, asked as
   it switches to it) is given its turn at once, whatever its place. A hub closing gives every turn at once, each then
   stopping where it begins.
3. **A request held for a workspace opening is answered as soon as it can be:** what is read from disk (0741's GETs)
   as soon as its host answers early, not only once it has opened, so a workspace chosen before its turn had come shows
   its files once its host has begun, not once it has opened.

For every device, a computer's hub too, as a phone is not a special case: on a computer each opens in a fraction of a
second, and in turn they are all open as soon.

### Unlike 0726

[0726](0726-workspaces-opened-in-turn.md) opened the workspaces in turn and was withdrawn the same day: in turn, the
others opened later, as five workspaces together then took little longer than one. It came before
[0739](0739-libgit2-on-a-few-workers.md), when every workspace's git calls waited on one libgit2 thread, so opening them
together cost little more than one at a time; and each waited for the one before it at most half a second from when
that one began, so it was never quite one at a time. Since 0739 the start is the host's own thread's work: together each
takes as long as all three, in turn about a second each, so the first is ready about 2.5 s after launch, the last about
4.5 s, from 5.4 s for all of them.

## Steps

1. The menu draws one opening as ready. *Built.*
2. The others opened in turn; one asked to show given its turn; held reads answered once its host answers early. *Built.*
3. Measured on the owner's iPhone, from a fresh launch's host log: when each other workspace's `open:` line comes, and
   the steps' times while they open (`… took N ms in all`), against 2026-12-19's (shown 1.5 s, others 5.4 s).

## Not decided

- Whether the list's order is the right one for the others, or the order the page arranges them in (0880), which the
  hub does not know.

## Later

- Your settings' workspace (0205) still opens beside the shown one, as it did: to see in the measure whether it should
  take a turn too.
