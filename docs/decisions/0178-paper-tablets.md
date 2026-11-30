# 0178 · Paper tablets: documents to a reMarkable, its marks back as comments

**Status: proposed.** Nothing is built. A new kind of component, **paper tablets**: a device a
person reads and writes on by hand, reached through its maker's cloud with their own pairing.
**reMarkable** is the first. Kuraa sends a document to the tablet as a PDF, and brings back what was
marked on it (highlights, and handwriting near the text) as that person's annotations on the
document ([0082](0082-annotations.md)). The document's text is never changed by the tablet. Kuraa
only adds to the tablet, in a folder of its own, and never changes or deletes anything there.
Before any of it is built, a spike against a real tablet answers the questions listed under
*The spike*.

The owner, having seen the reference libraries' work (Zotero, on branch `worktree-zotero`, *Reference
libraries*):

> "Now, evaluate the way forward for a similar kind of api sync done not with a reference library but
> rather the Remarkable tablet device. Is two way sync between kuraa and remarkable feasible? They're
> not as forthcoming with apis, but I believe there are some third party tools."

and, having read the evaluation: *"write it up as a proposed decision record, and begin the design"*.

## What two-way can mean here

| | Feasible? | Why |
| --- | --- | --- |
| A document to the tablet, as a PDF | yes | an upload of a file Kuraa already makes (Export, [0114](0114-export-is-the-one-item.md); Typst, [0113](0113-typst-sealed-in-webassembly.md)) |
| Highlights on it back to Kuraa | yes | the tablet keeps the text of each highlight, so it is found in the document by its words, as any annotation is |
| Handwriting near the text back to Kuraa | yes, with more work | strokes are only points on a page. Kuraa made the PDF, so it can read the PDF's text where the strokes are |
| A new version of the document onto the same copy on the tablet | no | the tablet keeps marks by page. Replaced pages would put old marks on the wrong text. Each version sent is a new document |
| A notebook's typed text and a document, both ways | not now | the notebook format changes with the tablet's software, and a notebook written wrongly is a person's notes lost |

So "two-way" means **documents go to the tablet, and marks come back**. A document's text is
written in Kuraa, never on the tablet. That is how a tablet is used for drafts anyway: print,
mark up, revise. It also means nothing the tablet does can overwrite a document.

## What reMarkable offers

reMarkable publishes no API. What there is:

| Route | What it allows | Taken? |
| --- | --- | --- |
| **reMarkable's cloud**, by its sync protocol, worked out by others | reading and writing any document's files, from any computer, on any tablet as sold. A one-time code from my.remarkable.com pairs it once, as a desktop app pairs | **yes** |
| SSH, in Developer Mode | the tablet's files directly | no: turning it on wipes the tablet, and tools for it follow particular software builds |
| rmfakecloud, a cloud of one's own | the protocol without reMarkable's servers | no: a Paper Pro needs changing to use it. A model for our test cloud |
| The USB web page; Google Drive, Dropbox and OneDrive | copying a file on or off | no: copies, nothing kept in step |

**The library is [rmapi-js](https://github.com/erikbrinkman/rmapi-js)** (MIT, TypeScript, 14.4.3 of
2026-11-27, released often). It pairs (`register`), lists, uploads (`uploadPdf`, `putPdf`, `putFolder`),
and reads a document's files. It reads the tablet's page files itself (`.rm` version 6, the CRDT
scene: strokes, text, highlights), and reproduces them byte for byte. It gives a page's highlights with
their text (`getHighlightPages`), and tells when a device has finished syncing (`listen`, over a
websocket, which a host in Node can open). It handles both storage schemas the cloud uses (3 and 4).
Every write to the library's root is sent with the generation it was read at, and refused
(`GenerationError`) if the cloud changed meanwhile, as Zotero refuses a stale version. So the
question of reading the tablet's files is answered by an established library, with no Python
(rmscene) and no reader of our own: an established library over code of our own, as everywhere.

The risk is upkeep, not difficulty. The protocol is reverse-engineered, and reMarkable has changed it
without notice: schema 4 broke clients for months. So the component fails in words, never guesses,
and the version of rmapi-js is pinned and moved on deliberately.

## Why a kind

