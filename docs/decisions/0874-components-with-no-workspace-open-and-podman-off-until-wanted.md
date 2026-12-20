---
status: done
area: components
changes: [0427, 0585]
---
# 0874 · Components with no workspace open, and Podman off until wanted

> Asked for by the owner (2026-12-17): the Components section "shows lots of errors if no workspace exists, due to the
> editor missing", and "Podman should be off by default". Changes
> [0585](0585-components-by-what-they-are.md)'s *Needs attention* for a hub with no workspace open, and
> [0427](0427-run-kits-kinds-become-brokers-points.md) §6's rule that each of Kuraa's own features that run code is on
> for the device until turned off.

**Status: built.**

## Components with no workspace open

With no workspace open, Settings › Components listed eight features under *Needs attention*, each saying "Needs editor:
off until it is on" (Composition mode, Find and replace, Header art, the voices, the imports, reMarkable…), and the
Workspace tab listed every feature of the host with a dash for its switch. None of it was anything to see to: the
editor is a workspace's feature, so with no workspace there is nothing for it to be on in, and the features that need
it are off for that reason alone. The one thing to do is open a workspace, which the page already says.

So, with no workspace open:

- **Nothing waits.** A feature's row and page say what it *needs* ("Needs editor."), not that it is off until that is
  on, and waiting counts for nothing under *Needs attention*. What still counts is what opening a workspace would not
  mend: a part written for another version of the page, what the shell refused, an environment not available.
- **The Workspace tab says to open one** ("Open a workspace to switch components for it."), in place of the rows of
  dashes. A workspace feature's page is still reached from elsewhere (a link to where something is set, 0183), and
  says the same at its switch.
- **A component's page says why its settings are not shown**: "Any settings it has show here once a workspace is
  open and it is on there", rather than "once it is on", which with no workspace could not be done.

By the way, a page's prop named `onServer` was taken by Vue for a listener and warned on every component page opened;
it is `keptOnServer` now, on the page and on the credential row.

## Podman off until wanted

Podman (`env-podman`) was on for the device by default, as R, Pandoc and TinyTeX are. Unlike them it starts a
machine and containers on the computer, and on a computer without it every workspace says the environment is not
available under *Needs attention*. It is now **off by default** (`onByDefault: false` in its manifest): turned on in
Settings › Components, in the Device tab, where code is wanted to run on this computer. R stays on; with Podman off and
R on, code does not run and the log says why, as [0797](0797-what-runs-code-never-keeps-a-workspace-shut.md) has it.

A default is only for where someone can switch it. A hub that keeps no settings of its own (a server's, a server
device's) has no switch, and whoever runs it chose its features (the programs pass them, `--component` for more:
[0427](0427-run-kits-kinds-become-brokers-points.md) §6), so **every device's feature it was given is on there**, whatever
its manifest's default; a host started with no hub (a test's) the same. Servers that run R go on running it.

A computer that had Podman on by default and never switched it has it off after this version: the switch is in the
same place to turn it on again. No carry ([0754](0754-transitions-marked-to-go.md)): a carry is needed from the state
alone, and a device that never switched Podman looks the same before and after this change.

## Not decided

- Whether *Run code*, the host's switch on Running code's page, should be off by default too, as it does nothing
  without an environment. Left on: turning Podman on is then enough. *Answered in the item itself: left on.*
