---
status: done
area: sync
changes: [0376, 0466, 0467]
---
# 0534 · Adding a workspace says how it goes

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0562](0562-a-workspace-not-ready-greyed-with-a-sync-icon.md) and [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

> Asked by the owner (2026-12-08): *"I have been trying to add this workspace from my Mac to the browser, and it JUST
> WONT ADD. The whole adding workspaces thing needs some more loading indicators, progress bars, speed"*; *"If you
> delete a workspace, the workspace still appears in the workspace tab until you switch to another workspace"*; *"when
> creating a workspace, there should be a loading indicator to show what is the holdup - the server or github"*.

**Status: built.** It widens [0376](0376-your-workspaces-on-all-your-computers.md)'s copies (and
[0467](0467-a-seat-asks-your-computers-for-your-workspaces.md)'s, in a browser signed in to a server) and
[0466](0466-a-backup-made-with-the-workspace.md)'s Create with the steps a join already says
(JoinProgress, [0099](0099-servers.md)), and changes what taking a workspace off the list does to the page.

## What changes

- **A copy says its step.** A workspace being copied here is listed with `copy`, a join's status: finding your other
  device, connecting, downloading with git's word on how far (`45%, 12.3 MiB`), opening. The workspaces' menu says it
  in place of *(opening…)*, and the notice *Downloading “IPQ” from Laptop…* follows it. The list carries the
  workspace's own id (`workspace`) as it is copied, so the page finds the copy it asked for.
- **A large copy is not cut at ten minutes.** A copy from your devices fetches as a join does: stopped only once git
  has said nothing for five minutes, rather than after ten minutes whatever it said. (A workspace of PDFs over a
  relayed connection could take longer, and was tried again until its two minutes were up, then given up.)
- **The page keeps asking.** While a copy goes on, or a workspace was opening at the last answer, the list is read
  again every second even where one read went unanswered (a proxy, the network): before, one failed read stopped the
  asking, and the copy stayed *(opening…)* until the page was loaded again.
- **Create says each step**, with the seconds it has taken once more than a few: making the folder, getting it ready
  to sync, *Handing it to kuraa.mateo.lol…* (with a word that the server is copying it, once that takes a while),
  *Making its backup repository on github.com…*. `POST /hub/api/workspaces` (`kind: new`) takes a `progress` id, asked
  by `GET /hub/api/joins/<id>` as a join's is.
- **Removing the open workspace leaves it at once** for the first other that is open, and takes it off the menu,
  before the host has closed it. Closing waits for its syncing (up to ten minutes for a fetch under way), and the page
  stayed on the removed workspace meanwhile. One the host could not remove comes back, with why.

## Not decided

- **Why the owner's last copy stayed opening.** A copy cannot wait forever in any step known here: being let in has
  two minutes, each fetch an idle limit, opening none but its host's start. The server's log of that copy (its
  `[<id>]` lines) would say which step held it; until it is read, these changes make the step seen, and a step that
  ends make the page follow. *Settled by [0961](0961-a-copy-that-cannot-fill-says-why.md): a copy of a sealed workspace
  whose history had come but not its key; said now, and what stays open (the device that held the server back) is
  there.*
- **A copy's failure after its request was cut** (a proxy's timeout on a long request) is still said only by its
  disappearing from the menu. *Done in [1153](1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
