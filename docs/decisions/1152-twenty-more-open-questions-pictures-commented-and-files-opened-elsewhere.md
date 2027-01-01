---
status: done
area: interface
changes: [0082, 0133, 0209, 0214, 0232, 0251, 0393, 0460, 0527, 0600, 0614, 0669, 0699, 0784, 0791, 0843, 0847, 0862, 0873, 0927]
---
# 1152 · Twenty more open questions: pictures commented on, and files opened elsewhere

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md) and [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

> Twenty more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2027-01-01): *"yes, do all twenty as you recommend"*: the first eleven built, the last
nine closed as no. Built; untried in the desktop app, on a phone and on an iPad.**

## What is decided

1. **A document of a linked website is read only wherever it is opened** ([0873](0873-a-site-linked-whole.md)), as its
   banner says. *Built.*
2. **A spot or an area of a picture is commented on** ([0209](0209-images-a-format-shown-as-they-are.md),
   [0082](0082-annotations.md)): click it, or drag over it. *Built.*
3. **A comment of yours is moved between the margin and the text** ([0133](0133-inline-comments.md)). *Built.*
4. **A PDF's comments are answered from the Comments panel** ([0214](0214-reading-pdfs.md)). *Built.*
5. **A Word file, spreadsheet or presentation open in Kuraa is saved and closed there before another app opens it**
   ([0527](0527-open-in-another-app.md)). *Built.*
6. **A library item's file is opened in another app** ([0527](0527-open-in-another-app.md)), as a copy. *Built.*
7. **An e-book is read in a font and a line width you choose** ([0460](0460-epubs-a-format-shown-as-it-is.md)). *Built.*
8. **A PDF in Devices opens its item's page in the Library**
   ([0251](0251-a-tablets-marks-written-to-zotero.md)). *Built.*
9. **A component your server has on for you, that your Kuraa does not have, is offered**
   ([0699](0699-what-a-server-sets-for-its-people.md)). *Built.*
10. **Those who stayed are told when a claim of ownership is handed back**
    ([0862](0862-an-owner-who-lost-everything-and-what-comes-back.md)). *Built.*
11. **A reading response's `source:` typed by hand is checked against its project's library**
    ([0600](0600-a-khaani-projects-zotero-group.md)). *Built.*
12. **No Format submenu in the text's menu** ([0791](0791-the-texts-right-click-menu.md)): the formatting bar and the
    shortcuts have it. *Decided against; nothing to build.*
13. **No diagram's code and drawing side by side**
    ([0784](0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md)): one at a time has more room. *Decided against;
    nothing to build.*
14. **No groups of codes beside the tree** ([0843](0843-codes-arranged-safely-merges-asked-and-undone.md)): a parent
    code groups them. *Decided against; nothing to build.*
15. **No file dragged onto another workspace in the menu** ([0393](0393-move-to-another-workspace.md)): **Move to
    another workspace…** does it, and a menu is hard to hit while dragging. *Decided against; nothing to build.*
16. **No name or email of its own for each workspace**
    ([0669](0669-your-component-settings-set-otherwise.md)): it would be harder to tell who is who. *Decided against;
    nothing to build.*
17. **No icons and keys in the sidebar's menu of views** ([0232](0232-the-views-under-the-files-name.md)): their names
    are enough. *Decided against; nothing to build.*
18. **`shared-workspace` stays in addresses** ([0847](0847-a-folder-called-by-its-workspaces-name.md)): few see it, and
    changing it would break links. *Decided against; nothing to build.*
19. **Your components stay under Device** ([0614](0614-components-in-tabs-by-level.md)): they are what this device has.
    *Decided against; nothing to build.*
20. **No time left said as a workspace is first copied** ([0927](0927-a-first-copy-shows-how-far-it-has-come.md)): how
    far it has come is shown, and a time would jump about. *Decided against; nothing to build.*

## How

- **Who may not write in a linked website's document.** The computer that made the link knew already. Another device of
  yours, and the workspace's other people, now read it from the link's own record, and are told where it is written.
- **A picture's places are areas** (`FilePlaces.areas`, `kuraa.format` 4.20), in shares of its width and height, so a
  place holds at any zoom; a spot is an area of no size. Comments keeps one as a media fragment (`xywh=percent:`,
  `annotations.kinds` 1.4), the standard form. What a picture has chosen is offered to whoever takes areas: Comments
  now. An SVG's comments stay on its code, as it is a document.
- **Comments switched on while a PDF or a picture is open are there at once**, as in a document. What marks a shown
  file was asked only as it opened, so they came once it was opened again.
- **A comment moved keeps its thread, and when it was written.** It says nothing of having been edited, since its words
  are as they were. Only its writer moves it, as only they edit it.
- **A format's service hands a file over** (`FormatServiceSession.handOver`, `kuraa.format` 4.20). Before a file is
  dragged out or shown in the Finder, what was typed is written. Before another app opens it, it is closed here too, and
  the page says so, with **Open it again**. Where it could not be written, it is not opened elsewhere, and why is said.
- **A library's file is kept as a copy to open** (`POST /api/open-copy`), in this computer's cache for a week, and read
  only: what is changed in it would go nowhere. Components ask for it by `platform.open`'s `file`, which a phone's app
  had already; **Open in…** on an item's page is there wherever that is.
- **An e-book's font is the book's own, or one with serifs or without**, this computer's: a book is a page of its own,
  without Kuraa's fonts. Its lines are narrow, medium or wide. Both are kept with the tab, as its size is.
- **From Devices to the Library** is a point of Devices' (`devices.item-pages` 1.0), which the Library fills: neither
  needs the other.
- **Where a component is from goes with what a server sets.** As a server's owner sets one that is not part of Kuraa,
  their app says its name and, where it was added from a git repository, its address. An app without it lists it at the
  top of Components › You. **Add…** fills in the form in Your components; nothing is added until the person presses
  **Add** there. One with no repository says to ask whoever runs the server.
- **A claim handed back says so in itself** (a `handed` record), and whoever is in both it and the workspace it was made
  in carries that there, as they do that a fork exists ([1070](1070-forks-made-beside-and-known-of.md)).
  Until someone is in both, those who stayed are not told. A device on an earlier version shows the claim as before.
- **A source outside the library is said beneath the title**, where your own key reaches the library, so that it can be
  known. It stops nothing: a response may read something else.

## Not decided

- Coding a place in a picture, as comments have: a code's passages are listed by their words, and a place has none. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*

## Later

- A spot in a picture chosen by the keyboard alone. *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*
