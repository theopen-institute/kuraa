---
status: done
area: process
---
# 0792 · What the architecture review of 15 December found

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) and [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md).
<!-- /made -->

> Follows [0613](0613-what-the-core-review-of-10-december-found.md).

**Status: done (2026-12-15): every item worked through, each struck below by its branch or record; what an item left is said at it.** The owner asked (2026-12-15): *"Do a high-level review of Kuraa's
architecture. Evaluate the use of encapsulation into core modules and components. Judging by code and complexity, what
modules/components are most overdue for a thorough code audit? Where do the greatest risks and vulnerabilities lay?
Where might significant refactoring be needed?"* Then, of the answer: *"Do everything you suggest, in the order you
gave."*

The review was read on `main` at 07cd55524, nothing run; its pages are the review section of the *Kuraa core map*
artifact. What it found is here, so that it is kept in the repository. Each item is struck by the change that does it,
naming its branch or its own record. The order is the review's: the audits, most exposed first, with the findings
they hold; then the refactors. An audit is done when the module has been read against its threats, what it finds is
fixed (each fix with the test that shows it), and the property or adversarial tests it lacked are written.

Where the review left a choice, this record takes one, as the owner's *do everything* asks: said at the item.

## 1. Audits and findings

- **A1. People on one server are kept apart only in software.** Each person's server device is a hub in the server's
  one Node process (`server/src/serverDevices.ts:8`), its opened vault keys in the same heap; one LibreOffice serves
  the whole process (`format-office/src/service.ts:87`); Podman runs as the server's user. *Chosen:* each server
  device's hub runs in a process of its own, started and stopped as the hub is now, reached by the same proxy
  (`web.ts`), its keys handed to it alone; so each has its own LibreOffice and heap. A separate OS user per person is
  not taken (it needs the server to run as root); the wiki's server page says what is still shared (the server's OS
  user, its operator, Podman under that user, the page it serves: 0137). *Done (server-device-process): [0795](0795-each-server-device-in-a-process-of-its-own.md).*
- **A2. The identity and policy engine** (`peers/person.ts`, `identity.ts`, `kel.ts`, `members.ts`, `records.ts`,
  `intake.ts`, `cuts.ts`, `gate.ts`, `judging.ts`): the most changed code (56, 52, 36 commits to person, identity,
  members in the five days before), four holes found on 13 December (0708). Property tests (fast-check) that play
  forks, rotations, revocations, recoveries and concurrent policy operations against each other, on several devices
  taking them in different orders, asserting that every device comes to the same people, keys and policy, and that
  nothing revoked or cut signs or changes anything after its cut. Fix what they find. *Done (identity-properties):
  [0801](0801-the-identity-played-on-several-devices.md).*
  - **F1.** `peers/intake.ts:20-27, 183-189`: one cap of 50,000 records of who people are for the whole workspace
    (`PEOPLE_RECORDS_MOST`), no quota per maker, counted before the maker is shown to be in. A member or a stolen
    device can fill it; then every batch with a vouch, a new device's key or a key event throws `PeopleTooMany` on
    every device. Revocations still pass. A quota per maker (identity, or device where there is none yet), so one
    maker filling its own share blocks only itself; key events of identities already in, and revocations, always
    taken. *Done (people-quota): [0793](0793-each-makers-share-of-records-of-who-people-are.md).*
- **A3. Sealed spaces** (`peers/sealedPacks.ts`, 1,522 lines no test imports directly; `spaceKeyring.ts`,
  `spaceKeys.ts`, `workspaceSecret.ts`, `xwingNamed.ts`): what a carrier that is not a reader learns, keys after a
  reader is removed, epochs on rejoin, a log replayed or cut short. Tests of `sealedPacks.ts` of its own. *Done
  (sealed-audit): a reader taken out had what their device wrote after still taken in; epochs made by the dozen left
  every later one unread; what a carrier sees said in the wiki.*
  - **F2.** `xwing-1`'s associated data is the constant `kuraa-xwing-1` (`signerCore.ts:363`): binds neither the
    recipient nor the purpose. A sealing that binds both, the old one read until no device needs it (a TRANSITION).
    *Done (sealed-audit): [0802](0802-sealed-to-a-device-for-what-it-is.md).*
  - **F3.** `spaceKeyring.ts:17`'s head comment says nothing seals with these keys yet: stale, in a file that matters.
    *Done (sealed-audit).*
