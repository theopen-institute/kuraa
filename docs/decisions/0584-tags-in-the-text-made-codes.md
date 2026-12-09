# 0584 · Tags in the text made codes, when asked

> Asked by the owner (2026-12-09), of their Kuraa Khaani project (0570): *"In my Khaani, I have a lot of codes
> currently written as just #code at the bottom of the file. I don't want anything to change this automatically, but I
> would like Kuraa to recognize this and to provide a fast way to convert them to document-level codes."*

**Status: built.** It adds to [0082](0082-annotations.md)'s coding of the document as a whole and
[0530](0530-comment-and-code-above-the-title.md)'s band under the title.

## Why

Notes brought in from Notion or Obsidian code a page the only way those tools let them: tags written in it, a line of
`#longing` or `#coping_strategy #Rahar Presence`. In the owner's project (182 documents) 21 have such lines, most at the
foot, some after the paragraph they were about; tags with spaces in them (`#Beloved Locality & Home`), several on a
line, after commas, and a few as long as a sentence. To Kuraa they were text: the codes were in no codebook, and
Retrieve, the graph and the dashboard's Concepts knew nothing of them.

## What changes

- **Recognised, never changed unasked.** With Coding on, a paragraph of nothing but tags at a document's top level (not
  in a list, a quote or code) is a line of tags. Each tag in it is marked quietly where it is; and in the band under the
  title, with the document's codes, **Tags in the text** names them (each pressed: its line, in view; eight named, then
  how many more) with **Make them codes**. Nothing else happens until that is pressed.
- **A tag** begins with `#` and a letter, at the line's start or after a space or comma, and runs to the next such `#`:
  so `#Rahar Presence #Gendered Obligation` is two, `#learning C# basics` one, `#1 on the list` none. What ends the
  line (spaces, `,` `.` `…` and the like) is left out. Its code's name is its words, `_` read as the space a tag could
  not have (`#coping_strategy` → *coping strategy*); `-` is kept.
- **Make them codes** codes the document as a whole with each tag's code, as a coding of the person's own (one they
  already gave it is not given again): the code of its name among those the code box offers there (a Khaani project's
  alone, 0570 step 2), case and `_`, `-` or spaces between words aside, or a new one made where the code box would make
  it. Then, where the document may be changed, the lines whose every tag was given are taken out of the text, in one
  step: **Undo** puts them back (the codings stay: a chip's **Remove** takes one away). A line with a tag that could not
  be made a code stays, and says why. Where the document may not be changed, the codes are given and the tags stay.
- **Asked once, not confirmed.** The one press is the ask; it says what it did after, and both halves are undone as
  easily as anything else.

## Not done

- **Tags inside a paragraph's text** (`… as she said #longing`) are not recognised: there a tag's end cannot be told
  from the sentence's, and the passage it codes is not the line it is on.
- **Not the passage before a tag.** A tag after a paragraph may have been about it; nothing in the text says so, and
  the owner asked for the document's codes. Coding that paragraph is a # away.
- **Not a whole project at once.** Each document's tags are made codes in it, where they can be seen first. A
  dashboard's *N documents have tags in the text*, made codes together, can follow if one at a time is too slow.
- **Not near names merged** (`#coping_strategy` and `#coping_strategies` make two codes): the codebook's **Merge**
  does that, once, for every coding.
