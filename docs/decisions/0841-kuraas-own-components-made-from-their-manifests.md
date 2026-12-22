---
status: done
area: components
changes: [0427, 0634]
---
# 0841 · Kuraa's own components made from their manifests

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0885](0885-spikes-compat-and-own-components-in-their-folders.md).
<!-- /made -->

**Status: decided by the owner (2026-12-16); built.** Asked whether `features`, `formats` and `run-components` were
anything but lists, and shown that what they hold follows from the components' manifests but for one choice of the
phone's: *"Should we encode the exceptions into the component's package.json so they're not really exceptions
anymore?"*, then *"let's get those three lists out of the packages directory. If they can be built from existing data
and dropped as an encoded cache, we should do it."* Of where the made lists live: made on install, not in git.

## What it was

Since [0634](0634-the-host-without-kuraas-own-formats.md) the host has no component of its own: whoever starts it passes
them. Three packages listed Kuraa's own for every program that does, by hand:

- **`@kuraa-writer/features`**: the host halves of the components every runtime runs (`standardFeatures`), their
  manifests and the page-only components' (`standardManifests`, also `/manifests`, JSON alone), and every page half by
  its id (`/client`, `standardFeatureClients`);
- **`@kuraa-writer/formats`**: the document and shown types (`standardTypes`), the formats' page halves (`/editor`,
  `standardPages`), their services and manifests (`/host`);
- **`@kuraa-writer/run-components`**: the host halves Node's programs add (`nodeFeatures`), among them what runs code
  (`codeFeatures`) and the kinds of device (`deviceKinds`), with their manifests.

A new component was carried once someone added it to the right list, in the right place. And the lists said one thing
the manifests did not: three components that run under Bare (`render-pandoc`, `voice-cloud`, `voice-kokoro`) were in
the list for Node's programs, and the phone added them back by hand (`packages/host-bare/src/phone.ts`).

## What follows from the manifests

Everything the lists hold but their order. Of every component in `packages/` with code (a `host` or a `page` in its
manifest; [0839](0839-the-example-component-among-the-fixtures.md) put the example, which Kuraa never ships, in
`fixtures/`):

- **Its parts**: its host half (the manifest's `host` module's default export) and its page half (its `page`
  module's), as the host's loader takes a component from elsewhere ([0196](0196-components-from-elsewhere.md),
  `component-packages.ts`).
- **Where it runs**: its `runtimes`.
- **Whether it is a format**: its host half a format (`isFormat`), as the loader tells one; its type that format's
  `type`, its service the format's `service`. In the page, a format's page half carries its type too.
- **Whether it is a provider to a broker** ([0427](0427-run-kits-kinds-become-brokers-points.md)), and which, by the
  point it requires:
  - **what runs code**: `kuraa.run.engines`, `kuraa.run.environments`, `kuraa.run.tools`, `kuraa.run.renderers`;
  - **a kind of device**: `devices.kinds`;
  - **a reference source**: `references.sources`;
  - **a voice**: `read-aloud.voices`;
  - **a block renderer**: `kuraa.block`.

The lists' groups are those facts, exactly as they were:

| Name, as before | What it is |
|---|---|
| `standardFeatures`, `standardManifests` | the host halves of the components that are no format and no provider; the manifests of those and of the page-only components |
| `codeFeatures`, `codeManifests` | the providers of what runs code |
| `deviceKinds`, `deviceKindManifests` | the providers of a kind of device |
| `nodeFeatures`, `nodeManifests` | every provider that runs under Node |
| `standardTypes`, `standardFormatServices`, `standardFormatManifests` | the formats' types, services and manifests |
| `standardPages` | the formats' page halves |
| `standardFeatureClients` | the page halves of the components that are no format and no block renderer, by id |

**The phone's three are no exception.** The phone passes the standard components and every provider that runs under
Bare, which are those three. Its hand-added line goes.

## Decided

1. **The lists are made from the manifests, at install, and kept nowhere.** `scripts/own-components.mjs` reads every
   component's manifest in `packages/` and writes the modules that import their parts into
   `own-components/made/`, which git ignores. `pnpm install` runs it (`postinstall`, beside libgit2's pin), so every
   checkout, worktree and CI job has it before anything is typechecked, run, tested or built. Lint checks that it is as
   the manifests make it now, and says to run `pnpm install` where a manifest changed since.
2. **`@kuraa-writer/own-components`** (`own-components/`, outside `packages/`: it is none of Kuraa's own parts, but
   what the programs carry of them) holds only what sorts the made modules into the groups above: no list. Its entries
   split as the lists did, so that no bundle takes what its runtime cannot load:
   - `.`: the manifests alone, JSON (the page reads them; a host knows Kuraa's own by them without their code);
   - `./node`: the host halves that run under Node, sorted, with the formats;
   - `./formats`: the formats' host halves alone, for what needs Kuraa's formats and no other code (the host's tests);
   - `./bare`: the same for Bare (the phone, and the Bare host's tests and measurements);
   - `./page`: the page halves, the formats' with their types.
   The names stay, so that the programs, tests and specs that import them change only the module they import from.
3. **Each program passes the groups it passed**, now read from the facts: Node's programs (the command line, the
   desktop app, a server's own hub, the browser specs' host) the standard components and every Node provider; the phone
   the standard components and every Bare provider; a server device the standard components, what runs code, and the
   kinds of device only where it keeps its people's credentials ([0385](0385-a-seat-keeps-its-persons-devices.md));
   the page every page half.
4. **The three packages go**: `packages/features`, `packages/formats`, `packages/run-components`. The core's lint that
   kept the host from importing them keeps it from importing `@kuraa-writer/own-components`.
5. **Order is the one thing stated apart: `own-components/src/order.ts`, ids alone.** It does not follow from the
   manifests, and it matters: the host lists components in the order it is given their manifests, and what they
   contribute follows it, so that a made list in its folders' order would have moved Settings' sections (the editor's
   from first to last), the menus, the inspector's sections, the Library and Devices, a slot's first provider, and the
   editor's plugins, whose keymaps go first. The order names each component once, as the lists had them; which
   components there are, and what each is, still comes from the manifests alone, and one it does not name stands after
   those it does, in its folder's order. A test holds that it names only components there are. Every made group is in
   the lists' old order but one: the phone, which listed Cloud voices before Kokoro, lists them as Node's programs always
   have, Kokoro first. *Since [1000](1000-what-the-review-of-21-december-found.md) M5 the order comes from the manifests
   too: each says which it comes right after (`after`).*

## Not decided

- Whether a server device should take the voices and the block renderers. It never did: the run components were given
  to one by what runs code and the kinds of device alone, and no record decides about the rest. (Reference sources it
  does not take: 0385.)
- Whether a component in `packages/` that is not ready should be able to say so (`"carried": false`), now that every
  one with code is carried.
- Whether what is shown in an order should say its place in its contribution (a menu item's, a Settings section's, a
  view's), rather than follow when its component was loaded; then `order.ts` could go, and a component from elsewhere
  would take its place among Kuraa's own as they do.
