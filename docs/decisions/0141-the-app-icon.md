---
status: done
area: interface
---
# 0141 · The app icon

> Follows [0140](0140-the-tauri-app-is-the-desktop-app.md).

**Status: built.** The Tauri app carried the system's generic app icon (paper, pencil, ruler and
brush) as a placeholder. It now has an icon of its own, made from a line drawing by the owner.

## What it is

The drawing (`apps/tauri/icon/drawing.png`), dark ink on a light paper tile, on macOS's grid: an
824-pixel tile, its corners a continuous curve, in a 1024 canvas, with a soft shadow beneath. The
drawing fills 90% of the tile's width. Its strokes, which leave the drawing at the top and bottom,
are continued along their slope to the tile's edges, so they run off it.

The drawing's lines are fine, and would fade to nothing in a small icon, so each size is drawn for
itself: fine lines at 512 and 1024, heavier ones the smaller the icon, so the shape still reads at
16 pixels. `icon.icns` (built by `iconutil`) and `icon.ico` carry an image for each size, not one
image scaled.

`apps/tauri/icon/make-icon.py` makes every file in `src-tauri/icons` from the drawing (Python with
Pillow and numpy, on a Mac); the line weight for each size is in its `WEIGHT`.

## In a browser

The web client's tab shows the same tile, as `apps/web/public/favicon.ico` (16, 32 and 48 pixels, each drawn for
itself), made by `make-icon.py` with the desktop icons. It is the tile alone: no margin and no shadow, which in a tab
would only make the drawing smaller. An iPhone or iPad that keeps the page on its home screen takes
`apple-touch-icon.png`, the iOS app's icon (`apps/ios/icon/AppIcon-1024.png`) at 180 pixels, whose corners the system
rounds. A server gives both to anyone, before signing in, as it gives the sign-in page's own files.

## Not done

- Windows and Linux show the tile as macOS does, its margin included, rather than an icon drawn to
  their own grids. *Known limit.*
- No dark or tinted variant (macOS 26) is given; the system makes its own. *Known limit.*

## Considered

A calligraphic letterform found on Behance, licensed CC BY-ND 4.0: it may be shared only unchanged,
and an icon needs cropping, recolouring and heavier lines, so it was not used.
