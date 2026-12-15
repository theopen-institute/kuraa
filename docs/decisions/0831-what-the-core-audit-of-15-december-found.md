---
status: done
area: process
changes: [0635]
---
# 0831 · What the core audit of 15 December found

> Follows [0792](0792-what-the-architecture-review-of-15-december-found.md), the same day's review, whose items are all
> done.

**Status: done** (every item built, or built in part with the rest put off: `## Later`). The owner asked (2026-12-15): *"Do a new code audit of the core's architecture. Do this
primarily by looking at the code itself, not past audits. I am looking for a well encapsulated and coherent structure,
focused on clean code, performance, and clear divisions of labor. Identify problems and propose refactors."* Then, of
the answer: *"start on the refactors in order"*. With it the owner lifted 0635's rule that older composables switch to
`ShellState` only as chats edit them: they are switched as a series (R9).

The audit was read on `main` at b87de93ce, nothing run. Each item is struck by the change that does it, naming its
branch or its own record, in the order below: the bugs it met first, then the refactors, each one merge or a few.

## What it found sound

No package cycle, and no component imports the host. The host's 336 modules have no run-time import cycle but
`carries/index ↔ run`; `peers/` reaches down to `signer` and `repository` alone. host-bare reuses the host whole.
Each person's server device runs in a process of its own. The hub's route table with its declared gates, and the
paths answered without a token each with its reason. The client asks the host through one place (`hostApi.ts`), has
no `deep` watcher, and keeps answers shallow. `kernel` is what devices must agree on, and holds to it.

## 1. Bugs met on the way

- **B1. A closed hub stays reachable through the device's budget.** `hub.ts` (the "this device saves …" listener) and
  `hub-device-services.ts` call `budget.onBudget(…)` and drop what it returns. Under `DeviceHub` one budget serves every
  person's hub: each switch of person, and each sleep and wake while memory is short, leaves two listeners holding a
  closed hub, which logs again and may set its timers again. Both let go of as the hub closes. *Done
  (audit-1215b).*
- **B2. The hub's routes answer a refusal with 500, and log no 500.** The catch in `hub-routes.ts`'s request handler and
  the hub server's own map `HttpError` alone: `NotAllowed` is a 500, and an unexpected failure in any of the 94 routes
  reaches the page with nothing in the log. Mapped and logged as `http.ts` does (`errorStatus`, one for every table).
  *Done (audit-1215b).*
- **B3. `server/src/paired.ts`'s `readSmallJson`** joins chunks with `String(chunk)`: a character split across two
  chunks is broken. (Said too: a body that is not JSON answered with 500. Not so: its one caller takes it for none.)
  Read as bytes, decoded once. *Done (audit-1215b).*

## 2. Refactors

- **R1. A room's state changed by its own methods.** `RoomRecord` (`room-records.ts`) is 38 mutable fields; `dirty` is
  set in 9 modules, `state` in 6, `uncommitted`, `committedHash` and `flushedSv` in 4. What ties dirty, flushed,
  committed, `lastHash` and `previous` together is said nowhere as one thing. A class whose fields are read-only from
  outside, changed by transitions (an edit taken, written, committed, replaced from the disk, closed), each holding the
  invariants it keeps; the modules call them. One group of fields a merge. *Done (worktree-room-state): `RoomRecord` a
  class; dirty/uncommitted, the write group, the commit group, its state, its session and the rest read-only from
  outside it, changed by named transitions; timers, contributors, companions and `mine` left its modules'.*
