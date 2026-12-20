---
status: done
area: components
---
# 0311 · Small moves out of the core

> Follows [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md) and the second review of the core (3
> December 2026, kept outside the repository): its section 2, the rounds of small, sure moves and of what only
> changes place. Interprets [0267](0267-acknowledgments-in-settings.md) (acknowledgments), [0216](0216-comments-exported-to-word.md) and
> [0242](0242-what-leaves-the-core-for-components.md) (comments into Word), [0195](0195-the-workspaces-own-bibliography.md)
> (the move of a top-level bibliography), [0052](0052-the-server-updates-itself.md) and
> [0112](0112-server-hardening.md) (a server updating itself, and its own routes), and
> [0249](0249-what-the-audit-leaves-open.md) (the desktop bridge's `join`).

**Status: built.** The owner, on the review's section 2: *"yes, start with rounds 1 and 2"*.

## Why

After 0298 the core still did some things for particular components, or for the server alone. None needs a new
idea, and most need no change to a contract. Each is a commit of its own.

## Round 1: small, sure moves

### Acknowledgments, each component's own

Settings › Acknowledgments (0267) listed Pandoc, Typst, R, TinyTeX, LibreOffice, Podman, Kokoro, MiniSearch and
Mermaid in the core's list (`acknowledgments.ts`). A component from elsewhere could not add a project it rests on.
Now whatever brings a project says so:

- **`acknowledges?: Acknowledgment[]`** on a run component (run 3.0), a feature's host half (feature 4.0) and a
  block renderer (block 1.1, the block contract's first minor). An `Acknowledgment` is the kernel's, given by every
  kit: `{ name, licence, url, about, group }`, where `group` is one of the page's groups (`editing`, `together`,
  `documents`, `platform`, `programs`). `about` is the component's own words. A run component with one that is not
  what it says is refused, as for any other part; a feature's or a block renderer's is left out, said in the log.
- **The hub says what its components rest on**: `GET /hub/api/acknowledgments`, its run components' and features',
  open to anyone, as the app's own list is. The page adds its block renderers'.
- **The core's list keeps what the core rests on** (Vue, ProseMirror, Yjs, libgit2, the fonts, PDF.js, pdf-lib, franc,
  Tauri, Node, Bare, git …). A component's projects come after the core's in their group. A project the core already
  names, or that another component named first, is listed once.

The projects moved go to the components that use them: Pandoc and Typst to render-pandoc, R to engine-r, TinyTeX to
tool-tinytex, LibreOffice to office, Podman to env-podman, Kokoro to voice-kokoro, MiniSearch to search and Mermaid to
blocks-mermaid.

### Comments into Word, engine-r's

A renderer that puts a document's comments into what it makes takes them (`takesComments`, 0242). For one that did
not, the core used to write the comments into a copy of the Markdown as pandoc's markup for Word's comments
(`render-comments.ts`). engine-r was the only such renderer. It now takes them for Word itself
(`takesComments: ['docx']`), with the same code (`word-comments.ts`). As before, the copy is written to scratch and the
document's folder is given as a resource. The core knows no format's comments now. A renderer that puts comments into
no format renders without them, and its message says so (*"Without its comments: what rendered it puts none in."*).

### The move of a top-level bibliography: gone

0195 moved a top-level `references.json` into `.kuraa` when a host started or after a merge, for workspaces that had
cited before 0195 or on a device older than it. Kuraa has no public use yet, and a path kept for workspaces and devices
that old is worth less than the code it costs, so what moved it (`bibliography.ts`) and its two hooks are gone, not
moved into the Library. A
`references.json` at the top stays where it is, and the headers that name it still name it.

What stays the core's: the render's reading of the workspace's own bibliography (`.kuraa/references.json`, the
kernel's `WORKSPACE_BIBLIOGRAPHY`). Pandoc's citations in the editor and publishing read the same file. Moving one
reader into the Library would not take the convention out of the core.

### Not moved: code chunks' "behind"

The check of whether a chunk's output was made from the code above it as it now reads (`upstream.ts`) is used by the
core's run controls (`runs.ts`, `nodeviews.ts`). Moved alone into `@kuraa/code`, it would make the core import a
feature. It goes with the run controls, a move of its own (they need features to add help groups and to draw a
chunk's controls).

## Round 2: what only changes place

### A release updating itself, the server package's

`selfupdate.ts` (installing a release in a folder of its own, its service, updating to each release) is
`packages/server`'s, with its test. The desktop app has Tauri's updater, and phones never run it. Whether a string is
a version, and how two compare (`isVersion`, `compareVersions`), are the peers' (`peers/versions.ts`).

The released `kuraa-host` runs the host's command line for its host role. The release (`release.ts`) tells that
command line only whether it runs as a service and how to update itself (`ReleasedHost`, `cli-released.ts`). The
host's code imports nothing of installing or updating.

### A server's part of the hub, the server package's

A server's own routes (`GET /hub/api/server`, `…/server/status`, `…/server/metrics`, `POST …/server/retire-key`) and
the minute's letting go of workspaces it is out of are `packages/server`'s (`hub-server.ts`, `ServerPart`). The hub
is started with it (`HubOptions.server`, a `ServerRole`, where it was `true`), hands it what it needs once at start
(`ServerHub`: the workspaces it holds, each one's peers, whether one is opening, letting one go, saving), and passes
it every request to its API first. `keepRemovedMs` is the server's option now. A running server's `sweep(now?)` does
what the minute does, for tests.

The hub keeps what any hub does: joining by a link (and how a join is going), letting a workspace go, opening a
server's workspaces a few at a time, and putting right what a stop left (a join cut short, git's locks). Those are
about the hub's own folder and list.

### The desktop bridge's `join`: gone

0249 found that no page calls the bridge's `join`, and that a component's client half could. The page's command is
gone: from the bridge (`bridge.ts`), the shell's types (`ShellBridge.join`), the Tauri command (`bridge.rs`), its
permission (`allow-join`, in the app's and the hub's capabilities) and the build's command list. Joining a shared host
is still the command line's (`Kuraa --join <url> --token <t>`), through the shell's own `join` in Rust.

## What is left of section 2

The medium moves (find and replace; the link bubble, with `FeatureEditorContext.openLink`; history, past versions and
compare), run-output sharing (a decision first: a per-device namespace of signed, synced refs), the run controls with
"behind", the voices' cache, and the Publish dialog before 0268's step 2. The folder order stays the core's for now.
*Done: each moved or kept on purpose: find [0313](0313-find-and-replace-a-feature.md), run output [0319](0319-device-data.md), behind and history as components, the rest kept as the shell's by [0474](0474-what-the-core-still-held-of-components.md).*
