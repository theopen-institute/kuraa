---
status: done
area: editor
---
# 0307 · Keys typed while a document opens again

Interprets [0136](0136-what-a-review-of-the-whole-application-found.md)'s "opened again under the person writing".

**Status: built.** The owner (2026-12-03) asked for the title race found with [0303](0303-a-new-document-starts-in-its-text.md)
fixed: a title typed just after a new document's first words was lost in a browser test.

## What was found

The title was not the cause. A document is opened again under the person when the features that act in it change
(someone turns one on or off), its format's editing changes, the access code changes, or its room is replaced. The
editor is closed and made again, and for that moment (tens of milliseconds on this computer, longer to a host far away)
there is none: the focus is on the page itself, and what is typed goes nowhere. A letter of a word typed at an ordinary
pace was lost one time in four; a title typed by a test, all of it.

## What is decided

**Keys typed while the document opens again go into it once it is there.** From the moment it is closed, the keys that
type (a character, Enter, Backspace, Delete) are held, while the focus is on the page itself or in the editor; once it is
shown again and the person put back where they were (their selection, the text or the title), they are typed there in
order, as they would have been: in the text through the editor's own keys and input rules, in the title through its keys
and the browser's editing, which the title writes to the header from.

Held only by the editor that had the focus (others opened again at the same time hold nothing); keys meant for a dialog
or a field elsewhere, and keys with ⌘ or Ctrl, are left alone. Moving keys (arrows) and an IME's composition typed in
that moment are not held. If the document does not open again (it fails, or another is opened), what was held is let go.

## How

`heldKeys.ts`: `holdTyping` listens for the keys from `reopen` on, `typeHeld` types them into the view once
`restorePlace` has put the person back. A browser test holds the room's answer back while it types, in the text and in
the title (`feature-hooks.spec.ts`).
