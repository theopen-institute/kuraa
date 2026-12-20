---
status: done
area: components
---
# 0630 · The kernel's entry: what two devices must agree on

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0976](0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md).
<!-- /made -->

> Answers [0613](0613-what-the-core-review-of-10-december-found.md) §4.7 ("The kernel's root export only what two
> devices must agree on; the rest under subpaths; HookBus and images out"), by
> [0418](0418-the-core-the-shell-and-surfaces.md)'s line between fundamentals and built-in elements. Does two items of
> [0249](0249-what-the-audit-leaves-open.md)'s "From the core to components, later": `HookBus` and image cleaning out
> of the kernel. Moves what [0108](0108-images-in-git.md) built.

**Status: accepted; built.**

## What it was

`@kuraa-writer/kernel`'s one entry gave, beside the fundamentals every device must read alike (the document types'
contract and registry, merging, a workspace's own files and their order, fields, links between documents by id, what
is signed), the shapes of built-in elements: documents imported from another workspace (`imported.ts`, 0415), who
linked a document (`linked.ts`, 0182), a document's icon (`icons.ts`, 0413), text as a reader reads it and a quote
found in it (`readable.ts`: annotations, devices), Settings' list of acknowledgments (`acknowledgments.ts`). And two
things that were not the kernel's at all (0249): `HookBus`, used only by the host's features, and `images.ts`, about
580 lines reading each kind of image's structure to remove its details, which broke the kernel's own rule that it
knows no format. `alignedSourceMap` was exported and used by nothing outside `sourcemap.ts`.

## What it is now

- **The entry keeps the fundamentals.** The built-in elements' shapes are parts of their own, as `signed`, `merge`
  and `references` already were: `@kuraa-writer/kernel/imported`, `/linked`, `/icons`, `/readable`, `/acknowledgments`,
  and `/images` (below). Every import is by its part; the kits give the same names as before (feature-kit's
  `workspace`, format-kit, host-kit, run-kit), so no kit's contract changed for this. format-kit's lint takes the
  kernel's parts as the kernel (it took its entry alone). `alignedSourceMap` is no longer exported.
- **`HookBus` is the host's** (`packages/host/src/hook-bus.ts`), beside its only user, `features.ts` (a workspace
  part's `ctx.on` and `ctx.onSettings`). 0249 said feature-kit's host half; nothing outside the host makes or reads
  one, and no component sees it (they are given `ctx.on`), so it is not put in a kit.
- **An image's details are removed by its format** (0249: "a shown type's `clean?(bytes)`"). `ShownType.clean(bytes)`,
  kuraa.format 4.6 (format-kit 5.7.0): the file's bytes as kept, its kind and what was removed by kind, or null where
  it cannot be read. The image format (`format-image`) gives it, its `clean.ts` the kernel's code as it was (with a
  CRC-32 of its own for PNG's chunks: a sealed format does not reach the kernel's `crc32`, which stays for Bare's
  zlib). Its tests moved with it.
  - **The host** asks the shown type of its own that cleans a file of that name (`writing.ts`, `cleanBy`), for every
    image it keeps: one pasted or dropped into a document, added to a folder, made (`createFiles`, an import) or
    replacing a folder's files. **Where no type of it cleans the image, the image is refused** (415), or left out and
    said among the files added: the core keeps no image it cannot clean (0108's promise, as 0249 put it). A host
    with Kuraa's formats has the image format, so nothing changes for anyone using the app; a host given formats
    without it (a server's operator, `HostOptions.types`) now refuses images, where it cleaned them before.
  - **The page** (`imagePrep.ts`, the dialog that adds images) asks the same of the shown types on at its host
    (`shownTypes`): the image type is loaded in the page as in the host, so its `clean` is there, and no page-side
    member was needed. Where none is on, the dialog says the image cannot be added (`noCleaner`), as the host would.
  - **The kernel keeps what kits give components of images and what the host decides by:** `sniffImage` (the kinds
    an image may be added as: PNG, JPEG, GIF, WebP, SVG), `IMAGE_MIME`, `MAX_IMAGE_BYTES`, `LARGE_FILE_BYTES`, and the
    kinds of details (`ImageDetail`, `IMAGE_DETAILS`) and `CleanedImage`, the shapes `clean` answers in, under
    `@kuraa-writer/kernel/images`. feature-kit's `workspace` gave the first three since 5.0, and a kit's run-time
    exports stay (0434 §4); format-kit now gives all of them (4.6), for a format that cleans. Which kinds the core
    asks to be cleaned is still the core's (0108's list); how each is read is its format's.

## Versions

kuraa.format 4.6, format-kit 5.7.0 (`ShownType.clean`; `sniffImage`, `IMAGE_DETAILS`, `CleanedImage`, `ImageDetail`,
`ImageType` given by format-kit). host-kit's and feature-kit's declarations carry `ShownType` and the moved names as
before (compat/declarations written). No route, message or stored form changed; two devices of different versions
read each other as before.
