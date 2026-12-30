---
status: done
area: research
---
# 0216 · Comments exported to Word

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0999](0999-a-books-comments-in-word.md), [1112](1112-ten-more-open-questions-headings-books-and-merging.md) and [1118](1118-ten-more-open-questions-colours-columns-and-marks.md).
<!-- /made -->

**Status: built.** The Comments panel has **Export to Word with comments**. It renders the document
as Word with the comments shown in the panel as Word's own comments, each on the words it is on, and
saves it. [0082](0082-annotations.md) had left "comments in Word" for later.

The pair of [0199](0199-word-comments-imported.md): a writer sends a chapter to an editor as a
`.docx` with their own notes in its margin, and imports the editor's comments when it comes back.

The owner, offered it as what to do next after 0199 and 0200: *"go ahead with comments out to
Word"*.

## What is decided

**Where it is.** In the Comments panel, as sending to a device with comments is there
([0181](0181-devices.md), step 4): what is sent is the comments the panel shows (*Everyone's* or
*Only yours*), as it shows them. It is offered once the document has a comment. Export's own Word
render is the document alone, as before.

**What is in the Word file.**

- **A comment on a passage** is a Word comment on those words, by whoever wrote it.
- **Each reply** is a comment of its own on the same words, by whoever wrote it, after the comment
  it answers. Word's threads are not written by pandoc.
- **A comment on the whole document** is on the start of the text, beginning *On the document:*.
- **A comment whose words are not found** is there too, beginning *On "…" (not found in this
  version):*. That includes words in a fenced code block, where a comment's marks cannot go.
- **A highlight with nothing written** is left out: a Word comment has words.
- **A comment's text is on one line.** Its paragraphs are joined, as a span holds no paragraph break.
- **The panel says** what it saved and how many comments are in it, and how many are at the start.

**How: the comments go into the Markdown pandoc reads, in a copy.**

- **The route.** `POST /api/renders` takes `comments` (the shape and bounds a device is sent them
  in, 0181) for a document's Word render.
- **Placing them.** The host puts them into a copy of the document's text in the render's scratch
  folder, never into the workspace, as pandoc's Word writer takes comments:

  ```markdown
  [Which one?]{.comment-start id="0" author="Ed"}the old harbour[]{.comment-end id="0"}
  ```

- **Finding the words.** A passage is found as a device's highlight is found in a document
  (`readable`: the text as a reader sees it, each character where it is in the source). It is found
  exactly, at the occurrence its prefix and suffix agree with best, else approximately where it is
  long enough to tell.
- **Where the marks go.** A passage's marks go outside inline code and math it is in, and an escape's
  backslash stays with what it escapes. A comment's text escapes brackets and pipes, so a span or a
  table row is not broken.
- **The copy finds what the document refers to** in the document's own folder (`resources`), as a
  compiled book's documents do theirs.
- **What the render says.** The render's message says how many comments went in, and it is kept as
  the document's latest Word render.

**The contracts grew** (0196: an addition, a minor version):

- **Feature contract 2.8:** `RenderService.render(path, format, compile?, { comments })`.
- **The host:** `Renders.render(…, comments)`, and the route's `comments`, the same shape as a
  device's.

**Headings keep their identifiers.** Pandoc makes a heading's identifier from all its words, a comment's
in it too. So a comment on the document goes at the start of the first line that is not a heading.
Where a comment goes into a heading's words, the identifier its words gave it is written out after it
(`{#the-old-harbour}`), as Links names headings (0182), so links to it still go there.

**A Word file made so, imported again (0199), gives back each comment on its words.** The tests do
exactly that. Word moves a range that is all bold to around the bold, which changes nothing read.
Doing so found a fault in 0199's reading: where two comments end at one place (a comment and its
reply), pandoc gives the second end inside the first, which was passed over, and the comment ended
nowhere. It is read now.

### Not yet

- A compiled book's documents' comments, each on its document's words. *Done in [0999](0999-a-books-comments-in-word.md).*
- Word's own threads (replies under the comment they answer), which pandoc does not write.
  *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
- Resolved comments marked resolved; comments' dates. *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
- An option in Export for it, beside the panel's button.
  *Done in [0999](0999-a-books-comments-in-word.md) and [1118](1118-ten-more-open-questions-colours-columns-and-marks.md).*
