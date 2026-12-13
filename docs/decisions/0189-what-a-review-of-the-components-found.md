---
status: done
area: process
---
# 0189 · What a review of the components found, and what changed

> Changes how two versions of `.kuraa/features.json` and `.kuraa/companions.json` are merged
> ([0025](0025-merging.md), [0082](0082-annotations.md)): `MERGE_VERSION` is now 6, so devices on an
> older kuraa leave merges they share to one of them (as any change to merging does). Changes what the
> client does with a feature's plugins, with no answer from the host, and with an answer that comes
> once another workspace is open ([0082](0082-annotations.md),
> [0091](0091-the-feature-runtime-commands-and-places.md)); what a feature's host half may move
> or write ([0082](0082-annotations.md)); which feature answers first where several could
> ([0126](0126-compile-joins-its-own-books.md), [0182](0182-links-between-documents.md)); and which keys
> a component may have ([0091](0091-the-feature-runtime-commands-and-places.md)).

**Status: built.** The owner asked for a review of the component architecture: whether it is
robust, what bugs there are, and what would make it easier for others to extend Kuraa. Three reviews
(the host's side of features, the client's, and the bundled components against their contracts)
found what follows. The eight worst were fixed first; then the rest of the bugs, each with a test.
What would make components easier for others to write is at the end, to be designed.

## Fixed

- **The files about features are merged as JSON.** Merged line by line, two devices turning on
  different features at once left a conflict in `.kuraa/features.json`. Its markers made it no
  longer JSON; the host read it as empty, so every feature went back to its default (those turned
  off came back, those turned on went), saying so only in its log; and the next change anyone made
  wrote the file anew with that one feature's entry, losing everyone else's. Now the core merges both
  files itself, before any type's merge (`featureFiles.ts`): `features.json` by feature and by
  setting, each value from the side that changed it, the first side's where both changed one
  differently (the sides are in the same order on every device, so every device makes the same
  merge); an entry missing is the feature as by default, an entry left empty dropped, as the host
  writes them. `companions.json` records every suffix either side records (suffixes are only ever
  added). A side that is not JSON is merged as lines, as before.
- **A file about features that is not JSON is never written over.** One merged outside the app (git
  in a terminal) can still hold markers. A running host keeps what it last read of it; turning a
  feature on or off, or changing its settings, is refused (409), saying the file is not valid JSON
  and is to be mended, so no one's choices are lost by it. A host started with it as it is takes each
  feature as by default, as before.
- **A feature's plugin that throws no longer breaks every document.** A feature's editor half is in
  every document, and its ProseMirror plugins went into the editor as they were: one whose state,
  decorations or view threw made every transaction throw, remote changes among them, so no document
  could be edited or synced. Each is now guarded (`guardPlugin.ts`): its first failure is said once,
  with whose plugin it is and where, and from then on it does nothing (its props say nothing, its
  state stays as it was, transactions pass, a node view it cannot make is drawn as its schema draws
  it); its view is still taken down. Its key stays its own, so its state is found as before. The
  document goes on without it until opened again. On a past version too.
- **A feature that fails to stop no longer keeps a document from closing.** Closing a document
  stopped the features' editors first, unguarded: one `destroy()` that threw left the room's
  connection open and the view in place, and the next document never opened. Each is now stopped on
  its own, guarded, and the rest of closing always happens. On a past version too.
- **No answer from the host is not "no features".** Asking the host how features stand, a failure
  was taken as an empty list: every feature stopped, navigation went (the layout is a feature), every
  open document was opened again, and so it stayed until something else asked. Now what is drawn
  stays as it is (or as assumed, until the host has first said), and the host is asked again after a
  second, then two, then four, up to thirty.
- **A feature moves only what no room holds, and nothing over anything.** `ctx.move` did not ask, as
  `write` does, whether either file was open in a room: the room wrote the file back where it was, so
  it was in both places. It now refuses (409) while either is open. Its test of something being there
  already read text only, so a picture or any file not in UTF-8 was written over; anything there at all
  is now refused.
- **A feature's write is checked again in its turn.** `ctx.write` asked whether the document was open
  in a room, and whether this person may write, before waiting its turn behind a merge or a commit; a
  room opened meanwhile seeded from the file as it was, and wrote those values back at its next save,
  over the feature's. Both `write` and `move` now check again once it is their turn.
- **A layout that cannot draw itself is none.** A layout whose `mount` threw left an empty column and
  no menu (the core's menu is drawn only where no layout gives navigation, by what the layout says, not
  by whether it drew): only ⌥⌘, still worked. It is now taken as no layout, the core's menu in its
  place.
