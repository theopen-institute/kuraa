---
status: done
area: components
---
# 0423 · The editor a component of its own, its contract apart

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0627](0627-the-session-engine-neutral.md) and [0907](0907-part-of-a-document-replaced-and-replies-streamed.md).
<!-- /made -->

**Status: decided (2026-12-06); built (the room the core's, the editor's other services, the shell's document tab and the open document, the code moved into `packages/text-editor`, and the editor sealed: below, "Step 1, as built" to "Step 5, as built").** The owner took every recommendation (the questions at the end), with
one caveat on the third: *keep the possibility of other editors open*. So "the editor" is ProseMirror's text editor;
another engine is another kind of document surface, with its own name and points, in the same slot (Q7); and what
every editor would share is engine-neutral at its base: the room (§4) and the open document's common reads (§3). Built
after 0424, in the steps below, from the room.

It builds [0418](0418-the-core-the-shell-and-surfaces.md) §3 and §7, the third of its "What follows" (the editor's code
moved out of the client into a component of its own, behind the points it already offers), on
[0417](0417-feature-5-shell-and-surfaces.md)'s contract, which named the editor's points and left its code in the
client. It does for the editor what 0424 does for the sidebar (`sidebar.views` becomes the shell's
`shell.views`, the sidebar a plain navigation surface, sealed by a test that bundles it as a third party would). It
revises:

- 0417 §1 and its reading "After the build, …": `editor.footer`, `shown.places` and `shown.view` leave
  `@kuraa-writer/editor/contract`, and the editor's points leave feature-kit's table;
- [0148](0148-a-folder-as-one-text.md) and [0177](0177-reference-libraries.md): `editor.embed` becomes the
  editor component's service.

It decides no member of the editor's own contract beyond what is said here; the steps that build it do.

The owner, 6 December, deciding that the sidebar becomes a clean, separated unit reaching the app only through hooks:

> "We will then do the same for the editor, defining the contract and the component separately, encapsulated with
> contact only via points."

## Step 1, as built

Step 1 reads §4's `kuraa.rooms` and "How it would be built" so:

- **`kuraa.rooms` 1.0 is feature-kit's** (`rooms.ts`, exported from `/client`: `KURAA_ROOMS`, `RoomsService`, `Room`,
  `RoomStanding`, `RoomPeer`, `ProseMirrorRoom`, each `@since kuraa.rooms 1.0`), a point in `POINTS`, a page service
  asked for by name (`ctx.service('kuraa.rooms')`, typed by its overload). The page gives it only where the manifest
  names it in `uses`, and its `open` only where `may` says **`workspace.live`** (`@may workspace.live`, so `check` and
  `may-lists.ts` read it from the code). The entry is in the manifest's schema (and its JSON Schema), Settings' words
  ("open documents live, with every component’s part in them"), the wiki's table and the fakes' `EVERY_MAY`. `check`
  tells a manifest naming it whose code never asks for it, as it does the host's services by name. The fakes have
  `fakeRooms` (rooms in memory, ready at once, their standing, states and files as the test says, replaced or gone when
  it says, ProseMirror's adapter a plain one with no Yjs), given by `fakePageContext({ rooms })` and refused there
  without `workspace.live`.
- **The base, as built**: `open(path, { draft })`; `ready` (the host's content, or this page's cache of it, with what
  was typed and never reached the host carried in); `standing()` and `onStanding` (the connection, who is here, edits
  not sent, written, the last commit, saving paused or failing); `state(feature)` and `onSeeded`; `fileText()`;
  `companions(suffix)`; `onReplaced`; **`onGone`**; `close()`. ProseMirror's adapter is `room.prosemirror({ schema })`:
  `plugins()`, `undo`, `redo`, `isRemote(tr)`, `snapshot()`, the session's own objects, so a keystroke goes through
  the same plugins as before, with no copy of the document and no transaction more. Yjs and y-prosemirror stay the
  session's; the client's core imports its `connectRoom`, the editor no longer does.
- **The core's registry** (`packages/client/src/rooms.ts`, `useRooms`, made by `App.vue`): connecting (the token, the
  person's name and colour, kept up to date, the browser's cache), every room's status (`RoomStatus`, what was
  `EditorStatus`), the room's messages, carrying, the runner (below) and *Try again*. Each room is **held by a pane**
  (its group: the service an editor of a pane is given is made for that pane) **or by none** (an editor inside a
  component's view, a page part). The shell reads a pane's standing from it (`panes.ts`' `status`, the offline and
  saving banners, the ⋯ menu's *Saved*, the connection's sign, edits not sent told to the shell, the document's own
  note), and the core handles a pane's room's word about the workspace: a commit (History told), files changed (the
  list asked again), tools changed, a component's message, an outside conflict (its copy shown in that pane), the file
  gone (its tabs follow). A room held by none tells only its own (`onGone`, `onReplaced`), as only the panes' editors
  were listened to before.
- **Carrying (0136) is the core's.** What was typed in a room the host never had is kept by the path of the file whose
  room next opens, a list taken whole as it opens and merged in as before (`carry.ts`): a room replaced (another
  device's, or started again) carries into the same path, and its editor opens again where the person was; a room whose
  file went elsewhere (`gone`) hands what it holds to the path where it went **as it is closed**, so it holds what was
  typed up to then; a file opened elsewhere first lets go of what waited for another (as `select` did). Two panes'
  rooms of one document replaced together each carry theirs, both merged into the new room; one replaced while nothing
  reopens it keeps its edits for the next open, where before they were lost. A branch switched still keeps the old
  room. The person's access code changed replaces every room the same way (the editor no longer watches the token).
- **`Editor.vue` opens its room through the service**, given it as a page part's context would give it (`rooms`, made
  for it by the client), binds its view with the adapter, and opens the document again on `onReplaced`. Its events
  `status`, `committed`, `gone`, `carry`, `carryTaken`, `filesChanged`, `toolsChanged`, `outsideConflict` and
  `featureMessage` went, with its props `run` and `carried` and its exposed `savePaused` and `reconnect`; the panes'
  handlers for them, `App.vue`'s `carriedEdits`, `carry`, `carryTaken` and `setStatus`, and `renames.ts`' carried edits
  went too. Versions read whether saving is paused from the room's standing; *Try again* reconnects the active pane's
  room.

Where the code said otherwise than §4, it was built so:

- **Awareness in source positions is not given.** The session's awareness says who is here (name, colour), and the
  others' cursors are y-prosemirror's, kept as Yjs positions that only its binding turns into places in a document. The
  base gives who is here (`peers`, its own other editors marked `self`); the cursors stay the adapter's plugins'.
  Positions in the source text wait for a reader that wants them (another engine's surface), and the mapping the
  session would make for it.
- **`onGone` is the base's**, which §4 does not list: an editor inside a component's view tells its component that its
  file went elsewhere (`EmbedOptions.onGone`), and only the room knows it. The client's embedded editor wraps the
  service to say so.
- **`mayChange()` and `onMayChange` are not built.** Who may change a document is still asked by the app for each pane
  (`paneAccess.ts`) and by the embedded editor for itself, and given to the editor as `readOnly`. It moves with step 2
  or with step 3's frame.
- **A component's state keeps ProseMirror's positions.** `FeatureState` names nothing of ProseMirror, but its anchors
  are made at and read back as positions of the live document (0082), as they were.
- **The runner is made by the core with the room**, which hears the room's run messages now, and is given to the
  editor by the client (`runnerOf(room)`, an `Editor` prop beside `rooms`) until `kuraa.code` 1.1 gives it (step 2). The
  room's status carries it, as the editor's status did, for the ⋯ menu's code session; what the host runs is told to
  it by the core, and the editor's `run` prop went.
- **The core finds the document's type itself** (`typeAt`, as the panes do): carrying and a component's state read the
  document as its type does, and `open` takes only the path and whether it is a draft.
- **An editor module's notes** (`notify` in its context) went into the room's status before; they are the page's now,
  as a page part's `notify(text, kind, { document: true })` (`Editor`'s `notify` prop, made by the client). An embedded
  editor gives none, as nobody heard its status before.

What is left for step 2: the editor's other services (`kuraa.formats`, `kuraa.blocks`, `kuraa.code` 1.1 with the runner
behind it, `ctx.files.of` in place of `api` and `settings` for its files and drawings, `overEditor`, `openLink`,
`editorCommands`, `ctx.provider`), and who may change a document as the room's.

## Step 2, as built

Step 2 reads §4's other services and "How it would be built" so:

