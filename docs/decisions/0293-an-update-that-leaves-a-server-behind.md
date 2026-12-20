---
status: done
area: apps
---
# 0293 · The app warns before an update that leaves a server behind

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0937](0937-a-testers-seventh-round.md) and [0953](0953-a-testers-reports-of-20-december.md).
<!-- /made -->

Follows [0284](0284-a-server-takes-every-release.md) (a server that updates itself takes every release), from the
other side: the desktop app, before it updates itself ([0051](0051-the-app-updates-itself.md),
[0127](0127-a-tauri-shell.md), [0145](0145-code-only-updates.md)).

**Status: built.** Since 0284, servers go first: one with `--auto-update` takes each release as it comes out, and
at once when a device that no longer syncs with it runs a newer kuraa. Devices follow. But some servers do not
follow: a server run without `--auto-update`, which 0284 says is how one is kept on one version, and a server on
0.16 to 0.20, which holds every release with another protocol until it is updated by hand. The app updated itself
past them anyway, quietly, when it quit, and then no longer synced with them. Nothing had said it would.

The owner's rule: the app does not update quietly past a server it syncs with. It warns, and the person chooses.
It never blocks: **Update Anyway** is always there, and after a week the update goes ahead as before.

## Considered

- **Each device holding its own update until its servers move.** That is 0112's hold moved from the server to the
  device, and it went wrong the same way: one server nobody updates would keep a device off every release, its
  fixes too, for good. Not taken: a warning, with an end.
- **Counting other people's computers too.** They update themselves, and they never all move together: that was
  the guess 0284 took out. Only servers count, as they are the ones that stay behind.
- **Warning only after the update.** The app already says *older Kuraa* beside a server it no longer syncs with
  (0155). By then it is too late to choose.

## What changed

- **A release says the protocols it speaks.** `updater-manifest.mjs` writes `protocol` and `minProtocol` into
  `latest.json`, from `link.ts`, as `build-server.mjs` writes them beside a server's release (0264). The app reads
  them before downloading anything: code alone (0145) is in place as soon as it is downloaded, so the choice has
  to come first.
- **A server says whether it updates itself.** A server run with `--auto-update` says `updatesItself` in its hello
  (`versions.ts`, `setUpdatesItself`), to members. The app does not warn about one that says so: it follows within
  minutes.
- **The app remembers its servers.** Each workspace's device keeps what each of the workspace's servers last said
  (its protocol, the oldest it syncs with, its release, whether it updates itself) in `.git/kuraa/hints.json`
  (`HintsStore.noteServer`), so it knows after a restart, before the server is reached again. Only from a member,
  and only a server as the workspace's records say.
- **The host says who would be left behind.** The app's host takes `leftBehind` (`{ protocol, min }`, a release's)
  and answers with each server of its workspaces that does not update itself and would not sync with that release
  (`protocolsMeet`, by the workspace's rules: 0121), by name, with its workspace and release
  (`Hub.serversLeftBehind`, `PeerNode.serversLeftBehind`).
- **The updater asks before downloading** (`updates.rs`). Where a release would leave a server behind, it
  downloads nothing and says so: the updates window shows *Kuraa x.y.z is out*, which servers would no longer sync
  until they are updated, and **Later** (the default, and Escape) or **Update Anyway**; the page shows the same as a
  warning notice, with **Update anyway** and the release's notes, once for each release and set of servers, not at
  every look. **Update Anyway** downloads it and goes on as before (put in place on quitting, or **Restart Now**).
  The updater asks again at each look (every four hours), so a server that has caught up lets the update go ahead
  with no word.
- **A week at most.** The first time an update is held is kept in the app's data (`update-held.json`). Seven days
  later the update goes ahead whoever it leaves behind, and the log says so. It is cleared once an update goes
  ahead.

## What it does not do

- It does not warn about another person's computer, nor a server that updates itself, nor a release from before
  this one, which says no protocols (nothing to compare: it goes ahead as before).
- It does not update the server. Where the person runs it, `kuraa-host update` (then a restart) still does that by
  hand, or `--auto-update` from then on.
- It knows only what a server last said. One never reached since this release has said nothing, and is not counted.
- It does not bring back any hold on servers: 0284 stands, and this relies on it. Were servers ever to wait for
  devices again while devices wait for servers, neither would move.
