---
status: done
area: research
---
# 0181 · Devices: what a person carries, reached with their own pairing; reMarkable the first

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0191](0191-outside-data-viewed-copied-or-linked.md), [0233](0233-the-devices-view-is-for-browsing.md), [0245](0245-new-majors-of-the-contracts.md), [0252](0252-a-tablets-pages-written-from-kuraa.md), [0277](0277-rmapi-js-15-on-its-rust-core.md), [0390](0390-folders-and-trash-on-a-tablet.md), [0569](0569-a-notebook-brought-in-from-devices-only.md), [1082](1082-a-list-waits-five-seconds.md) and [1086](1086-connections-a-line-each.md).
<!-- /made -->

> Changed by [0569](0569-a-notebook-brought-in-from-devices-only.md): Import… no longer brings in the Kuraa folder's
> notebooks; a notebook is copied or linked from the Devices view only, into a folder chosen there.

> Changed by [0277](0277-rmapi-js-15-on-its-rust-core.md): rmapi-js 15, on its new Rust core, in place of 14.4.3
> (the last of its old line); the three things worked around below, answered by the library itself.

**Status: built** (sending; highlights shown and kept; ink shown and kept; comments sent with a document;
notebooks brought in: see *Step 1, as built* to *Step 5, as built*; and the Devices view in the sidebar's
strip, the device's whole library browsed: *The Devices view*); the spike run (*The spike, as run*). The owner, after step 1:
*"let's do what we can before filing a bug report. Keep moving forward with whatever else is missing."* The owner, of going on from the spike: *"Continue forward as much as you can."* A new kind of
component, **devices**: something a person reads, writes or records on away from Kuraa, reached
with their own pairing, usually through its maker's cloud. A device's component offers some of four
**abilities**: it can be **sent** a document, give back the **marks** made on what it was sent,
give **captures** (new material made on it), and say when it has **changed**. **reMarkable** is the
first, and has all four. Kuraa sends a document to it as a PDF, and shows what was marked on it (highlights,
and handwriting near the text) over the document, to that person. The marks stay on the tablet: one
reaches the workspace, as the person's annotation ([0082](0082-annotations.md)), only when they keep
it. The tablet never changes a document's text. Kuraa only adds to the
tablet, in a folder of its own, and changes or deletes nothing there.

> Narrowed by [0191](0191-outside-data-viewed-copied-or-linked.md): a notebook can also be linked (kept in step from the tablet, read only in Kuraa) beside being brought in; marks kept and notebooks brought in are copies.

The owner, having seen the reference libraries' work (Zotero, then on a branch of its own:
[0177](0177-reference-libraries.md)):

> "Now, evaluate the way forward for a similar kind of api sync done not with a reference library but
> rather the Remarkable tablet device. Is two way sync between kuraa and remarkable feasible? They're
> not as forthcoming with apis, but I believe there are some third party tools."

Then, having read the evaluation, *"write it up as a proposed decision record, and begin the
design"*. And then, of a first draft that made the kind **paper tablets**:

> "I wonder of "paper tablet" is much too narrow of a component category. Could this perhaps be
> generalized to represent all external devices?"

Offered a kind for the connection with abilities on it, reference libraries left as their own kind,
or the same with reference libraries made one ability among the others, the owner chose the first:
*"Okay, do A."*

## What two-way can mean with a reMarkable

| | Feasible? | Why |
| --- | --- | --- |
| A document to the tablet, as a PDF | yes, shown | an upload of a file Kuraa already makes (Export, [0114](0114-export-is-the-one-item.md); Typst, [0113](0113-typst-sealed-in-webassembly.md)) |
| Highlights on it back to Kuraa | yes, shown | the tablet keeps the text of each highlight, so it is found in the document by its words, as any annotation is |
| Handwriting near the text back to Kuraa | yes, shown | strokes are only points on a page. Kuraa made the PDF, so it reads the PDF's text where the strokes are |
| A new version of the document onto the same copy on the tablet | no | the tablet keeps marks by page. Replaced pages would put old marks on the wrong text. Each version sent is a new document |
| A notebook's typed text and a document, both ways | not now | the notebook format changes with the tablet's software, and a notebook written wrongly is a person's notes lost |

So "two-way" means **documents go to the device, and marks are shown in Kuraa**, kept in the
workspace only when the person chooses. A document's text is
written in Kuraa, never on the device. That is how a tablet is used for drafts anyway: print, mark up,
revise. It also means nothing the device does can overwrite a document.

## Why a kind, and why by abilities

As with reference libraries, what a device gives is used by parts that know nothing of each other:
Export sends to it, annotations take its marks, an import takes its captures. None of them owns it. So
it is the core's: a kind, **devices**, with a tab of its own in Settings › Components (**Devices**). It
runs on the host, as syncs and reference libraries do. The host holds the pairing, and pages reach it
only through the host's routes.

A device is not one shape. A reMarkable takes documents and gives back marks and notebooks. An
e-reader might take documents and give back only highlights. A voice recorder or a scanning pen
gives only captures. So the kind is **one connection** (the pairing, whose account it is, how it is
kept) with **abilities** that a component offers or not, each optional. Each part of Kuraa uses the
ability it needs: Export offers **Send to ‹device›** for every device that can be sent a document,
the Comments panel shows marks from every device that gives them. A component that offers more
abilities later goes on working where it is.

