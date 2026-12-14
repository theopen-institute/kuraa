---
status: done
area: render
---
# 0484 · Your name chosen where you export; Settings › You and Leave tidied

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0769](0769-your-identity-says-where-it-is-kept.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-07); built.** It moves [0458](0458-your-name-in-files-you-export.md)'s
setting out of Settings › You, and rearranges two parts of You
([0376](0376-your-workspaces-on-all-your-computers.md), [0394](0394-workspace-keys.md),
[0463](0463-workspaces-in-the-order-you-give-them.md), [0402](0402-signing-out-of-a-device.md),
[0433](0433-your-devices-and-a-device-removed-comes-back.md)), and moves [0230](0230-workspace-settings-tidied.md)'s note
on why the owner can't leave into the dialog Leave opens.

The owner: *"Instead of putting this in 'You' settings, I'd like this to be in the export menu, and the app should
remember the user's setting from session to session"*; then, of *Workspace order and keys* and *Your workspaces*,
*"merge these two sections"*; and *"move 'sign out' into the previous section"*, Your devices. Asked the difference
between Add a device… and *Sign in here as you from another device*, and whether the line saying whom you are signed
in as should go to the bottom, they took both suggestions below. Of *Make someone else the owner first* beside a
greyed-out Leave: *"show that inside the button dialog … It's a rare thing, so no need to clutter up the main
panel."*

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
- **Your identity**, one card under Your devices: whom you are signed in as, on which device, your recovery key's
  state and where your identity's key is kept (with *Keep it only here* where asked), then, folded, *Lost a device…*
  and *Keys*. It was the first card of the part; it is read and acted on less often than the devices.
- **Sign in here as you from another device** is offered only where this device has no identity yet. It is the other
  end of Add a device…: on a device that has one, it could only replace it, and Move your identity… moves it. A new
  device signs in from the welcome ([0386](0386-welcome-signs-you-in-from-another-device.md)) or here.
- **Leave this workspace…** is never greyed out. Chosen by the owner, it opens a dialog that says why they can't leave
  and what to do first (choose someone in the list, Transfer ownership), with OK alone; nothing is left on the panel.

## Why in the Export panel

The tick decides what goes into the file being exported, so it is seen where the file is made, not in a list of
settings visited once. It stays one setting for all documents: a name in a file's details is a choice about you, not
about a document.

## Why the rare things in dialogs and folds

The owner leaving, signing in as someone on a device already yours, and your identity's details are each met rarely.
Said where they are met (a dialog when Leave is chosen, the card at the bottom of You), they no longer stand between
someone and the settings used every day.
