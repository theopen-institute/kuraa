---
status: done
area: apps
---
# 0364 · A component's host half loaded under Bare

The first of the pieces [0358](0358-where-bares-time-goes.md) named before the desktop's runtime is decided (its gap 1,
§4's option A). A component from elsewhere (0196) brings a host half built with the shared modules left out (the
contracts and ProseMirror's, [shared-modules.json](../../packages/host/src/shared-modules.json)), which the host must give
it, its own copies, by name: ProseMirror compares a document type's nodes by identity. Under Node the host's resolve
hook gives them (`module.register`, host-shared.ts, shared-hook.mjs). Bare has no `module.register`.

**Status: built.** Under Bare a host half loads, given the host's copies; nothing changes under Node, nor on a phone.

## One function, the runtime's way behind it

`loadHostHalf(file, fresh)` ([host-halves.ts](../../packages/host/src/host-halves.ts)) is how component-packages.ts
loads a host half. By default it is Node's way, as before: the resolve hook registered, the module imported by its
address (fresh: at an address of its own). A runtime without that hook sets its own (`setHostHalfLoader`).

Bare's ([host-bare's host-halves.ts](../../packages/host-bare/src/host-halves.ts)) is Bare's own module loader
(bare-module's `Loader`, what `node:module` is under Bare), given:

- **`builtins`, a table the build makes** (build.mjs's `host-halves-table`): each shared module, resolved as the host
  resolves it (from the host, else through the feature contract, as host-shared.ts does), so that it is the very module
  the host's bundle uses (one copy each in the bundle: checked); and Node's modules by both names (`fs`, `node:fs`), as
  Bare has them, filled as for the host. Each got when a host half first asks for it.
- **a protocol that reads files**: everything else a host half imports (its own dependencies) read from its own folder,
  by real path, so that a package reached through a link is one module.

One loader for every component, as Node has one graph of modules; one of its own for a component loaded fresh (an
author's quick loop, 0196 step 11). The host of one workspace under Bare (host-bare's main.ts, what the Bare tests run)
uses it, and takes components by `KURAA_COMPONENTS`. The phone's hub does not: a phone loads none from elsewhere
(`withoutComponents`, 0196), and its bundle, which the iOS app links, is as it was.

Tried: bare.test.ts builds the example feature as a third party builds it, with nothing installed beside it, and the
host under Bare loads it, lists its two features, turns one on and answers it. It can have its contracts and ProseMirror
only from the host, and under Bare Node's way would stop at `module.register`.

## Shaped for B

Under Bare a host half reaches, by name, what the table holds and nothing more: the shared modules and Node's. That is
0358's option A shaped so that B can follow: narrowing the table to the host's own services (its files, programs and
fetch in place of Node's) would be B, with no change to components' manifests. Under Node the resolve hook cannot narrow
what a host half reaches; nor is either a boundary against a host half's globals (`process`, `Bare`): that would need a
realm of its own (0358 §4).

## Not done here

- The desktop under Bare (0358's gap 5) would set Bare's way in its own entry, as main.ts does.
  *Dropped: the desktop stays on Node ([0358](0358-where-bares-time-goes.md)).*
- Node's `module.registerHooks` (on the host's own thread) in place of `module.register`: not needed for this. *Decided against: not needed for this.*
