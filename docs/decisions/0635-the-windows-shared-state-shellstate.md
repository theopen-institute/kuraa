---
status: done
area: components
---
# 0635 · The window's shared state, `ShellState`, taken by composables one at a time

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0831](0831-what-the-core-audit-of-15-december-found.md).
<!-- /made -->

> Begins what [0613](0613-what-the-core-review-of-10-december-found.md) §5 left of `App.vue` ("the one `ShellState`
> provided at the root"), the simpler way the owner chose: the state and its rule now, the four composables that needed
> each other switched to it, the rest one at a time after it. Carries on the split of App.vue into composables (0613 §2–§5,
> [0629](0629-the-persons-workspaces-a-service.md), [0631](0631-the-shells-leftovers-the-desktops-policy-and-its-bridge.md)).

**Status: done. The switch-over was done as a series (0831 R9, R9b); those below stay with options, as said.**

## What it was

App.vue builds the window from about 41 composables (`useX(...)`), and handed most of them the same things by hand,
about 47 option lines: the hub and the open workspace's host, whether it is open, the workspace chosen, its files and
`fileByPath`, the panes, your settings, `notice`/`fail`/`notify`, you, `savingBattery`. Four needed each other in a
cycle, the file list (`workspaceTree.ts`), new files (`newFiles.ts`), renames (`renames.ts`) and the tabs' places
(`tabPlaces.ts`): each needed what a later one made (`refreshTree`, `select`, the drafts, the renames on their way,
`followRename`, `keepLayout`), so App.vue threaded lambdas between them (`refreshTree: () => refreshTree()`, and so on).

## What it is now

**`packages/client/src/shellState.ts`.** A `ShellState` interface:

- **Shared members**, made by App.vue and held from the start: `hubApi`, `hub`, `api`, `ready`, `chosen`,
  `editingSettings`, `workspace`, `files`, `fileByPath`, `layout`, `path` (the open document), `settings`, `error`,
  `notice`, `fail`, `notify`, `person`, `savingBattery`; and `scope`, the open workspace's ([1000](1000-what-the-review-of-21-december-found.md)
  R6: made anew as another is chosen, holding what is that workspace's alone; a late answer asks it `isOpen()`).
- **Late-bound members**, given by the composable that makes them as it is made (`state.give({ … })`): `refreshTree`
  and `layoutRestored` (the file list), `drafts()` (new files), `renaming()` and `settleCutOff` (renames),
  `followRename` and `keepLayout` (the tabs' places), `select` (the pane commands), `fileOps()` (what is
  done to files, fileOps.ts: made by App.vue as a workspace opens, let go of as it closes). Each is a function
  bound at the call, so a composable may take it apart as it is made; one called before it is given throws, naming it.

App.vue makes it (`makeShellState`) once the panes and `person` are there, and provides it at its root
(`provideShellState`). A composable takes it with `useShellState()`: in App.vue's own setup (where `inject` sees only
what a parent provided, the state is found by the component that provided it), in any component under it (`inject`),
and nowhere else, where it throws saying so. A test calling a composable outside a component makes one with
`testShellState({ … })` (no workspace, no files, one empty pane, late members doing nothing, until given) and calls the
composable inside `withShellState(state, () => …)`.

**Switched to it:** `useWorkspaceTree`, `useNewFiles`, `useRenames` (which takes no options now) and `useTabPlaces`.
Each takes only what is its own as options, and gives its late members. Then, as a series ([0831](0831-what-the-core-audit-of-15-december-found.md)
R9): `useMayMake`, `useDocumentNotices`, `useVersions`, `useListedFiles` (`byPath` moved to shellState.ts, which makes
the files by path, so that the two do not import each other), `usePaneAccess`, `useWorkspaceSync`, `useWorkspaceActions`
(the hub's list and the one chosen, which it changes, still its options), `useExternalOpen`, `useBrowserTrail`,
`useAppCommands`; and the adapters App.vue built inline, made from the state: `makePaneApp` (paneApp.ts),
`makeNavApp` (navApp.ts), `makeFeatureApp` (featureApp.ts). Then (0831 R9b): what is done to files, out of FileActions.vue into fileOps.ts, given through the state (`fileOps`)
where it was reached by the component's template ref (which did nothing while it was not drawn), the component drawing
only its dialogs and menus; and `useDeviceFeatures`, `useWorkspaceKeys`, `useYou` (your settings, which it reads and
applies, still its options), `usePeopleSignedIn`, `useAppKeys` (the last file action undone through `fileOps` too),
`useWindowRow`, `useRooms` (a file's type, as the page opens it, still its option), `useShownFiles`, `usePaneCommands`
(which gives `select` itself now), `usePaneViews` and `useFolderViews` (`openTarget`, the pane commands' made after it,
still its option: it opens any tab, not a file as `select` does). `useThemeKeeper` and `useBlockDownloads` were no
composables: each sets what its module holds (the keeper of your themes; the host's downloads for block renderers), and
is named for it now, `setThemeKeeper` and `installBlockDownloads`. `useYoursOpener` went with 0702's openedYours.ts.
App.vue lost 34 option lines and the lambdas of the cycle in R9, and went from 1,951 lines to 1,912 in R9b.
Behaviour is the same: each member is the same ref or function as before, and each late one was called, as before, only
after the composable that gives it was made.

## The rule

- **A new composable takes `ShellState`** (`useShellState()`) for what it holds, and options only for what is its own.
  What a later composable gives that an earlier one needs becomes a late-bound member, not a lambda threaded by App.vue.
- **The older composables are switched over**, one at a time, each in its own merge, its test (if it has one) given
  `withShellState`. (At first they were to switch only when a chat was already editing one for another reason, never
  in a sweep: that held for the moment this record was written, while other chats worked in these files. The owner
  lifted it on 2026-12-15: the switch-over is work of its own, done as a series.)
- A switched composable is crossed off the list below, in this record.

## What is left (as of this record)

Composables still given shared state by hand in App.vue, with what they take of it. Made **before** the state, as
parts of it, and so staying as they are unless the state is made earlier: `useNotices`, `useWorkspaces` (`settings`,
`editingSettings`, `error`), `usePanes`, `useDeviceBudget` (`hubApi`); and `useFormats` (`workspace`), `useNameInFiles`
(`settings`), `useElsewhere` (`hubApi`, `hub`, `chosen`, `person`) and `useDocumentTabs` (`layout`; the drafts), made
before it too.

Made after it, and staying with options:

- `useFeatureHost`: its options made from the state by `makeFeatureApp` (featureApp.ts, 0831 R9), but `person` (the
  features' `Person` has its colour always); the runtime itself takes options, as its tests make it outside a window.
  *Answered in the item itself: it stays with options.*
- `usePageAlone`: whether a document is shown, open and of a type the page opens: the open document's `path` with its
  type, which the state does not hold, read as one. *Answered in the item itself: it stays with options.*

## Also here

language-en's `sources.ts`, which finds the words `pnpm english` writes into en.json, globbed only
`packages/*/src/strings.ts`: the core's sections split into `packages/client/src/strings/*.ts` (0613 §5) were in en.json
only because strings.ts imports them. It globs `packages/*/src/strings/*.ts` too now, so a section strings.ts no longer
imports (or `common` leaving strings.ts) keeps its words. en.json is unchanged by it.
