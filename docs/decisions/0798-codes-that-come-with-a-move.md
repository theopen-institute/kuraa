---
status: done
area: research
changes: [0082, 0393]
---
# 0798 · Codes that come with a move, and codes found elsewhere

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1124](1124-your-codes-found-elsewhere-brought.md) and [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).
<!-- /made -->

> The owner (2026-12-15), seeing a document moved from another workspace show "A code no longer in the codebook" five
> times in its margin: *"What's a more ergonomic way of responding to this? Can we add the codes back to the codebook
> automatically, perhaps even provisionally? This was the consequence of moving a folder from one workspace to
> another."* Two steps were proposed, and chosen: the codes go with what is moved, and codes already stranded are found
> again.

## Why it happened

A coding names its code by an id alone (`urn:uuid:…`, 0082), not by its name. A move to another workspace (0393) takes
the person's codings with the document, as they are their own files beside it; the codes they name are in the
workspace's codebook (`.kuraa/codebook.jsonld`), which stays. In the other workspace no codebook knows those ids, and a
code not known was shown as a code deleted is.

## What is decided

### 1. A move takes its codes along, provisionally

When files land in another workspace by a move (0393), each component in use there is told, by a new contribution point
`kuraa.moved-in` 1.0: which paths arrived, and from which workspace (its key and name). Coding, told, reads the codings
among them, and every code they name that this workspace's codebook lacks is brought from the codebook of the workspace
they came from: the code, with its id, name, meaning and colour, and the codes it is under (so it sits in the tree as it
did), following a code merged into another to the one that replaces it.

- **Provisional.** Each code brought is marked with the workspace it came from (`broughtFrom`, its name). The Codes panel
  shows it so (*from Fieldwork*), with **Keep** (the mark taken off), and the code's own **Merge into** and **Delete**:
  a code of the same name already here is the one to merge into. Nobody's codings change, whatever is chosen.
- **Ids kept.** The codings resolve at once, and the same code brought twice (two moves, two devices) is one code.
- **Said.** The move's note says what was brought (*3 codes added to the codebook, from Fieldwork*).
- **Where it cannot be.** Coding off in the workspace it lands in, or a codebook this person may not change, or one that
  is not a codebook as it stands: nothing is brought, the move goes on, and step 2 finds them later.

### 2. Codes not in this codebook, found again

A coding whose code this codebook does not hold at all is no longer shown as one deleted:

- **Found elsewhere.** The ids are unique, so coding looks for each in the codebooks of the person's other workspaces
  on this device. One found is shown by its own name and colour, saying where (*Distrust (from Fieldwork)*), and its
  menu offers **Add to this codebook**, which brings it (and every other code from there that this workspace's codings
  use) as step 1 does, provisionally.
- **Found nowhere.** Shown as *A code not in this codebook*, with **Name this code…**: a name typed makes a code with
  that very id, so every coding of it, everyone's, comes back at once; an existing code chosen makes it a code merged
  into that one (`isReplacedBy`), so its codings count as that code's. Nobody's codings are rewritten.
- **Deleted** codes keep saying *A code no longer in the codebook*, as before.
- **The Codes panel** lists codes used here but not in the codebook, with how many passages, and **Add** for those
  found elsewhere.

### What a component is given for it

- `kuraa.moved-in` 1.0, a contribution point (asked of every feature in use in the workspace files moved into, after
  they are committed there): `arrived({ paths, from: { workspace, name } })`, a sentence for the move's note or null.
- `WorkspaceContext.otherWorkspaces.ownFiles()` (`kuraa.host` 6.4): the files a component declares (its `files`, with
  each workspace's own settings) in the person's other workspaces open here, read only, with each workspace's keys and
  name. A new `may`, `workspaces.own` (*read its own files in your other workspaces*), as `workspaces.styles` reads only
  styles. None on a host that is not the person's own (a server's).

## Steps

1. The point, `ownFiles`, the move telling the workspace it lands in, coding bringing its codes provisionally, the
   Codes panel's **Keep**. *Built.*
2. Codes not in the codebook found elsewhere and named: the chips, their menu, the Codes panel's list. *Built.*

Coding's routes for it: `GET missing` (the codes the codings here name that the codebook lacks, each with how many and
where it is found) and `POST bring` (those, or all, brought); the codebook's change gains `keep` and `name`. Tested:
`packages/coding/test/brought.test.ts`, `packages/host/test/move-codes.test.ts` (a folder moved between two workspaces
of a hub, its codes brought and said), and in the app `tests/e2e/coding.spec.ts` (a code in no codebook named from its
tag). Not tried in the app: the move's note, a code found in another workspace and added from its tag, the Codes
panel's list and **Keep**.

## Later

- A coding naming its code's name and colour too, so a coding copied anywhere (by git, by Finder, by an import) can
  make its code again with no other workspace at hand. *Done in [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md).*
