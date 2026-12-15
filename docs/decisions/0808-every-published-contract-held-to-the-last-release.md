---
status: done
area: components
changes: [0434]
---
# 0808 · Every published contract held to the last release

**Status: done (0792 R7, branch kits-tidy).** The architecture review of 15 December (0792, R7) found that the release
check of the kits ([0434](0434-feature-kit-split-by-part-old-majors-served.md) §7) declared the kits alone, while
components import more than the kits by name: the type of lines (`@kuraa-writer/text-type`), the editor's points
(`@kuraa-writer/editor/contract`), feature-ui's look and Vue components, and the `/contract` of each component that
others build on (annotations, coding, devices, the library, …). A change to one of those that broke a component built
against the last release was not said anywhere.

## Decided

1. **Every contract shared with components and published is declared and compared as a kit is.** The list is the
   table of what is shared (`packages/host/shared-modules.json`, every module of Kuraa's own not marked
   `published: false`), the same one their declarations are built from (scripts/contract-types.mjs): its packages
   after the nine kits. Each one's bundled declarations are committed in `compat/declarations/<package>/` (a Vue
   component's as `FileIcon.vue.d.ts`, a folder's entry as `header-form/index.d.ts`), its imports of the others made
   relative, and its points in `kits.json`: those its manifest provides (a component's `kuraa.provides`), or, for the
   editor's contract, which has no manifest, its `POINTS`. So a component's point no longer served is said as a kit's
   is. *Built.*
2. **The kernel is not declared.** It is published in no package of its own: each kit and contract builds it in, so
   what of it reaches a component is in that kit's or contract's declarations, compared there; and a component carries
   its own copy of the rest.
3. **What is not yet published is still told, not refused.** Every one of these packages is `"private": true` today,
   as every kit is: 0434's rule holds for them too ("merit over compatibility" until the first publish, the owner's), so
   their breaks are told, and `--strict` refuses them. The check refuses from the release whose baseline has the
   package published. The newly declared packages are compared from the first release that carries their declarations;
   until then nothing of theirs is told (the last release has none to compare with).
4. **A point's minor going up is no break.** A kit's `POINTS` (and `SERVED`) were compared by their types, whose
   versions are literal (`'kuraa.host': '6.4'`), so every minor since the last release was told as a break of
   `POINTS`, and would have been refused once the kit is published. They are compared as points, through `kits.json`
   (every point offered still served), and only held to be there as any run-time export is. *Built.*

## What it asks of a change

A change to any of these contracts, not only to a kit, is followed by `pnpm compat --write` and commits
`compat/declarations/`, or CI's Check fails (`compat/declarations/ is not the kits' declarations now`). The check now
reads feature-ui's Vue components too (vue-tsc rather than tsc), about 20 seconds on a Mac.
