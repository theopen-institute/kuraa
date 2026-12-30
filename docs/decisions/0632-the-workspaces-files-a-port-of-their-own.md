---
status: done
area: components
---
# 0632 · The workspace's files, a port of their own

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1109](1109-ten-more-open-questions-answered.md).
<!-- /made -->

> Answers [0613](0613-what-the-core-review-of-10-december-found.md) §4.6 ("A narrow `WorkspaceFiles` port; drawings,
> shown text, outside links, linked documents, order and held deletes on it"), by
> [0418](0418-the-core-the-shell-and-surfaces.md)'s line between fundamentals and built-in elements (§1, §3). Begins
> what [0249](0249-what-the-audit-leaves-open.md) left of `Host`'s delegations.

**Status: accepted; built.**

## What the review said, and what the code says

The report (§3 item 6) named seven host files that are not fundamentals and said each took `Host` whole, which kept
them in the core. Read against the code, one did:

| File | What it took | Where the report would have it |
|---|---|---|
| `linked-documents.ts` (0191, 0411) | `Host` whole: its file list and changes count, a file's type, stamp and bytes | links |
| `workspace-index.ts` (0196 §7; not named, but what `liveTextOf` was for) | `Host` whole: the same, a room's live text, what a file belongs to, the log | (the core's service) |
| `order.ts` (0093) | `OrderHost`, already narrow; its reading through `resolvePath` | a hook of its own |
| `deleted-files.ts` (0397) | a folder, a resolver and a log | a hook of its own |
| `drawings.ts` (0196 §8) | its folder | renders |
| `shown-text.ts` (0213) | its folder and a log | search |
| `outside-links.ts` (0191) | HTTP routes, given the host as every route is | links |
| `words.ts` (0171, 0172) | nothing of the host | beside `peers/pairing.ts` |

## What it is now

- **`WorkspaceFiles`** (`packages/host/src/workspace-files.ts`), what those readers asked of the host and nothing else:
  `list()` and `isListed(path)`, `changes` (how many times files were said to change: a list kept by it is as good as
  new while it stands), `read(path)` (a file's bytes, never through a link), `stat(path)` (null where there is none or
  it is refused), `liveTextOf(path)` (a document's text as its open room has it), `typeFor(path)` and
  `belongsTo(path)`. Read-only: writing and committing stay the host's.
- **The host implements it**, `Host.workspaceFiles`, asking its parts (the file list, the workspace's paths) directly,
  not through its own one-line delegations: the start of what 0249 asked, callers that need only files taking the
  port. `Host.listFiles`, `isListed` and `belongsTo` stay for their other callers (the HTTP routes, the features'
  context, tests), to go one caller at a time.
- **On the port:** the linked documents (`linkedBy`, `linkedDocumentsService`, `forgetLinkedDocuments`, their caches
  kept by the port as they were by the host), the shared index (`WorkspaceIndex(files, log)`), and the folders'
  orders as read (`readOrders(files, paths)`; `followOrders` lists through it; `OrderHost` keeps what writing and
  committing an order needs). An order file is now read as every other file is read (`readWorkspaceFile`): a link
  there was refused before too (`resolvePath`), but by a throw that escaped `readOrders`' catch; it is now read as no
  order.
- **`words.ts` is `peers/words.ts`**, beside pairing (`@kuraa-writer/host` exports the same names; the server's
  sign-in codes read it from there).

## What stays where it was, and why

- **Drawings stay with renders, in the core.** Renders are the core's (a built-in element, 0418 §1; 0613 §4.11: not
  moved yet), and the drawings are kept for them and checked by the core's `drawing-check` before they are kept. There
  is no renders component to have them. `Drawings` takes only its folder.
- **Shown text stays in the core.** Search has a host part, but what `ShownTexts` does is bound a format's reading
  (0213: "the format reads it; the host bounds it": the largest file, twenty seconds, one at a time, the text cut),
  which protects the host's thread from any format; and the file types a workspace holds are a fundamental (0418 §1).
  Moved into search, a component would be given another component's reader to run and the bound would be the search
  component's to keep. Search reaches it through its own hook, `ctx.shownText`. `ShownTexts` takes only its folder and
  a log (and reads the file through one handle, its size and bytes together, which the port's separate `stat` and
  `read` would not keep).
- **Outside links and linked documents stay in the core.** The Links component has a host part, but it is one of the
  kinds of outside link (imported documents' banners, 0415) beside the Library's notes and the Devices feature's
  notebooks and folders, and the linked documents service is called by the Library and the Devices feature. In Links,
  turning Links off (it may be: it is on by default) would stop the Library's notes and the notebooks being kept in step,
  and the banner's routes, the shell's, would answer only while it is on: a change for the person using the app. Both
  already offer their hooks under their own names (`kuraa.outside-links` 1.0, `kuraa.linked-documents` 1.0), so by 0418
  §3 building them in locks nothing: they move when someone must be able to replace them.
- **The order and held deletes have no hook of their own; no consumer asks for one.** The order is a fundamental
  (0418 §1). Page parts already arrange a folder through `kuraa.page.files` (`files.order`, `files.place`); host parts
  (subdocuments, templates, compile) read an order file by the contract's name and reading (`orderFileOf`,
  `parseOrder`, 0126), and none writes one (`ctx.edit` refuses the core's own files since 0613 L2). Held deletes:
  every delete is held, a component's too (`ctx.deleteFile`, a page part's `files.delete`), but only the shell's
  Edit › Undo puts one back. `DeletedFiles` moves files rather than reading them, and never took `Host`.

## Not decided

- **A component's delete undone.** Subdocuments' join (a document joined to the one before it) deletes the second
  through `files.delete`; the delete is held, but its undo is dropped, so Edit › Undo cannot put it back. Whether it
  should, and a hook for it (`files.delete` answering its undo), is the owner's: it changes what Undo does. *Settled by [1109](1109-ten-more-open-questions-answered.md).*

## Versions

No kit, route, message or stored form changed: the port is the host's own, not a contract.
