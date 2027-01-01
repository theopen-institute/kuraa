---
status: in progress
area: process
---
# 1000 · What the review of 21 December found

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1001](1001-a-server-takes-components.md), [1072](1072-one-place-for-each-answer.md), [1090](1090-settings-asked-for-as-they-open.md), [1092](1092-a-change-the-host-has-not-taken-is-kept.md), [1093](1093-a-change-to-your-settings-as-its-steps.md) and [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).
<!-- /made -->

> Follows [0831](0831-what-the-core-audit-of-15-december-found.md), the core audit of 15 December, whose items are all
> done, and the security audit of 20 December (0966–0976).

**Status: built but for what an item says was done in part, and what waits for the release that raises the protocol**
(`## Not decided`); the owner took the plan and settled its four questions, 2026-12-21. The owner asked (2026-12-21): *"Do a review of the core architecture and component kit interfaces.
Look at code, not just past reviews or decisions. Is everything coherently designed and bug free? Should anything in
core move to a component?"* Then, of the answer: *"Propose a work plan to address everything you've found"*, and *"write
the record"*.

Twelve readers each took a part of `core/*` and `contracts/*` on `main` between e4dd3851a and e7eb57601: the host-side
kits, the page-side kits, a component's life, what in the core is a feature, the host's documents and rooms, HTTP and
the routes, git and the repositories, the two halves of `peers/`, the hub and your settings, the page's shell, and the
server with the phone's host and the shells. **Nothing was run**: every item is from reading both sides of the code, so
each bug is mended with the test that shows it, and an item marked *plausible* has a step the reading could not settle,
named with it. The leading items of each part were read again against the source before this was written.

Each item is struck by the change that does it, naming its branch or its own record. Pack logs
(`peers/sealedPacks.ts`) are about to be taken out whole (owner, 2026-12-21): what the review found in them is not
listed, and what it found between them and the two ways that stay (plain packs, sealed refs) falls with them.

## What it found sound

No package cycle; nothing in `core/*` imports a component but the English language pack at three entries; no kit
imports the core beyond the kernel built into it; all 111 imports between components go through a `/contract`. All 254
declared routes have a handler and none is handled outside the table but the components' catch-alls; no page code
builds a core path by hand; Host, Origin, token and WebSocket are checked in one order by the same helpers on host and
hub. On every path code is loaded by (git, zip, folder, catalogue, served page parts, downloads) synced data brings
none. One Hub for the desktop, the phone and the server; one host for a workspace (turn and openings); one policy
evaluator, pure, with whole cache keys; the stores written atomically, one that cannot be read never written over; a
failure to read the key store told from no key. The serial queue with `Turn`, the 100 ms from an acknowledgement to the
journal, outside changes told by their content's hash, the closing order, merges that come out the same on every
device. `layout.ts`, the page's rooms, file operations bound to their workspace, names checked by the kernel on both
sides. The sidebar, the file tree and the editor are components in fact, the fallback with them off a minimum and no
copy.

## 1. Bugs

### 1a. Work lost, misplaced or not synced

- **A1. A cutoff head not held reads as "past the cutoff".** `peers/cuts.ts:60-65` (`commitUnder`) asks
  `isAncestor(c, h)`, false where `h` is absent (`repositoryLibgit.ts:858`); `gate.ts:276` then cuts the commit and the
  refusal is written into the merge, which the other devices take as that device's own allowed change: a removed
  person's earlier, rightful edits undone at the tip for everyone. *Plausible*: not settled whether a sync can merge
  before it holds every cutoff head. First the test that tries to make that state; if it can be made, an absent head is
  `'waits'`, as a space with no reader's cutoff is. See `## Not decided` 2 (the protocol). *Done (r1221-cutoff-held).*
  *Built for protocol 34 (branch protocol-34), not merged until its release: a removal (`revoke`, `drop`, `revoke-key`) says
  the spaces' commits apart from the workspace's own (`inSpaces` beside `cutoff`, `heads`), so work in the workspace's
  history never waits for a tip of a space the device does not read; one from before says one list and is read as it
  was. In a space, a tip of another space not read here is still waited for (`## Not decided`, the last), and a new
  genesis's state still says its cutoffs in one list. A key a recovery left
  behind, not revoked, counts to its person's cutoff too once they are out: before, all it signed went on counting.*
- **A2. The Notes app's host runs no carries.** They are called from `hub.ts:533`, `:1081` and `youStore.ts:190` alone;
  `notes-host.ts` starts `Peers` without them, though the three workspace carries change what the peer layer reads, and
  `peers/checkpointing.ts:82` writes no checkpoint while `base-order.json` is there. **Before the `until 0.36` carries
  are dropped.** With it: `carries/checkpoint-from-base.ts:47-53` removes the base and its order where `fromBase`
  answered false because the node was closed (the carry is not awaited): removed only on "written" or "surely nothing
  to write". *Done (r1221-notes-host).* *Settled (owner, 2026-12-21): where the policy names no owner yet, that is "not
  now", and the base's order is kept. Done (r1221-settled-host).*
- **A3. A document deleted in the file browser while open, or kept warm, has no owner.** `outside.ts:163-175` returns
  as no commit took it; `outside-files.ts:235` passes it over as held; the pages are not told; typing writes the file
  again (`saving.ts:87-94`), else the deletion waits uncommitted for the host's next start. The room told gone and
  closed, the path handed to the outside look. *Done (r1221-host-rooms).* *Settled (owner, 2026-12-21): no edit is lost
  with it. What was not yet written is written back, and the person told in a line; what was written and not committed is
  kept beside, and the document closed; edits that came to nothing, by the text and not by a flag, count as none. Done
  (r1221-settled-host).*
- **A4. A file list asked on the change feed's word can be one from before the change.** `hostApi.ts:177-193` shares a
  GET still on its way; `workspaceTree.ts:65-70` asks so, and the host lists the files before its slow part
  (`http.ts:343-374`). The same for peers and backups read on a feed topic. A reading asked because something changed
  shares none asked before it (as feature-ui's `useForHost` does: once more after it). *Done (r1221-page-lows): the feed's
  change heard forgets the readings on their way (`HostApi.changeHeard`), as a write does.*
- **A5. An ordinary sync fetch is stopped at ten minutes and begins again from nothing.** `peers/transfer.ts:446`: the
  idle limit only where `progress` is passed, which a join alone does (`bringing.ts:468` does not); the pack is dropped
  (`packs.ts:477`) and asked whole within a minute, for ever. The idle limit for every fetch. *Done (r1221-peers-lows): five
  minutes with nothing come, no whole limit (what a fetch brings is bounded by maxBytes).*
- **A6. A hello made before a move and sent after it puts a device's heads back.** `hello` and `refs` each carry the
  whole state and no number, the last heard kept (`hearing.ts:207`, `inbox.ts:77`); `gossip.ts:411` reads heads once
  and then awaits for each link. *Plausible*: how often the loop is still sending 200 ms on. A number on what a device
  says of its refs, the highest kept (an added field: `## Not decided` 2). *Done (r1221-wire-fields): `refsSeq` on
  hello and refs, taken before the refs are read; one without it taken as now; 0.36.1 passes over it (`messages.ts`:
  loose objects).*
- **A7. A one-person invite link is used up before the newcomer is admitted**, and a failed `admit` only logged
  (`peers/admission.ts:146-151`). Admitted first, the link used once that is kept, a failure answered "ask again". Of
  the same shape, the step that cannot be undone coming before the record: **the owner's fork** (`host.ts:1622-1644`
  announces the founding and sets `node.left` before the policy refuses; the route and `kuraa fork` do not refuse an
  owner), and **a recovery stopped after `replace`** (`peers/person.ts:803-815`: the old signing key never revoked, a
  rerun refused as used, `vouchOwn` vouching for the old key again; *plausible*). *Done (r1221-irreversible-last):
  `kuraa fork` left as it is, the old fork of a copy, which says nothing and leaves nothing; a recovery stopped part-way
  goes on when run again, not by itself at the start.*
