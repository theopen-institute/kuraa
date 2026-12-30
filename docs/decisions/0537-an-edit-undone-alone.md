---
status: done
area: editor
---
# 0537 · An edit undone alone

> Reported by the owner (2026-12-08): *"I clicked "add cover" and it automatically used the last image I created. I
> did command z and it removed the cover (good) but it didn't replace the image it removed (bad)"*.

**Status: built.** It keeps [0419](0419-an-icon-and-a-cover-by-chance.md)'s promise (*"Either is one edit of the
header, undone as any"*) where an edit lands beside another, and adds `kuraa.prosemirror` 1.6.

## What happened

An image had just been pasted into a document (in a browser on the owner's server) and Add cover pressed. The cover
was one of the workspace's two loose pictures, as 0419 has it. One ⌘Z then took back the cover **and** the pasted
image: its line was gone from the file, and a second ⌘Z had nothing of it to put back.

The session's undo (Yjs's, through y-prosemirror) takes edits made within half a second of one another back
together, as it should for typing. An image is written in when its upload answers, and a cover when the server says
where to take one from. Both wait on the server, so the two can land within that half second, and were then one step.
A browser test pressing Add cover as the image was added took both back with one ⌘Z, three times in three.

A second thing in Chromium (and Firefox): the click left the focus on Add cover, and the button goes once the cover
is set. The focus was then nowhere, and ⌘Z there is the files' undo ([0397](0397-undo-for-files.md)), so it did
nothing to the document. Safari does not focus a button it clicks, so there the focus stayed in the text.

## What changes

- **An edit may be an undo step of its own**: prosemirror-kit's `UNDO_STEP` meta, set to true, `kuraa.prosemirror`
  1.6. The session (`undoSteps.ts`, after y-prosemirror's sync and undo plugins) closes the step before such an edit
  as the state is made, and closes the edit's own step once it has reached the document's Yjs. Neither the edit before
  it nor the edit after it is merged with it.
- **Marked so**: a header written by a feature (the open header's `set` and `write`: Add cover, Add icon, Remove,
  Reposition, Document settings), and an image added from a file once it is uploaded. Typing the title is not: its
  characters merge as any typing.
- **The row above the title gives the focus back to the text** before what changes the document (Add icon, Add cover),
  where it was, so ⌘Z takes that back in every browser. What changes nothing there (Comment, 0530) leaves the focus
  alone.

## Not done

- The editor for text that is no document (`textEditor.ts`, ProseMirror's own history) takes no notice of
  `UNDO_STEP`. Nothing there waits on a server. *Known limit.*
