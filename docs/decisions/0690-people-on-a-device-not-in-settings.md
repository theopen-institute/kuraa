---
status: done
area: people
changes: [0479, 0500]
---
# 0690 · The people on a device, not in Settings › You

> Asked by the owner (2026-12-12), of Chester Pendelton listed under Your devices: *"Why does Chester Pendelton (another
> identity on this laptop) show here? That doesn't seem like a sensible place for it."* Offered: a card of its own, a
> subheading in Your devices, or the list out of Settings. *"Do C. I don't want it here or visible."*

**Status: asked for by the owner; built.** Changes [0500](0500-people-out-of-the-workspace-picker.md)'s *Settings ›
You has them* and [0479](0479-several-people-signed-in-at-once.md)'s step 5 in Settings.

## What was there

Sign out… was put at the foot of *Your devices* (0484, asked: *"move 'sign out' into the previous section"*). When
several people could be signed in at once (0479), and the header's menu no longer listed them (0500), the list of
everyone signed in on the device (you tagged, each other with **Show**) and **Sign in to another account…** went beside
Sign out…, so into the *Your devices* card. That card lists the devices that hold your identity; the people on this
device are another matter, and another person's name there read as if it were one of your devices.

## What is done

- **Settings › You lists no one else signed in on the device, and offers no Sign in to another account….** Only
  **Sign out…** stays, where it was (at the foot of Your devices, or a section of its own where no devices are listed).
- **On a computer** the app's Accounts menu (0554: everyone signed in, New Window As, Sign Out) and the menu bar icon's
  menu are unchanged, and are now the one place for these.
- **On a phone**, which has no menu bar, nothing offers switching between people signed in at once, or signing someone
  in beside you: signing out, and choosing someone at the welcome (*Use an identity already on this computer*), is the
  way to another person. Taken knowingly (the owner was told so with the choice). The hub's routes for these
  (`/hub/api/people/also`, `/new`, `/show`, `/page`) stay, for the menus and a phone's pages.
- The client's dialog for signing someone in beside (SignInBeside) and its words, and the client's calls for it, are
  gone.

## Why

Settings › You is about you: your devices, your identity, your keys. Who else uses the device is the device's, and on a
computer the Accounts menu already says it.
