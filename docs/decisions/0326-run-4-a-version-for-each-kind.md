---
status: done
area: run
changes: [0196]
---
# 0326 · Run 4.0: a version for each kind, the Node-only helpers apart, the Lua filters engine-r's

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0403](0403-one-manifest-versioned-points.md) and [0427](0427-run-kits-kinds-become-brokers-points.md).
<!-- /made -->

> Follows the second review of the core (3 December 2026, kept outside the repository): the last row of its section 3
> ([0325](0325-what-the-core-still-read-as-markdown-or-git.md)) and its section 4's run-kit rows, which it says to
> bundle into the next major ([0245](0245-new-majors-of-the-contracts.md)). Changes [0196](0196-components-from-elsewhere.md)
> §3 (one `major.minor` per contract) for the run contract.

**Status: built (steps 1 to 3).** The owner, asked whether to open the next run major for the Lua filters: *"Start run 4 now"*.

## Why

- **One version for nine kinds.** The run contract versions engines, environments, tools, renderers, syncs, reference
  sources, devices, voices and format services as one. 0245 refused every engine, environment, tool and sync in the
  world for a change to devices. A component should be refused only for a change to what it is.
- **The main entry is Node's.** `findExecutable` (with `which`), `mappedView`, the workspace's file reading and writing
  and the scratch folders import `node:path`, `node:fs` and `which`, so whatever imports the contract's types imports
  them too.
- **The Pandoc Lua filters** (`linksLuaFilter`, `drawingsLuaFilter`) write Lua for one renderer's pandoc, engine-r's
  (R Markdown through rmarkdown). They are not contract; they were released in 3.0, so they go only with a major.

## Step 1: run 4.0 (built)

### The base, and a version for each kind

The run contract is now a base and six kinds, each with its own `major.minor`:

| Contract | What it covers | Version |
|---|---|---|
| `run` (the base) | the component's shape (`RunComponent`, `defineRunComponent`), ids, credentials declared, acknowledgments, the helpers | 4.0 |
| `run.code` | engines, environments, tools and renderers, which meet through processes, policies and packages; runs (`RunRecord`, the `runs` service) | 1.0 |
| `run.syncs` | syncs | 1.0 |
| `run.references` | reference sources | 1.0 |
| `run.devices` | devices | 1.0 |
| `run.voices` | voices | 1.0 |
| `run.formats` | format services | 1.0 |

`defineRunComponent` stamps the base's version (`apiVersion`, `apiMinor`) and every kind's (`kinds`, as run-kit has
them: `RUN_KINDS`). The host takes a component whose base major is its own and whose base minor is no newer, and then
checks **only the kinds it brings**: each one's stamped major must be the host's, its minor no newer. A change that
breaks devices bumps `run.devices`' major alone; an engine built before it still loads. A package's manifest names them
the same way: `"contracts": { "run": "4.0", "run.devices": "1.0" }`.

What is added from now on is marked with its kind's version (`@since run.devices 1.1`), or the base's for the base
(`@since 4.1`). The `@since 1.n` to `3.n` marks stay as history: every one of them is in 4.0 and in each kind's 1.0.

### What moves

- **`@kuraa/run-kit/node`**: `findExecutable`, `mappedView`, `readWorkspaceFile`, `readWorkspaceFileSync`,
  `writeWorkspaceFile`, `emptyDir` and `emptiedDir`. The main entry imports no Node module (only Node's types, for a
  process's streams and bytes).
- **The Lua filters** are engine-r's (`packages/engine-r/src/lua-filters.ts`). `RenderLinks` and `RenderDrawing`, what
  a render request gives any renderer, stay in `run.code`.

### What a component written for 3.x meets

It is refused, as 0245's were: *"was written for version 3 of the run component API; this host speaks version 4.0"*.
None is known outside this repository; each of Kuraa's own is built with `defineRunComponent` and declares 4.0 and every
kind's 1.0 with no change of its own.

## Step 2: each kind a module of its own (built)

run-kit's one 2,300-line entry is now a module for the base and one for each kind, each served on its own path:

| Path | What it holds |
|---|---|
| `@kuraa/run-kit` | everything below, as before: what a component imported still resolves |
| `base.ts` (only through the main entry) | the versions (`RUN_API_VERSION`, `RUN_KINDS`), ids, credentials declared, acknowledgments, `RunComponent` and `defineRunComponent`, the helpers |
| `@kuraa/run-kit/code` | engines, environments, tools, renderers, processes, policies, packages, runs (`RunRecord`) and the core's `runs` service |
| `@kuraa/run-kit/syncs` | syncs, with `Sync` (which stood among the credentials) |
| `@kuraa/run-kit/references` | reference sources |
| `@kuraa/run-kit/devices` | devices |
| `@kuraa/run-kit/voices` | voices |
| `@kuraa/run-kit/formats` | format services |
| `@kuraa/run-kit/node` | the Node-only helpers (step 1) |

Each module's header names its version (`RUN_KINDS.devices`) and how what is added there is marked. The kinds import
one another's types only where a shape is shared (devices a reference source's `KeptFile`; voices and formats a
renderer's `RendererDownload`), so no kind's module loads another's code. Nothing a
component sees changes: no name was lost or renamed, and the published types are built from each module
(`scripts/contract-types.mjs`).

## Step 3: one home for the shapes the kits copied (built)

Four shapes were written out in more than one contract and kept the same by hand:

| Shape | Was in | Copies disagreed? |
|---|---|---|
| `SentComment` | run-kit (devices), feature-kit (client) | no |
| `commentMarks` | run-kit (code), feature-kit (host) | no |
| `drawingText` | editor-kit, and run-kit as `renderDrawingText` | no |
| `PackageResult` | run-kit (code), feature-kit (client), the client's own | yes: feature-kit's had `log` optional and no `restart`, though the client always gave both |

Each is now defined once, in the kernel (`packages/kernel/src/shared.ts`), and each contract gives the kernel's under
the name it had: no name was lost, and every contract builds what it takes from the kernel into itself, as feature-kit
and editor-kit already did (run-kit now does too, for `commentMarks` and `drawingText`). The kernel is the one package
all three contracts may import from. Run-kit's code module takes `SentComment` from the kernel, so it no longer imports
the devices' module at all.

What a component sees changes in one place: feature-kit's `PackageResult` now says what it was always given, `log`
always there and `restart` (`@since 4.3`, the unreleased feature minor). A feature only reads it, so none is affected.
