---
status: done
area: interface
---
# 0267 · Acknowledgments in Settings

Adds to [0064](0064-four-kinds-of-settings.md) (the Settings window's sections), whose list was always the same five.

**Status: built.** Settings has a sixth section, **Acknowledgments**, last in its list. It names the larger
open-source projects Kuraa is built on, says in a line what each does in Kuraa, and gives each one's licence and a
link to it.

The owner: *"I'd like to create a new settings pane called "Acknowledgments", and it should list and briefly explain
the major open source components of Kuraa."*

## What is decided

- **A section of Settings, not a window of its own.** Settings is where the app's parts are already listed
  (Components), and it opens from every platform's menu. The section has nothing to set, so its first line thanks
  the projects instead of saying who it applies to. Beneath its name in the list, "Open source".
- **Not a place a component can open Settings at.** `SettingsPlace`, the published contract (0183), keeps its five
  sections. The client's own `SettingsSection` adds `acknowledgments` to them.
- **The larger projects only**, in groups by what they do: writing and editing, working together and keeping versions,
  documents, search and reading aloud, the fonts a document is set in, where Kuraa runs, and the programs it works with. A project is
  listed when a part of the app rests on it (the editor, sync, history, rendering, reading aloud), not for every
  library in the lockfile. Groups, and the core's projects in each, go most important first: by how
  central each is to what Kuraa is and does (ProseMirror before Vue), not by how much of the app it makes up; a
  component's goes in the place the core keeps for it by name (Pandoc first among documents, R first among programs), or else last in its group. A library that serves a listed one is named in its line: Lezer with CodeMirror,
  y-prosemirror with Yjs, es-git with libgit2, typst.ts with Typst, ONNX Runtime and misaki with Kokoro.
- **Programs Kuraa works with are a group of their own**: Git, R, TinyTeX, LibreOffice and Podman are not part of
  the app. Each is used where it is installed, and the group says so. Pandoc is listed with documents, as its
  WebAssembly build runs inside Kuraa.
- **Where it is kept**: the names, licences and links in `packages/client/src/acknowledgments.ts`; what each does,
  in `strings.ts` (`S.acknowledgments`), with the rest of the app's wording. A change that adds or drops a project
  on which a part of the app rests adds or drops it there too.
- **Licences as each project states them**, SPDX where it has one, beside the name; a screen reader is told it is
  the licence. Links open in the browser, as other outside links in Settings do.

## Not decided here

- The full list of every package and its licence text, as a distribution may need to ship. That is a build's job
  (generated from the lockfile and Cargo.lock), and a question of its own. *Done in [0965](0965-each-copy-carries-its-licences.md).*