As with reference libraries, what a tablet gives is used by several parts that know nothing of each
other: Export sends to it, annotations take its marks, and an import might take its notebooks. None of
them owns it. So it is the core's: a kind, **paper tablets**, with a tab of its own in
Settings › Components (**Tablets**). reMarkable is its first component (`@kuraa/tablet-remarkable`).
Other tablets with a cloud (Supernote, Boox, Kindle Scribe) could follow under the same contract. It
runs on the host, as syncs and reference libraries do. The host holds the pairing, and pages reach it
only through the host's routes.

The marks come back as **ordinary annotations**, in the person's own annotations file. Nothing in the
workspace knows a tablet was involved except where an annotation came from. A workspace never depends
on the tablet. Someone without one sees the comments like any others.

## What is decided

### Whose it is, and where each part is kept

| What | Whose | Kept in |
| --- | --- | --- |
| The pairing (rmapi-js's device token, which does not expire) | the person | this computer's app data, a file only its owner can read (`writePrivate`), beside their key. The component's subpanel under Settings › Components (You column) |
| A copy of what is in Kuraa's folder on the tablet (rmapi-js's cache of files by hash) | the person, on this computer | the app's cache folder |
| The documents sent | the person | their reMarkable cloud, in `Kuraa/<workspace>/` |
| Where a document sent came from | the document sent | the PDF itself (below) |
| The marks brought back | the person | their annotations file on the document (`<doc>.annotations/@<identity ID>.jsonld`, [0082](0082-annotations.md)), in git |

