---
status: done
area: formats
---
# 0448 · Images cropped, the picture kept whole

> Asked by the owner (2026-12-06): *"Can we add image cropping to images embedded in documents?"*, and asked which kind:
> a crop that keeps the original picture, or a new, smaller image file. They chose the crop that keeps it.

**Status: decided by the owner; built.**

Adds to 0130 (images sized and placed): an image's crop is one more of its attributes, set from its bar.

## What it is

- **Written on the image, as its width is**: `![The coast](report.md.files/coast.jpg){width=60% crop="10% 0% 25% 5%"}`.
  The four values are what is cut from the top, right, bottom and left, as percentages of the picture's own size, in the
  order CSS writes an inset (one to four values, repeated as CSS repeats them; written as four, to a tenth of a percent at
  most). A crop that cuts nothing is no attribute at all. The picture file is never changed, so a crop can be changed or
  taken away at any time, by anyone, and costs the workspace's history nothing.
- **Its width is what shows.** `width=60%` is the cropped picture's width, as before cropping it was the picture's. With no
  width it shows at its own width less what is cut.
- **Cropped from its bar**: select an image, **Crop**. All of the picture shows (as wide as it showed, no wider than its
  own width), what is cut dimmed around a box with a handle on each edge and corner; drag them, or drag the box to move
  it, its size in pixels shown as it changes. **Done** or Enter keeps the crop (one edit, undone as one), **Cancel** or
  Esc leaves it as it was, **Reset** shows all of it again. Clicking away keeps the crop as it was dragged. At least 3% of
  the picture is always left showing. The image's size handles are put away while it is cropped.
- **Shown cropped in the editor** in a frame of the cropped picture's shape, the picture whole inside it and the rest
  hidden. Its shape needs the picture's own size, so an image shows whole until it has loaded.
- **Cropped in every format it renders to**, after it is placed (0130's `layout.ts`), by `crop.ts` in the renderer:
  - **HTML, EPUB**: the image in a frame of inline styles, as tall as what shows (its padding, a share of its width, from
    the picture's size, read by `image-size`) and the picture whole inside it. An image whose size cannot be read is
    shown whole, and the render says so.
  - **PDF**: Typst clips the picture in a box, laid out from the column's width and the picture's size as Typst measures it.
  - **Word**: Word's own crop (`a:srcRect`), so the picture is whole in the Word file too and can be uncropped there. pandoc
    knows no crop, so the image is marked by its title (which pandoc writes into the drawing), and the drawing is cropped
    and given the size of what shows after pandoc writes it; the title is put back.
- Pandoc itself, outside Kuraa, ignores `crop` and shows the picture whole: the file stays good Pandoc Markdown.
- **Found on the way**: since 0426 H5 renamed the editor's styles, an image's two size handles had lost their sides
  (their class still `image-handle-left`/`-right`, the styles' `format-pandoc-image-handle-…`), so both sat at its left
  edge. They are on their sides again.

## Weighed

- **A new, cropped image file** (the owner's other choice): the same in every format with no work for each, but cropping
  again starts from the cropped copy (or the history), and the workspace keeps both files. Not chosen.
- **The crop in pixels**: exact, but wrong once the picture is replaced by a larger or smaller copy of itself (0108's
  smaller sizes). Percentages hold.
- **CSS's `object-view-box`**: the shortest way to crop in a page, but Chromium's alone; the desktop app is WebKit, and
  EPUB readers are older engines still. A frame with padding works in all of them.
- **A fixed shape (square, 16:9) while cropping, with Shift**: left for later, if wanted.