- **The editor has a page part's context** (`PageContext`, its one prop `ctx` in place of eleven), made for it by the
  client until it is a component (step 4): featureHost's `editorContext({ rooms, notify })` makes it with the page's own
  `pageContext`, from the editor's manifest as its component will say it (`editorPart.ts`: `uses` `kuraa.rooms`,
  `kuraa.formats`, `kuraa.blocks`, `kuraa.code` and `platform.spelling`; `provides` `editor.plugins`,
  `editor.overTitle` and `editor.underTitle`; `may` `workspace.live` and `notify`). So every member is gated as a part's
  is: a service its manifest does not name throws, a room opens only with `workspace.live`. It reads its own points
  as a part reads the points it provides (`ctx.contributions`, each contribution guarded, by its feature's id;
  `onContributions` as the features in use change), where it was given the features themselves. Which features
  contribute is as the client read it before (`pointsInUse.ts`' `refusal`): one whose manifest the host has not said
  contributes too, where a part's points are read only from features whose manifests name them (the browser specs'
  features have none). So: `roomFeatures.ts`,
  `UnderTitle.vue` and `OverTitle.vue` take contributions now. `App.vue` makes one context for each pane (the same each
  time, so its document opens once; another once the host is asked another way, its access code changed, so the
  document opens afresh as when the editor watched the host itself), and `embedEditor.ts` one for each embedded editor
  (its rooms wrapped to say the file went elsewhere, its notes unsaid).
