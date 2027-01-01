---
status: done
area: interface
---
# 0395 · The browser's Back goes through the places seen

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1149](1149-ten-more-open-questions-bibliographies-and-back.md).
<!-- /made -->

> Adds to [0192](0192-one-page-tabs-and-beside.md) (each tab keeps the way back, by ‹ ›, keys and a mouse's buttons):
> there, a tab's own Back; here, the browser's, for the window.

**Status: built.** A user's request: *"If you push the back or forward button when you're in a browser, it causes you
to go back or forward to recent files instead of to the most recent page before opening the Kuraa website."*

The web client had one address throughout, so the browser held one step for all of Kuraa: its Back (the button, ⌘[,
a trackpad's swipe) left Kuraa for whatever page came before it, however much had been opened since. A stray swipe
was enough to leave.

## What changed

- **Each place seen is a step in the browser's history**: as the active pane comes to show something else (a file
  opened in place, a tab shown, opened or closed, the tab's own ‹ ›, another workspace), the page adds a step to the
  browser's history (`history.pushState`), the place in its state: the pane, the tab and what it shows, and the
  workspace (`browserTrail.ts`).
- **The browser's Back and Forward show that place again** (`layout.showPlace`): in its own tab, through that tab's
  history, several steps at once where need be, so the tab's ‹ › agree with where the browser now is; a tab since
  closed opens again as a tab of its own; a step in another workspace opens that workspace. A step whose file is
  gone, or that shows what is shown already, is passed over, the way the person was going: each press shows something
  else.
- **Out of Kuraa only past the first place**, as the browser goes; and Forward back into it (or a reload) shows the
  place its step kept.
- **One way back for the window, beside each tab's.** The browser's history is one list for the window, a tab's
  (0192) one per tab. Making the browser's Back a tab's was the other way weighed: the two lists part as soon as
  another tab is shown, so Back would do nothing while the browser still had steps, or leave Kuraa while the tab had
  places to go back to, and Forward cannot be given a step at all. Through every place seen, the browser's list is
  always the page's own, and each press does something. The tab's ‹ ›, its keys and a mouse's back and forward buttons
  stay the tab's.
- **What is no step**: another pane made the active one while each shows what it did (both were in sight); the same
  thing under another name (a rename followed, a folder in another of its views, 0150's files chosen together); and
  whatever happens without the person (a file deleted on another device closing its tab, the panes read as the page
  opens), which changes the step the browser is at instead, by the browser's user activation
  (`navigator.userActivation`). Browsers pass over steps a page adds unasked, so a step only for what was done keeps
  the list as the browser keeps it.
- **The address does not change.** What is open stays out of the address bar, and out of what a browser syncs of its
  history (the token is taken out of it for the same reason); the window's title still names the open document, as
  it did.

## Where it applies

In every client, as the page is the same; only a browser gives a way to it. The desktop app's web view has no Back
(and Backspace never goes back, 0192), and the phones' none either.

## Not done

- An address for each document, to bookmark or send: links to Kuraa are their own decision, held by the owner.
  *Done in [0502](0502-links-to-settings-and-documents-by-id.md), where the app has links (the desktop, a phone).*
- A list of recent files of its own: a browser's long press on Back lists the steps, by the window's title as it was.
  *Done in [0955](0955-recent-files-first-in-go-to-file.md).*
