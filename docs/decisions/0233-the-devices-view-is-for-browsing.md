---
status: done
area: research
changes: [0181, 0191]
---
# 0233 · The Devices view is for browsing; copy or link from there; handwriting where it was written

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0569](0569-a-notebook-brought-in-from-devices-only.md).
<!-- /made -->

> Changed by [0569](0569-a-notebook-brought-in-from-devices-only.md): Import… no longer brings in the Kuraa folder's
> notebooks; a notebook is copied or linked from the Devices view only, into a folder chosen there.

**Status: built.** The Devices view is where a device's content is browsed, and the device stays its
source. From there you can copy something into the workspace or link it. The view shows each paired
device's name and account, then its filter by name, then its whole library, and nothing else. A
notebook opened from the library has **Bring in** (a copy) and **Link** (kept in step, 0191) above it,
wherever it is on the device, not only in the Kuraa folder. Copying, sending or linking elsewhere in
the app (Import…, Export) are conveniences beside this. This revises *The Devices view* in
[0181](0181-devices.md) (its three parts, and notebooks brought in from the Kuraa folder only) and
where [0191](0191-outside-data-viewed-copied-or-linked.md) put **Link** and **Bring in**.

A notebook's handwriting is drawn where it was written. Before, a word added later at the end of a
line could show up on a line of its own below the rest.

The owner: *"I would like to improve the Remarkable device sidebar layout. First, I don't want all
these sections. The primary purpose of this sidebar is to browse the content. Remove "Sent from this
workspace", "Notebooks", and just show "Library" without the header or the explanation text. The filter
by name searchbox should be the first thing after "reMarkable, Paired with email@exmaple.com""*

Of a notebook opened from the library: *"On the tablet, that word "text" at the bottom is actually
immediately after the first string "Now some handwritten". It forms a complete line, "Now some
handwritten text", with "another text" below it. For some reason, the last word got repositioned."*

Told that removing *Notebooks* left Link without a place: *"Add the button to the notebook view from
the library. That's the general behavior: the devices tab provides an interface for browsing or
editing, with the remote device being the source of truth. From there, it's possible to copy or link.
It is also acceptable to put hooks for copying/sending/linking in other places too, but these are
conveniences not the primary site of comprehensive functionality."*

## What is decided

- **The view** (`@kuraa/devices`, `DevicesView.vue`). For each paired device: its name, the account
  it is paired with and ↻, then any problem it reports, then the filter by name, then the library's
  tree. The tree behaves as before (Kuraa's folder open to begin with, filtered, a document opened in a
  tab of its own). An unpaired device still gets the note on where to pair it (0183). The overview
  still lists what was sent and the Kuraa folder's notebooks, for whoever asks; the view does not show
  them. A document sent still shows its marks when it is opened (0181).
- **A notebook's page** (`DocumentPage.vue`). Above the pages, beside *Read from your …: not in the
  workspace*: **Bring in**, a copy at the workspace's top level, the workspace's own from then; and
  **Link**, a document kept in step with the notebook, read only here (0191). Once it is linked,
  **Linked** opens that document instead. What was made is said below the bar, with **Open**. The
  notebook as read says which document is linked to it, if any (`linked`).
- **Any notebook on the device, not only the Kuraa folder's.** The run contract goes to **1.6**:
  `DeviceCaptures.find(id)`, optional, finds a notebook anywhere on the device by its library id
  (null where it is gone, in the trash, or not a notebook), and `take` takes what `find` gives as it
  takes what `list` gives. Bringing in and linking look in the Kuraa folder first, then `find`. A
  linked notebook is kept in step wherever it is: moved out of the Kuraa folder, it still comes in.
  On a device that cannot find (one written before 1.6), a notebook still has to be in the Kuraa
  folder, and *no longer in the Kuraa folder* is said as before. On one that can, *no longer on your …*.
