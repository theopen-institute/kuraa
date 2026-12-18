---
status: done
area: process
changes: [0841, 0884]
---
# 0885 · Spikes, compat and own-components in their folders

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0886](0886-how-kuraa-is-made-under-dev.md).
<!-- /made -->

**Status: decided by the owner (2026-12-18); built.** Shown the root after [0884](0884-the-fixtures-among-the-tests.md),
asked whether its folders could be reorganized or combined, and told which three could move and what each move would
cost: *"move spikes to docs, move compat to contracts, and move own-components to core."*

## What it was

Twelve folders at the root. Six were the structure ([0844](0844-packages-by-what-they-are.md): `apps/`, `core/`,
`contracts/`, `components/`, `tools/`, `docs/`), three the tools' conventions (`scripts/`, `tests/`, `patches/`), and
three each held one thing that had a home among the six: `spikes/`, the scripts run by hand before a decision, kept as
its evidence; `compat/`, only `declarations/`, the published contracts' declarations as committed at the last release
([0808](0808-every-published-contract-held-to-the-last-release.md)); and `own-components/`, the one package that lists
Kuraa's own components for the programs ([0841](0841-kuraas-own-components-made-from-their-manifests.md)). 0884 §3 had
left `spikes/` and `compat/` at the root, each for a reason: a spike is runnable code, not documentation; a move of
`compat/` needs the old path read for every release before it. 0841 had put `own-components/` outside the packages, as
none of Kuraa's parts but the list of them.

## Decided

1. **`spikes/` is `docs/spikes/`.** A spike is kept for what it found, beside the record it informed, and nothing runs
   it: so it is the docs' by what it is for, runnable or not. Each is still installed on its own (`pnpm install
   --ignore-workspace` in its folder) and linted under its own looser rules (`eslint.config.js`, by its new path); its
   run lines and the links in its READMEs say the new path. *Built.*
2. **`compat/` is `contracts/compat/`.** The declarations are the contracts' own, as committed with them, so they sit
   beside the kits they are made from. `contracts/*` in `pnpm-workspace.yaml` passes it over, as it has no
   package.json; the tools that go through every package (`scripts/package-folders.mjs`) do the same. The check
   (`scripts/compat.ts`) reads a release's declarations from wherever that release kept them, `contracts/compat/` now
   and `compat/` before this, so every earlier release is still compared from its tag; this is no transition to drop,
   as 0844 §4 reads a package from `packages/` in a revision before it. *Built.*
3. **`own-components/` is `core/own-components/`.** It is the core's by 0844 §2 (no manifest, no contract, no tool),
   and nothing of 0841's argument moves with it: the lint that keeps the core from importing a feature still names
   `@kuraa-writer/own-components`, and its own rule (the kits alone, never the core) follows it by path. `core/*` in the
   workspace, `tsconfig.json` and the test globs take it in; its made lists (`made/`, git-ignored) are written there;
   what imported it by a relative path (the browser specs, the host's test of it, `pnpm dev`, merge-history) says the
   new one. Its name does not change. *Built.*
4. **The decision records keep the paths they were written with** (0844 §5): each says what was, then. The wiki
   ([Developing Kuraa](../wiki/Development.md)), `CLAUDE.md`, the code's comments and the configuration say where they
   are now.

The root holds nine folders after this: the six of the structure and the three conventions.
