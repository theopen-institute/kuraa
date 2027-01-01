---
status: done
area: apps
---
# 0412 · Closing shows it is at work

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0858](0858-a-testers-fourth-round-sync-words-tables-and-pastes.md).
<!-- /made -->

> Extends [0131](0131-closing-says-so.md) (the closing page) and [0244](0244-kept-in-the-menu-bar.md)
> (kept in the menu bar).

The owner asked that quitting show, as it happens, that Kuraa is syncing, so that nobody takes it
for frozen. The closing page of 0131 said one line for the whole wait (*Saving your work…*, then
*Your work is saved. Sending the latest…*) beside a spinner 18 px across. Pushing to an online copy
can take up to 8 s, and letting go of the other devices up to 5 s more, so for most of a slow quit
nothing on the page changed but that small spinner. Kept in the menu bar with its window hidden,
quitting showed nothing at all: only the icon, staying where it was.

## What changed

- **Each workspace's step, as it goes.** `CloseOptions.step` (`CloseStep`) is called as each step of
  a workspace's stopping begins: `saving` (its open documents, on this computer), `sending` (with
  `online` where it has online copies, `devices` where it has a device network), `done`. The hub
  adds which workspace it is (`workspace`, `name`), and says `done` too for one whose stopping
  failed. The desktop host tells the shell (`{ event: 'closing', … }`); the shell keeps each
  workspace's latest step, in the order they were first heard of, and gives the whole list to the
  closing page (`closing-steps`, and `closing_steps` for a page that loads late). Host events now reach
  the shell with their whole message, not just their name.
- **The page lists them.** Under the line it had, a row for each workspace: its name, a turning mark,
  and *Saving…*, *Syncing with its online copies and your other devices…* (or only one of them, or
  *Finishing…*), then a check and *Done*. In place of the small spinner, a bar with a stretch running
  along it, as long as anything is under way. After two seconds it counts the seconds. With less
  motion asked for (`prefers-reduced-motion`), the bar and marks pulse instead of moving, so something
  still changes.
- **The Dock's icon says so too.** While the app closes, the window's progress bar is set to
  indeterminate (on a Mac the Dock's icon, on Windows the taskbar's), until the app has gone.
- **A hidden window is shown, should closing take a while.** Kept in the menu bar with the window
  hidden (0244), Quit Kuraa from the icon's menu, or the system logging out, shows the window with the
  closing page once a second and a half has gone by and the host has not yet stopped. Most quits are
  over by then, and nothing shows. Not as tests run the app (`KURAA_HIDDEN_WINDOWS`).

## Not done

- **How much is left to send.** The page says what each workspace is doing, not how many commits or
  bytes are still to go: git's push reports neither in a form worth showing, and the wait is bounded
  (8 s for a push) anyway. *Decided against: git's push reports neither in a form worth showing, and the wait is bounded.*
- **The words in the language packs.** The closing page is one of the shell's own pages, whose words
  0269 leaves for later (its step 5); they stay English, as they were. *Done in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
