---
status: done
area: research
changes: [0177]
---
# 0195 · The workspace's own bibliography

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).
<!-- /made -->

**Status: built.** What is cited from a reference library goes into `.kuraa/references.json`, the
workspace's own bibliography. Every document reads it, no header names it, and the sidebar does not
show it. Headers name only the bibliographies people keep themselves, and Kuraa never writes into
those. This revises [0177](0177-reference-libraries.md) (*Citing puts the entry in the workspace*),
which wrote entries into the file the header named, or else into `references.json` at the workspace's
top, and added that file to the header.

The owner: *"these files should not be visible in the file list on the sidebar"*, and *"It seems safer
to have it in a .kuraa controlled location. What if the user wants to create a references.json file of
their own?"* Then: *"Do headers have to read bibliography: .kuraa/references.json? Couldn't that just
be a default that's passed to pandoc, leaving the headers for when users want to manage it
manually?"*, and *"flags are fine within my meaning of 'pandoc alone'."*

## Why

- **A file of one's own was not safe.** A `references.json` someone made at the top was where 0177's
  citing wrote, unasked, for any document whose header named no bibliography. Hiding the file by name
  in the sidebar would have hidden theirs too.
- **The workspace's records already live in `.kuraa`.** The codebook ([0082](0082-annotations.md)) moved
  there from the top for the same reason, "with its other settings and records, out of the documents'
  way", as its code says. The sidebar already leaves out `.kuraa/`, so no file needs hiding by name.
- **A header is the writer's.** A path into `.kuraa` in every citing document's header (`bibliography:
  ../.kuraa/references.json`) would be noise in the text people write. Pandoc takes bibliographies as
  flags as readily as from the header.

## What is decided

**One per workspace, at `.kuraa/references.json`** (`WORKSPACE_BIBLIOGRAPHY`, in the kernel, and from
`@kuraa/feature-kit/client` for features). Citing from a library writes there (CSL JSON, sorted by key,
one field to a line, keys never changing: as 0177), whatever the header names. No header is changed by
citing. A linked or copied Zotero note's document has no `bibliography:` either.

**Read with every document, before the header's.** Pandoc's `--bibliography` takes the place of the
header's list rather than adding to it, so a renderer is given the workspace's file first and then the
header's files, each as a flag. When two files hold the same key, the last one given wins, so the
header's file wins a key both hold. The host names the file to renderers in the render request
(`RenderRequest.bibliography`, host paths, only where the file is there), as it names resolved links
(0182):

- pandoc.wasm (0107) copies it in through the host's reader, as it copies what the header names;
- R (`@kuraa/engine-r`), for R Markdown and Markdown alike, passes the flags to pandoc, with the
  header's files resolved from the document's folder.

The editor reads it in the same order (the workspace's file, the header's own `references:`, then the
header's files), so `@` offers its entries, a citation shows as *Smith 2020*, and a key that no file
holds is marked, in every document.

**Pandoc alone still renders a document**, given the flag: `pandoc paper.md --citeproc
--bibliography .kuraa/references.json` (and the header's own, if it names any). Everything Kuraa
renders, exports or compiles has its citations resolved.

**A header's bibliographies are read and never written.** The API still writes into another CSL JSON
file when a request names one (`POST /api/references/cite { file }`), but the core never asks it to.

**Where it is said.** The Library says *Cited as @key in the workspace's bibliography* (another file
by its path); Settings › Components › Reference libraries says where what is cited goes.

**Not shown as a file.** The sidebar leaves out `.kuraa/`, and so does Go to file, which lists what the
sidebar does. Search leaves it out too (`searchable`): the bibliography, the codebook and the
workspace's settings are the app's, as a folder's `.kuraa-order` is, and Search finds what is written
in the documents, not in them.

### Workspaces that cited before this

> The move below is gone ([0311](0311-small-moves-out-of-the-core.md)): a top-level `references.json` stays where it
> is, named by the headers that name it.

A `references.json` at the top **that is Kuraa's** (it has entries, and each says the library it came
from: `custom.<source>` for a source this host has) is moved to `.kuraa/references.json` when the host
starts (after its peers, so the commit is signed), and again whenever a merge brings one back (cited on
a device on an older version). The headers that name it (from any folder: `../references.json`) no
longer do; the header's other bibliographies stay, as they were written. All of this is one commit:
*Move references.json into .kuraa, read with every document (0195)*. Where `.kuraa/references.json` is
there already, the entries are merged in. The same item under the same key is written once.

**What the path held before.** A workspace that chose a library under 0177's first step (0172) has, at
`.kuraa/references.json`, not a bibliography but that choice: `{ source, library, name, file }`, left
there when libraries became each person's own (0173). It is the same path read in an earlier format:
read as no bibliography yet (by the move, citing, the Library and the editor, and not given to Pandoc),
and replaced by the first write there, the move's commit or a citation's. Nothing is done to a
workspace for it apart from that write.

Left as it is:

- a `references.json` with any entry from no library: someone's own;
- one with a key that is another item's in `.kuraa/references.json`: a key once written never changes,
  so neither file can give way, and the host's log says so;
- one this device may not change, or may not write `.kuraa/references.json` beside;
- the header of a document this device may not change, which keeps naming a file that is gone (a
  render says so); its entries are read from the workspace's file all the same.

### Who may change it

The workspace's bibliography takes its permission as any path does: the nearest rule above it (0109),
the workspace's where `.kuraa/` has none. This is the codebook's case too. The sidebar has no way to
set a rule on `.kuraa/`, so in practice whoever may change the workspace may cite. A rule giving the
bibliography a permission of its own regardless of `.kuraa/` was considered and not made: every device
checks a commit's paths against the signed rules by name alone, so such an exception would have to
change the rules themselves, and devices on an older version would refuse the commits it allowed.

## Compatibility

A device on an older version cites into `references.json` at the top and names it in the header. A
device on this version moves it back into `.kuraa` once the merge brings it. Until then, both
bibliographies are read where both exist: the older device's document names the top file in its
header, and this version adds its own. A device on an older version does not read
`.kuraa/references.json`, so citations made on this version show as missing there, and render without
their entries, until it is updated. This is a compatibility break for workspaces shared across
versions: the next release takes a minor version.

## Left for later

- Saying in Document settings, for someone who renders by hand, the flag that gives Pandoc the
  workspace's bibliography, or offering to name it in the header. *Done in [1157](1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md).*
- A bibliography of its own for a folder or a book, should one workspace hold several projects that
  must not share keys.
