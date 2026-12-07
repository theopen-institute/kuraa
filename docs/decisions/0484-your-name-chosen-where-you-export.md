# 0484 · Your name chosen where you export; You's workspaces and Sign out… together

**Status: asked for by the owner (2026-12-07); built.** It moves [0458](0458-your-name-in-files-you-export.md)'s
setting out of Settings › You, and rearranges two parts of You
([0376](0376-your-workspaces-on-all-your-computers.md), [0394](0394-workspace-keys.md),
[0463](0463-workspaces-in-the-order-you-give-them.md), [0402](0402-signing-out-of-a-device.md),
[0433](0433-your-devices-and-a-device-removed-comes-back.md)).

The owner: *"Instead of putting this in 'You' settings, I'd like this to be in the export menu, and the app should
remember the user's setting from session to session"*; then, of *Workspace order and keys* and *Your workspaces*,
*"merge these two sections"*; and *"move 'sign out' into the previous section"*, Your devices.

## Decided

- **Put my name in the file**, a tick in the Export panel beside *Update when saved*, where the formats to export as
  are; gone from Settings › You. It is the same setting as before (`nameInFiles`): one of yours, on unless turned off,
  remembered from one session to the next and kept in step among your computers (0205), for every document and every
  way a file is exported (Export as, Export to Word with comments, a book compiled, a PDF sent to a device). Its
  tooltip says what it does.
- **`kuraa.renders` 1.1**: the renders' service gives `nameInFiles` (`on()`, `set()`, `onChange()`), as the Export
  panel is a sealed component ([0426](0426-every-component-sealed.md)) and reaches your settings only through the core. The core still puts the name in
  each render it asks for while it is on (0458); the panel only shows and changes it.
- **Your workspaces, one section** in Settings › You: their order and keys first, as before, then *On your other
  devices*, those to copy here, under one heading, *Your workspaces*. Where no workspace is on this device, only the
  second part is shown; where workspaces may not be added here, only the first.
- **Sign out…** is at the foot of *Your devices*, under Add a device… and Move your identity…, not in a section of
  its own; where your devices are not listed (no identity here yet), it keeps one.

## Why in the Export panel

The tick decides what goes into the file being exported, so it is seen where the file is made, not in a list of
settings visited once. It stays one setting for all documents: a name in a file's details is a choice about you, not
about a document.
