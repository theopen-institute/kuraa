---
status: done
area: research
---
# 0581 · One Kuraa on a computer keeps a device in step, and the pause grows

Adds to [0287](0287-easing-off-when-remarkable-asks.md) (easing off when reMarkable asks), after
[0575](0575-pnpm-dev-reads-the-keychain.md).

**Status: built.**

> Asked for by the owner (2026-12-09): reMarkable kept refusing Kuraa ("asked Kuraa to slow down"), in the desktop
> app's Devices view and in `pnpm dev`'s log, every minute or two.

Since 0575, `pnpm dev` reads the Keychain, and so holds the person's reMarkable pairing too. The owner's Field notes
was open both in the desktop app and in `pnpm dev` (a copy of it syncing with the app), so two Kuraas on one
computer each kept the same linked notebooks and the same PDF links in step with the same account, on their own clocks:
twice the requests. Each also started a round as soon as it heard of a change, so a change one of them made, synced
to the other, set the other going. `pnpm dev`'s host also restarts each time `main` moves, and starts again with a
round. reMarkable's cloud refused them (429) from two minutes after the dev copy first synced, and kept refusing
them every minute or so.

The pause of 0287 is shared between them (`pace.json`), but it never grew. It doubled with each 429 after a pause, and
started again at a minute with the first request answered after one. After a pause, one request was answered (the
listing's first) before the burst after it was refused again, so every pause was a minute, and the burst came back a
minute later.

## One keeper on a computer

What Devices keeps in step on its clock is held by one Kuraa on the computer at a time, in a file of Devices' folder
in the computer's cache (`ctx.cacheDir()/keepers`, the same for every Kuraa of the computer's person; a seat has its
own): `keepers.ts`.

- **What is held.** A workspace's linked notebooks and folders (0465), as one: the workspace known by its first commit
  (`kuraa.rendered`'s `workspace()`), the same in every copy of it, so the app's copy and `pnpm dev`'s are one. A
  workspace with nothing committed yet is kept by each Kuraa, as before. And each PDF link (0251): its document on the
  device, kept with its library's file.
- **Held while it is kept.** The holder renews it at its rounds. Another Kuraa takes it over at its next round once the
  holder has stopped (its process gone: `pnpm dev` restarted, the app quit), has let it go (a person part or workspace
  closing), or has not renewed it for 20 minutes (its rounds resting longer than they ever do).
- **Only the clock's rounds.** A round news starts is left to the keeper too: it hears the device's news itself, and what
  is typed here reaches it as the workspace syncs. What the person asks for (Keep now, the Devices view, sending, bringing
  in) is done by the Kuraa they ask, as before.
- **Said once.** The Kuraa that leaves it says so in its log as it starts to: *linked notebooks and folders: kept in step
  by another Kuraa on this computer, so not from here while it runs*, and a PDF link's name with the same words.
- **Nowhere to keep it**, a folder that cannot be read or written: each keeps in step on its own, as before.

Not across computers: two computers of the person's each keep their workspaces in step, as before, each pacing its
own requests; the pause is not shared between them.

A handover is as safe as two keepers were: PDF links write each mark with a key the mark gives (0251), so a new keeper
finds what the last one wrote, and a notebook's document reaches the new keeper by sync before its round reads it.

## The pause grows

`pace.ts`: the pause still doubles with each 429 that follows a pause, from a minute to fifteen. Now it starts again at
a minute only once an hour has passed with no 429 (when going fewer at once ends, as 0287 has it), not at the first
request answered. A cloud that answers one request and refuses the burst after it now sees Kuraa wait one, two, four,
eight, then fifteen minutes.
