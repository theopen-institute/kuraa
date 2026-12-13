---
status: done
area: formats
changes: [0196]
---
# 0331 · Format 3.0: the drawing checker the core's

> Follows the second review of the core (3 December 2026, kept outside the repository): its section 4's row on
> editor-kit's drawing checker, which it says to bundle into the next major of the format contract
> ([0245](0245-new-majors-of-the-contracts.md)). Changes [0196](0196-components-from-elsewhere.md) §8's home for the
> checker.

**Status: built.** The owner, told that it changes little at run time and costs a format major: *"move forward with the
drawing refactor and start format 3.0"*.

## Why

What a block renderer draws is checked before the page shows it and again before the host keeps it for renders
(0196 §8): `checkDrawing`, 200 lines over htmlparser2, domhandler and postcss. It was in editor-kit, the format
contract, at its own path (`@kuraa/editor-kit/drawing`), though only the core calls it. So the code of no format
carried those libraries, but every format installed from npm installed them with editor-kit, and the contract
published a module that is the core's business: what it accepts is the core's to change without a major.

## What is built

- **`@kuraa/drawing-check`**, a core package (not published): `checkDrawing`, `MAX_DRAWING` and `CheckedDrawing`, with
  their tests, unchanged. The page (`blockDrawings.ts`) and the host (`drawings.ts`, `render-routes.ts`) import it.
- **editor-kit** gives no `./drawing`, and depends on nothing but the kernel's types and ProseMirror's (the page's and
  the host's, never copied). Its package is 3.0.0.
- **Format 3.0** (`FORMAT_API_VERSION = 3`, `FORMAT_API_MINOR = 0`): what 2.4 had, without the drawing module. Members
  marked `@since 1.n` and `@since 2.n` are all in 3.0; what is added from now says `@since 3.n`.

## What a format written for 2.x meets

It is refused, as 0245's were: *"its format … was written for version 2.4 of the format API; this host speaks version
3.0"*; a manifest naming `"format": "2.x"` too. None is known outside this repository: each of Kuraa's own is made with
`defineFormat`, which stamps the kit's version, and is 3.0 with no change of its own. The block renderer contract
(`block` 1.x, also in editor-kit) does not change: the checker was never part of it, only what it checks.

A renderer's author who wants to know what will be refused reads 0196 §8 (the rules) or this repository's
`packages/drawing-check`; it is not published, so that what it accepts stays the core's to tighten.