- **R2. "Inside the workspace's queue" said by the types.** "Call inside serial()" is a comment in 51 places and
  asserted (`assertInTurn`) in 3; a call to `serial()` from inside a step waits forever. A step is given a `Turn`, and
  what must run inside one takes it as a parameter; `serial()` asked from inside a step throws, naming where. One module
  a merge. *Done in part (worktree-serial-turn): each step given a `Turn`; following git, spaces brought in and let go of,
  integrating and bringing branches in, outside files and moves, titles, references, spaces' files carried, own files,
  new files made, a delete put back and orphaned edits kept take it, their comments gone. A step asked inside a step of
  its own queue is said once it has waited ten seconds behind it (where, and where that step was), not refused: most
  such asks are not waited for by the step (a listener's, a connection it closed, a step of another queue it set going)
  and run once it ends. Left: `flushNow`, `commitPaths`, `commitIntoSpace` and what hangs below them (saving, room
  closing, `setAsideInSpace`, the features' header fields and own files), about 80 callers, still asserted by
  `assertInTurn`.*
- **R3. Derived identity state kept by a generation, not by hashing every record.** `Identity.policy()` (119 call
  sites) reads the records file's stamp, copies the list and hashes every record's signature about three times a call
  to know its memo is still good (`policy`, `pin`, `identities`). The record store counts its changes; the memos key on
  that count. With it, the hub's questions across workspaces stop rescanning each one: the server's sweep
  (`ServerDevices.endedWhy`: three lookups × devices × workspaces a minute), and `/p/<id>`, answered without a sign-in,
  which waits for every workspace to open (`HubNodes.publishedPage`) and is not paced. *Done (worktree-records-generation): the
  store's count and one frozen list for each; policy, pin, who, identities, devices, cut and dropped keys kept to it
  (policy() 5.3 ms to 0.15 ms at 2,000 records); one sweep question for all devices; /p/ from the open workspaces, paced.*
- **R4. One way to answer a request.** Six ways of routing (the host's table, the hub's, the features', and three `if`
  chains in the server), `send` written four times, JSON read with limits of 64 MiB, 256 KiB or none. One `dispatch` in
  `http-core.ts` maps errors once; a route says its body's limit (1 MiB unless it takes files) and its gate; the hub's
  `findHubRoute` goes, the server takes `send` and `readJson` from it. The host's person routes gated in their table,
  not by reading the person (`hostPerson`) at the head of each. *Done in part (worktree-one-dispatch): one `dispatch` in `http-core.ts` (route found, gate checked, error mapped by
  `errorStatus`, a 500 logged, a slow request said) answers the host's table, your identity's on the hub, the hub's
  (`findHubRoute` gone) and a server's own and its pairings' (`ServerPart.api`, `paired.ts`); a route says its gate and its
  body's limit (1 MiB unless it takes more; 413 past it); your identity's routes behind `person` in their table, 23
  guard-only `hostPerson` calls gone; the server takes `send` and `readJson` from the host. Left: web.ts's `api()` and
  `account()` (the sign-in page's, a session read midway, each call's refusals its own) still an `if` chain and a `switch`;
  the features' typed routes (`serveTyped`) their own contract.*
- **R5. The window not drawn again at each keystroke.** App.vue's template reads `docs.tick(layout.active)`, and inline
  arrow props make its panels draw again too; `appKeys` builds the whole command list for each key typed. The tick read
  where it is used; stable props; the keys matched against a map of those given keys. *Done (worktree-window-redraw):
  the tick, and the room's standing, read in the panels and where shown, the panels' props made once (App drawn 43 times
  for 20 characters typed, 1 now; a pane 24, 1; the inspector 53, 0); the core's keyed commands a computed, a key that
  only types returned from at once (0.030 ms a key, 0.004); the commands' listeners told by the core's and the
  components' commands each said apart. Left: a title typed still tells every navigation view of the whole file list.*
- **R6. The hub's workspaces in one table.** Closing a host and forgetting it is written about seven times
  (`hub.ts`, `hub-folders.ts`, `hub-joins.ts`), in two orders, each forgetting different maps; `ServerPart` changes
  `entries`, `opening` and `Entry.removedAt` itself. A `WorkspaceTable` owns them, with one way each to open, close,
  drop and move a workspace; then a `HubProfile` says what kind of hub this is, for the 53 `o.server` checks. *Done
  (worktree-workspace-table): `WorkspaceTable` (hub-workspaces.ts) holds the list and its saves and, by id, each one's
  host, opening, why not open, newer, cloud, own id and early host; a host closed one way (off the table, then closed),
  a workspace dropped one way (all of it forgotten, then saved), a folder followed one way (`relocate`); hub-folders,
  hub-joins and hub-pass take it. A server's part keeps its own record of the workspaces it was taken out of
  (`.kuraa-server-removed.json`), `removedAt` gone from the hub's `Entry`. `HubProfile` (hub-profile.ts) asked by hub.ts,
  hub-folders, hub-joins, hub-pass, hub-yours and hub-device-services; `o.server` is left only where the server's part
  is called. Left: hub-routes' two `o.you?.serverDevice`, `HubOptions` not split by kind.*
- **R7. The device's own state in an object.** About 25 modules keep the device's state in module-level maps and
  variables (stored keys, credentials, downloads, tools, letGo's six maps, the relay, tcp, the DHT, JSON stores' turns,
  the git program wanted). A `Device` the hub makes and hands to each host holds them; one module a merge. *Done in
  part (worktree-device-object): `Device` (device.ts), made by the device's app for all its hubs and closed as they
  stop, given by each hub to every workspace's host, the process's own for one made without; it holds the downloads as
  they stand, the tool stores and who is told as credentials change. Left as module state, said why: per-process locks
  and memos by file or folder (JSON stores' and the settings ring's turns, letGo's lists by history, credentials'
  keepers by folder, stored keys being read, the folders hubs hold, the person parts by person), the network's shared
  sockets (counted by their users, the last closing them), the signer's keys held (the process's signer), and what is
  set once at start (the git program wanted, the signer, downloads refused). Left: letGo's device setting (past
  versions fetched when opened) and its health facts, which reach the peers' nodes and the workspace's Health (http.ts).*
