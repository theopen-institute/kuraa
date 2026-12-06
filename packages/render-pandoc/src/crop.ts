// Images cropped (0448): `crop="10% 0% 25% 5%"` on an image (top, right, bottom, left, as
// percentages of its own size, as CSS writes an inset) shows only what is left, the picture
// itself kept whole in every format, so a crop can be undone there too. Its width is what
// shows; with none, its own width less what is cut. pandoc knows no crop, so its tree is
// changed before it writes the format, after the images are placed (layout.ts):
//
//   HTML, EPUB  the image in a frame of its own (inline styles): as tall as what shows (its
//               padding a share of its width, from the picture's own size), the picture
//               whole inside it, larger by what is cut and moved by the top and left cut;
//   PDF         Typst: a box clipping the picture, laid out from the column's width and the
//               picture's size as Typst measures it;
//   Word        Word's own crop (`a:srcRect`): the image marked by its title, which pandoc
//               writes into the drawing, and cropped there after (`cropWordImages`), its
//               size made what shows.
import type { LayoutFormat } from './layout.js';

type Attr = [string, string[], [string, string][]];
type Node = { t: string; c?: unknown };

/** What is cut from each side, as shares (0–1) of the picture's width or height. */
export interface Crop {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** A picture's own size in pixels. */
export interface PixelSize {
  width: number;
  height: number;
}

const kv = (a: Attr, key: string) => a[2].find(([k]) => k === key)?.[1] ?? null;

/** A crop as the attribute says it (as format-pandoc's `imageCrop` reads it), or null for none, or none it can read. */
export function cropOf(value: string | null): Crop | null {
  if (!value) return null;
  const parts = value.trim().split(/\s+/);
  if (parts.length > 4) return null;
  const shares: number[] = [];
  for (const p of parts) {
    const m = /^(\d+(?:\.\d+)?|\.\d+)(%?)$/.exec(p);
    if (!m || (!m[2] && Number(m[1]) !== 0)) return null;
    shares.push(Number(m[1]) / 100);
  }
  const [top, right = top, bottom = top, left = right] = shares as [number, ...number[]];
  if (top + bottom > 0.99 || left + right > 0.99) return null;
  return top || right || bottom || left ? { top, right, bottom, left } : null;
}

/** A CSS length for a pandoc width or height (a bare number is pixels), or null for none it reads. */
function cssLength(v: string | null): string | null {
  const m = v ? /^(\d+(?:\.\d+)?|\.\d+)(%|px|cm|mm|in|inch|em|pt)?$/.exec(v.trim()) : null;
  return m ? `${m[1]}${m[2] === 'inch' ? 'in' : (m[2] ?? 'px')}` : null;
}

/** A number as CSS or Typst have it: a few places, no exponent. */
const num = (n: number) => String(Math.round(n * 10000) / 10000);

/** The words of some inlines, for an image's description. */
function words(inlines: unknown): string {
  if (!Array.isArray(inlines)) return '';
  return inlines.map((n: Node) => (n.t === 'Str' ? String(n.c) : n.t === 'Space' || n.t === 'SoftBreak' || n.t === 'LineBreak' ? ' ' : Array.isArray(n.c) ? words(n.c.at(-1)) : '')).join('');
}

const typstString = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** A Typst length for a pandoc width or height that is not a percentage (pixels at 96 to the inch, as pandoc has them). */
function typstLength(v: string): string | null {
  const m = /^(\d+(?:\.\d+)?|\.\d+)(px|cm|mm|in|inch|em|pt)?$/.exec(v.trim());
  if (!m) return null;
  const unit = m[2] ?? 'px';
  return unit === 'px' ? `${num(Number(m[1]) * 0.75)}pt` : `${m[1]}${unit === 'inch' ? 'in' : unit}`;
}

/** HTML and EPUB: the image in a frame that shows what its crop leaves. */
function framed(attr: Attr, rest: unknown[], crop: Crop, size: PixelSize): Node {
  const across = 1 - crop.left - crop.right;
  const down = 1 - crop.top - crop.bottom;
  const ratio = (size.width * across) / (size.height * down);
  const width = cssLength(kv(attr, 'width'));
  const height = cssLength(kv(attr, 'height'));
  const shown = width ?? (height ? `calc(${height} * ${num(ratio)})` : `${num(size.width * across)}px`);
  const picture = `position:absolute;max-width:none;width:${num(100 / across)}%;height:${num(100 / down)}%;left:${num((-100 * crop.left) / across)}%;top:${num((-100 * crop.top) / down)}%`;
  const image: Node = { t: 'Image', c: [[attr[0], attr[1], [...attr[2].filter(([k]) => !['width', 'height', 'crop', 'style'].includes(k)), ['style', picture]]], ...rest] };
  const inner: Node = { t: 'Span', c: [['', [], [['style', `display:block;position:relative;padding-top:${num(100 / ratio)}%`]]], [image]] };
  return { t: 'Span', c: [['', ['kuraa-crop'], [['style', `display:inline-block;vertical-align:bottom;overflow:hidden;width:${shown};max-width:100%`]]], [inner]] };
}

/** Typst: a box clipping the picture, as wide as the image says (a share of the column, a length, or its own less what is cut). */
function clipped(attr: Attr, alt: unknown, src: string, crop: Crop): Node {
  const across = 1 - crop.left - crop.right;
  const down = 1 - crop.top - crop.bottom;
  const width = kv(attr, 'width');
  const height = kv(attr, 'height');
  const pct = width && /^(\d+(?:\.\d+)?)%$/.exec(width.trim());
  const file = typstString(src);
  const own = pct ? null : width ? typstLength(width) : null;
  const tall = !pct && !own && height ? typstLength(height) : null;
  const w = pct
    ? `size.width * ${num(Number(pct[1]) / 100)}`
    : own ?? `calc.min(size.width, measure(image(${file}${tall ? `, height: ${tall} / ${num(down)}` : ''})).width * ${num(across)})`;
  const description = words(alt);
  const code = `#box(layout(size => context {\n`
    + `  let w = ${w}\n`
    + `  let iw = w / ${num(across)}\n`
    + `  let ih = measure(image(${file}, width: iw)).height\n`
    + `  box(clip: true, width: w, height: ih * ${num(down)}, place(top + left, dx: -iw * ${num(crop.left)}, dy: -ih * ${num(crop.top)}, image(${file}, width: iw, height: ih${description ? `, alt: ${typstString(description)}` : ''})))\n`
    + `}))`;
  return { t: 'RawInline', c: ['typst', code] };
}

const MARK = 'kuraa-crop:';
/** srcRect's unit: a thousandth of a percent. */
const PART = 100_000;

/** Word: the crop and which of its sizes the image says (width, height, neither), written in its title for `cropWordImages`. */
function marked(attr: Attr, rest: [unknown, [string, string]], crop: Crop): Node {
  const [alt, [src, title]] = rest;
  const sides = [crop.left, crop.top, crop.right, crop.bottom].map((s) => Math.round(s * PART));
  const said = kv(attr, 'width') !== null ? 'w' : kv(attr, 'height') !== null ? 'h' : 'n';
  return { t: 'Image', c: [[attr[0], attr[1], attr[2].filter(([k]) => k !== 'crop')], alt, [src, `${MARK}${sides.join(',')},${said}|${title}`]] };
}

/**
 * The tree's cropped images written as the format can have them (changed in place). `sizeOf`
 * gives a picture's own size, which HTML and EPUB need; an image whose size cannot be read is
 * left whole. The number left whole.
 */
export async function cropImages(tree: unknown, format: LayoutFormat, sizeOf: (src: string) => Promise<PixelSize | null>): Promise<number> {
  let whole = 0;
  const visit = async (v: unknown): Promise<void> => {
    if (!v || typeof v !== 'object') return;
    if (!Array.isArray(v)) {
      for (const x of Object.values(v)) await visit(x);
      return;
    }
    for (let i = 0; i < v.length; i++) {
      const n = v[i] as Node;
      if (n?.t !== 'Image' || !Array.isArray(n.c)) {
        await visit(n);
        continue;
      }
      const [attr, alt, target] = n.c as [Attr, unknown, [string, string]];
      const crop = cropOf(kv(attr, 'crop'));
      if (!crop) continue;
      if (format === 'docx') v[i] = marked(attr, [alt, target], crop);
      else if (format === 'pdf') v[i] = clipped(attr, alt, target[0], crop);
      else {
        const size = await sizeOf(target[0]);
        if (size && size.width > 0 && size.height > 0) v[i] = framed(attr, [alt, target], crop, size);
        else {
          attr[2] = attr[2].filter(([k]) => k !== 'crop');
          whole++;
        }
      }
    }
  };
  await visit(tree);
  return whole;
}

/**
 * A part of a Word file (its body, notes, comments) with the images marked by `cropImages`
 * cropped by Word's own crop, their titles as they were, and their size what shows: as wide as
 * pandoc made them when the image said its width, as tall when it said its height, else their
 * own size less what is cut.
 */
export function cropWordImages(xml: string): string {
  if (!xml.includes(MARK)) return xml;
  return xml.replace(/<w:drawing>[\s\S]*?<\/w:drawing>/g, (drawing) => {
    const m = /title="kuraa-crop:(\d+),(\d+),(\d+),(\d+),([whn])\|([^"]*)"/.exec(drawing);
    if (!m) return drawing;
    const [l, t, r, b] = m.slice(1, 5).map(Number) as [number, number, number, number];
    const across = 1 - (l + r) / PART;
    const down = 1 - (t + b) / PART;
    const ext = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(drawing);
    let out = drawing.replace(m[0], `title="${m[6]}"`)
      .replace(/<a:blip\b[^>]*?(?:\/>|>[\s\S]*?<\/a:blip>)/, (blip) => `${blip}<a:srcRect l="${l}" t="${t}" r="${r}" b="${b}" />`);
    if (ext) {
      const cx = Number(ext[1]);
      const cy = Number(ext[2]);
      const [nx, ny] = m[5] === 'w' ? [cx, cy * (down / across)] : m[5] === 'h' ? [cx * (across / down), cy] : [cx * across, cy * down];
      out = out.split(`cx="${cx}" cy="${cy}"`).join(`cx="${Math.round(nx)}" cy="${Math.round(ny)}"`);
    }
    return out;
  });
}
