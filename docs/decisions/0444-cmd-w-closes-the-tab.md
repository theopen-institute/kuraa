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

## Weighed

- **⌘W closing the tab, and never the window**: the last tab closed, ⌘W pressed again would do nothing, and the window
  would then close only by ⇧⌘W, its button or Quit. Rejected, as the apps people know close the window then.