- **A8. A person part's or a format service's `close()` that does not come back holds the host's closing, before its
  rooms are saved.** `person-parts.ts:270-286`, `format-services.ts:111-122`, awaited at `host.ts:1007-1009`; a
  workspace part has ten seconds (`features.ts:1185`). The same turn is held by an `onSettings` that never ends.
  *Done (r1221-part-lifecycle): one pair, `openPart`/`closePart` in `part-lifetime.ts`, for the three; an `onSettings`
  in the person parts' turn waited for as long; a person part written `async` taken as it comes.*
- **A9. On a phone, a personal backup of a workspace with spaces is said to fail at every sync.** `backups.ts:546-549`
  pushes `refs/spaces/*` too; under Bare `repositoryLibgit.ts:1869-1876` answers for `refs/heads/` alone, the rest
  written `[rejected]`, read as "the backup moved": three rounds, then failure, after every save. Untried on a device.
  *Done (r1221-git-bare): a ref no remote-tracking ref follows taken where the push came back without an error.*
- **A10. Under Bare a fetch that timed out goes on, and what it brings is never checked.** `repositoryLibgit.ts:
  1942-1947` stops waiting with nothing to stop it by; `fetch()` then finds no ref moved and removes its note; the
  refs it sets later are the next fetch's "before". *Plausible*: es-git's own fetch is not in the repository.
  *Done (r1221-git-bare): it cannot be stopped once begun (under Node neither: napi-rs cancels only work not yet
  started), so the note is kept and the check made once the call ends; no other fetch from that remote meanwhile.*
