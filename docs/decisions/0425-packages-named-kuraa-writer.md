---
status: done
area: process
---
# 0425 · Kuraa's packages named @kuraa-writer

Revises the name every workspace package has had since the first: `@kuraa/*`. Comes before publishing the kits
([0403](0403-one-manifest-versioned-points.md), [0417](0417-feature-5-shell-and-surfaces.md)).

**Status: built.**

## The owner's decision

The npm organisation `@kuraa` was taken, so the owner registered **`kuraa-writer`** (6 December). A published package's
name is what a component imports (`@kuraa-writer/feature-kit/client` in its code, and so in the page's import map and the
host's shared modules), so the names in the repository have to match the scope before anything is published. The owner
chose to rename **every** workspace package, not only the published ones (the kits, `component-test`,
`component-fakes`, the editor's contract), so that no package's name says which ones are published.

## What changed

- **Every package** is named `@kuraa-writer/<name>`, as is every import, dependency, `--filter` (in the scripts and
  CI's workflows), the shared modules' table (`packages/feature-kit/shared-modules.json`) and the lists made from it,
  the lint patterns (`eslint.config.js`), the scripts' patterns that read a package's name (`shared-table.mjs`,
  `contract-types.mjs`, `apps/web/shared-modules.ts`, the kits' `tsup.config.ts`), the component template, the tests
  that install the packed kits as a component from elsewhere would (into `node_modules/@kuraa-writer/`), and the
  wiki's pages.
- **Nothing else is renamed.** The app, its command (`kuraa`), its folders (`.kuraa/`), points' and services' names
  (`kuraa.page`, `shell.views`), the CLI `kuraa-component` and the host's line prefix `@kuraa ` (the desktop app's
  pipe) keep theirs. These are Kuraa's names, not npm's.
- **Decision records keep the names they were written with**, as history (up to 0424). The exception is
  [0423](0423-the-editor-a-component-its-contract-apart.md), decided but not yet built, which now uses the names it will
  be built with.

## What it costs

Nothing is published yet, and no workspace stores a package's name (manifests name points, not packages), so no
person's data changes. Branches made before the rename conflict wherever they import: renaming `@kuraa/` to
`@kuraa-writer/` in their changed lines resolves them.
