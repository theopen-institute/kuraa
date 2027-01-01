---
status: done
area: research
---
# 0251 · A tablet's marks on a Zotero PDF, written to Zotero as its own annotations

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

> Extends [0191](0191-outside-data-viewed-copied-or-linked.md): a link between two outside sources, which no
> workspace holds (its *Not decided*: linking a Zotero item's PDF, a reMarkable PDF with its marks). Uses
> [0177](0177-reference-libraries.md) (Zotero) and [0181](0181-devices.md) (reMarkable) as they are, each given a
> little more.

> **Since [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md):** the links and their keeper are the
> Devices feature's part for the person (`packages/devices/src/pdf-links.ts`, `pdf-marks.ts`, `pdf-link-part.ts`), no
> longer the core's; their routes `/api/features/devices/pdf-links…`, not `/api/pdf-links`; their file
> `devices/pdf-links.json` beside the person's pairings, moved there once. In the page, `CoreHost.pdfLinks` is the
> Devices feature's service `devices.pdf-links` (`@kuraa/devices/contract`), which the Library uses. What they do is as
> below.

**Status: built, steps 1 to 4** (the contracts and the components; the link and its keeper; what is seen; ink: see
*Step 1, as built* and *Steps 2 to 4, as built*); step 5 tried on the owner's library, reading only (*Step 5, as
tried*), writing to it from their tablet theirs to try. After a spike run
against the owner's library and tablet (`spikes/zotero-remarkable`; see *The spike, as run*). A PDF from Zotero is sent clean to the tablet, and what is
marked on it there (highlights, handwriting) is written to Zotero, by Kuraa, as Zotero's own annotations on that
PDF. One way: from the tablet to Zotero.

The owner:

> "One major source of frustration: I use Zotero and reMarkable both extensively, but it's a major pain to keep the
> two in sync. I don't want all files to sync, but I'd like annotations (especially text highlights) to sync between
> the two."

Shown that both ways could not be alike (Zotero takes an annotation on its own; the tablet keeps a page's
highlights and handwriting in one file, which Kuraa would have to write), the owner chose the simpler half:

> "Zotero can send pdfs (without highlights or annotations) to the reMarkable. Then, as highlights, notes, and
> annotations are added to the remarkable document, they get transfered by kuraa back to Zotero. So, it's always one
> way: clean pdf to zotero annotations. […] The other direction may be added later, so we may have to create a map
> between zotero marks/highlights and remarkable marks/highlights."

And of the spike's first highlights, the tablet's own boxes: *"These are just rectangles. I want to use Zotero's
annotations-style highlights."* Of them drawn again from the PDF's text: *"Yes, they now look like highlights I'd
make there."*

## What is decided

### A link, between two outside sources

0191 has three ways Kuraa relates to what an outside source holds: viewed, copied, linked. This is a link, of a new
shape: not a document in a workspace kept in step with a source, but **a PDF on the tablet linked to an attachment in
Zotero**, Kuraa keeping one in step from the other. Nothing of it reaches a workspace or git. It is the person's, as
their key and their pairing are (0181, 0206): kept with their settings on their computer.

Its copy beside it, as 0191 has both: **Copy marks now** writes what is on the tablet to Zotero once, and keeps
nothing in step.

**Not a new kind of component.** Asked whether *actions* or *workflows* (run on a schedule, or by hand) should be
one, the answer was no, for this: a kind is named by what it reaches (a library, a device, a format), and *when
something runs* says little of what it does; people think of the paper on their tablet, not of a job; and 0191's
copy and link already are the by-hand and the always. The part that generalises is the link: this is the third
kind of link, after a note and a notebook, and the first between two sources. Automations of the person's own
(*every Friday, compile and send*) would be another matter, with actions and triggers given by components, when
two or three real cases ask for it.

### Clean to the tablet, marks back to Zotero

- **Clean.** The attachment's file is sent byte for byte: no highlights, no notes, not even 0181's origin in its
  document information. It goes to `Kuraa/Zotero/` on the tablet, named by the item's title. Kuraa still only adds
  to its own folder there, as 0181 promises at pairing.
