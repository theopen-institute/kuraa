---
status: done
area: editor
changes: [0108, 0109]
---
# 0882 · A picture not here yet, shown on its way

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md) and [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

An image a document names whose file is not in the workspace yet is shown as a frame of its shape, *On its way*, and
looked for again as the workspace's files change, so that it shows the moment its file has come; the device that added
it tells the file's size through the live session, so the frame has its shape before the file does.

## Why

Found in the trial of sealed refs (0868), 2026-12-18: a picture added on the Mac, 338 KB, showed on the phone as
*Image not found*, then was there once the document was opened again. The live session carries the text between the
devices in seconds, the image's line with it; the file itself comes with the next sealed pack, fetched and brought in
within the minute. The editor met the line first, asked the host for the file, was told 404, and marked the image
missing, once and for good: an image's source was resolved once per `src` ([images.ts](../../components/format-pandoc/src/editor/images.ts)),
never again. Nothing in the host was slow: a file added is committed at once, its pack written as the commit is
announced, the other device fetching as it hears. The same race stands with pack logs, and for any file: the editor
alone had to change. Asked by the owner (2026-12-18): *"We need a better interface for showing photo changes more
quickly, even just a loading indicator with dimensions would be fine, while the file itself syncs on the backend."*

## What it decides

1. **Looked for again.** An image of the workspace that is not here is looked for again each time the workspace's files
   change, as the host's change feed says (0204), and shown as soon as it is there. `WorkspaceFiles.changed(listener)`
   (format-kit) is how a document's files say so, the page's follow of the feed behind it.
2. **On its way, in its shape.** The device adding an image (pasted, dropped, chosen) tells the file's path and size,
   width and height in pixels, through the room's presence (y-protocols' awareness, as cursors and typing are told:
   0436), for as long as its document is open. An editor meeting an image not here whose size the session tells shows a
   frame of that shape, the picture's own width at most the line's, with *On its way* and the file's name in it; one no
   one tells of says *Image not found*, as before. Either way it is looked for again (item 1). `ProseMirrorRoom.presence`
   and `EditorContext.presence` carry the telling: `tell(field, value)`, `told(field)`, `onTold(listener)`.
3. **Nothing kept.** What the session tells is ephemeral, gone with the page that told it; the document's text is not
   changed to carry a size (Pandoc's `width=` would set how it shows, not say what it is).

## Steps

1. **The contracts and the page**: `WorkspaceFiles.changed` (format-kit), `ProseMirrorRoom.presence` and
   `EditorContext.presence` (prosemirror-kit), the page's follow of the feed telling the files of each open document,
   the binding telling through the room's awareness, the editor handing both on. **Built.**
2. **The image view**: a workspace image not here looked for again as files change and as the session tells; the frame
   in the told shape, *On its way*, where the size is told; the device adding an image telling its size. **Built.**

## Not decided

- Whether other kinds of file a document shows (a linked PDF, a data file a block reads) should be told the same way.
  *Done in [1149](1149-ten-more-open-questions-bibliographies-and-back.md) for a linked file.*

## Later

- A document opened on a device after the picture's session ended, before its file comes, says *Image not found* until
  it arrives: the host could say which files a commit names that are not yet here, so the frame shows then too.
  *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