**Reference libraries stay a kind of their own.** A Zotero key and a reMarkable pairing are kept
the same way (per person, on this computer, in the component's subpanel), by the same code in the
host. That code is what the two kinds share. No credential is shared, and none is kept anywhere
but the person's own settings. But what they are for (citing) is not what a device is for. Whether they become one
ability of the same connection is left for a decision of its own, should it be wanted.

The contract is written with more than one device in mind, so that reMarkable does not fix its shape:
an e-reader that is sent documents and gives back highlights, and a recorder that gives only captures.
It is checked against them in words, not in code. Only reMarkable's component is built.

Marks a person keeps become **ordinary annotations**, in their own annotations file. Nothing in the
workspace knows a device was involved except where a kept annotation came from. A workspace never
depends on a device. Someone without one sees kept marks like any other comments, and nothing else.

## What is decided

### Whose it is, and where each part is kept

**A pairing is a setting of the person's, not workspace data.** The owner:

> "Personal credentials should not be stored in the workspace. They're configuration details, not
> workspace data. That's an important distinction. They're user or device settings. If we need a way
> to sync that, that's a separate problem to tackle."

So a pairing is kept with the person's settings on this computer, as a reference library's key is
([0177](0177-reference-libraries.md)), and as [0018](0018-untrusted-users.md) has it, a workspace brings no
secrets. The device's data stays with the device (below): what reaches the workspace is only the marks
a person chooses to keep, as their annotations.

| What | Whose | Kept in |
| --- | --- | --- |
| The pairing (for reMarkable, a device token, which does not expire) | the person | this computer's app data, a file only its owner can read (`writePrivate`), beside their key. The component's subpanel under Settings › Components › Devices (You column) |
| What the component remembers of the device (its own folder's id, a copy of the files read, by hash) | the person, on this computer | the app's cache folder |
| The documents sent | the person | the device's cloud, for reMarkable in `Kuraa/<workspace>/` |
| Where a document sent came from | the document sent | the PDF itself (below) |
| The marks, and where each was placed in the document | the person | the device, and the app's cache on this computer. Never the workspace |
| A mark the person keeps | the person | their annotations file on the document (`<doc>.annotations/@<identity ID>.jsonld`, [0082](0082-annotations.md)), in git |

A workspace holds no pairing and no record of what was sent. On a server seat
([0170](0170-signing-in-to-a-server-from-a-browser.md)) the pairing is kept on the server, which can
read it, and the subpanel says so where it is made. Pairing, sending and showing or keeping marks happen only
where the host manages its person, as reference libraries' keys do: on a host open to the network,
nobody uses its owner's pairing. (A seat keeps its own person's pairing, in its folder, since
[0385](0385-a-seat-keeps-its-persons-devices.md).)

### What the contract gives

In `@kuraa/run-kit`, beside syncs and renderers (`RunComponent.devices`):

```ts
export interface Device {
  id: string;                 // 'remarkable'
  label: string;              // 'reMarkable'
  description?: string;
  pairing: { label: string; placeholder?: string; help?: string };  // 'One-time code', and where to get one
  reach: string;              // what a pairing lets Kuraa do there, and what Kuraa does with it: said before pairing
  /** Pair: the credential to keep, and whose account it is. */
  pair(secret: string, ctx: DeviceContext): Promise<{ credential: string; account: DeviceAccount }>;
  open(credential: string, ctx: DeviceContext): DeviceConnection;
}
export interface DeviceAccount { name: string; limits?: string }   // limits: what the person's plan keeps, in words

/** A device opened with a credential: the abilities it has, each optional. */
export interface DeviceConnection {
  send?: DeviceSend;
  marks?: DeviceMarks;
  captures?: DeviceCaptures;
  /** Be told when the device may have changed something. Returns how to stop. */
  changes?(onChange: () => void): () => void;
  close(): void;
}
export interface DeviceSend {
  formats: ('pdf' | 'epub')[];
  /** Add a file in the component's own place on the device, `folder` below it. Never replaces. */
  send(file: Uint8Array, format: 'pdf' | 'epub', name: string, folder: string[]): Promise<SentItem>;
  /** What is in its own place, with each item's current version. */
  sent(): Promise<SentItem[]>;
  /** An item's file, as sent: the core reads its origin and its text from it. */
  file(item: SentItem): Promise<Uint8Array>;
}
export interface DeviceMarks {
  /** An item's marks, page by page, in the PDF's own coordinates (points from the page's top left). */
  marks(item: SentItem): Promise<MarkedPage[]>;
}
export interface DeviceCaptures {
  list(): Promise<Capture[]>;                               // notebooks, recordings: what is there to take in
  take(capture: Capture): Promise<CaptureContent>;          // as Markdown and the files it names
}
export interface SentItem { id: string; version: string; name: string; folder: string[] }
export interface MarkedPage { id: string; page: number | null; marks: Mark[] }   // null: a page added on the device
export type Mark =
  | { kind: 'highlight'; id: string; text: string; colour: string; rects: Rect[] }
  | { kind: 'ink'; id: string; svg: string; box: Rect };
```

The component knows nothing of workspaces, annotations or git. Reading a file's origin, finding
passages and writing annotations are the core's, the same for any device. The core turns a device's
units into points only through what the component gives: each component gives marks already in the
PDF's points, since only it knows its device's units.

### reMarkable: how it is reached

reMarkable publishes no API. What there is:

| Route | What it allows | Taken? |
| --- | --- | --- |
| **reMarkable's cloud**, by its sync protocol, worked out by others | reading and writing any document's files, from any computer, on any tablet as sold. A one-time code from my.remarkable.com pairs it once, as a desktop app pairs | **yes** |
| SSH, in Developer Mode | the tablet's files directly | no: turning it on wipes the tablet, and tools for it follow particular software builds |
| rmfakecloud, a cloud of one's own | the protocol without reMarkable's servers | no: a Paper Pro needs changing to use it. A model for our test cloud |
| The USB web page; Google Drive, Dropbox and OneDrive | copying a file on or off | no: copies, nothing kept in step |

**The library is [rmapi-js](https://github.com/erikbrinkman/rmapi-js)** (MIT, TypeScript, 14.4.3 of
2026-11-27, released often). It pairs (`register`), lists, makes folders and adds PDFs (`putFolder`,
`putPdf`), reads a document's files, and reads the tablet's page files itself (`.rm` version 6, the
CRDT scene: strokes, text and highlights, each with its CRDT id, reproduced byte for byte). It tells
when a device has finished syncing (`listen`, over a websocket, which a host in Node can open). It
handles both storage schemas the cloud uses (3 and 4). Every write to the library's root is sent with
the generation it was read at, and refused (`GenerationError`) if the cloud changed meanwhile, as
Zotero refuses a stale version. So reading the tablet's files needs no Python (rmscene) and no reader of
our own: an established library over code of our own, as everywhere.

Three things in rmapi-js are worked around, each with what the spike saw (below): its listing of a
large library sometimes never finishes, so the component lists the library itself; its
`getHighlightPages` misses a Paper Pro's highlights, so step 2 reads them from the page's scene; and its
page parser is reached only through `getRmPages` (and needs a polyfill only another of its modules
loads). Each is to be reported upstream, with the owner's leave: `spikes/remarkable/mwe` reproduces
them against a stand-in for the cloud, no account needed, with drafts of the issues.

The risk is upkeep, not difficulty. The protocol is reverse-engineered, and reMarkable has changed it
without notice: schema 4 broke clients for months. So the component fails in words, never guesses,
and the version of rmapi-js is pinned and moved on deliberately.

### The pairing reaches everything, so Kuraa narrows itself

A Zotero key can be made read-only. A reMarkable pairing cannot: it may read, change and delete
everything in the person's reMarkable cloud. Pairing says so plainly: *This lets Kuraa read and change
everything in your reMarkable cloud. Kuraa only adds documents to a folder named Kuraa, and reads only
what is in it.* Kuraa then keeps to that in code:

- The component uses rmapi-js through a narrow layer of its own that offers only: list what is under
  the `Kuraa` folder, make a folder inside it, add a PDF inside it, read a document inside it. No
  call that moves, renames, changes or deletes is reachable from the rest of the component. (Revised by
  [0252](0252-a-tablets-pages-written-from-kuraa.md), pages edited, and [0390](0390-folders-and-trash-on-a-tablet.md),
  folders made and things moved to the trash: each anywhere in the library, each only while the person switches on
  changing the device from Kuraa, each a writer of its own given to that call alone. Nothing renames, or deletes for good.)
- Its tests run against a cloud of their own that records every request, and fail on any write
  outside `Kuraa/` or any write to an existing document.
- **Remove pairing** deletes the token and the cache on this computer, and says where to remove
  Kuraa from the account too (my.remarkable.com, *Connected devices*), since Kuraa cannot do that.

### Sending a document

**Export…** offers **Send to reMarkable** beside its formats (PDF…, Word…, HTML…), for each device
paired that can be sent a PDF, and **Compile** does the same for a manuscript
([0093](0093-order-and-compile-over-folders.md)). It sends the PDF Export would save, rendered as it
would be saved.

- **Where:** `Kuraa/<workspace name>/` on the tablet, named by the title and when it was sent
  (*Chapter 3 · 30 Nov 14:05*). Each send is a new document. Older sends stay, for the person to
  delete on the tablet when they like. Their marks are shown for as long as they are on the tablet.
- **What it says first, once per workspace:** *This document will be stored in your reMarkable cloud*,
  with who can read it now. Where the document is in a space with a narrower audience
  ([0066](0066-permissions-without-a-centre.md)), interviews, say, it says that the copy on the tablet
  is outside the workspace's permissions.
- **The PDF says where it came from.** Before uploading, the host writes into the PDF's document
  information (pdf-lib) the workspace's id, the commit it was rendered from, and the files it holds,
  in order (one for a document, the files of a compile). The PDF on the tablet is the record of
  the send. Any of the person's computers with the pairing can read it, and nothing else needs
  keeping. The person's identity is not written, since it is their own cloud.

### Marks stay on the device: shown in Kuraa, kept only when chosen

**A device's data stays with the device.** The owner, of a first draft that brought every mark into
the workspace as an annotation, its ink as image files in git:

> "Zotero notes can be embedded deliberately, but otherwise by default data should stay with
> zotero/remarkable. If this is just caching, find a different way."

So marks are **read from the tablet and shown**, never copied into the workspace on their own. They
are the person's own layer over the document, as their reMarkable has them now: a mark erased on the
tablet is gone from Kuraa at the next sync. A mark reaches the workspace only when the person **keeps**
it, one at a time or all of a document's. Kept, it is an ordinary annotation, theirs, which their
co-authors see.

**What is read.** Only documents in `Kuraa/` whose PDF says they came from this workspace. Each
page's:

- **Highlights**, with their text, colour and rectangles. The tablet splits a passage into a
  fragment per line, each with the next offset in the page's text. Fragments that follow on are
  joined into one.
- **Ink**: strokes, grouped into marks where they lie close together on the page (a word written in
  the margin, a circled phrase, an arrow). Each mark is drawn as an SVG. Ink may lie partly off the
  page (a note written past its edge).
- **Pages added on the tablet** (blank pages between the PDF's own, told by having no PDF page behind
  them): their ink, as marks on no text.

**Where each lands.** Rendered text is not source text: hyphenated line ends, ligatures, curly quotes,
italics set apart, citations as rendered, numbering. So passages are found **approximately**, by an
established library (`approx-string-match`, as Hypothesis finds passages), after the same normalising
of both sides:

- A highlight's text is looked for in the document's text **as it was at the commit sent**, near
  where its page falls, among the files the PDF names, and carried to the current text the way every
  annotation is re-found after edits (0082). A passage no longer there is listed as *no longer
  found*, as any annotation's is.
- An ink mark is placed by the PDF's own text at that spot, read with pdf.js: the words under it if it
  lies over text (an underline, a circle), otherwise the line beside it (a note in the margin, an
  arrow's point). That text is then found as a highlight's is.
- What cannot be placed (ink on an added page, over a figure, beside text the source does not hold,
  such as a rendered bibliography) is shown on the **whole document**, saying where it was:
  *Page 7, beside the reference list*.

**Shown how, and to whom.** In the page as the annotations feature shows its own (highlights as
highlights, ink beside its passage), and in the Comments panel under *From reMarkable*, with a filter
of its own. Only to the person who paired, and only on a computer where they have: no one else can
read their reMarkable, and Kuraa does not copy it for them. Where the marks were placed is worked out
on the host from the copy of the tablet's files in the app's cache, and kept there, never in the
workspace.

**Keeping a mark** (*Keep*, on a mark; *Keep all*, on a document's marks from the device) makes it
an annotation in the person's own annotations file ([0082](0082-annotations.md)), committed as *Kept
3 marks from reMarkable on Chapter 3*, credited to them. Replying to a mark, or turning it into a
comment, keeps it first, since what is replied to must be in the workspace. In the W3C model:

- a highlight: `"motivation": "highlighting"`, with no body, its colour as a `styleClass`. This adds
  highlights to the annotations feature: shown as highlights in the page and listed in the Comments
  panel. One can be replied to, and turned into a comment.
- ink: `"motivation": "commenting"`, its body the SVG (`{"type": "Image", "format": "image/svg+xml",
  "id": "<file>"}`), the file in the person's annotations folder
  (`<doc>.annotations/@<identity ID>/rm-<id>.svg`). This adds image bodies to comments. A kept ink
  mark is the one way the tablet's data becomes a file in git, and only because it was kept.
- Each kept annotation's id is made from the mark's own (the document's, the page's, and the CRDT id
  the tablet gave the highlight or the group's first stroke): `urn:kuraa:remarkable:<doc>:<page>:<item>`.
  So a mark already kept is not offered again, on whichever computer, and keeping twice changes
  nothing. A kept mark erased on the tablet stays kept: it is the workspace's now.

**When.** Marks are read when the device says it has changed (for reMarkable, `listen`: a tablet
finished syncing), on starting, and on request (**Check for marks**). Only documents in `Kuraa/`
whose version changed are read. Nothing is committed by reading: only keeping commits.

**Handwriting stays ink, not read as text.** The tablet turns handwriting into text only when
asked, on the tablet, and that text is not in the page's files. Reading it in Kuraa would need a
recogniser on this computer, or sending the ink elsewhere. Not decided.

### What fails, and how it says so

- The cloud refuses or answers in a shape rmapi-js does not know (`ValidationError`): no marks are
  shown from it, and the subpanel says *reMarkable's cloud answered in a way Kuraa does not know yet*,
  with the version of the component. Nothing is guessed.
- A call that does not finish in its time is tried again, then said (*reMarkable's cloud did not
  answer*), never left waiting.
- A page whose files cannot be read: its marks are left out, the rest are shown, and the Comments panel
  says which page.
- A document in `Kuraa/` with no Kuraa origin, or another workspace's: left alone.
- Without reMarkable's Connect subscription the cloud keeps documents for a limited time (to be
  confirmed). Sending says so where it applies.

## The spike, as run

On 2026-11-30, with the owner's reMarkable Paper Pro and account, by `spikes/remarkable/spike.ts`
(pairing, sending, reading back, listening). What it found:

1. **Pairing** with rmapi-js and a one-time code worked, the token kept apart and never shown. The
   account is on **storage schema 4**, with a library of a few hundred items.
2. **A folder and a PDF straight into place**: `putFolder` made `Kuraa`, then `Spike` in it, and
   `putPdf` put the PDF in `Kuraa/Spike`, on schema 4. No upload to the top and move was needed, so
   Kuraa never has to change a document once it is there.
3. **The PDF's origin survives**: the PDF read back is the same bytes as sent, its origin in the
   document information (written with pdf-lib) intact. pdf-lib (last released in 2022) is enough
   for this, so the renderers need not write it.
4. **Highlights carry their text exactly** ("I never trusted the council"), with offsets close to
   pdf.js's in the same page's text (133 against 130, 1195 against 1175: whitespace counted
   differently). Four of five were found in pdf.js's text as they are. The fifth runs over a line
   ending beside an italic word, which approximate finding is for. A passage over two lines came as
   two fragments with offsets that follow on (438 + 100, then 541). Two colours came as two codes.
   **On the Paper Pro, highlights are kept in the page's own file** (glyph items in the `.rm` scene,
   each with a CRDT id), not in the separate highlight files rmapi-js's `getHighlightPages` reads: it
   found none. So the component reads them from the scene.
5. **Units.** A page's strokes, and a highlight's rectangles, are in the page's own points at the tablet's
   resolution, from the page's top centre: on a Paper Pro, 229 dots to the inch, so 229/72 (3.18) units
   to the point (`pagePt × dpi / 72`). The page's own `paperSize` says 1404 × 1872 and fits neither.
   *Corrected*: the spike first read strokes as 2.65 units to the point (the page fitted to the screen's
   1620 pixels), judging by eye where the ink fell when drawn back onto the PDF. The owner, asked what
   they had marked, said: an underline under *who had been helped before spoke*, a circle round *and
   some* (*part of "and" is cut off*); at 229 dpi the ink falls there exactly, at 2.65 it does not. A page added on
   the tablet is told by having no `redir` in the document's page list. The others' `redir` is their
   page in the PDF.
6. **`listen`** told of each sync of the tablet as it happened (three in the minute the owner synced),
   and did not drop in the 25 minutes it ran.
7. **rmapi-js's listing sometimes never finishes**: one run in three, on this library, left a
   promise unsettled, and Node simply ended. Looked into after step 1: `listItems` asks for every
   item's files at once (530–600 requests in flight for 397 items) and gives no request a time limit;
   on reMarkable's cloud one request (its headers or its body) stalls in about half of all listings (3
   of 6). With at most 16 requests at once, 0 of 6 (about 45 s each); with at most 64, 0 of 6, as fast as
   with none (13–21 s). A cloud of our own, which never stalls, does not reproduce it (15 of 15). So the
   component lists the library itself: the list of items, then each item's metadata, at most 32 at once,
   each with a time limit and tried again (the owner's library, from nothing kept, in about 20 s, three
   times of three; with the copy kept, 3 s).
8. **Recorded for the tests**: the document as the cloud holds it (its page list, its PDF, the `.rm`
   files of a page with highlights, an underline, a circle, an arrow and a margin note, and of a page
   added on the tablet, written on and typed on: *Here*, read back from its text). The owner: *"Yes, you
   may use those recorded marks as test files."* They go into the component's tests with step 2.
   What the owner called page 2 is the page they added, the tablet's second: its ink and its text were
   read from the first; the PDF's own second page holds no marks.

9. **Zoom changes nothing of a stroke's units** (asked after step 2). The owner wrote two lines of about
   the same width on the page they had added, the first unzoomed and the second zoomed: 456 and 444 units
   wide, their pens' widths alike (9.9–11.4 and 8.6–11.2). So a stroke is in the page's units however the
   page was shown.
10. **Typing on a page anchors its ink to the typed text.** Before the owner typed on the page they had
    added, its strokes were in the page's units from its top centre; after, they were in groups anchored
    to characters of the text (a tree node's `anchor`: the character's id, `originX`, a threshold), their
    points relative to the anchor, so moved by the text's layout. Strokes written after the text are
    anchored to its end. A page of the PDF no one has typed on keeps its strokes in the page's units, so
    step 3 places ink on such a page by the PDF's text; ink on a page with typed text (one added on the
    tablet, a notebook's) needs the text laid out as the tablet lays it, and is shown as it is, with no
    place in the document, until that is worked out.

**Still to find out**, before step 3: a page of another size (A4), and the Paper Pro Move (9:16), to confirm the
units follow the page fitted to the screen's width; what an account without Connect keeps, and for how
long; and a notebook's files, for captures.

## Step 1, as built

- **The kind** (`@kuraa/run-kit`): `Device`, with `pair` and `open`, and what pairing reaches said in its
  own words (`reach`), shown before pairing. A connection's abilities are optional members: `send`
  (`formats`, `send`, `sent`, `file`) and `changes`. `marks` and `captures` are added in their steps,
  as optional members too, so a component written for step 1 goes on working. Loaded and checked with
  the other run components (`components.ts`), kept by the host (`Host.devices`).
- **A person's credentials, kept by one piece of the host** (`credentials.ts`: beside their key,
  `<kind>/<id>.json`, readable only by them, with a folder of the component's own beside it, removed
  with it). Reference libraries' keys are kept through it too, unchanged on disk.
