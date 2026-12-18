---
status: done
area: interface
changes: [0096, 0167, 0301]
---
# 0853 · A tester's fourth round: a phone's page top, and files brought in

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0911](0911-the-web-app-loads-sooner-and-says-it-is-loading.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-16), from a tester's reports; built.** The tester's fourth round in the App
Testing workspace held fifteen reports, triaged into groups. These are two of them: what floats over the top of a
document on a phone, and files brought in from the computer. The others (the keyboard and the caret on an iPhone,
folders open as the iPhone app starts, a device on an older Kuraa, a server's name and size, closing, tables, pasted
headings, opening a folder by a double click) are for records of their own.

## Decided

**The top of the page on a phone.** On a phone the formatting bar is over the keyboard, so Back and Forward, the way
back to a set ([0167](0167-the-way-back-from-a-document-in-a-set.md)) and the ⋯ float over the document's top, at a
finger's size ([0318](0318-a-fingers-targets.md)).

- **A document being opened says so below them.** *Opening Notes.md…* was drawn from the pane's corner, through Back
  and Forward. It keeps clear of them now, as the text does (`--page-top-clear`).
- **The text goes under a band once scrolled.** Scrolled, the text went under them: Back and Forward, which have no
  background, were lost in it, and the crumbs' own patch of the page's colour sat over its words, looking out of
  place. Once the document is scrolled from its top they have a band of the page's colour of their own, as tall as
  they reach, with a line under it. At the top there is no band, so a document's header art still reaches the edge
  ([0414](0414-header-art.md)). The same holds on a computer whose formatting bar is turned off.
- **Nothing blank while the app starts.** As the iPhone app starts, its page draws Back and Forward at once, but the
  open document only once the file list has come, as what kind of file it is comes with it: a second or so of a blank
  page after *Starting Kuraa*. A file's tab whose kind is not known yet says *Opening…* below them, after a quarter of
  a second, as the editor's own line does. The tabs of files gone meanwhile are closed as the list comes, so the line
  never stays for one.

**Files brought in from the computer.**

- **The corkboard and the outline take dropped files.** A folder's view ([0096](0096-corkboard-and-outline.md)) took only its
  own cards, so files and folders dragged in from the Finder were refused there, while the file tree's row for the
  same folder took them. The whole view, its empty room too, now takes them into the folder shown, as that row does
  ([0209](0209-images-a-format-shown-as-they-are.md), [0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md)),
  marked while they are over it.
- **Its count says the other files.** The line under a folder's name counted documents and their words alone, so a
  folder of three PDFs said *0 documents · 0 words*. Files that are not documents are counted beside them: *3 files*,
  or *2 documents · 1,200 words · 3 files*.
- **A large drop says how it goes.** A dropped folder's files were each asked of the system one after another, and
  read and sent a lot at a time, with nothing said until the end: a large folder seemed to do nothing for a while. A
  folder's own files are asked for together now, and a drop of twenty files or more, or of 10 MB, says *Adding 240
  files…*, then how far it has come after each lot, and *Added 240 files.* at the end (or what was not added, as
  before).
