---
status: done
area: interface
changes: [0372, 0493, 0492, 0604, 0606, 0852, 0873, 0877, 0878, 0930, 0936]
---
# 1108 · Ten open questions answered

> Ten of the questions the records had left to the owner, each answered as it was recommended.

**Status: decided by the owner (2026-12-30): *"Do all 10 as you recommend"*. Built.**

## What is decided

1. **A document set lists the files beside its documents**: a picture, a PDF, an EPUB, an Office file, each by its
   name, opened by a press. They have no fields, so no values, no box to tick and no set's defaults
   ([0372](0372-in-and-out-of-a-set-by-dragging.md)). Only files Kuraa shows: any other stays in the file list alone.
   *Built.*
2. **A set's title is the one way to open its document**: the ↗ at the row's end is gone, and its column with it
   ([0493](0493-a-sets-title-opens-its-document.md)). ⌘Return in a title being changed opens it from the keyboard. *Built.*
3. **A notes workspace lists its newest first** ([0877](0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md)):
   the last changed at the top of each folder, folders by name before them, and an order given by hand still kept. It is
   a parameter of a workspace, `order` (`title`, the usual, or `newest`), which the notes kind presets: a step of
   [0878](0878-workspace-parameters.md)'s. A file says when it changed only where it is asked for, and whatever lists the
   files follows it. *Built.*
4. **Return in the built-in search makes a note** of what was typed, where nothing was found, and opens it; where a note
   has that name already, it opens that one. Not while files are still being read, nor for a search with conditions.
   *Built.*
5. **The observations' calendar is a month or a week.** Its List said what *By day* says just below it
   ([0606](0606-khaani-dashboard-pared-back.md)). *Built.*
6. **＋ on a day of the calendar** asks a title and makes an observation of that day
   ([0604](0604-observations-by-day-and-a-field-memo-copied.md)). On a touch screen it is in the week alone, a month's
   days being too small for it. *Built.*
7. **A (?) on a phone opens a sheet** at the foot of the screen, not a box over what it explains
   ([0930](0930-fewer-words-everywhere.md)). *Built.*
8. **A site's drafts come only when asked for** ([0873](0873-a-site-linked-whole.md)): **Drafts too**, on the link's
   line in Settings › Workspace, off for a link made from now on. A link made before keeps bringing them, as its person
   has had it. Turned off, or a post made a draft again, nothing already in the folder is taken away. *Built.*
9. **Servers are released for Linux alone** ([0852](0852-a-releases-files-named-one-way.md),
   [0492](0492-smaller-downloads.md)): two archives where there were six. No other had ever been downloaded. A server on a
   Mac or Windows keeps running, and says that a release has none for it, where it would have said it was the latest.
   `build-server.mjs` still makes one for any of the six, named to it. *Built.*
10. **Reports can be sealed to a key the server does not have**
    ([0936](0936-reports-of-what-went-wrong.md)). `kuraa server reports new-key <file>`, on the reader's own computer,
    makes a key; its public half, given to the server with `reports key`, is what reports are sealed to from then on.
    `reports sealed`, on the server, hands them over as they are, and `reports open <file>` opens them where the key is.
    A server given none makes one of its own as before, so that turning reports on in the app stays one switch; and one
    given a key keeps its own for the reports from before. *Built.*

## What to know

- A reader's key is in one file: lost, the reports sealed to it are lost (each is kept 30 days). Give the server another.
- `sites.kinds` 1.1 (a listed document's `draft`), `kuraa.page.files` 1.8 (`createNamed`), `shell.surfaces` 2.9 and
  `shell.search` 1.1 (what a search found), and feature-kit 7.1 (a file's `modified`): each only adds.

## Tested

Unit tests of each rule: the order, the drafts through a link's life, the reader's key as the program is run on both
sides. In the browser: a picture in a set, the notes workspace's order and Return, ＋ on a day, a site's drafts asked
for, and the (?) on a phone.

Not tried: a real Ghost site, a release's two archives (the next release makes them), and a phone in the hand.