- **`@kuraa/device-remarkable`**, among the standard run components. Pairing (`register`, then a
  session for whose account it is: its email, and a word where the account is not on Connect, as the
  session token says). `folder.ts`, the only calls the component can make: given rmapi-js's client as
  a type that holds only listing, making a folder, adding a PDF or EPUB, and reading one, it lists
  what is under `Kuraa`, makes folders there, adds documents there, and reads only those. The top
  folder's id is remembered in the component's folder on this computer, and found again by name where
  it is gone. Every call has a time limit; a listing that never finishes is tried again (three tries),
  adding is not. rmapi-js's copy of the library's small files is kept there too (`cloud.json`, readable
  only by the person, as it names their documents), so after a restart only what changed is read. News
  of syncs (`listen`), made again when it drops, waiting longer each time. Its errors in words: a code
  not accepted, a pairing no longer accepted, the cloud not reached, a call not answered.
- **The host** (`devices.ts`, `device-routes.ts`): `GET /api/devices` (each device, whose account it
  reaches, what it can be sent: never the pairing), `POST` and `DELETE /api/devices/pair`, `POST
  /api/devices/send` (a document's latest PDF, or a folder's compiled). Only where the host manages its
  person. Sending takes the latest PDF, writes its origin into it (`KuraaOrigin` in its document
  information, by pdf-lib: the workspace by its first commit, the same in every copy, shared or not;
  its name; the path; the commit it was rendered at; when), and adds it to `Kuraa/<workspace name>/`
  named *‹title› · 30 Nov 14:05*. Nothing is written to the workspace.
