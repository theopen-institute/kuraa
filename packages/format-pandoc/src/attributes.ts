// Pandoc's attributes as the file has them: `{#id .class key=value key="a b"}`
// after an image, a heading or a div's fence (a div's may be a bare word,
// `::: columns`, its one class). Read into their parts and written back, so one
// part can be changed (an image's width, a column's) and the rest kept as it was.

export interface PandocAttrs {
  id: string;
  classes: string[];
  /** Keys and values, in order. */
  kv: [string, string][];
}

const EMPTY = (): PandocAttrs => ({ id: '', classes: [], kv: [] });

/** The parts of attribute text: `{…}`, a div's bare word, or nothing. Anything it cannot read is left out. */
export function parseAttrs(raw: string): PandocAttrs {
  const out = EMPTY();
  const text = raw.trim();
  if (!text) return out;
  if (!text.startsWith('{')) {
    out.classes.push(text);
    return out;
  }
  const body = text.replace(/^\{/, '').replace(/\}$/, '');
  const re = /\s*(?:#([^\s{}.#=]+)|\.([^\s{}.#=]+)|([^\s{}"'=]+)=(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s{}"']*)))/y;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    if (m[1] !== undefined) out.id = m[1];
    else if (m[2] !== undefined) out.classes.push(m[2]);
    else if (m[3] !== undefined) {
      const quoted = m[4] ?? m[5];
      out.kv.push([m[3], quoted !== undefined ? quoted.replace(/\\(.)/g, '$1') : (m[6] ?? '')]);
    }
  }
  return out;
}

