---
status: done
area: process
changes: [0844, 0884, 0885]
---
# 0886 · How Kuraa is made, under dev/

**Status: decided by the owner (2026-12-18); built.** After [0885](0885-spikes-compat-and-own-components-in-their-folders.md),
asked whether `tools/`, `tests/`, `scripts/` and `patches/` deserved the root or could be consolidated coherently;
shown two layouts, one by what ships against how it is made and one by audience: *"do A."*

## A principle withdrawn

[0884](0884-the-fixtures-among-the-tests.md) §3 argued against a `dev/` folder as "a folder named for who uses them …
a word that says only what its contents are not", generalising [0844](0844-packages-by-what-they-are.md). The owner,
shown that argument: *"This was for components in a very narrow way. Remove it as a general principle."* 0844 said
only that `packages/` was pnpm's word for anything with a package.json and hid three kinds of package inside. A
grouping is judged by whether its contents belong together, not by whether its name says an audience.

## What it was

Nine folders at the root after 0885. Four were Kuraa by role (`apps/`, `core/`, `contracts/`, `components/`), one its
documentation (`docs/`), and four what a reader of the root could not place without knowing the conventions:
`scripts/`, the repository's own tooling, 46 files flat; `tests/`, the browser specs, the format tests' helpers and
the fixtures; `tools/`, the three packages a component author receives; `patches/`, pnpm's patches to dependencies.
The last four are how Kuraa and its components are made and checked, and had no folder of their own.

## Decided

1. **`dev/` holds how Kuraa is made: `dev/scripts/`, `dev/tests/`, `dev/tools/`, `dev/patches/`**, each as it was.
   `tools/` goes in too: its packages are development tooling for a component as the scripts are for Kuraa; that
   they are published to authors does not change what they are. Their names and the `kuraa-component` command do not
   change. *Built.*
2. **Every path follows.** The workspace's globs (`dev/tools/*`, `dev/tests/fixtures/*`), the one list the tools go
   through (`dev/scripts/package-folders.mjs`: `dev/tools` among Kuraa's own, `dev/tests/fixtures` after them), the
   typecheck's and lint's globs, vitest's and Playwright's, the CI workflows, the patches' paths (and `patchesDir`, so
   that `pnpm patch-commit` writes to `dev/patches/`). A script's `ROOT` from its own place is one level further up;
   what a moved file reached outside `dev/` by a relative path reaches it with one more `../`, and what reached a
   moved file from outside says `dev/`. The lockfile's entries moved with the packages. *Built.*
3. **The repository's settings for merge-to-main** (`git config claude.mergeIndependent`, `claude.tidyMerge`) name
   `scripts/merge-independent.mjs` and `scripts/decisions.mjs`; they are the owner's to set, to
   `dev/scripts/…` with the old path as a fallback while branches made before this are merged.
4. **The decision records keep the paths they were written with** (0844 §5): each says what was, then. The wiki
   ([Developing Kuraa](../wiki/Development.md)), `CLAUDE.md`, `areas.md`, the code's comments and the configuration say
   where things are now.

The root holds six folders after this: `apps/`, `core/`, `contracts/`, `components/`, `docs/`, `dev/`.
