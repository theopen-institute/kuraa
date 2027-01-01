---
status: in progress
area: apps
changes: [0984, 0490, 0787, 1002, 0391]
---
# 1015 · The iPhone's reports of 23 December: no word of a lost connection while the app starts its own host, a peek's buttons at the right, a set's field seen

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1083](1083-where-the-host-listens-let-go-of-as-the-app-leaves.md).
<!-- /made -->

**Status: from the owner's nine reports in App Testing (2026-12-23), written on the iPhone (0.36.3). What was a fault, or
asked for outright, is built; the questions are under *Not decided*, each with what is recommended.**

## Where it stood

*"These warnings keep coming on iOS … This is an offline-first writing app."* No network lies between the phone's page
and its host, both on the phone. The phone's log of that morning says what happened: iOS took the host's socket while the
app was away (0984), and the app started the host again. Where the old host ended at once, the new one was starting 0.4
to 0.8 s after the return. Five times it did not: its log went silent for 10.6 to 12.9 s before the new one began, and the
page, with no host, said so after its 3.5 s. Two waits could be that: ten seconds for the old host to end, and ten for
one that says nothing. In none of the log's 36 starts was the port still held, so neither had anything to wait for. Which
it was the log could not tell, as the app's own lines are not in it.

## What is decided

1. **A host whose socket is gone is started again at once.** The app asks the socket itself whether a connection is
   refused, before it asks the host for an answer: what the system's URL loading calls a refused connection depends on
   the network, and with none it may be taken for a host that is slow. The old host is then waited for 1.5 s, not 10;
   one that still holds its address is waited for as before. The new host's log says why it was started again and how
   long each part took. *Built; not tried on an iPhone* (Host.swift, phone.ts).
2. **The app's own host is given 12 s before the page says it is lost**, a host elsewhere 3.5 s as before; and a page
   back in front counts from then, as a timer the system froze with it had run out by its return. *Nothing to send* is
   not said. *Built* (connectionLost.ts).
3. **One problem is said once in Components**, where what it runs and its tools could not be asked for the same reason.
   *Built* (SettingsComponents.vue).
4. **A peek's buttons are at the right, × last**: side or centre, beside, as a page, ×. *Built* (App.vue).
5. **On a phone a peek is clear of the button that opens navigation.** That button lay over a side peek's ×, which
   looked like a bar with nothing in it, and across a centre peek's corner. It stays where it is: a side peek's buttons
   are now at the other end of its line, and a centre peek starts below it. *Built* (style.css).
6. **A set's New document button goes** (1002, step 4): its field is drawn as a field, ＋ in the accent, so it needs no
   button leading to it. *Built* (the sets component).
7. **Links from other apps can make and add to documents without asking** is in Settings only while it is ticked. *"I don't
   understand the purpose of this."* It is for Shortcuts and scripts that write into Kuraa, and the question such a link
   asks already offers *Don't ask again on this device*, so the box is only for taking that back. *Built*
   (SettingsHost.vue).

## Not decided

- **One peek on a phone.** The two look alike there, and a set's *Open in* has offered one since
  [0679](0679-a-phones-frictions.md). Recommended: one everywhere on a phone, a sheet drawn down to close, with no
  button to turn it.
  *Done in [1016](1016-the-ways-of-opening-one-list.md).*
- **Where a document opens, as a list.** Recommended: the ways of opening (page, tab, beside, side peek, centre peek)
  become one list in the core, each with its name, where it fits and how it opens, which the menus, sets and links read;
  *in a new window* is the first added. The core's, not a point for components, until a second one is wanted.
  *Done in [1016](1016-the-ways-of-opening-one-list.md).*
- **A document opened from a set as Return is pressed.** Made, it opens; on the phone that took 1.5 s just after a start
  (0.4 s listing the workspace, 0.4 s committing, 0.5 s placing it in its folder's order). Recommended, with the item
  above: the peek or page opens at once with the title typed, and its text can be written in once the document is made.
  *Done in [1016](1016-the-ways-of-opening-one-list.md).*
- **Settings by topic, whole.** Recommended: [1009](1009-components-settings-by-topic.md)'s steps 2 and 3 (Connections,
  Running code), after which Components is what is installed, on or off, and a component's page says where its settings are. *Done in
  [1009](1009-components-settings-by-topic.md).*
- **iOS's own menus.** Recommended: the system's menu for a long press on a file and for ⋯, through the platform's
  `popupMenus` (0369), which the desktop app has and the phone does not; disclosure triangles stay.
  *Done in [1017](1017-the-iphones-own-menus.md).*

## Later

- Tried on the iPhone: away for some minutes, with and without a network, then its log's *started again by the app* lines. *Done: the owner's iPhone has had it since, and none of their reports since is about it ([1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).*
