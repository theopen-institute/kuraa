---
status: done
area: interface
changes: [0178]
---
# 0993 · Keys for the tabs and the panes

> Builds what [0178](0178-panes-and-tabs.md) left open: *"Keys to close a tab and to move between panes and tabs: a
> browser keeps ⌘W, ⌘1… and ⌃Tab for its own tabs. The desktop app could take them."* ⌘W came with
> [0444](0444-cmd-w-closes-the-tab.md).

**Status: built.**

## What is decided

In the Kuraa app alone; in a browser these keys stay the browser's, for its own tabs, as ⌘W does (0444). Ctrl in place of
⌘ on Windows and Linux, as there.

- **⌃Tab and ⌃⇧Tab**: the next and the previous tab of the pane you are in, round from the last to the first, as
  browsers and editors have them.
- **A tab by its place: ⌃1 to ⌃8 that tab, ⌃9 the last; Alt+1 to Alt+9 on Windows and Linux.** Not ⌘1–⌘9, as browsers
  have them: in the app those are the workspaces' ([0394](0394-workspace-keys.md), [0532](0532-workspace-keys-by-their-place.md)),
  which the records keep. ⌃1–⌃9 (Alt+1–9 elsewhere) are the editors' keys for a tab by its place where ⌘1 goes
  elsewhere, and nothing in the app had them (⌥⌘1–3 are the headings, ⌃⌘1–9 the workspaces in a browser on a Mac).
- **⌃\` and ⌃⇧\`: the next and the previous pane**, in reading order, round; the focus goes to its document, so what
  is typed next goes there. Nothing moved between panes by a key before. Not the editors' ⌘K then an arrow: ⌘K is a
  link in the text. ⌃\` sits beside the Mac's ⌘\`, the next window of an app. Not while a document is shown alone.
- **Shown where the app's other keys are**: on the shortcuts sheet (⌘/) under *Finding your way*, and as **Next tab**,
  **Previous tab**, **Next pane** and **Previous pane** in the View menu and in Go to file's `>`, where there are
  several tabs, or panes. The page has the keys first, before an editor; the menu's keys are for when it does not.
- **Kept from components** (0189) and from the keys you give (0526), as the app's and a browser's both.

They wait while a dialog is open, as the app's other keys do. They are not keys you change (0526): a browser's own,
like Undo's.

## Where it is

`TAB_KEYS`, `tabNumberSpec` and `tabKeyOf` in `core/client/src/keys.ts`; the moves in `layout.ts` (`stepTab`, `tabAt`,
`paneAfter`) and `paneCommands.ts`; the keys in `appKeys.ts`, the commands in `appCommands.ts`, the sheet's lines in
`help.ts`; the View menu's place in `components/menu-bar/src/menus.ts`. Tests: `core/client/test/layout.test.ts`,
`polish.test.ts`, `commands.test.ts`.
