---
status: done
area: components
changes: [0424, 0417]
---
# 0834 · A title typed told of its file alone

**Status: done.** From [0831](0831-what-the-core-audit-of-15-december-found.md)'s R5, put off there for a change
to the page kit's contract.

A document's title, as it is typed, is shown in the file tree at once (0178: every pane's). Until now each character
replaced the page's list of the workspace's files and told every view of the files (navigation's views, a folder's or a
page's tab, a component's `ctx.files`) that the files had changed, which is all a view could be told. Each then did
what it does for any change: the file tree built itself again and drew every row (20 characters typed in a workspace of
34 rows: the list given 20 times, the tree built 20 times, 680 rows drawn); the corkboard, a set, a graph, the Library,
a saved search, Khaani, and the codings and comments over a PDF asked the host again, for a title the host did not yet
have.

So **a change to one file alone, as its document is edited, is told with that file**: its title, its icon (0413) or its
conflicts as they are typed, in a pane of the window, or no longer kept there once the host's list has caught up.
`onChange` of navigation's own (`TabNavigation`, a view's and a tab's) and of `ctx.files` (`PageFiles`) gives the file,
as it is now, to its listener (`onChange((file) => …)`); `files()` and `list()` have it so too. Nothing else changed with
it: a view may draw that file again and nothing else, and ask nothing of the host. Every other change (the host's list,
a new document's row coming or going, folders, orders, marks, the open file, the workspace) is told as before, without
a file. The core no longer gives the list again for each character, nor builds its index of it. The same 20
characters now: the list given none, made none, the tree built none, its one row drawn 20 times; then once, as before,
the host's list with the title saved.

**Outside components keep working as they were.** The listener is the same; a component built before ignores the file
and does what it did for any change, so it is told as often as before and finds the list as it was. A component that
takes the file works with a core before this too, which tells every change without one. So it is a minor of each point
that passes it on: `shell.views` 1.2, `shell.tabs` 2.1 (`TabNavigation` is both's) and `kuraa.page.files` 1.4. No
component needs to name the new minors.

## Steps

1. The contract and the core: `onChange`'s `file`, the points' minors; the page's list (listedFiles.ts) telling a file
   edited apart from the list as listed, a file's name read without the list being made again. *Built.*
2. The file tree: a row drawn again with its file as told, the tree built again only where the file's place in its
   folder changes (its title now before or after another's, or it has a title now, or none). *Built.*
3. The other views take the file: those that show titles from the list (the corkboard, one text, a set) change that
   one; those that ask the host on a change (a graph, the Library, Khaani, a saved search, the codings and comments over
   a PDF, the inspector's notes) wait for the host's list. *Built.*
4. What is done to files (fileOps.ts) and a document's way back (its crumbs, folderViews.ts) follow the list as
   listed (its paths, its folders) and a title as it is typed, not the list made again for each character. *Built.*