- **Matched by the file itself.** The PDF on the tablet is the attachment's, the same bytes: Zotero gives an
  attachment's MD5, and the tablet's copy has the same (*The spike*). So a link is found again from either side, and
  a PDF the person put on the tablet themselves, the same file as one in Zotero, can be **adopted**: linked without
  being sent again. A PDF moved anywhere on the tablet stays linked.
- **One way.** Nothing Kuraa does changes a page on the tablet. Zotero's annotations are not sent to it. Should
  that be wanted later, the map below already says which side each mark was made on.

### Which PDFs: only those chosen

Nothing is linked unless the person links it:

- **Send to reMarkable** on an item's page in the Library, beside **Open PDF**; also in the item's ⋯ menu and the
  command palette.
- **Adopting**: PDFs on the tablet that are the same file as an attachment in a library Kuraa may write to, offered
  to be linked.
- Optionally, **a collection Kuraa watches**: an item added to it in Zotero is sent. The Zotero app cannot send
  anything itself; this lets the person do it from there.

### What is written to Zotero

| On the tablet | In Zotero |
| --- | --- |
| A highlight | A **highlight**: its text, colour (the nearest of Zotero's eight), page, and each line as Zotero draws its own (below) |
| Ink (pen, pencil, marker) | An **ink** annotation: each group of strokes (as Kuraa groups them, 0181) one annotation, its paths in the PDF's points, its pen's width |
| A page added on the tablet | Nothing: Zotero's PDF has no such page. Said, as not sent |
| A mark erased | Its annotation deleted, where Zotero's is still as Kuraa wrote it |
| A mark changed | Its annotation updated |
| Text typed on a page | Not decided (below) |

**A highlight is drawn as Zotero draws its own.** The tablet's boxes are not the text's lines: on the spike's PDF
they ran from the baseline up past the capitals, 2.5 to 4.5 points too high, their ends only near the words. So the
tablet's boxes say where to look and its text says what; Kuraa finds those characters in the PDF and draws each
line of them as Zotero does:

- **Across**, from the first character's left to the last's right.
- **Up**, from the font's descent to its **cap height** (the font descriptor's `CapHeight`), not its ascent.
  *Corrected in step 5*: to its ascent, its cap height only where that is lower; over the whole line (below).
- **Its place in Zotero's order** (`annotationSortIndex`, page | offset | top): the offset counted as Zotero counts
  it, the glyphs before it that are not spaces, a ligature one glyph.
- **Its text** is the PDF's, as Zotero would take it, not the tablet's.

On the spike's PDF this gave the very rectangle and sort index of a highlight the owner made in Zotero on the same
words. Characters are placed by reading the page's drawing instructions (the text state, as a renderer keeps it):
pdf.js gives a run of text, here a whole line, as one item. Where the words are not found (a page with no text), the
tablet's boxes are written as they are, and the item's row says so.

### Who owns what in Zotero

The tablet is the source of the marks, and Zotero where they are kept and worked on:

- **The tablet's**: position, text, kind, and colour until changed in Zotero.
- **Zotero's**: comments, tags, and colour once changed there. Kuraa never writes them.
- **Deleted in Zotero**: stays deleted. Zotero's list of what was deleted says so, and the mark is not written again.
- **Erased on the tablet after it was commented on in Zotero**: kept, and said to be *no longer on the tablet*. The
  comment is the person's work.
- **The link ended** (unlinked, or the PDF deleted on the tablet): Zotero's annotations stay. Clearing a tablet after
  reading should not take away what was read.
- **The attachment replaced in Zotero** (a new MD5): the marks may no longer fit it, so the link stops, saying why.

### Keys made from the marks, and the map

**Each annotation's key is made from its mark's id on the tablet** (its page and the mark's own CRDT id; a group of
strokes by its first): eight of Zotero's own characters, from a hash. Zotero takes a key the client gives with
version 0, and refuses it where it exists. So writing twice makes nothing twice, two of a person's computers keeping
the same link make nothing twice, and the map below can be made again from the two sides if it is lost.

