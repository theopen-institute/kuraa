---
status: done
area: interface
changes: [0345, 0483]
---
# 0879 · Settings on a phone: the list of sections, then a section

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0992](0992-back-in-settings-by-a-swipe.md), [1007](1007-a-components-settings-on-its-page.md) and [1149](1149-ten-more-open-questions-bibliographies-and-back.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-17); built.** It changes [0345](0345-sheets-pinches-and-what-hover-showed.md)
(Settings on a phone: a row of tabs across the top, fading at its right) and [0483](0483-settings-open-at-you.md)
(Settings opens at You however it is opened) on a phone.

The owner: *"The bar at the top of settings on mobile for accessing different settings types is really clumsy. There's
got to be a better way to do it."*

## What was wrong

Below 640px the window's list of sections, a column on the left on a computer, was turned sideways into one row of
tabs under the clock: You, Document, Workspace, Host, Components, Acknowledgments and the workspace switcher. On a
phone only the first three or four fit; the rest were off the right edge behind a fade, which said *more* but not
what, and were found by scrolling the row. The section shown was marked by a tint on one word, with no title, as the
heading was hidden; and every row's second line, what the section is about now (your name, the document's name, how
many features are on), was hidden too, though it is what the list is for. On Components, that section's own row of
tabs sat beneath, two bars stacked. A tab row that scrolls is a computer's idiom shrunk down; no phone's own settings
have one.

## Decided

**On a phone (below 640px), the list of sections and a section are two screens**, as a phone's own settings are.

- **The list** is the computer's: each section a row, its name and beneath it what it is about, with › at its right as a
  row that opens a screen; the heading *Settings* and the release above, the workspace switcher ([0552](0552-another-workspace-from-settings.md))
  at the foot. Nothing is hidden from it on a phone any more.
- **A row tapped shows its section** in the list's place, the section's name its title, and **‹ Settings** at its head
  going back to the list. Components' own tabs (You, Workspace, Device: [0614](0614-components-in-tabs-by-level.md)) are then
  the only row on that screen.
- **Opened plainly, it opens at the list on a phone**, not at You: the sidebar's gear, the menu's **Settings…**, ⌘,
  and the command list, wherever no section is asked for. On a computer these still open at You (0483).
  `openSettings()` now asks for no section (null), and the window makes it You or the list by its width.
- **Opened at a section, it shows that section at once**, the list behind ‹ Settings: Document settings…, a file's
  right-click menu, a component's link to its own settings ([0183](0183-settings-opened-at-a-place.md)), a link's place in
  You ([0502](0502-links-to-settings-and-documents-by-id.md)), and closing refused at the section with the value not valid. A place
  asked for while the window is open goes there too.
- **Done** stays at the foot of both screens, and closes as it did, keeping what was changed ([0063](0063-settings-keep-what-you-change.md)).
  Escape closes too; it does not go back to the list.
- **Above a phone's width nothing changes**: the list beside the section, as before. The window keeps which it shows
  as state (`listShown`), which the styles read only below 640px; a window made narrower while open shows the section
  it was at, with ‹ Settings; made wider, both.

Built in `SettingsWindow.vue` (the state, ‹ Settings), `settingsWindow.ts` (no section asked for), `style.css` (the
phone's two screens in place of the row) and `settingsSections.ts` (`PHONE_QUERY`, the width the styles use); the
phone's spec (`touch.spec.ts`) goes to the list, a row, back and another row.

## Not decided

- Whether the phone's back gesture (the browser's back, the Android back button) should take the list back before it
  closes the window, as the browser trail does for a page opened in a section.
  *Done in [0992](0992-back-in-settings-by-a-swipe.md) for the swipe, and in [1149](1149-ten-more-open-questions-bibliographies-and-back.md) for Back.*
