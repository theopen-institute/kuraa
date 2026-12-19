---
status: done
area: editor
changes: [0436, 0558, 0891, 0685, 0571, 0570]
---
# 0920 · A tester's sixth round: four fixes

**Status: asked for by the owner (2026-12-19), from the twelve reports of 17–18 December that no earlier round
answered; built.** Four reports had a cause in the app and are fixed here. Of the other eight, four are answered
already (0876, 0904), or are by design and to be told to the tester (a PDF's pages at their own sizes, the desktop
app's page in Activity Monitor); four wait on the tester or the owner (below).

## Decided

1. **Someone else's selection tinted, their text left as it is.** *"It looks strange and faded if someone on another
   device is selecting some text."* The others' selections took y-prosemirror's tint, their colour at 44%, and the
   editor's styles then faded the whole span to a quarter, the text with it. The span now keeps its text and takes
   only a light tint of their colour (22%, as one's own selection is tinted with the accent). *Built*
   (session-prosemirror's `selectionBuilder`, text-editor's styles.css).
2. **A change from elsewhere never scrolls the page.** *"When I'm typing or even doing nothing, it frequently
   scrolls/jerks upwards and downwards suddenly slightly."* The room's binding asks ProseMirror to scroll to the caret
   for each change another device makes while the caret is in sight. Where the caret sat in the bottom quarter of the
   page, the line being written was then lifted to where typing keeps it (0558), and kept there, while someone else
   typed. 0558 already said that nothing but one's own typing moves that line: a change from elsewhere now keeps it
   where it is. Undo and redo, which come back through the room too, still scroll to what they change. *Built*
   (caretPlace.ts, Editor.vue; collab.spec.ts: a second browser typing above leaves the first one's page where it was).
3. **A word the system corrected can be changed back.** *"This should include the autocorrect"*, over the text's
   right-click menu on a word underlined in blue. Since 0891 the page makes the system's corrections itself, and its
   menu (0791) takes the place of the system's, which offers "Change Back to …" over a corrected word. The page now
   remembers the corrections it makes (the latest 20 of the open document, followed through every change, forgotten
   once the word is changed) and its menu offers, first, *Change back to "the word typed"*. The word right-clicked
   here, "corse", is in the Mac's dictionary, so the spell checker had no suggestions for it either. *Built*
   (replacedWords.ts, textMenu.ts).
4. **A name taken is asked again where it was given.** *"This should automatically disappear"*, of *"There is a
   folder called Geography already"*. A warning stays until dismissed (0351), and this one came after the dialog it
   answered had closed. Create section…, Create document set… and Create Kuraa Khaani project… now ask again in the
   same dialog, with the name kept and the reason said: *"There is a folder called Geography already: another name
   for the new section"*. *Built* (sections, sets and khaani clients; sections.spec.ts, sets.spec.ts).

## Not built

- **The second page of a PDF is narrower.** Its pages are of two sizes: 750 and 730 pixels wide, as US Letter
  (612 pt) is to A4 (595 pt). The viewer shows each page at its own size, as Preview does. By design; the tester is
  told.
- **794 MB for "http://127.0.0.1:50911".** That process is the desktop app's own page, which macOS names by the
  address it loads from, not the website. Whether it grows over a day's use is not measured yet.
- **Two things said of kuraa.mateo.lol.** Health said the server had been missing some work since 6:32 PM while the
  row *On kuraa.mateo.lol* said *synced*. They are two devices on one machine: the workspace's server, which keeps
  it, and the tester's own device that runs on that server (0697, 0709). The wording that would tell them apart is
  the owner's (under Not decided). Whether that server really was behind needs its `kuraa server status`.
- **The sealing paragraph** and **the bullets tinted twice** were answered by 0876 (in 0.33.1) and 0904 (in 0.33.3),
  after the versions the tester was on.
- **A component from a git repository with automatic updates.** Its updates are approved by hand (the owner, 0905's
  Later).
- **Backspace that sometimes does nothing** and **the caret off-centre below a heading** are still not reproduced:
  the tester is asked for the document, and what was just done.

## Not decided

- How a person's own device on a server is told apart from the server itself: for instance, the row *Your device on
  kuraa.mateo.lol*, and Health's line *The server kuraa.mateo.lol, which keeps the workspace, …*.
