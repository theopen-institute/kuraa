---
status: in progress
area: components
---
# 0146 · Components' own extension points

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0403](0403-one-manifest-versioned-points.md), [0417](0417-feature-5-shell-and-surfaces.md) and [0906](0906-callout-kinds-components-add.md).
<!-- /made -->

*Since [0218](0218-search-properties-from-other-components.md): a host half's contribution may be made from its own
context, for each workspace it is open for (`contributeOpened`, feature contract 2.12), where what it gives reads the
workspace as its component does.*

**Status: steps 1 and 2 built** (the contract and its registry on both halves, Settings, `/contract`
entries and their lint rule, the example's point; `files.rows`, with documents in documents,
[0147](0147-documents-in-documents.md)). Step 3, comments following a split, waits: see its section. A component may offer **extension points** of its own, which other components
contribute to, as the core offers hooks today. The core keeps them in one registry, checks their
versions, gives each point's component only the contributions of components in use, and shows in
Settings which components build on which. Components import each other only through a `/contract`
entry of types, point tokens and pure functions. The first two points are the file tree's rows
(nesting a document by dropping it onto another) and a split's aftermath (comments following the
text they are on), both for documents with children, decided apart.

The owner, of the record as proposed: *"okay, go through with those next steps."*

The owner, of documents with children and splitting, which a gap analysis against dedicated writing apps put
first among what Kuraa lacks:

> "Specifically, this "documents with children" and splitting constitute a component that modifies
> the sidebar component. Do we currently have an architecture for hierarchical components like that?
> If not, would it be useful, to allow people to build on existing components without having to
> completely reinvent them?"

And, offered two kinds of building on (the core's picture of the files, and a component's own
behaviour):

> "Okay, let's start with the sub-components architecture. The app defines contracts and interface
> points for components. Your proposal is to allow components to *also* define their own interface
> points?"

They are what the owner calls interface points; here, **extension points**, as they are usually
called (Eclipse's, VS Code's contribution points).

## What is there now

**Only the core offers places to extend.** Every hook is the contract's (`@kuraa/feature-kit`):
`marks`, `fileMenu`, `documentMenu`, `views`, `folderViews`, panels, editor plugins, a session's
`compileFolder`. Components fill them, and [0087](0087-navigation-is-made-of-components.md) says no
component depends on another: the core gathers the views that are on and gives them to the layout.

**Components share code by importing it, unchecked.** The corkboard draws its cards from the file
tree's own code (`buildTree`, `nudgeName`, `shownName` from `@kuraa/files/tree`) and colours them
with the details component's (`DEFAULT_STATUSES`, `labelColour` from `@kuraa/details/details`).
Compile copies the tree's sort instead (`book.ts`: "As the tree sorts them"), so the order a folder
is shown in is written twice, in two packages, and used in three. Nothing says which of a component's modules
others may use, so any change inside one may break another; the lint rules keep run components
apart ("Engines, environments, tools and syncs meet only through @kuraa/run-kit") but say nothing
between features.

So a component that wants to change what another does (the tree to take a document dropped onto a
document; comments to follow text split into a new document) has no way to, short of changing that
component.

## What is decided

### Two kinds of place to extend

- **The core's hooks**, for what many components that know nothing of each other need: the files
  and the shape of the workspace, documents, the editor, menus, panels. These stay as they are and
  grow as they do now. The shared picture of the files (a folder's text, for documents with
  children) is one of these: the tree, the corkboard, the outline and Compile all need it, and
  a point offered by the tree would leave the others blind.
- **A component's own extension points**, for what only that component does: how the tree takes a
  drop, what Compile does with each section, what follows a split.

The rule of thumb: what two components that know nothing of each other both need is the core's;
what changes one component's own behaviour is that component's to offer.

### The contract

An extension point is a **token**, made by the component that offers it, naming the point and its
version, and carrying the type of what is contributed:

```ts
// @kuraa/files/contract
import { extensionPoint } from '@kuraa/feature-kit';
export interface RowExtension { /* … */ }
export const ROWS = extensionPoint<RowExtension>('files.rows', 1);
```

On each half of a feature (`ClientFeature`, `HostFeature`), two new optional fields, and a third on
the host half:

- **`provides`**: the points it offers, by token. A point's id begins with its component's id and a
  dot (`files.rows`): a component offers points only under its own name, so two never collide. A
  component may offer two versions of a point at once (`ROWS_V1`, `ROWS_V2`), to move contributors
  from one to the other.
- **`contributes`**: what it brings to others' points, each `{ point, contribution }`, where the
  contribution has the point's type (plain values and functions).
