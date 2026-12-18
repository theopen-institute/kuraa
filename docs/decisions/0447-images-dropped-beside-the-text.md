---
status: done
area: formats
---
# 0447 · Images dropped beside the text

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md).
<!-- /made -->

> Reported by the owner (2026-12-06): *"Really hard to drag and drop images into the app (particularly on the web)"*,
> and: *"the app is grouping the text into cells and you have to select the current cell otherwise it will not add (and
> on a website it goes to the image source url)."*

**Status: built.**

Adds to 0108 (images pasted or dropped are added through the dialog).

## What was there

The text is a column (about 650 px wide) in a pane that is wider and taller than it. Only the column took a drop:
ProseMirror's own element, where the images plugin adds image files. Its margins and the space below the text are the
editor's scroller, which took no drop, and nothing around it did. So a browser did its own thing with files dropped
there: it opened the file in place of the app (an image dragged from a website: its address), and whatever was being
done was gone. Only a drop inside the column, the "cell", worked.

## What it is now

- **A drop of files on the editor's empty space is the text's**, as a click there is (`blankPos`): beside the text it is
  passed to the line beside it, below the text to the text's end, as if dropped there (`blankDrops.ts`). So whatever
  takes a drop there takes it: an image is added through the dialog, as on the text.
- **A caret shows where** while files are dragged there (the accent colour, `.editor-drop-caret`); on the text, the
  engine's own caret shows it, as before.
- **Not above the text or beside the title**: the title takes no drop (one line of text), and the band over it (icon,
  cover) is its parts'.
- **Files dropped where nothing takes them are refused** (`strayDrops.ts`, on the window, heard after everything in it):
  the drag shows that it would not be taken, and a drop is cancelled, so it never opens in place of the app. Places that
  take files (the text, the file list, Import's box, a field for files) take them first, as they did.
- **Drags of the page's own are as they were**: selected text or an image dragged to the margin (whose drop at a
  paragraph's side makes columns), a tab, a file of the workspace.

## Weighed

- **The text's element as tall and wide as the pane**: one element, no passing on, but the margins hold the features'
  marks and the space below the text is the scroller's (a click there adds a line, 0136); the text's own width is the
  page's measure.
- **A drop cursor for every drag (`prosemirror-dropcursor`)**: it would draw a second line beside the columns' drop line on
  the page's own drags, which are not changed here; a caret of our own only for files in the empty space.
- **Images from a website by their address**: Chromium and Firefox give an image dragged from a page as a file too,
  which the dialog takes; a drag that gives only the address still links it, as a drop on the text did. Fetching it
  ourselves would need the site to allow it (CORS), so it is left until a browser is found that gives no file.
