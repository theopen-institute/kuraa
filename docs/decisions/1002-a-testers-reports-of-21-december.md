---
status: done
area: interface
changes: [0402, 0479]
---
# 1002 · A tester's reports of 21 December: Sign out readable, a new identity called Someone New

**Status: asked for by the owner (2026-12-21)**, from App Testing's reports, triaged: the simple bugs fixed, the rest
recommended to the owner. Built.

## Decided

1. **Sign out's button can be read.** *"Sign out button not readable"*: with *Delete my keys from this device* ticked,
   Sign out of this device?'s button (0402, step 3) is the one to press and a danger, drawn in the warning's colour
   (feature-ui's `button.primary.danger`). Settings' own `.settings .danger`, which colours a danger's words in the
   warning's colour, is more specific than `button.primary`'s words in the page's ground, so the words were drawn in
   the colour of the button they are on. That rule now leaves out a button to press (`:not(.primary)`), for every
   such button in Settings. The dialog's boxes are set apart from their words too, as the other dialogs' are.
   *Built* (style.css, SignOutDialog.vue).
2. **Someone New, until they say their name.** *"New identity called Someone"*: in the desktop app's Accounts menu
   (0479), someone made by New Window As › Someone New… and not yet named was listed as *Someone*, which read as a
   person of that name. They are listed as *Someone New* until their welcome names them. *Built* (strings.rs).