/** A value as written: bare when it can be, else quoted. */
function value(v: string): string {
  return /^[^\s{}"'\\]+$/.test(v) ? v : `"${v.replace(/(["\\])/g, '\\$1')}"`;
}

/** Attribute text for the parts: `{#id .class key=value}`, or '' for none. */
export function formatAttrs(a: PandocAttrs): string {
  const parts = [
    ...(a.id ? [`#${a.id}`] : []),
    ...a.classes.map((c) => `.${c}`),
    ...a.kv.map(([k, v]) => `${k}=${value(v)}`),
  ];
  return parts.length ? `{${parts.join(' ')}}` : '';
}

/** A div's attribute text: its one class as a bare word (`columns`), as Pandoc allows, else `{…}`. */
export function formatDivAttrs(a: PandocAttrs): string {
  return !a.id && !a.kv.length && a.classes.length === 1 ? a.classes[0]! : formatAttrs(a);
}

/** The value of a key, or null. */
export function attrValue(raw: string, key: string): string | null {
  return parseAttrs(raw).kv.find(([k]) => k === key)?.[1] ?? null;
}

/** Whether the attributes have a class. */
export function hasClass(raw: string, cls: string): boolean {
  return parseAttrs(raw).classes.includes(cls);
}

/** The attribute text with a key set (in its place, or last), or taken out (null). */
export function withAttr(raw: string, key: string, v: string | null, format = formatAttrs): string {
  const a = parseAttrs(raw);
  const i = a.kv.findIndex(([k]) => k === key);
  if (v === null) {
    if (i < 0) return raw;
    a.kv = a.kv.filter(([k]) => k !== key);
  } else if (i >= 0) a.kv[i] = [key, v];
  else a.kv.push([key, v]);
  return format(a);
}

/** A CSS length for a Pandoc width or height: a bare number is pixels, as Pandoc reads it; null for none it reads. */
export function cssLength(v: string | null): string | null {
  if (!v) return null;
  const m = /^(\d+(?:\.\d+)?|\.\d+)(%|px|cm|mm|in|inch|em|pt)?$/.exec(v.trim());
  if (!m) return null;
  const unit = m[2] === 'inch' ? 'in' : (m[2] ?? 'px');
  return `${m[1]}${unit}`;
}

/** A width as a share of the whole, 0–100, if it is a percentage. */
export function percentOf(v: string | null): number | null {
  const m = v ? /^(\d+(?:\.\d+)?)%$/.exec(v.trim()) : null;
  return m ? Number(m[1]) : null;
}

/** How an image alone in its paragraph is placed (Quarto's `fig-align`): left, right, or centred (none said). */
export type ImageAlign = 'left' | 'center' | 'right';

export function imageAlign(raw: string): ImageAlign {
  const v = attrValue(raw, 'fig-align');
  return v === 'left' || v === 'right' ? v : 'center';
}

/** The attribute text with the image placed so: centred, the default, is no attribute at all. */
export function withImageAlign(raw: string, align: ImageAlign): string {
  return withAttr(raw, 'fig-align', align === 'center' ? null : align);
}

/** What is cut from each side of an image, as shares (0–1) of its own width or height. */
export interface ImageCrop {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The least of an image left showing by a crop, as a share of its width or height. */
export const MIN_CROP_LEFT = 0.03;

/**
 * An image's crop (`crop="10% 0% 25% 5%"`: top, right, bottom, left, in percentages of
 * its size as shown, turned if it is (0449); as CSS writes an inset; one to four values, as CSS repeats them), or
 * null when it says none, none it can read, or one that would leave nothing showing.
 */
export function imageCrop(raw: string): ImageCrop | null {
  const v = attrValue(raw, 'crop');
  if (!v) return null;
  const parts = v.trim().split(/\s+/);
  if (parts.length > 4) return null;
  const shares: number[] = [];
  for (const p of parts) {
    const m = /^(\d+(?:\.\d+)?|\.\d+)(%?)$/.exec(p);
    if (!m || (!m[2] && Number(m[1]) !== 0)) return null;
    shares.push(Number(m[1]) / 100);
  }
  const [top, right = top, bottom = top, left = right] = shares as [number, ...number[]];
  const crop = { top, right, bottom, left };
  if (top + bottom > 0.99 || left + right > 0.99) return null;
  return top || right || bottom || left ? crop : null;
}

/** A crop as the attribute's value (tenths of a percent at most), or null for none. */
export function formatCrop(crop: ImageCrop | null): string | null {
  if (!crop) return null;
  const pct = (share: number) => `${Math.round(Math.max(0, share) * 1000) / 10}%`;
  const sides = [crop.top, crop.right, crop.bottom, crop.left].map(pct);
  return sides.every((s) => s === '0%') ? null : sides.join(' ');
}

/** The attribute text with the image cropped so, or its crop taken away (null, or nothing cut). */
export function withImageCrop(raw: string, crop: ImageCrop | null): string {
  return withAttr(raw, 'crop', formatCrop(crop));
}

/** How far an image is turned clockwise, in degrees: a quarter turn at a time. */
export type ImageRotation = 0 | 90 | 180 | 270;

/** An image's turn (`rotate=90`: degrees clockwise, in quarter turns; negative ones anticlockwise), or 0 for none it can read. */
export function imageRotation(raw: string): ImageRotation {
  const v = attrValue(raw, 'rotate');
  if (!v || !/^-?\d+$/.test(v.trim())) return 0;
  const deg = Number(v.trim());
  if (deg % 90 !== 0) return 0;
  return (((deg % 360) + 360) % 360) as ImageRotation;
}

/** The attribute text with the image turned so: none, unturned, is no attribute at all. */
export function withImageRotation(raw: string, turn: ImageRotation): string {
  return withAttr(raw, 'rotate', turn === 0 ? null : String(turn));
}

/** A crop of an image as shown, made the same crop of it turned a quarter clockwise: what was cut from its left now from its top. */
export function turnedCrop(crop: ImageCrop | null): ImageCrop | null {
  return crop && { top: crop.left, right: crop.top, bottom: crop.right, left: crop.bottom };
}

/**
 * An image's attributes with its description changed (its dialog): the words given are its
 * description, as text, and what the file had there (`altSource`, where a caption's citations,
 * math and emphasis are kept: 0136) goes with the old one. Unchanged, nothing changes.
 */
export function described(attrs: Record<string, unknown>, alt: string): Record<string, unknown> {
  return alt === attrs.alt ? attrs : { ...attrs, alt, altSource: '' };
}

/** Whole percentages for `n` columns that add up to 100, the first ones a point wider where they must be. */
export function evenWidths(n: number): number[] {
  const base = Math.floor(100 / n);
  return Array.from({ length: n }, (_, i) => base + (i < 100 - base * n ? 1 : 0));
}
