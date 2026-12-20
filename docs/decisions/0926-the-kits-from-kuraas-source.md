---
status: done
area: components
changes: [0196]
---
# 0926 · The kits from Kuraa's source, until they are on npm

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0928](0928-the-kits-in-each-release.md).
<!-- /made -->

**Status: decided by the owner (2026-12-19); built.** Asked what publishing the contracts to npm would give over
building against Kuraa's source on GitHub, the owner: *"we'll keep preparing for the npm release but not do it yet. In
the meantime, as much as possible the base kuraa code should make possible what the npm package later will."*

## What was there

Every package an author needs was ready to publish (0196 step 3, 0434): 32 of them, the kits, the editor's contract,
Kuraa's components' own contracts, the look's `feature-ui`, and `component-test`, each with a `publishConfig` (its
built `dist/` and declarations) and kept `private: true`. Two tests packed some of them with `pnpm pack` and built a
component outside the repository from them, so it was known to work. But an author had no way to do it: the template's
README said to build and test inside Kuraa's repository until the kits were published.

## What npm would give, and what is given now

| npm would give | Given now, from the source |
| --- | --- |
| A component in a repository of its own | `pnpm kits --out <folder>` packs every package as npm would serve it (its publishConfig's exports, its `workspace:` ranges made versions); `npm install --save-dev <folder>/*.tgz` installs them in the author's component |
| A version to build against | The kits packed at a release's tag (`git checkout v0.34.0`), each at the version its points make (`kit-versions.mjs`), the same version npm will have; `kits.json` says the commit, the tag and whether there were changes not committed |
| Declarations that say what a point offers | The same `dist/*.d.ts` |
| A test of the component on a real host | `component-test`, packed with the rest, its host built in |
| No change when it moves to npm | The same package names and versions: the author replaces each file in `devDependencies` with its version, and nothing in the code changes |

What only npm gives stays for the release: a download without a clone of Kuraa, and tools that watch a registry for
updates (Renovate, Dependabot).

## Decided

1. **`pnpm kits`** builds and packs every package an author installs (those `build:contracts` builds, and
   `component-test`) into `dist/kits/`, or the folder `--out` names, writing `kits.json` beside them. *Built.*
2. **The tests that build a component outside the repository pack by the same function** (`packKits` in
   `dev/scripts/kits.mjs`, which takes over `dev/tests/kits-built.ts`'s lock), so what they prove is what an author
   gets. *Built.*
3. **The template's README says how**: the kits from a clone at a release, installed with npm; its test script
   `vitest run` outside the repository. Tried by hand as an author would: the template copied out of the repository,
   the kits installed by npm from the packed files, built and tested. *Built.*

## Later

- **The packed kits attached to each GitHub release**, so that an author needs no clone: the same files, made by the
  release. Left for the owner, as it is the first copy of the contracts that leaves the repository.
  *Done in [0928](0928-the-kits-in-each-release.md).*
- **Publishing to npm**, as 0196 step 3 has it, when the owner says.
