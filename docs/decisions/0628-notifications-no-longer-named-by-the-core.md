---
status: done
area: components
---
# 0628 · Notifications no longer named by the core

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1113](1113-notifications-kept-by-the-core-said-by-a-component.md).
<!-- /made -->

> Answers [0613](0613-what-the-core-review-of-10-december-found.md) §4.3 ("Notifications: the core no longer names the
> `notifications` feature"), by [0418](0418-the-core-the-shell-and-surfaces.md)'s line between fundamentals and built-in
> elements and its three kinds of hook (§2). Moves what [0391](0391-the-platform-for-the-host.md) step 1 built into the
> System notifications component; keeps [0417](0417-feature-5-shell-and-surfaces.md) §10's device features and
> [0427](0427-run-kits-kinds-become-brokers-points.md) §6's rule that a device's feature's host half only contributes.

**Status: accepted; built.**

## What it was

The one place core behaviour turned on a named component: feature-kit's `NOTIFICATIONS_FEATURE = 'notifications'`. The
hub's `Notices` (host `notices.ts`) dropped a notice where that component was off on the device, or the person had
turned the notice's kind off in its settings (`features.notifications`), built the system's notification, and showed it
through the platform's `notify` or sent it to the workspace's pages under the component's id. The hub's `SyncWatch` and
its sync-trouble clock decided when trouble had lasted long enough to tell and what it said; the host decided which
renders and runs were long enough to tell (30 s) and what their notices said. So what the person hears of was the core's
to decide, for a component that only drew its switches.

## What it is now

**An event hook of the core's, a contribution point: host-kit's `NOTICES`, `kuraa.notices` 1.0** (host-kit's table;
the host-kit release that carries it takes its next minor). The hub tells its listeners three events (`NoticeEvent`):

- `said`: a notice said, by a feature (`ctx.notice`, of the workspace its part is for, or of none) or by the device's
  app (an update ready, of none: `hub.notice`);
- `done`: a render or run of this device's that ended, whatever it took (`what`, `path`, `ok`, `ms`, a render's
  `format`);
- `sync`: on the hub's clock (as before: ten minutes, half-hourly while saving battery, not offline), every open
  workspace with what keeps it from syncing now (`troubleOf`, the core's fact, as the page's light reads it: 0418 §6,
  data before display), or null.

With each, `NoticeWays`: whose the hub is (`person`, 0479), the listener's own settings for the person (read as asked),
the device's `notify` where its app offers one (null where it has none), its own page parts of a workspace
(`tellPages`, under the listener's feature id), and the log. host-kit says the notification's shape again
(`ShownNotification`, platform-kit's `SystemNotification`), as host-kit takes nothing of the platform's (0434).

**The hub reads the listeners as it reads the code points** (0427 §6): from the definitions of the features it is
given (`defineHost({ contributes })`), each where it is in use on the device (a device's as switched there), never on a
server. A listener whose manifest does not name `kuraa.notices`, or does not say `"may": ["notify"]`, is passed over
and logged. Where none is in use, the hub does not look at sync at all.

**System notifications decides** (`packages/notifications/src/index.ts`, its first host half: a device's, contributing
alone, `runtimes` node and bare): none of a kind the person turned off in its settings; a render or run only after 30 s;
sync trouble once it has lasted an hour, once each time it starts (`SyncWatch`, kept for each person whose hub tells it,
a workspace not in a round forgotten); the words (its `strings.ts`); the tag, what a click opens and whose; then the
device's `notify`, else its page parts, which show it as before (`toldOf`).

**The core keeps** the platform's `notify` (platform-kit), the facts (a notice said, a render or run ended, sync
trouble as `troubleOf` reads it) and the clock that looks. It names no component.

## What the person sees

Nothing changes: the same notices, of the same kinds, on the same devices, said in the same words, and none while the
component is off for the device or on a server. Two things follow from the move without being seen: what a page is told
is now under whichever feature listens (System notifications' id, as before), and a workspace closed is forgotten by the
sync watch as soon as a round no longer lists it (before, only where the hub still listed it).

## Versions

- **feature-kit 7.0.0**: `NOTIFICATIONS_FEATURE` removed (a run-time export gone, a major by hand; told, not refused, by
  `pnpm compat`: feature-kit is not published yet). `noticeKindOn`, `noticeOf`, `NOTICE_KINDS` and `Notice` stay.
- **host-kit**: `kuraa.notices` 1.0 (`NOTICES`, `NoticeEvent`, `NoticeWays`, `NoticeListener`, `ShownNotification`,
  `SyncTrouble`); `BaseContext.notice`'s words say who hears it. Its next minor at release (`kit-versions.mjs`).
- **System notifications' manifest**: its host half; `uses` `kuraa.notices` 1.0; `"may": ["notify"]`.
- `HostOptions.notice` takes the workspace's events (`said`, `done`), the hub adding which workspace.
