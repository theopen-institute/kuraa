---
status: done
area: formats
---
# 0634 · The host without Kuraa's own formats

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0841](0841-kuraas-own-components-made-from-their-manifests.md).
<!-- /made -->

> Does the rest of [0474](0474-what-the-core-still-held-of-components.md) §5 ("the host without Kuraa's own formats"),
> left by [0633](0633-the-servers-own-code-out-of-the-hub.md), and with it 0474 §2's last part (PDF.js out of the core's
> acknowledgments). Answers [0613](0613-what-the-core-review-of-10-december-found.md) §5's bullet "The host's default
> formats". Follows [0418](0418-the-core-the-shell-and-surfaces.md) §1: the core holds what two devices must agree on,
> not a list of Kuraa's components.

**Status: accepted; built.**

## What it was

Where whoever started a host gave it no `types` (or no `formatServices`), the host took Kuraa's own:
`@kuraa-writer/formats`' `standardTypes` and `@kuraa-writer/formats/host`'s `standardFormatServices` (format-office's
LibreOffice service). Four places in the host's source fell back to them (`host.ts`, `hub.ts`, `hub-components.ts`,
`component-packages.ts`), so the host's package depended on the list of Kuraa's formats, and through it on every one of
them, while features had long been given by whoever started it (0242).

And Kuraa's formats reached the hub as types, never as manifests, so the hub had no manifest of theirs to read what they
acknowledge: PDF.js, format-pdf's, stayed in the core's own list of acknowledgments (0474 §2).

## What it is now

### The host has the formats it is given

`HostOptions.types` and `formatServices` (and `HubOptions.hosts`' alike) have no default: a host given none has none,
a host of files with no document type. The host's source imports nothing of `@kuraa-writer/formats` (lint refuses it, in
the host core's rules, beside the format packages it already refused); `@kuraa-writer/formats` is one of the host's
devDependencies, for its tests.

Each program that starts a host gives Kuraa's formats, as it gives Kuraa's features and languages: their types, their
services and their manifests.

- the desktop app (`apps/tauri/src/host.ts`, each person's hub's `hosts`);
- the phone (`host-bare`'s `phone.ts`; its older single host, `main.ts`, its bench and `measure.ts`, types and services);
- the server (`packages/server`'s `startServer`) and its seats (`seats.ts`);
- the command line (`host-cli.ts`, since 0633 the server package's);
- the component kit's test host (`@kuraa-writer/component-test`'s `startTestHost`: "nothing else of Kuraa's but its
  formats", as it said), and `pnpm dev`'s scratch workspace (`scripts/dev.ts`).

The notes host gave its types already (0601 §2: Markdown alone). The your-settings host (`youStore.ts`) is given the
hub's types, as before, with its own type after them; it was given LibreOffice's service by the old default, and is now
given none, which it never used (it holds no office file).

`@kuraa-writer/formats/host` gains `standardFormatManifests`: each format package's `kuraa`, in `standardTypes`' order
(each format package now exports its `package.json`, as format-pandoc did). A program puts them among `manifests`,
beside the features' (as a format loaded from a folder has always had its manifest there): the host and the hub read a
format's manifest as any component's, and pass over what it does not bring (`brings.formats` names no feature).

### PDF.js format-pdf's own

format-pdf's manifest `acknowledges` PDF.js (the same name, licence, address and words: *Showing PDFs.*, in the
`editing` group). The hub reads it from the manifest, as it reads the editor's (0474 §2), and the core's list keeps a
place for it (`{ component: 'PDF.js' }`, where PDF.js was), filled while the format is loaded: in every program, always.
The client's string `acknowledgments.about.pdfjs` is gone (en.json made again). Settings › Acknowledgments shows PDF.js
as before, in the same place; its test id is a component's (`component-pdf-js`), no longer the core's (`pdfjs`).

### Nothing else changes

For a person using the app and for a server's operator the formats are the same, in the same order, with the same
service and the same acknowledgments. No kit contract changed: `acknowledges` in a manifest is 0474's.

## Tests

A host is started in about 250 places in the tests and the browser specs, each relying on the default. They are not
changed one by one: the tests take `startHost` and `startHub` from `packages/host/test/kuraa-host.ts`, which re-exports
the host's entry and gives Kuraa's formats (types, services, manifests) where a test names none, as the programs do.
114 test files and specs changed only the one import that brings `startHost` or `startHub` (`../src/index.js`,
`@kuraa-writer/host` or `../../packages/host/src/index.js` becoming that file); the browser specs' shared host
(`tests/e2e/serve.ts`) is a program, and gives them itself. The server's tests start servers, which give their own. A
test that wants a host without them imports the host's own entry.

Tests added: a hub given no formats acknowledges nothing of theirs, one given Kuraa's acknowledges LibreOffice and
PDF.js (`hub.test`); format-pdf's manifest names PDF.js, and each format's manifest is one (`components.test`); the ids
a host has loaded name no format where it is given none, so a component whose feature's file type is `pandoc-markdown`
then loads, and a format named to a host given no types is its only one (`component-packages.test`).
