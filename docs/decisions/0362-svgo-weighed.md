---
status: withdrawn
area: formats
---
# 0362 · svgo, weighed

> Follows the second review of the core (3 December 2026, kept outside the repository): its row on SVG cleaning, *"svgo
> in place of images.ts:500–591, about 90 lines; only once images move to a component that carries its weight"*, low
> confidence. Concerns [0108](0108-images-in-git.md)'s cleaning of an image's details as it is added.

**Status: weighed, not taken.** The owner: *"finish everything that's left"*.

## What was weighed

The kernel's `cleanImage` takes out of an SVG what says more than the drawing: comments, `<metadata>` (its XMP read
for what it said: an author, a place, the software), and the drawing software's own elements and attributes
(Inkscape's, which name the files it was saved and exported as; Illustrator's private copy of the whole drawing). It
runs twice: in the page, before an image is sent (to say what will be taken out), and in the host, as it is written.

svgo 4.1 does the same taking-out with three of its plugins (`removeComments`, `removeMetadata`, `removeEditorsNSData`),
and much more besides, as its purpose is to make an SVG smaller.

## Why not

- **Its weight, where it would run.** Its browser build is 805 KB (195 KB compressed), in the page's first bundle or
  loaded as an image is dropped, against the ~90 lines it would replace; with css-tree, csso and four other packages in
  the host. Images are not a component that could carry it on its own (the review's condition): cleaning is the
  kernel's, as both sides need it the same.
- **It writes the drawing anew.** svgo parses the SVG and writes it out again, its spacing, quotes and entities its own;
  the kernel's cleaning keeps everything it does not take out as it was written, so an SVG kept in git (0108) differs
  from the file added only where something was taken out.
- **It does not say what it took out.** The page says what was removed from an image (its kinds of detail: the
  software, a description, an author, a place …), from what the cleaning found; svgo's plugins drop it without a word,
  so the XMP would still have to be read here.

Looked at again if images become a component of their own, or if SVGs are to be made smaller as well as cleaned.