- **A feature's context belongs to the workspace open now.** A feature has one context for as long as
  the page is open (0091: what is drawn stays drawn), so nothing told it which workspace an answer was
  for: one asked of a workspace could come once another was open, and be taken as that one's (Links
  looked one workspace's links up in another's ids). An answer to a feature's request, its people, or
  any of the host's services that comes once another workspace is open is now refused
  (`WorkspaceChanged`), never given as the open one's. What an `activate` subscribes to through its
  context (messages, files, contributions, the page alone, the host's services' `on…`) is undone with
  it, after its own stop, whether or not the feature undid it, so none outlives the workspace. An
  `activate` that throws is not run again at every change, only once the feature has gone out of use
  and come back. A context of its own for each workspace was not made: the layout, drawn once, holds
  the context it was drawn with, and would have to be drawn again at every change of workspace.

## Then the rest

- **Where the first feature to answer has it, it is the first listed.** Compiling a folder, a new
  document's header fields and a render's links asked the features in the order they were opened,
  which changes as one is turned off and on again (to the end); a folder's text and contributions
  asked them in the order they are listed. All now ask in the order listed, the same on every device.
- **A host half's `open()` that answers later, or fails.** `open()` gives a feature's session at once.
  One written `async` gave a promise, taken as a session with nothing in it: no routes, never closed,
  nothing said. Its session is now taken once it comes (closed at once if the feature was turned off
  meanwhile), and the log says `open()` should answer at once. One that threw kept being told every
  event it had listened to before it failed; it is now told nothing. A `newDocument` that answers
  later gives no fields, saying so, rather than nothing said.
- **A feature's names never reach another's files, or the core's.** A name a feature writes wherever
  it is (`_quarto.yml`, 0088) may have `*`: `*.json` matched `.kuraa/features.json` and another
  feature's companions. `.kuraa/features.json`, `.kuraa/companions.json`, a folder's `.kuraa-order`
  and whatever is kept beside a document by any feature are now never a feature's own, whatever it
  declares.
- **Features are read again one refresh at a time.** Two at once (one after a change, one from
  watching the file) could each tell a feature of its settings, or an older reading land after a
  newer one. A feature turned off and on at once was opened again while its old session was still
  closing, two sessions of it at once; it is now opened once it has closed. Nothing is opened again
  once the host has closed its features. A host that does not watch its files (a server) now reads
  them again when the branch checked out changes, or a git operation ends.
- **Each feature its own copy of what it is told.** An event's payload was one object, given to each
  feature in turn: one that sorted `paths` changed them for those after it.
- **The host's closing never waits on one feature.** Each is waited for ten seconds at most, saying so.
- **A client half written for another version is said to be.** One whose `apiVersion` is not the
  client's was passed over without a word, its switch in Settings disabled as if it were off. Settings
  › Components now says, in its row, which version it was written for and that it is not used, and the
  console says so once.
- **Keys a component is never given.** Commands' keys go to the first component listed to claim them;
  only the app's own and those editor modules list were kept from them. Now too the desktop app's
  menu's (⌘N, ⌘O, ⌘R, ⌘0, ⌘=, ⌘−, ⌘W, ⌘Q) and the browser's and editing's (⌘T, ⌘L, ⌘A, ⌘C, ⌘X, ⌘V),
  said in the console as the app's or the browser's. The desktop app's developer tools (⌥⌘J) are not
  kept: the menu has them first, and the example feature's Marks panel has them in a browser. Keys a
  format binds without listing them are still not known.
- **Links checks a new document's id once it knows them all.** A document made with an id of its own
  (a copy, an import) keeps it unless another document has it; as the host started, before Links had
  read every document, it could not know, and a copy kept its original's id. One made then is now
  looked at once every document has been read, and given an id of its own if another has its id.

Not changed: Sets reads the whole history for each request that shows a column made from it, and
Words each day's: a cache of what it has worked out (their store) would serve, where it is slow.

What would make components easier for others to write (0091's open questions, and more): features
loaded at run time, as run components are (`--component`), their client halves served by the host
and imported by the page with its own ProseMirror and Yjs (an import map); the contracts built and
published, with versions of `major.minor` that a component states it needs, in place of members
"absent in a core from before it"; what serves one component taken out of the core's contract
(`CoreHost.references`, `CoreHost.devices`, a fixed list of render formats; Sync, ReferenceSource and
Device in the run contract) into services components provide and declare they use; one manifest and
one check for every kind of component; ids with a publisher's prefix; a context for each workspace,
whose subscriptions the core undoes; `uses` extended to the rest of what a feature is given; and a
kit for testing a component without the repository.
