---
status: done
area: editor
---
# 0354 · One copy instead of several

> Follows [0353](0353-tabs-on-reka-ui.md): the second review of the core (3 December 2026), §5's "not a library, but
> one copy instead of several". What it listed, and where each now is.

**Status: built.** The owner: *"start working through the rest of this all, starting with tabs"*.

## Made one

- **Finding a quoted passage**: written four times over approx-string-match, by the Devices feature (a device's
  highlight in a source), reMarkable's (a source's words in a PDF), render-pandoc (a sent comment's words in a render)
  and engine-r (a comment's words for Word). Now the kernel's `findQuote`, beside `readable`, which they all read
  text by: exactly, the occurrence its prefix and suffix agree with best (the first, where neither is given); else,
  for a quote of 12 characters or more, approximately, at most one character in eight wrong, the fewest errors and
  then the nearest the start. The kernel names approx-string-match; the four, and the host (which named it from
  when the marks were its own), no longer do; render-pandoc names the kernel, as engine-r does.
  One small difference where two approximate matches were as good: render-pandoc's and engine-r's took the first
  approx-string-match listed, the Devices feature's the nearest the start; now every one takes the nearest the start.
- **The serial queue**: the host's `serialQueue` (serial.ts) is now the only one; the shown text's reading (one file at
  a time) and the kept drawings' writing (one at a time) had each written their own.
- **A pack's index** (`.idx`): read by quarantine.ts's `packIndex` (any length of id) and by housekeeping's
  `indexIds` (which refused an index of a version it does not know). Now `packIndex` does both, and `indexIds` reads
  the file and asks it.
- **The dividers' drag**: the sidebar's and a pane's divider followed the pointer on the window by the same dozen
  lines; now `followPointer` (client).

## Already one

- **The browser's copy of the signed-message builders**: one module since [0339](0339-signed-texts-built-once.md).
- **A credential, opened once, adopted from the store**: the Library's, Devices' and voices' share
  `PersonCredentials` and `CredentialKeeper` since [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md).

## Found on the way

The hub's list test (hub-list.test.ts) held a save at `renameOver`, which the save no longer calls itself since
[0338](0338-one-way-to-write-a-file-whole.md) (`writeAtomic` renames inside files.ts, out of a mock's reach): the hold
never came, and the test waited out its minute. It now holds the save at `writeAtomic`, once its list is written down.