What Kuraa keeps:

| Where | What |
| --- | --- |
| Zotero | the annotations |
| The tablet | the PDF sent |
| A workspace, git | nothing |
| The person's settings, on this computer | per library, whether it takes annotations from the tablet; the collection watched, if any |
| The link's record, beside the person's credentials | below |
| The cache | what 0177 and 0181 already keep (the library's list, the tablet's), and a PDF's characters where it is read |

```
link   the tablet's document · the library and attachment · the attachment's MD5 when linked
       linked when · kept by (which computer) · in step, or stopped and why
       last seen: the document's version on the tablet · the library's version
mark   its page and id on the tablet · kind · its Zotero key
       what was last written (a fingerprint) · the annotation's version then
       made on: the tablet · written | not written (why) | deleted in Zotero | no longer on the tablet
```

No text, ink or comment is kept there: only ids, versions and hashes. The fingerprint is what says a mark changed
on the tablet; the version, what says the annotation was changed in Zotero since. *Made on* is what the other
direction would need.

### When it runs

**Both sides say when they change**, and Kuraa already listens to both: Zotero's streaming API (0177) and the
tablet's news of a finished sync (0181). Neither says what changed, so each is followed by one cheap look: the
tablet's library (its generation, then each linked document's version), Zotero's versions. A round every minute
goes on beside them, as for notebooks, since the tablet's news is not a published interface. When the tablet
reports a sync, a mark is in Zotero within seconds; how soon the tablet syncs after marking is up to it.

No **Sync now**: as 0236 found for notes, there is nothing for it to do that the news and the round do not. While
no Kuraa that keeps the link is running, nothing happens and nothing is lost: the next start catches up.

### One computer keeps each link

As a note's link (0191), one computer keeps each, named in its record, and another of the person's computers takes
it over with **Keep in step here**. Two keeping it at once (a takeover mid-round) do no harm: keys made from marks
make a second write a refusal, and updates and deletes are sent at the version last written, so a stale one is
refused. So **any of the person's computers with both credentials may keep a link whose keeper has not been heard
from for an hour**, until it is.

### How it looks

- **Settings › Components › Devices › reMarkable**: one line, *Marks on PDFs from Zotero → library*, each library
  shown with whether the key may write there (it is an opt-in to writing to Zotero, as 0191 asks); the collection
  to watch.
- **An item's page** (the Library): **Send to reMarkable**. Once linked, under its file's row, as a linked note's
  row (0239): *On your reMarkable · 14 marks in Zotero · in step 9:14*, **Copy marks now**, **Unlink**, and what
  was not written, and why.
- **The PDF opened from the tablet** (the Devices view): 0236's short banner, *From Zotero · ‹item› · in step 9:14 ·
  Unlink…*. *As built, then moved (2026-12-03, the owner: "this should instead be part of the Read/Pen/Highlighter
  menu"):* at the end of the tools' bar, a link icon, nothing in words on the bar (the owner: "Don't show the 'In step
  with Zotero' on the main line"). Its look says how it stands (linked: the accent's colour; not kept in step: amber,
  with **!**; a library's file not linked: muted, with **+**), its tooltip in a few words (*In step with Zotero · 9:14*,
  *In Zotero*); it opens a menu with the whole line and **Unlink**, or **Copy marks to Zotero** and **Link to Zotero**.
- **When it stops** (a key taken back, the PDF gone, a mark that could not be placed): said on the row and the
  banner, and a mark on the Library's and the Devices view's names until seen.

### Who does what

- **`@kuraa/references-zotero`**: an attachment's annotations read, written with a key of Kuraa's, updated at a
  version, deleted; what was deleted since a version; an attachment found by its MD5; each write with Zotero's
  write token (the spike's first write was answered *502* and had done nothing: sent again, it must not be done
  twice). The run contract gives these as optional calls on a reference library (a minor version; a library
  without them takes no annotations).
