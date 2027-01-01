---
status: done
area: process
changes: [0205]
---
# 0582 · `pnpm dev` reads your settings

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

Changes [0205](0205-your-settings-kept-in-step.md)'s *Who keeps it* (one process a login; `pnpm dev` keeps none) and
adds to [0376](0376-your-workspaces-on-all-your-computers.md) (your workspaces offered on your other computers).

**Status: built.**

> Asked for by the owner (2026-12-09): *"why doesn't pnpm dev login see my other workspaces? I thought that was working
> now."* Then, told why: *"give pnpm dev read only access to the settings store"*.

Your workspaces on your other computers are listed in your settings' store (0376), and `pnpm dev` passed
`KURAA_YOU=off`: its host kept no store, so `/hub/api/yours` answered 404 and the workspace menu offered nothing, without
saying why. 0205 left the store to the desktop app on purpose, and the reasons stand:

- **One process a login**: the desktop app holds the store's lock, so a `pnpm dev` keeping it would wait while the app
  is open, which is nearly always.
- **A branch's code**: every worktree's `pnpm dev` (and `pnpm try`) runs code not merged, with your real identity. The
  store reaches every computer and phone of yours: a fault in how a branch writes it would reach them all.
- **Restarted at each change**: a keeper letting go of the store and opening it again at every save.

None of these is against *reading* it: no lock, nothing written, and a restart costs nothing.

## Decided

### A process that does not keep the store reads it

Where another process on this computer holds the store's lock, a host given the store no longer keeps nothing: it
reads the store as that process keeps it (`YouKeeper`'s reading state), its file looked at every two seconds, and its
pages told as it changes. So `pnpm host`, or a second Kuraa, started while the desktop app runs, shows your settings
and offers your workspaces too. Once the lock is free it takes the store, as before.

Read, it is never changed: each change refused (409, *kept by another Kuraa on this computer… change them there*); not
taken from another computer (`join`); none founded; no settings key made (your workspaces' entries opened with the keys
this computer has: `ensureSealKey` not called); what this computer holds not noted in it; the credentials sealed in it
not taken in nor sealed (`youCredentials` only where it is kept); your identity not renamed from it; your personal
backups not run from it; a workspace not deleted from there (your other computers could not be told), as where it is
not kept. Read: your settings, your workspaces on your other computers and where they are, your themes,
your backups (to copy a workspace from one).

### `pnpm dev` only reads it

`pnpm dev` passes `KURAA_YOU=read`: its keeper never takes the lock, whether the app runs or not, so a branch's code
changes nothing your other computers take. `KURAA_YOU=on pnpm dev` keeps it, as before; `KURAA_YOU=off` leaves it
alone.

- **Your workspaces offered**: the workspace menu offers those your other computers hold, the desktop app on this
  computer among them (`pnpm dev`'s store has no device of its own, so none of them is taken for this one). Opening one
  copies it from them, as on any computer of yours.
- **Your settings shown, changed in this browser**: the page is told the store is only read (`readOnly` with
  `/hub/api/you`). It shows your settings as the app keeps them; a change made in `pnpm dev`'s Settings is kept in this
  browser (`kuraa:you-read-only`), laid over them, never sent. Settings › You says so (*Read as the Kuraa app on this
  computer keeps it; changes here stay in this browser*), and offers no *only on this device* toggles, as everything
  changed there is. Your own themes stay the browser's, as where the store is not kept.

## Not decided

- Whether a change made in `pnpm dev` should be offered to the app (sent through it, as the keeper). *Decided against in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md): a trial should not reach real settings.*
