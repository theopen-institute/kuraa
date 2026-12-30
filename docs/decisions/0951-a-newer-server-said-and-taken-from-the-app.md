---
status: done
area: servers
changes: [0052, 0638, 0947]
---
# 0951 · A newer server said, and taken, from the app

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

> Builds [0052](0052-the-server-updates-itself.md)'s item left for later (*saying in the app that a newer server is
> available, for servers not run with `--auto-update`*), and adds to [0638](0638-a-servers-settings-from-the-app.md)'s
> server view an update and a restart for its owner at any time, not only with settings waiting
> ([0947](0947-a-servers-settings-saved-as-changed.md)'s banner).

**Status: asked for by the owner (2026-12-20)**: *"do the newer server notice in the app next, and people should have the
ability to update and restart servers they own from the server panel"*. Built.

## Why

A server run without `--auto-update` (by choice, or installed before it was the default) stayed on its release until
someone ran `kuraa update` on it and restarted it, and nothing in the app said a newer one was out: the first sign was
0293's warning that an update would leave it behind, or devices no longer syncing with it. Its owner could restart it
from the app only while a setting waited for a restart.

## Decision

1. **The server looks, whether or not it updates itself.** An installed release (`kuraa install`) that knows where its
   releases are asks for the latest a minute after starting and every six hours, as `--auto-update` does
   (`watchReleases`, selfupdate.ts). A release newer than the one it runs is said to its owner and admins, unless it
   did not start here before (the launcher went back from it), or is already in place for its next start. Run from
   the repository, it says nothing: it is updated by `git pull`.
2. **Said where its people look.** With its people (the answer every status check asks for), as `newer`: on its row in
   Your servers, *update available* beside its release. In its view, under **How it stands**: *Kuraa 0.36.0 is
   available.*; a release put in place and not yet run: *Kuraa 0.36.0 is ready. It takes effect when the server
   restarts.* Not in the window's sign (0514): a server kept on one version on purpose would wait there for good.
3. **Update… for its owner** (a new request, `update`; the hub's `POST /hub/api/servers/:key/update`): the server
   downloads the latest, checks it as `--auto-update` does (signed with the release key, the archive its version, for
   this platform, a Node it can run), puts it in place, answers, and restarts to it where a service starts it again,
   as Restart… does (after a workspace being joined, an hour at most). The banner at the top of the view says
   *Downloading Kuraa 0.36.0…*, then *Restarting…*, until the server says it started since; then *Shelf runs Kuraa
   0.36.0.* where Update… was pressed, and its row shows the new release. Started by hand: in place, said ready, to be
   restarted where it runs. A server built without the release key refuses, with why, as `--auto-update` does: an
   archive matching GitHub's checksum alone is not taken from afar. Its owner's alone, as a device of theirs (as
   Restart…), not their identity: it changes no setting, and takes only what the release key signed.
4. **Restart… at any time** for its owner, under How it stands, where a service runs it; the banner's stays while
   settings wait for it, and this one is not shown beside it then.

## Considered

- **The app comparing the server's release with its own.** It needs nothing from the server, so it would say it of
  older servers too; but the desktop app may be ahead of the latest published release (a candidate) or behind it, and
  a browser's page knows no release. The server asks GitHub as it would to update.
- **Update… for admins too.** Restarting is the owner's (0638); updating restarts it.

## Later

- Servers from before this say nothing newer: they need this release, by hand or by updating themselves, first.
  *Known limit.*
- Release notes beside *update available*, as the desktop app's update shows them (0143).
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*
