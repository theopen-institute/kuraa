---
status: done
area: apps
---
# 0679 · A phone's frictions

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1016](1016-the-ways-of-opening-one-list.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-12), from a tester's reports on an iPhone; built.** Five changes to things
that worked as built but rubbed on a phone. As [0678](0678-a-testers-small-frictions.md), each answers the friction,
not always by changing what was there: by more said, or the interface changed. None is for phones alone
(as the owner has it, nothing partial for one kind of device): each follows the window's width, or what the device
offers, on every device.

## Decided

- **A sheet closes by its handle, and by a tap outside it.** On a phone's width a popover is a sheet at the window's
  foot ([0294](0294-the-page-at-a-phones-width.md)), closed by a press outside it. That press was a mouse's, which iOS does not send
  for a tap on something that takes no click (the page's heading, its margin), so a tap there left the sheet open.
  A press outside is now a pointer's too. And each sheet has a handle at its head, as a phone's sheets have: pressed, or
  drawn down, it closes the sheet (`featureWindow.ts`, with [0345](0345-sheets-pinches-and-what-hover-showed.md)'s swipe).
- **Open in offers only what differs at the window's width** ([0490](0490-peeks-over-the-page.md),
  [0541](0541-a-set-opens-in-a-tab-or-pane.md)). Where one pane is seen ([0443](0443-one-pane-where-one-is-seen.md),
  below 900px) a new pane is a tab among the pane's, so *New pane* is not offered; at a phone's width (below 700px) a
  peek is the window's width, and one at its right and one in its middle look alike, so they are one *Peek*. A set's
  choice is the workspace's, for every window: one not offered is shown as the one it opens like (*Centre peek* as
  *Peek*), and kept until another is chosen.
- **What a device does not offer, apart** ([0369](0369-what-the-platform-offers.md)). In Settings › Components, a component
  needing what this device does not offer (the app's menu bar, the system's menus, touch feedback) was listed in its
  group with a warning, as if something were wrong. They are now together in each tab's last card, *Not for this
  device*, folded at first, each saying plainly what it needs.
- **A picture's places, inert where it fills the line.** Left, centre and right did nothing to a picture as wide as
  the line. There they are dimmed, and say why: drag an edge in to make it narrower, then place it.
- **A picture pasted for a new document is put in it.** A phone offers a picture copied as one types (*Paste from
  Screenshots*), and a set's *New document…* field, a plain one, did nothing with it; nothing on the page can stop
  the offer. Pasted there now, it makes a document called what is typed (else *Picture*), the picture kept beside it
  as one pasted into its text is (`name.md.files/pasted-<date>.png`) and shown in its text, both in one commit (the
  set's `item` route takes the picture). Pasted with text (copied from a page), the text is pasted, as before; a
  document of a kind other than Markdown is not made with one.
