# 0228 · The Devices view is for browsing; a notebook's handwriting where it was written

**Status: built.** The Devices view shows each paired device's name and account, and under them its
whole library. Nothing else. Its filter by name comes first, and its tree has no heading and no
explanation. The parts *Sent from this workspace* and *Notebooks* are gone. This revises *The Devices
view* in [0181](0181-devices.md) (its three parts) and the Devices view's **Link** and **Bring in** in
[0191](0191-outside-data-viewed-copied-or-linked.md).

A notebook's handwriting is drawn where it was written. Before, a word added later at the end of a
line could show up on a line of its own below the rest.

The owner: *"I would like to improve the Remarkable device sidebar layout. First, I don't want all
these sections. The primary purpose of this sidebar is to browse the content. Remove "Sent from this
workspace", "Notebooks", and just show "Library" without the header or the explanation text. The filter
by name searchbox should be the first thing after "reMarkable, Paired with email@exmaple.com""*

And, of a notebook opened from the library: *"On the tablet, that word "text" at the bottom is actually
immediately after the first string "Now some handwritten". It forms a complete line, "Now some
handwritten text", with "another text" below it. For some reason, the last word got repositioned."*

## What is decided

- **The view** (`@kuraa/devices`, `DevicesView.vue`). For each paired device: its name, the account
  it is paired with and ↻, then any problem it reports, then the filter by name, then the library's
  tree. The tree behaves as before (Kuraa's folder open to begin with, filtered, a document opened in a
  tab of its own). An unpaired device still gets the note on where to pair it (0183).
- **What the host still offers.** The overview still lists what was sent and the notebooks, and the
  routes for bringing in and linking are unchanged. Only the view stops showing them. A document
  sent still shows its marks when it is opened (0181), and a notebook in the Kuraa folder is still
  brought in from **Import…**.
- **A notebook's handwriting** (`@kuraa/device-remarkable`, `notebook.ts`). The tablet starts a new
  group of strokes as you write on. In the owner's notebook, "text", written after the rest at the end of
  the first line, is a group of its own. Both groups are anchored to the end of the typed text, with
  the same horizontal origin. Before, each group was its own drawing, cropped to itself and put one
  under another. Now the groups anchored to one character are one drawing. Their points are measured
  from that character's horizontal origin (`anchor.originX`), so each stroke stays where it was. This
  applies to the library's view of a notebook and to a notebook brought in or linked alike: both read
  a page the same way.

## As built

- `DevicesView.vue`: the *Sent* and *Notebooks* parts, their strings, their styles and the code that
  served them (opening a sent document's source, bringing in and linking, looking again as files
  change) are gone. The library is a plain block under the device's head, and its filter is its first
  child.
- `notebook.ts`: strokes are grouped by the anchor's character, not by the tablet's group.
- **Tests**: the unit test of the owner's notebook (`remarkable.test.ts`; the fixture predates their
  "another text") expects one drawing, 66% of the page's width and one line tall, with "text" after
  "handwritten". Before, it expected two drawings, the second ("text") under the first. The browser test of the Devices view checks that
  the filter comes straight after the device's head, with no parts and no headings. The browser test
  of a linked notebook now links through the host's route (`POST /api/features/devices/link`) and still
  checks its banner, read only, and unlinking.

## Not decided

- **Where Link goes.** Linking a notebook (0191) had its only button in the Devices view's
  *Notebooks*. Import… brings a notebook in, but does not link one. Until Link has a new place
  (Import… beside Bring in, or a notebook opened from the library), a notebook can be linked
  only through the host's route.
- **Where handwriting sits across the page.** A drawing keeps its share of the page's width (0181), but
  not its distance from the page's left edge.
