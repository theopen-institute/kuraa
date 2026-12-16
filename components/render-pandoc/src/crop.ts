// Images cropped (0448) and turned (0449): `crop="10% 0% 25% 5%"` on an image (top, right,
// bottom, left, as percentages of its size as shown, as CSS writes an inset) shows only what is
// left, and `rotate=90` turns it clockwise a quarter at a time, the picture itself kept as it is
// in every format, so either can be undone there too. A turned image is cropped as it is shown,
// turned. Its width is what shows; with none, its own width (turned) less what is cut. pandoc
// knows neither, so its tree is changed before it writes the format, after the images are placed
// (layout.ts):
//
//   HTML, EPUB  the image in a frame of its own (inline styles): as tall as what shows (its
//               padding a share of its width, from the picture's own size), the picture as
//               shown inside it, larger by what is cut and moved by the top and left cut, the
//               picture itself turned about its middle;
//   PDF         Typst: a box clipping the picture (turned, `rotate` with its room made for
//               it), laid out from the column's width and the picture's size as Typst measures it;
//   Word        Word's own crop (`a:srcRect`) and turn (`a:xfrm rot`): the image marked by its
//               title, which pandoc writes into the drawing, and cropped and turned there after
//               (`cropWordImages`), its size made what shows.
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

/** A quarter turn clockwise, or several, in degrees. */
export type Turn = 0 | 90 | 180 | 270;

/** A picture's own size in pixels. */
export interface PixelSize {
  width: number;
  height: number;
}

const NO_CROP: Crop = { top: 0, right: 0, bottom: 0, left: 0 };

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

/** A turn as the attribute says it (as format-pandoc's `imageRotation` reads it): degrees clockwise in quarters, else 0. */
export function turnOf(value: string | null): Turn {
  if (!value || !/^-?\d+$/.test(value.trim())) return 0;
  const deg = Number(value.trim());
  return deg % 90 === 0 ? ((((deg % 360) + 360) % 360) as Turn) : 0;
}

