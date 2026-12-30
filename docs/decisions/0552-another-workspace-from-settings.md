---
status: done
area: interface
---
# 0552 · Another workspace opened from Settings, Settings staying open

> Asked by the owner (2026-12-08): *"I want to be able to change the current workspace (maybe with the hotkey) while in
> the workspace settings menu or in any settings menu so that I can change a bunch of workspaces settings at once"*.

**Status: built.** It adds to [0532](0532-workspace-keys-by-their-place.md) (the workspaces' keys) and to the Settings
window ([0060](0060-one-settings-window.md), [0064](0064-four-kinds-of-settings.md)), which had opened on one workspace
only: to set the same thing in another, it was closed, the workspace switched, and Settings opened again at You.

## What is decided

- **A workspace's key works in Settings** (⌘1–⌘9; ⌃⌘ in a browser on a Mac; none in other browsers, as 0532): the
  workspace in that place opens, and Settings stays open on it at the section shown. It is the one key of the page's
  that does not wait for a dialog, and only for Settings with nothing over it (a question it asks, a component's
  panel): there it waits as before.
- **A chooser at the foot of Settings' list of sections** (since moved: below), *Workspace*, lists the workspaces as the menu does, each with
  its key; choosing one does what its key does. Shown where there are two or more. At a narrow width, where the list
  is a row, it is at the row's end.
- **Nothing changed is lost.** What Settings keeps as it closes is kept as it was: your settings and the workspace's as
  they are changed; the host's, the same whichever workspace is open, still applied as Settings closes. The open
  document's header, written as Settings closes, is written before the other workspace opens; a value it refuses keeps
  the workspace as it is, at Document, saying why.
- **Each section follows the workspace now open**: Workspace is read again for it (its people, groups, servers), as
  Components, Host and Document already followed it.

## Moved to the bar at the window's foot (2026-12-23)

The owner: *"The workspace selector … here fits in oddly. Should it go into the bottom bar, along with the 'Done
button'?"* Among the sections it was the one thing that is not a place to go, and with Acknowledgments in a group of its
own beneath it ([1009](1009-components-settings-by-topic.md)) it read as that group's heading. It is for the whole
window, whichever section is shown, as the bar is.

- **On a computer**, it is at the left of the bar, *Workspace* and the chooser on one line, in line with the list's
  words; Done stays at the right. What the bar says of a change still waiting goes between them, and the chooser
  narrows for it.
- **On a phone**, whose bar shows only while something waits on it
  ([0879](0879-settings-on-a-phone-a-list-then-a-section.md)), it stays at the foot of the list, now below
  Acknowledgments and not between the groups.

## Not done

- **A chooser in the window's heading**, beside its title: the list's foot keeps it out of each section's own heading,
  which is the workspace's name (renamed there, 0061) only in Workspace. *Decided against: the list's foot keeps it out of each section's own heading.*
- **Changing several workspaces at once** (one setting set in all of them): each is changed in turn. *Known limit.*

## Where it is

`useAppKeys` (`appKeys.ts`, with `dialogsOpen` in `focus.ts`) lets a workspace's key through with Settings alone open;
`openWorkspace` in `App.vue` asks `SettingsWindow.beforeSwitch` first; the chooser in `SettingsWorkspaceSwitch.vue`,
`beforeSwitch` in `SettingsWindow.vue`, `SettingsWorkspace` keyed by the workspace. Test: `hub.spec.ts` (0552).
