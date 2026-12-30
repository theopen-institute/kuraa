---
status: in progress
area: process
---
# 0249 · What the audit of the core leaves open

> Follows [0225](0225-what-an-audit-of-the-core-found.md), [0226](0226-what-the-audit-found-next.md),
> [0242](0242-what-leaves-the-core-for-components.md), [0243](0243-the-audits-small-findings.md),
> [0245](0245-new-majors-of-the-contracts.md) and [0246](0246-the-lead-of-a-session.md). Changes nothing in how the
> app works.

**Status: open, a list to work through.** The audit of the core (2 December 2026) and the work that followed it
were done in the order the owner chose: the major findings, the medium ones, the files split into parts, code moved
out of the core into components, the small findings, and the lead of a session. What that work left, on purpose or
because it was found on the way, is here, so that it is not kept only in the audit's report (outside the repository)
or in commit messages. Each says what it is and where it stands. What is done is struck from the list by the record
that does it.

## Medium findings not yet worked on

- **A session that runs out by time keeps its sockets.** Since 0226, ending a seat's sessions closes the sockets of
  sessions no longer live; one that simply expires closes them only when something next ends sessions on its seat.
  Anyone with that cookie and a document open goes on editing until then. (0613, M8: each minute's look over the seats ends them
  too.) *Done in [0613](0613-what-the-core-review-of-10-december-found.md).*
- **A server's `lockFolder` has the race `youStore` had.** Two servers starting at once from one folder can each read
  a stale lock, each remove it, and the second remove the first's fresh lock (`packages/server/src/index.ts`,
  `lockFolder`). `youStore` was fixed with a lock on the takeover itself (0225); the same fix fits here. *Done: `lockFolder` takes `packages/host/src/processLock.ts`, whose `takeLock` closes the race, as your settings store does.*
- **One commit builder.** The audit counted six places that write a commit out step by step (a tree, the commit,
  signing it, moving the ref only where it is still what was read): the committer's `commitFromIndex`,
  `commitToBranch` and `commitRemoval`, `signing.commitSigned`, `Spaces.commit` and `merging.writeTree`. A fix to one
  (file modes, a zero id's length, trailers) is not a fix to the others. Now that the host's git is behind the
  `Repository` interface (0224, 0248), the builder belongs there. (0613's
  2B: eight places by then, all made by `Repository.commitFiles`, one rule for links and modes.) *Done in [0623](0623-one-commit-builder.md).*
- **A store for JSON files.** Files read, changed and written whole (the workspace list, the link stores, the
  client's `you` settings, the settings form's copy) have nothing keeping their writers in turn. Seats got their own
  `inTurn`; the rest want one small `JsonStore`, a queue per file, each change taking the latest value and writing it
  whole. *Done in [0338](0338-one-way-to-write-a-file-whole.md).*
- **One checked shape and bound for every message a link takes.** Each message is checked where it is handled, some
  more than others. One check of each message's shape and size as it arrives (`PeerLink.deliver`, with zod, already a
  dependency), a bounded queue of work per link (its depth and bytes, dropped once closed), would make the peer
  layer's limits one thing to read, and answer 0225's "no backpressure on a link's messages". (For 0613's 2D: one schema
  a kind, checked in `PeerLink.deliver`; the queue bounded in bytes as well as depth.) *Done in [0621](0621-every-peer-message-checked-once.md).*
- **The sync contract gets a credential.** `ReferenceSource` declares a credential the host keeps (0206); a `Sync`
  has none, so a sync needing a token has nowhere proper to keep it. An addition to the run contract. *Done in [0422](0422-the-personal-backup-a-persons-feature.md).*

## From the core to components, later

