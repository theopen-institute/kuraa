---
status: done
area: formats
---
# 0199 · A Word document's comments imported

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1112](1112-ten-more-open-questions-headings-books-and-merging.md) and [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md).
<!-- /made -->

**Status: built.** Importing a Word document ([0116](0116-importing.md)) now keeps its comments. Each
becomes a Kuraa comment ([0082](0082-annotations.md)) on the words it was on, in the document those
words went to, as Scrivener's comments already did. Until now the text came and the comments were
left behind. It was the first of 0116's "Not yet".

The owner, offered it as what to do next, after asking where Word comments come from (*"oh, so this
would be a different import type?"*: no, the same Word import, its comments kept): *"Ah, okay, go
ahead with that."*

## What is decided

**The comments come with the text.** Nothing changes in how a Word document is imported: the dialog,
the choice of how to split it, the folder it makes.

- **Who and where.** Each comment is the importing person's, in their own file beside its document,
  as Scrivener's are. Where someone else wrote it, its text ends `— Ed Itor, in Word`. It is dated
  as Word dated it. It says it came from Word (`generator`).
- **What it quotes.** It quotes the words it was on, with a little of what is around them in their
  paragraph.
- **Comments on no words** are on the whole document. That includes:
  - a comment placed at one point;
  - a comment on a chapter's heading, which became the document's title;
  - a comment whose words run into the next chapter's document;
  - a comment whose place in the text was lost.
- **The result says how many.** Where this computer has no person to make them as yet, they are not
  made and the result says so (0116).
- **Only Word's own files.** Only a `.docx`. Comments in OpenDocument, RTF, EPUB or HTML are not
  read.

### How: the host's convert keeps comments where asked

Pandoc keeps a Word document's comments only when it reads it with `--track-changes=all`. That keeps
the changes Word tracks too, unaccepted, where until now the import took them as accepted
(`--track-changes=accept`, which drops comments). So, for a `.docx` that has comments (its
`word/comments.xml`), and only where comments are asked for, pandoc's renderer:

1. reads the document as pandoc's JSON, with every change and comment;
2. makes it what accepting would have made:
   - an insertion's words kept;
   - a deletion dropped;
   - a paragraph whose mark Word deleted joined to the next;
3. marks each comment where it is: `⟦c:N⟧` before its words, `⟦/c:N⟧` after (both together where
   it is on no words), its text kept apart with its author and date;
4. writes the Markdown as before, each comment's text written by pandoc as Markdown too and taken out
   of it after.

A document with no comments is converted exactly as before, in one run.

**The contracts grew** (0196: additions, a minor version each):

- **Run contract 1.1.** `ConvertRequest.comments`, `ConvertResult.comments` (`ConvertedComment`:
  id, body, author, date) and `commentMarks(id)`, the marks' form.
- **Feature contract 2.1.** `FeatureContext.convert(name, bytes, { comments })`,
  `ConvertedFile.comments` and the same `commentMarks`. The two kits share nothing, so each says the
  form and points at the other.
- **The host** passes the request and the comments through.

**Import** asks for them for a Word document. It splits the text into documents as before (0116): a
heading's marks are taken out of its title, and each document's are taken out of its text. Each
comment then goes with the document its first mark is in. An imported comment says what it was
written in (`ImportedComment.source`; Scrivener where unsaid). The quoting is shared with
Scrivener's comments (`quote.ts`).

### Not yet

- Replies in a comment's thread, which come as comments of their own on the same words.
  *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
- A comment marked resolved in Word, which comes as any other. *Done in [1112](1112-ten-more-open-questions-headings-books-and-merging.md).*
- Tracked changes kept as suggestions, rather than accepted: Kuraa has no suggestions yet.
- Comments in OpenDocument files. *Done in [1116](1116-ten-more-open-questions-pictures-boards-and-chapters.md).*
