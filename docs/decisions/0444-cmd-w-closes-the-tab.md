---
status: done
area: interface
changes: [0369]
---
# 0444 · ⌘W closes the tab, not the window

> Asked by the owner (2026-12-06): *"Cmd-w should close the current tab, not close the application window."*

**Status: decided by the owner's request; built.**

Changes 0369 (step 4): how the desktop app's menu bar uses the keys.

## What was there

In the desktop app, ⌘W (Ctrl+W elsewhere) was the system's own **Close Window** (File on a Mac, Window elsewhere). The
page's **File › Close this tab**, which closes the tab you are in (`core:close-tab`), had no key. So ⌘W closed the whole window,
where editors and browsers close a tab.

## What it is now

- **⌘W is File › Close this tab** while a tab is open: the page's command, its key given by the menu (as New Document's ⌘N,
  `MENU_KEYS` in the System menu bar component). The page handles no ⌘W of its own, so the key is the menu's.
- **Close Window is the app's own item**, no longer the system's: **⇧⌘W** while Close this tab has ⌘W, and **⌘W** again
  once no tab is open (Close this tab is only in the menu while there is a tab to close), as browsers and editors do. It closes
  the window as its close button does, so kept in the menu bar (0244) the window hides, and the app runs on.
- In a browser ⌘W stays the browser's: it closes the browser's tab, and the page cannot take it.
- **In the app's other windows** (Updates), which have no tabs, ⌘W closes the window, and so does Close Window (⇧⌘W).
  Close Window always closes the window that has the keys, as the system's item did.

## Weighed

- **⌘W closing the tab, and never the window**: the last tab closed, ⌘W pressed again would do nothing, and the window
  would then close only by ⇧⌘W, its button or Quit. Rejected, as the apps people know close the window then.

## As built, and where it was wrong (2026-12-07)

As first built, Close Window closed the main window whatever window had the keys, and ⌘W, File › Close this tab, closed
a tab in the main window: with Updates in front, ⌘W closed a tab out of sight (or the main window), and Updates stayed. A
menu bar is the app's, not a window's, so its choices do not say which window they are for. Now `menu.rs` asks which
window has the keys (`focused`): Close Window closes that one, and ⌘W (whichever item has it) closes it too where it is
not the main window; in the main window ⌘W is the page's, as above. A test's choice from the menu names the window that
has the keys (`tauri.spec`'s ⌘W case), as the tests' windows, out of sight, have none.
