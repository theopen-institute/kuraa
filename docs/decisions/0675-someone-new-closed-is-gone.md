---
status: done
area: people
changes: [0479]
---
# 0675 · Someone new, their window closed, is gone

**Status: asked for by the owner (2026-12-12); built.** It amends
[0479](0479-several-people-signed-in-at-once.md)'s step 5 (someone new signed in beside the others).

The owner found **Someone** in Settings › You's list of those signed in on this device, with a **Show** button, and
asked why anyone was listed who had not yet said who they are. It was someone new from **Sign in to another
account… › Someone new** whose window had been closed at its welcome. Under 0479 a person's window closed is hidden,
the person staying signed in and syncing, and someone new who leaves before saying who they are is signed out only as
the app next starts. Until then they were listed, nameless, and Show brought back a welcome half begun.

## Decided

- **Closing someone new's window signs them out.** Where its person has not said who they are, the window closed
  signs them out at once (`signOutNew`, as the Accounts menu's Sign Out already did, 0479 "Found in use"): there is
  nothing of theirs to keep, and their folder is let go of ([0637](0637-someone-new-starts-afresh.md)). Where they
  were made meanwhile, the host refuses, and their window is hidden as anyone's is.
- **Settings › You lists only those who have said who they are.** Someone new at their welcome is left out of
  *Signed in on this device*; their window, and the Accounts menu, are theirs meanwhile.

## Not chosen

- **Asking, as the window closes, whether to give up on them.** There is nothing to lose, and the next someone new
  starts afresh.
- **Listing them as *Someone new* in Settings.** Nobody is there yet to show, and their window is open anyway.