- **The app**: a tab under Settings › Components (**Devices**), a row for each device saying whether it
  is paired, its **Settings…** opening its subpanel (*for you alone, on this device*): what pairing
  reaches, the code, then whose account it is, what the plan keeps where that matters, **Remove pairing**
  and that Kuraa stays among the account's connected devices until removed there too. A core service,
  `devices` (`list`, `send`, `onChange`), for components. **Export** offers **Send to ‹device›** beside
  its formats (the document rendered as a PDF, then sent; what was sent and where said in its status).
  **Compile** offers it beside **Save again** once a book is compiled as a PDF (that book, not compiled
  again).
- **Words in the code**: Kuraa already calls a person's computers *devices* (the Devices section of
  Settings, `S.devices`, `DevicesSection.vue`, `devices.spec.ts`). The kind keeps its name where people
  see it (Settings › Components › **Devices**), and the client's code says *paired devices*
  (`PairedDevicesSection.vue`, `S.pairedDevices`, `api.pairedDevices()`, `paired-devices.spec.ts`).
- **Tests**: the component's (7), against a reMarkable cloud of their own (`test/fake-cloud.ts`: the
  endpoints rmapi-js uses, over HTTP, every request recorded), through rmapi-js's own code: pairing in
  words, a document sent into Kuraa's folder with nothing of the person's written to (every file
  written named), only Kuraa's folder listed and read, the folder found again, a listing that never
  answers tried again, the copy kept and read from after a restart. The host's (`devices.test.ts`): the
  pairing kept and never shown, nothing on a host open to the network, sending the latest PDF with its
  origin and nothing in the workspace. A browser test (`paired-devices.spec.ts`), pairing in the
  subpanel and sending from Export, against a device and a renderer of its own.
