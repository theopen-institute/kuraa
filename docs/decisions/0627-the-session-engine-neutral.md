---
status: done
area: components
changes: [0423]
---
# 0627 · The session engine-neutral: ProseMirror's binding its own, runs the run broker's words

> Answers [0613](0613-what-the-core-review-of-10-december-found.md) §4.2 ("The session layer engine-neutral: the
> ProseMirror binding the editor's, run records the run broker's messages"), by
> [0418](0418-the-core-the-shell-and-surfaces.md)'s line between fundamentals and built-in elements. Builds what
> [0423](0423-the-editor-a-component-its-contract-apart.md) §4 asked of the room's base ("engine-neutral, with
> `room.prosemirror({ schema })` an adapter") inside the session itself; keeps [0319](0319-device-data.md)'s runs
> service and [0246](0246-the-lead-of-a-session.md)'s room protocol.

**Status: accepted; built.**

## What it was

`packages/session`, the core's rooms (a fundamental: live editing over Yjs), named a text engine and a broker's
records:

- its client bound a room to ProseMirror (y-prosemirror's sync, cursor and undo plugins, the presence plugin, the undo
  steps of 0537) and read and wrote rooms as ProseMirror's documents (what was not acknowledged, what an earlier room
  left, carried in: 0136);
- its server read and applied ProseMirror's documents (`read`, `apply`, `encodeDoc`, `decodeDoc`, `patchState`), and
  made and read features' anchors (0082) as ProseMirror's positions from a schema;
- its model carried run-kit's `RunRecord` and the runner's session (`RunSessionInfo`), and its room messages the
  runner's `run`, `runs-removed`, `run-session` and `packages`.

So 0423's "the room's base is any editor's" held at the page's contract (`kuraa.rooms`) but not beneath it, and the
runner could not leave the core while the core's room layer named its records (0613 §4.11, the hub reviewer's
blocker (a)).

## What it is now

### The session names no engine

`@kuraa-writer/session` depends on Yjs, y-protocols, y-indexeddb and Hocuspocus alone (lint keeps it so: no
`prosemirror-*`, no `y-prosemirror`, no package of Kuraa's).

- **A room's document is its engine's binding's** (`content.ts`, `RoomContent<D>`): how a document is written into a
  room's Yjs document (`seed`, under `FRAGMENT`, the root type of whatever kind the engine makes), made the room's as a
  minimal difference (`update`), read back (`read`), and how a place in it is named so that it moves with everyone's
  typing (`anchorAt`, `positionOf`, in the engine's positions). The session's code takes one where it needs one:
  - the relay: `read(room, content)`, `apply(room, content, doc)`, `features(room, positions)`,
    `seedFeatures(room, positions, person, seed)`; a room is seeded only from a state (`RoomSeed` is `{ state, own? }`:
    the host always made its own state, by `encodeDoc`, so the document form went unused);
  - rooms' states: `encodeState`, `decodeState`, `patchState`, `featuresOfState`, each given the binding;
  - the client's connection: its Yjs document (`doc`), its presence (`awareness`), who is someone else (`someoneElse`,
    0178), what was not acknowledged and what an earlier room left read by the caller's reader (`unsent(read)`,
    `left(read)`), an edit of the client's (`transact`), a feature's state with the binding's positions
    (`feature(id, person, positions)`); the cache's word that a room holds a document is its root type's length,
    whatever its kind;
  - typing (0436): the session tracks it and says it in presence; which of the client's changes are the person's
    typing is the binding's to say (`connectRoom`'s `typed`);
  - what a change from another device touches (`whatChanged`): the document is any type whose root is `FRAGMENT`.
- **ProseMirror's binding is `@kuraa-writer/session-prosemirror`**, the core's one copy of y-prosemirror (0423 §4's
  words kept): `.` `roomContent(schema)` (one for each schema; anchors sized from the schema as before, the same on the
  host and the page), `/server` the host's (`encodeDoc`, `decodeDoc`, `patchState`, `featuresOfState`, as the host had
  them), `/client` the page's (`prosemirrorBinding(connection, schema)`: the plugins, undo, redo, `isRemote`,
  `snapshot`, `apply`, `unsent`, `left`; `typedHere`, the presence plugin, the undo steps), `/testing` the headless
  clients the host's tests use.
- **Why its own package, not prosemirror-kit's or the text editor's.** The brief left it to who else uses it: only the
  core does, the host's rooms (a file read into a room and written from it, features' anchors) and the page's (the
  adapter `room.prosemirror({ schema })` it gives every editor, carrying what was typed, 0136). No component imports
  y-prosemirror or Yjs. The text editor is a sealed component, which the host cannot import and whose rooms it must
  still fill; prosemirror-kit is a published kit, which would then carry Yjs and a private package of the core's to
  every component for nothing they use. 0423 had already decided the adapter is the core's ("an adapter is the core's,
  not the surface's"), and the adapter's shape stays prosemirror-kit's `ProseMirrorRoom`. **No kit changes**: the
  page's contract (`kuraa.rooms` 2.0, `kuraa.prosemirror` 1.2) is as it was; another engine's surface would be given
  its own binding beside this one, over the same session.

### Runs are the run broker's words

- **Run records left the session's model.** The runner's words travel on the session's generic channel, the one
  components speak on (`{ type: 'feature', feature, message, path }`, 0082), under the runs service's name:
  `{ type: 'feature', feature: 'kuraa.runs', path, message }`, `message` one of `{ type: 'run', run }`,
  `{ type: 'runs-removed', path, ids }`, `{ type: 'run-session', session }`, `{ type: 'packages', engine, message }`
  (path null: every document open), as they were before. The host says them (`run-messages.ts`: `RUNS_WORD`,
  `RunsMessage`, `RunSessionInfo`, `runsMessage`), the client reads them (`runs.ts`: `RUNS_WORD`, `RunsMessage`;
  `RunSessionInfo` as the API's answers are read, `apiTypes.ts`), and the core's rooms on the page give them to the
  document's runner alone, never to a component as its word.
- **What a document's runs are, as people see them, is the runs service's** (`HostRuns` in `runs-service.ts`:
  `runsOf`, `pendingOf`, `clear`): this device's latest, the other devices' as the component sharing them has them,
  less those cleared, with those waiting for another device; the host's own methods of those names ask it.
- The tools' word (`tools`) stays a room message of the core's own: it says only that the tools changed, names no
  record, and is the downloads' too (0625).

## Compatibility

- **Between devices, nothing changed.** A room's Yjs document is written and read byte for byte as before (the same
  fragment, the same patched y-prosemirror, the same feature maps and seeding), so `ROOM_PROTOCOL` (0246's 2) and the
  peer protocol stay; runs between devices travel by their own messages (0058, 0062), which are as they were.
- **Between a page and a host of different versions** (an app pointed at another computer's hub, 0204), the runner's
  words changed shape: a page of this version on an earlier host, or an earlier page on this host, no longer hears a
  document's runs live (queued, running, done, cleared, its session, packages); it sees them as it opens the document
  (`/api/runs`), and everything else either says is as before. There is no number between a page and its host to
  raise; it is said here. Kept for no older release (backwards compatibility has very low value while Kuraa is
  prototyped): the page reads only the new shape.
- Nothing changes for the person using the app on one version.

## Not done

- Awareness in source positions (0423 step 1's "not given") still waits for a reader that wants it; the cursors stay
  the binding's plugins'. *Known limit.*
- The run broker's routes (`/api/runs…`) and engine settings are still the core's (0613 §4.11's other blockers).
