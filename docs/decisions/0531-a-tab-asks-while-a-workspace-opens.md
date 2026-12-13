---
status: done
area: interface
changes: [0103, 0136]
---
# 0531 · A tab asks before it closes while a workspace is opening

> Asked by the owner (2026-12-08): *"If a workspace is "opening" it should display a warning before allowing the user
> to close the tab"*.

**Status: built.** It widens [0136](0136-what-a-review-of-the-whole-application-found.md)'s guard (a browser tab asks
before it closes with edits not yet sent) to a second reason, a workspace still opening
([0103](0103-workspaces-out-of-cloud-folders.md)'s `opening`, *(opening…)* in the workspaces' menu).

## Why

A workspace being opened by its host, or copied here from your other devices or your server
([0170](0170-signing-in-to-a-server-from-a-browser.md), [0376](0376-your-workspaces-on-all-your-computers.md)), shows as *(opening…)*.
The host goes on with it whether the tab is open or not, but someone closing the tab then takes the work to be stopped,
or the tab to be needed for it, and is left unsure what they come back to.

## What changes

- **The page in a browser asks before its tab is closed or loaded again while any workspace on the list is opening**,
  as the host lists it (a copy under way is listed as opening too). The browser's own words, as for 0136; the guard
  listens for the page's unload only while there is a reason, so the browser may otherwise keep the page to go back
  to.
- **One guard, reasons counted apart** (`apps/web/src/leave.ts`): edits not yet sent, and workspaces opening; it asks
  while either has any. The shell takes `opening(count)` beside `unsent(count)`; the app tells it the count as the list,
  read again every second meanwhile, changes.
- **The desktop apps, as before**: nothing keeps their window from closing.