- **A11. Work asked of another device is asked of the next at every reconnection, the first still running it.** The
  guard at `peers/peers.ts:317` cannot hold, as `node.ts:948-950` closes and removes the old link before the new is
  made; a chunk run asked at once has no id, so it runs twice. An id on every run; the guard on the device, not the link.
  *Done (r1221-wire-fields): every run had its id already (`host.ts` `runElsewhere`, since 0368's step 5); the doer
  joins a run asked again under its id; the asker waits ten seconds for the device to connect again, and asks it again
  there.* The first device told to stop, where the asker gives it up for the next, and a person's Stop said to one still
  being asked:
  *Built for protocol 34 (branch protocol-34), not merged until its release.*
- **A12. A room opened while the peers start is not said to devices let in already.** `host.peerRooms` is set after
  `await peers.start()` (`host.ts:1589-1595`). *Plausible.* Set before. *Done (r1221-peers-lows).*
- **A13. A document's conflict count, once said by its editor, stands over the host's for the page's life.**
  `listedFiles.ts:39,100-113`: set, never let go of (titles and icons are), and by path alone, so across workspaces. A
  later merge's conflicts are not shown until the file is opened again. Goes with M3. *Done (r1221-format-commands): let
  go of as titles and icons are (across workspaces already mended by R6); the count stays a file's in the list, not a
  mark (M3).*
- **A14. A workspace left before the next is chosen.** `workspaceActions.ts:169-263` call `leaveWorkspace()` and then
  read the hub: where that read fails or chooses nothing, the old one stays chosen, emptied, its panes no longer kept.
  *Done (r1221-workspace-owned).*
- **A15. Undoing several files deleted or moved together loses the rest where one fails** (`fileOps.ts:883-894`,
  `fileUndo.ts:52-65`: the step is let go of already). *Done (r1221-page-lows).*
- **A16. Low.** `saving.ts:309` clears a room's contributors after the commit's awaits (one who edited meanwhile is in
  no commit's credits). `room-opening.ts:104-118` installs without looking again after its await (two rooms for one
  file where a branch is switched outside as a page opens it; *plausible*). `merging.ts:530-533` takes a kept path's
  mode from the caller's side, not the kept one. `peers/transfer.ts:476` retries a thin pack on a link that may be
  closed (`link.ts:1104`'s `!`). `bringing.ts:492-512` and `sealedRefs.ts:747-792` keep the link they began with.
  `downloads.ts:116,245-248`: `fetch()` resolves during a removal. A non-UTF-8 name in a tree is rewritten as U+FFFD
  by `writeTree` (`peers/objectCheck.ts:47`). `repositoryHome.ts:194-208`: a moment with neither `.git` nor pointer.
  *Done in part (r1221-host-rooms): the contributors, `ensureRecord` and a merge's mode. Done in part (r1221-peers-lows):
  transfer's thin-pack retry (and a stream asked of a closed link), bringing's and sealedRefs' newest link, downloads'
  fetch refused during a removal. objectCheck.ts and repositoryHome.ts left.* *Done (r1221-git-bare): the tree's
  names carried as bytes (two that read the same were one entry, the rest lost), and the history's way out resumable.*
  A tree's order judged by its names' own bytes, and one refused whose mode git reads as a folder's or a link's and the
  checks as a file's:
  *Built for protocol 34 (branch protocol-34), not merged until its release.*
- **A17. A file just given to fewer people could still be written for everyone.** The move is two commits, one in each
  history: into the space, then out of the workspace's own. A reader's device that had the first and not the second kept
  the file as everyone's (0066: of two at one path, the wider shows), so what was written there meanwhile went into
  everyone's history, where it stays, and live to people the file had been taken from. Now the commit that puts a file
  into a space says which commit of the workspace's own history it was moved from (`Kuraa-Moved-From`, a line of its
  message that earlier releases pass over: no change of protocol), and the removal is always made on that commit. So a
  device tells the two cases apart from history alone (`limited.ts`):
  - **a move under way**: the space's commit says it was moved, and the workspace's own history here holds no removal of
    the file made on the commit it names. The file is the space's on this device from then on, whatever the way it is
    changed, and is shared live only with devices that have the move too. What was written here before is merged into it;
  - **a collision**, two files made at one name, or **a move that is whole** with a file at its path again (given back,
    or kept as someone changed it apart): the workspace's own, everyone's, as before.

  Given back to everyone, it is everyone's at once, in whichever order the histories come. A removal that never comes
  leaves the file the space's, seen and written by its readers; choosing its readers again finishes the move. The line
  counts only where whoever signed the commit may change the file in the workspace's own history. So someone who forges
  it does no more than they could by moving the file: the edits of that space's readers go to the space, not to everyone,
  until the file is given back. Nothing is shown to anyone who could not read it. *Left:* a move made by an earlier
  release says nothing, and is taken as before; and a device on one, until the removal reaches it, still writes for
  everyone, and passes on what it is shared live. *Done (r1221-limited-file).*

### 1b. Servers, hubs and the shells

- **B1. A server with `--auto-update` never says it updates itself.** `setUpdatesItself(true)` is called at
  `apps/kuraa/src/host-cli.ts:375` alone; the server's `cli.ts:497` calls `autoUpdate` only. So the desktop holds
  releases that change the protocol for servers that would follow by themselves (against 0293). Its one test sets the
  flag itself. *Done (r1221-server-process).*
- **B2. `kuraa update` by hand twice, auto-update off and no restart, removes the version that is running.** `prune`
  (`apps/kuraa/src/selfupdate.ts:160-176`) keeps the command's own version, not the running server's.
  *Done (r1221-server-process).*
- **B3. A raw file is streamed with no error listener** (`writing.ts:482`, the two other streams have one): a file that
  cannot be opened is an uncaught exception, which stops a server. *Done (r1221-host-rooms).*
- **B4. The server's stop limits disagree**: it exits 60 s after a stop begins (`cli.ts:325-328`), each server device
  has five minutes to seal (`serverDeviceProcess.ts:43`) and they close before the hub. And a server device whose
  start fails after its copy was opened is stopped without sealing (`serverDeviceProcess.ts:417-419`).
  *Done in part (r1221-server-process): services installed before keep `TimeoutStopSec=90` (launchd's 20 s) until
  installed again.* *Settled (owner, 2026-12-21): the server says in its log at start that its service file has older
  limits, and how to mend it (`kuraa install --service`); it never rewrites the file. Done (r1221-settled-server).*
- **B5. A call to a server device's process has no limit of time** (`serverDeviceProcess.ts:239-249`): one that does
  not answer holds the sweep for all (*plausible*). Nothing bounds how many run at once.
  *Done in part (r1221-server-process): each call bounded, the sweep four at a time.* *Settled (owner, 2026-12-21): four
  run at once at most, the rest in line, one not in use giving its place to one waiting. Built and taken out again
  (r1221-settled-server): a fifth person working would wait until one of the four stops.* *Settled again (owner,
  2026-12-22): only how many start at once is held to four, the rest in turn, first come first served; how many run is
  not bounded, for that fifth person's sake. A start not ready within ten minutes is given up on, freeing its turn.
  Done (r1221-four-starting).*
- **B6. Notes on a phone hears suspend, resume and wakeup only once its start is done** (`host-bare/src/notes.ts:
  183-216`: 0984's mend, the main app's alone), and its suspend has no four-second limit (`notes-host.ts:225-235`).
  The phone bears uncaught errors only after its start (`phone.ts:293-296`); Notes not at all. Goes with S1. *Done (r1221-notes-host).*
- **B7. One file name that is not UTF-8 makes every status throw** (`core/git-native/build/es-git.patch:1495`), so
  every listing and commit: on Linux, a server. *Done (libgit2-kuraa-10): such a file left out of the status and
  said once in the log; in the builds of libgit2 from es-git-326e273-kuraa.10.*
- **B8. A folder in a cloud-synced place opened on a second computer** takes the first's pointer; the first then
  refuses it ("history not here", `hub-folders.ts:116`) though its list's entry says where the history is.
  *Settled (owner, 2026-12-21): refused plainly, saying to share it through Kuraa. A pointer is another computer's where
  the person's folder it names (random for each device, 0705) is unknown here; a folder moved or put back on the
  computer it is of is followed as before. Done (r1221-settled-host), where a service known to Kuraa syncs the folder,
  or this computer's list has it. A computer whose folder was taken all the same may take it back (owner, 2026-12-22):
  only as its person asks, twice, and only where its own history of the folder is here and whole. Done
  (r1221-take-back).*
- **B9. Switching person**: `deviceHub.ts:217-240` sets `running = null` and awaits before signing in; `ensure()`
  (`:163`, outside the turn) meanwhile starts a hub for the person leaving. *Plausible.* *Done (r1221-hub-lows).*
- **B10. Low.** `hub-joins.ts:216,225`: `hostOf(…)!` after its turn (a TypeError). `hub-workspaces.ts:205-209`: a
  close that rejects leaves a workspace listed with no host and no error until a restart. A workspace deleted
  everywhere comes back from a computer that wrote its entry later (*plausible*). `ServerDevices.remove` can race a
  request (*plausible*). A worker's own handles begin again at 2^30 when it starts again
  (`libgitWorker.ts:21`). A pack's stream that fails is told to the worker as its end (`repositoryThreaded.ts:228`).
  A repository opened for each commit not on HEAD with no `collectSoon` (`repositoryLibgit.ts:1274`). *Done in part
  (r1221-hub-lows): all but the workspace deleted everywhere, which needs a design and the protocol raise (`## Not
  decided`).* *Built for protocol 34 (branch protocol-34), not merged until its release: that one, said apart from the entry
  (`deleted:<id>`), so that no later writer of the entry undoes it; opened again on purpose, it is deleted no longer.*

### 1c. The page

- **C1. Rename workspace… acts on whichever workspace is open when the prompt is answered**
  (`workspaceActions.ts:366-372`; `invite()` the same). Other late answers put into the layout with no look at the
  workspace: `renames.ts:71-74`, `App.vue:662-671`, `newFiles.ts:55-72`. Go with R6. *Done (r1221-workspace-owned): the
  scope's `isOpen()` in those five; fileOps' other late answers (`byHand`, `naming`, `act`'s refresh) not yet.*
  *Done (r1221-scope-next): fileOps' late answers, with R6.*
- **C2. At a phone's width nothing says who else is in the document** (`windowRow.ts:69,136`): a width that takes
  information away, where the rule is layout alone. (The recovery and update signs: 0949 has them.) *Settled
  (owner, 2026-12-21): one monogram and how many more ("+2") before ⋯ in the pane's top band, the crumbs giving up the
  room; pressed, who is there; nothing while alone.* *Done (r1221-settled-presence).*
- **C3. Low.** A setting of yours changed before the hub's first answer is undone (`you.ts:266-275`, *plausible*).
  Sync on opening passed over while another workspace's runs (`workspaceSync.ts:176-193`). A PDF in two panes loses
  search's reveal after one closes (`shownFiles.ts`, *plausible*). `kuraa.sync-state`'s `policyWaits` is marked for
  1.2 while its point is 1.1 (`page-kit/src/sync.ts:68`, `points.ts:113`). A popup menu item's `muted` never reaches
  the app (`platform-kit/src/calls.ts:171`). `--component-dev` reads the manifest's old `client` field and adds a
  format's service again at each reload (`hub-components.ts:526-557`). *Done (r1221-page-lows); a `changeYou` that
  fails is still forgotten until the next load (the finding's second half, not in the brief).*

## 2. The kits, before their first publish

What changes or tightens a contract, cheapest while no one outside builds against it.

- **K1. A point's owner taken one way.** The kit and the host take it by the last dot (`pointOwner`,
  `feature-kit/src/extensions.ts:164`), the page by the first: `core/client/src/features.ts:238, 439, 665, 988`,
  `workspaceSync.ts:204`, `surfaces.ts:91`, and `hub.ts:650` on the host. So a component with a publisher's id
  (`acme.words`) can neither offer nor be asked for a page service, and its backup kind turned off is still copied
  from. An author's tests pass, as the fakes do not look. `pointOwner` everywhere; a fixture with a dotted id and a
  page service; the page fake reading what a part offers. *Done (r1221-page-ids).*
- **K2. What a part gives checked once, at its start.** On the page `features.ts:954` takes `contributes` as given, and
  every reader does `c.point.id` inside computeds over all features (`pointsInUse.ts:57`, `surfaces.ts:50`): one
  `false` entry stops navigation, menus, tabs and slots for every component; a command with no `id` the same
  (`commands.ts:57`); an `async` page function starts with nothing, unsaid. On the host a Components-folder component
  is checked for shape, a companion suffix taken already and a `requires` loop only in `new HostFeatures`, which
  throws for every workspace (`features.ts:255-290`, `hub.ts:1097`), and Remove takes effect at the next start. A
  faulty part is one that "could not start", said, the rest going on; `kuraa-component check` and the catalogue's
  trial see the same. *Done in part (r1221-checked-at-start): the page's part checked by page-kit's `checkedPagePart`
  (the page, the fakes, so `check`), the host half as it is loaded (shape, companion suffix, `requires` loop: the
  folder, Add, the catalogue's versions, `check`); Remove at once only for a component that could not be loaded, a
  loaded one's module staying in the process and in open pages until the app starts again. With it, a component from
  elsewhere's credential kept (`CREDENTIAL_NAME` takes `features.acme.words/key`).* *Settled (owner, 2026-12-21): Remove
  stays at the next start and says so; a page part that could not start is said in a line on its component's page. Done
  (r1221-settled-kits).*
- **K3. A loaded page part held to its manifest's id** (`componentClients.ts:89` keeps it by what its `definePage`
  says: a slip runs nowhere, unsaid, and a module naming another component's id runs with that one's `may`). As the
  host holds a host module to `brings`. *Done (r1221-page-ids): held to the features its manifest brings, which the
  host's list now says (a component may bring several: `marks` and `mark-lengths`).*
- **K4. What a manifest names, checked on every way in.** `ctx.create` has no look at the core's own files where
  `edit`, `write`, `rename`, `remove` and `replaceFolder` refuse them (`workspace-context.ts:267-270`):
  `.kuraa/run.json` or `features.json` added by a part that may only add. `kuraa.prosemirror`'s members given with no
  naming asked (`panels.ts:99-128`, `rooms.ts:372`). `ctx.provider(slot)` neither named nor guarded: a citing provider
  that throws fails every document's opening. A format's host service's documented `may` checked by nothing
  (`format-services.ts:44-86`). *Done (r1221-manifest-checks): `create` refuses the core's files as the other ways
  do; every page-kit member marked `kuraa.prosemirror` (frames, the open document, the ⋯ menu, `overEditor`, a room's
  binding, a format's editor module) refused to a part not naming it; `provider(slot)` asks the slot's point named
  (`shell.citing`, which the editor now requires) and is guarded; a format service's `write` needs `workspace.edit`,
  its downloads `network`.*
- **K5. A closed part's context refuses.** Only `serial` does now: a round under way commits after its feature is off
  (the Library's, `components/library/src/links.ts:356`), `every` after the end leaves an interval, `onBudget`,
  `onMemoryLow` and the runs service's listeners outlive the part, a room a page part opened is not closed with it and
  is the core's own object (`runner`, `status()`, `retoken` within reach). One `closed` for each part; every `on…` the
  part's; one pair to open and close a part, used by a workspace's, a person's and a format's service (the ten
  seconds of A8, a thenable, a throw, each handled once). *Done (r1221-part-lifecycle): a call into the host's own
  queue (`create`, `edit`, `rename`, `remove`, `replaceFolder`, `convert`) is refused when made, not again in that
  queue's turn; another component's service a part holds from before, and a file it keeps (`kept`), are left as they
  are.*
- **K6. `uses` of a newer major of a core service answers `null`**, not the older object typed as the newer
  (`component-base.ts:81-82`, `translate.ts:140-148`). The hosts shipped now are the older hosts of the first core
  service to take a major. With it, "is this version served here" as one function for the five that ask.
  *Done (r1221-kit-contract): `servedHere`, the page's `service` held to it too.*
- **K7. One error shape.** Core routes send `{ error, kind }`, a component's `{ error: { code, message } }`, so the
  kind (disk full, permission) is lost under a component's route; every 500 carries the thrown error's own words,
  which can name the host's paths; `allowed()` picks 403 or 400 by the message's wording (`http.ts:676`); `errorKind`
  reads the words of the host's own refusals. `featureRoute` and `formatRequest` pass over `req`'s 428 and
  `noWorkspace`. *Done in part (r1221-kit-contract): the server's web side (core/server's `serverWeb.ts`) still sends
  `{ error: { code, message } }` (`serveTyped`'s `failures: 'coded'`), to be moved with 1001's work.*
- **K8. A page part's address changes with what is served.** It is `/components/<id>/<version>/…`, kept for a year,
  and an update at the same version is let through (`component-sources.ts:177-181`): the page half stays the old one.
  The address made from what was loaded. *Done (r1221-kit-contract).*
- **K9. `kuraa.backup-kinds` named for what it is.** A `BackupKind` is words, a credential and a maker of a repository
  on a site; every kind is a git remote the core syncs. A *git site*; a transport of its own only when a second is
  wanted. With it: the core's errors name the component's page ("Settings › Components › Personal backup",
  `syncGit.ts:64-65`, `backupMaking.ts:80,112`): the kind's label. *Done (r1221-git-sites).*
- **K10. Smaller, each a line or a field.** A download's id under its publisher, claimed, and no code served from a
  `data` download. `FeatureHistory.log` bounded. The history component reads the core's commit subjects by pattern
  (`components/history/src/history.ts:45`): a field. A `@since` held to its point's table (which would have caught
  C3's). One pattern for a point's id and a feature's (four are written). `ctx.service`'s copy of own properties
  said, or a proxy. The device's services reported from the catalogue for each side (`anyPage` is read by nothing;
  `bridge.ts:181` keeps its own list; `device` is declared for the host and never reaches it). Events told to each
  feature without waiting for the one before (`features.ts:1273`), and closed in reverse order. A catalogue's choice
  made over the set, so a version needing a newer component's point is not chosen; such a component said by the point
  it lacks, not "Needs : off". A carried component run from the catalogue kept at its place in the order.
  `folderText`'s two halves chosen as one. `pnpm compat` on a method's parameters, the manifest's schema and `may`'s
  names. The wiki's and the template's words against the code (`kuraa.backups` for `kuraa.backup-kinds`,
  `FORMATS_SERVICE`, `acme-julia`, `brings.devices`, "nothing of it runs", feature-kit's opening comment). *Done
  (r1221-git-sites, r1221-kit-checks): the runtime half (a download's id, `log` bounded, the commit's parts a field,
  `ctx.service` a proxy, the device's services from the catalogue, events and closing, the catalogue's choice over the
  set, the carried component's place, `folderText`) in r1221-git-sites; the checking half in r1221-kit-checks: `pnpm
  compat` holds each `@since` to its point's table, published or not, a method's parameters as a function's (a
  contribution point's token compared as what components give), and the manifest's JSON Schema, kept beside the
  declarations, and `may`'s names against the last release's; one pattern for a feature's id and a point's, the
  kernel's (the session's copy held to it by its test, as it imports no package of Kuraa's); the words mended. *And
  (frozen-downloads) a component from elsewhere built before the prefix (it names `kuraa.host.downloads` below 1.3, or
  not at all) keeps its plain download ids (0434), but for one that a component loaded already has.* *Settled (owner,
  2026-12-21): a component's own point may be dropped, told by `pnpm compat` and not refused, published or not. Done
  (r1221-settled-kits), with a download's id under its publisher a minor of its point (`kuraa.host.downloads` 1.3).* *Settled (owner, 2026-12-22): the
  page is given `platform.notify` as it is told it, 1.3, `clear` and `withdraw` among it, each the page's person's
  alone. Done (r1221-search-notify); not tried on an iPhone.*

## 3. One rule where there are two

- **R1. "May this person change this path", asked by all, alike.** The core's own `FILES.create`, `folder`, `move` and
  `delete` do not ask (`http.ts:453-539`), nor a live room (`host.ts:871-881`); the page's hiding is the guard. The
  askers that do ask differently: the gate `mayChange` with the space and what lies beside, `access().canWrite`
  without, `mayMake` and the room's `Access.mayWrite` not `mayChange` at all. No device is left apart (the others'
  gates keep theirs, the maker's file goes back when the merge returns), but the person learns after, by `notKept`,
  not as they save. One `mayChangeHere`, on every local way to a commit. *Done in part (r1221-may-change-here): the
  live sessions' `Access.mayWrite`, which edits a device takes from another, left as it is: made `mayChange`, it
  needs the protocol raise.* That too, and the rooms brought to one text once every device has heard of a changed rule; what its
  person wrote before their device heard, and no one took, is kept on that device among the file's changes not kept, and they are told (asked again where the others are too busy to answer):
  *Built for protocol 34 (branch protocol-34), not merged until its release.*
- **R2. The host's routes gated by their declaration**, as the hub's are: `managePerson` for credentials, invites,
  running code, "a shared workspace" and "owner or admin" are lines in handlers. Six handlers read a body with no
  schema (a `null` body is a 500); `Taking` lets a schema ask more than the declaration; path parameters decoded once.
  *Done (r1221-routes-declared): host-gates.ts's `running`, `invites`, `shared`, `admin` and `person`, each named in its
  route's declaration and checked by the table before it reads anything; what depends on what is sent (a credential
  kept here, a tool that is a download, a pairing code's kind) stays its handler's.*
- **R3. One confinement of a workspace path.** run-kit's `readWorkspaceFile`/`writeWorkspaceFile` are a second one (no
  `.git` refusal, written in place), in a contract the core imports and uses for `.kuraa/workspace.json`; an engine
  writes beside the host's queue. And `exists()` takes any error for absent (`base/files.ts:397`), against 0832's
  `isThere`, on the saving path. *Done (r1221-one-path): one confinement, the kernel's Node half (`@kuraa-writer/kernel/
  workspace-paths`, `/write-whole`: the host's and run-kit's, built into the kit), run-kit's helpers thin uses of it; an
  engine's manifest written and committed in the host's turn (`PackageContext.write`, `kuraa.run.engines` 1.2), a tool's
  record too; the saving path asks `isThereAsync`. Code an engine runs in its session still writes the workspace as any
  program does, heard as an outside change.*
- **R4. A room named by the disk's spelling everywhere**, not in `room()` alone (`room-opening.ts:49`): where git and
  the disk spell a name apart, a rename or delete misses the room. *Plausible.* *Done (r1221-one-path): the room table finds a room by any
  spelling the workspace's disk takes for its path (`namesFoldedBy`: case asked of the disk, accents' form by the
  system), for every look by path and by folder.*
- **R5. A refusal read by its code.** Your role on a server is decided by matching "not this server’s owner" in the
  words (`yourServers.ts:730`, against `server/src/paired.ts:133`), and server and app update apart. And a server's
  entry in your settings is one value of many fields, read outside any turn and written whole (`yourServers.ts:374…612`):
  a key for each field written apart. *Done in part (r1221-routes-declared): the server says `no-role` by its code with
  every refusal for want of a role, and the app reads the code (the words only from a server before it); each change of
  an entry made on what it is in the store's turn (`changeServersBy`), so this device's writers no longer write over each
  other. Left: a key for each field, for two computers of yours writing one entry at once: its keys sealed and signed
  as the entry is (0661), the carry given the settings key, and two versions reading the store apart, so with the
  protocol raise (`## Not decided`).* *Built for protocol 34 (branch protocol-34), not merged until its release: that one too
  (`serverEntry.ts`), as said there.*
- **R6. What is the open workspace's, owned by one thing made again as the workspace changes.** It is reset by hand in
  `leaveWorkspace`, which misses `lastClosed`, held reveals, carried edits and the live maps, and `chosen` can change
  without it (`workspaces.ts:126,143`). This ends A14, C1 and their kind, and goes on with `ShellState` (0635): the
  members that come late (rooms, panes, the tree, select) made its own first. *Done in part (r1221-workspace-owned): the
  first step, `WorkspaceScope` (workspaceScope.ts) in ShellState, made anew as the workspace chosen or its address
  changes, holding the pane last closed, held reveals, carried edits, the live maps and the renames on their way, the
  leaving done by it; the late members made its own, and the rest per workspace (`joined`, the tree's timers, the drafts
  and documents made here, `shownDrawn`), are the next steps.* *Done (r1221-scope-next): the panes joined where one is
  seen at a time (joinedPanes.ts, kept unjoined for their workspace), the file list's timer, `shownDrawn`, the drafts and
  documents made here, and fileOps' names given by hand, the open workspace's scope's (a kind may say its `leave`); a
  file action answered after another was chosen does nothing in it; the panes, the file list's parts and the rooms
  members of ShellState (select was), App.vue's lambdas and `roomsLate` gone. Undo's stack is as it was (`## Not
  decided`).*
- **R7. "On for this person" said by one function, for page and host.** The page decides it; the host reads the switch
  three ways for backups (`host.ts:716`, `hub.ts:649`, `backupMaking.ts:42`), none as the page does. See `## Not
  decided` 1. *Done (r1221-off-for-you): feature-kit's `onForYou`, the page's and the host's; the host keeps a person's
  feature off for you wherever it serves you alone (its workspace part, part for you, routes, rounds and contributions),
  this device's exceptions kept by the hub so that it can.* *Settled (owner, 2026-12-21): the device's own services
  (the system's search, models run by its app) are held to it too. Done (r1221-settled-host).* *Settled (owner,
  2026-12-22): System search switched off, for you or on this device, takes out what it gave the system's search, its
  person's alone; not as the app stops or is updated. Done (r1221-search-notify): a feature's `offForPerson`
  (`kuraa.host.person` 1.1), asked once its part has closed and each time the host starts with it off.*
- **R8. Carries placed by what they change**, not by who calls them (A2 is what follows): the workspace's where `Peers`
  starts. `runScope` stops at a carry that failed where the order matters; a lowest version carried from, said at the
  start; the `holder` scope has no carry. *Done (r1221-carries-turns).*
- **R9. A device's work one at a time, written once.** "One at a time for each device, again if asked meanwhile" is
  written six times and differs just where A16's two are. With it, between the two ways history moves: sealed refs
  take their turn for room on the disk and count their uploads, as plain packs do. *Done (r1221-carries-turns).*

## 4. Core or component

**Out of the core:**

- **M1. A device's options for running code.** `settings.ts:397` makes the one switch the engines `['r']`, `rImages`
  is a core setting drawn by `SettingsHost.vue:220`, `http.ts:303` takes a run with no header for R: an engine from
  elsewhere, on for the device, is turned on by `--engine` alone. An options schema on run-kit's `Engine` and
  `Environment`, kept by the hub; the engines on are the engine components on for the device; a carry. *Done
  (r1221-engine-options): the schema the manifest's `options`, 1001 §4's (a list of words and a program, given only where
  Kuraa starts, added), not a Standard Schema on run-kit's types, so that it is drawn and read with the component off;
  kept in the hub's settings (`componentOptions`), drawn on the component's page under This computer, `--option`
  (`--r-image`, `--podman` its spellings until 0.39), the carry `r-images-an-option`; a run with no header the engine's
  named.* *Settled (owner, 2026-12-21): no second schema on `Engine`; Podman's build limit in minutes; a server's set by
  `kuraa server components`. Done (r1221-settled-server): `buildMinutes`, its carry `podman-build-minutes`; the options
  of what runs code kept in the server's settings, for its hub and its server devices, `--option` winning.*
- **M2. The page's chunk runner** (`core/client/src/runs.ts`, `run-states.ts`, `code.ts`, the `ChunkRunner` in
  `rooms.ts`: about 670 lines, made with every room, `code` on or off) into the Code component: a room's word for a
  feature, the run routes. Before `kuraa.code` is an interface to keep. *Done (r1221-chunk-runner).* *Settled
  (owner, 2026-12-21): the runner's types in Code's contract before the kits' first publish. Done (r1221-settled-kits):
  `kuraa.code` 2.0 is the open document's session alone (`KURAA_CODE_2`), 1.2 served through its translation.*
- **M3. The Markdown format's commands and its conflicts.** `appCommands.ts:152-153` lists `insertTable` and
  `nextConflict` as the core's, `PaneGroup.vue:349-352` draws the conflicts bar: entered by the format through
  `shell.menus`, the count a mark the format gives. Ends A13. *Done in part (r1221-format-commands): the commands are
  the format's editor module's `menu` (`kuraa.prosemirror` 1.9, not `shell.menus`: a format runs no page part), listed
  only where the open editor has them; the conflicts bar stays the core's, its Next the format's command. Left for the
  owner: the count as a mark (a format gives no page-side marks, and a mark has no count or action).*
- **M4. Work between devices behind a point.** `peers/work.ts`, `workElsewhere.ts`, `waiting.ts`, `offers.ts` know
  chunk runs and renders by name; what is the core's is "ask a device that offers X, who may ask, how many at once".
  `yours`/`yours-answer` could ride it. A11 is in the general part. *Done (r1221-work-point): the host gives the peer
  layer its kinds of work (`WorkGiven`: offers said and read, whom for, what is asked read and done), runs
  (`run-work.ts`) and renders (`render-work.ts`) the two there are, and the runs that wait for a device are the host's;
  the messages as they were. Left: `yours` stays as it is, as riding `work` would change its messages, and a kind of
  work given by a component, which needs a point of its own in the host kit.*
- **M5. Smaller.** The shapes language (`format-kit/src/shapes.ts`, 1,302 lines) to `@kuraa-writer/shapes/contract`,
  and `pdf-marks.ts` out of feature-kit to Devices' contract. The Markdown reader in `kernel/readable.ts:25-95` to the
  format's contract, at feature-kit's next major. The author written into exports (`render-author.ts`) to the
  renderer. `'pandoc'` as the one interchange keyed on in the core (`renders.ts:485,573`), said by the renderer and
  the type. `core/own-components` names four brokers' points and sixty ids in `ORDER`: two manifest fields.
  `serverAdd.ts` (the server's administration, twenty kinds of request) and `yourServers.ts`'s admin client with the
  server, `peers/` keeping `add`. Features' settings held as fixed keys of yours (`you.ts`: `reportsTo`, `editorsOff`,
  `formatBar`, `shortcuts`, `theme`) under the feature that reads them. *Done in part (r1221-renderer-parts): the
  author by the renderer (`RenderRequest.author`, `takesAuthor`: `kuraa.run.renderers` 1.3; render-pandoc's and
  engine-r's each their own), the interchange by its name in the type (`interchange`, `kuraa.format` 4.13, `toPandoc`
  read as its `pandoc`) and the renderer (`reads`), the own components' order and brokers from their manifests
  (`after`, `broker`). Left: `readable.ts`,
  the features' settings held as fixed keys.* *Done in part (r1221-server-admin): the server's administration beside
  the peer layer (`serverAdmin.ts`, `yourServersAdmin.ts`), `peers/serverAdd.ts` keeping the connection and `add`,
  `keep-settings` and `claim`. The fixed keys wait for the protocol's next raise: a device before reads the old key alone.
  Only `formatBar` has a feature that reads it.* *Done in part (r1221-contracts-out): the shapes' language in Shapes'
  contract (`shapes.definitions` 1.2), its old name served until 0.39 for Khaani 0.1.1; a tablet's marks in References'
  contract, given by Devices' too, as Devices depends on References and not the other way.* *Built for protocol 34
  (branch protocol-34), not merged until its release: `formatBar`, the text editor's setting for you. Its command and its line
  in the document's menu stay the shell's: a component's command cannot say a place in the menu bar, nor a line there its
  tick. `theme` and `shortcuts` stay the core's.*

**Into the core:**

- **M6. Document ids.** The convention is the kernel's, the giving Links' (`components/links/src/index.ts:365`), and
  the core's import across workspaces throws "Turn Links on" (`imports.ts:122-123`); four more components make ids on
  their own. Given by the core, as a folder's order came to be. *Done (r1221-document-ids).*

**Stays, having been looked at:** the run and render broker (it names no language or tool, and stands between a
workspace and the machine), backups' syncing, publications, imports across workspaces, images, themes and fonts
(`fonts/` is 5.7 MB of faces, a published list), health, disk use, reports, the policy, the gate, the signer, links,
transports, gossip, meeting, letting go, accounts and the sign-in pages, the layout, file operations and their undo,
the keys' dispatch. Not worth it now: outside links as a component; the notes kind of workspace; the shortcuts sheet;
espeak's runner in the Bare host; recent files, the browser's trail, the version's notices; pairing words (when a
second way to hand a line over is wanted).

**A server's own:** its push relay and reports inbox become components, and a server takes them:
[1001](1001-a-server-takes-components.md).

## 5. Structure

- **S1. The Notes host on what the hub has.** It is a second `SyncHost` and has none of what the hub gained: carries
  (A2), bearing errors, a log file, memory and the network told, the early suspend handlers (B6). Built on one start
  that every device's host passes through (`deviceEntry`, which the `kuraa` host goes round too), or held to a list of
  what it must match. *Done in part (r1221-one-start): built on one start (`deviceStart.ts`) that the desktop's, the
  phone's, the `kuraa` host's and the Notes host's entries pass through; the Notes apps (notes-mac, notes-ios) did not
  yet tell their host memory short or the network changed, which it now hears.* *Done (r1221-settled-presence): both
  tell it.* *Settled (owner, 2026-12-21): the
  `kuraa` host and the desktop app exclude each other on one data folder, a refusal naming which runs. Built, taken
  out again (r1221-settled-host) for what it does where `kuraa` runs as a service, and confirmed by the owner
  (2026-12-22): the desktop app does not start beside it. Done (s1-one-program-per-data-folder); a refusal is not the
  version's failing: an update's first start refused is neither gone back from nor marked bad, in the app (`Trial`,
  `hub_refused`) or in `kuraa` (`uncountStart`).*
- **S2. A link's life as a state.** It is some ten flags on five objects, `Hearing.heard` 200 lines of early returns.
  And `Peers` as the way in: 49 modules of `peers/` are imported from outside it, and `host-ports.ts:207` types
  `peerRooms` as the concrete `Rooms`. *Done (r1221-link-state).*
- **S3. A sealed-refs pack not held whole in memory** (`peers/sealedRefs.ts:393, 540, 560, 1226`, with no bound of
  size): built without the binary files in the first place, sealed part by part. Before a large workspace meets a
  phone. *Done (r1221-sealed-pack-parts).*
- **S4. `http.ts` (1,351 lines) left to HTTP**: git's smart-HTTP backend (140 lines), a document's history and the
  file list's assembly into the layers below, one a merge. `host.ts`'s runs and renders for other devices, the peers'
  life and `startBackups` each a module. `App.vue`'s who-you-are at the start, held deletions, join and unjoin. *Done
  (r1221-http-split, r1221-app-parts): `http.ts` and `host.ts` (`git-http.ts`, `history.ts`' `documentHistory`,
  `file-list.ts`' `fileTree`, `device-work.ts`, `syncing.ts`, `backups-kept.ts`); `App.vue`'s, each a composable taking
  ShellState (`whoYouAre.ts`, `heldDeletions.ts`; join and unjoin `joinedPanes.ts`, since R6).*
- **S5. The repository's contract as what is checked.** Packs taken in never reach the "long" worker
  (`repositoryThreaded.ts:367` asks `own !== null`, and a quarantine's repository is the worker's); `timeoutMs` is
  dropped by the git program where progress is asked (`gitProgram.ts:164`); `setRefs` says "at once" over writes made
  one by one; `tmpDir` and `staged()` are left from the git program; three layers stand for a repository by `Proxy`. *Done
  (r1221-repo-contract): a quarantine, and all that is asked of it, on the worker for the long calls; `timeoutMs` kept to
  with progress too; `setRefs` says what it does (all looked at first, then written one after another); `tmpDir` and
  `staged()` gone; where each member of the contract is done is one list the types check, and why each `Proxy` is said
  there. The notes host still takes a pack in on its own thread (0601).*
- **S6. Small stores kept one way.** Five keep a small file, each with its own queue; `SettingsStore` drops on saving
  the fields this version does not know; `deviceEntry.ts`'s kept address is not written atomically. *Done (r1221-stores-leftovers): one
  store (`JsonStore`: read where there, changed in the file's one turn, `inTurn`, written whole, what is not what it should
  hold set aside) for the hub's settings, its reports, a hub's address and a device's links, `writePrivate` and the
  settings keys' ring in the same turn; `SettingsStore` keeps a newer version's fields. Across processes no lock: not one
  file of two processes as things are.*
- **S7. Left behind.** `TRANSITION(0705, until 0.31)` in `devicePeople.ts` and `deviceHub.ts`, `TRANSITION(0802, until
  0.33)` at `signerCore.ts:405`. Six routes no page asks (`HUB_PEOPLE.signInNew`, `show`, `signInAlso`,
  `HUB_SERVERS.open`, `OUTSIDE_LINKS.sync`, `TOOLS.parts`). `sites` and `site-ghost` among `core/host`'s
  `dependencies`. `turnAwayOlder` and the workspace floors, which nothing can reach while the floor is the protocol.
  `HookBus`'s veto half. The accounts' file's three readers; "who may use this server as a device" written twice. *Done in part
  (r1221-stores-leftovers): 0705's move dropped; five routes out (`OUTSIDE_LINKS.sync` kept: three tests of other
  features sync by it); `sites` a devDependency, `site-ghost` not named; the floor's rule written and the dead branches
  marked; the veto half gone; the accounts' file read by `accountsKept` alone and the device rule written once
  (`mayHaveDevice`). `TRANSITION(0802)`, which 0980 kept, is no transition: dropping it loses lockboxes sealed
  `xwing-1`, so the code stays for good, unmarked (r1221-settled-kits).*
- **S8. Keys heard in one place.** Six hear a key, a clash kept off by a list of taken keys; three widths (640, 700,
  900 px) decide behaviour; each setting of yours wired by hand in four places (a table `you.ts` walks). *Done
  (r1221-keys-one-place): `pageKeys.ts`, where each registers and a clash is refused as it is made (⌘Y, the app's redo,
  now refused a component too); two widths, 700 and 900 px (`widths.ts`), Settings' 640 ([0879](0879-settings-on-a-phone-a-list-then-a-section.md))
  now 700; `yourSettings.ts`, and a change that did not reach the hub sent again.*

## The order

Each item a branch of its own with the test that shows it, merged one at a time, two at once, as 0831's were.

1. **§1a and §1b**, A1 and A2 first (A1 by its test; A2 before the carries due at 0.36 are dropped).
2. **§2**, beside the first, as it touches other files: K1, K2, K4 first.
3. **§3**; R1 and R6 first.
4. **§4**, M1, M2 and M3 before the kits' first publish; M6 with them.
5. **§5** as time allows, S1 and S3 first.
6. **[1001](1001-a-server-takes-components.md)** beside §4, after K5's one pair to open and close a part.

## Not decided

- Whether the host keeps to "off for you". A person's feature's workspace part, person part, routes, rounds and
  contributions to the core's points run whatever the person chose (R7; 0592 decided against on cost alone, Kuraa's own
  being cheap, and did not weigh a component from elsewhere writing while off, nor the template's README telling
  authors "nothing of it runs"). Kept by the host wherever it serves one person, or left and the README mended.
  *Settled (owner, 2026-12-21): kept by the host, wherever it serves one person; R7 builds it.*
- Whether the lowest protocol stays the protocol. `MIN_PROTOCOL` is `PROTOCOL` (33, `peers/link.ts:153,178`), so
  nothing older syncs and any raise cuts off every device not yet updated, against the stated rule of syncing with the
  release before. It bears on A1: an old device says "cut" where a new one would wait, and two versions that judge one
  history apart must not sync, which is a raise. A6's number and A11's id are added fields and need none, where the
  wire passes over a field it does not know (it does: every kind a loose object, `peers/messages.ts`). *Settled (owner, 2026-12-21): kept as it is, for now; the
  written rule and the code that nothing reaches (S7) brought to say so, and what raises the protocol gathered into
  one release.*
- Whether a server takes contributions: a point for its web routes (a fixed table, `server/src/web.ts:627`) and one
  for its requests (`Paired.answerAs`). Without them nothing of a server's can be a component, Kuraa's or another's.
  *Settled by [1001](1001-a-server-takes-components.md): it does, the reports inbox and the wake relay the first two.*
- Whether a component's own point may take a new major. A kit's older majors are served through translations; a
  component's point has one version (`features.ts:294-299`), so with components released on their own (0944) a new
  major turns every component naming the old one off. A new point each time, said in the wiki, or `provides` naming
  the majors still read. *Settled (owner, 2026-12-21): a component's point never takes a new major; what breaks it is a
  new point, the old one served while its owner cares to. Said in the wiki, and refused by `kuraa-component check` and
  `pnpm compat` (with K10).* *Done (r1221-kit-checks): `pnpm compat` refuses it of Kuraa's own, published or not;
  `kuraa-component check` against the version published (`--published`, or `pnpm compat`'s record of Kuraa's own).*
- Where who else is in the document is drawn at a phone's width (C2). Neither place it has is free there: the lower
  right is the formatting bar's (its band at the page's foot) and the keyboard's, and the page's top band holds the
  drawer's button, Back and Forward, the crumbs and ⋯. One monogram with a count ("+2") before ⋯ in the pane's top band,
  the crumbs giving up its room (suggested); a count on the drawer's button; or the lower right as on a computer,
  lifted above the formatting bar and hidden while the keyboard is up.
  *Settled (owner, 2026-12-21): the first of these.* *Done (r1221-settled-presence).*
- Whether a file action of a workspace left can be undone on coming back to it (R6). Undo's stack is the window's,
  let go of as another workspace is chosen (fileOps.ts), and an action answered after the switch now keeps no step (it
  had been kept on the next one's stack, acting on its host). A stack for each workspace, kept with it as its panes are
  (its steps holding their host), would let ⌘Z undo there what was done before leaving it; or as it is, undo reaching
  only what was done since the workspace was last opened. *Settled (owner, 2026-12-22): as it is. The files may have
  changed meanwhile, and what was deleted can be had back from history.*

- How a workspace deleted everywhere stays deleted (B10). The deletion is a sealed value of `workspace:<id>` like any
  other (`yourWorkspaces.ts` `deleting`), and the later entry wins whole (`you.ts` `mergeYouFile`), so a computer
  offline that rewrites the entry later (a rename, its servers, the hourly `heldHere`) offers it again everywhere. A
  key of its own (`deleted:<id>`, never overwritten by a writer of the entry), or a rule that a deletion wins the merge
  (which the merge cannot see without the keys, the values being sealed). Either has two versions judge one store
  apart: with the protocol raise. *Settled (owner, 2026-12-22): a key of its own. Built for protocol 34 (branch protocol-34),
  not merged until its release: sealed as the entry is and signed by the computer that says it, kept for good; a carry says
  those from before so.*

- When a server's entry in your settings is split into a key for each field (R5's rest). An older computer of yours
  reads the fields in the entry and writes it whole, a newer one reads the keys: what one writes the other does not see
  (a workspace handed again, a role turned back), so it comes with the protocol raise, or with a transition writing both
  (which keeps the whole entry's race among older computers). Suggested: `server:<key>` keeps the line (name, where,
  paired, account, keeps, device); `server:<key>/role` (with `recovered`), `/handed`, `/joined`, `/kept`, `/sets`,
  `/new`, `/name` apart, each sealed and signed as the entry is (`sealedEntryOf`, `serversSaid`, settingsTaken.ts read
  them); read from its key where there is one, else from the entry (a TRANSITION), `handed` and `joined` as the union of
  both; a carry splitting old entries, its `settings` context given the settings key and the signer. *Built for
  protocol 34 (branch protocol-34), not merged until its release, but for this: each field is under the pairing it was
  written for (`server:<key>/<when paired>/<field>`; where it is reached, `recovered`, what it keeps of yours and
  whether it is your device apart too), and a removal is said under a key of its own (`server:<key>/off`), so that what
  a computer that was off writes late of a server removed neither brings it back, nor counts once it is paired again. A
  workspace handed or joined is a key of its own, only ever added, so two at once both stay. Old entries are read, not
  carried: nothing waits for the settings key, and at no moment is what was handed not known yet. A server written by a
  computer of yours since removed stays (0673, point 6), signed again by one that had taken it (owner, 2026-12-22:
  a server a stolen computer added stays too, until taken off your list).* *Done, in 0.37.0.*
- Whether a removal says which space each tip is of (A1). `inSpaces` is one list for all of them, so someone who reads
  one space may wait up to an hour on a tip of another they do not read, before a removed person's work there is
  refused (since 1013's review of 22 December it waits with no end, and is not refused: a refusal resting on a commit
  not here took the person's work out for everyone). Said per space there is no such wait, but every member, and a server carrying the workspace, is told which
  space each tip is of; 0959's `cutoff` tells that already, of the spaces a removal leaves open alone. It changes what
  is signed: with protocol 34 or at a later raise. *Settled (owner, 2026-12-22): not said; one list, as built.*

## Later

- A removal made on a device still waiting for the workspace's history names no commits, so nothing of the removed
  person's counts by it (A1): made to wait, or refused there, without stopping someone from leaving such a copy. *Done in 0.37.0:
  refused there (`cutoffFor` in node.ts), leaving too, until the history is here.*
- A first copy refused for want of a commit that says whether a removed person's work still counts (A1) stays refused
  if that commit never comes; it could be taken as its sender holds it.
- What the readers did not reach: the identity's move (`peers/holder.ts`) and a space's keyring's epochs, `signerPipe.ts`,
  `sealing.ts`, `boxKey.ts` and most of `core/signer`; the transports (relay, TCP, LAN, tunnels, wake) and
  `peers/letGo.ts`; recovery, succession, spaces and the hub's server files; parts of `server/src/accounts.ts`; the
  iOS and Android shells beyond suspend; es-git's own Rust (`core/git-native` holds Kuraa's patch on it), so a
  handle's life under a fetch and a panic crossing into Node.
- History synced by tips alone (0227's): the tracking refs of every remote said as haves, which mends two devices that
  each synced through a server and never with each other.
- No check of a page's version against its host's: a browser tab kept open across a server's update. *Done in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
- A table of which release speaks which protocol, and whether its floor moved, in a file a person and
  `serversLeftBehind` both read; the prose of `peers/link.ts:56-153` in the records.
- `core/editor`'s contract holds points of two owners (the editor component's and the core's): with that contract's
  next break.
- run-kit as the shape of what exists: outputs are knitr's (a closed union), an environment a container runner, the
  engine handed the environment and the operator's options untyped. With a second engine or environment from
  elsewhere. *Known limit.*
