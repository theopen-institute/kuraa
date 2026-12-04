"""Compose the Kuraa app icon from the line drawing in drawing.png (decision 0141).

usage: python3 apps/tauri/icon/make-icon.py apps/tauri/icon/drawing.png <outdir>
Needs Pillow and numpy, and macOS (iconutil). Writes master-<weight>.png previews and
the app's icon files into <outdir>; copy the icon files into apps/tauri/src-tauri/icons, and
favicon.ico (the web client's, 0141) into apps/web/public.
Small sizes get heavier lines, so the drawing still reads at 16 and 32 pixels.
"""
import os
import subprocess
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageChops

src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
SS = 2
W = 1024 * SS
TILE = 824 * SS  # Apple's macOS grid: an 824 tile in a 1024 canvas
OFF = (W - TILE) // 2
FIT = 0.90  # the drawing's width within the tile
INK = (34, 34, 38)
PAPER = (250, 249, 246)


def squircle(size, n=5.0):
    y, x = np.mgrid[0:size, 0:size].astype(np.float64)
    c = (size - 1) / 2
    d = np.abs((x - c) / (size / 2)) ** n + np.abs((y - c) / (size / 2)) ** n
    a = np.clip((1 - d) * size / (2 * n) + 0.5, 0, 1)
    return Image.fromarray((a * 255).astype(np.uint8), "L")


def extend(a, rows, at_end):
    """Continue the strokes that leave the top or bottom edge, along their slope."""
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


tile_mask = Image.new("L", (W, W), 0)
tile_mask.paste(squircle(TILE), (OFF, OFF))

dark = 255 - np.asarray(Image.open(src).convert("L"), np.float64)
dark[dark < 12] = 0  # paper noise
n = dark.shape[0]
scale = FIT * TILE / n
pad = int(np.ceil((TILE / scale - n) / 2)) + 4
dark = extend(extend(dark, pad, False), pad, True)
base = Image.fromarray(np.clip(dark, 0, 255).astype(np.uint8))
base = base.resize((round(base.width * scale), round(base.height * scale)), Image.LANCZOS)


def render(weight, shadow=True):
    ink = base
    if weight > 0:
        k = max(3, int(round(weight * SS)) | 1)
        ink = ink.filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(SS * 0.6))
    a = np.clip(np.asarray(ink, np.float64) * 1.3, 0, 255).astype(np.uint8)
    ink_full = Image.new("L", (W, W), 0)
    ink_full.paste(Image.fromarray(a), ((W - ink.width) // 2, (W - ink.height) // 2))
    ink_full = ImageChops.multiply(ink_full, tile_mask)

    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    if shadow:
        sm = Image.new("L", (W, W), 0)
        sm.paste(tile_mask.point(lambda v: int(v * 0.28)), (0, 10 * SS))
        shade = Image.new("RGBA", (W, W), (0, 0, 0, 255))
        shade.putalpha(sm.filter(ImageFilter.GaussianBlur(14 * SS)))
        img = Image.alpha_composite(img, shade)
    paper = Image.new("RGBA", (W, W), PAPER + (255,))
    paper.putalpha(tile_mask)
    img = Image.alpha_composite(img, paper)
    inkl = Image.new("RGBA", (W, W), INK + (255,))
    inkl.putalpha(ink_full)
    return Image.alpha_composite(img, inkl).resize((1024, 1024), Image.LANCZOS)


# line weight (px at 1024) for each output size
WEIGHT = {1024: 4, 512: 5, 256: 8, 128: 12, 64: 18, 48: 20, 32: 22, 24: 24, 16: 26}
cache = {}


def at(size):
    w = WEIGHT[size]
    if w not in cache:
        cache[w] = render(w)
        cache[w].save(f"{outdir}/master-{w}.png")
    return cache[w].resize((size, size), Image.LANCZOS)


# Tauri's PNGs (tauri.conf.json bundle.icon) and the 512 icon.png
at(32).save(f"{outdir}/32x32.png")
at(64).save(f"{outdir}/64x64.png")
at(128).save(f"{outdir}/128x128.png")
at(256).save(f"{outdir}/128x128@2x.png")
at(512).save(f"{outdir}/icon.png")

# macOS: an iconset with each size drawn for itself, packed by iconutil
iconset = f"{outdir}/icon.iconset"
os.makedirs(iconset, exist_ok=True)
for pt in (16, 32, 128, 256, 512):
    at(pt).save(f"{iconset}/icon_{pt}x{pt}.png")
    at(pt * 2).save(f"{iconset}/icon_{pt}x{pt}@2x.png")
subprocess.run(["iconutil", "-c", "icns", iconset, "-o", f"{outdir}/icon.icns"], check=True)

# Windows: the same six sizes as before
ico_sizes = [16, 24, 32, 48, 64, 256]
imgs = [at(s) for s in ico_sizes]
imgs[-1].save(f"{outdir}/icon.ico", sizes=[(s, s) for s in ico_sizes], append_images=imgs[:-1])
# The web client's favicon (0141): the tile alone, without macOS's margin or the shadow, so it fills a browser's tab.
# The tile is 824 of the 1024 canvas, so each size takes the weight of the desktop icon a size up.
FAVICON = {16: 26, 32: 20, 48: 18}
fav = []
for size, w in FAVICON.items():
    tile = render(w, shadow=False).crop((OFF // SS, OFF // SS, (OFF + TILE) // SS, (OFF + TILE) // SS))
    fav.append(tile.resize((size, size), Image.LANCZOS))
fav[-1].save(f"{outdir}/favicon.ico", sizes=[(s, s) for s in FAVICON], append_images=fav[:-1])
print("ok", sorted(cache))
