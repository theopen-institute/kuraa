---
status: done
area: interface
changes: [0064, 0309, 0318, 0546]
---
# 1023 · A tester's reports of 24 December: a link within its sentence on a phone, a document opened from Document settings, a document being made in its place

**Status: built (2026-12-25).** From App Testing's reports, those that were plain faults.

## Decided

1. **A link in a sentence keeps the words' size on a touch screen.** *"Bad formatting"*: at the foot of Settings › Editor,
   *You* stood on a line of its own, apart from its full stop: every button is given 44px either way there (0318), a link
   in a sentence too. It is now drawn as the words are, its target still a finger's, reached from around it as a (?)'s is.
   So with the links in Devices' and the Library's own sentences.
2. **Document settings opens a document.** *"You should be able to actually open the document here in a little menu"*:
   with none open, the section said to open one, which could only be done by leaving Settings. Under that line is now a
   menu of the documents opened lately on this device (0955); one chosen is opened behind the window, and its settings
   take the line's place. None opened yet, no menu.
3. **A document being made in a set stands where it will be.** *"Why do this when adding a document for a millisecond"*:
   in a set drawn as a list (0546), one being made was drawn out of line with the others until it was there. It now has
   their places, its box too.
4. **A finger drawn over Settings chooses nothing.** *"When you swipe in the iOS settings menu it often does some weird
   selection thing"*, seen in iOS's simulator: a swipe over the list left a row shaded as the chosen one, iOS keeping a
   pointer's look after a touch; and a finger resting on a menu selected it as text, with *Copy* and *Translate* over the
   page. Rows (the file tree's too) are shaded for a pointer alone, and a menu's words are not to be selected.
5. **The file tree's names are compared with one comparer**, made once. Each comparison made one of its own, about ten times as
   slow, and the tree is ordered again at each letter of a title typed.

## Not decided

- What makes the iPhone's app *"unbearably and unusually laggy"* for the tester, on an older phone. Not seen on a Mac: with
  that set of 388 documents, and the processor slowed six times, a letter typed in its *New document…* took 11 ms and one
  in a title 41 (60 before 5). The phone runs its own host and had just synced after three days away, which was not tried.
- The sidebar on a phone opening behind the page, the page slid aside, in place of over it (0294): the tester asked twice.
  *Done in [1037](1037-the-sidebar-beneath-the-page-on-a-phone.md).*
