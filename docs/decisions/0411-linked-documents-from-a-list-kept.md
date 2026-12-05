# 0411 · Linked documents found from a file list kept until files change

Interprets [0191](0191-outside-data-viewed-copied-or-linked.md)'s linked documents, found as
[0196](0196-components-from-elsewhere.md) step 10 has the core's `linked-documents` service find them.

**Status: built.**

## What was wrong

The host listed the whole workspace about 1,900 times an hour, a git status each (`git.files({ others: true })`),
measured on a desktop with three workspaces open. Nearly every listing was `linkedBy` (`linked-documents.ts`), which
finds the documents linked to something outside the workspace: it listed the workspace each time it was asked, and kept
only each header, by its file's size and time.

- A page asks for the open document's link every ten seconds (`paneAccess.ts`). The host answers it by asking every
  kind of link, and each listed the workspace: the Library twice (`linkViews`, then `statusList` within it), devices'
  notebooks once. Three listings every ten seconds for each open document, 58% of them.
- The Library's round of keeping links in step lists twice a minute in each workspace; devices' notebooks once a minute
  or two; finding what each linked note cites once for each linked document.

Each is cheap in a small workspace (10 ms), but grows with it: a workspace of thousands of files paid that three times
every ten seconds for each open document. And until [0404](0404-status-lists-freed-at-once.md) each one leaked.

## What changed

- **`linkedBy` lists the workspace once**, and uses that list again until the host says its files changed
  (`filesChanged`, which the pages' file list already waits on: a file written by the host, committed, made or deleted
  outside the app as the watcher sees it, a branch switched), or for 30 seconds (`FILE_LIST_KEPT_MS`), for changes
  nothing says (a server does not watch its files, a watcher can give up). Calls made while it lists wait for the same
  listing. A header is still read again when its file changes, as before.
- **The Library's `linkViews`** gives `statusList` the documents it has just found, rather than finding them again.

## What it costs

A file made outside the app is found as linked once the watcher has said so (a twentieth of a second, about), not by a
call made before then: as the sidebar shows it. On a host that does not watch its files, up to 30 seconds after.

## Left as it is

The host still works out every link in the workspace to answer a page's question about one document, and the page
still asks every ten seconds; telling the page of a link's change (the change feed, [0204](0204-a-change-feed-for-every-page.md)) would be a change to both.
Finding what a note cites (`citedIn`) lists the workspace through the feature context's `list`, used for much else, and
is left as it is.