- **`kuraa.formats` 1.0** (feature-kit's `formats.ts`, from `/client`: `KURAA_FORMATS`, `FormatsService`):
  `editor(type)`, a type's editor module, none where this person turned it off; `languages()`, the languages formats
  give to highlight in (the first format's where two give one name); `onChange`. The client's `useFormats` makes it
  (`service`). The editor sets the languages for its code blocks and Source view itself (`setFormatLanguages`), so
  `formats.ts` no longer reaches `languages.ts`.
- **`kuraa.blocks` 1.0** (`KURAA_BLOCKS`, `BlocksService`, `BlockClaim`, `BlockDrawn`): `claims(info, engineRuns?)`,
  `draw(claim, text, width)`, `keep(claim, text)` and `onChange`, made by `blockDrawings.ts`' `blocksService(send)`,
  where the registry, the check (`@kuraa-writer/drawing-check`) and the drawing kept at the host stay. The node view
  that draws a block is the editor's (`nodeviews.ts`, with `drawingElement`). A read-only document (a past version,
  the preview while a room connects, a component's text editor) is given the service too, so its blocks are drawn as
  before.
- **`kuraa.code` 1.1**: `runner(room)`, a document's runner (`DocumentRunner`: `setChunks`, `indexAt`, `canRun`,
  `unavailable`, `stands`, `run`, `runFirst`, `interrupt`, `clear`, `onChange`, `drawer`, `onDrawer`), each member
  `@since kuraa.code 1.1`, with `CodeChunkFound` and `CodeChunkDrawer`. The core's `ChunkRunner` stays behind it
  (`runs.ts`' `documentRunner`, one adapter for each runner, kept). Finding the chunks is the editor's (`chunks.ts`:
  `collectChunks`, `chunkOf`, by the type's hints), and the runner hashes what it is given, so a chunk found carries no
  hash. The run keys and controls are drawn through the component that draws chunks (`drawer()`, code.ts'
  `chunkDrawer`), as before. The `runnerOf` prop went.
- **`platform.spelling`, asked**: named in the editor's `uses`, asked through `ctx.platform('spelling')` as a suggestion
  is wanted, where the `spelling` prop gave it.
- **On the page's base context**: `ctx.files.of(path)` (`DocumentFiles`: editor-kit's `WorkspaceFiles` and `close`,
  today's `workspaceFiles.ts`, the host asked as it is when asked, images kept beside the document as this person, let
  go of with the part); `ctx.window.overEditor(element, view)`; `ctx.window.openLink(href, from)` (the `openLink`
  slot's provider, else the core's, App.vue's `openLink`); `ctx.window.editorCommands()` and
  `onEditorCommandsChange` (`EditorCommand`: feature, id, label, keys); `ctx.provider(slot)` (any slot but
  `themeEditor`, as the page's own reads it). The tracked context stops a part's layers, its files and its listeners
  with it. The props `api`, `settings`, `rooms`, `runnerOf`, `notify`, `formatEditor`, `features`, `citing`,
  `featureCommands`, `featureItems` and `spelling` went, and the events `openLink` and `openFile`.
- **The fakes and the checks**: `fakeFormats`, `fakeBlocks` and `fakeCode` (a fake runner for each room, its runs
  recorded, how a chunk stands as the test says), given by `fakePageContext({ services })`; `fakePageContext` has
  `files.of` (`texts`, images kept recorded), `overEditor` (`layers`), `openLink` (`links`), `editorCommands`
  (`setEditorCommands`) and `providers`. `check` tells a manifest naming `kuraa.formats` or `kuraa.blocks` whose code
  never asks for it, as it does `kuraa.rooms`. Neither needs a `may` entry: what they give is the page's to read.

Where the code said otherwise than §4, it was built so:

- **The runner is the room's, not the path's**: `runner(room)`, not `open(path)`. The core makes a runner with the
  room (step 1) and hears its run messages there; two panes' rooms of one document have one each, as before. Its
  `state(pos)` is `stands(pos, found?)`: the chunk found now, asked only where it is not among those last set (one just
  typed). `session()` is unchanged.
- **A block is claimed by its info string**, not its language: a chunk written ```` ```{mermaid} ```` is drawn only
  where no engine here runs that language (`engineRuns`), which the runner knows. `draw` takes the claim and a width;
  the theme is the page's, as the person sees it, and the service draws again on `onChange`. Keeping a render's
  drawing is its own member (`keep`), as a draft has no file to keep it beside, and the editor keeps none for one.
- **The additions joined `kuraa.page` 5.0**, not 5.1: no release has carried `kuraa.page`, so by 0426 §2 they are 5.0's,
  with no `@since`.
- **`editorCommands()` gives every `editor` command**, with its keys where it has some: a component's selection menu
  names its commands (`{ command }`), keys or none, and the editor now resolves and runs them itself, in its own
  document (an embedded one too), where `fh.menuItems` ran them in the open document.
- **A file a format opens from an embedded editor opens** (`ctx.files.open`): nobody listened for its `openFile` before.
- **A feature's state is listened for whenever the room keeps none for it**, where before only for a feature with an
  identity for you (`status.me`): the editor no longer has the other features' standing, and the listener asks the
  room again before it opens anything.
- **`mayChange()` and `onMayChange` are still not built.** Who may change a document is asked for each pane by the
  app (`paneAccess.ts`) and by the embedded editor for itself (`api.access`, every 10 s, a minute while the battery is
  saved), and given as `readOnly`. Moving it into the room means the room asking the host, its rules followed from
  other devices, and the panes' banners reading it from there; that is the frame's (step 3), which takes `readOnly`
  with the rest the pane gives.

What the editor still reaches outside its context, and why:

- **The props the pane gives** (`readOnly`, `featuresKnown`, `place`, `tab`, `active`, `formatBar`, `focusText`,
  `jumpToConflict`, `draft`, `showSource`, `embedded`), **its events** (`title`, `icon`, `conflicts`, `place`,
  `jumped`, `textFocused`) and **what it exposes** (`view`, `command`, `featureState`, its document's actions): step 3's
  `DocumentTabFrame` and `OpenDocument`.
- **The page's one stack of modals** (`focus.ts`: `dialogOpen` in `Editor.vue` and `heldKeys.ts`, `openModal` in
  `ask.ts` for a read-only document's questions and in `ModalDialog.vue` for the icon picker over the title): no
  context member says a dialog is open; `ctx.window.dialog` would take the picker in step 4.
- **Its words** (`strings.ts`' `S`, which reads `keys.ts`) and the run keys' names (`APP_KEYS` in `nodeviews.ts`):
  step 5's "its look and words its own".
- **Smart punctuation** (`smartPunctuation.ts`), kept in this browser (`browserStorage`), not in the person's
  settings that `ctx.you` gives.
- **The client's shared pieces it draws with**: `ErrorBanner.vue`, `FeatureMount.vue` (a component's element under or
  over the title), `IconPicker.vue`, `randomIcon.ts`. They go to feature-ui or with it in step 4.
- **The kernel's functions** (`documentIcon`, `sourceMapOf`, the type's own parse and serialize): what every editor
  reads of a document type, to come through editor-kit in step 4.
- **Its own modules**, which move with it: `editing.ts`, `nodeviews.ts`, `chunks.ts`, `lines.ts`, `languages.ts`,
  `SourceEditor.ts`, `docActions.ts`, `docLanguage.ts`, `heldKeys.ts`, `readOnly.ts`, `roomFeatures.ts`,
  `guardPlugin.ts`, `margin.ts`, `blocks.ts`, `placeholder.ts`, `FormatBar.vue`, `ReadOnlyDoc.vue`, `UnderTitle.vue`,
  `OverTitle.vue`.
- **Its neighbours outside `Editor.vue`**: `EmbeddedEditor.vue` asks the host who may change its document itself
  (above) and reads the budget with `useBudget`; `textEditor.ts` (0177's text editor) and `PastVersion.vue` are given
  a format's editor module and the blocks by the app, not a context. They become the component's with `editor.embed`
  in step 4.

Nothing on the hot path changed: the view's plugins are the same (the room's adapter, the format's, the features'
guarded), a chunk's hash is made once for each find as before (by the runner now), the runner's adapter is made once
for each runner, and what the context gives is read as a document opens, not as it is typed in.

What is left for step 3: the shell's side (§3), with the pane's props, events and exposed members, and who may change
a document as the room's (`mayChange`), its banners the frame's.

## Step 3, as built

Step 3 reads §2 and §3 so:

- **`shell.tabs` takes `shows: 'document'`** (`DocumentTab`: `id`, `label`, `opens?(type)`, `mount(element, frame)`,
  with `Reveal`, `DocumentTabFrame` and `OpenDocument`, in feature-kit's `shell.ts`, each `@since shell.tabs 1.0`).
  The client's `documentTabs.ts` is the shell's side: each pane's document drawn by the first surface that opens its
  type, Kuraa's own editor first (`editorTab.ts`, the built-in contribution, `EDITOR_PART`'s id, which now `requires`
  `shell.tabs`), then components' (`pointsInUse.ts`' `tabsOf` reads `documents`); `PaneGroup.vue` draws it in a
  `FeatureMount`, its mount kept for each pane and document so that it is drawn once, and drawn afresh where the
  editor was opened afresh before (another host, another type object: `documentKey`).
- **The frame** (`DocumentTabFrame`), in place of `Editor.vue`'s props and events: `path`, `type`, `tab`, `draft()`;
  `place()` and `keep(place)` (JSON the surface's own: `tabPlaces.ts` keeps `Json`, its `Place` gone, the focus left
  out of a pane not worked in); `active()`, `source()` and `formatBar()` with one `onChange` (the pane worked in, its
  Source view, the formatting bar, as the person has it); `known`, a promise kept once the host has said which
  components are in use (in place of `featuresKnown`; 0341's wait stays the editor's, with its time limit);
  `opened(document | null)`; `said({ title, icon, conflicts })`; `top()` and `foot()` (`.format-bar-place` and
  `.pane-body`, found by the shell, no longer by the editor).
- **What the core asks before the document is open is held by the shell** (`reveal(path, at)`): a search match, a
  range of its text, its first conflict, the cursor at the start of its text, given to the active pane's document of
  that path once its surface says `opened`, or at once where it is open. A match or range asked of another document
  is dropped as a new one is asked (as `openAtText` and `openMatch` did); the start of the text only while the focus
  is still where it was asked. The props `jumpToConflict` and `focusText`, and the events `jumped` and `textFocused`,
  went, and so did App.vue's `conflictJump`, `textFocus` handling of them and the `nextTick` before a range.
- **The open document** (`OpenDocument`), which the editor gives back: `path`, `type`, `selection()` (in its source
  text's positions, through the type's source map, as `selectionText` reads it), `view()` (ProseMirror's, while it is
  ready), `source()`, `header()`, `state(feature)`, `onChange` (edited, the selection moved, a state or the Source view
  changed, the view made again; called from the same `dispatchTransaction`, no transaction added), `reveal(at)`,
  `command(name)`, `run(feature, id)`, `text()`, `replaceText(text)`, `focus()`, `place()`. One object for each opening,
  `markRaw`, made once. `defineExpose` went: `App.vue`, `PaneGroup.vue`, `versions.ts`, `appCommands.ts`, featureHost
  (the surfaces' document, the ⋯ menu and its foot), Document settings (`documentView`), the page alone and the core's
  commands read it (`docs.of(group)`, `activeDoc`), as `useDocumentTabs` keeps it for each pane.
- **Its readers read it**: `SurfaceDocument` and `DocumentMenuContext` gained `opened()` (none while a past version is
  shown in its place); `FeaturePanel.vue` takes `open: () => OpenDocument | null` where it took `view`, `state` and
  `headerSpec`, and a surface's `view()` and `header()` come from it; the client's `PanelFrame` has `open()`. The
  readers in the components (the outline, words, read aloud, the inspector, find, comments) keep `view()` as they read
  it now: moving each to the common reads is theirs, as 0426 seals each (the editor's readers after step 3).
- **Who may change a document is its room's** (`Room.mayChange()`, `onMayChange(fn)`, `kuraa.rooms` 1.0, unreleased):
  a pane's room reads the pane's access (`paneAccess.ts`, which still draws the access bar: `RoomsContext.paneMayChange`,
  followed while the pane shows that document); a room held by no pane (an embedded editor's, a component's) asks the
  host itself (`api.access`, now and every 10 s, a minute while the battery is saved: what `EmbeddedEditor.vue` did),
  writable until it knows where nothing is shared. The editor reads `readOnly` from its room and opens its features
  again, told anew, as it changes (`mayChanged`, where it watched the prop).
- **The embedded editor is the same editor** (`embedEditor.ts` renders `Editor.vue` with a frame made for it: no tab,
  no place, never active, no Source view or formatting bar, its foot the pane's, `embedded: true`); `EmbeddedEditor.vue`
  went, and with it its own access polling and `useBudget`.
- **A modal open is the page context's**: `ctx.window.modalOpen()` (`kuraa.page` 5.0, unreleased: by 0426 §2 no
  `@since`), `focus.ts`' `dialogOpen` behind it. `Editor.vue` asks it before it gives the focus back as a document
  opens, and `heldKeys.ts`' `holdTyping` is given it. `openModal` (`ask.ts` for a read-only document's questions,
  `ModalDialog.vue` for the icon picker) stays the client's until step 4, as said.
- **The fakes and the checks**: `fakeDocumentTabFrame` (the pane's state as the test says, `set`, `know`; what is kept,
  said and given back recorded) and `fakeOpenDocument` (its reads as the test says, `change`; what is revealed,
  commanded, run, replaced and focused recorded); `fakeRooms` takes `mayChange` by path and `setMayChange`;
  `fakeSurfaceDocument` takes `opened`; `fakeFooterDocument` is a `DocumentMenuContext` too; `fakePageContext` takes
  `modalOpen` and `setModalOpen`. `check` needed nothing new: the new members carry `@since` or join unreleased
  points, none says a `may` (who may change a document is the page's to read), and `may-lists` and the schemas are
  unchanged.

Where the code said otherwise than §3, it was built so:

- **`shell.tabs` stays 1.0**, not 1.1: no release has carried it (0426 §2), so `shows: 'document'` is 1.0's.
- **The frame says more than the table**: `source()` and `formatBar()` (the pane's Source view and the formatting bar
  are the pane's, shown by its menu), `known` (the host's word on the components in use), and one `onChange` in place
  of `onActive`. It has no `readOnly`: the room says it (above), so a component's surface reads it where the editor
  does.
- **`OpenDocument` has `place()`**, where the person is now: the shell asks it as a file is renamed (`keepPlaces`), as
  a renamed document's editor is a new one, opened where its tab says.
- **`OpenDocument` has no `showVersion`**: a past version is still the pane's (`PastVersion.vue`, `versions.ts`'
  `showVersion`), drawn in the document's place, not by its surface; `SurfaceDocument.showVersion` goes through
  `versions.ts` as before.
- **`embedded` is still a prop** of `Editor.vue`, beside `ctx` and `frame`: an embedded editor is no tab, and what
  it leaves out (the title's bands, the formatting bar's place) is the editor's own business, until `editor.embed`
  is the component's (step 4).
- **The over layer (the Outline) is the shell's**, drawn by `PaneGroup.vue` in `.document-surface` over the mount,
  where the editor's `#over` slot drew it; shown while the active pane's document has a view, out of the Source view
  and for a type with no layout of its own, as before.
- **Not in this step**: `shell.menus`' `documentFoot` (`editor.footer` stays), `shown.places` and `shown.view` to
  feature-kit, and the core's last imports of `@kuraa-writer/editor/contract`: the contracts' move is 0426's H3,
  built apart. Without an editor in use a document's tab is empty: the editor cannot be switched off yet, and the
  slot's choice in Settings waits for a second surface (§2, step 4).

What the editor still reaches outside its context and its frame: its words, smart punctuation, the client's shared
pieces, the kernel's functions and its own modules, as step 2 says; `openModal` for its two dialogs; and
`PastVersion.vue` and `textEditor.ts`, given a format's editor module by the app. The pane's props, events and
exposed members are gone.

Nothing on the hot path changed: a keystroke's transaction is dispatched as before; `onChange`'s listeners are told
from the same `dispatchTransaction` (the shell's one bumps a counter its panels read), and no state is read for them
until a reader asks.

What is left for step 4: the code moves (`packages/text-editor`, its tab contributed by its `definePage` part, its
context and frame no longer made by the client), `editor.embed` the component's (with `PastVersion.vue` and
`textEditor.ts`), `openModal` through `ctx.window.dialog`, a document's tab without an editor in use, and the choice
of the surface that opens a document (the slot) once there is a second.

## Step 4, as built

Step 4 reads §1, §2, §5 and §7 so:

- **`packages/text-editor` is the editor** (`@kuraa-writer/text-editor`, its feature `editor`, `onByDefault`), a
  component as any other, `"unsealed": "0426"` until step 5. Its page part (`client.ts`, `definePage('editor', …,
  { navigation: true })`) is started before the host has said, as navigation's is; the option keeps its name, as one
  that says "started early" would rename the sidebar's and the views' too for no gain. It contributes its document tab
  (`shell.tabs`, `shows: 'document'`, `mount` drawing `Editor.vue` with the part's context and the tab's frame, and
  `version`, below) and offers `editor.embed` (`embed.ts`: `document` and `text`, as its `services`). It reads its own
  points itself (`ctx.contributions`), past versions among them (`pastFeatures.ts`: the client's `pastEditors` moved
  in, each plugin guarded). Its manifest `requires` `kuraa.page` and `shell.tabs`, `uses` `kuraa.rooms`,
  `kuraa.formats` 1.1, `kuraa.blocks`, `kuraa.code` 1.1 and `platform.spelling`, `provides` `editor.plugins`,
  `editor.overTitle`, `editor.underTitle` and `editor.embed`, and `may` `workspace.live` and `notify`. Some 30 files
  moved with it (`Editor.vue` and its modules as step 2 lists them, with `docHeader.ts`, `IconPicker.vue`,
  `randomIcon.ts`, `compare.ts`, `PastVersion.vue`, `ReadOnlyCode.vue`, `textEditor.ts` and the editor's half of
  `docActions.ts`); `editorPart.ts`, `editorTab.ts` and `embedEditor.ts` went (the last two are `client.ts` and
  `embed.ts` now). It is Kuraa's first in `@kuraa-writer/features` (`standardFeatureClients`, `standardManifests`).
- **The contract keeps its name**, `@kuraa-writer/editor/contract`: the components that read it (the seals of 0426's
  batch 2 among them) change no import of a token. It gained the editor's own points' versions (`POINTS`:
  `editor.plugins`, `editor.overTitle`, `editor.underTitle`, `editor.embed`, each 1.0), and from feature-kit the
  embed's types (`EmbeddedEditor`, `EmbedOptions`, `TextEditorOptions`, `TextEditorHandle`, `@since editor.embed
  1.0`) and the plugins' `MarginItem` and `FeatureAtCursor` (`@since editor.plugins 1.0`), as §1 says: annotations,
  coding, comments, the inspector, the Library and one text import those types from it now.
- **The editor's points left feature-kit's `POINTS`**, as §1 says; `editor.footer`, `shown.places` and `shown.view`
  stay there, the core's, as step 3 left them (their move to `shell.menus`' `documentFoot` and to feature-kit is
  0426's H3, as is the core's last import of the contract for them: `editor` stays in the lint's
  `CORE_USES_CONTRACT`). The host takes `editor.` points as a component's (`manifest-schema.ts`: a manifest may provide
  them where it is the editor's, and may not provide what the core offers; `features.ts`' `isCorePoint` is what the
  core offers, the rest by prefix), so a component that requires `editor.plugins` requires the editor's feature, and
  is off without it. `component-test` reads their versions from the contract's `POINTS` (a peer of it now).
- **The client no longer makes the editor's context or its frame.** featureHost's `editorContext`, `pastEditors`,
  `mountEditor` and `mountTextEditor`, the page context's `editor.embed` case, App.vue's built-in tab and its
  per-pane contexts are gone; `editor.embed` is the editor part's service, reached as any part's. A pane's document is
  drawn by the surfaces in use alone (`fh.documentTabs`), and its key names the surface, so an editor that comes after
  the pane was drawn draws it.
- **Before the host has said, the editor has its manifest.** A part started early was given a status with no points,
  so every service it asked for threw. The shell now passes the page Kuraa's own manifests (`mountApp`'s `manifests`,
  `@kuraa-writer/features/manifests`; featureHost's `manifests`), and a part started early has its manifest's points
  (its services, its own points' contributions) until the host says; a document's tab comes from the parts started
  (`startable`), not only those in use, until then. So a document restored over a reload is drawn at once, and still
  opened with its features once the host has said (0341's wait, the editor's).
- **A room held by its tab's pane**: `kuraa.rooms`' `open(path, { tab })` (1.0, unreleased, so no `@since`), the
  document tab the editor is drawn in; the core holds the room by that tab's pane (its standing, access, edits on
  their way, as the pane's bars show them), and by none without one (an embedded editor's). And `opens(path)`:
  whether a document's room opens now, the workspace listing its file, so that `editor.embed`'s `document` refuses a
  file just made until it is listed, as the client's did (the inspector's notes try again), where `files.typeOf`
  would say a type by the name alone.
- **Past versions are the editor's** (§5's "read-only views stay the editor's"): `DocumentTab.version(element,
  version)` (`shell.tabs` 1.0), given a `DocumentVersionFrame`: the version's text and commit
  (`DocumentVersionCommit`) or the outside edit's copy, compared at once or not, the document's text now, whether it
  may be restored, the companions kept beside it then, and `back()` and `restore()`, the shell's (versions are still
  fetched and restored by `versions.ts`). `PaneGroup.vue` draws it in the document's place.
- **`kuraa.formats` 1.1 gained `type(id)`**, a document type by its id, for `editor.embed`'s `text` (which was given
  the app's registry).
- **`OpenDocument.header()` gives format-kit's `OpenDocumentHeader`** (with the block's `text` and `write`), so
  Document settings draws a format's header form against the open document's header as its surface gives it, not
  `openHeader` over the view (which moved with the editor).
- **No modal of the client's**: the icon picker is a dialog of the window's (`ctx.window.dialog`, its box the
  `.modal.icon-picker`); a format's questions in a read-only document are the window's `ask` and `confirm`
  (`questionsOf(ctx.window)`), where `ask.ts` gave them.
- **A document's tab with no editor in use** says so (`NoDocumentSurface.vue`: "No editor in use opens … documents
  here", *Open elsewhere*, and *Choose an editor in Settings*, which opens Settings › Components at the editor), as
  does a past version with no surface to draw it; said only once the host has said which components are in use.
  Settings › Components will not turn off (for the workspace) or hide (for you) the feature of the only surface that
  opens documents.
- **format-kit re-exports the kernel's functions the editor reads** (Q9): `documentIcon`, `iconValue`, `ICON_FIELD`,
  `sourceMapOf`, `untitledName`, `wordTokens` (`matches` was there); the editor imports no kernel.
- **The lint**: `packages/text-editor/src/**` has a feature's page rules (no host, client, session, run-kit or Node)
  and CodeMirror its own, after the features' blocks; the client's `component-classes.test` lists the `editor-` classes
  style.css still styles.
- **Tests moved with it**: `lines`, `compare`, `docLanguage`, `guardPlugin`, `readOnly`, `doc-header`,
  `header-recorded` (with its recorded writes) and `margin` (out of the client's `features.test`).

Where the code said otherwise than the brief:

- **`runs` needed no split.** The client's `runs.test.ts` tests the core's runner alone (`ChunkRunner`); finding a
  document's chunks was already `chunks.ts`, which moved (`tests/format-suite.ts` reads it there).
- **`docActions.ts` is two**: the client keeps what versions, shown files and the core's commands use
  (`keepingFields`, `foldCase`, `matchInText`, `matchInShown`), the editor the rest (locating a match, replacing the
  text); `foldCase` and `matchInText` are in both, to be one when a kit takes them.
- **The client keeps CodeMirror's and ProseMirror's shared modules** among its dependencies (the page's shared build
  resolves them from it), and drops what only the editor used: `@codemirror/commands`, `search` and `language-data`,
  `emoji-picker-element` with its data, and `franc`.

What is not in this step, for step 5 (the seal) and after:

- **Its look**: the editor's rules are still in the client's style.css (with the emoji picker's), so no `styles` yet.
- **Its commands**: *Source*, *Formatting bar*, *Insert table* and *Next conflict* stay the core's commands, as §5
  says (the shell's menus', through `OpenDocument.command`).
- **Its words** are its own `strings.ts`, in plain English, not yet a language pack's; smart punctuation's choice is
  still Settings › You's, which the editor reads from this browser itself (`smartPunctuation.ts`, a reader alone).
- **Copies of the client's pieces** it draws with (`ErrorBanner.vue`, `FeatureMount.vue`), until feature-ui has them.
- **The slot** choosing which surface opens a document waits for a second surface (§2).
- **A host without the editor's manifest** (an older server, not updated) lists no `editor`, so a page on it opens no
  document: the release after this step is a whole-app update, as said, and servers must take it.

## Step 5, as built

Step 5 seals the editor, as §8 says, and reads §4, §5 and §8 so:

- **Sealed.** `packages/text-editor`'s `"unsealed": "0426"` mark is gone. `sealed.test.ts -t editor` builds it as a
  third party would (the template's `build.mjs`) and passes `checkComponent` and `checkSources` on it. Its lint block
  is a sealed page half's (`sealedTo('page')`, no Yjs, no Pragmatic, no Node), placed after the sealed blocks so that
  CodeMirror stays its own. CodeMirror's core (`@codemirror/state`, `view`, `language`) and Lezer's are shared page
  modules, which the bundle leaves out; its commands, search and language data are bundled.
  `@lezer/lr` joined its dependencies: the languages its code blocks highlight import it, and the built page half must
  name it among its peers. The emoji picker's data is a `?url` asset, which a third party's build inlines (some
  590 KB of base64 in `client.js`).
- **Its look is its own** (`styles.css`, imported `?inline` and returned as the part's `styles`; some 380 lines cut from
  the client's style.css, the emoji picker's with them). Every class it draws is `editor-…` or a common one. The renames
  include:
  - `prose` → `editor-prose`, `lines-doc` → `editor-lines`
  - `doc-title(-block)` → `editor-title(-block)`
  - `under-title…` and `over-title…` → `editor-under-title…` and `editor-over-title…`
  - `format-bar…` → `editor-format-bar…`
  - `feature-mark`, `-tag` and `-icon` → `editor-mark…`
  - `margin-…`, `selection-actions` and `at-cursor…` take the `editor-` prefix
  - `source-view` → `editor-source`
  - `past-…` and `compare…` take the `editor-` prefix
  - `empty-placeholder` → `editor-placeholder`
  - `icon-picker…` → `editor-icon-picker…`
  - `code-node…` and `code-drawing` → `editor-code-node…` and `editor-code-drawing`
  - `atom` → `editor-atom`
  - highlighting's `tok-…` → `editor-tok-…`

  What it styles that others draw in its text is also under its own classes: ProseMirror's and y-prosemirror's classes,
  CodeMirror's, and a format's nodes (a task's box, a note, an image alone on its line, a table). The yjs cursors are
  `.editor-prose`'s and `.editor-lines`', and the `--mark-*` variables are set on `.editor-prose`, not `:root`. Its
  test ids stay, as §8 says. The specs that read its classes read the new ones, as do the Library's note editor,
  annotations' top actions and one text's title test. `component-classes.test` keeps no exception: the code entry went
  too, as those classes were the code blocks the editor draws.
- **The frame is the core's.** The client keeps the pane's top band where a surface puts its bar
  (`.format-bar-place`): below the crumbs, faded while the page is alone. It tells what is put there how far to keep
  clear of Back and Forward by a variable, `--format-bar-start`, which the editor's bar reads. A narrow window hides the
  drawer's button while a surface has a toolbar at its foot (`.document-mount > * > [role="toolbar"]`, or one at the
  frame's `foot()`), not by the editor's class. The banner's top margin reads
  whether the band holds anything (`:has(> *)`), not the editor's bar. `.toolbar-spacer` stays the client's, as
  format-pandoc's header form uses it.
- **A chunk's run controls are the code component's classes.** `code`'s `drawChunk` adds `chunk-actions` and
  `chunk-output` to the elements the editor gives it. The editor gives them no class of code's, only its own
  (`editor-chunk-output`), and its Copy and Delete are `editor-chunk-button` and `editor-chunk-delete`.
- **No copies.** `ErrorBanner.vue` and `FeatureMount.vue` are feature-ui's (0.3.0, shared page modules,
  `@kuraa-writer/feature-ui/ErrorBanner.vue` and `/FeatureMount.vue`): one copy each, read by the client and the
  editor. The client's own `ErrorBanner.vue` explains an error around feature-ui's. `foldCase`, `occurrences` and
  `matchInText` are feature-kit's (`/client`, `matches.ts`), read by the client's and the editor's `docActions.ts`; the
  `foldCase` test moved with them.
- **Its words are a language pack's**: `messages('editor', …)` (0269), with ICU plurals for the counted ones
  (`message(…)`). `pnpm english` writes them into `en.json`'s `editor` section. A past version's date stays code (the
  locale's date format).
- **Smart punctuation is the editor's setting**, kept in `ctx.you` (`smartPunctuation`: the person's, on each of their
  devices). It has its own panel, Typing (`shell.settings`, `place: 'you'`, under Settings › Components › yours ›
  Editor), so the manifest `requires` `shell.settings` 1.0. Settings › You's Typing section and the client's
  `smartPunctuation.ts` are gone. The choice that was kept in this browser is not carried over: it was on by default,
  and anyone who turned it off turns it off again (merit over compatibility).
- **Its commands stay the shell's**, as §5 says:
  - *Source* and *Formatting bar* are the pane's state (`frame.source()`, `frame.formatBar()`), which the shell keeps
    for any document surface and its menus draw.
  - *Next conflict* reads the shell's conflict count and is pressed in its conflicts bar.
  - *Insert table* is the format's command, run through `OpenDocument.command`.

  None reaches into the editor.

Where the code said otherwise than §4 and §8:

- **`shell.menus` is not required.** §8 lists it, but the editor contributes nothing to the menus; its commands reach
  it through `OpenDocument`.
- **The formatting bar shown is the shell's, not `ctx.you`'s** (§4): it is a pane's frame state, which the shell keeps
  in this browser (`editor-choices.ts`) for any surface that has a bar.
- **A format's classes not under the editor's** (`.atom` and its citations, which format-pandoc's header form draws,
  and `.footnote-ref`) stay in the client's style.css until the formats' look is their own `styles` (0426 H5).
- **A style (0212) that read `.prose`** must read `.editor-prose`; the host's test fixture does.
- **`scripts/theme-scale.mjs` reads only the client's style.css and `.vue` files**, so it does not sweep the editor's
  `styles.css`. Its exemption for a document's own rules now names `.editor-prose`.

What is left after this step:

- **The slot** choosing which surface opens a document still waits for a second surface (§2).
- **The core's last imports of the contract** (`editor.footer`, `shown.places`, `shown.view`) are 0426's H3, as step 4
  said; `editor` stays in the lint's `CORE_USES_CONTRACT`.
- **Language packs other than English** translate the `editor` section like any other.

## Why

0418 §3 lets an element of the core be built in, offering its hooks under its own name, and move out "when a second
one is wanted, or when someone must be able to replace it". The editor was named the first case. 0417 gave it points
(`editor.plugins`, `editor.overTitle`, `editor.underTitle`, `editor.footer`) and services (`editor.embed`), declared in
`@kuraa-writer/editor/contract` and now published and shared. Its code stayed in the client, and so did everything it
touches.

**The editor is the client's, in some 4,800 lines.** `Editor.vue` (1,338 lines: the ProseMirror view, its room,
keymaps, held keys, the chunks run, the drop target, the margin, the selection's bar, what is at the cursor), with
`editing.ts`, `lines.ts`, `runs.ts`, `carry.ts`, `heldKeys.ts`, `nodeviews.ts`, `placeholder.ts`, `docLanguage.ts`,
`guardPlugin.ts`, `roomFeatures.ts`; the bands over and under the title (`OverTitle.vue` with the icon row,
`IconPicker.vue`, `randomIcon.ts`; `UnderTitle.vue`); the formatting bar (`FormatBar.vue`); the Source view
(`SourceEditor.ts`) and the highlighting it shares with code blocks and source files (`languages.ts`); the read-only
views (`ReadOnlyDoc.vue`, `ReadOnlyCode.vue`), past versions (`PastVersion.vue`, `compare.ts`); the editors inside a
component (`embedEditor.ts`, `EmbeddedEditor.vue`, `textEditor.ts`); what other parts do to the live document
(`docActions.ts`). Some 260 lines of the client's style.css style it, and its words are the client's `S.editor`.

**What it reaches, directly.** None of it through a hook:

| It reaches | How, today |
|---|---|
| The host | `HostApi` itself: `room`, `fileText`, `companions`, `storage`, `keepDrawing`, the runs' routes (`ChunkRunner`), images and bibliographies (`workspaceFiles`) |
| Live sync | `connectRoom` from `@kuraa-writer/session/client`, with the person's token, name and colour from the client's `Settings`, and the browser's cache (`browserStorage`) |
| Formats | its type and its format's editor module as props, from `formats.ts` (`editorFor`, which leaves out the modules this person turned off); block renderers from `blockDrawings.ts`, checked there |
| The features | `ActiveFeature[]` as a prop, read through `pointsInUse.ts`; citing from the slot's provider (`providersFor`); the features' `editor` commands and menu items from `featureHost.ts` |
| The shell | `ask.ts`, `chooseImages.ts`, `focus.ts` (`dialogOpen`), `keys.ts`, `strings.ts`, `editorLayer.ts`; the pane's DOM (`.centre-stack > .format-bar-place`, `.pane-body`) for the formatting bar |
| The device | the spell checker, as a prop from the shell's platform; Pragmatic drag-and-drop's `FILE_DRAG` for a file dropped with ⌥ |

**What reaches into it.** It is a Vue component with 23 props, 17 events and 14 members exposed (`view`, `tick`,
`docVersion`, `featureState`, `command`, `runFeatureCommand`, `reveal`, `revealText`, `replaceText`, `text`,
`savePaused`, `reconnect`, …). `PaneGroup.vue` draws it; `App.vue` reads it in some fifteen places: the surfaces about
the document (their `frame.document`, built from `editor.view` and `featureState`), Document settings' header form
(`SettingsDocument.vue`, given the live view), versions shown and restored (`versions.ts`, through `replaceText`), a
search match or a range opened (`reveal`, `revealText`), the page alone and navigation's column (focus given back to
its view), the over-editor layer (`documentView`), an `editor` command pressed outside it (`runEditorCommand`), the
open document's code session (`status.runner`), the ⋯ menu's document (its view and header), and *Try again* while
offline (`reconnect`). `featureHost.ts` reads `editor.plugins` again for past versions (`pastEditors`), and
`editor.footer` for the ⋯ menu.

**It is the room's owner too.** Every open document's room is connected by the editor, and what comes through it is
passed on by the editor's events: the connection and its peers, edits not yet sent, when the file was written and
committed (`status`); a commit, the file renamed or deleted (`gone`), the room replaced (`reseeded`), an outside edit
merged or kept beside it, saving paused, a component's word about the document, tools changed. What was typed in a
room the host never had is carried by the editor to the room that replaced it (`carry.ts`) and, across a rename,
handed through `App.vue` to the next editor (`carry`, `carried`, `carryTaken`). So the core's own view of a
document's live state, a fundamental (0418 §1: live editing over Yjs), is held by the editor.

**Its contract holds what is not its, and lacks what is.**

- `editor.footer` is the foot of the ⋯ menu, which is the core's (`DocumentMenu.vue`): the core reads it, and the
  editor never does.
- `shown.places` and `shown.view` are the views of shown files', which the core draws (`shownFiles.ts`); they were put
  beside the editor's for want of a home (0417's reading of step 4c).
- The types of `editor.embed` (`EmbeddedEditor`, `EmbedOptions`, `TextEditorOptions`, `TextEditorHandle`) and of
  `editor.plugins` (`MarginItem`, `FeatureAtCursor`) are feature-kit's.
- The open document as other surfaces see it (`SurfaceDocument`, `SurfaceFrame.editor`, `DocumentMenuContext`) is the
  shell's, in feature-kit, already: it hands out ProseMirror's `EditorView`, so feature-kit's surfaces import
  `prosemirror-view`.

So the editor's contract and its component are not apart: the contract is a package of the editor's points, the
component is the client, and the core reads both.

## The proposal

### 1. The contract and the component apart

Three homes, by who reads what:

| What | Who reads it | Its home |
|---|---|---|
| What components give the editor and ask of it: `editor.plugins`, `editor.overTitle`, `editor.underTitle`, `editor.embed`, their types | the editor, and the components contributing | **`@kuraa-writer/editor/contract`**, as now: a package of types and tokens alone, published and shared |
| What the shell gives a surface that opens documents, and what that surface gives the shell back: the document tab, the open document | the core, and any editor | **feature-kit**, the shell's (§3) |
| The editor's code | nobody but itself | **a package of its own**, `@kuraa-writer/text-editor` (Q10): a component as any other, Kuraa's own built in |

- **The contract keeps its own package.** A second editor (0418 §5: a point may be offered by any surface that keeps
  to it) provides the same points without depending on Kuraa's editor, and a component contributing to them names
  `@kuraa-writer/editor` among its peers, as `check` asks today. It is never the component: `@kuraa-writer/editor` stays "nothing
  else", as 0417's reading has it.
- **What the core reads moves to the shell**, as 0424 moves `sidebar.views` there: the core then imports nothing of
  the editor's, and `editor` leaves the lint's `CORE_USES_CONTRACT`. Unlike the sidebar, the editor keeps a contract of
  its own: its points are what is drawn in a document's text, which a format's own view or a folder's view does not
  take, so they are not the shell's.
- **Out of the editor's contract**: `editor.footer` becomes the shell's menus' (`shell.menus` 1.1, `documentFoot`
  beside `documentMenu`, given the `DocumentMenuContext` it already has); `shown.places` and `shown.view` become the
  core's, in feature-kit, at their versions.
- **Into it**, from feature-kit: `EmbeddedEditor`, `EmbedOptions`, `TextEditorOptions`, `TextEditorHandle`,
  `MarginItem`, `FeatureAtCursor`. What every point uses stays feature-kit's (`FeatureState`, a room's state, the
  core's; `FeatureMenuEntry`; `DocumentHeader`).
- **The editor's points leave feature-kit's `POINTS`.** The editor component's manifest `provides` them, their
  versions read from it, as a component's own points are (`inspector.sections`); the host no longer takes `editor.`
  points as the core's.

### 2. The editor is a surface in a tab

The editor is a **permanent surface** (0418 §5) that opens text documents in a tab: a contribution to `shell.tabs`,
whose `shows` gains `document` (`shell.tabs` 1.1), beside `folder` and `page`.

```ts
contribute(SHELL_TABS, {
  shows: 'document',
  // which documents it opens; absent, every document type
  opens: (type) => true,
  mount(el, tab) { /* tab: DocumentTabFrame (§3) */ return stop; },
});
```

- It offers its points as the inspector offers its sections: it reads them itself (`ctx.contributions(EDITOR_PLUGINS)`,
  `ctx.onContributions`), and the core knows nothing of them. It is not read by the core as `shell.views` is.
- **Which surface opens a document is a slot** (0418 §7), as navigation is: Kuraa's own editor the default, chosen in
  Settings › This device once there is a second (Q7). Format 4.0 may say it by type.
- **Its part starts before the host has said**, as navigation's does (`definePage`'s `navigation: true`, given a
  name that says either): a document restored over a reload is drawn at once, and still opened once with its
  features (0341's wait stays the editor's).
- **Without an editor in use**, a document's tab says so, with *Open elsewhere* (0301's button) and the way to
  Settings › Components; the editor's feature is on by default and cannot be switched off while it is the only one.

### 3. What the shell gives a document's surface, and takes back

**The document tab's frame** (`DocumentTabFrame`, `shell.tabs` 1.1), in place of `Editor.vue`'s props and events:

| Member | In place of |
|---|---|
| `path`, `type`, `draft`, `tab` | the props of the same names |
| `place`, `keep(place)`: where the person was, JSON the surface's own, kept with the tab (0178, 0192) | `place`, the `place` event, `tabPlaces.ts`'s `Place` (as a shown file's view has it: `FormatViewContext.place`, `keep`) |
| `active()`, `onActive(fn)` | `active` |
| `opened(document \| null)`: the open document, once it is ready (§3's handle), and none as it goes | the exposed members `App.vue` reads |
| `said({ title, icon, conflicts })`: what the file list and the tab show ahead of the host | the `title`, `icon` and `conflicts` events |
| `top`, `foot`: the band over the text, and the pane's foot (above a phone's keyboard) | the formatting bar's reach into `.format-bar-place` and `.pane-body` |

**What the shell keeps around it**, the same for any surface showing a document: the crumbs (0167), the ⋯ button and
its menu, the access bar (0066), the link bar (0191), the conflicts bar (0192), the `over` layer (the Outline) and the
`foot` region. A request the core makes before the document is open (a search match, a range, its first conflict, the
cursor at the start of its text) is held by the shell and given once the surface says `opened`; the editor's
`jumpToConflict` and `focusText` props and their answering events go.

**The open document** (`OpenDocument`, feature-kit's), which the editor gives the shell: the one object behind
`SurfaceDocument`, the ⋯ menu's `DocumentMenuContext`, Document settings, versions and the core's commands. **Its
common reads are any editor's** (the owner's caveat on Q3): the document's path, type, header, text and selection as
positions in its source text, and what to reveal, which the outline, words, read aloud's text and the inspector need
and a document surface of another engine gives as well. **ProseMirror's view is one member beside them**, `view()`,
null in a surface that is not ProseMirror's; a reader that needs it (find, comments' marks, composition) says so by the
point it contributes to (`editor.plugins`) or by asking `view()`, and is not shown where there is none.

```ts
interface OpenDocument {
  readonly path: string;
  readonly type: DocumentType;
  // Any editor's: the common reads.
  selection(): { from: number; to: number } | null;   // in the source text's positions, as the source map gives them
  view(): EditorView | null;            // ProseMirror's, while it is ready (§7); null in another engine's surface
  source(): boolean;                    // the Source view shown
  header(): DocumentHeader | null;
  state(feature: string): FeatureState | null;
  onChange(fn: () => void): () => void; // edited, the selection moved, a state changed, opened again
  reveal(at: Reveal): void;             // a match, a range of its text, its first conflict, the start of its text
  command(name: string): boolean;       // the format's, by name (F8: the next conflict)
  run(feature: string, id: string): boolean; // a component's `editor` command pressed outside the editor
  text(): string | null;
  replaceText(text: string): boolean;   // a version restored, as an edit
  showVersion(version: ShownVersion | null): void; // a past one in its place, compared, read only
  focus(): void;
}
```

- `SurfaceDocument` is made from it by the shell, with `sync()` from the core's rooms (§4) and `showVersion` through
  `versions.ts`, which still fetches a version's text and restores it.
- Document settings draws the format's `headerForm` against `view()`, as now against the editor's exposed view.
- **The over-editor layer stays the shell's frame** (0417 §2: one open at a time, Escape, focus given and taken back),
  but its element is the editor's: `ctx.window.overEditor(element, view)`, called by the editor for each view it
  draws (an editor inside a composition has its own, for find), returning how to stop. `editorLayer.ts` keeps the
  frame and loses the element.

### 4. The core's services an editor uses

Each named and versioned, a page part's (0417 §3), in the editor's manifest's `uses`:

- **`kuraa.rooms` 1.0, new: a document's live state, over the session.** **Its base is any editor's** (the owner's
  caveat on Q3): opening the room, its readiness, who is here and where (awareness, in source positions), its standing,
  carrying what was typed, the file's text, a component's state, and being replaced, with nothing of ProseMirror in
  it. **The ProseMirror binding is one adapter over it**, `room.prosemirror({ schema })`, giving the plugins, undo and
  snapshots below; another engine's surface would bring its own binding to the same shared state (the session's, so
  Yjs stays the session's alone: an adapter is the core's, not the surface's), and edit the same room with everyone
  else.
  ```ts
  const room = ctx.service('kuraa.rooms').open(path, { draft });
  await room.ready;              // the host's content, with what was typed and never had carried in (0136)
  const pm = room.prosemirror({ schema: type.schema });   // ProseMirror's binding, the core's one copy of y-prosemirror
  pm.plugins();                  // the binding, the others' cursors, undo
  pm.undo; pm.redo; pm.isRemote(tr); pm.snapshot();
  room.state(feature);           // a component's state in the room (0082), or null; room.onSeeded(fn)
  room.mayChange(); room.onMayChange(fn);   // who may change it (0066), as the gate says
  room.fileText(); room.companions(suffix); // the file as on disk (the preview, the Source view's base); 0082's
  room.onReplaced(fn);           // replaced (another device's room, a branch switched): open again where you were
  room.close();
  ```
  - **What moves into the core with it**: connecting (the token, the cache, the person's name and colour), the
    room's messages (a commit, the file gone or moved and followed, an outside edit's notice, saving paused, a
    component's word about the document, tools changed), carrying what was typed into a room replaced or across a
    rename (`carry.ts`, `renames.ts`'s `CarriedEdits`), *Try again*.
  - **The core keeps each room's standing** (connected, its peers, edits not sent, written, committed, saving), which
    the shell shows (the connection's sign, the offline banner, the ⋯ menu's *Saved*), which `SurfaceDocument.sync()`
    gives, and which the editor never reads. The editor's `status` event goes.
  - **Gated by a new `may` entry, `workspace.live`**: whoever opens a room sees the document live and every
    component's state in it, and changes it as the person may (Q4).
- **`kuraa.formats` 1.0, new: what a document's format does in the editor.** `editor(typeId)`, its editor module
  (editor-kit's `FormatEditor`), none where this person turned it off (Settings › Components keeps that choice, the
  core's); `languages()`, the languages formats give to highlight in; `onChange(fn)`, an editor module turned on or
  off, or a format's page half come (the editor opens its documents again where the person was, as now). A file's
  type is `ctx.files.typeOf(path)` already.
- **`kuraa.blocks` 1.0, new: block renderers** (0196 §8, 0242): `claims(language)`, `draw(language, text, theme)`,
  which checks what is drawn (`@kuraa-writer/drawing-check`, the core's) and keeps a render's drawing at the host, and
  `onChange(fn)`. The registry and the check stay the core's (`blockDrawings.ts`); the node view that draws a block is
  the editor's.
- **`kuraa.code` 1.1: a document's runner.** `open(path)` gives the runner for it: what the host runs and where (0368),
  the runs it reports, which run is which chunk's (`ChunkRunner`, moved behind the service), `setChunks(chunks)`,
  `state(pos)`, `run(chunk)`, `onChange`. The editor finds the chunks (`collectChunks`, by the type's hints) and draws
  them, each through the component that draws chunks' controls (0322: `drawChunks`, as now). `session()` is the open
  document's runner's, as `status.runner` gave it.
- **`platform.spelling` 1.0**, as it is (0369): the format's own menus (a table's) ask it.
- **On the page's base context** (`kuraa.page` 5.1):
  - `ctx.files.of(path)`: the workspace's files as a document reaches them (editor-kit's `WorkspaceFiles`: its
    images, its bibliography, images pasted or dropped, who made a commit), today's `workspaceFiles.ts`, which the
    editor gives its format and the parts over its title (`OverTitleDocument.documentFiles`);
  - `ctx.files.dropTarget(el, fn)`, 0424's, for a file dropped with ⌥ (0209);
  - `ctx.window.overEditor(element, view)` (§3);
  - `ctx.window.openLink(href, from)`: a link followed, by the `openLink` slot's provider, else the core's (a web
    address, a file), as ⌘-click does;
  - `ctx.window.editorCommands()` and its change: the `editor` commands with keys (0091), the feature and the id of
    each, which the editor binds while it has the focus (`PaletteCommand` says neither);
  - `ctx.provider(slot)`: a slot's chosen provider, for a part that uses one (the editor, `citing`: 0177, 0417 §7),
    in place of the `citing` prop.
- What the editor uses already, and keeps: `ctx.window.ask`, `confirm`, `chooseImages` (the format's `EditorUi`),
  `notify`, `ctx.you` (the formatting bar shown, smart punctuation), `ctx.budget` (an editor in a composition while
  the battery is saved), `keyLabel`, `onContributions`, `styles`.

### 5. The editor's own hooks, for others

| Hook | Kind | Version | Change |
|---|---|---|---|
| `editor.plugins` | point | 1.0 | read by the editor alone, past versions among them (`pastEditors` moves in) |
| `editor.overTitle`, `editor.underTitle` | points | 1.0 | read by the editor alone |
| `editor.embed` | service | 1.0 | offered by the editor component (a part's `services`), its types in its contract; `document` and `text` as now |
| `OpenDocument` and its `onChange` | the shell's, filled by the editor | `shell.tabs` 1.1 | what other surfaces read of the editor's state: its view (the cursor, the selection, what is in view), its header, a component's state, each change |

- **The editor's state other surfaces read is ProseMirror's view**, as now (§7): find binds prosemirror-search to it,
  the outline reads its headings and scrolls it, read aloud reads its text and follows the cursor, words counts it,
  comments decorate it, the inspector and composition read it. They reach it through `frame.document`, the ⋯ menu's
  document and `frame.editor` over an editor, all the shell's; none imports the editor.
- **No new events.** `onChange` (each transaction: edits, the selection, a state) and `OpenDocument` given and taken
  away (`opened`) are what readers follow today through the shell's tick.
- **Its own commands are the shell's menus'**: *Source* and *Formatting bar* (the View menu and the ⋯ menu), *Next
  conflict* (F8), and its lines on the shortcuts sheet (the editor modules' help). The keys the format's editor
  modules take stay never a feature's (`takenKeys`), read by the shell from `kuraa.formats`.
- **Read-only views stay the editor's**: the preview while a room connects, a past version, its Source. A component
  that wants a document shown, not edited, asks `editor.embed` for it (a minor of it, when one wants it); none does
  today.

### 6. What stays the core's

By 0418 §1's test, what two devices or two components must agree on:

- **The room and everything live about a document** (§4): how a document is held in Yjs is y-prosemirror's mapping,
  which every device must share; edits never lost when a room is replaced, a rename made or the page reloaded (0136)
  are the same promise on every device; who may change it is the gate's (0066), the editor's guard (`readOnly.ts`)
  only keeping the page from trying.
- **Formats and their editor modules' registry**, block renderers and the check of what they draw, a person's choice
  of editor modules: formats are the workspace's file types (0418 §7).
- **Runs**: what the host runs, where, and its outputs kept with the document (0092, 0322, 0368).
- **The shell's frame around a document** (§3): the pane, its tabs and what each keeps, the bars about the file, the
  ⋯ menu, the layers, the one keyboard map, Settings › Document's window, versions fetched and restored.

What leaves the core: the text's look and behaviour, the Source view, past versions drawn and compared, the bands over
and under the title with the icon row (0413), the margin, the selection's bar and what is at the cursor, the formatting
bar, held keys (0307), the document's language shown (0274), highlighting.

### 7. ProseMirror, one copy

**"The editor" is ProseMirror's, and the door to another stays open** (the owner, on Q3). Its points (`editor.plugins`,
the bands, `editor.embed`) are ProseMirror's and say so; no interface over editors is made, as what contributes to an
editor (plugins, the formats' editor modules, find's search, the room's binding) is ProseMirror itself, and an
interface would either be ProseMirror under another name or too little for them. Another engine (a code editor, a
sheet, another engine of rich text) would be **another kind of document surface**, named for itself, with points of its
own, offered by the slot that chooses which surface opens a document (Q7; or by type, format 4.0), each format giving
it a module of its kind. What every editor shares is kept engine-neutral, so that one needs no rewriting: the room's
base (§4), the open document's common reads (§3), facts about documents (file marks, sync state, comments as data:
0418 §6), and the shell's side (the document tab, the ⋯ menu, Document settings).

**The editor of text documents is a ProseMirror editor** (Q3). The room's binding is y-prosemirror's, the formats'
editor modules are ProseMirror plugins and node views (editor-kit), and seven components read the view. A second editor
would be another ProseMirror editor (a screenplay's, a typewriter's), not another engine.

- **One copy**, as now: `prosemirror-*`, `yjs`, `y-prosemirror` and CodeMirror's core are shared modules
  (`shared-modules.json`), so a component's build leaves them out and the page gives its own. Kuraa's own editor is
  built into the app, with one copy by construction; the seal's test (§8) keeps a third party's build so.
- **The editor imports no Yjs**: the room's plugins are made by the session (the lint's `noYjs` stays).
- **What it bundles**: CodeMirror's commands, search and language data (`@codemirror/commands`, `search`,
  `language-data`), which nothing else of the page uses once highlighting moves with it; built on the shared core.
- **The kernel's functions it needs come through editor-kit** (Q9), which re-exports its types already: `sourceMapOf`,
  `documentIcon`, `iconValue` and `ICON_FIELD`, `matches` and `wordTokens` (comparing a version). Merging carried edits
  (`mergeLines`) and a chunk's hash (`hashText`) move into the core with the room and the runner.

### 8. The seal and its test

As 0424's for the sidebar:

- **The editor's page module bundled as a third party's build is** (the template's `build.mjs` rule:
  `shared-modules.json`'s page modules left out), its imports only shared modules and its own dependencies, and
  `checkComponent` passing on it: its manifest's `requires` (`kuraa.page`, `shell.tabs`, `shell.menus`), `uses` (the
  services of §4), `provides` (`editor.*`) and `may` (`workspace.live`) as its code says.
- **The lint keeps it so**: `packages/text-editor/src/**` with a feature's page rules, CodeMirror's shared modules
  allowed (as a format's Source look is), and no `@kuraa-writer/client`, `@kuraa-writer/session`, `@kuraa-writer/kernel` or Yjs.
- **The client imports nothing of it**: it comes to the page among the features (`@kuraa-writer/features`), as the sidebar.
- **Its look is its own** (a page part's `styles`, with the theme's variables): the client's style.css styles none of
  its classes. **Its words are its own** (`messages('editor', …)`, 0269), in the language packs.
- **Its test ids stay**: 63 of the 80 browser specs read `editor`, and none needs to change.

## How it would be built

After 0424 (its drag hooks and its sealing test are used here). Each step a merge; the first three inside the client,
so that the move itself is mechanical. Nothing is published between them.

1. **The room the core's** (§4: `kuraa.rooms` 1.0). The core's room registry, its standings read by the shell; the
   room's messages handled there; carrying across replaced rooms and renames moved out of the editor and `App.vue`;
   `workspace.live` in `may`. `Editor.vue` opens its room through the service; its `status`, `committed`, `gone`,
   `carry`, `carryTaken`, `filesChanged`, `toolsChanged`, `outsideConflict` and `featureMessage` events go. The largest
   step, and the one with the most to lose (0136's cases, which the rooms' browser specs try), so it goes first and
   alone.
2. **The editor's other services.** `kuraa.formats` 1.0, `kuraa.blocks` 1.0, `kuraa.code` 1.1 (the runner behind
   it), `platform.spelling` asked, `ctx.files.of`, `ctx.window.overEditor`, `openLink`, `editorCommands`,
   `ctx.provider`. `Editor.vue` and its modules reach the host, the client's modules and its features only through
   them, as a page part's context would give them (made for it by the client, until step 4).
3. **The shell's side** (§3). `shell.tabs` 1.1 with `shows: 'document'`, `DocumentTabFrame` and `OpenDocument` in
   feature-kit; `PaneGroup.vue` draws a document's tab by its contribution, the built-in editor the first; the
   surfaces' document, Document settings, versions, matches, the page alone and the ⋯ menu read `OpenDocument`;
   `shell.menus` 1.1 with `documentFoot` (`editor.footer` gone); `shown.places` and `shown.view` to feature-kit. The
   core stops importing `@kuraa-writer/editor/contract`.
4. **The code moves.** `packages/text-editor`, a `definePage` part started before the host has said, contributing its
   tab, its commands, its styles and `editor.embed`, reading its points itself; the editor's points out of
   feature-kit's table, provided by its manifest; the embed types into `@kuraa-writer/editor/contract`; editor-kit's
   re-exports. Its unit tests move with it (`lines`, `compare`, `docLanguage`, `guardPlugin`, `readOnly`; `runs` split
   with the runner, its chunks' half the editor's).
5. **The seal** (§8): the bundle's test, the lint, its look and words its own, `checkComponent` on it; the wiki's
   *Making components* and the template's README.

## What it costs

- **Some 4,800 lines move**, with 260 of style.css and the editor's words; `App.vue` and `PaneGroup.vue` lose 23
  props, 17 events and the exposed members, and gain one contribution read.
- **Steps 1 and 3 touch what everyone uses**: the rooms and the document's pane. Other chats working on the editor
  meanwhile meet the new shapes part way, as 0417's steps had it.
- **New hooks, all the core's or the shell's**: `kuraa.rooms`, `kuraa.formats`, `kuraa.blocks`, minors of
  `kuraa.code`, `kuraa.page`, `shell.tabs` and `shell.menus`, and one `may` entry. The editor's own contract shrinks.
- **The release after step 4 is a whole-app update.**

## Risks

- **The editor is the hot path.** A keystroke goes from ProseMirror to the room's plugins and the components' plugins,
  as now: no hook sits between them, the room's plugins are the same objects, the components' still guarded (0189).
  The services are asked at opening, closing and on their events. Watch: the reopen on a change (features, an editor
  module, who may change it) now comes by events in place of Vue's props, and must stay one reopen, where the person
  was (0136, 0307).
- **One copy of ProseMirror, Yjs and y-prosemirror.** Two copies break plugin keys and the room silently. Kuraa's own
  editor is built in, so there is one; a component from elsewhere gets the page's through the import map, and the
  seal's test fails a build that bundles one.
- **Starting order.** The editor must be drawn before the host answers, and its document opened once with its
  features (0341). Its part starts as navigation's does; the wait stays its own.
- **The phone.** The same code; the formatting bar at the pane's foot over the keyboard (0314, 0342) comes through the
  frame's `foot` in place of the pane's DOM. Each mounted editor is a Vue app of its own: no more than the panes and
  compositions drawn.
- **A powerful component.** Whatever is the editor sees every document opened and every component's state in it, and
  changes them as the person may. `workspace.live` says so, and a second editor is offered only by a choice in
  Settings.

## Questions for the owner

1. **The contract's home** (§1): `@kuraa-writer/editor` stays the editor's contract, types and tokens alone, and the
   component goes to a package of its own; what the core reads (the document tab, the open document) goes to the
   shell, in feature-kit. Or the points move to a kit (feature-kit, as `sidebar.views` goes), or contract and
   component share one package with two entries (as the sidebar had). *Recommended: the contract apart, what the
   core reads the shell's. A second editor provides the points without Kuraa's editor, and the core imports nothing
   of either.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
2. **The editor's shape** (§2): a surface opening documents in a tab, a contribution to `shell.tabs` (`shows:
   'document'`), reading its own points, as the inspector reads its sections. *Recommended: it is what 0418 §7's "a
   tab shows a surface" says.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
3. **ProseMirror in the contract** (§7): every editor of text documents is a ProseMirror editor, and the open document
   is its view; or an editor interface of Kuraa's own, which the seven readers would be rewritten against. *Recommended:
   ProseMirror. The room's binding, the formats' modules and the readers are ProseMirror's already, and an interface
   over it would buy an engine nobody has asked for.* **Decided so, with the owner's caveat**: keep other editors
   possible, as another kind of document surface in the same slot, the room's base and the open document's common
   reads engine-neutral (§3, §4, §7). *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
4. **The room the core's** (§4, §6), carrying what was typed, rooms replaced and renames, its standings the shell's,
   opened through `kuraa.rooms`, gated by `workspace.live`. *Recommended: it is a fundamental, and the editor holding
   it is why the core's view of a document's live state depends on an editor today.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
5. **The runner the core's** (`kuraa.code` 1.1), the chunks found and drawn by the editor. *Recommended: what runs and
   where is the host's (0368), and outputs are kept with the document for everyone.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
6. **The Source view and past versions the editor's**, inside the component, not components of their own.
   *Recommended: both are the same document bound to the same room and view; apart, each would need the editor's view
   as a service, and nothing else wants them.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
7. **Which editor opens a document, a slot** (§2): the device's, chosen in Settings › This device once there is a
   second, Kuraa's own the default; or the workspace's. *Recommended: the device's. How one edits is the person's way of
   seeing, and every editor keeps to the same room.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
8. **`editor.footer` to the shell's menus, `shown.places` and `shown.view` to the core** (§1). *Recommended: the ⋯ menu
   and shown files' views are the core's.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
9. **The kernel's functions the editor needs, through editor-kit** (§7), or the kernel a shared module. *Recommended:
   editor-kit. It re-exports the kernel's types for formats already, and the kernel is not published.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
10. **Names**: the component `@kuraa-writer/text-editor`, its feature `editor` (Settings › Components: *Editor*), so its
    services (`editor.embed`) are under its own id by 0417's rule; a second editor offering them waits for a rule that a
    part may offer the services of a point it provides. *Recommended.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
11. **The order of the steps**, after 0424, the room first and the move last. *Recommended: steps 1–3 inside the
    client leave the move mechanical, and each step is worth having alone.* *Settled by [0423](0423-the-editor-a-component-its-contract-apart.md).*
