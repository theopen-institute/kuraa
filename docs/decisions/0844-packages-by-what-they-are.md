---
status: done
area: process
changes: [0839]
---
# 0844 · Packages by what they are

**Status: decided by the owner (2026-12-16); built.** Shown that `packages/` held three kinds of package (the core, the
contracts, the components) and a few tools: *"I would like to break packages into core, contracts, and components, just
for clarity of organization."* Of where: at the root, beside `apps/`.

## What it was

Every package of Kuraa's own was in `packages/`, 87 of them side by side: the host beside the comments, the kits beside
the formats. What each was could be told only by reading it: a manifest made a component, a kit's name a contract.

## Decided

1. **Four folders at the root, by what each package is**, beside `apps/`, the programs, as one more division by role:
   - **`core/`**: what runs Kuraa, private to it: `kernel`, `host`, `client`, `session`, `session-prosemirror`,
     `server`, `host-bare`, `git-native`, `core-routes`, `editor` (the editor's points, 0418 §3), `drawing-check`
     (what a block renderer draws, checked by the host and the page before it is kept or shown: 0196 §8, 0331);
   - **`contracts/`**: what a component is written against, published and held to compatibility (0434, 0808): the kits
     (`feature-kit`, `host-kit`, `page-kit`, `platform-kit`, `theme-kit`, `language-kit`, `format-kit`,
     `prosemirror-kit`, `run-kit`), `text-type` and `feature-ui`;
   - **`components/`**: every package with a manifest (`kuraa` in its package.json): the features, the formats, the
     providers, the English pack;
   - **`tools/`**: what a component's author builds and tests with, and nothing Kuraa runs: `component-test` and
     `component-fakes` (published inside it). `drawing-check` was first put here by its name, and moved to `core/` once
     it was seen that the host and the page depend on it.

   `packages/` goes. At the root rather than inside it: `packages` is pnpm's word for anything with a package.json,
   and would only have held the four; and each package keeps its depth, so that a path to one changes by a word, not
   by a level.
2. **A package's group follows from what it is**: a manifest makes it a component; a kit, `text-type` or `feature-ui`,
   a contract; the rest are the core's but for the two tools, which no program depends on. A component's own contract (its `/contract`:
   annotations', coding's, format-pandoc's…) stays with its component: `contracts/` holds the packages that are
   contracts and nothing else.
3. **Names do not change**: `@kuraa-writer/host` is in `core/host`. What imports a package by its name, the published
   contracts and their compatibility check, the shared modules' table, change nothing.
4. **The tools find a package through one list** still (0839): `scripts/package-folders.mjs` names the four
   (`OWN_FOLDERS`) and the fixtures, and finds a package's folder by its name (`packageDir`) for what built a path to
   `packages/<name>`. What reads a revision from before this one (the kits' versions since the last release, the
   compatibility check's) reads a package where it was then, in `packages/`, where it is not where it is now.
5. **The decision records keep the paths they were written with**: each says what was, then. The wiki, the code's
   comments and the configuration say where things are now.

## Not decided

- Whether `templates/component`, the template for a new component, belongs in `tools/`. It is no package of Kuraa's own
  (an author copies it), so it stays where it is.