- **Against the owner's reMarkable**, with the spike's pairing: the component added *Step 1 check* to
  `Kuraa/Spike`, listed only what is under `Kuraa`, and read it back byte for byte. The first send, by
  a process with no copy of the library's list, took 52 seconds; a listing with none took 15 seconds,
  and with the copy kept, 3.

## Step 2, as built

- **The kind** (`@kuraa/run-kit`): `DeviceConnection.marks`, optional: `marks(item)`, the marks on an item
  sent, page by page (`MarkedPage`: the page's id, its page in the file sent or null for one added on the
  device), each a `DeviceHighlight` (its id on the device, its text, its colour by name, where it starts).
- **`@kuraa/device-remarkable`** reads them from each page's own file (`getRmPages`: glyph items of the
  scene, as a Paper Pro keeps them), never from rmapi-js's `getHighlightPages`, which finds none there.
  The page list (`cPages`) says which page of the PDF each is, and which were added on the tablet. A
  passage over several lines is one fragment a line; fragments that follow on in one colour are joined
  (`joined`). An id is the page's and the first fragment's CRDT id. Tested with the owner's recorded
  document as their tablet left it (`test/fixtures/field-note`, by their leave), put in the tests' cloud.
- **The host** (`device-marks.ts`, `GET /api/devices/marks?path=&fresh=`): for every device paired that
  gives marks, what it has sent from this workspace (its origin, read from the PDF once per item) of this
  document, or of a folder compiled that holds it; what each device has sent listed at most a minute
  apart unless asked afresh; nothing written, nothing kept but in the process's memory. Each highlight
  placed in the document's source **as it is now**: both read as a reader sees them (`readable`: the
  header, emphasis, code, heading, quote, list and footnote marks and a link's address left out; curly
  quotes, dashes and ligatures plain; whitespace one space; a word broken over a line by a hyphen
  joined), looked for exactly, else approximately (approx-string-match, at most one character in eight
  wrong, for 12 characters or more), and taken back to the source as an annotation names a passage (the
  quote, 32 characters either side, start and end in code points), widened over the emphasis marks at
  its ends it would otherwise cut in half. *Revised*: the record had the text as it was at the commit
  sent looked in first, then carried forward; as built, the current text is looked in, approximately,
  which finds a passage changed a little since, and says *not found in the text now* of one changed
  more. A mark of a folder compiled is given only where it is found in the document asked about.
