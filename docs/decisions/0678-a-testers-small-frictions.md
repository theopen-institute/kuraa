---
status: done
area: interface
---
# 0678 · A tester's small frictions

**Status: asked for by the owner (2026-12-12), from a tester's reports; built.** Five small changes, each to
something that worked as built but rubbed. The owner's rule for these reports: not every report is a fault, but the
friction is real, and the answer may be more said, a setting, or the interface changed.

## Decided

- **reMarkable's slowing down said once.** When reMarkable answers *too many requests* (429), each call that met it
  said so in words of its own (the library, a notebook, the folder's list), and the Devices page showed each as a
  line, three or four saying one thing. The words are now the same whatever was asked (*reMarkable asked Kuraa to
  slow down: it is asked again after …*), the device's lines are shown once each, and the library's failure, when it
  is one of them, is not said again below (*The library could not be read, for the reason above.*).
- **A field's pressed mark fades** ([0546](0546-a-set-that-does-not-fit-is-a-list.md)). The value pressed to open a set's
  sheet of fields stayed tinted for as long as the sheet was open, and read as a selection or a fault. It is tinted
  as the sheet opens, enough to find it, and fades after a moment.
- **An empty Search leaves when the sidebar is put away** ([0168](0168-the-sidebar-put-away.md)). Search opened with
  nothing typed, the sidebar put away and shown again, came back as an empty field in place of the files. Put away
  (a computer's sidebar loses its width; a drawer slides out of the window), Search with nothing typed closes. What
  is typed is kept, and Search with it, as before; and a restart with nothing typed opens on the files.
- **No hanging punctuation in a monospaced face** ([0274](0274-typography-for-writing.md)). Hanging punctuation
  (Safari) puts an opening bracket or quote in the margin, so a proportional face's text lines up on its letters. In
  a monospaced face, where every character has a column, it pushed *[10]* half out of line with the lines below. The
  page measures its text face (an *i* and an *M* the same width) and turns hanging punctuation off in one.
- **A file dropped again says so.** A file dropped or added that the folder already has, the same bytes, was not
  added again, and nothing said why. Now a notice says it is in the workspace already, and when nothing new was added
  the file list shows the one already there.

## Not done

- **Undo and redo over each other.** A report of the formatting bar's undo and redo overlapping other buttons was
  not reproduced: in the browser, at widths from 1200 to 560 px, with the sidebar put away and with tabs, they stay
  clear of the pane's back and forward. Left for the device and window it was seen on. *Settled by [1158](1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md): not seen since; opened again if it is.*
