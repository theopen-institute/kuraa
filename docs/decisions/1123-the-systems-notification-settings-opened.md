---
status: done
area: apps
changes: [0391, 1114]
---
# 1123 · The system's notification settings, opened

**Status: built (2026-12-31); untried in the desktop app and on an iPhone.** From the owner's report in App Testing, of
*Turn notifications on for Kuraa in the system's settings*: a link there, or a better explanation.

## Decided

Once a person has refused an app's notifications, the system does not ask again: only its own settings can turn them on.
So where Settings › Notifications is told no, its button becomes **Open the system's settings…**, which opens them at
Kuraa, and what was chosen there is read as the person comes back. It does not open them by itself: someone who has just
said no meant it. In a browser, which has no such place a page may open, the words stay as they were.

`platform.notify` 1.5 gains `openSettings()`, whether they were opened: on a Mac by the settings pane's address, with
Kuraa's id; on an iPhone by the system's own address for an app's notifications.
