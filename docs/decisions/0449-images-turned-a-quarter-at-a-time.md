---
status: done
area: formats
---
# 0449 · Images turned a quarter at a time

> Asked by the owner (2026-12-06): *"add a rotate button to the image bar too"*, after 0448's crop.

**Status: decided by the owner's request; built.**

Adds to 0448 (images cropped) and 0130 (images sized and placed). Like the crop, the turn is written on the image and the
picture file is kept as it is, the way the owner chose for cropping.

## What it is

- **Rotate on the image's bar** turns it a quarter clockwise, one edit each time; four times round it is as it was.
- **Written on the image**: `rotate=90` (also 180 and 270), degrees clockwise; none at all when it is not turned. A turn
  that is not a whole quarter, or not a number, is read as none; a negative one turns anticlockwise, as written
  by hand (`rotate=-90` is 270).
- **Its width is what shows**: `width=25%` is the turned picture's width, so a wide picture turned a quarter stays as wide
  in the line and grows taller. With no width it shows at its own width turned (its height) less what is cut.
- **A turned image is cropped as it is shown**: the crop's top is the top of the picture as it is turned. Turning a
  cropped image turns its crop with it (what was cut from its left is then cut from its top), so the same part of the
  picture shows; crop mode shows all of the picture turned, and its size in pixels turned.
- **In the editor** a turned image is shaped as a cropped one is (0448's frame), with one more layer, the picture as
  shown, in which the picture itself is turned about its middle.
- **In every format** (`crop.ts`, which now does both):
  - **HTML, EPUB**: the same frame, the picture turned by a CSS transform in it.
  - **PDF**: Typst's `rotate`, its room made for it (`reflow`) when turned a quarter, in the box that clips it.
  - **Word**: Word's own turn (`a:xfrm rot`), so it can be turned back there. Word crops a picture before it turns it, so
    the crop is turned back to the picture's own sides for `a:srcRect`; a picture turned sideways keeps its unturned
    shape in the drawing, and the room it takes in its line is made what shows by `wp:effectExtent`, as Word writes it.
- Pandoc outside Kuraa ignores `rotate` and shows the picture unturned.

## Weighed

- **Turning the file itself** (writing the picture anew, or its EXIF orientation): what 0448 decided against for crops.
  A JPEG written again loses some of its quality each time, and EXIF orientation is removed on the way in (0108).
- **Any angle**: a picture at 10° needs a background in its corners and a larger box in every format, and is rarely what a
  writer wants. Quarter turns only; a free angle can come later, if wanted.
- **The crop in the picture's own sides** (as Word keeps it): simpler to turn, but a writer crops what they see, so the
  crop's top would be a side of the picture that is not at the top. The crop is kept as shown; only Word's is turned back.
- **Anticlockwise too**: three clicks of Rotate are one anticlockwise turn; a second button would crowd the bar.