/** A crop of the picture as shown, turned, as the same crop of the picture as it is: what Word's crop, made before its turn, takes. */
export function unturnedCrop(c: Crop, turn: Turn): Crop {
  if (turn === 90) return { left: c.top, top: c.right, right: c.bottom, bottom: c.left };
  if (turn === 180) return { left: c.right, top: c.bottom, right: c.left, bottom: c.top };
  if (turn === 270) return { left: c.bottom, top: c.left, right: c.top, bottom: c.right };
  return c;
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

/** HTML and EPUB: the image in a frame that shows what its crop leaves of it turned. */
function framed(attr: Attr, rest: unknown[], crop: Crop, turn: Turn, size: PixelSize): Node {
  const sideways = turn % 180 !== 0;
  const pw = sideways ? size.height : size.width;
  const ph = sideways ? size.width : size.height;
  const across = 1 - crop.left - crop.right;
  const down = 1 - crop.top - crop.bottom;
  const ratio = (pw * across) / (ph * down);
  const width = cssLength(kv(attr, 'width'));
  const height = cssLength(kv(attr, 'height'));
  const shown = width ?? (height ? `calc(${height} * ${num(ratio)})` : `${num(pw * across)}px`);
  const place = `position:absolute;display:block;width:${num(100 / across)}%;height:${num(100 / down)}%;left:${num((-100 * crop.left) / across)}%;top:${num((-100 * crop.top) / down)}%`;
  const picture = `position:absolute;max-width:none;left:50%;top:50%;width:${num(sideways ? (100 * ph) / pw : 100)}%;height:${num(sideways ? (100 * pw) / ph : 100)}%;transform:translate(-50%,-50%)${turn ? ` rotate(${turn}deg)` : ''}`;
  const image: Node = { t: 'Image', c: [[attr[0], attr[1], [...attr[2].filter(([k]) => !['width', 'height', 'crop', 'rotate', 'style'].includes(k)), ['style', picture]]], ...rest] };
  const turned: Node = { t: 'Span', c: [['', [], [['style', place]]], [image]] };
  const inner: Node = { t: 'Span', c: [['', [], [['style', `display:block;position:relative;padding-top:${num(100 / ratio)}%`]]], [turned]] };
  return { t: 'Span', c: [['', ['kuraa-crop'], [['style', `display:inline-block;vertical-align:bottom;overflow:hidden;width:${shown};max-width:100%`]]], [inner]] };
}

/** Typst: a box clipping the picture turned, as wide as the image says (a share of the column, a length, or its own less what is cut). */
function clipped(attr: Attr, alt: unknown, src: string, crop: Crop, turn: Turn): Node {
  const sideways = turn % 180 !== 0;
  const across = 1 - crop.left - crop.right;
  const down = 1 - crop.top - crop.bottom;
  const width = kv(attr, 'width');
  const height = kv(attr, 'height');
  const pct = width && /^(\d+(?:\.\d+)?)%$/.exec(width.trim());
  const file = typstString(src);
  const own = pct ? null : width ? typstLength(width) : null;
  const tall = !pct && !own && height ? typstLength(height) : null;
  // Its own width as shown (turned), or that of it as tall as the image says.
  const natural = tall
    ? `measure(image(${file}, ${sideways ? 'width' : 'height'}: ${tall} / ${num(down)})).${sideways ? 'height' : 'width'}`
    : `measure(image(${file})).${sideways ? 'height' : 'width'}`;
  const w = pct ? `size.width * ${num(Number(pct[1]) / 100)}` : own ?? `calc.min(size.width, ${natural} * ${num(across)})`;
  const description = words(alt);
  const alts = description ? `, alt: ${typstString(description)}` : '';
  // `iw` and `ih`: the picture as shown, turned. Sideways, its own height is `iw` and its own width `ih`.
  const lines = sideways
    ? [`  let ih = measure(image(${file}, height: iw)).width`, `  let pic = rotate(${turn}deg, reflow: true, image(${file}, width: ih, height: iw${alts}))`]
    : [`  let ih = measure(image(${file}, width: iw)).height`, turn
      ? `  let pic = rotate(${turn}deg, image(${file}, width: iw, height: ih${alts}))`
      : `  let pic = image(${file}, width: iw, height: ih${alts})`];
  const code = `#box(layout(size => context {\n`
    + `  let w = ${w}\n`
    + `  let iw = w / ${num(across)}\n`
    + `${lines.join('\n')}\n`
    + `  box(clip: true, width: w, height: ih * ${num(down)}, place(top + left, dx: -iw * ${num(crop.left)}, dy: -ih * ${num(crop.top)}, pic))\n`
    + `}))`;
  return { t: 'RawInline', c: ['typst', code] };
}

const MARK = 'kuraa-crop:';
/** srcRect's unit: a thousandth of a percent. */
const PART = 100_000;

/** Word: the crop (of the picture as shown), its turn and which of its sizes the image says (width, height, neither), written in its title for `cropWordImages`. */
function marked(attr: Attr, rest: [unknown, [string, string]], crop: Crop, turn: Turn): Node {
  const [alt, [src, title]] = rest;
  const sides = [crop.left, crop.top, crop.right, crop.bottom].map((s) => Math.round(s * PART));
  const said = kv(attr, 'width') !== null ? 'w' : kv(attr, 'height') !== null ? 'h' : 'n';
  return { t: 'Image', c: [[attr[0], attr[1], attr[2].filter(([k]) => k !== 'crop' && k !== 'rotate')], alt, [src, `${MARK}${sides.join(',')},${said},${turn}|${title}`]] };
}

/**
 * The tree's cropped and turned images written as the format can have them (changed in place).
 * `sizeOf` gives a picture's own size, which HTML and EPUB need; an image whose size cannot be
 * read is left whole and as it is. The number left so.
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
      const given = cropOf(kv(attr, 'crop'));
      const turn = turnOf(kv(attr, 'rotate'));
      if (!given && !turn) continue;
      const crop = given ?? NO_CROP;
      if (format === 'docx') v[i] = marked(attr, [alt, target], crop, turn);
      else if (format === 'pdf') v[i] = clipped(attr, alt, target[0], crop, turn);
      else {
        const size = await sizeOf(target[0]);
        if (size && size.width > 0 && size.height > 0) v[i] = framed(attr, [alt, target], crop, turn, size);
        else {
          attr[2] = attr[2].filter(([k]) => k !== 'crop' && k !== 'rotate');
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
 * cropped by Word's own crop and turned by its own turn, their titles as they were, and their
 * size what shows: as wide as pandoc made them when the image said its width, as tall when it
 * said its height, else their own size (turned) less what is cut. Word crops a picture before
 * it turns it, so the crop is turned back first; a picture turned sideways keeps its unturned
 * size (`a:ext`, `wp:extent`), and the room it takes in its line is made what shows by
 * `wp:effectExtent`, as Word itself writes it.
 */
export function cropWordImages(xml: string): string {
  if (!xml.includes(MARK)) return xml;
  return xml.replace(/<w:drawing>[\s\S]*?<\/w:drawing>/g, (drawing) => {
    const m = /title="kuraa-crop:(\d+),(\d+),(\d+),(\d+),([whn]),(0|90|180|270)\|([^"]*)"/.exec(drawing);
    if (!m) return drawing;
    const [l, t, r, b] = m.slice(1, 5).map((x) => Number(x) / PART) as [number, number, number, number];
    const turn = Number(m[6]) as Turn;
    const sideways = turn % 180 !== 0;
    const across = 1 - l - r;
    const down = 1 - t - b;
    let out = drawing.replace(m[0], `title="${m[7]}"`);
    const o = unturnedCrop({ left: l, top: t, right: r, bottom: b }, turn);
    if (l || t || r || b) {
      const at = (s: number) => Math.round(s * PART);
      out = out.replace(/<a:blip\b[^>]*?(?:\/>|>[\s\S]*?<\/a:blip>)/, (blip) => `${blip}<a:srcRect l="${at(o.left)}" t="${at(o.top)}" r="${at(o.right)}" b="${at(o.bottom)}" />`);
    }
    if (turn) out = out.replace(/<a:xfrm\b(?![^>]*\brot=)/, `<a:xfrm rot="${turn * 60000}"`);
    const ext = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(out);
    if (ext) {
      const cx = Number(ext[1]);
      const cy = Number(ext[2]);
      // What shows, height to width, and its width.
      const ratio = sideways ? (cx * down) / (cy * across) : (cy * down) / (cx * across);
      const w = m[5] === 'w' ? cx : m[5] === 'h' ? cy / ratio : (sideways ? cy : cx) * across;
      const h = w * ratio;
      const [sx, sy] = (sideways ? [h, w] : [w, h]).map(Math.round) as [number, number];
      out = out.replace(/<wp:extent cx="\d+" cy="\d+"/, `<wp:extent cx="${sx}" cy="${sy}"`)
        .replace(/<a:ext cx="\d+" cy="\d+"/, `<a:ext cx="${sx}" cy="${sy}"`);
      if (sideways) {
        const dx = Math.round((sy - sx) / 2);
        out = out.replace(/<wp:effectExtent\b[^>]*\/>/, `<wp:effectExtent b="${-dx}" l="${dx}" r="${dx}" t="${-dx}" />`);
      }
    }
    return out;
  });
}
