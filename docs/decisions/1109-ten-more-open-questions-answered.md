---
status: in progress
area: interface
changes: [0082, 0109, 0111, 0133, 0211, 0464, 0632, 0765, 0960, 0968, 1087]
---
# 1109 · Ten more open questions answered

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1112](1112-ten-more-open-questions-headings-books-and-merging.md).
<!-- /made -->

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-30): *"Do all ten as you recommend"*. Built, but for a set's file merged by its
settings (6), which goes with the next merge version.**

## What is decided

1. **A comment's thread can be resolved** ([0082](0082-annotations.md), [0133](0133-inline-comments.md)), by whoever
   may comment: gone from the text and the margin for everyone, and kept in the Comments panel, folded under *Resolved*,
   with **Reopen**. A reply made since opens it again. It is an annotation on the comment, in the file of the person who
   resolved it (`moderating`, the W3C model's word), as a reply is, so nobody writes in another's file; the last word
   said, on whichever device, is what holds. A Word export leaves resolved threads out (since
   [1112](1112-ten-more-open-questions-headings-books-and-merging.md), it has them, marked resolved). *Built.*
2. **One Undo gives back a document joined to another** ([0632](0632-the-workspaces-files-a-port-of-their-own.md),
   [0192](0192-one-page-tabs-and-beside.md)). The text goes from the one it was added to and the document is back in its
   place, whether they were joined at a seam or from the file list; Redo joins them again. An edit may say what is undone
   with it outside the text (`UNDO_WITH`), kept with that undo step, and a delete by a component answers what puts it
   back. *Built.*
3. **A template fills in three words** ([0211](0211-templates.md)): `{{date}}` (the day where the person is, as
   2026-12-30), `{{name}}` (theirs) and `{{folder}}` (the folder the document goes in, or the workspace at the top
   level); in its text, its title and its header, once, as a document is made from it. The template keeps the words, code
   is left alone, and a word whose value is not known stays as typed. A draft whose template's title has words keeps that
   title, filled in, where it would otherwise be left to type. *Built.*
4. **Templates are not counted, nor put in a book** ([0211](0211-templates.md)): a change to one adds nothing to the
   words written, and a templates folder is left out of the Export of a folder that holds it. One exported itself is a
   book of its templates. A day already counted stays as it was. *Built.*
5. **A document's own files are listed**, by **Files…** in its ⋯ menu, offered where it keeps any
   ([0109](0109-a-documents-own-files.md)): each opens by its name, and Remove takes it away for everyone, with Undo
   beside. What components keep there for themselves is not listed (its fields, the Inspector's notes): taking those away
   is not taking away a file. It does not say which of them the text still names. *Built.*
6. **The Sets component merges its own file, and options both sides added to a column are both kept**
   ([1087](1087-a-sets-file-merged-by-its-settings.md)). Still to go with the next `MERGE_VERSION`, not alone.
7. **Devices not used for three months are folded** under one line, in Settings › You and in a person's view
   ([0111](0111-people-first.md), [0464](0464-offered-from-devices-still-about.md)), with Remove beside each where it may
   be removed. Nothing is removed by itself. The device keeping your identity is never folded, nor one never seen from
   here, of which nothing is known. *Built.*
8. **Google Fonts are asked only where the device's owner lets them be**
   ([0765](0765-office-documents-drawn-as-printed-in-their-own-fonts.md)): a switch on the Office documents page, on as
   it was. Off, fonts fetched before are still used. A format may have options for this, as an engine does. *Built.*
9. **A link to a private file keeps its words** ([0960](0960-links-to-private-files.md)). They are the writer's; the
   app neither offers vaguer ones nor warns. *Nothing to build.*
10. **Saved versions are not signed by git's own settings** ([0968](0968-the-git-program-runs-nothing-a-repository-names.md)).
    Kuraa signs its own with the device's key; a signer that waits for a passphrase would hold up saving. What was left
    in the code to sign by them, unused since git 2.9, is gone. *Built.*

## What to know

- `kuraa.page.files` 1.9 (`delete` answers what puts it back), `kuraa.prosemirror` 1.10 (`UNDO_WITH`) and `kuraa.format`
  4.15 (a format's service's `options`), `annotations.kinds` 1.2 (`resolvingOf`, `resolvedIn`), `kuraa.draft-text` 1.1
  (who makes the draft, and their day) and `kuraa.host` 6.8 (`workspaceName`): each only adds. `templates.folders` 1.0,
  a workspace's templates folders, is new.
- An app from before this shows a resolved thread as open; it changes nothing in the file.

## Tested

Unit tests of each rule. In the browser: a thread resolved and reopened, in the text and on a PDF; a join undone from
the menu; a document made from a template with the three words in it; a document's own files opened and removed; the
folded devices; the switch for Google Fonts.

Not tried: two people resolving one thread at once in the app (a unit test says which holds), and a phone in the hand.
