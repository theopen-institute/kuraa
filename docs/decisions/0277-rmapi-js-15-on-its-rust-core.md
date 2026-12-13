---
status: done
area: research
changes: [0181, 0252]
---
# 0277 · rmapi-js 15: the reMarkable component on the library's new core

> Changes [0181](0181-devices.md) (*The library is rmapi-js*, 14.4.3 pinned, and the three things in it worked around)
> and how [0252](0252-a-tablets-pages-written-from-kuraa.md) writes a page (its own CRDT writer, `edit.ts`). Keeps what
> both decided of what Kuraa reads and writes, and where: only the library's layer under the component changes.

**Status: built; tried on the owner's tablet (2026-12-03) and merged.** The owner, told that the rmapi-js Kuraa pins has moved to a new
repository and a new core: *"Wait, seriously? There's a new version?"*, then: *"yes, draft the decision record, and
start working on the upgrade"*.

## Why now: the line Kuraa pinned has ended

0181 chose [rmapi-js](https://www.npmjs.com/package/rmapi-js), pinned at 14.4.3 (2026-11-27) and *moved on
deliberately*. On 2026-12-01 its repository (`erikbrinkman/rmapi-js`) was archived, its README saying: *rmapi-js now
lives in [hafacc/rmapi](https://github.com/hafacc/rmapi/tree/main/js), built on the rmapi Rust core, and is published
from there as `rmapi-js` 15.0.0 and later … Version 14.4.3 is the last release from this repository.* The package's
name and its one publisher on npm are the same; the code is not: every call now runs a Rust core compiled to
WebAssembly, under a new API. Nothing Kuraa calls is left as it was (`remarkable()`, `getRmPages`, `putPdf`,
`putRmPages`, `crdtKey`, `rmColors`, `rmBrushes`, `GenerationError`: all gone).

So 14.4.3 will get no fixes. The protocol is reverse-engineered and reMarkable changes it without notice (0181: schema
4 broke clients for months); the next time it does, a fix will come only in 15 and later. Pinned on, Kuraa's
reMarkable would one day simply stop, with nothing to move to but the same work done in a hurry.

## What 15 brings (15.0.0, read and tried here)

Each of 0181's three workarounds, answered by the library itself (read in its types, and tried on the recorded pages
of `packages/device-remarkable/test/fixtures`):

| 0181's workaround | In 15.0.0 |
| --- | --- |
| The library listed by the component itself, at most 32 reads at once, each with a time limit: rmapi-js's `listItems` asked for every item at once with no time limit, and one request in about half of all listings never came back | A request has a time limit (`requestTimeoutMs`, 60 s unless said), is tried again where that is safe (never a root write, a registration or an upload), at most `concurrency` at once (32); an `AbortSignal` where a call can be stopped |
| Highlights read from a page's own scene: `getHighlightPages` read only the `.highlights` files a Paper Pro does not write | A page's highlights from its `.rm` file or the older `.highlights` files (`HighlightSource`); and a page's blocks read and written by the caller (`blocks.BlocksPage`) |
| The page parser reached only through `getRmPages` (and needing a polyfill another module loaded) | Exported: `Page.parse`, `blocks.BlocksPage.read`, each page read and written back byte for byte (all three recorded pages, tried) |

And more than Kuraa had:

- **A page editor**: `Page.editAs(install)` adds strokes and highlights, erases, and edits typed text, as an author of
  its own: what 0252's `edit.ts` does by hand. Not yet for Kuraa (*Writing a page*, below).
- **A cloud of its own for tests** (`rmapi-js/testing`'s `FakeCloud`, the core's own): every request logged, failures
  to switch on (a race lost, a file half written, a request not answered), seeded as another device would.
- **An offline library** (`Library`): a copy of the account kept on this computer, edited at once, sent on a sync.
- **The same core for Android** (`rmapi-kt`, Kotlin bindings from the same repository), for the phones' plan (0221).

What it costs:

- **The component's layer over the library is written again**: `folder.ts`'s calls, the readers of a page's blocks
  (`ink.ts`, `pages.ts`, `notebook.ts`), the writer (`edit.ts`), pairing and sessions (`index.ts`), and the tests'
  cloud. Of about 2,000 lines, most change; what Kuraa does does not.
- **5.8 MB of WebAssembly** in every host that carries the component (the desktop app's, the server's), loaded once
  at the first call.
- **A version two days old**, from a project moving fast (four releases of its Kotlin bindings since). Pinned exactly,
  as before, and moved on deliberately.
- **The copy of the library's list is no longer kept across restarts**: 14's client could write its cache out
  (`cloud.json`: the owner's library listed in 3 s with it, about 20 s from nothing); 15's client keeps its cache in
  memory only. Its offline `Library` keeps a copy, but is a model of its own (below).

## What is decided

### Move to 15, through the client

- **`rmapi-js` 15.0.0, pinned exactly.** Its `Client`, one call at a time, each on an item at the state it was read
  (`HashChangedError` where it changed since): as 14's calls were, so the component's shape stays.
- **Not its offline `Library`, for now.** It keeps the whole account here and sends edits on a sync, which would make
  the component a copy kept in step rather than a view of the cloud (0191: viewed at source). Worth weighing later,
  measured: for the listing across restarts, and for its `changes()`.
- **The WebAssembly loaded by the component, from a file the builds carry**: through `rmapi-js/lazy` and its `init`,
  given the bytes of the core's `.wasm` read from beside the host's bundle (`assets/`, as the comments' font is), or
  from the package where the component runs from source. The package's own loader looks for the file by a path
  relative to itself, which a bundle does not keep.

### Kept as it was

- **The narrow layer.** `folder.ts` is still the only place that holds the client, given only what it may call:
  read, make a folder, add a document, and, while the person allows it (0252), write the pages edited. Nothing that
  moves, renames, changes or deletes anything else is reachable; the tests fail on any write outside `Kuraa/`, or to
  an existing document other than its pages edited.
- **Failures in words**, never a status code: 15's errors are classes (`UnauthorizedError`, `TransportError`,
  `TimedOutError`, `UnansweredError`, `ConnectCodeError`, …), each said as before.
- **Ids as they are.** A stroke's, a highlight's and a character's id stay `author:counter`, as the page numbers its
  authors (read from its blocks), not 15's lasting ids (`<install>:<counter>`), though those are better: Kuraa has
  kept them in workspaces (marks kept as comments, 0251's links, 0252's linked notebooks' text), and changing them
  would show every mark kept as a new one.
- **Kuraa's one author** for all its copies (0252's `KURAA_AUTHOR`), as long as Kuraa's own writer writes (below).
  One author for several computers could, in principle, number two items alike when two computers edit one page while
  apart; the library's editor, an author for each install, would end that.
- **A page's units**: 229 to the inch on a Paper Pro, as 0181 measured against the owner's own marks. 15's types say
  227/72 units to the PDF point, *unverified on Paper Pro*; Kuraa's measure stands.

### Reading a page: its blocks, the typed text's order Kuraa's own

The readers move from 14's blocks to 15's (`stroke`, `highlight`, `group`, `rootText`, …; an id's counter a
`bigint`). One thing 15 does not give: **the typed text's characters in order, each with its id** (its `Page.text()`
gives the text, its `sequence()` only a layer's items). 0252's linked notebooks edit text by the ids characters had
when read, so Kuraa orders the text's items itself, by the CRDT's rule (each item after its left neighbour, before its
right, ties by id, as rmscene orders them), and **checks that order against the library's own text on every read**:
where they differ, the page's text is read but not edited, and says so. Ordering is small; the check keeps it honest.

### Writing a page: still Kuraa's own writer, on 15's blocks

At first this record had 0252's edits go through 15's page editor. Tried against the library's own cloud (a stroke, a
highlight and typed text written to the owner's recorded notebook), it is not ready for the owner's notes:

- **It numbers a page's new items from 2^48.** Its Lamport clock takes one more than the highest counter anywhere in
  the file, and on a page with typed text that is the text's end as an anchor names it (`0:281474976710655`, 2^48 − 1),
  which is no id. 0252 found the same trap and left that end out (`edit.ts`'s `largestCounter`). What the tablet makes
  of ids past its own end marker is not known.
- **It has never been tried on a tablet.** Its own notes on the CRDT (`docs/crdt.md` in its repository, §9, item 2):
  *No page with a stroke under our own author slot has been opened on a tablet or in the desktop app … This is the
  first thing to check before relying on page edits.* Kuraa's writer was, in three rounds on the owner's Paper Pro.
- **It writes as an author slot of its own choosing** (182, 187 here: from a hash of the install's UUID, so two
  installs rarely share one), and **leaves the document's `.content` without it**, by its reading of 355 real
  documents (each file's author table its own). 0252 named Kuraa in both, by the next number, as the tablet took it.

So `edit.ts` stays Kuraa's writer, moved onto 15's blocks (`blocks.BlocksPage`, read and written back byte for byte):
the same rules, tried on the tablet, the same tests. The page goes back to the cloud as the library's `Page` of those
blocks (`Page.fromBlocks`), with the document's other pages edited, in one write (`putManyPages`); Kuraa named among
the document's authors through its `.content` (`pageList().authors`); read again and written again where the cloud
changed meanwhile (`HashChangedError`); each page edited kept first on this computer, as before.

The library's editor is to be taken up once both are settled: its counters kept below the text's end (to report
upstream, with the owner's leave: Kuraa's spike and this one show it), and a page it wrote opened on a tablet.

## The build order

One branch, built in steps, merged once the owner has tried it on the tablet (it writes their notes).

1. *Written.* This record.
2. *Built.* **Reading on 15.** The dependency; the core loaded (`rmapi-js/lazy`, its `.wasm` copied into the desktop app's and
   the server's builds); pairing (`DeviceToken.register`) and sessions (a kept pairing read by `DeviceToken.parse`:
   pairings made with 14 must still be accepted); the listing by the library's `listItems` (its unreadable items left
   out, and logged); sending (`createDocument`), what was sent, marks, notebooks, the Devices view's library and
   pages, notifications of syncs (a `"reconnected"` one taken as a change too). The readers on 15's blocks, the typed
   text's order checked. The tests on `FakeCloud` (`test/cloud.ts` around it: one-time codes, the account's claims,
   requests left unanswered), seeded with the recorded pages; `test/fake-cloud.ts` removed. 14's
   `cloud.json`: what `loadCache` refuses is not read (listed from nothing), and written over. A request given up at its time limit comes from the
   library as a `TransportError` whose cause is a `TimeoutError`: said as the cloud not answering, not as unreachable.
3. *Built.* **Writing on 15.** `edit.ts` on 15's blocks, the page written as the library's `Page` of them, Kuraa named in the
   `.content` through the library's page list. Its tests kept.
4. *Tried* (2026-12-03). **Tried on the owner's tablet**, with their pairing: the pairing made with 14 still accepted; the library listed
   from nothing (against 0181's 20 s) and again; a PDF sent, its highlights and ink read; a notebook brought in; a stroke,
   a highlight and typed text written to a test page, and seen on the tablet.
   What it found, with the spike's pairing (made with 14, accepted as it was), on a library of 406 entries: listed from
   nothing in 29 s, slower than 14's own listing (about 20 s), once a computer; again in 0.9 s, and after a restart in
   1.6 s from the copy kept. A PDF sent and read back the same; the marks of two of the owner's PDFs and a notebook read
   as before. A stroke and words typed into Kuraa/Spike's write-test notebook ("One item (0277)"), a highlight and a
   stroke on its write-test PDF, each read back and seen on the tablet (*"all show"*), its other marks as they were.
   The highlight sat a little to the right of its words: the trial's rectangle was a test's, not measured; placed as the
   Devices view places one (the PDF's own text, dpi ÷ 72 from the page's top middle), the owner's own highlight on the
   page is matched within the tablet's margin (284, 520 against its 280, 511).
   **The first listing, looked into** (the owner asked, the same day). Not 15's: on the same network both versions list
   the 406 entries in about 20 s, by the same 819 reads (the root, each item's index, then each item's metadata), 32 at
   once, each about half a second whatever else is in flight. The first "what was sent" adds to that the `.content` of
   each document in the Kuraa folder, and then, one after another, the whole file of each PDF there whose origin is not
   yet known (0242): 26 s in all. And a read the cloud never answers, as one now and then does, held its round for the
   whole time limit, 60 s (a listing at 64 at once took 69 s once). So now: 96 reads at once (listing in 9 s; 128 little
   less, and less steady), a time limit of 15 s (it bounds only small reads and downloads, a download's restarting with
   each piece that arrives; uploads have none), and the origins read 8 at once. The first "what was sent" then took
   11.5 and 12.1 s.
5. *Merged* (2026-12-03). **Merged.** `spikes/remarkable/mwe` kept as the record of 14.4.3's limits; its drafts of issues not filed, since 15
   answers them.

## Not decided

- **The library's page editor**, once its counters keep below the text's end and a page it wrote has been opened on a
  tablet (above).

- **The offline `Library`**: whether a copy of the account kept here is worth it (the listing across restarts,
  changes as they come), measured once step 4 says how long a listing from nothing takes.
- **Phones**: whether a phone's host (Bare) runs the WebAssembly core, or Android takes `rmapi-kt`; for 0221.
- **Telling upstream** Kuraa's measure of a Paper Pro's units (229, against the 227 its types call unverified), with
  the owner's leave.
