---
status: done
area: render
---
# 0458 · Your name in the files you export

Extends [0041](0041-rendering.md), [0107](0107-rendering-without-podman.md) and
[0292](0292-your-name-is-your-identitys.md). A file exported from Kuraa named no author unless its header did
(`author:`), and a header's author is printed under the title too. The owner (2026-12-07) passed on a request: *"Exporting
documents should provide author metadata to files. You already know who the author is, no?"*: a PDF's details in
Preview showed Author: –.

**Status: built.** Asked, the owner chose the person exporting (not everyone in the document's history), on by
default, with a way to turn it off.

## What changed

- **The person exporting is the file's author**, in its own details: a PDF's document information (Author), a Word
  file's properties (`dc:creator`), an HTML page's `<meta name="author">`, an EPUB's `dc:creator`. Not on the page:
  nothing is printed that was not before.
- **Only where the file names none.** A header's `author:` is the document's own choice: pandoc puts it in the file, and
  it is left as it is. Formats other than Kuraa's four are left as their renderer made them.
- **Done by the host, on what any renderer made**: the built-in pandoc and Typst, R Markdown where code runs, another
  device rendering for this one (0368). So a renderer need not, and one from elsewhere gets it too. Pandoc writes
  Word's `dc:creator` empty and leaves EPUB's out without a header's `author:`, which would print it, so this was
  needed after pandoc in any case. A file that cannot be read as its format says is kept as it was: the render never
  fails for it. *Since [1000](1000-what-the-review-of-21-december-found.md) M5 by the renderer, given the name for the
  formats it says it names an author in (`takesAuthor`); a file from one that takes none names no one.*
- **The name is the one in Settings › You** (0292), sent with each render the page asks for (`author` in
  `POST /api/renders`): Export, Export as, Update when saved, a book compiled, a Word file with its comments, a PDF sent
  to a device. A request without it, from a Kuraa from before, names no one, as before.
- **Turned off in Settings › You**, *Put my name in files I export*, under your name: one of your settings (`nameInFiles`,
  absent: on), kept in step among your computers (0205). Off, renders are asked with no author.
- **A render under way is joined as it is** (0216): asked for again by someone else before it finishes, the file names
  whoever asked first.

## Why the person exporting

The document's history knows who wrote it, but a name in it may have fixed one typo, and a shared workspace's file
would name people who never chose to be listed. The person exporting is the one sending the file out, and can see the
setting that does it. A document whose authors are several says so in its header (Document settings › Title and
authors), which is then the file's.

## Why on by default, with a way off

A file sent out with an empty Author looks unfinished, and the request was for it to be filled in. But a name in a
file's details goes wherever the file goes, often unseen by whoever sends it: hence the setting, beside the name it
puts in, said plainly.

## Left open

- **A PDF's XMP metadata** is left as Typst wrote it; readers that prefer XMP (Acrobat) fall back to the document
  information where XMP names no creator. Changing the PDF rewrites it whole (pdf-lib), its pages unchanged.
  *Answered in the item itself.*
- **Kept renders** keep the name of whoever rendered them: a render made with Update when saved and downloaded later by
  someone else names the first. Export as renders afresh, for the person exporting. *Answered in the item itself.*
