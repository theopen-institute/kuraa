---
status: done
area: editor
---
# 0475 · A DAGitty block, changed in its drawing

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0784](0784-a-causal-diagram-drawn-as-other-drawing-apps-draw.md).
<!-- /made -->

Adds a block renderer beside Mermaid's ([0196](0196-components-from-elsewhere.md) step 12), the first whose library
Kuraa does not carry and the first changed in its drawing. Fetches its library as Kokoro's model and ONNX Runtime are
fetched ([0254](0254-read-aloud-and-voices.md), [0271](0271-onnx-runtime-fetched-with-kokoro.md)).

**Status: built.** The owner asked (2026-12-07): *"Create a new Kuraa block type, this one representing the dagitty js
library. As with mermaid, dagitty code should render as a DAG. Additionally, it should be possible to edit the code from
the visual representation."* Asked about DAGitty's licence, they chose to fetch it on first use.

## 1. DAGitty is fetched, never carried

DAGitty's library (`dagitty.js`) is GPL-2.0-or-later (each of its three notices; Underscore.js in it, MIT). Bundled
into the app it would make the app's page a combined work under the GPL. So Kuraa carries only its own component, `blocks-dagitty` (the renderer and
the editing glue), and the person's computer fetches the library from DAGitty's own repository when they first ask:

- **Pinned**: `packages/blocks-dagitty/src/sources.json` names DAGitty 3.1 at one commit of `jtextor/dagitty`, the
  file's URL, its SHA-256 and its size. What arrives is checked before it is kept; a mismatch keeps nothing.
- **Kept once per computer** in the cache folder pandoc's and Kokoro's tools use (`kuraa/render-tools/dagitty-<commit>`,
  `KURAA_RENDER_TOOLS`), written whole and then named. `KURAA_DAGITTY` names a copy of one's own instead.
- **Asked for by the person**: the block says what it needs and offers **Download**; Settings › Components › Host lists
  it with the host's other downloads, to fetch or remove. Nothing is fetched unasked.
- Where the host downloads nothing (a phone, 0221), the block shows its text and says why.

Since this was built the owner has said (2026-12-07) that Kuraa will be licensed AGPL-3.0. GPL-2.0-or-later code may be
combined with it (GPL-3.0's and AGPL-3.0's §13), so DAGitty could be carried with the app, drawn offline and on phones
with nothing to download; the fetch stays until the owner chooses.

## 2. A download the page loads: `served` (`kuraa.host.downloads` 1.1)

The page's content policy runs scripts from its own origin only (`script-src 'self'`). A download now says which of its
files the page may load, `served(file)`, a path or null; the host serves those at `/downloads/<id>/<file>`, as it serves
components' files (no token, `nosniff`, `no-cache`; only names of a script's, a stylesheet's, WebAssembly's or JSON's
kind; nothing while the download is under way). DAGitty's serves `dagitty.js` alone.

## 3. What a renderer needs, and its block changed in its drawing (`kuraa.block` 1.2, `kuraa.blocks` 1.1)

- A renderer says the downloads it `needs` (their ids). Until each is on the computer the core draws nothing for it and
  the editor offers them (`kuraa.blocks` `needs(claim)`, `fetch(claim)`); once fetched every such block is drawn again.
  The renderer is given where each is served (`downloads[id]`) as it draws.
- A renderer may `edit(el, text, o)`: its own editor in `el`, each change given back as the block's whole new text
  (`o.change`), told of the text changed elsewhere (`update`), and `destroy`ed. The page reaches it through
  `kuraa.blocks` `edit(claim, el, text, width, change)`; a claim says whether it `edits`.
- In the editor, a click on such a drawing opens its editor in place; each change replaces the block's text in one
  step, as little of it as differs, so undo, the others' cursors and sync go as for typing. ⌘Z and ⇧⌘Z (and Edit ›
  Undo) undo there as in the text, never the app's undo for files (0397); **Code** in the header changes it as text,
  **Drawing** back; Esc leaves it below the block. A read-only document draws it, never edits it.
- What the renderer draws is still checked by drawing-check before anyone sees it. Its editor is the library's own live
  drawing, unchecked: it is the pinned library, run in the page as Mermaid's is.

## 4. DAGitty's drawing in Kuraa

- The text is DAGitty's (`dag { … }`, `pdag`, `mag`, …). A block without places is laid out by DAGitty's spring layout,
  seeded from the text so the same text is drawn the same on every device.
- The first change in the drawing writes the block in DAGitty's own form: each variable's place (`pos`), the drawing's
  bounds (`bb`), lines sorted as DAGitty sorts them.
- Its colours are DAGitty's own (they say exposure, outcome, adjusted, unobserved, and the paths); its lines and labels
  take the theme's text and background colours, so it reads in dark themes.
- Three of DAGitty's habits are kept inside the component: it adds a window `resize` listener per drawing (taken off
  again), places the pointer by `offsetLeft` (given the drawing's place in the page), and reads keys without their
  modifiers (⌘ and Ctrl keys never reach it).

## 5. A page part of renderers alone

DAGitty brings its feature by its host part (the download) and its block renderer by its page part. The manifest's rule
(0417 §3, §4) took any page part of a component bringing features for a feature's, and asked it to require
`kuraa.page`, which the 0.25.1 candidate first met by requiring it. The owner (2026-12-07): *"Have the rule tell
renderer-only page parts apart."* A component with a host part that brings block renderers may leave `kuraa.page` out:
its page part is then its renderers alone (`manifestProblem`). The page keeps the rule's other side: a page part
(`definePage`) whose component's manifest does not require `kuraa.page` is not used, saying so (`featureHost`), so a
page part cannot slip in under renderers. A page part with no host part beside it still requires `kuraa.page` where its
component brings features, as nothing else could bring them.

## Untried

The desktop app (Tauri) and WebKit: tried in the browser (Chromium) against `pnpm dev`, light and dark.
