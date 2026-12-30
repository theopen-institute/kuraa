---
status: done
area: components
---
# 0204 · A change feed for every page

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0943](0943-the-page-reconnects-as-it-comes-back.md).
<!-- /made -->

**Status: built.** Every page of a workspace is told when its files change, whatever it shows: a document, a
PDF (0198), a component's page (the Library's item), a folder's view (the corkboard, the outline), or nothing at
all. Until now a page heard of changes only through the open document's room, so with no document open the file
list stayed as it was until something else asked for it again; and a PDF written again while shown was shown as
it had been.

The owner, on 0198's *Not decided*: the file list is not told of changes while no document is open.

## What is decided

**A WebSocket of its own, `/changes`, beside the rooms' `/collab`.** The host takes the upgrade (the relay passes
any path but the rooms' to it: `RelayHooks.socket`, in `@kuraa/session/server`), checked as the rooms' are (its
Host and Origin headers, 0136). The page sends the workspace's token as its first message, as the rooms do, since
no page can set a WebSocket's headers; a bearer token in the upgrade's `Authorization` header lets it in too, as
a server's web side passes a seat's on (0170). A page with neither is closed (4401). The host's `changes.ts` says
what it tells, as JSON text:

```text
{ type: 'ready' }               let in: what changes from now on is said
{ type: 'files', at, paths }    files changed: their paths from the top (folders too), or null: any may have
{ type: 'alive' }               every half minute
```

**What the host tells.** One method, `Host.filesChanged(paths | null)`, called where the host learns of a change:

- every commit it makes (`commitPaths`, `commitIntoSpace`): a file made, renamed, moved or deleted through the
  API (by this page, another, or a component), a header set, an import, a room's edits committed;
- the folder's watcher (0162): a file made, changed, renamed or deleted on disk outside the app. Not a room's
  file, which the host itself writes as people type: an edit made to it outside the app goes into the room and
  is told when it is committed;
- a merge (another device's work, the online copy, a sync), with the paths `git diff` gives between before and
  after; a space's history brought in; a file moved to or from a space;
- a branch switched or a git operation over outside the app, and a push to the host's git: `null`, anything may
  have changed.

Those the rooms were told of before (a merge, a branch switched, files made, a draft's file made, a space's
history, the workspace renamed) the rooms are still told of, as `files-changed`, for a page of an older version
that listens there alone. A page of this version takes both through the same moment's wait: one request.

**Cheap.** The host gathers a burst for a tenth of a second and says it once, to every page; more than 500 paths
are said as `null`. The page waits 150 ms more after the last word, then asks for the file list once
(`refreshTree`, which shows only the latest answer). The host pings each page as it says it is there, and lets go
of one that did not answer the ping before.

**Held as long as the workspace is shown** (`followChanges` in the client's `changes.ts`, from `App.vue`): started
when a workspace is ready, stopped when another is opened or the app goes. When the socket closes (the host
restarted, the network dropped), it is opened again after a second, then two, doubling to half a minute, sooner
once the browser is back online; with nothing heard for 75 seconds it is taken as gone. Let in again, the page
asks for the list and draws again any file shown as it is: what changed meanwhile was said to no one.

**A file shown as it is that changed is drawn again.** Where the feed names the path of a file a tab shows by a
shown type's view (a PDF), or says `null`, App.vue mounts the view afresh (its `FeatureMount` key counts the
changes), and the view fetches the file again from `/api/raw` (never cached). `FormatView` is unchanged: every
shown type, now and from elsewhere, is redrawn without doing anything for it.

**On a hub** the feed is each workspace's, under `/w/<id>/changes`, as its rooms are: the hub passes the upgrade
to that workspace's host (a workspace still opening, once it has). A server's web side passes it to the seat's hub
with the seat's access code, as it does the rooms'. A headless server (0099) serves no pages, and no feed.

## Why

**A WebSocket, not a response streamed for as long (server-sent events).** Both pass through the hub and a
server's web side unchanged, and a streamed `fetch` would have carried the token as every request does. But a page
holds the feed for as long as it is open, and a browser keeps at most six connections to one address for its
requests over HTTP/1.1 (what the host speaks): six tabs of a workspace would each hold one, and every request
after would wait. A WebSocket is not one of those six.

**One socket for the workspace, not a room for it.** The rooms are Yjs documents with files behind them; a room
for the workspace would have needed a document, a seed and a leader for nothing but messages.

**Paths, and `null`.** The file list is asked for again either way; the paths are what lets a shown file be
drawn again only when it is the one that changed.

**The rooms' word kept.** Clients and hosts of different versions meet (an app pointed at another computer's
hub): an older page listens to its room alone, and a newer page meeting an older host is told nothing on
`/changes` (it tries again, half a minute apart at most) but still hears its room.

## Not decided

- **Where the view is when a PDF is drawn again.** It is drawn afresh, at its first page and its zoom as it
  starts. Keeping the page and zoom would need the view to take the new bytes itself (an optional
  `onChange` in `FormatViewContext`, say).
  *Done in [0214](0214-reading-pdfs.md): the page and zoom are put back when the PDF is drawn again.*
- **What else could follow the feed**: a component's page or a folder's view that shows what files hold (the
  Library's item, the corkboard's synopses) is told through the file list's change (`onFilesChange`), which says
  that the list changed, not which file's text did.
- **A host that does not watch its folder** (a server's, 0099, which serves no pages) hears of edits on its disk
  only when they are committed. *Answered: by design, as [0099](0099-servers.md) has it.*
- **Changes on a branch not checked out**, or another person's work still in their room, are not files here yet,
  and are not told. *Known limit.*