- **R8. Paths and files read without stopping everyone.** Every `resolvePath` makes a synchronous `lstat` for each
  folder on the way and a `realpath`; making an image or adding files reads whole files synchronously
  (`writing.ts`); the hub's `pageFile` makes a `statSync` for every request. Folders found safe kept until the watcher
  says they changed; reads made asynchronous, sizes compared before hashing. *Done in part (worktree-async-paths): an
  added image's or file's names tried by an asynchronous `lstat`, its size first, a file read and hashed only where its
  size matches; the `existsSync`/`lstatSync` of the routes, saving, rooms, syncing and git's state asynchronous where
  their function already was (`exists`, beside `present`): 168 such calls in the host to 110; the hub's and a host's API
  paths ask no stat of the page's folder (`pageFile`). Left: `resolvePath`'s folders kept unchecked until the watcher
  says they changed, not built: it would widen the race a link put in the workspace has (from between the check and the
  use to until the watcher's event is handled, and for good where the watcher is off, stopped or not yet ready), and
  take away `open()`'s second look (0792 F6) where there is no /proc; a resolve costs 17–27 µs, realpath 11 of them.*
- **R9. The window's shell.** App.vue (2,088 lines) wires 38 composables, 79 names used before they are made;
  `ShellState` taken by 6. In steps: the host's answers the page polls for (`loadWorkspaceLink`'s five every five
  seconds, each pane's access every ten, `mayMake`) in one query layer fed by the change feed and still while hidden;
  the remaining composables switched to `ShellState`, one a merge (0635, as the owner now asks); App.vue's adapters to
  the features, navigation and panes out into modules of their own; `FileActions.vue`'s operations a composable. *Done in part (worktree-window-shell): the
  link's five answers, each shown file's access and link, and may-make as queries of the page's cache (hostQueries.ts),
  kept under the host, asked again as the feed says and every few seconds where it does not, not while the window is
  hidden, their timers and stale guards gone; ten composables switched to `ShellState`; the panes', navigation's and the
  features' adapters out (paneApp.ts, navApp.ts, featureApp.ts); App.vue 2,113 lines to 1,951. Left: the rest of 0635's
  list, and `FileActions.vue`'s operations as a composable (`fileOps.ts`).* *Done (worktree-window-shell-2): what is done to files out
  of `FileActions.vue` into `fileOps.ts`, made by App.vue as a workspace opens and given through `ShellState`, where it
  was reached by the component's template ref; eleven more composables switched, `useThemeKeeper` and
  `useBlockDownloads` named for what they do (`setThemeKeeper`, `installBlockDownloads`); App.vue 1,951 lines to 1,912.
  Left with options, said in 0635: `useFeatureHost`'s runtime and `usePageAlone`. `checkShared` stays as it is: as a
  query its answer, kept by host, would be shown at once on reopening a workspace, where it is unknown until asked.*
- **R10. Later, each when its turn comes.** The core's routes declared once (`RouteDef`) for host and client, ending
  `apiTypes.ts`'s copy and the client's three kinds of error; the hub's 54 one-line forwarders replaced by the parts
  the routes and the server need; `Runner` split into its environments, tools, packages, sessions and cache; host
  opens out of the hub's one queue; `peers/base/` moved to `src/base/` and its eight re-exporting modules gone.
  *R10b done (worktree-runner-split): `Runner` split into owned objects, each a module (run-environment.ts,
  run-tools.ts, run-packages.ts, run-sessions.ts, run-cache.ts), runner.ts (1,551 lines) now their face (297).*
  *R10a done (worktree-base-folder): the leaf is `src/base/`, the host and the peer layer importing it directly, the
  eight re-exporting modules gone; its lint boundaries said again (it takes `peers/shapes.ts` alone).*
  *R10c done (worktree-hub-views): the routes given the hub's parts (`HubParts`: the device's settings, disk use,
  folders, joining, your servers, your workspaces, settings, components, nodes and moves across), each as the view of it
  they call, the parts public on the hub, which keeps none of the 51 forwarders (hub.ts 1,814 lines to 1,555); `HubServed`
  its options, profile, list and what is added and taken off; the server given `HubQueries` (the hub's nodes, ten
  questions), not the `Hub`; the routes' server-device checks the profile's. Left: `HubOwn`'s six forwards to `HubPerson`
  (your identity's routes), and `Hub.notice` (the app's, to its device services).*
  *R10d done (worktree-open-apart, [0833](0833-a-workspace-opens-after-the-lists-turn.md)): the hub's turn lists a
  workspace (made, a folder added, joined, copied, from a repository; found or moved) and begins its opening, which runs
  after it, the one who asked answered once it has opened; what is asked of a workspace opening (removed, deleted,
  found, moved, followed) waits for it outside the turn (`WorkspaceTable.inTurnOnceOpen`, `settled`), a join for all
  those opening before its turn. Left: settings that open every workspace again still wait in the turn for those
  opening.*
  *R10e done in part (worktree-core-routes): the core's routes declared once in `@kuraa-writer/core-routes` (private;
  `coreRoute`: method, path, its params' patterns, query, body and reply as wire types), the host serving a definition
  (`serve`/`servedBy` in `http-core.ts`, its schemas tied to what the definition says is sent) and the client calling
  one (`call` in `hostApi.ts`), area by area: files, writing and opening, history and backups, runs, the workspace,
  access and peers, their types out of `apiTypes.ts`. Left: the routes of your identity, accounts, pairing,
  credentials, tools, renders, features, outside links, drawings, themes, styles, languages and companions, the hub's
  (`hubApi`) and the formats', with `apiTypes.ts`'s types for them; and the one error shape (`ApiError` against
  `RouteError`), for once every route is declared.*