- **`@kuraa/device-remarkable`**: a highlight keeps its rectangles (it keeps its text alone now, since Kuraa finds
  a passage by its words); a group of strokes is called by its first stroke; a document's MD5; documents anywhere
  on the tablet, for adopting. Also optional in the run contract.
- **The host** keeps links of this shape: their records, the rounds, who owns what, keeping and taking over. Neither
  component knows of the other, as now (0181: a component knows nothing of workspaces or annotations), and the
  host's part is written for any device's marks and any reference library's annotations, so another e-reader or
  library fits without a new kind. This is 0191's `LinkKind` taking its first step towards a published contract.
- **The Library and Devices features**: the rows, the banner, the command.
- **A PDF's characters**: read in the host (pdf.js's drawing instructions, and the font descriptors for cap
  heights), beside what the host already reads of a PDF's text.

## The spike, as run

Against the owner's library (My Library, the one their key may write to) and tablet, with the field note of 0181's
spike (*A Field Note on Flooded Councils*, US Letter, Libertinus Serif), its marks of 30 November: four highlights,
an underline, a circle and two marks in the margin.

| Asked | Found |
| --- | --- |
| Does the tablet keep a PDF byte for byte? | Yes. Sent from Zotero, read back from the cloud: the same MD5 as Zotero's. The earlier copy, marked on for weeks: the same file too. Marking leaves the PDF as it was |
| Can Zotero's web API take highlights and ink? | Yes, both, as Zotero's own annotations, shown in its reader and sidebar |
| A key chosen by the client? | Taken with version 0; the same eight sent again were each refused (412), none made twice |
| An update at its version; a stale one? | Done (204); refused (412) |
| A deletion in Zotero seen? | Yes: in Zotero's deleted list since a version, and the item gone (404). Not written again |
| Highlights placed? | The tablet's boxes, roughly. Drawn from the PDF's characters (above), exactly: the rectangle (308.582–442.136 by 367.014–376.958) and sort index (`00000\|000946\|00415`) of one the owner made in Zotero on the same words |
| Ink placed? | Where it was drawn, as the owner saw it in Zotero: the underline under *who had been helped before spoke*, the circle, the two margin marks, in their shape and weight |

Found on the way: one write answered *502 Bad Gateway* having done nothing (so write tokens); deleting several items
at once is checked against the library's version, not an item's; pdf.js takes over the bytes it is given (a copy for
each reader).

## Steps

1. **The contracts and the components**: Zotero's annotations, deleted list, MD5 lookup and write tokens; the
   tablet's rectangles, stroke-group ids and hashes; a PDF's characters and cap heights; the conversions, each
   tested (against `fake-zotero.ts` and `fake-cloud.ts`, and the field note's fixture).
2. **The link and its keeper, highlights only**: records, rounds, who owns what, deletions, keeping and taking over.
3. **What is seen**: Send to reMarkable, the item's row, the banner, the line in Settings, adopting.
4. **Ink.**
5. **Tried on real papers** from the owner's library before it is called done: other fonts (one whose descriptor
   gives no cap height), landscape and rotated pages, pages cropped or zoomed on the tablet.

## Step 1, as built

The owner: *"go ahead with step 1"*. Nothing yet keeps a link or is seen: what step 2 builds on, each part tested
against the field note as the owner's tablet left it.

- **A PDF's glyphs** (`@kuraa/format-pdf`, `glyphs.ts`; the format contract 2.1, `ShownType.glyphs` and
  `ShownGlyphPage` in `@kuraa/kernel`): every glyph each page draws, from the page's own drawing (pdf.js's operator
  list, the text state kept as the PDF's text operators set it, advancing as pdf.js's canvas does), with its font's
  ascent, descent and cap height, the page's box in its own space and its label. The cap height is read from the
  font's descriptor with pdf-lib, which the format now uses as the host does: pdf.js reads it but does not give it
  out of its worker. `layout` stays as it was, for placing ink by the words near it. Tested: the glyphs of
  *described the same sequence:* span 308.582 to 442.136, and their descent and cap height 367.014 and 376.958, the
  very edges of the highlight the owner made in Zotero; a ligature one glyph (Libertinus has fi, fl, ff, ffi, ffl and
  ft); a font with no descriptor, its ascent and no cap height.
