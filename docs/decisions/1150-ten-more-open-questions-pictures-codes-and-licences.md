---
status: done
area: interface
changes: [0186, 0543, 0599, 0830, 0904, 0912, 0965, 0987, 1009]
---
# 1150 · Ten more open questions: pictures dragged out, codes beside comments, and licences checked

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-31): *"yes, do all ten as you recommend"*: the first six built, the last four
closed as no. Built; untried in the desktop app, on a phone and on an iPad.**

## What is decided

1. **A picture in a document's text is dragged out into another app as its file**
   ([0543](0543-an-image-copied.md)), as a file is from the file list: in the desktop app on a Mac.
   *Built.*
2. **A passage's codes and comments are in one card** ([0987](0987-codes-on-a-phone-as-comments-are.md)): the card of
   its codes has the comments on it, and a comment's has its codes. *Built.*
3. **A touch screen of any width tints coded passages** ([0987](0987-codes-on-a-phone-as-comments-are.md)), as nothing
   is pointed at there. *Built.*
4. **Another browser… has its server chosen** ([0912](0912-a-browser-on-a-server-made-from-your-devices.md)). *Built.*
5. **A server lists someone's settings as theirs** (*Peter’s settings*), not as a workspace of no name
   ([0830](0830-your-servers-carry-your-settings-sealed.md)). *Built.*
6. **A licence not known to go with the AGPL stops a merge** ([0965](0965-each-copy-carries-its-licences.md)), for the
   packages from npm. *Built.*
7. **A document renamed in a folder kept by name moves to its new name's place**
   ([0904](0904-a-testers-fifth-round-the-editor-group.md)): it moves because its name changed, and a folder arranged by
   hand keeps its place. *Decided against; nothing to build.*
8. **Read aloud gets no topic of its own in Settings** ([1009](1009-components-settings-by-topic.md)): its settings are
   on its page in Components. *Decided against; nothing to build.*
9. **No more of the window's buttons beside Settings** ([0186](0186-settings-in-the-strip-and-the-sidebars-width.md)): few
   there keeps Settings easy to find. *Decided against; nothing to build.*
10. **Khaani's six folders are not made at once** ([0599](0599-khaani-keeps-each-kind-in-its-folder.md)): each comes
    with its first document, so none is empty. *Decided against; nothing to build.*

## How

- **A picture's element says which file it is of** (`DRAGGED_FILE`, `kuraa.prosemirror` 1.13). Its drag stays the
  editor's own, which moves it in the text; as it starts, the page tells the app the file, as for a row of the file list
  (0469). The whole file goes, not the picture as cropped or turned in the document: **Copy image** gives that. A
  picture from the web, or one whose file has not come, carries no file.
- **What else is on a passage is drawn by the component it is of** (`KindEditor.beside`, asked for by `Store.beside`,
  `annotations.kinds` 1.3), so Comments and Coding need not know of each other, and another kind of annotation joins
  them. It is there to be read: a comment is answered in its own card, by **Reply…**, so nothing is being typed in two
  places. Passages that share any text count. A comment shown in the text is not repeated. It is the same at every
  width.
- **The server is chosen by its name**, which its device's row has, among your servers where you are its owner or an
  admin. One where you have no role is asked for by its address, as before.
- **Whose settings** is what the server was told as they were handed to it (`settings-kept.json`). Its owner's app, and
  `kuraa server list` and `status`, say it.
- **The licences are read by `pnpm lint`**, in under a third of a second. Rust's crates are not: reading them takes
  cargo and each platform's crates, so one of those is still a warning on a build.
