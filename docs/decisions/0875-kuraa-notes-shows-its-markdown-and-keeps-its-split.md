---
status: done
area: apps
changes: [0601]
---
# 0875 · Kuraa Notes shows its Markdown, and keeps its split

> Changes [0601](0601-a-notes-app-on-kuraas-sync.md)'s window and the phone's note: the note was a plain text
> field, the Mac window's divider wandered, and the text sat on the window's edge. Asked for by the owner
> (2026-12-17): "a bit more padding around the main content", a divider that "should be about 1/3rd list and 2/3rds
> content by default and stay to whatever ratio the user puts it", and "basic markdown without bloating the app size"
> on both.

**Status: built; untried on the phone, and on the Mac by the owner.**

## What it is

- **A note is styled as it is typed, as the Markdown it is.** Headings large and bold by their level, `**bold**` and
  `*italic*` as they say, `` `code` `` and fenced code in a monospaced face, list markers, quote marks and links set
  off in a quieter colour, `~~struck~~` struck, a rule dimmed. The marks stay in the text, dimmed, never hidden or
  moved: what is typed is what the file holds, and the caret goes where it always did. There is no reading view and
  no preview: one note, one place to see and change it.
- **Nothing added to the app for it.** The system's text view (NSTextView on a Mac, UITextView on an iPhone), with
  Foundation's regular expressions over the note after each edit: a note is short, so the whole of it is styled again
  each time (`MarkdownEditor.swift`, shared by the two apps as the notes, cache, conflicts and host are). The file
  stays plain Markdown, merged as before; a Markdown library would have added a parser the app never needs, and a
  rendered view a second copy of every note.
- **The Mac window parts at a share, and keeps it.** The notes take a third of the height at first, the open note the
  rest; the divider dragged, its share is kept (`notesShare`, in the app's defaults) and the window sized afterwards
  keeps the two in that share. SwiftUI's own split view gave the parts their sizes anew with each change of the window
  or its contents, so the divider seemed to move on its own. Each part keeps a least height as before.
- **Room around the note.** The text is inset from the window's edges (16 by 14 points on the Mac, 12 on the phone),
  and the empty window's words too.

## Steps

1. The styled editor, shared, in the Mac window and the phone's note. Built.
2. The Mac window's split kept at its share. Built.
3. The insets. Built.

## Later

- Styling only the lines an edit touched, if a note ever grows long enough for the whole to be felt. *Known limit.*
