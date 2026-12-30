---
status: done
area: apps
changes: [0845]
---
# 0848 · Open Kuraa in your browser when the system's engine is too old

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md).
<!-- /made -->

**Status: decided by the owner (2026-12-16); built.** Told that on a Mac whose system engine is too old for Kuraa's page
(0845) only the drawing of the page fails, its host running well, and that the host already serves the whole app to a
browser on the same computer ([0047](0047-browser-equals-desktop.md)): *"yes, build the button"*. Weighed first, and
kept: Safari 16.4 as Kuraa's minimum (0845's *Not decided*), rather than building the page for Safari 15 (*"we're
sticking with safari 16.4"*), with the PDF view's legacy pdf.js and the page's polyfills that make it so (0845, step 5).

## What it was

The desktop app draws its pages with the system's WebKit, which is Safari's, updated with macOS. Where it is too old
(macOS 12.0.1 kept as it came: Safari 15.1), 0845's notice says to update macOS. For someone who cannot or will not, Kuraa
was out of reach, though another browser on the same Mac (Chrome, Firefox, Edge…) brings an engine of its own, kept up to
date by itself, and the menu bar icon's **Open in Browser** already opened your workspaces in the default browser,
the hub's access code in the link's fragment (0613 L23). On such a Mac the default is often Safari, whose engine is the
window's own.

## Decided

1. **The notice offers Open Kuraa in Your Browser**, in the desktop app's main window, below what it says of updating:
   that Kuraa can be used in another browser on this computer while the app stays open. Done, it says so, and that the
   app looks after your workspaces meanwhile. *Built* (`apps/web/public/unsupported.js`).
2. **Never Safari.** On a Mac the app opens the default browser unless it is Safari, else the first there of Chrome,
   Firefox, Edge, Brave, Arc, Vivaldi, Opera, Chromium (`src-tauri/src/browsers.rs`, by bundle identifier). With none
   but Safari, the notice says to install Chrome or Firefox and try again. On Windows and Linux, the default browser:
   WebView2 updates itself, and Linux's default is seldom WebKitGTK's. *Built.*
3. **The icon's Open in Browser, from the page**: a command of the app's, `open_in_browser`, for the hub's page in the
   main window alone (`capabilities/hub.json`; bridge.rs checks the page and the window), reached through
   `window.kuraaOpenInBrowser`, which the bridge makes for that page alone (`apps/tauri/src/bridge.ts`), as the notice
   is a classic script that cannot import. A person's window beside the first (0479) is not offered it, as the icon's
   item does not open their hub either. *Built.*
4. **The notice knows the app by its bridge.** 0845 told the desktop app's window by the connection in its address, but
   the bridge, built for Safari 15 (`scripts/stage.mjs`), runs first even on an engine too old for the page, and takes
   the connection out of the address: on the very Mac 0845 was for, the notice said the browser's words (*This browser
   is too old*). It now takes `window.kuraa`, the bridge's, as the app's sign too. *Built.*

## Not decided

- Opening the browser by itself, with no click, where the engine is too old: left for the person to choose, as the
  browser then holds the access code in its tab and Kuraa runs in two places.
  *Answered in the item itself: left for the person to choose.*
- The same for a person's window beside the first (0479): their hub's address and code would be opened instead.

## Later

- Browsers drop old systems too (Chromium plans to drop macOS 12): where none here runs, this way out goes with it, and
  only updating is left. *Known limit.*