- **The device's marks where they lie** (`@kuraa/device-remarkable`; the run contract 2.1): a highlight keeps each
  fragment's box (`DeviceHighlight.rects`, in points from the page's top middle, as ink's `box`; a passage over
  lines keeps every line's) and its colour as shown (`hex`); ink gives its strokes (`DeviceInk.strokes`: points,
  pen width in points, colour), where it is placed at all. Its id was already by its first stroke, as 0251 asks.
- **The conversions** (`@kuraa/host`, `pdf-marks.ts`): `highlightAsDrawn` and `inkAsDrawn`, a device's mark and a
  page's glyphs into an annotation to write (`PdfAnnotationWrite`), in the file's own space, as above. Tested with the
  field note's marks as the reMarkable component reads them (`test/fixtures/field-note-marks.json`, its first
  page's) on its PDF: the highlight on *described the same sequence:* comes to Zotero's own rectangle and sort index
  (offset 946, top 415); a passage over two lines two rectangles, its text the PDF's; *I never trusted the council*
  starts at its first word, not at the quotation mark the tablet's box takes in; the tablet's boxes as they are where
  the words are not on the page; the underline under its line, the margin note right of the text.
- **Zotero's annotations** (`@kuraa/references-zotero`, `annotations.ts`; the run contract 2.1's optional calls on a
  reference library): `fileByHash` (the copy keeps attachments' MD5, its format 5, attachments fetched again once),
  `annotations`, `writeAnnotations` (new ones with the key made from their mark and version 0, in batches with a write
  token; one there already `exists`; a change only at its version, `changed` or `gone` otherwise, never a comment or
  tags; a highlight's colour the nearest of Zotero's eight, ink's as drawn), `deleteAnnotation` at a version, and
  `deleted` since a version. The API client sends a DELETE, takes 404 as an annotation gone where asked, and sends a
  write with a token again, as it was, when a gateway answers 502 or 504. Tested against `fake-zotero.ts`, which now
  does what the spike saw Zotero do.
- **A PDF's MD5 on the tablet** is the core's to work out (step 2), from the file the device already gives
  (`DeviceSend.file`): nothing is added to the contract for it. Finding a PDF anywhere on the tablet, for adopting,
  is step 3's.

## Steps 2 to 4, as built

The owner: *"go ahead with step 2, and keep going as far as possible"*. Ink came with highlights (step 4 with step
2): its conversion was built in step 1, and nothing else in it differs.

- **The keeper** (`@kuraa/host`, `pdf-links.ts`): a link's record and its map of marks, as above, kept beside the
  person's key (`pdf-links.json`, readable only by them; `pdf-link-host.ts`). One for every workspace a process serves,
  as their keys and pairings are, started by each host that manages its person and has devices and reference
  libraries, reaching them through the last such host started (`PdfLinkWorld`: a device, a library, whether marks may
  be written to it, a PDF's glyphs, labels, news of change). A round as above; one thing at a time (rounds, links
  made and ended); every minute, a moment (3 s) after the device or the library says it changed, and at once on
  starting, to catch up. Told of change only while there are links, as the Library is only while notes are linked.
- **Making a link**: `send` (the library's file, checked against the MD5 the library gives, sent as it is into
  `‹the device's folder›/‹the source's label›/`, named by the item's title) or `link` (a PDF already on the device,
  only where it is the same file: the same MD5). Deletions in the library are asked from the moment it is made: what
  was deleted before is not the link's. Its first round straight away. `copy`: a round with nothing kept, the same
  keys, so a link made later finds them (`exists`, taken as they are, their colour the library's from then).
- **Who owns what, as built**: a change is written at the version last written; refused (changed there), the
  annotation is read, its colour taken as the library's from then where it is not the colour last written (the
  library says which colour it keeps: `PdfAnnotationWritten.colour`, run contract 2.1, since Zotero keeps the nearest
  of its eight), and written again at its version there without it. Deleted there: `deleted-there`, never written.
  Erased on the device: deleted where still at the version written, else kept and `gone-here`.
- **Stopped, saying why** (each round tries again): writing marks to the library off, the key gone or unable to
  write, the device not paired, the PDF gone from the device (what was written stays), the library's file replaced
  (another MD5: *Unlink it, and send the new one*). What is not written is said, not stopped for: a mark on a page
  added on the device, ink tied to typed text.
- **The device finds a PDF anywhere** (run contract 2.1, `DeviceSend.find`): the reMarkable component's
  `findDocument`, a PDF or EPUB anywhere in the library; once found, its file and marks may be read as those under
  Kuraa's folder are, and nothing else outside it (the promise at pairing: a document is read when opened, brought
  in or linked).
- **Writing marks to a library is the person's to switch on**, library by library, beside editing its notes:
  Settings › Components › Reference libraries, *Write what you mark on its PDFs on your devices to ‹source›, as their
  annotations* (kept with the key, `marks`; `POST /api/references/library { marks }`), only where the key may write.
- **Routes** (`pdf-link-routes.ts`, only where the host manages its person): `GET /api/pdf-links`, `POST …/send`,
  `…/link`, `…/copy`, `…/keep`, `DELETE /api/pdf-links?id=`, and `GET …/match?device=&document=`, the library's file a
  PDF on the device is (by its MD5, the libraries switched on in turn), with whether marks may be written to it.
- **The page's side** (feature contract 3.1, the core's `pdfLinks`: `PdfLinkService`): the Library's item page has
  **Send to ‹device›** beside **Open PDF**, for each device paired that takes a PDF and the PDF is not on yet; under a
  file linked, *On your ‹device› · 8 marks in ‹source› · in step 9:14*, what was not written (its reasons on
  hovering), what was deleted there or kept there, **Copy marks now** (a round now) and **Unlink**. A PDF opened from
  the Devices view says *From ‹source› · 8 marks written to ‹source› · in step …* with **Unlink**; one not linked that
  is a library's file says *The same PDF as ‹title› in ‹source› (‹library›)*, with **Copy marks** and **Link**, or why
  marks may not be written there. Both look again as links change here, a moment after the device syncs, and every
  half minute.