- **The app**: the devices service gains `marks(path, fresh)` (`DeviceMark`). The annotations feature
  (`uses: ['devices']`) asks for the open document's marks as it opens, when a device is paired or
  unpaired, and on **Check again**. Marks not kept are underlined in their colour in the text, and listed
  at the top of the Comments panel under *From your reMarkable* (*Only you see these, until you keep
  them*), each with its quote (which selects it), what it was made on and on which page, or *not found
  in the text now*, and **Keep**; **Keep all** where more than one can be kept. Kept, a mark is an
  annotation of the person's, called by the mark's own id (`urn:kuraa:<device>:<item>:<mark>`, so it is
  kept once whichever computer keeps it), `motivation: highlighting`, made by the device (`generator`),
  its colour as a `styleClass` (`highlight-yellow`), no body. A highlight is drawn and listed as a comment
  is (tinted, a bubble in the margin, its thread in the panel, replied to), said as *Highlighted on
  reMarkable* where it has no text; a commit's description counts it as a highlight.
- **Told when the tablet syncs** (*built after step 3*): while a host manages its person, it listens to each
  paired device's `changes` (for reMarkable, `listen`), one subscription per device in the process, however
  many workspaces it serves, made when one is paired, let go when the last host stops. A change lists what
  the device has sent afresh when next asked, and tells everyone with a document open (`device-marks`, a
  room message), whose annotations feature asks for its marks again (the devices service's `onMarks`).
- **Tests**: the component's (9, the owner's document read for its four passages from five fragments, the
  page they added left out), the matcher's (5: the owner's four highlights found in the field note as its
  source has them, typography, a word broken over a line, markup, a passage changed since, none where
  there is none), the host's (5: marks read and placed, none for a document not sent, nothing written),
  and a browser test (two marks shown, underlined, one kept: a thread *Highlighted on Tablet*, in the
  person's annotations file by the mark's id, the other in no file). Against the owner's reMarkable: the
  component read the four highlights from their cloud and the host placed each in the field note's source.

## Step 3, as built

- **The kind**: `DeviceInk` among a page's marks: its id, its drawing (`svg`, made by the component of
  paths alone), and where it is (`box`, in the file's points, `x` from the page's middle, `y` from its
  top), or null where the device keeps it relative to something else on the page.
- **`@kuraa/device-remarkable`** (`ink.ts`): a page's strokes (an eraser's left out, deleted ones too)
  grouped into marks, those whose boxes come within 36 units of one another (about 4 mm), in a chain,
  one mark; ink in a group anchored to typed text never with ink that is not, and not placed. Each mark
  drawn as an SVG of one path a stroke, in its colour, a pen's width a quarter of its points' (as
  rmscene and rmc read them), a highlighter's wide and see-through. Placed at 229 dots to the inch
  (`dpi`, an option for another model). On the owner's page: their underline, their circle, their note
  in the margin (ten strokes, *here's a note*), their arrow; and on the page they added, six marks, all
  anchored to its typed text.
- **The host** (`pdf-text.ts`, pdf.js, which evaluates nothing of a PDF): what was sent read once per
  item, its text as lines of characters where they are. Ink is placed by it: **over** the words it
  covers, each word more than two fifths covered taken whole (from the owner's marks: their underline
  covers 46% of *who* and 26% of the *of* after *spoke*); a mark thinner than half a line, the line it
  touches or the one just above (an underline); else **beside** the line nearest its middle, within
  three lines, where it is beside the text or on that line (a note in the margin, an arrow); else
  **near**: only the nearest line's first words, to say where it was. What it is over or beside is then
  found in the source as a highlight's text is. Ink anchored to typed text, or on a page added on the
  tablet, is about its page.
- **The app**: ink is listed with the person's marks, its drawing shown (an image from a `data:`
  address, which runs nothing), with what it is on or beside, or where on which page it was; underlined
  where placed. Kept, it is a comment of theirs called by the mark's id, made by the device
  (`generator`), whose body is the drawing (`{"type": "Image", "id": "data:image/svg+xml;base64,…",
  "format": "image/svg+xml"}`): on its passage where it has one, else on the document with a line saying
  where it was (*Page 1, near "…"*). Shown under the comment's text, said as *Written on reMarkable*
  where it has none. *Revised*: the record had the drawing kept as a file of its own beside the person's
  annotations file (`rm-<id>.svg`); as built, it is in the annotation itself, so a kept mark is one entry
  in one file, merged as any.
- **Tests**: the component's (12: the owner's four ink marks where they are, their drawings only
  paths, the added page's anchored; grouping, erasers, anchoring and drawing apart), the host's (the
  owner's underline and circle placed on exactly what they said they marked, their note and arrow beside
  their lines and found in the source; ink sent and placed through the routes; anchored ink about its
  page), and the browser test (ink listed with its drawing, kept on the document, its drawing in the
  person's file as sent).

## Step 4, as built

The owner, asked how comments should appear in the PDF (footnotes at the passage, numbers in the margin
with a list at the end, or PDF sticky-note annotations): *PDF sticky-note annotations*. Tried first on
their tablet (`spikes/remarkable/annotations.ts`: a sticky note, a highlight with a comment, a text box,
each with its appearance drawn), they said: the sticky note's box shows, *"but nothing happens if I click
on it"*; the highlight shows (*"tapping doesn't do anything"*); the text box's words show. So a
reMarkable draws an annotation's appearance and opens nothing. The comments are PDF annotations, as
chosen, of the kinds whose appearance says it all:

- **Each comment on a passage**: a Highlight annotation on it (one rectangle a line, see-through) and a
  FreeText annotation beside it in the margin, its appearance the comment and its replies written
  (*Ana: …*, *↳ Ben: …*), in the right margin unless the left is clearly wider, as near its passage's
  top as the boxes above it let it be. Each also holds the comment whole as its text (`Contents`), so a
  desktop reader shows it as a comment too.
- **Where the margin is full**, a number in the margin by the passage, the comment on a page of comments
  added at the end, saying where it was. **A comment on the whole document**, or one whose passage is
  not in this version, goes there too (*On "…" (not found in this version)*, *On the document*). A
  highlight kept with nothing written is only highlighted.
- **Finding a passage in the PDF**: the reverse of placing a highlight (both read as a reader sees
  them, exactly or approximately). Where characters are in the PDF is now guessed by a serif font's
  widths across each run of text (Times Roman's, from pdf-lib's own metrics), not all alike, so a
  passage's highlight starts and ends where it does (and ink is placed a little better).
- **The writing's font**: DejaVu Sans (`packages/host/assets/fonts`, with its licence: Latin, Greek,
  Cyrillic, Armenian, Georgian and more), embedded as far as used (pdf-lib with `@pdf-lib/fontkit`),
  copied beside the bundled host by the desktop app's and the server's builds. What it cannot draw
  faithfully is drawn as *[…]*: a character it has no glyph for (Chinese, say), and writing from right to
  left (Arabic, Hebrew), which a PDF drawn glyph by glyph neither joins nor turns. The comment is whole
  in the annotation's text. (Footnotes, rendered by Typst, would draw every script; they were not chosen.)