- **reMarkable** finds a notebook anywhere in the library (reading its content's type, nothing more)
  and reads one anywhere to bring it in. Its promise before pairing now says so: it reads a document
  *only when you open it there, bring it in or link it, or what is in the Kuraa folder. Nothing of it
  goes into a workspace unless you bring it in or link it.* It still only adds to the Kuraa folder
  and changes nothing else.
- **A notebook's handwriting** (`@kuraa/device-remarkable`, `notebook.ts`). The tablet starts a new
  group of strokes as you write on. In the owner's notebook, "text", written after the rest at the end of
  the first line, is a group of its own. Both groups are anchored to the end of the typed text, with
  the same horizontal origin. Before, each group was its own drawing, cropped to itself and put one
  under another. Now the groups anchored to one character are one drawing. Their points are measured
  from that character's horizontal origin (`anchor.originX`), so each stroke stays where it was. This
  applies to the library's view of a notebook and to a notebook brought in or linked alike: both read
  a page the same way.
- *Since 2026-12-02:* **where across the page.** A drawing was still cropped to its own ink and shown
  at the left, so a face drawn in the middle of a page showed at the left. Each drawing now spans the
  page's typed text (`text().posX` and its `width`, x measured from the page's middle; else the middle
  two thirds), as the typed text here spans the page, so ink keeps its place across the page: in the
  middle, at the right, or under the text's start. Ink past the text's edges widens the drawing, and
  the whole is then shown a little smaller. Every drawing is the page's width (`share` 100).
- *Since 2026-12-02:* **a notebook open is shown as it is now.** Its page looks at the device's
  library once the tablet has synced (the host's `device-marks`, which reaches whatever has a document
  open), every minute while the page is in view (that news is not sure to come: reMarkable's news of
  syncs is not a published interface), and on coming back to it. It reads the notebook again only
  where the library's time for it has changed (or the library gives none), keeping the copy shown
  until the new one comes.

## As built

- `DevicesView.vue`: the *Sent* and *Notebooks* parts, their styles and the code that served them
  (opening a sent document's source, bringing in and linking, looking again as files change) are
  gone. The library is a plain block under the device's head, and its filter is its first child.
- `DocumentPage.vue`: the notebook's bar has the buttons; the strings moved with them.
- `@kuraa/run-kit`: `DeviceCaptures.find?` (`@since 1.6`), `RUN_API_MINOR` 6.
- `@kuraa/devices` (`notebooks.ts`): `captureOf` (the list, then `find`) for bringing in and for each
  round of keeping links in step; `GET …/document` adds `linked` to a notebook.
- `@kuraa/device-remarkable`: `findNotebook`, and `notebook` reading one anywhere (its pages read as
  `open` reads them); `captures.find`; the promise reworded.
- `notebook.ts`: strokes are grouped by the anchor's character, not by the tablet's group.
- **Tests**: `remarkable.test.ts`: the owner's notebook (the fixture predates their "another text") is
  one drawing, 66% of the page's width and one line tall, with "text" after "handwritten" (before, two
  drawings, "text" under the rest); a notebook in a folder of the person's found with its folders and
  taken, a PDF, one in the trash and one gone not found, nothing written. `devices.test.ts`: a
  notebook outside the Kuraa folder on a device that finds brought in, linked, kept in step when
  changed, *no longer on your Tablet* once gone (and a device without `find` as before). Browser
  (`paired-devices.spec.ts`): the filter straight after the device's head, no parts, no headings; a
  notebook in the person's own folder brought in from its page; another linked from its page,
  **Linked** opening it read only under its banner, editable once unlinked.

## Not decided

- **PDFs and EPUBs** in the library have no Bring in or Link yet: a copy of a PDF into the workspace,
  or one linked, is the same principle, and the next step. *Done in [0465](0465-a-tablets-folder-linked-whole.md).*
- **Where handwriting sits across the page.** A drawing keeps its share of the page's width (0181), but
  not its distance from the page's left edge.
