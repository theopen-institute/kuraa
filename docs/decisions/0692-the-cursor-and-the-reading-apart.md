---
status: done
area: research
---
# 0692 · The cursor and the reading apart

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1111](1111-ten-more-open-questions-answered-again.md).
<!-- /made -->

> Decides what [0254](0254-read-aloud-and-voices.md) left open (*A click while reading, in a document that can be
> written in*), and changes what it built: a click no longer moves the reading.

**Status: asked for by the owner (2026-12-12); built.** The owner: *"In text to speech mode, controlling the cursor and
controlling the location of the audio are in competition. I'd like both to be available...to make typing possible while
the speech is reading. How do you recommend aligning the two, both in desktop and touch devices?"* Offered the rules
below, they said: *"yes, write it up and build it"*.

## What was there

0254 proposed, and built, that a click on a word while reading moved the reading *and* the cursor there, so that a
click was also an ordinary one. Writing while listening then fought the reading. Clicking to put the cursor where a
word was to be mended moved the voice there too. And the page followed the reading whenever the word said left the
screen, scrolling away from where the person was typing: only the wheel, a drag of the finger and Page Up/Down,
Home and End stopped it following. Edits themselves already worked: what is marked moves with them, and the passages
after are found again in the text as it then is.

## What is decided

Two places, each the person's to move: **the cursor**, where they write, and **the reading**, where they listen.
Neither moves the other on its own, except that reading starts at the cursor (⌥⌘R, the ⋯ menu), as before.

1. **A click or a tap puts the cursor only**, as when nothing is read. The voice goes on where it was, and the person
   writes where they clicked.
2. **The reading is moved on purpose**:
   - **⌥-click** (Alt-click) on a word: the reading goes there, and the cursor stays where it was (the editor keeps
     the focus), so the person can listen ahead or back while writing in one place. A shortcut, not a device's own
     way: an iPad with a trackpad has it too.
   - **Read from the cursor**, in the player, shown once the person has put the cursor outside the sentence being said.
     It sits beside **Back to the reading**, which brings the page to the reading. This one brings the reading to the
     cursor. Pressing it does not take the focus from the editor, so a phone's keyboard stays up.
   - **Read from here**, beside a selection while the document is read (the editor's selection actions): on a phone,
     hold a word and choose it.
3. **Writing, or putting the cursor away from the reading, stops the page following it**, as scrolling away does. The
   voice goes on off the screen, and **Back to the reading** brings it back. Writing within the sentence being said
   leaves it following. Once the reading reaches the cursor (the sentence said holds it), the page follows it again
   and Read from the cursor is withdrawn.
4. **Nothing pauses on its own.** ⌥⌘R pauses and goes on without leaving the keys. A voice that stopped whenever the
   person typed would start and stop in ways they could not foresee.

The same on every device (no phone special case): on a touch screen, a tap is the cursor's, and moving the reading is
two touches (a tap and Read from the cursor, or a word held and Read from here). That gives up 0254's one-touch jump in
a document. Being able to write while it reads is worth the extra touch.

**A PDF is not written in**, so there a click on a word still moves the reading, as 0254 built.

## Not decided

- **One touch to move the reading on a phone**, for those who mostly listen: say, a tap moving the reading while the
  keyboard is down and the cursor while it is up. A mode, and one that needs another way to bring the keyboard up
  while reading. Not built unless asked for.
- **A key for Read from the cursor.** None yet: the player's button and ⌥-click. *Done in [1111](1111-ten-more-open-questions-answered-again.md)*: ⌥⇧⌘R.

## How

`packages/read-aloud`'s reader:

- The editor plugin's `handleClick`, which moved the reading, is gone. A `mousedown` with ⌥ alone while this document
  is read is taken (`preventDefault`): the reading moves to the word under it (`posAtCoords`), and the selection and
  focus stay.
- The person's own acts in the document read (a mousedown, a key, `beforeinput` for a phone's keyboard and composing)
  are noted. A selection or document that changes within a second of one is theirs. Then, if the cursor is outside the
  sentence being said (kept in the document's places, mapped through edits, grown by text written at its ends),
  `Shown.away` is set and following stops. A collaborator's edit is not noted, so it moves nothing.
- `reader.fromCursor()` moves the reading to the selection's start; `reader.readsIn(view)` says whether a document is
  being read (the selection action is offered only then). Marking a sentence that holds the cursor clears `away`.
- The player's **Read from the cursor** (`read-aloud-from-cursor`) presses with `mousedown`/`pointerdown` prevented;
  **Read from here** is `read-aloud-from-here`.
