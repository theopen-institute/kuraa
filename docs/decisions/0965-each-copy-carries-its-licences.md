---
status: done
area: process
---
# 0965 · Each copy of Kuraa carries its licences

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md) and [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-20), from [0267](0267-acknowledgments-in-settings.md)'s open item (the full
list of every package and its licence text) and [0281](0281-libgit2-carried-by-the-app-and-the-server.md)'s (the iOS
build carries no licences); built 2026-12-20.** Tried on a Mac: the script, the server's six archives and the desktop
app's staging. Not tried: an iPhone build, a release.

## Why

Kuraa is under the AGPL ([0707](0707-kuraa-under-the-agpl.md)) and is given out built: the desktop apps, the iPhone
app, the servers' archives, and the page a server gives a browser. What is built into them is others' work, under
licences that ask for their text and notices to go with a copy (MIT, BSD, ISC, Apache 2.0, the MPL); and the AGPL asks
for its own text to go with Kuraa. Until now a copy carried the licences of libgit2's build (0281) and pandoc's, and no
others: not Kuraa's own, not those of the packages its host and page are bundled from (minified, their comments taken
out), not the app's Rust crates', not Node's.

## What is decided

1. **One file, `LICENSES.txt`, in the page's folder (`web/`) of each copy**: the desktop app's (written as it is
   staged, `stage.mjs`), each server archive's (`build-server.mjs`) and the iPhone app's (`apps/ios/build.mjs`). There
   the host serves it with the page, at `/LICENSES.txt`, so a browser that a server gives the page can read it too. In
   the desktop app it is the code's, as the page is (0280): it changes no shell, and adds 67 KB to a code update
   (1.4 MB as text).
2. **What it holds**, in four parts, made by `dev/scripts/third-party-licences.mjs`:
   - Kuraa's own licence: LICENSING.md (the AGPL, with its permission for app stores) and the AGPL's text, and where
     the source is.
   - What the copy carries as others built it, which each build names: Node (its licence's text, which names what Node
     is built with), libgit2's build (where in the copy its licences are, as 0281 has them), pandoc and the fonts Typst
     comes with (a server, an iPhone), BareKit and ONNX Runtime (an iPhone: ONNX Runtime's licence and its notices of
     its own third parties, from its NuGet package); and the faces the page carries, each with its licence.
   - Each package from npm: name, version, licence, and its licence files.
   - Each Rust crate the copy's own program links for its platform: the app's crate for the desktop and the iPhone,
     the signer's for a server that carries one.
3. **From the tools' own accounts, with no new dependency.** The packages are pnpm's (`pnpm licenses list --prod`):
   what Kuraa's packages (`core/`, `contracts/`, `components/`, `apps/`) depend on to run, and for the iPhone app
   Bare's modules, which its host is packed with. Not what only builds or tests Kuraa. The crates are cargo's (`cargo
   metadata` for the platform), as libgit2's build lists its own: `licences.mjs`'s parts, now shared. More is listed
   than a copy holds, never less: a bundler leaves out some of what a package depends on. A licence text given once is
   named where it would come again (most packages carry the same MIT and Apache texts).
4. **The iPhone's libgit2 carries its licences** (0281's open item): `build-es-git.mjs --target aarch64-apple-ios`
   writes `es-git.ios-arm64.LICENSES.txt` as a computer's build does, and the app carries it beside the list
   (`web/es-git.LICENSES.txt`). An app for the App Store is not made from a libgit2 built before this; any other build
   says so and goes on.
5. **Licences known to go with the AGPL.** The script holds the list (`TAKEN`: the permissive licences, and the
   copyleft ones the GPL's version 3 takes), reads each package's licence as it says it (a choice goes when one of it
   does, a sum when all of it does), and says each that is not known to: in the build's lines, and as a warning on the
   run on GitHub. The package is listed all the same, and nothing fails. `node dev/scripts/third-party-licences.mjs
   [--for desktop|server|ios] [--target <triple>]` says the same from a checkout; `--check` fails on one.

## What it found (2026-12-20, 0.35.1)

- **Every licence is known to go with the AGPL**: 582 packages from npm (653 with Bare's, for the iPhone) and the
  crates of each platform (353 for a Mac, 331 for Windows, 424 for Linux, 315 for an iPhone; the signer's 64 to 67).
- Not plainly permissive, and why each goes: dompurify (MPL-2.0 or Apache-2.0), elkjs (EPL-2.0 or GPL-3.0-or-later)
  and node-forge (BSD-3-Clause or GPL-2.0), each by the choice 0707 named; argparse (Python-2.0, permissive); five
  crates under the MPL-2.0, which the GPL's version 3 takes (cssparser, cssparser-macros, dtoa-short, option-ext,
  selectors).
- **43 packages carry no licence file** (14 from npm, onnxruntime-node and corestore among them; 29 crates, objc2's
  family and selectors): each is listed with the licence it names, without a text.

## Not decided

- Whether a licence not known to go with the AGPL should stop a merge (a check in `pnpm lint`, for the packages from
  npm: half a second) or a release, rather than be said. `--check` is there for either. None is unknown today.
  *Done in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md): it stops a merge.*
- BareKit is carried as its makers built it, and its release has no notices of what is in it (V8, libuv): the list
  names them and their licences, without their texts.

## Later

- **Settings › Acknowledgments linking to the list** (0267): it is at `LICENSES.txt` beside the page, in a built copy
  only (not under `pnpm dev`), so a link is shown where a request for it answers.
  *Done: "All licences", beside "Source code", shown where asking for `LICENSES.txt` beside the page gives a text.*
- **Kuraa Notes** (the Mac's and the iPhone's apps, 0601) carries no list yet: its host's packages, Bare, libgit2. *Done in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
- **The standard text for a package that carries no licence file**, from SPDX's, where its licence is one of those. *Done in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
- **Only what a copy holds**: the bundlers' own accounts (esbuild's metafile, as the Bare host already keeps; Vite's)
  would list the packages bundled, not all that are depended on.
- **What a copy fetches when asked** (Mermaid, LibreOffice, Kokoro's model and ONNX Runtime on a computer, DAGitty;
  pandoc and Typst's fonts in the desktop app) is not in the copy, so not in its list: each comes with its own
  licence where its release has one. Whether the fetched folders should all carry them was not looked at.
