---
status: in progress
area: process
---
# 0613 · What the core review of 10 December found

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0969](0969-the-page-and-the-app-hold-what-they-are-given.md).
<!-- /made -->

> Follows [0249](0249-what-the-audit-leaves-open.md) and [0474](0474-what-the-core-still-held-of-components.md),
> on [0418](0418-the-core-the-shell-and-surfaces.md)'s line between fundamentals and built-in elements.

**Status: accepted; a list being worked through.** The owner asked (2026-12-10): *"Do a complete review of the core
architecture. Identify any bugs or structural inefficiencies. If there is anything that is currently in core that
should be moved out, or if there is any way to better encapsulate different core functions, please suggest it."* Then,
of the report: *"Do everything you suggest, in the order you gave."*

The report (outside the repository: `field-notes/kuraa-core-review-2026-12-10.md`) was read on `main` at 3e356854f by
five reviewers, one per area: the hub, persistence, peers, the shell, the desktop. Nothing was run. What it found is
here, by the report's own names, so that it is kept in the repository. Each item is struck by the change that does it,
which names its commit or its own record. The order is the report's: privacy and security, then sync, then structure
that removes kinds of bug, then moves out of the core, then the large files split.

## 1. Privacy and security

- **H1.** Undoing a delete commits a space's file onto the workspace's own branch: the delete took it out of its space,
  so on its way back `spaceOf` no longer knows it (`http.ts` restore, `deleted-files.ts` `putBack`). *Done (spaces-history).*
- **H2.** A branch switched outside the app never rewrites the spaces' files (0066 promises it does): the old branch's
  stay, are no longer excluded, and the outside sweep commits them to everyone, or the old bytes onto the space's new
  branch. *Done (spaces-history).*
