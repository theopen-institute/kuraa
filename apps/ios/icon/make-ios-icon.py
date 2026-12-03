"""The iOS app's icon, from the same line drawing as the desktop's (decision 0141, apps/tauri/icon).

usage: python3 apps/ios/icon/make-ios-icon.py apps/tauri/icon/drawing.png apps/ios/icon/AppIcon-1024.png
Needs Pillow and numpy. iOS draws an app icon's corners itself and refuses one with transparency, so this is the
desktop icon's paper and ink full-bleed: a 1024 square, opaque, no tile and no shadow, the drawing at the same size
within it as on the desktop's tile, its strokes carried off the top and bottom edges as there.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
SS = 2
W = 1024 * SS
FIT = 0.74  # the drawing's width within the square: about as on the desktop (0.90 of an 824 tile in 1024)
INK = (34, 34, 38)
PAPER = (250, 249, 246)
WEIGHT = 8  # line weight in px at 1024: the desktop's at 256, as a home screen shows it at 120–180 px


def extend(a, rows, at_end):
    """Continue the strokes that leave the top or bottom edge, along their slope (as make-icon.py)."""
    edge = a[-1] if at_end else a[0]
    inner = a[-25] if at_end else a[24]
    best, dx = None, 0
    for s in range(-40, 41):
        e = np.abs(np.roll(inner, s) - edge).sum()
        if best is None or e < best:
            best, dx = e, s
    slope = dx / 24
    ext = np.stack([np.roll(edge, int(round(slope * (i + 1)))) for i in range(rows)])
    return np.vstack([a, ext]) if at_end else np.vstack([ext[::-1], a])


dark = 255 - np.asarray(Image.open(src).convert("L"), np.float64)
dark[dark < 12] = 0  # paper noise
n = dark.shape[0]
scale = FIT * W / n
pad = int(np.ceil((W / scale - n) / 2)) + 4
dark = extend(extend(dark, pad, False), pad, True)
ink = Image.fromarray(np.clip(dark, 0, 255).astype(np.uint8))
ink = ink.resize((round(ink.width * scale), round(ink.height * scale)), Image.LANCZOS)
k = max(3, int(round(WEIGHT * SS)) | 1)
ink = ink.filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(SS * 0.6))
a = np.clip(np.asarray(ink, np.float64) * 1.3, 0, 255).astype(np.uint8)
mask = Image.new("L", (W, W), 0)
mask.paste(Image.fromarray(a), ((W - ink.width) // 2, (W - ink.height) // 2))

img = Image.new("RGB", (W, W), PAPER)
img.paste(Image.new("RGB", (W, W), INK), (0, 0), mask)
img.resize((1024, 1024), Image.LANCZOS).save(out)
print("ok", out)