- **Tests**: the keeper's (`pdf-links.test.ts`): the field note's marks on its PDF, a tablet and a library of the
  test's own that keeps annotations as Zotero does: sent as it is and linked; written with their marks' keys, nothing
  twice; a change at its version, an erased mark's annotation deleted; one worked on there kept; one deleted there
  not written again; a colour changed there left; linked only where the same file; a copy, then a link finding it;
  a page added on the tablet said; stopped, saying why, for each reason; kept across restarts. In the browser
  (`pdf-links.spec.ts`): writing marks off, said; sent from the item's page, the link under its file; marked on the
  tablet, written when asked (Zotero's own rectangle and sort index for *described the same sequence:*, four ink);
  opened from the Devices view, linked; unlinked, copied once, linked again, nothing written twice.

## Step 5, as tried (reading only)

The owner, going away: *"Go as far as you can on the current plan without my help."* Nothing was written to their
library or their tablet: real PDFs and the owner's own highlights in Zotero were read, to try what was built on them.
The two scripts are kept (`spikes/zotero-remarkable/real-papers.ts`, `real-highlights.ts`), to try again.

**A PDF's glyphs on real papers** (`real-papers.ts`: a dozen of the library's PDFs, books among them, up to 606
pages): on every PDF with text, the glyphs read from the drawing give the text pdf.js gives (100%, two at 100.2 and
100.3%, ligatures' letters); the longest read in 5.5 s (kept by its MD5 once read). Two were scans, with no text
(the tablet's boxes, as they are, there). Most fonts give a cap height; two PDFs' fonts gave none. Pages whose box
does not start at 0 (one at 82, 96; one at −10, −42) read as they should.

**Drawn as Zotero draws, checked against the owner's own highlights** (`real-highlights.ts`: 176 highlights on the
8 PDFs they highlighted most, each given to `highlightAsDrawn` as if a tablet had drawn it, its rectangles as the
tablet's boxes, its text as the tablet's text, and what is drawn compared with what Zotero drew). All 176 found on
their words. The first rule, the cap height for every line's top, matched the field note and one other PDF exactly,
but not the rest; Zotero's own code says why (its reader's `selection.js`, its pdf.js's `evaluator.js` and
`module/`, read for this):

