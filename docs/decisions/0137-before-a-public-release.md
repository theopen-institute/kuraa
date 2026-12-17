---
status: in progress
area: process
---
# 0137 · Before a public release

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md).
<!-- /made -->

> Keeps a list. Nothing here changes how the app works yet.

**Status: one item left** ([Not done](#not-done)), a server's; the rest built or answered, as each section says. The review of the whole application (0136) left some
things undone on purpose: today Kuraa is used by small groups who know each other, and each of
these matters once people who do not, or a workspace's members are not all trusted, use it. The
owner decided (2026-11-29) that each is to be looked at again, and decided, before Kuraa is
released to the public. Each says what is wrong, what it costs now, and what fixing it means.
What else is found to belong here is added.

## Nothing bounds the permission operations one person makes

*Since [0702](0702-one-holder-and-devices.md) (H6, step 5):* built. Operations are counted per signer: only those of people neither
the owner nor an admin count toward `OPERATIONS_MOST`, each at most `SHARE_MOST` (1 000), so one member flooding the
policy freezes nothing an admin does, their own removal included.

- **What is wrong.** Anyone in a workspace may make `admit` operations, as many as they like, and
  every device keeps them for ever, passes them on and works the policy out from all of them.
- **What it costs now.** Since 0136 a device refuses a history it cannot work out
  (`OPERATIONS_MOST`, `WORK_MOST`, `PolicyTooLarge`) and goes on running, so a flood no longer
  stops the program. But the workspace is spoilt: work that names the refused operations waits for
  ever on the devices that refused them, and a workspace from after 0066 cannot be founded again.
  Only someone let in (or who holds a member's device) can do it.
- **What fixing it means.** A rule of the policy, the same on every device: so many operations a
  person, or an `admit` already made counting for nothing, neither to be named as a parent. It is
  a change to what counts, switched on by the owner's `rules` (0121), with a number hard to change
  later; and a way to found a workspace again, for one already spoilt.

## R's package cache is one for every workspace

*Since [0368](0368-work-sent-to-a-device-that-can-do-it.md) (step 2):* built. Each workspace has its own R library, build
cache and download cache; what one workspace's installs build is never loaded by another.

- **What is wrong.** Packages installed for one workspace's documents go into a cache that every
  workspace on the computer uses (engine-r). A workspace whose documents install a broken or
  harmful version of a package changes what R loads for the others.
- **What it costs now.** Installs happen only where the person running the host allows them
  (`--allow-installs`, on in the desktop app), and since 0136 a workspace's `.kuraa/run.json`
  installs nothing where they are off. Someone who allows installs and opens a workspace from
  someone they do not trust shares their packages with it.
- **What fixing it means.** A cache to each workspace (more disk, and packages built again for
  each), or one shared cache that only takes packages by name and version from known repositories
  and never what a workspace built itself.

## A file hidden from a document's readers can be read by code in a session

*Built* (2026-12-13): the fix, as *What fixing it means* says, and as [built](#the-fix-as-built) below; the stop-gap
before it in [0368](0368-work-sent-to-a-device-that-can-do-it.md) (step 2), kept for environments that cannot show a
session the workspace afresh.

- **What is wrong.** A Podman session hides each hidden file by a mount over its name (an empty
  file over it). Seen on a Mac: another spelling of the file's own name (`PAY.CSV` for
  `pay.csv`, or another Unicode form) reads it, the disk being one that takes both for one file.
  And on every platform, once a hidden file is replaced on disk, as every save in the app does
  (a new file renamed over the old) and a checkout does, the mount no longer covers it in a
  session already running, and its code reads it under its own name. A folder hidden whole is
  safe under any spelling, unless it is itself moved away and made again.
- **What it costs now.** Only where a workspace hides files from some readers (a document's
  audience), and code from a document those readers may see runs while the hidden file is
  edited, or on a Mac, names it in another case. Renders without Podman are not affected (0136).
- **What fixing it means.** Not mounts over single names: for each folder holding a hidden file,
  a folder made for the session, of links to what its readers may see, mounted read-only over it
  and made again before each run (a file saved during a run is seen at the next); so those
  folders are not written to by code even where writing is allowed, and `Policy.hide` (run-kit's
  contract) changes to say so. Some 200 to 300 lines with their tests. A smaller stop-gap, for
  replaced files only: a session started again before a run when any hidden file it was given
  has been replaced, at the cost of R's state whenever someone is editing a hidden document.

### The fix, as built

- **Stand-ins** (`packages/env-podman/src/standins.ts`): each folder holding a hidden file is made, as a container
  starts, as a folder of its own beside the session's scratch (`shown/`), and mounted read-only over the folder: hard
  links to the files that may be read (copies, cloned where the disk can, where it is on another disk than the
  workspace), links kept as links, and an empty folder for each folder in it, the workspace's folder mounted there with
  the workspace's access. A folder hidden whole is left out of a stand-in, and covered as before elsewhere. Linux keeps
  one entry for a folder under every spelling, so a mount over a folder holds where one over a file did not.
- **A hidden file is known by its name and by which file it is** (device and inode): by name as a save replaces it,
  and by the file under another spelling, or a hard link to it under another name.
- **Made again before each run** (run-kit's `SandboxProcess.refresh`, new and optional): a file saved, added or
  taken away is seen at the next run, a hidden one saved never. A folder added or taken away beside a hidden file is
  shown only by a new container: `refresh` says so, and the session starts afresh, the run saying why. The runner keeps
  each session's processes (wrapping the environment it gives the engine), refreshes them before each run, and where
  all can be refreshed no longer starts a session afresh for a hidden *file* saved (0368's stop-gap); still for a
  hidden folder replaced.
- **`.git`**, a file pointing to the history elsewhere since 0700, keeps an empty file over it: it holds only where
  the history is, and a stand-in at the top of every workspace would make it all read-only. A stand-in of the top
  (a file at the top hidden) leaves it out.
- **`Policy.hide`** says a folder holding a hidden file may be shown read-only whatever `workspace` says.
- **Costs**: a folder holding a hidden file is read-only to code; each run lists each such folder (a folder of very
  many files beside a hidden one makes each run slower); a folder with a comma, a quote or a control character in its
  name beside a hidden file refuses the run, as a hidden path so named did.
- **Tests**: `packages/env-podman/test/standins.test.ts` (the stand-ins, made again, and the run's arguments),
  `podman-hidden.test.ts` (a real container on a Mac: `PAY.CSV`, `FINANCE/PAY.CSV` and another Unicode form read
  nothing, the folder read-only, saves seen after a refresh), `packages/host/test/running.test.ts` (a session refreshed,
  and started afresh where it cannot be).
- **Found while testing it, and not of it**: on a Mac, a file code looked up and then saved in the app (a new file
  renamed over it) is *not found* by code until 5 s after it was looked up, the workspace's own mount and a stand-in
  alike: Podman's machine (libkrun's virtiofs, Podman's default on a Mac) keeps a name it looked up 5 s, pointing at the
  file that was there, gone now. Under [Not done](#not-done), and since [waited out](#a-run-waits-for-files-just-saved).

## A run waits for files just saved

*Built 2026-12-13.* Before a run in a session that ran something less than 5.5 s ago, the host asks whether its
watcher heard any file of the workspace change since then, other than the document itself (whose code reaches the
session as it is, not from the disk); if one did, the run waits until 5.5 s after the last ended, saying so in the
host's log. Rare, and a few seconds at most, rather than a change to Podman's machine (whose cache times krunkit does
not let be set) or another of its providers (Apple's own, `applehv`, keeps names 1 s, but is not the default).

- **How long** is the environment's to say (`Environment.namesKeptMs` in the run kit): Podman's 5.5 s on a Mac and on
  Windows (taken to be alike there, not measured), none on Linux, where containers see the disk itself.
- **Not what the run itself wrote**: what was heard as it ran, or in the half second after, is not counted, as it is
  mostly what its own code wrote, which its session knows. A file another program saved while the code ran, and the
  code had looked up in its last 5 s, may still be *not found* in a run started at once after.
- **Tests**: `packages/host/test/running.test.ts` (a wait where a file was heard, none where nothing was, past the names
  kept, or where the environment keeps none).

## A run has no longest time

*Since [0368](0368-work-sent-to-a-device-that-can-do-it.md) (step 2):* built. A run may take an hour unless the host says
otherwise (`--max-run`); a workspace may ask for less in `.kuraa/run.json`, or more where the host allows it; Settings ›
Host shows the limit.

- **What is wrong.** A chunk that never ends (a loop, a wait for the network that is off) runs
  until someone presses Stop. Nothing ends it.
- **What it costs now.** Since 0136 at most eight sessions run at once (`--max-sessions`), the
  idle one used longest ago stopped for a new one, so code cannot open sessions without end; but a
  busy one is never stopped, and one can hold a processor for as long as the host runs. On a
  server others use, a document's code can keep its sessions from the rest.
- **What fixing it means.** A longest time for a run, with a default, said in Settings and on the
  command line, and a run ended past it saying so; a document that needs longer says so in
  `.kuraa/run.json`, where the host allows it. The default is the owner's to choose.

## A server keeps keys that sign as the people signed in to it

*Since [0174](0174-keys-a-server-holds-change-no-one.md):* answered. Keys a server holds are marked, and
change nothing about the workspace (rules 14); people who only use a browser keep their identity and a
present key there, sealed by their passkey, and sign such changes there. Left: a server run against its
people while they are signed in (it serves the page).

- **What is wrong.** Signing in to a server from a browser ([0170](0170-signing-in-to-a-server-from-a-browser.md))
  gives each person a seat there: a computer of theirs on the server, with a signing key their
  identity vouches for, kept on the server; for someone who only uses a browser, their identity too.
  Whoever has a copy of the server's folder (a break-in, a backup that leaked, a disk not wiped) can
  sign as each of them in every workspace on it, with no one there: edits, and, for admins and the
  owner, the workspace itself (who is in, who is an admin, who reads what, who owns it).
- **What it costs now.** Only on servers people sign in to. Forged edits are in history under the
  person's name and can be restored; changes to the workspace itself are worse. Blocking the seat's
  key (**Block…** under the person's computers) stops what it signs from then on; someone who only
  uses a browser takes their identity back with their recovery key, which the server never had.
- **What fixing it means.** Keys held in the browser, as the owner chose to leave room for
  (2026-11-30): the seat's key goes on signing edits, which happen in the background, while changes
  to the workspace itself (`grant`, `revoke`, `rule`, `perm`, `space`, `owner`, `drop`, `unlink`) must
  be signed by a key the server does not hold: one made in the browser (WebCrypto, not extractable),
  or unlocked there by the passkey (its PRF). Every device then refuses such an operation signed by a
  key its identity said is a seat's. Room is left for it: a seat's key can be told apart later (a
  record its identity signs, saying the key is held by a server, made by each seat as it next syncs)
  without anything about seats changing first. It is a change to what counts (`PROTOCOL`, a minor
  release). For people who only use a browser, their identity must leave the server too (unlocked by
  the passkey), or whoever holds it could vouch a key that is not marked. It does not stop a server
  run against its people while they are signed in: the server serves the page that asks the browser
  to sign.

## Not done

- **A hidden file named in another spelling, read by code in a session.** On a disk that takes both for one file (a
  Mac's, probably Windows'), `PAY.CSV` or another Unicode form reads a `pay.csv` hidden from the document's readers.
  The fix, a folder of links made for each session over each folder holding a hidden file, needs Podman to build and
  test (above). *Done: built 2026-12-13, [as above](#the-fix-as-built).*
- **A file saved just after code read it is not found for a moment** (Podman on a Mac, above): a run started within
  5 s of the last that looked up a file since saved fails on it. A run could wait out that much after a save it reads,
  or the session ask the machine to look again. *Done: built 2026-12-13, [a run waits](#a-run-waits-for-files-just-saved).*
- **A server run against its people while they are signed in** ([0174](0174-keys-a-server-holds-change-no-one.md)): it
  serves the page that asks the browser to sign, so keys held in the browser do not stop it. Sealed spaces
  ([0073](0073-encrypted-spaces.md)) narrow what such a server reads, not what it can ask a signed-in person's browser to
  sign. *Decided in [0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md): a server you sign in to is trusted
  as a computer of yours, said where you sign in; what a server device changes in a workspace is shown in its Health.*
