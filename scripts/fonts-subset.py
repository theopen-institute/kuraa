# The faces Kuraa bundles (decision 0274), cut into WOFF2 files by script: run by scripts/fonts.mjs, in an
# environment of its own with fontTools and Brotli at the versions it pins. Not run by a build.
#
#   python fonts-subset.py <font.ttf> <out dir> <basename>
#
# Writes <basename>-<part>.woff2 for each part of the font below that it has letters for, and prints, as JSON, each
# part's file and the code points it covers ([[first, last], …]), for its @font-face's unicode-range. Glyphs are not
# changed: a part keeps the font's outlines and the OpenType features below, and drops Iosevka's alternate letterforms
# (its character variants and stylistic sets), which Kuraa never turns on and which are four fifths of each file.
import json
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

# Combining marks go in every part, so a letter and its accent are drawn by one file.
MARKS = [(0x0300, 0x036F)]

# Parts by script, as a browser fetches them: only those whose letters a page shows. What the font has beyond them is
# its last part, `rest` (symbols, box drawing, Armenian…).
PARTS = [
    ('latin', [(0x0000, 0x00FF), (0x0131, 0x0131), (0x0152, 0x0153), (0x02BB, 0x02BC), (0x02C6, 0x02C6), (0x02DA, 0x02DA),
               (0x02DC, 0x02DC), (0x2000, 0x206F), (0x20AC, 0x20AC), (0x2122, 0x2122), (0x2190, 0x2193), (0x2212, 0x2212),
               (0x2215, 0x2215), (0xFEFF, 0xFEFF), (0xFFFD, 0xFFFD)]),
    ('latin-ext', [(0x0100, 0x02FF), (0x1D00, 0x1DBF), (0x1E00, 0x1EFF), (0x2070, 0x209F), (0x20A0, 0x20CF), (0x2100, 0x214F),
                   (0x2C60, 0x2C7F), (0xA720, 0xA7FF), (0xAB30, 0xAB6F)]),
    ('greek', [(0x0370, 0x03FF), (0x1F00, 0x1FFF)]),
    ('cyrillic', [(0x0400, 0x052F), (0x1C80, 0x1C8F), (0x2DE0, 0x2DFF), (0xA640, 0xA69F)]),
]

# The OpenType features kept: those text needs to be drawn right (marks, local forms) and those Kuraa may turn on
# (figures, fractions, slashed zero). Not `calt` or `dlig`: the letters stay as typed, joined into nothing (0080).
FEATURES = ['ccmp', 'locl', 'mark', 'mkmk', 'kern', 'onum', 'lnum', 'pnum', 'tnum', 'frac', 'numr', 'dnom', 'sups',
            'subs', 'ordn', 'zero', 'case']


def ranges_of(points):
    """Code points as [[first, last], …], in order."""
    out = []
    for p in sorted(points):
        if out and out[-1][1] == p - 1:
            out[-1][1] = p
        else:
            out.append([p, p])
    return out


def cut(source, points, out_path):
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = FEATURES
    opts.name_IDs = ['*']
    opts.name_languages = ['*']
    opts.notdef_outline = True
    opts.glyph_names = False
    subsetter = subset.Subsetter(opts)
    subsetter.populate(unicodes=sorted(points))
    font = TTFont(source)
    subsetter.subset(font)
    # Written as WOFF2: the subsetter keeps the flavour of the font it read, a TTF's being none.
    font.flavor = 'woff2'
    font.save(out_path)


def main():
    source, out_dir, basename = sys.argv[1:4]
    has = set(TTFont(source).getBestCmap())
    marks = {p for a, b in MARKS for p in range(a, b + 1)} & has
    taken = set()
    parts = []
    for name, spans in PARTS:
        points = {p for a, b in spans for p in range(a, b + 1)} & has
        taken |= points
        parts.append((name, points | marks))
    parts.append(('rest', (has - taken - marks) | marks))
    written = []
    for name, points in parts:
        if not points - marks:
            continue
        file = f'{basename}-{name}.woff2'
        cut(source, points, os.path.join(out_dir, file))
        written.append({'part': name, 'file': file, 'ranges': ranges_of(points), 'bytes': os.path.getsize(os.path.join(out_dir, file))})
    json.dump(written, sys.stdout)


main()
