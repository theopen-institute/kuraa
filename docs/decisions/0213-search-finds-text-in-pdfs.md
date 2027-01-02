---
status: done
area: formats
---
# 0213 · Search finds text in PDFs

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md).
<!-- /made -->

**Status: built.** Search (0042, 0154, 0203) finds words in the workspace's PDFs, and a result opens the PDF with
what was found brought into view. Until now a PDF (0198) was read as any file and passed over, as it is not text.
0198 left it open (*Searching a PDF's text, which pdf.js could read*).

## What is decided

**A shown type may read its files' text: `ShownType.text(bytes, { signal })`**, in the kernel, giving
`ShownText`: the text, and where each page starts in it (`pages`), where it has pages. The PDF format's
(`@kuraa/format-pdf`) is its pages' text as its view counts places in it (0202): each page's pdf.js text items,
one after another, by the same `pdfTextOf` the view uses (still in `@kuraa/feature-ui`, which the format already
depends on), read with pdf.js's build for Node given the bytes alone (no fonts, no WebAssembly, no forms, nothing
evaluated). So an offset in the text search finds is an offset the view understands. The reading itself
(`format-pdf/src/text.ts`) is loaded only when it is called, which only the host does.

**The host runs it, bounded, and keeps what it reads** (`packages/host/src/shown-text.ts`, `Host.shownText`):

- only a file that no document type claims and a shown type with `text` does, never through a link;
- no file larger than 64 MB; each read stopped after 20 seconds (the format told through its signal, and not
  waited for if it goes on); the text cut at four million characters (its start kept, so offsets stay the same);
- one file at a time: pdf.js reads on the host's own thread, and two at once would take as long;
- what was read is kept on this device, in `.git/kuraa/text/`, a file for each content: named by the hash of the
  file's bytes and the format's id and version. Not in the workspace, never synced or committed; gone with the
  workspace's folder; the newest kept up to 256 MB. Which content a path holds is remembered by its size, time and
  inode, so a file not changed is not even hashed again while the host runs. A PDF is read once, and not again
  after a restart, a rename, a copy, or a branch switched back;
- a file its format cannot read is remembered as such, and not tried again until it changes; one that took too
  long only until the host starts again.

**Features get it through the contract: `FeatureContext.shownText(path)`** (feature contract 2.6, `@since 2.6`,
required, as what the core gives is since 0196): a shown file's text and pages, or null. It is the format that
knows how to read its files and the host that runs it; a feature asks for a file's text without knowing what
kind of file it is, so a shown type from elsewhere (an EPUB) is searched as soon as it reads its text. And
`FeatureContext.read` now gives null for a file shown as it is, even where its bytes happen to be UTF-8 (a PDF
written by a simple program can be): it is never text to the app (0198), and its text is `shownText`'s, not its
source's.

**Search reads PDFs in the background, and never waits for one.** Its index (`workspace.ts`) reads text files as
before; a file that is not text is put aside and asked for its shown text afterwards, one at a time, each indexed
as it comes (its language told from its first words, as a document's is). A search finds what has been read so
far, and says how many files are still being read (*Still reading 3 files that are not text (PDFs): not searched
yet.*). A file with no text at all (an image, a PDF that cannot be read) is not asked again until it changes. Exact
text (Match case) reads only the PDFs the index has read already, so it does not wait either. A PDF found is listed
as any file is, each line of its text with what was found marked, said by its page (`p. 5`) rather than its line.

**A result opens the PDF at the match.** The core's `openMatch` (App.vue), for a file shown as it is, keeps the
match until the file's view offers its places (0202: `FilePlaces`), finds it in `FilePlaces.text` by its line and
place (the nearest occurrence where it moved), brings it into view (`reveal`) and marks it for two and a half
seconds (under search's layer). A PDF open already is brought to the match at once. The PDF view now waits for its
pages to be laid out before bringing a place into view, so a place asked for as soon as it is read is not lost.

**Properties (0203) that are not a PDF's** are not one of its: it has no words counted, no header and no title, so
`words:>2000` or `title:…` pass it over; `type:pdf` and `in:` find it as any file.

## Why

**A capability of the shown type, not the host reading PDFs.** The host reads PDF text already, for a device's
marks (0181), but that is its own placing of ink. Search needs the text exactly as the view counts it, which is
the format's to say; a capability on `ShownType` keeps the host knowing no format, as it knows none of the
document types, and lets any shown type be searched.

**`.git/kuraa/text/`, not the search feature's store.** What a format reads of a file is not search's: any
feature asking for it gets the same, read once. The feature's store holds JSON documents by name, made for one
feature's own state, not a file per content.

**Keyed by content, not by path and time.** A PDF renamed, copied or checked out again is the same PDF; a key by
path and time would read it again each time. The size and time are kept too, but only to know without hashing
that a file is as it was.

**In the background.** A workspace of hundreds of large PDFs would make the first search wait minutes if they
were read before it. What has been read is found at once, and what has not is said.

## Not decided

- **Reading on a thread of its own.** pdf.js reads on the host's thread; one page of a heavy PDF can hold it for a
  moment. A worker would need the bundled desktop host to carry a second entry. *Settled by [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md): measured, and not needed.*
- **Scanned PDFs**, whose pages are pictures: no text without recognising it (OCR).
- **What the client bundle carries.** The web page's build includes the PDF format's reading (pdf.js for Node) as a
  chunk it never loads. *Known limit.*
- **Other shown types**, and a PDF's text anywhere else (words counted, links to a passage). *Done in [1160](1160-formats-and-files-closed-video-sheets-pages-and-versions.md): a link to a page; decided against: its words counted.*
