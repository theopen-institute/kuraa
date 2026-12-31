---
status: done
area: interface
---
# 0526 · Your shortcuts

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md).
<!-- /made -->

> Asked by the owner (2026-12-08): *"I'd like an interface for managing and changing hotkeys. This could be a component
> that other components could feed hotkey configurations into... a central place for all of it."* Then: *"Specifically,
> can you make command comma pop up settings in the web browser"*, which in Safari opened Safari's own Settings; and,
> told why, *"yes, do 2 for safari. This is just a small part. The manager is what's important."*

**Status: built.** It lets people change the one keyboard map's keys ([0091](0091-the-feature-runtime-commands-and-places.md)'s
commands, [0417](0417-feature-5-shell-and-surfaces.md) §2's map), and makes the Markdown and shortcuts sheet
([0085](0085-a-tidier-shortcuts-sheet.md)) where it is done. It adds no Settings section.

## Where keys came from

Kuraa already had the central place the owner described, for reading: components give the shell commands with their
keys (`shell.menus`, views, surfaces, search), the core binds them once in one keyboard map, refusing keys something has
already, and the shortcuts sheet lists every one. What it did not have was a way to change them. Keys came from four
places, each fixed in code: the app's own (`APP_KEYS`), components' commands, the editor modules' key bindings (built
into each module's ProseMirror keymap, listed in its `help`), and the workspaces' keys (0394, already given in
Settings › You).

## Slots

Every key that may be changed is a **slot**, named by what it does:

- **The app's**: `core:settings`, `core:preferences`, `core:help`, `core:new-document`, `core:navigation`,
  `core:beside`, `core:split-down`, `core:back`, `core:forward`; and the app's commands that have no keys at first,
  which may be given some: `core:split-window-right`, `core:split-window-down`, `core:close-pane`, `core:close-tab`,
  `core:add-workspace`, `core:source`, `core:format-bar`, `core:document-settings`, `core:copy-link`. These are the ids
  Go to file's `>` already gave them.
- **A component's command**: `<feature>:<command>`, as its contributions name it.
- **An editor module's key**: `editor:<its key>` (`editor:Mod-b`), by the key it has at first, as its `help` lists it.
  Named by the key, not the module, so Bold changed in Markdown is changed in R Markdown too, as they share their keys.

Undo and Redo, a code chunk's Run (the contract's `CODE_RUN_KEYS`), keys without a modifier (Tab, Enter: typing's), a
workspace's keys (given in Settings › You) and a component's own `help` lines that are not commands (the file list's
arrows) stay as they are.

## Your changes, a setting of yours

Your changes are `shortcuts` in your settings (0205): by slot, the keys it has, or `''` for none, where they differ from
its default. They follow you to your other devices as the formatting bar does, and may be set differently on one device
like any setting of yours (0239). The host keeps at most 1000, each name up to 200 characters and keys up to 60.

A slot has its keys: yours where you changed them, else its default, unless you gave that default to another slot (a
key you chose is never also another's default). The app's keys are written into `APP_KEYS`, now reactive, which every
place that handles or shows them already read. Components' commands claim their keys as changed, before the map
refuses clashes, so a clash is still refused and said only between components' defaults. `ctx.keyLabel(keys)`, given
a component's own default keys or an editor module's, says them as they are now, so the formatting bar's tooltips and
a component's own buttons follow; a component need do nothing.

## An editor module's keys, at the page's edge

An editor module builds its keys into its own ProseMirror keymap, and the contract does not ask it to take them from
anywhere. So they are changed before the editor sees a key: a listener on the window, before anything else (capture),
for keys pressed in an editor (`.ProseMirror`):

- **A key you gave a module's key** is stopped and pressed again on the editor as the module's own key, a key press
  marked as made here (`handedOn`) that nothing else acts on. ProseMirror's key bindings take it as a person's
  (`pressOf`, with the legacy `keyCode` they still read for a shifted key).
- **A module's key given away**, or any key you gave to the app or a command, never reaches the editor: it goes to the
  page's keys, so ⌘B given to *Hide or show navigation* hides navigation from the editor too.

Every editor module, a third party's included, is changeable this way without changing; the alternative, a contract
asking modules to bind from a map, would leave out every module that did not.

## The sheet changes them

**Change shortcuts** in the sheet's header (and **Change shortcuts…** in Go to file's `>` and the desktop app's menu,
beside Settings) makes every key that may be changed a button, and lists the lines without keys that may be given
some. Click one and press the keys:

- **Esc** keeps it as it was; **Backspace** (or Delete) leaves it with none; **Tab** moves on.
- **Keys that cannot be a shortcut** are refused, saying why: a shortcut has ⌘ or Ctrl, or ⌥ with a key that types
  nothing (an arrow), or is a function key. ⌥ with a letter types a character on a Mac.
- **Keys kept** are refused, saying why: editing's and the app menu's (`RESERVED_KEYS`), ⌘Y, a chunk's Run, the
  workspaces' keys, and the browser's own (below).
- **Keys something else has** are offered: *"⌥⇧⌘B is already for "Bold". Use it for "Hide or show navigation"
  instead?"*, **Use it here** or **Keep it there**. Taken, the other has none. Keys of a line that stays as it is
  (Undo's) are refused.

Changed keys are marked; ↺ beside a line puts it back (offering to take its keys back the same way), and **Put every
shortcut back**, clicked twice, puts all of them back.

## Safari keeps ⌘, for itself

In Safari, ⌘, opens Safari's own Settings before the page is told of the key, whatever the page does (Google Docs has
the same trouble); the browser tests never saw it, as Playwright gives keys to the page directly. Kuraa already had ⌥⌘,
for Settings (0483), which Safari passes on. So in Safari on Apple's systems (`browserKeys`: not the desktop app's web
view, which does not call itself Safari), ⌘, is the browser's: Settings shows and lists ⌥⌘, alone, and ⌘, is refused on
the sheet, saying so. The browser specs that press ⌘, press ⌥⌘, in WebKit on a Mac, as Playwright's WebKit calls itself
Safari. Someone who wants ⌘, in Safari may give Safari's own *Settings…* menu item another key in macOS's App
Shortcuts; Kuraa does not.

The sheet's line *Settings, for the open document* lost its note, untrue since 0483; ⌥⌘, is *Settings, another key
for it*.

## Not done

- Keys of the source editor (CodeMirror), whose modules list none. *Known limit.*
- A component's keys that are not commands (its own key handlers, the file list's arrows): they are not the map's. *Decided against: they are not the map's.*
- More than one key for a slot beyond its defaults (a module's line keeps one slot for each key it lists).
  *Known limit.*
- Importing or exporting a keymap, or presets (another editor's keys). *Decided against: [1134](1134-ten-more-open-questions-lists-chapters-and-openings.md), they follow you between
  devices.*
