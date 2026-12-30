---
status: done
area: apps
changes: [0052, 0196]
---
# 0492 · Smaller downloads: a server for each platform, no source map, Mermaid fetched

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1104](1104-small-open-items-the-host.md) and [1108](1108-ten-open-questions-answered.md).
<!-- /made -->

**Status: built.** Changes [0052](0052-the-server-updates-itself.md)'s one server archive for every platform, and
where the desktop app and servers get Mermaid ([0196](0196-components-from-elsewhere.md) step 12); fetches Mermaid as
[0475](0475-a-dagitty-block-edited-from-its-drawing.md) fetches DAGitty and [0135](0135-a-smaller-desktop-download.md) Typst's compiler.

The owner (2026-12-08) asked how large the releases are and what they hold. 0.25.2: a Mac's `.dmg` 70 MB, Windows'
installer 39 MB, a Linux `.deb` 68 MB, a code update 15 MB, the server 77 MB. Node is most of every desktop download
(122 MB unpacked, 37 MB packed); next came the page (24 MB, 10 MB packed), and in the server every platform's native
parts (18 MB packed), a source map (36 MB, 8 MB packed), pandoc's and Typst's WebAssembly. Asked whether source maps
are worth releasing: *"Yes, one archive per [platform], and let's get rid of source maps for now. Anybody who needs
them can build the app for themselves. Also, is it possible to download mermaid when needed, like we do for dagitty
now? It's not a feature most people will use."* Asked about phones and where Mermaid comes from, they chose to carry it
on iPhones and to fetch it from npm's registry.

## 1. A server archive for each platform

`scripts/build-server.mjs` makes `kuraa-server-<version>-<platform>-<arch>.tar.gz` for each platform the server is
released for (`darwin-arm64`, `darwin-x64`, `win32-x64`, `win32-arm64`, `linux-x64`, `linux-arm64`), each with only
that platform's native parts (libgit2's alone is 3 to 9 MB a platform), the folder in it named as before
(`kuraa-server-<version>/`). Each is signed with the release key, as the one archive was.

- A server updating itself (`selfupdate.ts`) takes its own platform's archive, else, from a release before this one,
  the one with every platform's; it refuses an archive whose native parts are not its platform's.
- **For servers before this one**, which look for no other, each release also carries
  `kuraa-server-<version>.tar.gz` with every platform's, as before. It goes once the owner's servers have taken a
  release with this change (they then never ask for it again); dropping it is a line in `build-server.mjs` and the
  release workflow's count of seven archives.
- The release workflow checks each archive before signing it, as 0121 checks the one: and that a platform's carries no
  other platform's native parts.
- The Servers page says how to download one's own (`node -p 'process.platform + "-" + process.arch'`).

## 2. No source map; the server minified as the desktop app's host is

The server's bundle shipped with a linked source map since 0052. Node reads one only with `--enable-source-maps`, which
nothing gave it, so it was never used; it is gone. The bundle is now minified as the desktop app's host is (0280),
whitespace and syntax only, its names kept: a stack trace in a log still says which functions it went through. Whoever
needs a map builds the server with one. The desktop app ships none (0280).

## 3. Mermaid downloaded when first asked for

Mermaid is some 5 MB of the page in 108 files (Mermaid itself, elkjs, cytoscape, dagre, KaTeX's parts), in every copy of
the app and every whole-app update, though most people never draw a diagram. Now `blocks-mermaid` has a host part, as
DAGitty's has (0475 §1–§3, `kuraa.host.downloads` 1.1, `kuraa.block` 1.2):

- **Fetched from npm's registry**: Mermaid's package at the version the lockfile pins (`src/sources.json`: its URL,
  its sha512, the lockfile's own, which a test holds them to), 28 MB, checked before anything is kept. Of it only
  Mermaid's own minified ES build is kept, about 5 MB: `mermaid.esm.min.mjs` and its chunks, **in one folder**, the
  entry's imports of `chunks/mermaid.esm.min/` made `./` (the host serves a download's files by name alone, and the
  chunks already import each other so). A test sees that every module's relative import names one beside it.
- **Kept once per computer** in the cache pandoc's, Typst's, Kokoro's and DAGitty's are kept in
  (`render-tools/mermaid-<version>`), made whole before it takes its name; a new version is a new folder.
- **Asked for by the person**: the renderer `needs` it; the first `mermaid` block offers **Download**, and Settings ›
  Components › Host lists it with the host's other downloads, to fetch or remove. Nothing is fetched unasked.
- **The page imports it** from where the host serves it (`<workspace>/downloads/mermaid/mermaid.esm.min.mjs`), the
  page's own origin, which `script-src 'self'` allows; its chunks load from beside it.
- **A checkout's own** is placed there by `scripts/fetch-render-tools.mjs` (run by `pnpm install`) from
  `node_modules`, with nothing fetched: `pnpm dev`'s host and the tests' draw diagrams without asking.

### The iPhone app carries it

An iPhone app may download no code (the App Store's rule 2.5.2: `refuseDownloads`), and diagrams drawn are kept by
each device, not synced, so a fetched Mermaid would never draw on an iPhone. That is the platform's limit, not a
choice made for phones: the iPhone app's page is built with `KURAA_CARRY_MERMAID=1` (`apps/ios/build.mjs`), which
`apps/web`'s Vite config gives the renderer as `__KURAA_CARRY_MERMAID__`; that page carries Mermaid and needs nothing
downloaded. Every other build leaves it out: the branch not taken is dropped from the bundle, Mermaid's chunks with it.

## What it saves

| | before (0.25.2) | after |
|---|---|---|
| The page (`web/assets`) | 21 MB in 418 files | 16 MB in 308 files |
| The server, downloaded | 77 MB, every platform's | 50 to 52 MB, one platform's (66 MB with every platform's, for servers before this) |
| The server's bundle | 20 MB and a 36 MB map | 13 MB, no map |

The page is in every desktop download, every code update and the server, so each is smaller by Mermaid's share of it
(about 1.6 MB packed).

## Not done

- Node is still most of every desktop download; the desktop's move to Bare ([0323](0323-the-host-on-bare-measured.md)) is what
  would change that. *Dropped: the desktop stays on Node ([0358](0358-where-bares-time-goes.md)).*
- The server still carries pandoc's and Typst's WebAssembly (60 and 29 MB unpacked): a server renders for devices
  that may not, and downloads nothing at a person's asking. *Decided against: a server renders for devices that may not.*
- Mermaid's served files are not kept by the browser (`no-cache`, as every download's): each page loads what it uses
  again from the host. Mostly a computer's own host; worth a look if a server's browsers find it slow.
  *Done in [1104](1104-small-open-items-the-host.md).*

## Tried, and untried

Tried on a Mac: the server built, each platform's archive holding its own native parts alone, and darwin-arm64's
started and serving with libgit2 loaded; Mermaid downloaded from npm's registry by the host part, checked and kept,
the same 109 modules `fetch-render-tools.mjs` places; `block-renderers.spec` drawing a diagram in Chromium from the
served download; the page built both ways (carrying Mermaid: 418 files, as before; not: 308, none of Mermaid's).

Untried: the desktop app (Tauri) and WebKit; the **Download** offer clicked in a block (DAGitty's, the same code, is
tried by hand in 0475); the iPhone app's page carrying Mermaid built, not run on a phone; the release workflow's checks
of seven archives, until a release runs them.