- A glyph's box goes from its font's **descent to its ascent**, the **cap height instead only where it is lower**; an
  ascent of more than an em is taken as 0.75 em, a descent of more than half an em as 0.25 em, and those two where the
  font gives none. `ShownGlyph` gives the font's size and its measures as the font gives them (0 where it says
  nothing), and the host's pdf-marks.ts applies Zotero's rule.
- A line's top and bottom are **the whole line's**, every glyph on it (but spaces), not only those highlighted.
- Its order: the offset counts **every glyph but spaces**, those with no text of their own too; its top is from the
  page's height (its box's, not from 0), of the rectangle reaching furthest right (Zotero's reader sorts by the right
  edge for it).

With these: one PDF exact on every edge of every highlight; over all eight, 64% of edges within 0.01 point, the bottom
almost always, the top off by a constant a PDF (mostly under a point, 2.3 at most: Zotero's fork reads some fonts'
ascents otherwise than pdf.js does), a line's right end short by about 2 points in two PDFs; 91% drawn in as many
lines as Zotero's; the sort offset Zotero's in two thirds (where it is not, Zotero orders a page's characters its own
way: only the sidebar's order differs). Close enough to look like Zotero's own (the owner, of the field note's:
*"they now look like highlights I'd make there"*); exact only with Zotero's own reading of fonts. Taking a line to
its end where a passage goes on to the next was tried, and taken out: a line drawn word by word, with no spaces
between, is not found whole by the glyphs drawn next to each other.

## Not decided

- **Zotero to the tablet.** Zotero's annotations drawn into the PDF when sent (seen, not erasable there), the PDF
  replaced in place with them (marks keep their places, as pages do not move; untried), or written into the
  tablet's page files as its own highlights (both ways; the most risk, and beyond what Kuraa promises at pairing).
  The map's *made on* is for this.
- **Opening the item from a PDF's bar** in the Devices view: it names the item, but the Library's page for it is
  another feature's (0236's `shownAt` is a linked document's banner's, the core's).
  *Done in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).*
- **Always on: a server.** A seat (0170) can hold its person's key and pairing (0206), and is one of their computers;
  but a seat stops 15 minutes after it was last used, so a server would need a keeper per seat that runs while no one
  is signed in, and saying at pairing that the server's operator can read the pairing (a reMarkable pairing reaches
  the whole account). Seeing a link's state on every computer would want its record in the person's settings store
  (0205), which reaches seats only once 0205's part 3 is built. Before that, a computer of the person's own that
  stays on keeps links as any computer does.
- **Text typed on a page** on the tablet: whether it can be read on a PDF, and whether Zotero takes a text
  annotation from its API.
- **Exact to Zotero's own drawing on every PDF** (*Step 5*): its fork's reading of some fonts' ascents, a line's end
  in two PDFs, and the order it gives a page's characters. *Known limit.*
- **Writing to the owner's library from their tablet**, on real papers: theirs to try (step 5).
- **Pages with no text** (scans): the tablet's boxes, as they are; whether to say more. *Known limit.*
- **EPUBs**: the tablet lays them out in pages of its own, so a place on one is not a place in Zotero's.
  *Known limit.*
- **Linked files** (an attachment Zotero keeps only on the person's computer): its web API cannot reach them; the
  desktop app's local API could (0177). *Known limit.*
- **Group libraries**: only where the key may write.
  *Done here: written only where the key may write, and refused with the reason elsewhere.*