A workspace holds no pairing and no record of what was sent. On a server seat
([0170](0170-signing-in-to-a-server-from-a-browser.md)) the pairing is kept on the server, which can
read it, and the subpanel says so where the code is entered (as 0173's key).

### The pairing reaches everything, so Kuraa narrows itself

A Zotero key can be made read-only. A reMarkable pairing cannot: it may read, change and delete
everything in the person's reMarkable cloud. Pairing says so plainly: *This lets Kuraa read and change
everything in your reMarkable cloud. Kuraa only adds documents to a folder named Kuraa, and reads only
what is in it.* Kuraa then keeps to that in code:

- The component uses rmapi-js through a narrow layer of its own that offers only: list what is under
  the `Kuraa` folder, make a folder inside it, add a PDF inside it, read a document inside it. No
  call that moves, renames, changes or deletes is reachable from the rest of the component.
- Its tests run against a cloud of their own that records every request, and fail on any write
  outside `Kuraa/` or any write to an existing document.
- **Remove pairing** deletes the token and the cache on this computer, and says where to remove
  Kuraa from the account too (my.remarkable.com, *Connected devices*), since Kuraa cannot do that.

### Sending a document

**Export…** offers **Send to reMarkable** beside its formats (PDF…, Word…, HTML…), where the person
has paired a tablet, and **Compile** does the same for a manuscript ([0093](0093-order-and-compile-over-folders.md)).
It sends the PDF Export would save, rendered as it would be saved.

- **Where:** `Kuraa/<workspace name>/` on the tablet, named by the title and when it was sent
  (*Chapter 3 · 30 Nov 14:05*). Each send is a new document. Older sends stay, for the person to
  delete on the tablet when they like. Their marks have already come back or still can.
- **What it says first, once per workspace:** *This document will be stored in your reMarkable cloud*,
  with who can read it now. Where the document is in a space with a narrower audience
  ([0066](0066-permissions-without-a-centre.md)), interviews, say, it says that the copy on the tablet
  is outside the workspace's permissions.
- **The PDF says where it came from.** Before uploading, the host writes into the PDF's document
  information (pdf-lib) the workspace's id, the commit it was rendered from, and the files it holds,
  in order (one for a document, the files of a compile). The PDF on the tablet is the record of
  the send. Any of the person's computers with the pairing can read it, and nothing else needs
  keeping. The person's identity is not written, since it is their own cloud.

### Bringing marks back

**What comes back.** Only documents in `Kuraa/` whose PDF says they came from this workspace. Each
page's:

- **Highlights**, with their text, colour and rectangles. The tablet splits a passage into a
  fragment per line. Fragments next to each other are joined into one.
- **Ink**: strokes, grouped into marks where they lie close together on the page (a word written in
  the margin, a circled phrase, an arrow). Each mark is drawn as an SVG.
- **Pages added on the tablet** (blank pages between the PDF's own): their ink, as marks on no text.

**Where each lands.** Rendered text is not source text: hyphenated line ends, ligatures, curly quotes,
citations as rendered, numbering. So passages are found **approximately**, by an established library
(`approx-string-match`, as Hypothesis finds passages), after the same normalising of both sides:

- A highlight's text is looked for in the document's text **as it was at the commit sent**, near
  where its page falls, among the files the PDF names. It becomes an annotation with
  `TextQuoteSelector` and `TextPositionSelector` there. It is then carried to the current text the way
  every annotation is re-found after edits (0082). A passage no longer there is kept and listed as
  *no longer found*, as any annotation's is.
- An ink mark is placed by the PDF's own text at that spot, read with pdf.js: the words under it if it
  lies over text (an underline, a circle), otherwise the line beside it (a note in the margin). That
  text is then found as a highlight's is.
- What cannot be placed (ink on an added page, over a figure, beside text the source does not hold,
  such as a rendered bibliography) becomes a comment on the **whole document**, saying where it was:
  *Page 7, beside the reference list*.

**As what.** In the W3C model ([0082](0082-annotations.md)):

- a highlight: `"motivation": "highlighting"`, with no body, its colour as a `styleClass`. This adds
  highlights to the annotations feature: shown as highlights in the page and listed in the Comments
  panel (*Highlighted on reMarkable*). One can be replied to, and turned into a comment.
- ink: `"motivation": "commenting"`, its body the SVG (`{"type": "Image", "format": "image/svg+xml",
  "id": "<file>"}`), the file in the person's annotations folder
  (`<doc>.annotations/@<identity ID>/rm-<id>.svg`). This adds image bodies to comments.
- Each annotation's id is made from the mark's own (the document's, the page's, and the CRDT id the
  tablet gave the stroke or highlight): `urn:kuraa:remarkable:<doc>:<page>:<item>`. Bringing marks
  back again finds the ones already there by their ids, so nothing comes twice, on whichever computer
  it runs. A mark erased on the tablet leaves its annotation, which may have replies by then.

**When.** On request (the Comments panel's **Bring in marks from reMarkable**). On its own while the
host runs: when the cloud says a device finished syncing (`listen`), and a check on starting. Only
documents in `Kuraa/` whose hash changed are read. **Who:** only the person who paired. The marks
go into their own annotations file, which only their devices write (0082). They are committed as
*Marks from reMarkable on Chapter 3*, credited to them.

**Handwriting is kept as ink, not read as text.** The tablet turns handwriting into text only when
asked, on the tablet, and that text is not in the page's files. Reading it in Kuraa would need a
recogniser on this computer, or sending the ink elsewhere. Not decided.

### What fails, and how it says so

- The cloud refuses or answers in a shape rmapi-js does not know (`ValidationError`): nothing is
  brought in, and the subpanel says *reMarkable's cloud answered in a way Kuraa does not know yet*,
  with the version of the component. Nothing is guessed.
- A page whose files cannot be read: its marks are left out, the rest come in, and the comment list
  says which page.
- A document in `Kuraa/` with no Kuraa origin, or another workspace's: left alone.
- Without reMarkable's Connect subscription the cloud keeps documents for a limited time (to be
  confirmed in the spike). Sending says so where it applies.

### What the contract gives

In `@kuraa/run-kit`, beside syncs and renderers (`RunComponent.tablets`):

```ts
export interface PaperTablet {
  id: string;                 // 'remarkable'
  label: string;              // 'reMarkable'
  description?: string;
  pairing: { label: string; placeholder?: string; help?: string };  // 'One-time code', and where to get one
  /** Pair with a one-time code: the credential to keep, and whose account it is. */
  pair(code: string, ctx: TabletContext): Promise<{ credential: string; account: TabletAccount }>;
  open(credential: string, ctx: TabletContext): TabletConnection;
}
export interface TabletAccount { name: string; limits?: string }   // limits: what the person's plan keeps, in words
export interface TabletConnection {
  /** Add a PDF under the component's own folder; `folder` is below it. Never replaces. */
  send(pdf: Uint8Array, name: string, folder: string[]): Promise<TabletDocument>;
  /** The documents under its folder, with their current hashes. */
  documents(): Promise<TabletDocument[]>;
  /** A document's PDF, as sent: the core reads its origin and its text from it. */
  pdf(doc: TabletDocument): Promise<Uint8Array>;
  /** Its marks, page by page, in the PDF's own coordinates (points from the page's top left). */
  marks(doc: TabletDocument): Promise<TabletPage[]>;
  /** Yields when the tablet may have changed something (a device finished syncing). */
  changes(): AsyncIterable<void>;
  close(): void;
}
export interface TabletDocument { id: string; hash: string; name: string; folder: string[] }
export interface TabletPage { id: string; pdfPage: number | null; marks: TabletMark[] }   // null: a page added on the tablet
export type TabletMark =
  | { kind: 'highlight'; id: string; text: string; colour: string; rects: Rect[] }
  | { kind: 'ink'; id: string; svg: string; box: Rect };
```

The component knows nothing of workspaces, annotations or git. Reading a PDF's origin, finding
passages, and writing annotations are the core's, the same for any tablet.

## The spike

Before step 1, a day or two with a real tablet and account, by hand, its results written here:

1. Pairing with rmapi-js, and what the account's *Connected devices* then shows (the name given by
   `deviceDesc`).
2. Making `Kuraa/<workspace>/` and putting a PDF in it on a schema-4 account. `uploadPdf` (the simple
   route, which works with schema 4) puts a document at the top. `putPdf` with a parent uses the
   low-level route. Which one works, and whether either needs a move.
3. A PDF's document information surviving the trip (sent, then read back with `getPdf`). Whether it is
   written by pdf-lib (widely used, but last released in 2022) or by the renderers themselves (Typst's
   `document` metadata, LaTeX's `hyperref` keywords).
4. Highlights' text against pdf.js's text of the same page: how close, and what `start` counts in.
5. Turning a stroke's coordinates into the PDF's points, for a page zoomed or cropped on the tablet,
   and how `redir` in a document's page list ties a tablet page to a PDF page and marks pages added.
6. `listen` while a tablet syncs: how soon it tells, and whether it drops.
7. What an account without Connect keeps, and for how long.
8. Files recorded for the tests: a document with highlights, margin notes, circled words, an added
   page, from the tablet's current software.

## The build order

1. **The kind, pairing, and sending.** The contract and its tab. `@kuraa/tablet-remarkable` with its
   narrow layer, pairing in the You column, **Send to reMarkable** in Export and Compile, the origin
   written into the PDF. Tests against a cloud of their own (the protocol as rmfakecloud serves it,
   recording every request), with no network.
2. **Highlights back.** The `highlighting` motivation in the annotations feature (shown, listed,
   replied to), approximate finding against the commit sent, ids from the tablet's, **Bring in marks**
   and `listen`.
3. **Ink back.** Grouping strokes, SVG, placing by the PDF's text, comments with image bodies, the
   whole-document fallback.
4. **Comments onto the next version sent.** The workspace's comments on a document, drawn into the
   PDF's margins (or as PDF annotations) when it is sent again, so the thread goes on, on the tablet.
5. **Notebooks into the workspace, one way.** A notebook in a folder chosen becomes a new document:
   its typed text as Markdown (headings, bold, lists, from the text's format codes), its handwriting as
   images. A copy, not a link.

## Not decided

- **A notebook's typed text kept in step with a document both ways.** The text is a CRDT, as
  Kuraa's is, and rmapi-js reproduces the files exactly. But writing a notebook the tablet must
  accept, across its software's changes, risks a person's notes. It could be revisited once
  reMarkable says how the format may change, or once writing it is proved over several releases.
- **Reading handwriting as text**: a recogniser on this computer, or none.
- **A bridge with reference libraries**: an item's PDF from Zotero sent to the tablet, its highlights
  back to Zotero as annotations. That would need Zotero's file and annotation writes, which its step 3
  has not reached.
- **Other tablets** under the same contract, and whether "paper tablets" is still the kind's name then.
- **Whether a pairing goes with a person to their other computers** (with their identity, sealed) or is
  made on each. On each for now, as reference libraries' keys.
- **Moving superseded sends** into `Kuraa/<workspace>/Older` on the tablet. That would be a write to
  an existing document, which this record does not allow.
