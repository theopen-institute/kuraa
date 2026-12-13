---
status: done
area: components
---
# 0305 · A component's word to every page

**Status: built.** What a component's host half tells its client halves about no document in particular
(`FeatureContext.tell(message)`, without a path) goes to every page of the workspace through the change feed
(0204), a document open or not. Until now it went through the open documents' rooms, so it reached only pages with
a document open (the contract said so: *"or every one with any document open"*).

The owner: *"Document sets seem to stop functioning as document sets if they're moved inside another folder. That
shouldn't be."*

## What was wrong

The host kept a moved set a set: its `.kuraa-set.yml` moves with its folder, and the folder at its new place is
listed as one. The page did not know. Document sets' client half asks which folders are sets as it starts and again
when its host half tells it something changed (a file renamed, saved, deleted…), and that word went through rooms.
Showing a set's list opens no document, so no room; and a move drops the rooms of the documents inside the moved
folder, so even a document of the set open beside it heard nothing. The file list showed the moved folder as an
ordinary one (no mark, opened in the tree, no list offered) until the page was loaded again, or a document opened
and something else changed.

Every component's tells were of this kind (none gave a path): the corkboard, Compile, details, links, search,
subdocuments, templates and coding were each as deaf on a page with no document open, the corkboard, a folder's view,
among them.

## What is decided

- **Without a path, through the change feed**: `{ type: 'feature', feature, message }`, said at once to every page
  let in (not gathered with files, as a component's word is rare and may be about anything). The page hands it to its
  client halves as a room's was (`FeatureClientContext.onMessage`, the path null). Not through the rooms as well: a
  page with a document open would hear it twice. Where the host has no feed (not serving), the rooms, as before.
- **With a path, through that document's rooms**, as before: it is about that document, for the pages with it open.
- **A page that comes back after the host or the network was away** hears nothing of what was said meanwhile, as
  with a room; its file list is asked for again (0204), and a component that must know asks again when it is next
  shown.

The contract's words changed with it (`FeatureContext.tell`), not its shape: no component changes.
