---
status: done
area: interface
---
# 0438 · A set while it loads, and loading it sooner

> Asked by the owner (2026-12-06): *"When you open a large document set, and the documents are loading, you need a
> loading indicator or something. Right now it just shows a blank screen until they all load... Also, document sets
> are pretty slow to load. Is there a way to improve that performance?"*

**Status: decided by the owner's request; built.**

## What was there

A set's list (0142) drew its heading alone until the host had read every document: nothing said it was at work.
Timed on a copy of a workspace (a set of 552 documents, 751 commits, a *Modified* column as the owner's Issues set has,
in Chromium):

- **The first showing took 1.35 s**: 0.96 s of it the host's, most of that reading what every commit changed, for the
  history column (0166), then the page drawing the rows.
- **Each showing after took about 350 ms**, though the host's answer took 65 ms alone. The view being left asked for its
  whole set again as it went (navigation says a change when the open file changes, and the list asked again at every
  change it said), and that asking took the host's time from the one being opened. Opening one of the set's documents
  asked for it again too, and so did every save anywhere, each asking beside the last.
- **The host read and parsed each document's header and start every time**, one after another, unchanged or not
  (about 130 ms of the 552).

## What it is now

- **A line saying it is loading**: *Loading the documents…* with a small turning ring (still where motion is not wanted),
  shown when the host has not answered within 150 ms, so a quick list shows no flash. Where the first asking fails, why,
  in its place, with **Try again**.
- **Asked again only when the folder's files change**: the files directly in it, by path, not the open file. A
  document's own changes are said by the host as before.
- **One asking at a time**: those wanted while one is on its way (saves as someone types elsewhere) become one more,
  after it.
- **The history read before a set is opened**: as the page first asks which folders are sets, where any set shows a
  history column; what a set's opening needs of it waits for that reading rather than starting another.
- **Each document read once until its text changes** (or its type): its fields, title and start kept by path, in the
  workspace's memory while it is open; read sixteen at a time.
- On the page, the history column's moments are written by one formatter, and each choice column's values to offer are
  worked out once for the list, not twice for each cell.

Timed again as before: the list in about 100–130 ms each time (from about 350), and the first showing without the
history's second, once the page has been up for a moment. No contract, route or setting changed.

## Not done

- **Drawing only the rows in view** (a virtual list): drawing the 222 rows shown of the 552 took about 140 ms of the
  page's time, so it would save little at this size, and the list's columns are as wide as their widest value, which a
  list drawing only some rows cannot know. *Known limit.*
- **The history read only for the set's own documents**: libgit2 reads what each commit changed whole; asked once, kept. *Decided against: libgit2 reads each commit's changes whole, so it is asked once and kept.*
