---
status: in progress
area: servers
changes: [0061, 0846, 0853]
---
# 0911 · The web app loads sooner, and says it is loading

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0961](0961-a-copy-that-cannot-fill-says-why.md), [0981](0981-a-start-timed-and-the-iphones-host-started-first.md) and [0985](0985-a-lost-device-looked-for-in-a-moment.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18), from a tester's reports; steps 1–4 built, step 5 in 0910.** The tester
reported in the App Testing workspace that their server's website takes a long time to load, that on a poor line it
shows an empty sidebar and an empty page for a while, and that a greyed "Shared workspace" in the workspace menu
seemed to be the settings' workspace.

## What was there

Measured in a browser on a slow line (300 ms each way, 1.6 Mb/s), the page asked for 124 things before its files
showed: 7.4 MB, its main script alone 3.2 MB. Its HTML was read at 35.9 s and its files showed at 38.0 s. The host sent
every file as it is, uncompressed. Shared modules were marked to be asked about again on every load. Some readings
were asked for more than once as the page started: the features three times, and the people, the peers and the
workspace twice each. Until the first file list came, the sidebar showed its Files heading over nothing, and the page
showed nothing at all.

## What is decided

1. **The host compresses what it sends a browser elsewhere.** Scripts, styles, JSON, SVG, WebAssembly, source maps and
   text of 1 KB or more are sent with Brotli where the browser takes it, else gzip. Each is made once and kept until
   its file changes. A request from this computer (the desktop app's page, a server's own proxy that names no client)
   is sent as before: compressing costs more than it saves there. What is named by its content (`/assets/`, a shared
   chunk, a shared module asked for by its version) is kept by the browser for good. *Built.*
2. **A reading is asked for once while it is on its way.** The page's parts start together and ask for the same
   reading. While one is on its way, the next asking shares its answer, each getting its own copy. Anything that
   changes something lets go of those on their way. The features are asked for again only when the tree's change
   reaches `.kuraa/`, and not beside the file list's first asking. *Built.*
3. **Loading is said, not left blank.** Until the workspace's first file list has come, the sidebar says *Loading
   files…* and an empty page says *Opening…*, as a file's tab already did (0853). Both appear only after a moment, so a
   quick opening shows neither. Navigation tells a view through `filesComing()` (shell.tabs 2.2, shell.views 1.3). *Built.*
4. **A joined workspace is named by whom the link is from until its own name comes.** Its name is in its history.
   While that history is on its way (0846: on a slow line, or sealed, a while), it is listed as *Shared by <name>*,
   the name of the link's maker. Before, it was "Shared workspace", which read like a workspace of Kuraa's own. The
   list takes the workspace's own name once it comes (0061). *Built.*
5. **Less before the first screen.** The main script is split, and what no first screen needs is fetched later: 0910.

## What it did

The same measurement after steps 1–3, on the same slow line: 120 requests and 2.5 MB before the files showed. The
main script was sent as 0.9 MB. The HTML was read at 12.9 s and the files showed at 15.0 s, from 38.0 s. The loading
lines showed at 13.7 s. On this computer, uncompressed, the files showed at 0.5 s, as before. The features and the slots were asked for
once each, from three times; the people once, from twice; the peers twice, from three times. The workspace and the
file list are still asked for twice, because the workspace's feed asks again as it first says it is ready, and what has
changed by then must be shown.

## Not decided

- The copy in the tester's menu that waits: why its history has not come. That needs the server's log. *Settled by
  [0961](0961-a-copy-that-cannot-fill-says-why.md): its sealed history had come, its key not; now said so.*

## Later

- A name in the invite link itself, so that a joined workspace is named as it is from the start. That would change
  the link's format, so it is put off.