## 3. Met while building

- **B4. The server's metrics answered 200 and nothing when they could not be made** (`hub-server.ts`: the head sent
  before `metrics()` was awaited). Made first, then sent. *Done (metrics-order).*
- **B5. The save choices were the last person's** (found by L5): under a device's app every person's hub shares one
  budget (`deviceEntry.ts`), and each hub set its own person's Save battery and Save data on it as it started and as they
  changed, so with two people signed in the last one set held for both. Each hub's choices are kept apart on the budget
  and made one, the most saving of each (always, then as the system asks, then never: owner, 2026-12-15), and let go of
  as the hub closes. *Done (save-choices).*

## Not decided

- Your account's passkey routes (`account-routes.ts`: `/api/person/account/passkeys`, `…/link`, `…/remove`,
  `…/email-passkeys`) were never behind `managePerson`, and R4 kept them so: where a host does not manage its person (a
  server device), they act with its keys file and signing key. Whether they should be behind the `person` gate depends on
  what a server-held identity's page is to do there (0611): the owner's to say. *Settled (owner, 2026-12-15): behind it,
  as the rest of your account; the page shows them only where the account is answered, and a server-held identity's
  passkeys are its server page's (0643), so nothing used them elsewhere, while the link that adds a passkey was answered by
  every host, a server's too.*
- Whether the client's `checkShared` becomes a query (R9b left it): as one, a workspace opened again shows its last
  answer at once, where now a document stays read-only until it is asked again. *Decided against (owner, 2026-12-15): an
  answer kept would let a document be typed in before its rules come (0136), for a wait of moments on opening again.*

## Later

- R2: `flushNow`, `commitPaths`, `commitIntoSpace` and what hangs below them given a `Turn` (about 80 callers), so that
  `assertInTurn` can go. *Done (worktree-turn-rest): they, saving, room closing, `setAsideInSpace`, the features' header
  fields and own files, and what calls them take it; `assertInTurn` and the queue's `inTurn` gone.*