- **A4. Server accounts and recovery** (`server/src/accounts.ts`, `vault.ts`, the account flows in `web.ts`,
  `host/src/account-routes.ts`): 3,833 lines changed in five days. *Done (accounts-audit).*
  - **F4.** `web.ts:281-300`: where the server keeps a recovery copy (`accounts.recovers`), a proven address alone adds
    a passkey that opens the identity: whoever has the mailbox has the identity. *Chosen:* a passkey added by the
    address alone waits (three days) before it opens anything, while the account's other passkeys and the address are
    told and any of its signed-in sessions can stop it; at once only where no other passkey is left to be told. *Done (accounts-audit): [0805](0805-a-passkey-added-by-mail-waits.md).*
  - 0137 (a server serves the page that unlocks your keys) stays open; said again in the wiki.
- **A5. The hub's HTTP surface** (`hub-routes.ts:704` `hubRequest`): the token is checked once per path prefix in an
  if-chain, and what falls past the chain is served without one (component files, render tools, the page's own files);
  a prefix added in the wrong place is open. Turned round: a short list of what needs no token, the token checked for
  all else, on the hub and on each host's routes alike. *Done (default-deny).*
  - **F5.** `peers/wake.ts:121` compares wake tokens with `===`: compared in constant time. *Not a bug: both sides are
    this device's own (whether the phone's kept address is still the one just posted to), no token anyone sends is
    compared there; the relay finds a wake token by a Map's key (server/src/push.ts), which tells nothing by its time.*
  - **F6.** `workspace-paths.ts:44-70` checks with `lstat` and opens later: opened so that a link put there meanwhile
    is refused (no-follow, or checked on the handle opened). *Done in part (default-deny): reads of a workspace's files
    whose content goes on (the page's `/api/files`, a room's text, features' reads, another workspace's, imports, a move
    across, shown text, the type's sniff) open by `WorkspacePaths.open`: O_NOFOLLOW, then the handle's file checked to
    be the one the path names through no link (device and inode, the path checked again; on Linux its /proc/self/fd
    path); Windows by the handle's check alone. Left: writes, renames and removals (`writeAtomic`, `renameOver`, `rm`)
    and reads only compared (hashes), as Node has no openat/renameat: a folder made a link between the check and the
    write is followed. Closing it needs a native helper (openat2 with RESOLVE_NO_SYMLINKS on Linux, O_NOFOLLOW_ANY on
    macOS, a handle-relative open on Windows), or writing by the workspace's real path with O_NOFOLLOW_ANY on macOS.*
- **A6. The page as an attack surface:** one bearer token unlocks everything, code runs included.
  - **F7.** The desktop app sets `"csp": null` (`apps/tauri/src-tauri/tauri.conf.json:16`): a CSP of its own, at least
    the page's. *Done (page-surface): it covers only the app's own pages, which Tauri serves (the starting page, the
    launcher, the closing and updates windows, the iPhone's starting page), each of which had a policy of its own in a
    meta already; the hub's page, which the windows go to, is the hub's (`http://127.0.0.1`) and carries the web
    client's. Its inline scripts let in by the hashes Tauri adds; styles left `'unsafe-inline'`, as the bridge puts a
    `<style>` in. The desktop app's shell changes: the next release is a whole-app update (0223).*
  - Read the sanitizers member content passes through: EPUB chapters in a same-origin frame (`format-epub`), KaTeX
    through `innerHTML` (`text-editor/src/nodeviews.ts:55`), imported SVG (`drawing-check`), and any other `innerHTML`
    or `v-html` of what a workspace holds. *Done (page-surface): an EPUB chapter that said `<parsererror>` was let
    through unscrubbed, a `java&#9;script:` address, a frame's `srcdoc`, a `<base>` and an SVG `<set to="javascript:…">`
    were kept (the page's policy still stopped them running), and a stylesheet's `\75rl(…)`, `@import"…"` and
    `image-set("…")` fetched from the web: scrubbed, and each chapter with a head carries a policy of its own that lets
    nothing run (a `blob:` frame takes the page's only where the browser follows CSP 3). The frame keeps the page's
    origin: foliate-js lays it out through its document. A drawing's CSS escapes (`\75rl(https://…)`) passed the check:
    read as CSS reads them. KaTeX (`trust: false`) found sound, a property test kept. A Zotero link attachment's address
    is a link only where it is http(s). Mermaid (`securityLevel: 'strict'`, then the drawing check), DAGitty (DOM built
    by its API), the preview (`sandbox=""`), PDF (pdf.js 6, no scripting, no eval), Office (pictures), release notes
    (Markdown without HTML, https links) and the editor's links and images (`safeUrl`) found sound.*
- **A7. Rooms and links from other devices.**
  - **F8.** `peers/rooms.ts:316-327` `takes()`: the maker of a room's feature edits is the origin the relaying link
    claims, so a writer can put annotations under another writer's name. *Done (room-link-limits): each edit signed by its device, passed on as it came ([0807](0807-edits-signed-by-their-device-and-what-links-hold.md)).*
  - **F9.** A room's `base` message's state vector has no size limit (0136). *Done (room-link-limits): at most 256 KiB, in every room message ([0807](0807-edits-signed-by-their-device-and-what-links-hold.md)).*
  - **F10.** `peers/link.ts:216, 252`: 256 MiB of backlog and 256 MiB waiting per link, across 64 links; and a joining
    device takes without limit before it lets the other end in (`node.ts:1625`, `beforeLetIn: Infinity`). A budget
    across links, and a bound while joining. *Done (room-link-limits): a node's links' budget, and 96 MiB while joining ([0807](0807-edits-signed-by-their-device-and-what-links-hold.md)).*

## 2. Refactors

Each one module per merge, as 0613's splits were:
pure moves and narrowed types, behaviour unchanged.

- **R1. The Host class: ports, not the whole object.** `host.ts:392`: 1,930 lines, 219 members, imported by 41;
  34 modules take `import type { Host }`, a 62-file type cycle. Give the split-off modules narrow ports; move live
  rooms and commits (`roomView` … `commitSoon`) into one object the host owns; sort HostOptions' 54 members by who
  needs them. *Done in part (host-ports): `host-ports.ts`, the host's members by what they are, picked by each of the
  36 split-off modules (none imports host.ts now), with the options they read (PortOptions, which HostOptions
  extends); live rooms and commits in `room-desk.ts` (RoomDesk); `starting()` in its named phases. Left: http.ts and
  the hub's modules (R4, R5) and peers/rooms.ts (R2) still take Host, so the type cycle (73 files before, 75 now
  with the two new ones) closes through rooms.ts until it takes a port: then 24, the hub and http.ts's run-time cycle.
  HostOptions sorted only as far as PortOptions.*
- **R2. Close the sync core's boundary.** 74 of 98 peers files import host modules (134 run-time imports, 35 modules).
  A leaf inside peers for `SPACES`, `keyStorePlace`, `personFile` and the crypto and signer helpers it uses;
  `hasGitProgram`, `gitPath` and past versions (`letGo.ts`'s process-wide Maps) given through SyncHost; `rooms.ts`
  given a `RoomsHost` port, not `Host`; `host-bare`'s deep imports of `host/src` gone; a lint rule that keeps peers to
  its boundary. *Done in part (core-boundary): rooms.ts given `RoomsHost` (from the host's desk; thirteen room
  delegations off Host; the host's type cycle 75 files to 24); the sync core's leaf `peers/base` (crypto, serial,
  paces, errors, files, newerData, keys, a space's refs), the host taking them through its old modules, which re-export
  them; `letGo.ts` moved into peers whole, its registries with it; `offersHere` the core's; host-bare's probes through
  the host package's `sync/*` exports; a lint rule allowing peers only what it still takes (eslint.config.js,
  `PEERS_TAKE_STILL`). Peers files importing the host's modules: 74 of 100 before, 51 of 110 after (with a run-time
  import, 60 before, 30 after; 133 run-time imports to 54). `hasGitProgram` and `gitPath` were gone already. Left:
  the signer (signer, signing, boxKey, storedKeys, credentials: the host's, 0743) to be given through SyncHost;
  join.ts's `syncGitOf` and `repositoryAt`, cli.ts (the command line's help, `recoverIdentity`), workElsewhere.ts's
  `runsMessage`, merging, selfWrites; the past versions' registries kept per process in the core rather than given;
  the host's modules still importing the leaf through their old places (a sweep, once other branches have merged).*
- **R3. person.ts's process-wide state.** 61 exports, 42 importers; `several`, `underApp`, `development`,
  `peopleHere`, `heldHere` at module level, and the run-time cycle credentials/storedKeys/boxKey ↔ person. A
  `PersonStore` owned per hub. *Done (person-store): `PersonStore` (peers/base/personStore.ts), the device's people
  and key stores as one object: `several`, each person's folder and prefix (`peopleHere`), `underApp`, `development`,
  the system's key store and its log (credentials.ts's), the folders given a store of their own (folderStores.ts's),
  the secrets held in memory (`heldHere`); one per process, not per hub, as its state is the device's (one key store, a
  name found among all the device's people by its path; a server device is a process of its own, 0795), each hub
  setting it as it starts; the old functions kept, reading it. The acts on the identity's key in `IdentityActs`
  (peers/identityActs.ts: the act in hand, `heldForActs`, `whileHeld`), the signer's. The run-time cycle (7 files:
  person, credentials, storedKeys, boxKey, holder, revoked, xwingNamed) gone: the key stores take the leaf, not
  person.ts; revokeKey is person.ts's; `PersonKeys`, `DeviceFor` in peers/personKeys.ts; `statementNumber` records.ts's.
  Peers no longer takes credentials or folderStores. Left: storedKeys.ts's caches (`held`, `inSigner`, `reading`,
  `holding`, `ownSigningKeys`), the signer's, to go with it when it is given through SyncHost (R2).*
- **R4. http.ts: the framework apart from the routes.** An `http-core.ts` (`send`, `readChecked`, `requestUrl`,
  `tokenOf`, Context, Route), breaking the 14-file run-time cycle; pairing's Maps (`askings`, `offers`) in an object
  the hub owns. *Done (http-core): `http-core.ts`, the framework (answers, bodies, tokens, the route table's types and
  lookup), which imports no route; the page's files served by a `StaticFiles` each server keeps (`static-files.ts`);
  pairing's offers and waiting requests in `Pairings`, kept by who acts for the person (PersonScope: the hub's, or a host
  on its own); your identity's routes, its acts and pairing's in `person-routes.ts`, `person-acts.ts` and
  `pairing-routes.ts`; `YouSource` in a leaf; http.ts and the route modules on the host's ports (HostServed for what
  http.ts's own routes alone reach), and R1's leftover cycle through host-ports and features broken by a leaf of types
  (`given-here.ts`). The run-time cycle: 14 files before, none with http.ts now (left: the hub's 4, R5; person.ts's 7,
  R3). Left in http.ts: the workspace's, runs', files', history's, backups', devices', features' and formats' routes,
  the request handler and git's backend (1,290 lines from 2,096), each family a clean move when wanted.*
- **R5. The Hub class by what it does.** `hub.ts:533`: 2,555 lines, 204 members, 69 imports. A registry (open, list,
  add, found), joining and copying, servers and giving, device settings and components; the hub-*.ts files given ports
  in place of HubOptions and KeptHost. *Done (hub-split): hub.ts from 3,168 lines to 1,815, by what it does, each part
  an object the hub owns on a port of its own: joining and copying (`hub-joins.ts`), your servers and what is given
  them (`hub-servers.ts`), the workspaces' folders and histories (`hub-folders.ts`), what the workspaces here say of
  themselves (`hub-nodes.ts`) and Preferences (`hub-settings.ts`); the registry (open, list, add, remove, delete) is
  the hub's. Starting a host and joining in `host-start.ts`, the hub's shapes and options in a leaf of types
  (`hub-types.ts`), each hub-*.ts module taking the options it reads (`Pick<HubOptions, …>`), and the hub's routes on a
  port (`HubServed`): the run-time cycle hub, index, youStore, deviceEntry (4 files) and the hub's type cycle (13) are
  gone. Left in hub.ts: start() with your settings' keeping (YouKeeper, SettingsKeys, YourWorkspaces, YourServers), the
  registry, removing and deleting, suspend and resume, and close.*
- **R6. PeerNode in three.** `node.ts:227`, constructor 406 lines, 50 imports: transport, membership and policy,
  history. *Done (node-split): node.ts from 1,886 lines to 1,000, 53 imports to 32, its constructor from 399 lines to 20
  (each part made by a named step, `transportPart()` … `inboxPart()`); three parts, each an object the node owns on a
  context of its own: how this device reaches the others (`nodeTransport.ts`: the swarm and its keys of the week,
  rekeying, TCP and the local network, relays, tunnels, dialling and lookups, hints), who is in and may do what
  (`nodeMembership.ts`: self, access, admission and the base; the devices out, coming back and held back; a copy's wait
  for records) and the history between devices (`nodeHistory.ts`: git served and fetched, space keys and sealed pack
  logs, past versions and what is offered of them, the history a link opens, where the branches are told); the options
  and events in a leaf of types (`nodeTypes.ts`). Left in node.ts: the links (linkUp) and what is said and heard on them
  (hellos, gossip, welcomes, hearing, inbox), starting, joining (becomeMember) and closing, and its public members,
  most now delegating to a part; NodeOptions' 34 members not sorted by part.*
- **R7. The kits before third parties.** A file per point in host-kit, page-kit, platform-kit; one `PointVersion` (copied
  in 5 kits); one `DocumentHeader` (two shapes, kernel and page-kit); duplicate `PackageInfo`, `RenderFormat`,
  `RenderLinks` made one; the kernel, `editor/contract` and `feature-ui` declared in compat; stale `@kuraa-writer/editor`
  dependencies of format-epub, -image, -office, -pdf and the empty `packages/editor-kit` removed. *Done (kits-tidy):
  one `PointVersion` and `versionParts`, the kernel's (`kernel/points`); one `PackageInfo`, `RenderFormat` and
  `ResolvedLinks` (run-kit's `RenderLinks`, the same shape as host-kit's `ResolvedLinks`; host-kit's `RenderLinks` is
  its contribution point, another thing), the kernel's shared shapes; page-kit's `DocumentHeader` (the open document's
  fields) named `OpenDocumentFields`, made from format-kit's `OpenDocumentHeader`, the old names kept deprecated until
  each kit's next major; host-kit, page-kit and platform-kit a file per point; every published contract declared in
  compat, the kernel not, as it is built into each ([0808](0808-every-published-contract-held-to-the-last-release.md));
  the formats' `@kuraa-writer/editor` gone. `packages/editor-kit` is in no commit: only the main checkout's untracked
  `node_modules` is left there.*
- **R8. The page's three hubs.** `HubApi` (89 members, 28 importers, in a 7-file cycle) by area; `useFeatureHost`, one
  556-line function, by what it hosts; App.vue (99 imports) as ShellState takes over. *Done in part (client-split):
  the 7-file type cycle broken (the pairing types and a kept drawing in apiTypes.ts); HubApi its workspaces and five
  areas (`hub.servers`, `peopleHere`, `thisDevice`, `yourSettings`, `hostSettings`: hubServers.ts and the others), 89
  members to 23; useFeatureHost's core services (featureCoreHost.ts) and navigation (featureNavigation.ts) out;
  App.vue's connection-lost banner and host looks as composables taking ShellState. Left: useFeatureHost's search,
  slots and tabs; more of App.vue, a few composables at a time as chats edit it (0635's list).*
