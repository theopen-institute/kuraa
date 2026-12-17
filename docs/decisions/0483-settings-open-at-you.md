---
status: done
area: interface
changes: [0064, 0304]
---
# 0483 · Settings opens at You, however it is opened

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0879](0879-settings-on-a-phone-a-list-then-a-section.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-07); built.** It changes [0064](0064-four-kinds-of-settings.md)'s ⌘,
(at what is in front of you) and widens [0304](0304-the-sidebars-settings-open-at-you.md) from the sidebar's ⚙ to
every way of opening Settings.

The owner: *"Why is the default settings tab somewhere in the middle? Shouldn't it be the first one 'You'?"* Settings
opened at a different section depending on how it was opened: ⌘, at the open document, else the workspace (0064);
the ⚙ and the menu's **Settings…** at You (0304); ⌥⌘,, the command list's **Settings** and the desktop app's menu
bar at the section last shown. With a document open, the shortcut most used landed on the third tab of seven, and the
others followed it there once it had.

## Decided

- **Settings opens at You** wherever a section isn't asked for: the menu's **Settings…**, ⌘, (Ctrl+,), ⌥⌘,
  (Ctrl+Alt+,), the command list and the desktop app's menu bar. Never at what is in front of you, nor at the section
  last shown (`settingsWindow.ts`: `openSettings()` defaults to You; `openSettingsHere` is gone).
- **A section asked for is still opened there:** **Document settings…** and a file's right-click menu at the
  document, a component's link at its own settings (0183), a workspace's sync failing at the workspace or the
  component that failed, closing refused at the section with the value not valid.
- The other sections stay a click away in the list on the left.
