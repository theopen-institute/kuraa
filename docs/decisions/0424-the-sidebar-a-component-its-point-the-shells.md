---
status: done
area: components
changes: [0087, 0417]
---
# 0424 · The sidebar a component like any other, its point the shell's

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0835](0835-a-title-typed-told-of-its-file-alone.md).
<!-- /made -->

Revises [0417](0417-feature-5-shell-and-surfaces.md) (`sidebar.views`, a component's point read by the core; the
sidebar's contract published after its build) and [0087](0087-navigation-is-made-of-components.md)'s sidebar;
builds what 0417 left of `ctx.files` (`dragFile`, `dropTarget`). Follows [0418](0418-the-core-the-shell-and-surfaces.md)
§5: a point any navigation may offer is the shell's.

**Status: built.**

## The owner's decision

The owner, 6 December: separate the sidebar's contract from its implementation, and make the sidebar a clean,
separated unit that reaches the rest of the app only through hooks: the shell for display (its surface, its frame),
the core for files, the network, events and the rest (`ctx`, services). The editor gets the same treatment after it
([0423](0423-the-editor-a-component-its-contract-apart.md)).

## What was wrong

`sidebar.views` was the shell's point in all but name. Files, the Library, Devices and the example contributed views;
the client's core gathered them itself, bound their keys (`view:<id>`) in the one keyboard map, gave each the core's
`ViewNavigation`, and handed them, ready to draw, to whichever surface was in the navigation region
(`frame.navigation.views()`): the example's navigation bar drew them without the sidebar. Only the declaration lived in
the sidebar's package, so the core imported a component's contract (the lint's `CORE_READS_CONTRACT`), and the
sidebar's package was published for it. And the sidebar was not sealed: the client's stylesheet styled its column
(`.pane-left`), its header shared the panes' `.pane-header` and undid most of it, it took files dragged onto its header
with its own import of Pragmatic drag and drop (working only as its copy was the app's), and took a type from the
kernel that feature-kit gives.

## What changed

- **`shell.views` 1.0, the shell's point**, in feature-kit beside its tabs (`shell.ts`: `SHELL_VIEWS`, its
  contribution `NavigationView`, what it is given `ViewNavigation`, each `@since shell.views 1.0`), in `POINTS`. A
  manifest contributing views names it in `requires`, as the shell's other points (Files, the Library, Devices, the
  example). `sidebar.views` is gone everywhere: the manifest refuses it by name wherever it is named, saying it is
  `shell.views` now (its JSON Schema too); `check` needs no entry for it (feature-kit's points are feature-kit's).
- **The core knows nothing of the sidebar**: it reads `SHELL_VIEWS` from feature-kit (`pointsInUse.ts`,
  `featureHost.ts`, `moduleCommands.ts`, `commands.ts`, `navigation.ts`); `@kuraa/sidebar` left the client's
  dependencies and the lint's exception went. The sidebar's contract, its `./contract` export, its build, its
  publishing and its row in `shared-modules.json` went with the point; its dependencies are `dependencies` again.
- **The sidebar sealed**: of Kuraa's, it imports only what the page shares with every component
  (`@kuraa/feature-kit/client`, `@kuraa/feature-ui/FileIcon.vue`, Vue), and reaches the app through its frame (the
  core's navigation, the views among it) and its context. Its own lint block says so (`sealed` in eslint.config.js:
  no other module of Kuraa's, no Pragmatic drag and drop).
  - **Its look is its own** (`styles.ts`, its page part's `styles`, put on the page as it starts and taken away as it
    stops, 0417 §3): every class it draws (`.sidebar-surface`, its header, bar, search, foot, `.connection-dot`), with the
    theme's values and feature-ui's (`.file-icon`, `.sr-only`). It no longer uses `.pane` or `.pane-header`; the
    client's stylesheet styles none of its classes. The column it is drawn in (its width, put away, a drawer at a
    phone's width, the core's button that brings it back) is the core's, under the core's classes.
  - **Files dragged onto its header** go through its context (below), still moved by its frame's `move`.
- **The page's file drags** (`ctx.files.dragFile(element, path)`, `ctx.files.dropTarget(element, { accepts, effect,
  over, drop })`, `kuraa.page` 5.0, built before any release): made by the core with the page's one copy of Pragmatic
  drag and drop (`fileDrags.ts`), carrying and taking a file's drag as the file tree's rows make one (`FILE_DRAG`), so
  the panes take what `dragFile` drags, and a target is told the path, whether ⌥ is held and where the pointer is.
  Tracked with the part's other subscriptions, undone as it stops; faked in `fakePageContext` (`dragged`, `dropFile`).
  **Links' ⌥-drop** uses `dropTarget` too, and links no longer depend on the library.
- **Its test** (`packages/component-test/test/sidebar.test.ts`): the sidebar's page module built as a component from elsewhere
  is built (the template's rule, what feature-kit's table shares with the page left out by exact name, everything else
  built in; with Vite, as its .vue files need), its bundle importing nothing but those three and carrying no
  stylesheet; then `checkComponent` on it, as on a component from elsewhere (its manifest, its points' kits among the
  peers a third party would name, its imports, the host loading it), and its sources read for the versions they use.
- **The core's words for the column say navigation**, as it may hold another surface: *Show navigation*, *Hide
  navigation*, *Hide or show navigation* on the shortcuts sheet, *Width of navigation* for its edge; the command is
  `core:navigation` (the menu bar's View). The sidebar's own button keeps its words (*Hide the sidebar*).

## Left

- **The file tree, sets and the corkboard still import Pragmatic drag and drop** for their rows (reordering by edges
  and a tree's instructions, scrolling while dragging, files from the computer), which `dragFile` and `dropTarget` do
  not offer; they work as the sidebar did, while their copy is the page's. Sealing them is a record of its own, with
  what hooks those need. *Done in [0426](0426-every-component-sealed.md).*
- **The template's build** (`build.mjs`) bundles TypeScript alone: a component drawing with .vue files needs Vue's
  plugin, as the sidebar's test uses. Saying so in the template, or giving it the plugin, is left. *Done in [0426](0426-every-component-sealed.md).*
- **The sidebar is still built into the app** (`@kuraa/features`), not loaded as a component from elsewhere; its seal
  is its imports and its look, tested, not where it is loaded from. *Settled by [0426](0426-every-component-sealed.md).*
- **Its class names share the page's one namespace** with the core's, every component's and the libraries' they load:
  its root was `.sidebar` until pdf.js's viewer stylesheet, loaded on the page, was found to style `.sidebar` (a width
  of its own) and the column no longer followed navigation's width. It is `.sidebar-surface` now, its other classes
  `sidebar-…` or names no stylesheet of the page uses; nothing yet keeps a component's names apart (a prefix the check
  asks for, or a shadow root, would), which is a question for the guidelines. *Settled by [0426](0426-every-component-sealed.md).*
- **The light's colours** (connected, connecting, off) are the sidebar's own: the theme has no values for them.
