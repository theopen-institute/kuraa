---
status: done
area: apps
changes: [0160, 0601, 1037]
---
# 1078 · App Testing, round 16: a match gone to is shown, the strip under the clock, a new note typed in, the disk image

**Status: done (2026-12-28).** Four of the five reports open in App Testing that day; the fifth (the lag on an older
iPhone) still waits for that phone's log. Untried on an iPhone, in Kuraa Notes as installed, and in a release's own disk
image.

## What it decides

1. **Going to a match in Find brings it into sight** (Mateo). The arrows and Return selected the next match and left it
   off the page: ProseMirror scrolls to the selection only while the browser's own selection is in the editor, and with
   the cursor in the bar's field it is not. Find now brings the selected match to the middle of what scrolls it, where
   it is not in sight already (`reveal`, in the find component), on typing, going on and replacing alike. *Built*, with a
   browser spec of a match far down the document.
2. **The page keeps its colour under the clock on a phone** (the owner). The strip there was the page's colour by the
   page's active pane, and by the page's own shadow only while the drawer was open ([1037](1037-the-sidebar-beneath-the-page-on-a-phone.md)).
   Whenever the pane was not drawing it, what lies behind the page showed: in the owner's screenshot, taken as the drawer
   closed, the drawer's colour to the drawer's width and the app's ground beyond it. The page's shadow now colours the
   strip with the drawer open or closed. *Built.*
3. **A note made by Return in Kuraa Notes is typed in at once** (the owner). Both apps meant it
   ([0601](0601-a-notes-app-on-kuraas-sync.md)), and asked the note's editor to take the keys before it was in a window,
   where the asking does nothing; on the Mac it was asked through a SwiftUI focus that no view held. The editor now
   remembers being asked and takes the keys as it comes into its window, and on the Mac the asking is a state of its own
   that follows the caret. *Built.* It reaches people with the next Kuraa Notes release
   ([1038](1038-kuraa-notes-released-for-its-own-changes.md): its own code changed).
4. **The Mac's disk image says what to do with it** (the owner). It held the app alone. It now opens as a window with
   Kuraa at the left, a link to the Applications folder at the right and an arrow between them, on a middle grey, as
   Finder writes the names in black or white by the Mac's appearance. It is made by dmgbuild, at one version, which
   writes the window's layout itself where other tools ask Finder to (CI's Macs do not always answer); it is Python's,
   kept in a folder beside the build (`apps/tauri/dmg`, `package-mac.mjs`). *Built*, tried here with a stand-in app.
