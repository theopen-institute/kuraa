---
status: done
area: apps
changes: [0917, 0373]
---
# 0986 · The start's other work after the first screen is answered

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).
<!-- /made -->

> Changes [0917](0917-the-other-workspaces-ready-as-they-open.md), whose other workspaces opened as soon as the one
> shown had, and [0373](0373-files-changed-outside-committed.md), whose look for what changed outside the app
> while it was not running came two seconds after each workspace opened. Goes on from
> [0981](0981-a-start-timed-and-the-iphones-host-started-first.md)'s *Later* (the work beside the first screen held
> back) and [0985](0985-a-lost-device-looked-for-in-a-moment.md)'s (what holds the host's thread on a phone while it
> syncs).

**Status: asked for by the owner (2026-12-21), for the iPhone's start and its slowness while it syncs; built, tried
by tests on a Mac; not yet on an iPhone.**

## What the iPhone's log showed

The owner's iPhone's `host.log` (0.36, read from the device on 2026-12-21), with 0981's lines:

- **Every burst of slow requests was a start.** From 18 to 20 December the first screen's requests (the details, the
  shapes, the outside links, the voices, the devices) took 9–21 s in bursts; each burst came as the app started, none
  while it only synced. Bringing another device's branch in held its own workspace's queue (up to 12 s), the others
  not.
- **On 0.36, the first screen's requests take 1–2.4 s**, the editor ready 2.4–2.8 s after the app began; and the rest
  of the first screen (the details, shapes, outside links, voices) is answered 0.5–2 s after that.
- **Meanwhile the five other workspaces open**, all at once, as soon as the one shown has: each 3–3.6 s on the host's
  one thread (holding its folder, taking away what a run before left, reading its spaces, saying whose this device
  is, reading the policy). One start in five, they and the shown workspace's own work took 6.9 s from a request.
- **And each workspace looks for what changed outside the app** two seconds after it opens: a `git status` of the
  whole workspace and every file of its spaces hashed, which held each workspace's queue for 1.5–5.3 s, five at once.

## What is decided

1. **The page says when its first screen is answered.** It tells its host how its start went (0981) once its editor is
   ready and nothing it asked is on its way for a moment (none of the page's questions under way, 150 ms), or 5 s
   after the editor was ready, whichever is sooner; with a step of its own in the log, *all it asked answered*.
2. **The other workspaces open once the one shown has, and once its page's first screen is answered**: at most 6 s
   after the one shown opened, where a page has asked for it; 1.5 s where none has (an app woken by the system, a hub
   with no page), the 6 s from when one does. A workspace a page asks to show opens at once, as before (0917).
3. **The start's look for what changed outside the app waits for it too, one workspace at a time**, in the order they
   opened: each workspace's queue held by its own look alone, not all of them by all at once. A look that fails holds
   none of the others up. Not a server's (it has no page), nor a host on its own, which look as before; and not your
   settings' workspace, which the hub does not open as the others.
4. **Changes made outside the app while it runs** are committed as before, two seconds after they settle.

## Not decided

- Whether your settings' workspace's start (its look outside the app, its signing again of what is sealed in it, up to
  10 s of its queue on the phone) waits for the first screen as well; the page reads your settings for its first
  screen.
  *Settled by [1094](1094-the-last-screen-shown-as-the-app-starts.md): tried, for little, and the page waits for them
  since [1090](1090-settings-asked-for-as-they-open.md).*

## Later

- Tried on an iPhone: the first screen's requests and the other workspaces' readiness, by 0981's lines and the new
  step.
- What each workspace's opening reads and checks again at every start (saying whose this device is, the policy's
  records): 0981's *Later*.
  *Settled: said in [0981](0981-a-start-timed-and-the-iphones-host-started-first.md) too, and kept there.*
- The look outside the app made cheaper: a whole workspace's status and its spaces' files hashed at every start, where
  the index's times would say most are as they were. *Done in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
