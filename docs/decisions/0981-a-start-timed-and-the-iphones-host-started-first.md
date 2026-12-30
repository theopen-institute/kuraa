---
status: in progress
area: apps
changes: [0399, 0911]
---
# 0981 · A start timed in the log, and the iPhone's host started as the app begins

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1094](1094-the-last-screen-shown-as-the-app-starts.md) and [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

> Changes [0399](0399-the-ios-app-on-tauri.md), whose plugin started the host once Tauri's web view was there and
> loaded the render page beside the app's own, and [0911](0911-the-web-app-loads-sooner-and-says-it-is-loading.md),
> whose shared modules were kept for good by a browser elsewhere alone.

**Status: asked for by the owner (2026-12-20), who wanted the apps to start faster and to feel faster, the iPhone's
above all; steps 1–5 built, none yet measured on an iPhone.** A review of how the apps start (the shells, the host,
the page) found that nothing said how long a start takes from the app beginning: the host's log begins once its code
has been read, and the page timed nothing. On the iPhone the host was started only once the web view existed, the
render page's web view was started at the same moment as the app's own page, and the launch screen was white or
black, not the app's colour. On the device itself the page's shared modules, some 60, were asked about again at every
start.

## What is decided

1. **A start is timed, and said in the host's log.** The app tells its host when it began (`KURAA_APP_STARTED`, a time
   in milliseconds: the desktop app as its own code starts, the iPhone app as the system says its process began). The
   host says how long after that its code had been read, its hub was serving and its first workspace had opened
   (`start: the hub serving 412 ms after the app began`). The page marks its own steps (`performance.mark`,
   `kuraa:start:<step>`: its code run, drawn, the files shown, the document's text shown, the editor ready), and tells
   its host once, when its first editor is ready or after 20 s (`POST /api/workspace/started`); the host says them on
   one line, each from the page beginning to load, with how long after the app began that was. Nothing is said of a
   host started again later, or of a page loaded long after the app began, beyond the page's own steps. The iPhone
   app's own log (`org.kuraa.ios`) says when the web view was made, the host started and served, and the render page
   was asked for, each by how long after the app began. *Built.*
2. **The iPhone's host is started as the app begins**, as its plugin is made, before UIKit has started and the web view
   exists, so that it reads its code and opens its workspaces meanwhile. What it says before the web view is there is
   kept for it, as before. `load(webview:)` still starts it where that did not (off the main thread, or launched to
   measure). *Built.*
3. **The shared modules are kept for good on the device too.** A shared module asked for by its content's hash (`?v=`)
   and a shared chunk named by it are sent `immutable` to a page on this computer as to a browser elsewhere (0911,
   step 1), so the desktop app's and the iPhone's pages no longer ask the host about each at every start. *Built.*
4. **The iPhone's render page is loaded once the app's own page has**, or after five seconds: it is a second web view
   with a process of its own, and nothing renders before there is a page to ask. *Built.*
5. **The iPhone's launch screen has the app's colour**, light and dark, as its first page and Kuraa's own have, and the
   web view has it under it until its first page is drawn. *Built.*

## Not decided

- Whether the page keeps its last file list and tabs to draw before the host answers.
  [0741](0741-the-workspace-shown-opened-first.md) decided against keeping the page's last state. *Settled by [1094](1094-the-last-screen-shown-as-the-app-starts.md)*,
  for the iPhone: a picture of the last screen.

## Later

- Measured on an iPhone: what steps 2–4 gave, by step 1's lines.
  *Done in [1094](1094-the-last-screen-shown-as-the-app-starts.md) and [1096](1096-no-picture-of-the-last-screen.md),
  whose tables are the owner's iPhone's.*
- The document's text asked for at once: it waits for the file list (its type) and for the host to say which features
  are on, or 3 s, before it is asked for at all. *Done in [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md)*, but for the wait for the file list.
- The work that starts beside the first screen held back until it is answered: your settings' workspace, the other
  workspaces, the scan for files changed outside (2 s after opening), the first backup (5 s). On the Mac the first
  screen's readings of details, templates, word counts and sets take 1–3 s at every start.
  *Done in [0986](0986-the-starts-other-work-after-the-first-screen.md) for the other workspaces and the look outside the app; your settings' workspace is in its Not decided.*
- What each start reads and verifies again kept between starts: the workspace's index of its documents, the links and
  details, the policy's records and their signatures, whose device this is.
- The desktop app: its host started before its window is made; the choice of downloaded code, and the removal of old
  versions, off the main thread; a compile cache for the host's code.
- The page before its code has run: its HTML is empty, so it is blank in the system's colours until then. *Done in [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md)*, in the system's colours.
- The text's place kept as the editor takes the preview's place.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*
