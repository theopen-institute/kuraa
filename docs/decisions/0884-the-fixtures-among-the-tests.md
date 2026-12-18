---
status: done
area: process
changes: [0844, 0839]
---
# 0884 · The fixtures among the tests

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0885](0885-spikes-compat-and-own-components-in-their-folders.md) and [0886](0886-how-kuraa-is-made-under-dev.md).
<!-- /made -->

**Status: decided by the owner (2026-12-18); built.** On a look at the root for what else only development uses
(`tests/`, `fixtures/`, `spikes/`, `compat/`): *"move fixtures under tests."*

## What it was

[0844](0844-packages-by-what-they-are.md) put every package at the root by what it is, and left beside the four
folders what is not a package of Kuraa's own: the programs, the own components, and `fixtures/`, the test data (a
corpus of documents, source files, the signer's vectors, a platform's ids) and the example component as from elsewhere
([0839](0839-the-example-component-among-the-fixtures.md)). The browser specs and their helpers were in `tests/`,
reading the corpus from `../fixtures/`. Two folders at the root for one thing, what the tests read, and the one named
`fixtures` said nothing of the tests it serves.

## Decided

1. **`fixtures/` is `tests/fixtures/`**, beside the browser specs (`tests/e2e/`) and the helpers the format tests
   share (`tests/format-helpers.ts`, `tests/format-suite.ts`, `tests/kits-built.ts`). The fixtures exist for the
   tests alone: the corpus for the formats' suite, the vectors for the signer's and the host's, the ids for the iOS
   plugin's, the example component for the host's tests and the browser specs (`pnpm test:e2e` only; never shipped).
   So they are the tests' by what they are, as 0844 places things, and the convention elsewhere. *Built.*
2. **The example component stays a package of the workspace** where it is (`tests/fixtures/feature-example`):
   `pnpm-workspace.yaml` lists `tests/fixtures/*`, and the one list the tools go through
   (`scripts/package-folders.mjs`, 0844 §4) names `tests/fixtures` after the four of Kuraa's own. Its name does not
   change (`@kuraa-writer/feature-example`); what imports it by name changes nothing. A folder of `tests/fixtures/`
   without a package.json is a fixture of another kind, as before. *Built.*
3. **The other three stay at the root**, each for a reason of its own. `tests/` is what checks Kuraa. `spikes/` is
   runnable code that was tried and kept, with dependencies of its own: not documentation, so not `docs/`'s. `compat/`
   is what the published contracts promised at the last release ([0808](0808-every-published-contract-held-to-the-last-release.md)),
   read back from the release tags by its check, so that a move would need the old path carried for every release
   before it; a folder of them named for who uses them, `dev/`, would be the `packages/` 0844 removed, a word that
   says only what its contents are not. `tools/`, despite its name, is what component authors receive, and stays.
4. **The decision records keep the paths they were written with** (0844 §5). The wiki
   ([Developing Kuraa](../wiki/Development.md)), the code's comments and the configuration say where the fixtures are
   now; the records that said `fixtures/` say what was, then.

## What moved with it

The paths in `.gitattributes` (the corpus's and source files' line endings kept as they are), the workspace's list,
`tsconfig.json`, `vitest.config.ts`, `eslint.config.js`, the signer's tests (Rust's `include_str!` of the vectors) and
the script that writes them, the host's and the iOS plugin's tests, the scripts that go through the packages
(`package-folders.mjs`, `e2e-for.mjs`, `stale-specs.mjs`), and the lockfile's links.
