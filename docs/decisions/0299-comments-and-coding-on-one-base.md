---
status: in progress
area: research
changes: [0082]
---
# 0299 · Comments and coding: two components on one annotations base

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0780](0780-a-testers-third-round-small-faults.md).
<!-- /made -->

Changes [0082](0082-annotations.md)'s *coding and comments together, as one component*; builds on
[0146](0146-components-own-extension-points.md) (components' own extension points, `requires`).

**Status: accepted; steps 1 and 2 built.** Three components: `@kuraa/annotations` (the base, its point `annotations.kinds` in `src/kinds.ts`, what the types share in `src/kit/`), `@kuraa/comments` and `@kuraa/coding`. Settings are not carried over (below). Step 3 is for later.

The owner, asking whether to split the annotations component into comments and codes with a common
backend: *"I plan to add significant type-specific complexity to each of comments and codes, and
possibly add other types."* Then, offered a base component that owns the files and a point each type
contributes to: *"yes, draft the record and start step 1"*.

0082 already said that coding and comments *share a strong base and may part ways in their details
later*, and that inside the package *the base … is one module, and coding and comments are each a
part built on it*. The second never quite held: the client half is one file of some 2,600 lines with one
store, one walk over everyone's annotations, and one band under the title that draws codes and
comments together, the two told apart by `coding(ctx)` and `commenting(ctx)` at each turn. Each grows
there by reaching past the other.

## What is decided

**Three components.** `annotations`, the base; `comments` and `coding`, each built on it
(`requires: ['annotations']`). A type added later (highlights, memos, suggestions) is a fourth
component on the same base, not a change to it.

**The base keeps the id `annotations`**, and with it everything a workspace holds: the companion folder
(`<doc>.annotations/@<person>.jsonld`), its file type and merge, the room map
(`feature:annotations:<person>`), and the format (W3C Web Annotations, told apart by `motivation`).
Nothing in a workspace moves, and a host without the new components reads and merges the same files.

### What the base owns

What every type of annotation needs, and only the base may do, since the core gives each component
its own companion folder, room map and files to write (0082's hooks):

- **The files and the room**: the companion's type and merge, seeding the room from it and writing it
  back, each passage named again as the text has it; the `shown` route that writes a PDF's
  annotations (0202), each item checked by the type that claims its motivation.
- **Finding them**: everyone's annotations in a document, from the room and from the files of people
  not in it, each found at its passage or *no longer found*; whose are shown (everyone's, or yours);
  people's names (0136).
- **The places they are drawn**: the margin, the band under the title (each type's action there, and
  its section), one thing open at the text at a time (a box, a card, a menu), the editor plugin itself.

### What a type owns

- Its **motivations** and their bodies (comments: `commenting`, `replying`, and for now `highlighting`;
  coding: `classifying`).
- How it is **drawn**: its decorations in the text, its marks in the margin, its action and section
  under the title.
- How it is **begun**: its commands and keys, its selection actions, its typed triggers (`#`).
- Its **panels**, its **document menu** lines, its **settings**, its **files** (the codebook is
  coding's) and **routes**, its **search properties** (0218), and what it adds to exports (comments in
  Word, 0216; comments sent to a device, 0181).

### The point

The base offers `annotations.kinds` (client and host, version 1), from `@kuraa/annotations/contract`;
each type contributes one. When the base calls a contribution it hands it what the base owns: the
document's annotations as found, writing to this person's room map, anchors, the thing open at the
text, names, the band's places. So a type writes annotations only through the base, and needs no hook
the core does not already give: 0146's contributions may be code, and a throwing one is taken as
having said nothing.

A type's own files and routes are its own, under its own id (`/api/features/coding/codebook`). Reading
everyone's annotations for Retrieve or Recent comments is reading files any component may read.

### On and off

Each is a component on Settings › Components, on or off for the host and the workspace, as any other
(0095); the switches drawn under Annotations (0082, *each a switch*) go. **Comments** is on by default,
**coding** off, as now. With the base off, both are off (*Needs Annotations*). A type that is off draws
and offers nothing; its annotations stay in the files, merged as ever, shown again when it is on. An
annotation of no type in use is kept, never shown and never dropped.

A workspace that set `annotations.coding: true`, `comments: false` or a `codebook` keeps its choice:
step 2 carries them to the new components' entries once, or, if the core offers no way for that, says
in its release notes to turn coding on again (it is the owner's own workspaces that code).

*As built (step 2):* the core offers no way. A component that is off is never opened, so coding cannot
move its own setting, and the base may write only its own files, not `.kuraa/features.json`. So nothing
is carried: a workspace that coded turns **Coding** on in Settings › Components (and names its
codebook again there, if it named one); one that had turned comments off turns **Comments** off. The
old `annotations` entries (`coding`, `comments`, `codebook`) are left where they are, read by nothing.

### What else follows

- **Highlights** (a tablet's, 0181; a PDF's, 0202) stay comments' for now, drawn as a comment is. A
  highlights type of its own is the first test of *other types*.
- **Import** (Word comments, 0199) uses the format from `@kuraa/annotations/contract`, which stays the
  base's.
- **Uses**: comments takes the base's `uses: ['devices', 'renders']` (marks from a device, sending and
  exporting with comments); the base and coding need neither.
- **A comment on a coding** (the format allows it, nothing offers it yet) is a reply as any other: the
  comments type threads replies whatever they answer. Coding showing comments in Retrieve, if wanted,
  is a point of coding's own.

## Build order

1. **Inside the package** (no change of behaviour, files, settings or contract): the base, comments and
   coding split into modules (`src/`, `src/comments/`, `src/coding/`), the base calling the two through
   an internal `AnnotationKind` interface shaped as the point will be. The single client file goes;
   so do `commenting` and `coding` checks outside their own type.
2. **Three components**: the interface published as `annotations.kinds` in `@kuraa/annotations/contract`;
   `@kuraa/comments` and `@kuraa/coding` made from `src/comments` and `src/coding`, listed in
   `@kuraa/features`; the settings carried over; the commands' ids theirs (`comments:comment`,
   `coding:code`), keys unchanged.

   *As built:* a type contributes to the point only what is drawn in the base's editor (`editor(store)`,
   given the base's store: the document's annotations as found, the room, the thing open at the text)
   and, for comments, what is drawn on a file shown as it is (`shown`); on the host, `takes(item)`, which
   annotations of a PDF's the base keeps for it. Its commands, selection actions, panels, document menu
   and keys are its own component's, as any component's, done on the base's document by its view. The
   base keeps its room and its `shown` route; a type's routes are under its own id
   (`/api/features/coding/codebook`, `/api/features/comments/recent`), and its search properties are
   said to be from it (`from: 'coding'`, `'comments'`). The switches under Annotations are gone, and
   with them the codebook route's `coding` flag and its 409 while coding was off.
3. **Later, if wanted**: highlights as a type of their own.

## Not decided here

What any type adds next (resolving a comment, mentions, suggestions; agreement between coders, 0082's
step 5). Those are each type's own, and the point of this record is that they no longer touch the
other.
