# 0137 · Before a public release

> Keeps a list. Nothing here changes how the app works yet.

**Status: open, a list to work through.** The review of the whole application (0136) left some
things undone on purpose: today Kuraa is used by small groups who know each other, and each of
these matters once people who do not, or a workspace's members are not all trusted, use it. The
owner decided (2026-11-29) that each is to be looked at again, and decided, before Kuraa is
released to the public. Each says what is wrong, what it costs now, and what fixing it means.
What else is found to belong here is added.

## Nothing bounds the permission operations one person makes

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

## A run has no longest time

- **What is wrong.** A chunk that never ends (a loop, a wait for the network that is off) runs
  until someone presses Stop. Nothing ends it.
- **What it costs now.** Since 0136 at most eight sessions run at once (`--max-sessions`), the
  idle one used longest ago stopped for a new one, so code cannot open sessions without end; but a
  busy one is never stopped, and one can hold a processor for as long as the host runs. On a
  server others use, a document's code can keep its sessions from the rest.
- **What fixing it means.** A longest time for a run, with a default, said in Settings and on the
  command line, and a run ended past it saying so; a document that needs longer says so in
  `.kuraa/run.json`, where the host allows it. The default is the owner's to choose.
