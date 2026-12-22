---
status: in progress
area: apps
changes: [0972, 0984, 0490, 0905, 0558, 0318]
---
# 1006 · The iPhone's reports of 21 December: a host started again loads its page, a peek's × to press, its top kept

> Changes [0972](0972-the-page-and-the-app-hold-what-they-are-given.md) (the iPhone's page's address),
> [0984](0984-back-from-the-background-without-a-wait.md) (a host started again on coming back),
> [0490](0490-peeks-over-the-page.md) (what a peek draws), [0905](0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md) and
> [0558](0558-a-page-for-writing.md) (the caret a document opens with), and
> [0318](0318-a-fingers-targets.md) (a folder's fold on a touch screen).

**Status: asked for by the owner (2026-12-22)**: App Testing's reports triaged, the plain bugs fixed here, the rest
recommended. Tried by tests on a Mac and, for step 1, in a WebKit view on a Mac; not on an iPhone.

## Decided

1. **A host started again on the iPhone loads its page again.** *"Still getting a lot of errors like this. Hard
   quitting seems to fix it"*, with *Your access code was not accepted*. Where iOS has taken the host's socket while the
   app was away, the app starts the host again (0984), at the same port with a new access code, and loads its page. Since
   0972 the code is after the `#`, so the new address differed from the one shown only there, and WebKit takes that as a
   place in the page it has: nothing was loaded, and the page went on with the code of the host that was gone, refused
   everything until the app was quit. Tried in a WebKit view: one request for two such loads, the page's code still the
   first. The address now names the start before the `#` too (`?start=`), taken out as the page begins. The desktop
   app's always had something there (`?kuraa-shell=1`). *Built* (Host.swift, phone-bridge.ts).
2. **The iPhone's host says its release.** Settings said *Kuraa, from the repository*: the phone's host was never told
   which release it is, so it told its workspaces' other devices none either. The app now gives it, as the desktop app
   does (`KURAA_APP_VERSION`). *Built* (Host.swift, phone.ts).
3. **A peek's bar can be seen and pressed on a phone.** At a phone's width the page's pane is drawn up under the clock
   and battery, and so was the pane in a peek: over the peek's own bar, hiding its ×. *Built* (style.css).
4. **A peek shows no way back.** The crumbs of a document in a peek opened the folder in the peek; the page it was
   opened from is there under it, and its bar opens it as a page. At every width. *Built* (paneViews.ts).
5. **A document opened is kept at its top as its pictures load.** It opens with the caret at the end of its text and
   the page at its top (0905). In a short text with pictures that caret was on the screen until they came, and was
   then kept where it was as the line being written (0558), scrolling the page down to its end. It is no such line
   until the person types or moves it. *Built* (caretPlace.ts).
6. **A folder's name starts where a file's does on a touch screen.** A folder's icon took a finger's 32 px of the row
   (0318), so its name began 20 px further in than a file's, and further than what is in it. The icon's room to press
   is the same, reaching over what is beside it. *Built* (the files component's styles).
7. **What could not be opened is said below the page's top buttons**, which were drawn over its first line. *Built*
   (the text editor's styles).
8. **No folder to choose for new workspaces on a phone.** The app keeps them in the one folder its Files app shows;
   the card is not shown there (`workspacesFixed`), and one chosen before is passed over. *Built* (hub-settings.ts,
   SettingsHost.vue).

## Not decided

- *Done* in Settings on a phone: a × at its head in place of the bar at its foot, the bar shown only while something
  waits on it (a restart, a value refused). Recommended. *Settled by [1007](1007-a-components-settings-on-its-page.md).*
- *Running code* in Settings › Host: on a phone, where no code runs, most of it says nothing. Recommended: moved to
  Running code's own page in Components, beside *Run code* and *Where* (0585), leaving Host none of it. *Settled by
  [1007](1007-a-components-settings-on-its-page.md).*
- Components' cards: some fold and some do not (the formats, the blocks, what is missing), and three start folded.
  Recommended: every group folds, all start open but those this device cannot use, and how each was left is kept.
  *Settled by [1007](1007-a-components-settings-on-its-page.md).*