- **M1.** `commitToBranch` asks the spaces of the branch checked out, not the room's. *Done (spaces-history).*
- **2A**, for all three: one `historyOf(path, branch)` in `spaces.ts` that every writer asks. *Done (spaces-history).*
- **M4.** A link (`?host=…&token=…`) points the web page at any server, which can then ask for the identity line. *Done (page-checks).*
- **L5.** A peer's presence colour is bound to CSS `background` unchecked (`url(…)` fetched by every viewer); the same
  for annotation and workspace colours in components. *Done (page-checks); the components' colours were
  already checked where read (comments' `--kuraa-mark`, codebooks, graph groups), now bound as `backgroundColor` too.*
- **L1.** Putting a workspace's folder away is not owner-only, though deleting the workspace is. *Done (hub-gates).*
- **L2.** `ctx.edit` lets a component change the core's own files (`.kuraa/features.json`, `run.json`, order files). *Done (hub-gates).*
- **L3.** A request to a workspace still opening is buffered whole, before the token is checked, with no limit. *Done (hub-gates).*
- **L4.** The hub's CORS reply does not allow PUT. *Done (hub-gates).*
- **M8.** A session that runs out by time keeps its WebSocket (0249's item, worse on a shared computer). *Done (hub-gates).*
- **M9.** A link not yet accepted can send 16 MiB frames, each parsed, on 64 links at once. *Done (link-frames, [0615](0615-frames-under-the-connections-limit-and-before-hello.md)).*

## 2. Sync

- **H3.** `welcome` and `answerWant` send every record in one message; a frame over 16 MiB closes the link (secret-stream's
  limit), so a workspace past about 25,000 records can no longer be joined, and a member can push it there. *Done (link-frames, 0615).*
- **M2.** A commit made outside the app on the branch checked out is never announced (0249's slow outside commit). *Done (repo-robustness).*
- **M3.** Links (symlinks) get into the workspace's own commits through `stageInto`, and every other device refuses them. *Done (repo-robustness); 0618.*
- **L6.** The index updated after HEAD moved can throw, and the commit is then never announced. *Done (repo-robustness).*
- **L7.** Files written whole without `writeAtomic`: `.kuraa-order`, pasted images, `.git/info/exclude`, room marks, and
  two more. *Done (repo-robustness).*
- **L8.** Nothing keeps two hosts off one workspace's folder. *Done (repo-robustness); 0618.*
- **L20.** A commit signed by `git commit-tree` (`commit.gpgsign`) has no time limit. *Not a bug: `git commit-tree` does not read `commit.gpgsign` (plumbing: only `-S` signs; tried with git 2.55), so it never waits on a pinentry. But so it never signs either: where the git program is, Kuraa's own commits are not GPG-signed, though 0285 and 0346 say they are. Left for the owner (signing them would want this time limit then).*
- **L21.** Packs deleted by `tidy` stay mapped in the other libgit2 thread. *Done (repo-robustness).*
- **M5.** The notes app's worklet decodes each chunk as UTF-8 on its own, so a character split between two is lost. *Done (desktop-robustness): one JSON-lines reader, `@kuraa-writer/host/json-lines`, for the notes and phone worklets and the desktop's hub; the notes app's lines written one after another.*
- **M6.** Downloaded code that never answers is never marked bad. *Done (desktop-robustness): code on trial late to answer (2 min) or to start its hub (5 min) has not started.*
- **M7.** A join or copy ending after its hub closed opens a host nobody closes. *Done (lifecycle, [0617](0617-a-lead-handed-on-signed-and-a-hub-closing-stops-its-joins.md)).*
- **L9–L12, L23.** The desktop: a dead shell leaves its hub closing without end; update checks stopped by a timeout; the
  platform's versions behind platform-kit's; links and menu bar items reaching the wrong person's window; joined pages
  given the dictionary and speech; the hub's token in a browser's history. *Done (desktop-robustness). Of L9, `clearLocks` runs only on a server, which holds its folder alone (`server.lock`): not a bug on the desktop; its hubs now hold the data folder (`hub.lock`) and go a minute after the shell, their programs' groups ended.*
- **L13–L15.** The peers: resume racing suspend; an append to the base that failed never tried again; `lead` and `pass`
  taken unsigned from any writer. *Done (lifecycle, 0617).*
- **L16–L19, L22.** The shell and the hub: caret places lost on switching workspace; a component's page part that
  failed to load never tried again; links from other apps naming files by rules of their own; stale answers after a
  switch; closed hubs kept reachable. *L16–L19 done (shell-fixes); L22 done (lifecycle).*

## 3. Structure that removes kinds of bug

- **2B.** One commit builder (0249 counted six; there are eight), in `Repository`, with one rule for links and modes. *Done (commit-builder, [0623](0623-one-commit-builder.md)).*
- **2C.** The policy evaluator from before the base (0078's, about 430 lines) retired for `policyInOrder(movingOrder(…))`. *Done (one-evaluator).*
- **2D.** Every peer message checked once by its schema as it arrives (`PeerLink.deliver`); one JSON-lines framing; the
  signed texts still built outside the kernel moved into it. *Done: the messages and signed texts by peer-messages
  ([0621](0621-every-peer-message-checked-once.md)), but for serverAdd's proof, whose bytes a signed text cannot make;
  the one JSON-lines framing by desktop-robustness, in TypeScript and the notes app's writes.*
- **2E.** The hub's routes in a table, each with its gate. *Done (hub-routes): `hub-routes.ts`, gates `token`, `owner`, `yours`, `seat`, `add`, checked by the table before a route reads what is sent; the hub's methods keep their own checks for their other callers.*
- **2G.** The duplications: the two component contexts, the person callbacks, the app's own files, notes-host's copy of
  integrate, the desktop's and phone's entries, the data folder and keys in two languages. *The app's own files done (file-lookups, [0619](0619-the-apps-own-files-said-once.md)).* *The two component contexts and the person callbacks done (component-contexts): one `componentBase` both contexts extend (`component-base.ts`; a notice refused as `NotAllowed` by both, a credential's declaration checked once, `onContributions` stopped with the part's others), and one `PersonScope` (`person-scope.ts`: the hub's, else the host's own) taken by `HostOptions.person` and by your identity's routes (`PersonHere`), no `Host` made up for them.* *Notes-host's copy of integrate done (persist-waste): `bring-in.ts`, `bringByRef` and `commitInTheWay`, which both hosts call (the notes app's commit of a file in the way, new and not read as text, now named as Kuraa's: Create, not Edit).* desktop's and phone's entries, the data folder and keys in two languages, and Apple's services' ids (golden strings) done (device-entries, [0624](0624-the-device-apps-glue-said-once.md)).* two component contexts and the person callbacks done (component-contexts): one `componentBase` both contexts extend (`component-base.ts`; a notice refused as `NotAllowed` by both, a credential's declaration checked once, `onContributions` stopped with the part's others), and one `PersonScope` (`person-scope.ts`: the hub's, else the host's own) taken by `HostOptions.person` and by your identity's routes (`PersonHere`), no `Host` made up for them.*
- **2H.** The wasted work: file lookups by Map in the client, `git status` by pathspec, spaces read by the commit's
  changes, header caches made one, references rewritten from the index, seats' sessions in memory, polling replaced by
  the change feed, the desktop's reader thread. *File lookups by Map done (file-lookups).* *Seats' sessions in memory, polling replaced by the change feed, and the hub's list's own ids done (feed-seats, [0622](0622-devices-backups-and-downloads-on-the-change-feed.md)).* *`git status` by pathspec, spaces read by the commit's changes and references rewritten from the index done (persist-waste): the outside sweep, `commitInTheWay` and the index's one document ask git of their paths alone (`status` and `files` with `paths`); a commit into a space brings the spaces' index up to date from what it changed (`Spaces.took`), read whole only on a branch switched, a start, a history brought in, a file moved between audiences, or a commit that may change which ref a space is read from; `rewriteReferences` reads only the documents the index says name what moved (`WorkspaceIndex.references`), and `document(path)` reads that one alone. The exclude block keeps one line a space file: a shorter form (a folder's pattern) would hide a file put there later, which is the workspace's own; asked by pathspec, only the scope's files are matched against it. Also git's state read once for a room's write and commit (`at`, passed down), and "Call inside serial()" asserted where the host runs from its source (`serial.ts`, `inTurn`: in `commitPaths` and `flushNow`). The header caches not made one: the index reads a room's live text and parses each document whole, the file list and linked documents read the file and its header alone, so one index would change what two of them see or cost them more; linked documents' cache made the host's instead, a file's forgotten once it is not listed, and all as the host closes.* The desktop's reader thread (and its writes), and the code hashed at every launch, done (device-entries, 0624).* Seats' sessions in memory, polling replaced by the change feed, and the hub's list's own ids done (feed-seats, [0622](0622-devices-backups-and-downloads-on-the-change-feed.md)).*

## 4. Out of the core, and kept apart within it

1. Downloads, a service of their own, out of the Runner. *Done (downloads-service, [0625](0625-downloads-a-service-of-their-own.md)).*
2. The session layer engine-neutral: the ProseMirror binding the editor's, run records the run broker's messages. *Done (session-neutral, [0627](0627-the-session-engine-neutral.md)).*
3. Notifications: the core no longer names the `notifications` feature. *Done (notices-out, [0628](0628-notifications-no-longer-named-by-the-core.md)).*
4. A hub-level `kuraa.workspaces` service: imports across workspaces, system search and moves elsewhere on it. *Done (workspaces-service, [0629](0629-the-persons-workspaces-a-service.md)): the service built, system search a component over it; imports and moves on the hub's list of workspaces (`across.ts`) but still the core's, as they need more than the service gives.*
5. The server's own code out of the hub into `packages/server`. *Done (server-own, [0633](0633-the-servers-own-code-out-of-the-hub.md)): its start, recovery, opening in turn, sweep clock and git settings `ServerPart`'s through `ServerRole`'s `start`, `prepare`, `stop`; the command line (`kuraa-host`) the server package's, the host importing no component; the host's default formats (0474 §5) left.*
6. A narrow `WorkspaceFiles` port; drawings, shown text, outside links, linked documents, order and held deletes on it. *Done (files-port, [0632](0632-the-workspaces-files-a-port-of-their-own.md)): of the seven files only linked documents took `Host` whole (and the shared index, not named); they and the orders' reading are on the port; the others took a folder or nothing, and stay in the core but for `words.ts`, beside pairing.*
7. The kernel's root export only what two devices must agree on; the rest under subpaths; HookBus and images out (0249). *Done (kernel-root, [0630](0630-the-kernels-entry-what-two-devices-agree-on.md)).*
8. The shell's leftovers: the editor's id, `nameInFiles`, the client's unused dependencies explained. *Done (small-moves, [0631](0631-the-shells-leftovers-the-desktops-policy-and-its-bridge.md)).*
9. The desktop's update hold and people's shape decided by the host. *Done (small-moves, [0631](0631-the-shells-leftovers-the-desktops-policy-and-its-bridge.md)).*
10. The desktop's bridge reached only through `ctx.platform`; `drag_out` kept to the workspaces' folders. *Done (small-moves, [0631](0631-the-shells-leftovers-the-desktops-policy-and-its-bridge.md): `drag_out` confined; `ctx.platform` alone a question for the owner, 0631 §3).*
11. Runner, renders and tools: not moved yet (they wait on 1 and 2).

## 5. The large files split

`hub.ts`, `HostFeatures`, `peers.ts`, `policy.ts`, `identity.ts`, `person.ts`, `node.ts`, `App.vue`, `featureHost.ts`,
`strings.ts`, one module a merge, by the seams the report names.

*`HostFeatures` (features.ts): `feature-shape.ts` (the contract check, `knownFeatures`), `feature-paths.ts`, `feature-disk.ts`, `workspace-context.ts` (a workspace part's context) and `workspace-choices.ts` (reading features.json and companions.json) split out (split-features).*

*peers.ts: `pathRules.ts`, `members.ts`, `workElsewhere.ts` and `bringing.ts` split out (split-peers).*

*`App.vue`: `externalOpen.ts` (a workspace opened by a notification or a link, links followed, drags out, a link copied), `windowRow.ts` (the window's row and its lower right) and `paneViews.ts` (each pane as drawn, its tabs, a peek) split out (split-app), after `elsewhere.ts` (0629) and `nameInFiles.ts` (0631); one `ShellState` provided at the root not yet (not a move).*

*`hub.ts`: `hub-device-services.ts` (notices, sync trouble, the system's search, wake), `hub-device-settings.ts` (the device's name, what it saves, its features and slots), `hub-components.ts`, `hub-person.ts` (PersonScope, your identity named, your keys), `hub-pass.ts` (requests and WebSockets handed to the workspaces' hosts) and `hub-yours.ts` (your workspaces and a seat's asks for them) split out (split-hub).*

*person.ts: `approvals.ts` (the pure checks the server imports), `revoked.ts` (the revoked keys' file) and `holder.ts` (device and move requests, who holds your identity) split out (split-person).*

*identity.ts: `workspaceSecret.ts` (the secret's life), `remotes.ts` (the devices in git config), `intake.ts` (records from another device taken), `policyMaking.ts` (the policy's operations made here) and `keyRecords.ts` (the records of people's keys made here) split out (split-identity).*

*policy.ts: `judging.ts` (how the policy is worked out: evaluateInOrder, linearOrder, each operation refused or applied) and `policyOps.ts` (the operations as signed, hashed and checked for shape) split out (split-policy); no `policyView.ts`: what is left, the `Policy` and its types (about 470 lines), is the view.*

*featureHost.ts: `shownFrame.ts` (a file shown as it is, 0474 §4), `componentClients.ts` (components' page parts loaded), `featureStatus.ts` (how features stand, the switches), `panels.ts` (surfaces as panels, opened and closed by id) and `featureCommands.ts` (commands, keys, the menus drawn from them) split out (split-featurehost).*

*node.ts: `away.ts` (suspend, resume, a round in the background), `serverWord.ts` (a server's health and web side, the servers a release would leave behind), `saying.ts` (offers and wake said in hellos, the phones it may wake), `said.ts` (saidByPeer), `welcomes.ts` (welcoming and being welcomed, in parts), `hearing.ts` (a hello heard: let in or turned away) and `inbox.ts` (the message dispatch) split out (split-node); the start, the connections and the constructor's wiring stay.*

*strings.ts: `strings/wording.ts` (counts, lists, quotes, dates), `strings/files.ts` (documents and files), `strings/workspaces.ts`, `strings/identity.ts` (you), `strings/people.ts` (the people in a workspace), `strings/settings.ts` and `strings/shell.ts` (the window) split out, `S` put together from them with its shape and every caller unchanged; every section now made with `messages('core', …)`, so a pack may give its plain strings (en.json from 78 of the core's messages to 1,281), its functions English until each is a `message()` (0269 step 2) (split-strings).*

### What is left to split

Each split stopped at a handful of modules (one module a merge, other chats at work in the same files). What each left,
and why, for a later round:

- **`hub.ts`** (about 2,340 lines): joining and copying workspaces (`join`, `copyHere`, `copyFromDevices`, `copyFrom`,
  `heldWorkspace`, `joinStatus`, with their maps), the natural next one but the most tangled with the hub's own list
  (`entries` is set there; `serial`, `add`, `opening`, `stopping`); your settings set up in `start()` (`YouKeeper`,
  `SettingsKeys`, `YourWorkspaces`, `YourServers`, about 100 lines); removing, deleting and moving workspaces
  (`removeNow`, `whyNotDelete`, `mayDelete`, `deleteWorkspace`, `deletedElsewhere`, `move`, `reopening`); the questions
  asked across the list (`workspacesOf`, `identityLog`, `publishedPage`, `serversLeftBehind`, `keyDropped`,
  `keyRevoked`, `onlyHere`); preferences (`settingsView`, `saveSettings`, `reconfigure`).
- **`features.ts`** (`HostFeatures`, about 1,250): the answers the core asks of features (`compileFolder`,
  `renderLinks`, `outsideLinks`, `sendBack`, `newDocumentFields`, `draftText`, `backupKinds`, `folderText`, `describe`,
  `toCore`/`slotted`, about 200 lines; not a move, as about 12 callers in host.ts, room-opening.ts, file-making.ts,
  imports.ts, saving.ts and outside-links.ts would change; `outsideLinks` belongs in outside-links.ts); the parts'
  lifecycle (`openFeature` … `closeFeature`, `partOf`, `offered`, about 170, needing a class of its own for the open and
  closing maps). Companions and room seed/write are the fundamental and stay; so do on/off and the slots, the
  registry's state itself.
- **`peers.ts`** (804): about 230 lines of one-line delegators to the modules split out; callers reaching
  `peers.paths.*`, `peers.members.*` directly instead would take them away, at about 60 call sites in files other chats
  work in. Whether each device holds this one's work (`holding`, `behind`, `myHead`) stays with `status`.
- **`identity.ts`** (about 1,180): a stranger's proof (`devicesIn`, `proof`, `proven`, `mayProve`, `MAX_PROOF`); the
  policy read (`managers`, `mayRemove`, `whoIs`, `isServerDevice`, `everServers`, `serverNames`, `servers`,
  `mayManage`, `confirmations`, `holdsJoin`, `acknowledge`); the base (`baseRecord`, `baseOrder`, `takeFromBase`). Each
  leans on the private memos (`devices`, `who`, `policy`), so each would need a wide port.
- **`App.vue`** (about 1,940): your settings carried (`useYou` and its `apply`, the theme followed, features hidden
  before 0592 carried over, `setPersonFeature`, `setFormatBar`, `setEditorsOff`, `useSettings`; about 80 lines, tangled
  with the format bar, editors off, workspace keys and shortcuts); the `navApp` object (about 75); the peek's keys and
  focus, the panes' bodies as drop targets and `paneStyle` (about 50). And the one `ShellState` provided at the root
  (not a move): the shared refs (hub and api, ready, the workspace, files, layout, settings, notices, the person) in
  one place, with late-bound members for what later composables give (`refreshTree`, `select`, drafts), as tree, new
  files, renames and tab places need each other; then each composable taking it, one a merge. *Begun ([0635](0635-the-windows-shared-state-shellstate.md), shell-state): the state provided, the four of the cycle
  switched; the rest one a merge, listed there.*
- **`featureHost.ts`** (754): navigation with the starting of parts (`navFeatures`, `startable`, the activation watch,
  `navigationSurfaces`, `navigation`, `fallback`, `slotOffers`). The options, `coreHost` and the `app` object hold the
  file together and stay. *Done: navigation moved to featureNavigation.ts.*
- **`strings.ts`** (74): `common` (used by about 40 files) and `connectionLabel` stay; each section's functions become a
  `message()` (plurals, lists, dates through `Intl`), 0269 step 2, a section at a time. language-en's sources.ts finds
  the core's words by `packages/*/src/strings.ts` and the word `messages(`: were `common` to leave strings.ts, en.json
  would lose the core's words without a sound; `strings/*.ts` in that glob would make it sure. *Done (shell-state, 0635).*
- **`person.ts`, `node.ts`, `policy.ts`**: nothing worth splitting. person.ts's rest (the secret kept and read, the
  identity read and written, the recovery key, the identity lines, sign-out) is one tightly linked whole; node.ts's is
  `start()`, the constructor's wiring and `connected`; policy.ts's is the `Policy` view itself. *Decided against: nothing worth splitting, each rest one whole.*
- **The host's default formats** (0474 §5, [0633](0633-the-servers-own-code-out-of-the-hub.md)): the host falls back
  to `@kuraa-writer/formats` where it is given no types; 253 host starts in tests and specs rely on it, and the four
  programs that start a host would each give the formats, their manifests beside their types. A change of its own. *Done (host-formats, [0634](0634-the-host-without-kuraas-own-formats.md)).*
