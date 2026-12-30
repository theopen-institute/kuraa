---
status: done
area: interface
changes: [0202, 0211, 0301, 0482, 0687, 0692, 0842, 0905, 1033]
---
# 1110 · Ten more open questions, on files, templates and reading

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-30): *"Do all ten with your recommendations"*. Built.**

## What is decided

1. **New private folder**, in ＋'s menu and a folder's ([0687](0687-new-private-file.md)): what is made in it is read
   by you alone. Who reads it is said before it is made, so that not even its name is on the workspace's own branch. It
   is offered to the workspace's owner and admins, since who reads a folder is theirs to say
   ([0069](0069-permissions-on-files-and-folders.md)); anyone has New private file. *Built.*
2. **A dropped folder where one of its name is there already is asked about**
   ([0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md)): **Merge**, or **Keep both** (the one dropped
   numbered, as before). Merging writes over nothing: a file whose name is taken is numbered, and the same file is kept
   once. *Built.*
3. **⌘C on a row of the file list, then ⌘V, makes a copy** ([0482](0482-files-and-folders-pasted.md)), of a file, a
   folder or all the rows chosen, in the folder of the row it is pasted on; on the row copied itself, beside it. The copy
   is a document of its own: an id of its own, a copy of the files kept with it, and what was copied together naming each
   other there. Its history, and what people wrote beside it (comments, highlights, codings), stay with the original. A
   name taken is numbered, the title with it, so that the two are told apart. A copy of a private file is private; one
   that a folder's other readers would then read is refused. ⌘Z takes it away. Within one workspace. *Built.*
4. **A file that is not a picture, pasted or dropped in a document's text, is kept with it** and linked where it was put
   ([0482](0482-files-and-folders-pasted.md)): one of its own files, so under **Files…**. A large one is asked about
   first. What an app copies as text and as a file at once is pasted as its text. *Built.*
5. **The folders closed in the file list go on following you between devices**
   ([0905](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md)), as they have since 0379. *Nothing to build.*
6. **A folder's template for new documents is for the folders inside it too** ([0211](0211-templates.md), which had it
   for the folder alone): the nearest folder with a choice says. An inner folder offers what it would take first (*As in
   ‘Novel’: Scene*), and can choose another, or a blank document (`blank: true` in its file). A templates folder takes
   nothing from above it. *Built.*
7. **A comment shows its simple formatting** ([0202](0202-highlights-and-comments-on-pdfs.md)): bold, italics, code and
   links, in the text, the margin and the panel. What is kept is what was typed, and any other Markdown is shown as
   typed. *Built.*
8. **Read from the cursor has a key**, ⌥⇧⌘R ([0692](0692-the-cursor-and-the-reading-apart.md)): it moves the reading to
   the cursor, or begins one there. *Built.*
9. **The star of a Khaani favorite is under an open document's title too** ([1033](1033-a-khaanis-favorites.md)). Not in
   the calendar, which is read by day; and favorites stay the project's, not each person's. *Built.*
10. **"Ran out of order" is said gently where little can be wrong** ([0842](0842-a-sessions-state-named-and-kept.md)):
    where only the chunk itself, or ones below it, ran since, it says *run again* and its output is not dimmed. It still
    counts in **Run out of date**, as its state may hold more than its code says. *Built.*

## What to know

- A folder that named a template before this gives it to the folders inside it from now on, the top level's to the whole
  workspace. An app from before it goes by the folder alone.
- A copied folder's own file for templates, and links written by a document's id, name what they named: only paths are
  written again.
- `kuraa.format` 4.16 (`WorkspaceFiles.uploadFile`), `shell.views` 1.4 and `shell.tabs` 2.3 (`copyInto`): each only adds.

## Not decided

- **A private folder for people who are not admins.** It would need a rule of the policy: a folder's readers set by
  whoever makes it, for a folder not there yet.
- **A copy pasted in another workspace, or in the Finder.** For the Finder, a row can be dragged out
  ([0469](0469-files-dragged-out-to-other-apps.md)); to another workspace, moved ([0393](0393-move-to-another-workspace.md)).

## Tested

On the host: a file, a folder and a folder into itself copied, each with its own id, pictures and references; a private
file's copy kept private, and refused where others read; a folder merged; a file of any kind kept with a document; a
private folder's name kept off the workspace's branch; the templates' nearest choice.

In the browser (Chromium): a dropped folder merged, kept beside and cancelled; ⌘C and ⌘V on rows, undone; a file pasted
in the text and linked; the inner folder's choice; the star under an open title; ⌥⇧⌘R while reading; New private folder in
the owner's menu and not in a member's.

Not tried: ⌘C and ⌘V on rows in the desktop app and in Safari (WebKit asks first whether there is anything to copy,
which is answered), a file dropped (not pasted) in the text, and *run again* with R running (its rule has a unit test).
