---
status: done
area: components
---
# 0631 · The shell's leftovers, the desktop's policy by its host, and its bridge

> Answers [0613](0613-what-the-core-review-of-10-december-found.md) §4.8, §4.9 and §4.10, by
> [0418](0418-the-core-the-shell-and-surfaces.md)'s line between fundamentals and built-in elements. Builds on
> [0423](0423-the-editor-a-component-its-contract-apart.md) (the document surface), [0458](0458-your-name-in-files-you-export.md) and [0484](0484-your-name-chosen-where-you-export.md)
> (your name in exported files), [0293](0293-an-update-that-leaves-a-server-behind.md) (the update hold),
> [0479](0479-several-people-signed-in-at-once.md) (people's windows) and [0469](0469-files-dragged-out-to-other-apps.md) (files dragged
> out). Leaves a question for the owner (§3).

**Status: accepted; built, but for §3's question.**

Behaviour is the same for the person using the app throughout, but where said.

## 1. The shell's leftovers (§4.8)

- **The editor's id.** Where no surface in use opens a document, its pane offers Settings; the shell opened it at the
  component `editor` by name. It now opens it at the component that would: of the features not in use whose manifests
  name `shell.document-surface`, Kuraa's own first, as their manifests are listed (the editor first), then the others
  (`pointsInUse.ts`, `surfaceToTurnOn`; featureHost's `documentSurfaceOffered`); at the Components section where none
  does. `docs.surfaceFor(type)` cannot say it: it is null just then. A manifest naming the point is not proof that its
  feature draws a surface (words and composition name it to read the open document), hence Kuraa's own first.
- **`nameInFiles`** is read with the renders, in `nameInFiles.ts` (`useNameInFiles`): the setting, the author's name a
  render puts in, and the service export's dialog changes it by (0484). App.vue only carries it among your settings
  (0205), as it carries the others.
- **The client's unused dependencies.** `@codemirror/*`, `@lezer/*`, `prosemirror-commands`, `-history`,
  `-inputrules`, `-state`, `-transform` and `@kuraa-writer/text-type` are listed by `packages/client/package.json`
  without being imported (`prosemirror-keymap` by a test alone). They are shared modules, and the web build
  (`apps/web/shared-modules.ts`) builds each from where the client's package finds it. Anchoring on
  `features/src/client.ts` instead does not work: pnpm gives `@kuraa-writer/features` its own dependencies alone (the
  components), not theirs. So the package says why they are there (its `"//"`), and so does the build.
- **Acknowledgments.** pdf-lib's line named reMarkable; it is the core's own too (the host puts your name in an
  exported PDF's details with it, 0458), and now says that. The places the core's list keeps for components' projects
  (`{ component: 'Mermaid' }`, `'emoji-picker-element'`, Pandoc's, R's) stay: each is filled only from the loaded
  component's own `acknowledges` (its name, licence, address and words), and the place is 0267's order by importance,
  which 0474 §2 kept. Without it, Mermaid would move to the end of its group.

## 2. The desktop's policy, decided by its host (§4.9)

- **The update hold (0293).** The shell (`updates.rs`) asked the host which servers a release would leave behind
  (`leftBehind`) and decided the rest: the week's hold, `update-held.json`, the log's words. The host now decides it
  (`apps/tauri/src/update-hold.ts`): the shell asks `updateHold` with the release's version, its latest.json's
  `protocol` and `minProtocol`, and whether the person said Update Anyway for it, and is answered `{ hold, servers }`;
  held, it shows it as before (the updates window, the page's notice). The file is the same, in the same folder
  (`KURAA_USER_DATA`), still in seconds, so a hold begun before this is counted from then. `leftBehind` is gone: a shell
  runs only code made for it (0145), so an older shell never meets this host.
- **People's windows (0479).** `people.rs` re-derived DevicePeople's shape: which folders are a person's, the tag the
  system is told (`first` for the first person), the window's label, the page with its connection. The host now sends
  them ready-made (`apps/tauri/src/person-windows.ts`): each person's `tag` and `window`, and for one whose hub runs, its
  `url` and the `page` their window loads; `signInAlso`, `signInNew` and `front` answer the same. The shell keeps only
  its checks: a label and a tag of plain letters, digits, `-` and `_`; a hub on this computer, its page at its own
  address. The host package exports `personTag` for it.

## 3. The bridge (§4.10)

- **`drag_out` kept to the workspaces' folders.** Any script in a page the main window or a person's shows could call
  it with any absolute path. The shell now carries a drag's files out only once the host has said they are within the
  folders of the workspaces of a hub running here (`workspaceFolders`), each path and folder read as the system has it
  (links followed). The check is made as the drag starts, the files given to another app only once it has answered:
  `drag_out` stays in order with the drag's end, as 0469 needs.
- **Question for the owner: the page's platform services through `ctx.platform` alone.** Tauri's IPC is per webview,
  so every script in a page, components' page parts among them, can call the bridge's own-page commands (`links_take`,
  `choose_folder`, `notify_show`, `menu_bar_set`, `drag_out`) directly, around the manifest's gate on `ctx.platform`
  (the page's features.ts). A per-load token the shell checks, kept by bridge.ts, does not stop it: a page part runs in
  the same realm as bridge.ts, and can wrap what calls the shell (`window.__TAURI_INTERNALS__`, `fetch`) before the
  shell's next call and read the token from it. Only a page part in a realm of its own (a frame per component, or a
  worker, with the platform reached by messages the shell answers per component) would make `ctx.platform` the only
  way. That is a decision about how components reach the platform, and how they are drawn, beyond platform-kit's
  contract: the owner's. Until then the own-page commands answer the app's and its hub's pages, as before, and
  `drag_out` is confined as above.

## Kits

None changed: the shell's and host's messages are the desktop app's own, not a kit's.
