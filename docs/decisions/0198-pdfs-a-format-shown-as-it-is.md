---
status: done
area: formats
---
# 0198 · PDFs: a format shown as it is

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0330](0330-a-pdfs-pictures-let-go-out-of-view.md) and [0357](0357-pdfs-shown-by-pdf-js-s-own-viewer.md).
<!-- /made -->

**Status: built.** A PDF in the workspace opens in Kuraa: clicked in the file list, it is shown in the main area,
drawn by pdf.js, its text there to select and copy. It is never edited. **PDF** is a document format of its own
(`@kuraa/format-pdf`), listed in Settings › Components › Document formats and turned on and off as the others are.
This makes a second kind of format, a **shown type**: a file shown as it is, beside the document types, which are
edited as text.

The owner: *"Create a pdf document format component."*

## Why a kind of format of its own

Every format until now was a `DocumentType` (0010, 0012, 0123): a schema, a parser and a serializer, a room
where people edit the text together, merges by blocks or lines, words counted from its prose. A PDF has none of
these. Its bytes are not text (most PDFs are not even UTF-8: the host listed them as *not saved as UTF-8 text*),
and nothing in Kuraa should write them.

Two other ways were set aside:

- **A `DocumentType` with an empty schema and a parser that refused.** The host asks a type to parse and
  serialize in twenty places (rooms, merges, renames, titles, words, search). Each would have needed a guard,
  and one missed would have opened a room on a PDF or read it as text.
- **A feature that took the click** (as Links takes `doc:` addresses, 0182) and showed a page. A PDF would then
  still be a file *the app does not open*, with no icon, no format to turn off, and a page that the next
  document opened takes away.

So the kernel has a second contract beside `DocumentType`:

```ts
interface ShownType {
  shown: true;           // what tells it from a document type
  id; version; label; description?; priority?;
  match(path): boolean;  // by its name alone; its bytes are not read to decide
  mediaType: string;     // 'application/pdf'
  icon?(path): FileIcon | undefined;
}
type FormatType = DocumentType | ShownType;
```

`isShownType(t)` tells them apart, and `shownTypeFor(types, path)` finds the one for a file (the highest
priority, as `TypeRegistry.resolve` does).

## What is decided

**One list of formats.** `standardTypes` (`@kuraa/formats`) is a `FormatType[]`: the document types, then
`pdfFile`. The host and the client take the same list, as before (0010). `HostOptions.types` and the client's
`AppProps.types` are `FormatType[]`.

**The host knows a shown type in three places only.**

- **The file list**: a file that no document type claims, and a shown type that is on does, is listed with that
  type's id (`{ path: 'sources/smith-2020.pdf', type: 'pdf' }`). It is not read, so it has no title and is never
  *not saved as UTF-8 text*. A document type that claims a file wins over a shown type.
- **The formats**: `--format`, the host's settings, `GET /api/components` and `GET /api/workspace`'s `types` list
  it among the others, after the document types. A shown type has no extensions for new files.
- Its bytes are served by `GET /api/raw`, as an image's are, with its media type.

Everything else asks `typeFor(path)`, which knows only document types. So a PDF still has no room, is never
merged as text (git keeps its bytes, and a conflict over one is left to the person, as for any file the app does
not open), and has no words and no title. Search reads it as it did before, as any file: most PDFs are not text,
and are passed over (until [0213](0213-search-finds-text-in-pdfs.md), which reads their text).

**What a shown type does in the client is its view module**, as what a document type does there is its editor
module (0012). `@kuraa/editor-kit` has the contract, framework-free:

```ts
interface FormatView { mount(element: HTMLElement, ctx: FormatViewContext): () => void }
interface FormatViewContext { path: string; name: string; file(o?: { signal?: AbortSignal }): Promise<Blob> }
```

The shell passes view modules by type id (`AppProps.views`; `standardViews` from `@kuraa/formats/editor`). A
shown type the client has no view for is not opened. `@kuraa/format-pdf/view` fetches the file (*Loading…*; a
failure said, with **Try again**; the fetch stopped if its tab is closed first) and draws it with the viewer
components already share, `@kuraa/feature-ui/PdfView.vue` (0179, 0181, 0185): pdf.js in its worker, nothing
evaluated, its forms off, pages drawn as they come into view, the text over each to select, zoom smaller, larger
and to the width. Lint keeps view modules to the editor-kit contract, Vue and feature-ui: never the client, host
or session.

**In the main area** the file is shown in the pane where a document's editor goes, in a tab of its own like any
file, and named by its file name. It has no ⋯ menu and no header, as there is nothing to edit; History shows the
workspace's versions, not the file's. The
file list draws its icon (a page with a figure on it), and does not get a room ready ahead when it is pointed at,
as it does for a document.

**Turned off**, a PDF is again a file the app does not open: listed with a dot, renamed, moved or deleted. Its
row in Settings › Components has the host's switch and no *Formatting* switch (it has no editor module).

## Not decided

- ~~**The file list is not told of changes while no document is open.**~~ Decided in
  [0204](0204-a-change-feed-for-every-page.md): a change feed apart from rooms tells every page, whatever it shows.
- ~~**A PDF changed while shown**~~ (pulled, or written by another program) is drawn again, told by the same feed
  ([0204](0204-a-change-feed-for-every-page.md)); at its first page, for now.
- **Annotations on a PDF.** Decided in [0202](0202-highlights-and-comments-on-pdfs.md): highlights and comments on
  its passages, named by page, quote and place in its text. *Settled by [0202](0202-highlights-and-comments-on-pdfs.md).*
- ~~**Searching a PDF's text**~~, which pdf.js could read: decided in [0213](0213-search-finds-text-in-pdfs.md), the
  format reading its text on the host and search finding words in it. Still open: the file's own versions in History.
- **Other shown types**: images (since [0209](0209-images-a-format-shown-as-they-are.md)), and EPUBs (since [0460](0460-epubs-a-format-shown-as-it-is.md)), fit the same contract. *Done in [0460](0460-epubs-a-format-shown-as-it-is.md).*
