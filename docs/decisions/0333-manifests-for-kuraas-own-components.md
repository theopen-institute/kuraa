---
status: done
area: components
---
# 0333 · Manifests for Kuraa's own components

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0972](0972-the-rest-of-the-audit-closed.md).
<!-- /made -->

> Follows the second review of the core (3 December 2026, kept outside the repository): its section 4's row "Kuraa's
> own components have no `kuraa` manifest … give them manifests, and make the standard lists names of packages".
> Interprets [0196](0196-components-from-elsewhere.md) (components from elsewhere) for Kuraa's own.

**Status: built (the manifests, and the check); the standard lists stay imports, below.** The owner: *"create manifests
for Kuraa's components"*.

## Why

A component from elsewhere is a package whose `package.json` says what it is (`"kuraa"`: its id, its host and client
modules, the contracts it was written for), and the host checks all of it before it runs a line: the contracts against
its own, each id it brings against those already taken, its client module there. Kuraa's own components were none of
this: only `language-en` had a manifest. They were imported by the hosts directly, so the path a third party's
component takes was tried only by a few test fixtures, and nothing said which contracts each of Kuraa's was written for.

## What is built

- **A manifest in each of Kuraa's 47 component packages**: the 31 features (`feature` 4.3; host `./src/index.ts`,
  client `./src/client.ts`), the 9 run components (`run` 4.0 and each kind they bring: `run.code`, `run.syncs` and so on), the 5
  formats and Office (`format` 3.0, Office also `run` 4.0 with `run.formats`), and the Mermaid block renderer (`block`
  1.1, a client alone).
- **What a manifest names gives its components** as one from elsewhere does: the module's default export. Each
  feature's `index.ts` and `client.ts` default-export the feature and its client half; each format has a host half
  (`src/component.ts`: the type, made with `defineFormat`) and a page half beside its editor or view
  (`src/editor/component.ts`, `src/view/component.ts`: the type and its module). A lint rule of its own lets a format's
  `component.ts` use editor-kit, and still not its editor or view.
- **The check** (`packages/host/test/own-components.test.ts`): every package the standard lists are made of has a
  manifest (but the contracts and the kernel); all of them, loaded by name through `loadComponents` as packages from
  elsewhere are, load with no problem and bring exactly what the standard lists give the hosts (features, run
  components, document and shown types), each feature's and format's page half found; each manifest names the kinds of
  run component its package brings, and only those. A component of Kuraa's that its manifest does not describe, or a
  contract moved on without its manifest, fails it.

## What stays: the standard lists as imports

The review asked for the standard lists to become names of packages, loaded as a third party's are. The hosts that
ship do not load packages by name: the desktop app's and the server's host are bundles (scripts/host-shared.mjs), the
phone's host a Bare bundle, and the page is built by Vite, with Kuraa's own client halves in it. Loading Kuraa's own by
name would mean shipping each as files beside the bundle, and the page fetching some thirty modules of its own as it
starts, offline in the desktop app. That is a change to every build for no change a person sees; so the lists
(`standardFeatures`, `standardRunComponents`, `standardTypes`, the page's) stay imports, and the test above keeps them
and the manifests saying the same.
