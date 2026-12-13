---
status: done
area: research
changes: [0181, 0233]
---
# 0569 · A notebook brought in from Devices only, into a folder chosen

Revises [0181](0181-devices.md) (step 5: Import… bringing in the Kuraa folder's notebooks) and
[0233](0233-the-devices-view-is-for-browsing.md) (Import… kept as a convenience beside the Devices view, and Copy and
Link putting what they make at the workspace's top level).

**Status: built.**

> Asked by the owner (2026-12-09): *"Do we need to have the "From Remarkable" inside the import dialog? I think it would
> be better if that was all handled from the device interface itself."* Told that the Devices view already copies any
> notebook (not only the Kuraa folder's), links one, and links a folder whole, and that the one thing Import… did that
> it did not was to put the copy in the folder Import… was opened on, the owner agreed to take the part out of Import…
> and have Copy and Link ask the folder: *"yes, go ahead"*.

## What is decided

- **Import… has no device part.** Its dialog no longer lists the notebooks in the Kuraa folder of a paired tablet
  (*From your reMarkable*, Copy). Import is for files: what is dropped or chosen, and the kinds other components bring
  (0194). The Import feature no longer uses the Devices feature's service (`devices.devices`) nor depends on its
  package. The Devices service (`devices.devices` 1.0) is unchanged: `take()` is the notebook page's, and
  `captures()` stays in its contract for any other component, though Kuraa's own no longer calls it.
- **A notebook's Copy and Link ask where.** Above a notebook opened from the Devices view, **Copy into ‹workspace›…**
  and **Link into ‹workspace›…** open a menu of the workspace's folders: its top level first, by the workspace's
  name, then each folder by its path, in order, the menu followed as one types (as the window's menus are). The copy
  or the linked document is made in the folder chosen, its handwriting in its own folder beside it, as before; what was
  made is said with its path (*Made notes/thursday.md.*). A workspace with no folders asks nothing: it goes to the top
  level at once. Escape, or a press outside the menu, makes nothing.
- **The folders offered** are the workspace's as Move to… has them: the folders of its files, and those the
  navigation knows of, without Kuraa's own `.kuraa`.
- **The Kuraa folder** stays where Kuraa sends documents to the tablet, and its notebooks are browsed, copied and
  linked from the Devices view like any other.

## Why

The owner's rule in 0233 is that the Devices view is where a device's content is browsed, copied or linked, and that
other places are conveniences. Import…'s part was the oldest of these, from before the Devices view could copy a
notebook anywhere on the tablet. It could only copy, only from the Kuraa folder, and it tied the Import feature to the
Devices feature. Choosing the folder in the Devices view keeps the one thing it did better.
