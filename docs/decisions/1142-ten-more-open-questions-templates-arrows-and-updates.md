---
status: done
area: interface
changes: [0211, 0413, 0602, 0606, 0607, 0614, 0784, 0925, 1113]
---
# 1142 · Ten more open questions: templates with their pictures, arrows bent, and updates told of

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-31): *"Yes, do all ten as you recommend"*. Built; untried on a phone and in the
desktop app.**

## What is decided

1. **An arrow of a causal diagram is bent by dragging it**
   ([0784](0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md)): the arrow selected has a dot at its middle.
   Dragged back to near straight, it is straight. *Built.*
2. **A category is dragged to another place among its section's** ([0607](0607-items-and-categories-in-place.md)), its
   items with it, by its handle as an item is. *Built.*
3. **A template's pictures are copied beside a document made from it** ([0211](0211-templates.md)), and beside a template
   made from a document. *Built.*
4. **New document makes a document of its folder's template's kind** ([0211](0211-templates.md)): R Markdown from an R
   Markdown template. *Built.*
5. **An update of a component you added is told of in the notifications**
   ([0925](0925-your-components-from-a-git-repository-or-a-zip.md)), without Settings being opened. *Built.*
6. **What devices long gone had said of your notifications is cleared**
   ([1113](1113-notifications-kept-by-the-core-said-by-a-component.md)). *Built.*
7. **The Khaani dashboard's numbers stay fixed** ([0606](0606-khaani-dashboard-pared-back.md)). *Decided against; nothing to
   build.*
8. **Settings › Components opens the same way each time**
   ([0614](0614-components-in-tabs-by-level.md)). *Decided against; nothing to build.*
9. **No picture of your own as a document's icon** ([0413](0413-a-documents-icon.md)): emoji and icons are enough. *Decided
   against; nothing to build.*
10. **Only observations have a date of their own** ([0602](0602-an-observations-date-from-another-field.md)). *Decided against; nothing
    to build.*

## How

- **Esc while dragging** in a causal diagram puts back what is being dragged, a variable too: it let go of the selection
  before, and the drag went on.
- **A draft's pictures.** A draft has no file until something is typed in it (0097), and no pictures either: nothing is
  left behind by one opened and closed. Its text names them where they will be, beside it. Until it is written, the host
  gives the template's in their place; once it is, those the text still names are copied. The feature that begins a draft
  says which they are (`DraftBegun`, `kuraa.draft-text` 1.2). The text is never changed under the cursor.
- **One way to carry pictures.** A document's text put in another's place, its pictures with it, was a split's and a
  merge's (0147); it is now the kit's (`broughtText`, `kuraa.host` 6.13), and Templates uses it too. The pictures are read
  by whoever reads the new document, as its text is.
- **A template's comments are not copied**: they are about the template.
- **The kind is known at once.** The page asks Templates' own page part (`shell.new-document` 1.0) as the document is
  made, so ＋ waits for nothing. It is one choice with the text a draft begins with (the slot `draftText`).
- **The update.** The host looks at each component's repository as it starts, and as its workspaces open again, once a
  day at most, and only where looking for updates is on. It is a condition: it goes once the component is updated or removed. **See it…** opens Settings ›
  Components at that component.
- **The files cleared** are those of another device that it last wrote more than thirty days ago, by the date it signed,
  as nothing said of a notification is kept longer; and those of a device no longer yours. They go as this device next
  writes its own. A device that comes back writes its own again.
