---
status: done
area: people
changes: [0376]
---
# 0387 · Welcome to Kuraa offers your workspaces

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1140](1140-what-was-asked-or-written-last-is-kept.md).
<!-- /made -->

When the welcome signs you in from another device ([0386](0386-welcome-signs-you-in-from-another-device.md)), it
also lists the workspaces your other devices hold ([0376](0376-your-workspaces-on-all-your-computers.md)), for you to
tick the ones to copy here. Changes where 0376 offers them, not what it offers.

**Status: built.** The owner (2026-12-04): *"also offer your workspaces in the welcome after signing in"*.

## Why

A new device signed in from the welcome started with no workspace. Your workspaces were offered only in the
workspace menu, one at a time, each asked for in a dialog of its own. On a new device you usually want several of
them, and the welcome is where you are setting the device up.

## What it does

- Signed in, once your settings have arrived, the welcome shows **Your workspaces**: each workspace your other
  devices hold and this one does not, with the devices that hold it (*Novel on Ada’s MacBook and Ada’s iPhone*), and
  a box to tick.
- **None is ticked to begin with.** 0376's rule stands: nothing is copied unless you ask, and ticking is asking. So
  there is no second question for each one.
- **Start writing** closes the welcome, then copies those ticked, one after another, saying each as it is copied
  (*Copying “Novel” from Ada’s MacBook…*, then *“Novel” is on this computer now, and syncs here.*). The first
  one copied is opened. One that cannot be copied (none of your devices holding it is on) is said, and the rest are
  still copied.
- Shown only where 0376 offers them: the host keeps your settings and is this person's (`GET /hub/api/yours` answers).
  Where your settings did not arrive within the welcome's wait (0386's 10 seconds), there is no list, and the
  workspace menu still offers them, as before.

## How

- `WelcomeSignIn.vue` asks `hub.yours()` once your settings are here. The list is sealed in the same store
  (0376), so it is here when they are. The ticked ones go with the welcome's `save`.
- `copyYours` in `workspaceActions.ts` copies a list (`POST /hub/api/yours/<id>`, `Hub.openYours`). The workspace
  menu's *Open here…* asks its question and then uses it for one, so the two copy the same way.

## Tests

`app.spec.ts`, the welcome's sign-in test (0386) goes on: two workspaces offered with their devices, none ticked,
one ticked, and only that one copied and said.