- **`requires`** (the host half's): the components it cannot be used without (below). Absent: none.
  The host counts it in whether the component is on, and tells the page (`FeatureStatus.requires`),
  which counts it again for what this person hid.

The component that offers a point reads what is contributed to it from its context
(`FeatureClientContext`, or `FeatureContext` on the host):

- **`contributions(point)`**: each contribution in use, with the id of the component it is from, in
  the order components are listed (`@kuraa/features`), the same on every device of a release;
- **`onContributions(fn)`**: told when they may have changed (a component turned on or off, or
  hidden by this person), returning how to stop.

Both are optional in the contract, absent in a core from before them, as 0142's calls are.

Each half extends only its own side: a client half contributes to client points, a host half to
host points.

### When a contribution is used

A contribution is given to the point's component only while **both** components are in use: on for
the host and the workspace, and, for client halves, not hidden by this person (the three switches
of Settings › Components, [0095](0095-components-in-one-table.md)). Off still never changes a file.

**Building on is soft by default.** While the component offering a point is off, its contributions
are simply not asked for; the component that made them goes on doing whatever else it does. A
sub-documents component with the file tree off still splits and merges from the editor; only
dropping a document onto a document in the tree is gone, with the tree.

**`requires` is for a component that makes no sense alone**, such as a set of extra columns for the
outline. It is in use only while every component it requires is. Settings › Components says so
beside its switch (*Needs Files*, waiting while Files is off), and turning off a component others
require says which go with it. A loop of requirements is refused when components are loaded, saying
which.

### Versions

A point's version is a single number, changed only when the point changes in a way its contributors
must change for (a field renamed or its meaning changed; one added as optional is not a change). A
contribution states the version it was written for, through the token it names. The core passes
over a contribution for a version the point's component does not offer, and Settings › Components
says why (*Built for Files' rows 1; this Files offers 2*), as the host refuses a component written
for another `FEATURE_API_VERSION`. This settles versions for extension points only; versions of the
whole contract stay as [0091](0091-the-feature-runtime-commands-and-places.md) left them.

### Contributions may be code

A contribution may hold functions. Every component already has full access (0091: trusted as
installed programs), so this gives none any more. But a contribution must not break the component
it extends, as a feature cannot refuse or hold up what the core does: the core wraps each function
it hands over (itself, where it is a function, or each function among its own fields), so a
contribution that throws, or rejects, is logged with its component's id and taken as having said
nothing (`undefined`), which a point's component reads as no. A slow one is
the offering component's to bound, where it waits.

### Where the types live: a component's `/contract`

A component that offers points, or code for others to use, does so from a **`/contract`** entry of
its package (`@kuraa/files/contract`): types, point tokens, and pure functions over plain data, free
of any framework and of the component's own state, as `@kuraa/feature-kit` is. It is a published
interface, as the core's contract is: changed with care, its points versioned.

A component imports another only through its `/contract`; a new lint rule says so, beside the rule
that keeps run components apart. The corkboard's imports move there: the tree's sort and order
helpers to `@kuraa/files/contract` (Compile then uses them in place of its copy), the statuses and
label colours to `@kuraa/details/contract`; the import's use of Compile's settings and of the
annotations' format to `@kuraa/compile/contract` and `@kuraa/annotations/contract`. The subpaths they
went through before (`@kuraa/files/tree`, `@kuraa/details/details`, `@kuraa/annotations/format`) are
no longer exported. A contract is browser-safe too, as client halves use it: no framework, no Node,
no core. Sharing code this way needs no extension point: it is a library, not a contribution.

### In Settings

Settings › Components shows, under a component's description, what it needs (*Needs Files.*, or
*Needs Files: off until it is on.*), what it builds on (*Adds to Files.*), what builds on it
(*Nesting adds to this.*), so whoever turns it off knows what else changes, and any contribution no
component here can use (*Written for version 1 of Files’s rows, which this Files does not offer (it
offers 2): not used.*). The host says what its halves offer and bring (`FeatureStatus.provides` and
`contributes`, as `files.rows@1`); the page knows its own.

These are additions to the contract, so `FEATURE_API_VERSION` stays 2.

## The first two points

Both come with documents with children and splitting (a component of their own, `@kuraa/subdocuments`,
to be decided in a record of its own: a folder's text kept in the folder, as `index.md`, and given
to every view through the core's picture of the files). They are here as the cases the mechanism is
built and tested against.

### `files.rows`: what the tree does with a drop (client)

Offered by `@kuraa/files`. Today a row dropped onto a folder moves into it, and between two rows is
placed there; onto a document, nothing. The point lets other components take drops the tree does
not:

```ts
export interface RowExtension {
  /** Whether `dragged` may be dropped onto the row of `onto` (a document): the row shows it may. */
  canDrop?(dragged: string, onto: string): boolean;
  /** `dragged` dropped onto `onto`: done (true), or not this contribution's to take (false). */
  drop?(dragged: string, onto: string): Promise<boolean>;
}
```

The first contribution that takes a drop has it. `@kuraa/subdocuments` contributes: a document
dropped onto a document is nested in it (the one dropped onto becomes a folder with its text, if it
is not one yet). It is the tree's own: another navigation view, or the corkboard, has gestures of
its own, and would offer a point of its own if others are to extend them.

### `subdocuments.split`: what follows a split (host) *(not built: [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md) has comments follow a split by its commit)*

Offered by `@kuraa/subdocuments`. Splitting a document moves the text after the cursor into a new
document. Comments on that text are each person's own file (`p01.md.annotations/@<id>.jsonld`,
[0082](0082-annotations.md)), changed only from that person's devices, so the device that splits
cannot move anyone else's. The point tells every device of a split once it is there:

```ts
export interface SplitExtension {
  /** A split was made, here or elsewhere and brought in: text of `from` now begins `to`. */
  split?(s: { from: string; to: string; commit: string }): Promise<void>;
}
```

`@kuraa/annotations` contributes: on each device, for its own person, comments on `from` whose quote
is no longer found there but is found in `to` are moved to `to`, in one change of that person's own
files. A person whose devices are all off finds theirs moved when one next starts and brings the
split in.

For other devices to know a split was made, its commit says so (a `Kuraa-Split: <from> -> <to>`
trailer), and `FeatureHistory.log` gains each commit's trailers, so the component's host half finds
splits among commits brought in (its `merge` event) as among its own.

## Why this way

- **Not everything in the core's contract.** Every component's details would become the core's (the
  tree's drops, Compile's sections), and only the core's authors could make a place to extend. Third
  parties are to add every kind of component; they should be able to build on each other's.
