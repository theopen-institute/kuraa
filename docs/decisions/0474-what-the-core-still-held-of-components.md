---
status: done
area: components
---
# 0474 · What the core still held of components, after 0426

Applies [0418](0418-the-core-the-shell-and-surfaces.md) §1 and [0426](0426-every-component-sealed.md) §1 to what was
left in the core once every component was sealed; follows [0242](0242-what-leaves-the-core-for-components.md) and
[0311](0311-small-moves-out-of-the-core.md). Old paths are cut freely: Kuraa has no public users yet, and its kits are
not yet published.

**Status: built, except where said.** The owner asked (2026-12-07): *"Please look closely one more time at the code in
core, now that we have a new architecture. Is there anything remaining here that belongs in a component?"*, then, of the
answer: *"Do everything you suggest now"*.

## What the review found

The host, the client, the kernel, the session layer, the server and the apps were read against 0418 §1's test (what two
devices or two components must agree on) and 0426 §1. Little was left:

- **The host imports no component.** 0426's render-pandoc import is gone (H7: the render page's wire is the kernel's).
  What the host imports besides the kits is the lists of Kuraa's own components (`features`, `formats`,
  `run-components`, `language-en`), git-native, and drawing-check (the core's own check of what block renderers draw).
- **The client's stylesheet no longer styles a component's classes** (H1, H5), and no client source imports a component.
- **Every dialog and bar still in the client is the shell's frame or a fundamental's** (0423 §6): the images dialog (a
  window primitive, the core's own new files use it), AccessBar and LinkBar (the bars about the file), past versions,
  the Help sheet, themes, and everything about people, keys and permissions.

What was left, and what this record does with it:

## 1. The core no longer names a component: each says how its credential is revoked

`credentialAdvice`, in the client's strings, told what to do about each credential after a lost device was blocked
(0454), by component id: reMarkable's, Zotero's, cloud voices' and backups'. It was the last core code naming a
component (0426 said none did).

Now a credential's declaration says it (`revoke`, `kuraa.host.credentials` 1.1): a sentence of what to do where it was
made. The host's `/api/person/credentials` gives each credential with its component's name for people, its site for one
kept by site, and that sentence; the client says them as given, or its own sentence (*change it where it was made*)
where a component says none. Zotero, reMarkable, cloud voices (for each service) and the git backup's token say theirs.

## 2. A page part credits what it rests on: `acknowledges` in the manifest

The core's acknowledgments (0267) listed projects only components use: emoji-picker-element and franc (the editor's;
franc search's too), because a page part had nowhere to say them, only host halves and format services did. A manifest
may now say `acknowledges` (the same `{ name, licence, url, about, group }`, checked as the manifest is), read by the hub
from every manifest it has. The editor's manifest names both, search's host half franc; the core's list keeps a place for
each (`{ component }`), filled while it is loaded.

**PDF.js stays in the core's list for now**: format-pdf has a manifest, but Kuraa's own formats reach the host as types
(`@kuraa-writer/formats`), not as manifests, so the hub has no manifest of theirs to read. It moves with §5.
*Moved by [0634](0634-the-host-without-kuraas-own-formats.md): format-pdf's manifest acknowledges it, given the hub
beside its type; the core's list keeps its place.*

## 3. Old paths cut

- The moves of 0427: what the core kept for reference libraries, voices and devices moved once to their features'
  (`references-moved.ts`, `voices-moved.ts`, `devices-moved.ts`), and the old credential names (`references/…`,
  `voices/…`, `devices/…`) your settings still took. In v0.24.0 to v0.25.0: a device that goes from 0.23 straight to
  the next release keeps its Zotero key, cloud voices' keys and reMarkable pairing where they were, unread, and asks
  for them again.
- The move of 0422: backups named in a workspace's git config (`kuraa.online`) moved into the person's settings, and with
  it `GIT_KIND = 'sync-git.git'`, the core's last named kind. In v0.24.0 on. Three tests that set a backup up that way
  (merging's Sync, saving data, safety's slow remote) set it in the settings now (`backupsWith`).
- The manifest's refusals of contracts that are gone (feature 4's page half, `sidebar.views`, a run component's syncs,
  code, format services and devices, the shape before 0403) and a host half's `MOVED` map (what feature 4 said that
  `kuraa.host` 5 says elsewhere): each told an author of a component written before them where it went. None exists
  outside Kuraa, and the kits are unpublished. A manifest naming a point the host does not offer is still refused, by
  the point's name.
- The client's unused strings (the whole of `pairedDevices`, the editor's that text-editor has its own copies of, eleven
  others) and three dependencies nothing imports (`yaml`, `prosemirror-schema-list`, `@codemirror/autocomplete`).
- The editor package's description, which still said the editor's code was the client's.

**Kept: `isFormerLibraryChoice`**, which reads `.kuraa/references.json` in its form from before 0195 as no bibliography:
a workspace may still have it, in its committed files. Cut once the owner's workspaces are checked (it is in feature-kit
5.0's surface: before the kits' first publish).

## 4. Later, when something else is there first

- **The frame for files shown as they are** (`shownFiles.ts`, `featureHost.ts`'s `shownFile`, `shown.places` and
  `shown.view` declared in `editor/contract` until then): with format 4.0's contract for shown views, a surface
  component or the shell's by record.
- **The system's search (Spotlight) and imports between workspaces (0415)**: neither a fundamental, both needing a
  hub-level service a part does not have (the workspaces on this device, each one's index and files). With that
  service, both leave the hub; 0415's steps 4–5 are held anyway. *Done in [0629](0629-the-persons-workspaces-a-service.md).*
- **The formatting bar's setting, ProseMirror's view typed into the shell, and the margin drawing of others (0436) in
  the session layer's plugins**: the text editor's, accepted by 0423 §5 and §7; moved when a second document surface is
  wanted. *Known limit.*
- **Export styles' point** (0471, `kuraa.export-style`): Preview is its only user, so by 0418 §9 its point would be
  Preview's; the loader stays the core's (only the core reads data out of manifests). Left to 0471's chat, which is at
  work on it, before `kuraa.host` 6.2 is released.
  *Settled by [0471](0471-export-styles.md): the core's, in theme-kit, beside themes and styles.*

## 5. Deferred: the host without Kuraa's own formats

The host falls back to `@kuraa-writer/formats` (and `formats/host`, with format-office's LibreOffice service) where it
is given no types, while features are passed in by whoever starts it; and `host/src/cli.ts`, the command line, is the
only reason the host package depends on `features`, `run-components` and `language-en`. Moving the default out (and
the command line into `packages/server`) leaves the host depending on no component. *Done in [0634](0634-the-host-without-kuraas-own-formats.md).*

It is bigger than it looked: a host is started in 253 places in 117 files (70 of the host's test files, 30 browser
specs, the server's tests), each relying on the default, and the four programs that start one (the desktop app, the
server, its seats, the command line) would each give the formats, and the command line needs host modules exported
that are not. A change of its own, with the formats' manifests given beside their types (which takes PDF.js out of the
core's acknowledgments, §2). *Done in [0634](0634-the-host-without-kuraas-own-formats.md).*

*The command line moved into `packages/server` by [0633](0633-the-servers-own-code-out-of-the-hub.md); the host's
default formats gone by [0634](0634-the-host-without-kuraas-own-formats.md): each program gives Kuraa's formats, their
manifests beside their types, and the host depends on no component.* *Done in [0634](0634-the-host-without-kuraas-own-formats.md).*
