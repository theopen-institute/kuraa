---
status: done
area: components
---
# 0625 · Downloads, a service of their own

> Answers [0613](0613-what-the-core-review-of-10-december-found.md) §4.1 ("Downloads, a service of their own, out of
> the Runner"), by [0418](0418-the-core-the-shell-and-surfaces.md)'s line between fundamentals and built-in elements.
> Moves what [0135](0135-a-smaller-desktop-download.md), [0427](0427-run-kits-kinds-become-brokers-points.md) §5,
> [0428](0428-format-4-a-formats-meaning-the-editors-look.md) §6 and [0475](0475-a-dagitty-block-edited-from-its-drawing.md) built; keeps
> [0622](0622-devices-backups-and-downloads-on-the-change-feed.md)'s word.

**Status: accepted; built.**

## What it was

What components fetch when first needed (a renderer's pandoc and Typst, LibreOffice for a shown type's service,
Kokoro's model for a feature's part) was listed, fetched, removed, offered and served through the Runner
(`Runner.renderDownloads`, `renderDownload`, and its tool calls each asking first whether an id was a download). The
Runner took the features' and the formats' downloads as two options of its own, and the routes and the host asked it
for all of them. So a built-in element, the one that runs code, sat on the path of a service every component uses,
whether or not code runs here; and the Runner could not be moved out of the core while it did (0613 §4.11).

## What it is now

`packages/host/src/downloads.ts`: the host's **downloads service** (`host.downloads`, a `Downloads`).

- **Sources registered into it**, each a function read whenever the list is wanted (what is loaded may change), each
  download with the component it is of: the renderers' (0135), the shown types' services' (0428 §6), the features
  loaded here, on or off (0427 §5: `kuraa.host.downloads`). In that order, once each by id, as before.
- **What it does:** `list`, `get`, `states` (the tools' shape, with the component), `fetch` and `remove` (one at a
  time for the computer, joining one under way, as before), `offer` (what a render that needs one offers), `serve`
  (0475's `/downloads/<id>/<file>`), and `onChanged`.
- **Its users ask it as any part would:** the tool routes (`/api/tools` lists its downloads, then the Runner's tools;
  download and remove try it first, then the Runner), renders (a render's `needs` offered from it, else the Runner's
  tool), http (its served files), a feature's `ctx.download` (its state). The Runner keeps only its tools.
- **No route, page or contract changes:** the page sees the same `/api/tools`, the same ids, states and order;
  `kuraa.host.downloads` and the kits are as they were.

## Also: a download's change said

0622 says the change feed says `downloads` as a download begins, moves on, ends, fails or is removed. Only the tools'
store (tools.ts) told it: a download's own changes reached no one, so a block waiting on its library (0475), from a host
whose feed says `downloads`, read nothing more once it had asked for it. The service now tells its listeners, at most
four times a second, as one of them changes, whichever host's it is (they are the computer's); each host tells its rooms
`tools` and its feed `downloads`, as for a tool.
