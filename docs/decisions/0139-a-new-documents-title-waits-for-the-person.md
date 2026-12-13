---
status: done
area: editor
---
# 0139 · A new document's title waits for the person

> Follows [0097](0097-starting-to-write.md) (a new document opens with the cursor in its title) and
> [0134](0134-a-late-answer-does-not-move-the-page.md).

**Status: built.** After v0.13.2, the Browsers workflow (0122) still failed on Linux in WebKit and
Firefox: **Files…** from the menu at the upper left did not open the file Enter chose, and a title
typed in the **New file…** dialog went into a blank document instead, its file made under an
untitled name. The owner reported it; it is the app's.

## What changed

A new document asks for the cursor in its title (0097), and gets it once its editor is open, which
waits for the live editing to connect: on a slow host, a while. Meanwhile the person may have gone
elsewhere: opened **Files…** or **New file…**, begun typing in the dialog's field. The title then
took the cursor from them, and what they typed next went into the blank document.

Now the editor notes where the cursor was when the title was asked for (`titleAskedFrom`), and once
open takes it only if it is still there, on nothing (the page itself), or in the document; if the
person has gone elsewhere, it stays there. Asked from ＋, the space below the files, or the start of
the app, the title still takes it as before.

`newfile.spec.ts` holds the live editing back (`routeWebSocket`) while the dialog is typed in, then
lets it through: the dialog keeps the cursor and what is typed. Against the editor as it was, the
test fails as CI did.
