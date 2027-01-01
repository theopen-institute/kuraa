---
status: done
area: servers
---
# 0699 · What a server sets for the people whose identities it keeps

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0947](0947-a-servers-settings-saved-as-changed.md), [0950](0950-who-uses-a-server-from-a-browser.md), [0952](0952-accounts-by-who-and-new-accounts.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

> The third step of [0697](0697-a-server-keeps-its-accounts-workspaces.md)'s *Where this leads*. Builds on
> [0611](0611-server-held-identities.md)'s accounts, [0698](0698-workspaces-a-server-gives.md)'s question kept open, and
> the components for you ([0417](0417-feature-5-shell-and-surfaces.md) §10, with [0657](0657-a-persons-feature-set-otherwise-on-its-page.md)'s exceptions).

**Status: accepted; built.** Asked for by the owner (2026-12-12), of the third step (*"What the server sets for them:
components, settings and limits its owner chooses, as defaults or fixed"*): *"write it up and build it"*.

## What it was

A server keeping someone's identity (0611) kept their workspaces (0697) and gave them workspaces (0698), but how their
Kuraa was set up was theirs alone, and it kept as many of their workspaces, as large, as they handed it.

## The question: how fixed is fixed

Something a server sets *always so* can be kept in two ways:

- **By the app**: their Kuraa offers no switch for it. Honest about what it is (their own computer could be made to do
  otherwise), and enough for what an organisation sets up for its people: the tools they are to use, the ones they are
  not to bother with.
- **By the server**: it refuses what goes past it. Only for what passes through the server: what it keeps, and how much.

Both, each where it fits: **components are set in the app; limits are kept by the server.** Nothing here is more than
that: a component *always off* is not a promise that it cannot run, only that their Kuraa does not run it.

## What it is now

**For people with accounts**, a section of a server's Settings…, below *Workspaces given*: shown to its owner and admins,
changed by its owner (`for-people` and `set-for-people`; `for-people.json` in its folder).

- **Components**: each component for you (a person's, 0417 §10) that the owner's app has, set to *As they choose* (as
  before), *On at first* or *Off at first* (in place of its manifest's default: their own switch, a workspace's exception
  and this device's stay above it), or *Always on* or *Always off* (over every switch of theirs, which their Kuraa then
  does not offer). A component listed with another (0667) goes with it. One the owner's app does not have is not listed;
  one named for a component a person's app lacks does nothing there.
- **Limits**: *Workspaces kept for each person* and *Room for each person* (GB), over the workspaces each person hands
  the server as theirs (0697): past either, the server refuses the next one (*this server keeps at most 3 workspaces for
  each person*). Those it has stay, and go on syncing as they grow. The server remembers who handed it which (`keptFor`)
  and counts those it still holds.

**Told at once.** A person's Kuraa is told what the server sets for them with the workspaces given them (0698's
`/given`, its answer now `{ given, sets, digest }`): the question it keeps open is answered as either changes, so a
change reaches every signed-in computer within seconds. The limits are the server's alone, never told.

**Kept, and laid over your settings.** Your app keeps what it was told with the server among your servers (`sets`), so
every computer of yours has it, and lays it over your settings as they are read, never writing it into them:

- in the window (`chosenOn`, `defaultOn`): always so wins; else this device's switch, the workspace's, yours, then the
  server's *at first*, then the manifest's;
- in Settings › Components, a component set always so has no switch, and says *Set by Ours, while it keeps your
  identity*; it has no exceptions either;
- on the host (`withServerSets`), where your settings are read for the components' parts for you and your backups.

Moving your identity back to a device of your own (Move…) ends it: what the server set is forgotten, and your own
switches are as you left them.

## Why

- **Your settings stay yours.** Laid over them, not written into them: nothing a server set is left behind when it no
  longer keeps your identity, and no switch of yours is lost while it does.
- **One way to be told.** The question 0698 keeps open already reaches each signed-in computer at once; what the server
  sets rides on it, with no second connection.
- **Limits where they hold.** Only the server can refuse to keep something; an app's word would be no limit.

## Not decided

- **Settings beyond components**: the theme, the formatting bar, a component's own settings (a spell-check language, a
  read-aloud voice). Each a setting of its own kind, with its own way to show it is set; the same layering would carry
  them (`sets` grows a key for each), once one is chosen.
- **Device components** (a device's, 0417 §10): set per computer, not per person; not set by a server. *Decided against: set per computer, not per person.*
- **Servers paired for them** and a help link in Kuraa: 0697's fourth item.
- **A component a server sets that their Kuraa does not have**: said nowhere; it could be offered for them to add.
  *Done in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*
- **Limits per person**, not the same for all; and a limit on what is given (0698), not only what they hand it.