- **Sending**: `POST /api/devices/send` takes the comments (bounded), and the host draws them into the PDF
  after writing its origin; the name on the tablet says *(with comments)*. The Comments panel, whose the
  comments are, offers **Send to reMarkable with comments** for each device paired that takes a PDF: it
  renders the document as a PDF (as Export does), gathers its threads as the panel shows them (each
  comment and highlight kept, with its replies; one whose passage is gone too), sends them, and says
  where it went and how many are on the page at the end. Export's own **Send** sends the document alone.
- **pdf.js bundled**: its worker is now imported by the host (pdf.js uses one already loaded), as pdf.js
  in Node otherwise imports it from beside its own file, which is gone once the host is bundled into one
  (the desktop app, the server). Shown by bundling the reading of a PDF's text with esbuild and running it.
- **Tests**: the drawing's (5: highlights and boxes on the field note, each comment whole in its
  annotation, the page at the end, a full margin, what is drawn as […]), a browser test sending from the
  Comments panel (its comments on the page at the end of a PDF with no text to place them by), and the
  owner's tablet: the field note with seven comments sent to `Kuraa/Spike`.

## Step 5, as built

The owner, asked where notebooks are taken from (only Kuraa's folder, or any notebook chosen in Kuraa):
*Only Kuraa's folder*. So a notebook is brought in once the person has put it in `Kuraa/` (or a folder in
it) on the tablet, and pairing's promise (Kuraa reads only what is in its folder) stands. Bringing one in
is the person's choice, so what it holds reaches the workspace only then.

- **The kind**: `DeviceCaptures` (`list`, `take(capture, filesDir)`: a document's Markdown and the files
  it names), the connection's `captures`.
- **`@kuraa/device-remarkable`** (`notebook.ts`), from the owner's Notebook 3 (a heading, a numbered list
  of three, two lines written by hand, by their leave a test fixture). A page's typed text is one CRDT
  sequence; a paragraph's style is kept by the character before it (the newline ending the paragraph
  before; the first's, by `0:0`): 1 plain, 2 a heading, 3 bold, 4 a bullet, 5 a bullet within one, 6 a
  checkbox, 7 one ticked (as rmscene names them), 10 a numbered item (the owner: *"Heading + numbered
  list"*); another, a plain paragraph. The text is written literally (Markdown's marks escaped, and a
  line's opening that would begin a block). Inline formats (numbers among the runs) are not yet known
  and are left out. Handwriting is drawn a group at a time, as the tablet groups it (anchored to a
  character of the text: after the paragraph holding it; to the text's end: after the text; not
  anchored: after the page's text), each an SVG named `page-<n>-<k>.svg`, written as an image with no
  text of its own (so not a figure with a caption), titled *Handwriting*, as wide as it was on the
  page (its share of the page's width, with Kuraa's own sizing: [0130](0130-images-sized-and-placed-and-columns.md)).
  Pages follow one another, a rule between. (rmapi-js gives a page's styles as a `Map`, which
  `JSON.stringify` writes as `{}`: they are there.)
- **The host** (`GET /api/devices/captures`, `POST /api/devices/take`): a notebook made a document in the
  folder chosen, titled by it (its file named from the title, as any), its drawings in its own folder
  ([0109](0109-a-documents-own-files.md)), one commit (*Bring in Notebook 3 from reMarkable*), credited,
  into the folder's space where it has one; another beside it if brought in again, never over it.
- **The app**: **Import…** (on a folder, or the top level) has a part *From your reMarkable* for each
  device paired that gives captures: its notebooks in the Kuraa folder, each with **Bring in**; then
  *Made notebook-3.md* and **Open it**.
- **Tests**: the component's (the owner's notebook taken: its heading, its numbered list, its two
  drawings, each as wide as it was; a document Kuraa sent refused as a notebook; Markdown's marks
  escaped), the host's (a notebook brought into a folder, its drawing in its own folder, the commit and
  its credit, again beside it, one gone said in words), a browser test (Import… on a folder, Bring in,
  Open it). Against the owner's reMarkable, through a host of its own: Notebook 3 listed, brought in, and
  rendered by Kuraa's renderer to PDF and HTML, its handwriting drawn.

## The Devices view

> Revised by [0233](0233-the-devices-view-is-for-browsing.md): the view is for browsing, the device the source; its *Sent from this workspace* and *Notebooks* parts are gone, the filter first; any notebook in the library brought in or linked from its page (run contract 1.6, `captures.find`), not only the Kuraa folder's.

The owner, asked how to reach their reMarkable: *"I thought it would be in the sidebar rail"*; offered a
view there (what is in the Kuraa folder, which documents sent have marks, the notebooks to bring in):
*"Yes, all that, plus I'd like to be able to browse the whole files list from Remarkable."* Asked how
pairing's promise (*reads only what is in its folder*) should change: **restated** (not a choice made
per pairing); and what can be done with a document outside the Kuraa folder: **open it to read**,
alone (not bring it in: notebooks are still brought in from the Kuraa folder only, as step 5 has it).

- **The promise, restated** (`reach`, said before pairing): Kuraa only adds documents to a folder named
  Kuraa, and changes nothing else; it lists the whole library, to browse in Kuraa, and reads a document
  only when it is opened there, or what is in the Kuraa folder; nothing of it goes into a workspace
  unless it is brought in. `folder.ts` is given the same calls of rmapi-js as before (nothing that
  moves, renames, changes or deletes).