0242 moved what the audit said to move now, and keeps *Left in the core for now* (the kernel reading a Pandoc header,
the host's default list of formats). These are the rest of the audit's §6, none begun:

- **`HookBus` out of the kernel**, into feature-kit's host half: only the host's features use it. (Into the host, its only user.) *Done in [0630](0630-the-kernels-entry-what-two-devices-agree-on.md).*
- **Image cleaning out of the kernel** (`kernel/images.ts`, about 600 lines), which breaks the kernel's own "knows no
  format" rule: a shown type's `clean?(bytes)`. The core keeps refusing any image no type can clean (the 0108 promise).
  (The image format's `clean`, kuraa.format 4.6.) *Done in [0630](0630-the-kernels-entry-what-two-devices-agree-on.md).*
- **Engine settings as a declared schema**: an engine or environment says its settings and Preferences draws a form.
  Today `runCode: ['r']`, `rImages` and `--r-image` are the core's, and a third-party engine cannot be turned on from
  Preferences. Worth it when a second engine exists.
  *Done in [1000](1000-what-the-review-of-21-december-found.md) (M1).*
- **`GET /api/companions`** (core code serving the annotations' history) as a feature route over `ctx.history`.
- **Highlighting languages** (`languages.ts`, about 30 modes and BibTeX) through an `editor.language@1` contribution
  point. *Settled by [0336](0336-languages-loaded-as-wanted.md).*
- **The desktop bridge's `join`** (`apps/tauri/src/bridge.ts`, `allow-join`): nothing calls it. A component's client
  half can reach it, so it should go. *Done in [0311](0311-small-moves-out-of-the-core.md).*
- **A `Transport` interface** for DHT, relay, TCP, LAN and tunnels, internal until phones (0221) need another; the core
  keeps the handshake, admission and every limit. *Done in [0360](0360-every-transport-let-go-in-the-background.md).*
- **The Settings sections for reference libraries, paired devices and syncs** as each component's own panel, once 0206
  lands. *Done in [0427](0427-run-kits-kinds-become-brokers-points.md).*

## Left from splitting the files into parts

- **`Host` still passes calls through.** host.ts keeps a one-line delegation for each public method that moved to a
  part, so http.ts, peers/rooms.ts and the tests did not change. Letting them call the parts would let the
  delegations go, one caller at a time.
- **`compileForRender`, `writeForRender` and `editedDocuments`** are still Host's own; they belong with renders or
  features.
- **Most of `Editor.vue`'s `open()` stays.** Only the features of a room moved (`roomFeatures.ts`). The rest reads and
  writes about 35 of the component's names and sets eight of its variables; moving it would mean a `RoomSession`
  object owning them, a redesign of the code where 0134 and 0136's races were, not a move. Decided against for now.
- **`api.ts` is three files, not one per area.** Splitting `HostApi` by area would add a delegating method for each of
  about 120 one-line methods and make nothing simpler.
- **`heard`, `welcome` and `welcomed` stay in `node.ts`**, on purpose: they write the node's own state and call nearly
  every part.

## Tests that fail now and then

Each passed when run again alone; none is known to hide a bug, but each costs a rerun.

- `tests/e2e/references.spec.ts:445` (0239, a new note started from an item's page): about one run in five on main,
  the caret not moved home.
- `tests/e2e/quick-open.spec.ts:10`: `aria-selected` now and then.
- `tests/e2e/spaces.spec.ts:30` (a document only two people read): timed out under heavy load.
- The R-in-Podman tests (`runner.test`, `packages.test`): the R session killed (exit -9) under load. The Podman machine
  here has 2 GiB; `podman machine set --memory 6144` should end it.
- `outside-component.test` ("typechecks against the published contracts alone"): TS7016 for a kit whose `dist` another
  build is writing at that moment.
- `server.test` ("takes members' connections on its port"): a wait for the server to listen, under load.
- `sessions.test` ("a change the app makes on a device that does not lead the room"): timed out once under load,
  before 0246.

## One thing to look at

- **A commit made outside the app on another member's host reached the hub slowly.** In `hub.spec`, a git commit Bo
  made in his workspace's folder, not through the app, had not reached the hub's copy within 30 seconds; the spec now
  makes the change through the app. Worth finding whether a commit from outside is picked up and passed on as soon as
  it should be. *Found (0613 M2): it was not passed on until the next commit made in the app. The host now watches the
  branches' refs and tells of a commit made outside the app on the branch checked out as of its own (repo-robustness).*

## Already in other records

The made-key weakness of the "lower key makes merges" rule (0038, 0229) is in 0246's *Not done*. A split while both
sides hold unsaved typing keeps a conflict block with both (0077's known limit, seen again in 0246's widened test).
