---
status: done
area: components
---
# 0629 · The person's workspaces, a service

> Answers [0613](0613-what-the-core-review-of-10-december-found.md) §4.4 ("A hub-level `kuraa.workspaces` service:
> imports across workspaces, system search and moves elsewhere on it"), by
> [0418](0418-the-core-the-shell-and-surfaces.md)'s line between fundamentals and built-in elements. Moves
> [0391](0391-the-platform-for-the-host.md) step 3 (the system's search) out of the core; keeps
> [0393](0393-move-to-another-workspace.md) (moves to another workspace) and
> [0415](0415-documents-imported-from-another-workspace.md) (imports) in it, out of the hub.

**Status: accepted; built.**

## What it was

Whatever worked across the person's workspaces on a device sat in the hub, each reaching into its list and open hosts
in its own way: moves to another workspace (0393), imports and their comments sent back (0415), the other workspaces'
export styles (0471, `ctx.otherWorkspaces`), and the system's search (0391, `systemSearch.ts`, run by the hub on a
clock of its own). Nothing outside the core could do any of it: a part saw one workspace, or none.

## What it is now

### The core's `kuraa.workspaces` (host-kit, service point 1.0)

The hub's list and open hosts said once (`workspaces-here.ts`, `WorkspacesHere`), for the core and, as the service
`kuraa.workspaces`, for person parts (`ctx.service(WORKSPACES_SERVICE)`):

- `list()`: the person's workspaces here, in the list's order, each with its name, its keys (0394) and whether it is
  open. Anyone's who names the service.
- `on(fn)`: told as one opens, closes, is renamed or taken off the list, and as the person leaves the device (`left`,
  awaited for up to five seconds before the hub takes their things away). Stopped with the part.
- `documents(ws)`, `read(ws, path)`, `words(ws, path)`: an open workspace's documents as its index has them (each with
  the stamp that changes as it does), a file's text, a document's words as its type reads them. Through its own
  host's checks, as its own workspace parts read: a path within it, never through a link, a shown file not read as
  text, a room's live text. Each needs the manifest's `"may": ["workspaces.read"]`.
- `edit(ws, path, change, { message })`: a file changed through its own host (`editFile`: its rules, the person's
  rights there, a commit), never the core's own files, as a workspace part's `edit`. Needs `"may": ["workspaces.edit"]`.

Only a hub that is its person's own gives it: never a server's (its workspaces are other people's), never a seat's.
`component-fakes` gives `fakeWorkspaces`.

Its first use is the core's own: `ctx.otherWorkspaces` (0471) now reads the other workspaces' export styles through
`WorkspacesHere` (`otherStylesOver`), not the hub's maps.

### Moved: the system's search, a component

`packages/system-search` (feature `system-search`, "System search", a person's feature in the System group, on by
default): a person part over `kuraa.workspaces` and the platform's `searchIndex`, which the hub now gives person parts
on the host's side (`platform.searchIndex`), as the person's own (each item given with their word, 0479), and only
where the device's app offers it, never on a server. What it does is 0391 step 3's, unchanged: a round a minute after
it starts, then every five minutes, hourly while the device saves its battery; a document given again only where its
stamp and then what is given changed; a workspace taken off the list taken out at once; everything taken out as its
person leaves. What was given is kept in the part's own keeping (`ctx.kept`) rather than `.kuraa-system-search.json`;
the hub reads that old file once, takes out of the system's index what it named, and removes it, so nothing given
before is left unknown.

### Stayed in the core: moves and imports, out of the hub

`across.ts` (`Across`, `hub.across`), on `WorkspacesHere`: moves to another workspace (0393, 0542) and imports (0415:
imported, how an import stands, updated, the person's comments on imports sent back after a commit and as a workspace
opens). They stay the core's because what they need is more than the service gives, and giving it would widen the
service a lot:

- an import reads a document's blobs and its log at a commit, after committing its open room first, and writes the
  copy byte for byte into the core's own folder (`.kuraa/imports`), which no part may change;
- sending comments back asks each companion's component of the workspace (`features.sendBack`);
- a move copies a file or folder with its companion folders, its own files and order file into another workspace,
  commits it there, and only then takes it out of this one, weighing whose own files each workspace lets go with it:
  two hosts' persistence in turn, not a file changed.

### The page: `elsewhere.ts`

The client's moves to another workspace, imports from one and who the hub says you are (`moveElsewhere`,
`importElsewhere`, `whoFromHub`) out of `App.vue` into `elsewhere.ts` (`useElsewhere`). No behaviour changes.

## Also

- The workspace's index no longer fails whole on a link among its files: `resolvePath` refusing one threw past the
  `catch` meant for a file gone, so `documents()` failed for every workspace holding a link (shown by
  `workspaces-here.test.ts`).
- `personTag` (the person's word for the platform's services, 0479) in `person-word.ts`, shared by the device hub and
  the hub.

## Not decided

- **System search's switch.** As a component it has a switch (Settings › Components, the You tab), where 0391 said
  the system's own setting decides whether Kuraa is found. Switched off, it stops giving; what it gave stays in the
  system's index until it is on again, or the person leaves the device. Whether switching it off should take
  everything out, or whether it should have no switch at all: the owner's. *Settled by
  [1000](1000-what-the-review-of-21-december-found.md) (R7): switched off, what it gave of the person's is taken out.*
- **Person part or the hub's point.** 0628 (notices out of the core, on `main` beside this) moved notices out as a device's
  feature contributing to a point the hub reads; this moves system search out as a person's part given a service.
  Both work; whether the core should prefer one shape for what the device offers to the person: the owner's.
