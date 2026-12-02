"""Draw Kuraa's menu bar icon from the line drawing in drawing.png (decision 0244).

usage: python3 apps/tauri/icon/make-tray-icon.py apps/tauri/icon/drawing.png <outdir>
Needs Pillow and numpy. Writes tray.png into <outdir>; copy it into apps/tauri/src-tauri/icons.

The drawing alone, without the app icon's tile: black on transparent, a template image that macOS
colours for the menu bar (light, dark, highlighted). The menu bar shows it 18 points high, so it is
drawn 54 pixels high (sharp at 3x) with lines as heavy as the app icon's at 16 pixels, so it reads.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
SIZE = 54
SS = 8  # drawn this many times larger, then reduced
WEIGHT = 18  # line weight, in pixels of the 1024 drawing (make-icon.py has 26 for 16 pixels, on a tile)

dark = 255 - np.asarray(Image.open(src).convert("L"), np.float64)
dark[dark < 12] = 0  # paper noise
ink = Image.fromarray(np.clip(dark * 1.3, 0, 255).astype(np.uint8))
k = WEIGHT | 1
ink = ink.filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(2))

# Its ink alone, fitted into a square, a little in from the edges.
box = ink.point(lambda v: 255 if v > 40 else 0).getbbox()
ink = ink.crop(box)
side = SIZE * SS
fit = int(side * 0.94)
scale = fit / max(ink.width, ink.height)
ink = ink.resize((max(1, round(ink.width * scale)), max(1, round(ink.height * scale))), Image.LANCZOS)
alpha = Image.new("L", (side, side), 0)
alpha.paste(ink, ((side - ink.width) // 2, (side - ink.height) // 2))
alpha = alpha.point(lambda v: min(255, int(v * 1.4)))

icon = Image.new("RGBA", (side, side), (0, 0, 0, 255))
icon.putalpha(alpha)
icon.resize((SIZE, SIZE), Image.LANCZOS).save(f"{outdir}/tray.png", optimize=True)
print("ok")
