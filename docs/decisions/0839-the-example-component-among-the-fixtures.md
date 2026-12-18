---
status: done
area: components
---
# 0839 · The example component among the fixtures

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0844](0844-packages-by-what-they-are.md) and [0881](0881-the-fixtures-among-the-tests.md).
<!-- /made -->

**Status: decided by the owner (2026-12-16), built.** Told that the example component is a test fixture that only
`pnpm test:e2e` loads, and what moving it out of `packages/` would cost the tools: *"The fact that it's a demo of a third
party component is all the more reason to move it."*

## What it was

`packages/feature-example` (marks, `@kuraa-writer/feature-example`) is the component that drives every hook a component
has, and the one authors copy ([0426](0426-every-component-sealed.md)). It sat among Kuraa's own packages, though Kuraa
never ships it: the host's tests, the Bare host's test and the browser specs load it (`apps/web` in `e2e` mode only).

The tools that go through every package listed `packages/` for them, and so took it for one of Kuraa's own: the lint
that seals each component and the rules for every package's sources (`eslint.config.js`), the manifests' "may"
(`scripts/may-lists.ts`), the sizes from the page's scale (`scripts/theme-scale.mjs`), the kits' peer ranges
(`scripts/kit-versions.mjs`), the specs a change reaches (`scripts/e2e-for.mjs`), the names the specs look for
(`scripts/stale-specs.mjs`), and component-test's check of the versions manifests say. Moved without them, it would have
been checked by none of them.

## What it is now

- **It is `fixtures/feature-example`**, beside the repository's other fixtures (the corpus, a platform's ids, the
  signer's vectors), apart from Kuraa's own as a component from elsewhere would be. Its name and package are as they
  were. `pnpm-workspace.yaml` takes `fixtures/*` (a folder there without a `package.json` is no package), and the
  typecheck and vitest take `fixtures/*/src` and `fixtures/*/test`.
- **The tools find packages through one list**, `scripts/package-folders.mjs`: `PACKAGE_FOLDERS` (`packages`,
  `fixtures`) and `workspacePackages()`, each package's folder name, its place and its path. The tools above take it, so
  the example is sealed, its "may" and its versions checked, its names read and its specs found as before. Where a tool
  reads a kit or a package of Kuraa's own by name (the kits' declarations, compat, the shared modules' table), it reads
  `packages/` as before: the example is none of those.
- `stale-specs` counts a folder of `fixtures/` as sources only where it is a package; every folder of `packages/` and
  `apps/` as before.

No behaviour changes, in the app or in what the checks hold anything to.