- **Not importing code, as now.** It knows nothing of on and off or of versions, and copies drift
  (Compile's sort). `/contract` keeps the reuse and says what may be relied on.
- **Not overriding a component's parts** (a view that wraps the tree and replaces its drop handling):
  it breaks whenever the component changes inside.
- **Not one bus of events between components**: untyped, unversioned, and nobody could say which
  components build on which.
- **Soft by default**, as most building on adds to a component rather than being nothing without
  it; turning a component off should take as little else with it as can be.

## The build order

1. *Built.* The contract (`extensionPoint`, `contribute`, `provides`, `contributes`, `requires`,
   `contributions`, `onContributions`; `@kuraa/feature-kit`'s `extensions.ts`, the same on both
   halves), the registry on the host (`HostFeatures`) and in the page (`featureHost`), the wrapping
   of contributions, and Settings › Components. The example offers a point, `marks.notes` (notes on
   each mark `GET all` lists, from `@kuraa/feature-example/contract`), and a second example, **Mark
   lengths** (`markLengthsFeature`), builds on it, adding each mark's length; the browser tests' host
   has both. The lint rule, with the corkboard's, the set list's, the import's and Compile's shared
   code moved into `/contract` entries.
2. *Built.* `files.rows`, with `@kuraa/subdocuments` ([0147](0147-documents-in-documents.md)): the tree
   asks the contributions whether a row may be dropped onto a document's, shows it, and gives the drop
   to the first that takes it.
3. *Not built: comments follow a split without it ([1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md)).* `subdocuments.split`, with `@kuraa/annotations`, and trailers in `FeatureHistory.log`.
   Building 0147 showed what the point alone cannot do: while a document is open, its comments are
   kept in its room and written by the room, so not even a person's own device can move them from a
   host half; and nobody's device can move anyone else's. Each split commits its trailer
   (`Kuraa-Split: <from> -> <to>`), so the point can be added without changing splits; what it waits on
   is the annotations' room state taking comments across, to be decided with them.

## Not decided

- The order of contributions from components loaded from elsewhere, once they can be (0091): after
  the standard list's, by id, until loading is designed.
  *Settled by [0841](0841-kuraas-own-components-made-from-their-manifests.md): after Kuraa's own, in folder order.*
- Whether a point may be offered by more than one component (a second tree offering `files.rows`):
  not for now, as a point's id is its component's. *Answered in the item itself.*
- Contributions to points of components that are not loaded: passed over, said in Settings, as for
  a version not offered. *Answered in the item itself.*