- **The kind** (`@kuraa/run-kit`): a fifth ability, `DeviceLibrary` (`list()`: every folder and
  document, by name, folder and when it changed, none in the trash nor in a folder that is, and the
  folder Kuraa keeps to; `open(id)`: a document read now, a PDF or an EPUB as it is there, or a
  notebook's pages as `NotebookBlock`s: paragraphs in their styles, a numbered item with its number,
  and drawings with their share of the page's width). A notebook's blocks are what bringing one in
  writes as Markdown too (`notebook.ts`: one reading of a page for both, the Markdown as before).
- **The host** (`device-library.ts`): `GET /api/devices/overview` (each device; whose account; the
  documents sent from this workspace, the latest first, each with its highlights and drawings and how
  many are **not kept**; the notebooks to bring in), `GET /api/devices/library`, `GET
  /api/devices/document` (a PDF or an EPUB with its type, never sniffed, nothing in it run, an EPUB a
  download; a notebook as JSON). A mark counts as kept where an annotation file of the document it was
  sent from (or of a document in the folder compiled) names its id (a mark kept is an annotation called
  by it: `<doc>.annotations/`, 0082); one kept a moment ago, still in its document's room, counts once
  the file is written. The marks on an item are read once for each of its versions, and again once the
  device syncs or when asked afresh. Nothing of any of it is written anywhere.
- **The app**: a feature of its own, `@kuraa/devices` (on by default; a client half only, as the
  Library, 0177), whose view is in the strip after the Library ([0176](0176-the-sidebars-strip-of-views.md)),
  its icon a tablet with lines on it. For each device paired: whose account, ↻ to look again; *Sent
  from this workspace* (a document's name on the device, its marks, *n not kept* in the accent colour;
  clicked, the document it was made from, or the folder compiled, which shows the marks); *Notebooks to
  bring in*, each with **Bring in** (at the top level, then **Open**); *Library*, a tree of its folders
  (folders first, Kuraa's marked *Kuraa's folder* and open to begin with), filtered by name (each found
  with its folders). A document clicked opens in a tab of its own (a page, 0179): a PDF drawn by pdf.js
  (the Library's viewer, moved to `@kuraa/feature-ui/PdfView.vue` for both), a notebook as pages (its
  text in its styles, its handwriting drawn as images), an EPUB, which Kuraa does not show, with **Save
  a copy…**. None paired: where to pair, a link to Settings › Components › Devices (0183). It looks again
  when the device syncs, when a pairing changes, and a moment after the workspace's files change (a mark
  kept).
- **Tests**: the component's (the whole library listed, the trash and a folder in it left out, listing
  reading no document's file; a PDF anywhere and one sent opened as they are, the owner's notebook as
  blocks; one in the trash or gone refused in words; browsing writes nothing), the host's (the overview
  before and after pairing, only what was sent from this workspace, a mark kept counted; the library,
  a PDF, an EPUB and a notebook given, one gone in words), a browser test (the view: what was sent and
  its marks, opened; a notebook brought in; the library's folders opened, filtered, a notebook and a PDF
  opened in a tab; nothing written). Against the owner's reMarkable: 401 items listed in about a
  second (its list kept on this computer), Notebook 3 opened as its heading, numbered list and two
  drawings, a PDF of theirs outside the Kuraa folder opened; the view drawn in the app.
- **Not now**: a PDF opened shows the document as it is there, not the marks made on it on the tablet
  (those are shown on what was sent from a workspace, in its document); a notebook's pages are not
  drawn as the tablet draws them (its templates, the place of each line on the page).

## The build order

1. *Built.* **The kind, pairing, and sending.** The contract and its tab (**Devices**). The host's code for keeping a
   person's credential in their settings, taken out of reference libraries' so both kinds use it.
   `@kuraa/device-remarkable` with its narrow layer, pairing in
   the You column, **Send to reMarkable** in Export and Compile, the origin written into the PDF. Tests
   against a cloud of their own (the protocol as rmfakecloud serves it, recording every request), with
   no network.
2. *Built.* **Highlights shown, and kept when chosen.** Highlights read from the scene, fragments joined,
   approximate finding against the commit sent, where they were placed kept in the app's cache, a
   layer of marks the annotations feature shows to the person alone (*From reMarkable*), **Check for
   marks** and `listen`. **Keep** and **Keep all**: the `highlighting` motivation in the annotations
   feature (shown, listed, replied to), ids from the tablet's.
3. *Built.* **Ink shown, and kept when chosen.** Grouping strokes, the units turned into points, SVG, placing
   by the PDF's text, the whole-document fallback; kept, a comment with an image body.
4. *Built.* **Comments onto the next version sent.** The workspace's comments on a document, drawn into the
   PDF's margins (or as PDF annotations) when it is sent again, so the thread goes on, on the tablet.
5. *Built.* **Captures: notebooks into the workspace, one way.** A notebook in a folder chosen becomes a new
   document: its typed text as Markdown (headings, bold, lists, from the text's format codes), its
   handwriting as images. A copy, not a link.

## Not decided

- **Reference libraries as one ability of a connection**, sharing this kind's connection rather than
  only its way of keeping a credential. A decision of its own, if wanted.
- **Devices reached without a cloud**: over USB (an e-reader's highlight file) or the local network.
  The contract has room for them (a pairing that is nothing, or a folder), but finding a device when
  it is plugged in is not designed.
- **A notebook's typed text kept in step with a document both ways.** The text is a CRDT, as Kuraa's
  is, and rmapi-js reproduces the files exactly. But writing a notebook the tablet must accept, across
  its software's changes, risks a person's notes. It could be revisited once reMarkable says how the
  format may change, or once writing it is proved over several releases. *Done in [0252](0252-a-tablets-pages-written-from-kuraa.md).*
- **Reading handwriting as text**: a recogniser on this computer, or none.
- **A bridge with reference libraries**: an item's PDF from Zotero sent to the tablet, its highlights
  back to Zotero as annotations. That would need Zotero's file and annotation writes, which its step 3
  has not reached. *Done in [0251](0251-a-tablets-marks-written-to-zotero.md).*
- **A person's settings, credentials among them, kept in step across their own computers.** Not this
  record's: a problem of its own, for a person's settings as a whole, never through a workspace. Until
  then a pairing is made on each computer, as a reference library's key is entered on each. *Done in [0206](0206-credentials-and-the-version-timing.md).*
- **Moving superseded sends** into `Kuraa/<workspace>/Older` on the tablet. That would be a write to
  an existing document, which this record does not allow.
