---
status: done
area: interface
changes: [0094, 0116, 0192, 0390, 0471, 0510, 0526, 0604, 0982, 1093, 1110, 1121]
---
# 1134 · Ten more open questions: settings' lists, books by status, notes in the line, and openings that stay still

> Ten more of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-31): *"Yes, do all ten as you recommend"*. Built; untried on a tablet.**

## What is decided

1. **Each item of a list in your settings is dated apart** ([1110](1110-your-settings-on-random-histories.md),
   [1093](1093-a-change-to-your-settings-as-its-steps.md)): two devices that change different shortcuts, switches or names
   of keys while apart each keep theirs. *Built.*
2. **Export only the documents with a status** ([0094](0094-word-counts-and-document-details.md)): the statuses ticked in a
   folder's Export, kept with the book. *Built.*
3. **Scrivener's notes in the line** ([0116](0116-importing.md)): an inline annotation comes in as a comment on the word
   before it, an inline footnote as a footnote. *Built.*
4. **Rename, move and put back on a tablet** ([0390](0390-folders-and-trash-on-a-tablet.md)): **Rename…** and **Move to…** in
   a row's ⋯, and the tablet's trash listed last, each thing in it with **Put back**. *Built.*
5. **The kinds of block offered as you type ```` ``` ````** ([0510](0510-a-blocks-kind-cued.md)). *Built.*
6. **Split here** in the text's right-click menu ([0192](0192-one-page-tabs-and-beside.md)). *Built.*
7. **Field memos on Khaani's calendar** ([0604](0604-observations-by-day-and-a-field-memo-copied.md)), on the day of the
   observation they were written from, quieter than it. *Built.*
8. **An opening that stays still** ([1121](1121-nothing-moves-as-it-opens.md),
   [0982](0982-a-documents-room-asked-for-at-once-and-a-first-screen-before-the-code.md)): the formatting bar's room is kept
   from the start, and the first screen is in the light or dark you chose and your theme's colours. *Built.*
9. **An export with no style keeps Pandoc's plain look** ([0471](0471-export-styles.md)): Kuraa's styles are there to choose.
   *Decided against; nothing to build.*
10. **No importing or exporting shortcuts, no other editor's presets** ([0526](0526-your-shortcuts.md)): yours follow you
    between devices already. *Decided against; nothing to build.*

## How

- **Settings.** The file has an entry for each item (`item:<setting>:<place>`), beside a list written whole before, which is
  still read: an item counts where it is as late as the list, or later. The order of your workspaces, the theme and your
  name are each one thing, and stay whole.
- **Enter makes the block of what you typed.** The list after ```` ``` ```` never has one chosen for you: an arrow chooses, and
  Tab takes the first. So ```` ```text ```` is not made *textile* by a list. With nothing typed it offers only the chunks that run here
  and the diagrams; a letter brings the languages.
- **Split here is offered only where a split would do something**: with text before the place and after it. Any component
  may offer something at a place in the text so (`placeActions`).
- **Put back goes to the top of the tablet's library**: the tablet does not say where a thing was. A folder comes back with all
  in it.

## What to know

- A device on an older Kuraa goes on reading the lists as they last were whole: it does not see an item changed since on a newer
  one until it is updated. What it changes itself still reaches the others.
- Of 2,500 random histories of devices' settings, one loses a change: two devices that signed each other out, the change
  known to them alone. It does so before this too.
- A document whose status is not ticked is left out though its box in the list is ticked, and is shown so. With no status
  ticked, everything is in, as before.
- A field memo from observations of several days is on each of those days; one from an undated observation is on none.
- The first screen is still in the system's light or dark on a server's page, where what is kept is each signed-in person's
  own, and on the apps' own page before their host has started. Its words are still English.
- New: `kuraa.prosemirror` 1.11 (`codeKinds`), `editor.plugins` 1.6 (`placeActions`), `devices.kinds` and `devices.devices` 1.3
  (`restore`, `move`, `rename`). Each only adds.
- Renaming, moving and putting back were tried against a stand-in for reMarkable's cloud, not on a tablet.
