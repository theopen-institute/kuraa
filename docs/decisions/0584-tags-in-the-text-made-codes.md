---
status: done
area: research
---
# 0584 · A tag in the text made a code, when clicked

> Asked by the owner (2026-12-09), of their Kuraa Khaani project (0570): *"In my Khaani, I have a lot of codes
> currently written as just #code at the bottom of the file. I don't want anything to change this automatically, but I
> would like Kuraa to recognize this and to provide a fast way to convert them to document-level codes."* Then, of a
> first build that named a document's tags over its text with one **Make them codes** for all: *"make this a code level
> thing, not a document level thing. Do just the per-tag click. I don't want it visible at the document level"*, and
> *"It should also be possible to decide whether the code is a doc-level or location-fixed code"*.

**Status: built.** It adds to [0082](0082-annotations.md)'s coding (by # and of the document as a whole).

## Why

Notes brought in from Notion or Obsidian code a page the only way those tools let them: tags written in it, a line of
`#longing` or `#coping_strategy #Rahar Presence`. In the owner's project (182 documents) 21 have such lines, most at the
foot, some just after the paragraph they were about; tags with spaces in them (`#Beloved Locality & Home`), several on a
line, after commas, and a few as long as a sentence. To Kuraa they were text: in no codebook, and unknown to Retrieve,
the graph and the dashboard's Concepts.

## What changes

- **Recognised, never changed unasked.** With Coding on, a paragraph of nothing but tags at a document's top level (not
  in a list, a quote or code) is a line of tags, and each tag in it is marked quietly where it is. Nothing is said about
  them elsewhere: not over the text, not in the band of the document's codes.
- **A tag** begins with `#` and a letter, at the line's start or after a space or comma, and runs to the next such `#`:
  so `#Rahar Presence #Gendered Obligation` is two, `#learning C# basics` one, `#1 on the list` none. What ends the
  line (spaces, `,` `.` `…` and the like) is left out. The name it gives is its words, `_` read as the space a tag could
  not have (`#coping_strategy` → *coping strategy*); `-` is kept.
- **A tag clicked opens the code box**, its name in it, chosen (typing replaces it), and the code there of that name
  (case, and `_`, `-` or spaces between words, aside) first: Enter gives it, or makes the code where there is none (a
  Khaani project's among its codes, 0570 step 2). Names near it (`coping strategy` for `#coping_strategies`) are
  suggested after those found as before, so one tag can be given an existing code by another name.
- **Where it is given is chosen in the box**: **The document** (as a whole) or **The paragraph above** (the passage
  coded, as a selection coded by # is: the nearest paragraph above the tag's line with text of its own, not tags, not
  only links, as Notion's lists of linked pages are), shown in the text while chosen. Clicked, or ⌥↑/⌥↓. The place
  last chosen is offered first next time; the document as a whole at first, and where there is no paragraph above.
- **Then the tag is taken out of the text**, its line too where it was the line's only one, in one step: Undo puts it
  back (the coding stays: its chip's or tag's Remove takes it away). Where the document may not be changed, the code is
  given and the tag stays. Esc, or a click away, and nothing is changed.
- A click on a tag with a key held, or ending a selection, is the editor's as before (the caret, the selection), so a
  tag can still be edited as text.

## How

- In Coding's page part (its editor's decorations and a click on its marks), the tags read by `tags.ts`; the code box
  gains a name it opens with and a row of places (`initial`, `places`), and finds a code by a name written otherwise or
  near it.
- The tag's removal lands once the code is given (made, perhaps, first), so beside another edit: it is an undo step of
  its own (`UNDO_STEP`, 0537), and Coding now requires `kuraa.prosemirror` 1.6 for it.

## Not done

- **No action for all of a document's tags at once,** nor a list of them over the text (built first, then taken out,
  as asked): each tag is its own decision, the code it becomes and where. *Decided against: built, then taken out as the owner asked; each tag is its own decision.*
- **Tags inside a paragraph's text** (`… as she said #longing`) are not recognised: there a tag's end cannot be told
  from the sentence's, and the passage it codes is not the line it is on. *Decided against: there a tag's end cannot be told from the sentence's.*
- **No other passage than the paragraph above.** Coding any other passage is a selection and #, as before. *Decided against: any other passage is coded by a selection and #.*