- R4: web.ts's `api()` and `account()` as route tables, like the rest (`dispatch`). *Done (worktree-web-tables).*
- R5: a title typed telling only the navigation view it changes, not the whole file list (a change to the page kit's
  contract). *Done in [0834](0834-a-title-typed-told-of-its-file-alone.md) (worktree-title-quiet).*
- R6: `HubOptions` split by kind (the app's, the server's, a server device's). *Done (worktree-hub-options): `HubCommonOptions`, and one kind's alone: `AppHubOptions`, `ServerHubOptions` (`server`), `ServerDeviceHubOptions` (`owner: false`); `HubProfile` said from `hubKind`.*
- R7: letGo's device setting (past versions fetched when opened) and its health facts in the `Device`. With it: the
  setting is the process's (`setPastVersionsFetched`, peers/letGo.ts), set by each hub as it starts and changes it, so
  where one process holds the hubs of several people, the last set wins for all. *Done (worktree-device-letgo): the
  health facts (what whole copies answered, what could not come back) the `Device`'s (`PastVersionsFacts`), noted by
  each workspace's node and read by its Health; the setting an object (`PastVersionsSetting`) each hub's own, made from
  its person's settings, given to its workspaces' hosts and nodes, those joining or copying and your settings' host,
  not the `Device`'s, which every person's hub on the device shares; a test with two people's hubs in one process.*
- R10c: `HubOwn`'s six forwards to `HubPerson` (your identity's routes) as a part of the hub of their own. *Done (worktree-hub-person): `HubParts.person`, the view of `HubPerson` your identity's routes call; `HubOwn` keeps none of them.*
- R10e: the core's routes still written out (your identity, accounts, pairing, credentials, tools, renders, features,
  outside links, drawings, themes, styles, languages, companions; the hub's and the formats'), declared in
  `@kuraa-writer/core-routes` with `apiTypes.ts`'s types for them; then one error shape (`ApiError`, `RouteError`).
  *Done in part (worktree-core-routes-2): a workspace's host's routes all declared (tools, renders and drawings, outside
  links, credentials, themes, styles and languages, features with their slots, components' client halves and
  companions, pairing, your identity, your account), their types out of `apiTypes.ts` and `shell.ts`, the host's typed
  by them. Left: the hub's (`hubApi` and its areas, under `/hub/api/`, which `coreRoute` does not take yet), the
  formats' (a pass-through to a format's own routes, its path's rest and answer the format's, as a feature's own
  routes are: not a core route as `coreRoute` says one), and then the one error shape.*
  *Done in part (worktree-hub-routes-def): the hub's routes declared too, under `/hub/api/` (`HUB_WORKSPACES`,
  `HUB_PEOPLE`, `HUB_DEVICE`, `HUB_SETTINGS`, `HUB_SERVERS`, `HUB_YOURS`; a core route may be asked by PUT, as the hub's
  settings are given whole), the hub serving each from its definition (a server's few among them), hubApi.ts and its
  areas asking by `call` alone, their types out of the client (`apiTypes.ts`'s `YouSettings` with them); four where the
  definitions and what the hub sends differed now said as it sends them (`fromFlags`, a component's `brings`,
  `YoursNow`'s `no-key`, your themes null). Then the one error shape: what the client's calls throw is one class,
  `ApiError`, a feature-kit `RouteError` (its code and status), a feature's route's and a core route's alike. The
  formats' pass-through (`/api/formats/<type>/…`) stays the formats' own, as a feature's own routes are (owner,
  2026-12-15). Left: the server part's own routes (`/hub/api/server/…`: @kuraa-writer/server's hub-server.ts and
  paired.ts), asked by `kuraa server`'s commands rather than a page, still written out on both sides.*
  *Done (worktree-server-routes-def): the server part's own declared too (`SERVER_OWN`: what it holds, its status and
  metrics, its key given up, its pairing words and their offers, its owner and admins), served from their definitions,
  its refusals thrown as `HttpError`s; `kuraa server`'s commands ask by them, and by `HUB_WORKSPACES` for a join and a
  removal, through one `call`. A DELETE of `/hub/api/server/people/<id>/owner`, which nothing asked, is no longer taken.*
