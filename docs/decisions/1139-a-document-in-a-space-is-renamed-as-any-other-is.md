---
status: done
area: sync
changes: [0069, 0082, 1125]
---
# 1139 · A document in a space is renamed as any other is

> Found by the people sim ([1119](1119-people-simulated.md)). A document in a folder with chosen readers was renamed, and
> the comments another person had made on it were gone from everyone's copy. The one who renamed it was told that their
> changes to a file were not kept. The same people later had two documents of one: it was renamed on one device while
> two people typed in it on others, and they went on in a copy called a conflict, not under the new name.

**Status: built.**

A person's own file beside a document (their comments on it) is theirs alone to change, but anyone who may move the
document moves it too, unchanged ([0082](0082-annotations.md)). Every device judges that by the commit: the document and
the file go in the same one. In the workspace's own files they did. In a space
([0069](0069-permissions-on-files-and-folders.md)) the document went in one commit and each folder beside it in another, so the
second was a change to someone else's file: taken away from beside a document no longer there, which anyone may, and put
beside one that is, which no one else may. The first half was kept and the second refused.

## What it decides

1. **What moves together is one commit in each space it is in**, as in the workspace's own files: a rename in the file
   list, and a move made outside the app ([0800](0800-a-move-made-in-the-file-browser.md)). What every device accepts is
   as it was, so devices of earlier versions take it too. *Built.*
2. **What is beside a document renamed without it follows as far as this person may move it.** Another app, or git,
   renames the document alone, and each device moves what was left at the old name. It moved everyone's, in a commit
   after the document's, so others' comments were lost the same way. Now it moves this person's own and the document's
   files; others' stay where they are, shown in the file list, until a device of theirs moves them. *Built.*

3. **A rename that comes in is followed by the history the document is in.** Where a commit took an open document
   ([1125](1125-what-the-people-sim-found-mended.md)) was looked for in the workspace's own history alone. A space's was not found there, so its people
   were told it was deleted, and where one was typing just then, what they had was put beside it as a second document,
   as if others read it now. Looked for in the space's own history, they go where it went, with what they typed. *Built.*

## Not decided

- Comments lost so before this stay in the space's history, and are not put back by themselves. *Known limit.*
