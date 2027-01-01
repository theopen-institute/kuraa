---
status: done
area: editor
changes: [0082, 0343, 0396]
---
# 0791 · The text's right-click menu, and no bar beside a selection

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0794](0794-a-shown-files-right-click-menu.md), [0987](0987-codes-on-a-phone-as-comments-are.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

Changes [0082](0082-annotations.md)'s actions beside a selection, [0396](0396-a-formatting-bar-over-the-text.md)'s
*stays beside the selection*, and [0343](0343-small-screens-and-touch.md)'s placing of them.

> Asked by the owner (2026-12-15): *"In the main editor windows, we use a popup menu when text is selected. Should we
> be using a right click instead? I find the two menu types competing sometimes. What would be a more coherent and
> conventional implementation?"* Shown the proposal below: *"go ahead, with the margin comment button. get rid of the
> floating bar completely"*.

**Status: built.**

## Where it stood

On a computer, text selected in a document had three places for what could be done with it: the formatting bar over the
text (0396), a bar floating under the selection with what components offer (Comment, Inline, Code, Read from here), and
a right-click, which in a paragraph was the WebView's own menu (spelling, Cut, Copy, Paste, Look Up) and in a table's
cells the format's own (its rows and columns, with spelling). The floating bar sat at the selection's end, where the
pointer is when you right-click, so the two menus came up together, offering different things: Comment only in one,
spelling only in the other, and a table's text unlike a paragraph's.

Desktop writing apps (Pages, Word, Ulysses, iA Writer) have no floating bar: formatting in a toolbar or the menu bar,
and what is done with the text where you are in its right-click menu (Word's and Pages' *New Comment* there). A
floating bar is web editors' (Medium's, Notion's), which have no right-click menu of their own; one that has
(Google Docs) shows a comment button in the margin instead.

## What is decided

1. **No bar beside a selection**, anywhere. On a computer what components offer with a selection
   (`EditorParts.selectionActions`) is in the text's right-click menu; on a touch screen in the bar at the editor's foot,
   as 0343 had it, and where that bar is not there (a document read only, which you may still comment on) a bar at the
   foot with them alone.
2. **The text's right-click menu**, the editor's, on a computer: for the selection as the system leaves it at the
   right-click (on a Mac a word right-clicked outside the selection is selected, as WebKit and Chrome do there;
   elsewhere the cursor moved), in groups:
   - the spelling of the word right-clicked, where the page can ask the device's spell checker (the desktop app's):
     its suggestions, or *No suggestions*, and *Add to Dictionary*;
   - **Cut, Copy, Paste** (Cut and Paste only where the text may be changed; Cut and Copy with text selected);
   - what components offer with the selection (Comment, Inline, Code, Read from here), with their keys;
   - the format's own: a table's rows, columns and caption (`EditorUi.textMenu`, kuraa.format 4.10), so a table's text
     has the same menu, with more.

   Drawn as every menu of the page's (`ctx.window.menu`): the system's pop-up menu where the device offers it (0369),
   the page's own elsewhere. Not in a part of the text edited apart (a code block's editor, a drawing), nor in the
   Source view, nor on a touch screen, whose long press is the system's. ⇧ held gives the browser's own menu.
3. **Cut, Copy and Paste are the system's own** in the system's menu (`edit` on a menu item: `kuraa.page.window` 1.1,
   `platform.popupMenus` 1.3): its predefined items, as the Edit menu's (0398), done by the system on the text, with
   its words and keys. In the page's own menu, Cut and Copy are the page's edit, and Paste reads the clipboard where the
   browser lets the page and hands it to the editor as a paste, so what a paste does (images, Markdown, links) is done
   the same; where the browser does not, a notice says the keys.
4. **A ＋ in the margin to comment** (Comments'): a speech bubble with ＋, muted, at the line where the text selected
   begins, while text is selected and the editor has the focus, where your comments can be kept; its tooltip says
   ⌥⌘M. A click opens the comment's box, as Comment does. Its own test id (`MarginItem.testid`, editor.plugins 1.2).

## Given up

- **Look Up, Translate and Services** in a document's text: the WebView's menu had them, and a system menu can only
  hold the predefined items Tauri offers (Cut, Copy, Paste, Services, …), which have no Look Up. ⇧-right-click still
  gives the WebView's menu where it has one.
- **Spelling suggestions in a browser** by a plain right-click: the page cannot ask a browser's spell checker. ⇧-right-
  click gives the browser's menu, with them.

## Not decided

- A PDF's, a book's or an Office document's text has the bar over it (0764) for what is done with its selection; a
  right-click menu there too is for another record. *Done in [0794](0794-a-shown-files-right-click-menu.md)*
- Whether the text's menu should offer formatting (a Format submenu) for whoever hides the formatting bar: the system's
  pop-up menus have no submenus yet.
  *Decided against in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*

## Tested

`comments.spec.ts`: Comment by the margin's ＋, and from the text's right-click menu with the passage still selected;
the menu with Cut, Copy and Paste, and without Comment or Code where they are off. `inline-comments.spec.ts`: Inline from
the menu; the ＋ there with a selection, gone with none. `features.spec.ts`: a component's selection action in the menu,
not there when it is off. `rules.spec.ts`: a reader's menu on a document read only, Copy without Paste, Comment there.
`touch.spec.ts` as before (the bar at the foot).
