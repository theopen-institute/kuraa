// HEIC and AVIF photos cleaned (0974): one container, HEIF (ISO/IEC 23008-12, on the ISO base media file format of
// 14496-12), whose details beyond the picture are items of their own: Exif and XMP, and whatever else describes an
// item (an `iref` of type `cdsc`), found through `meta` › `iinf`/`infe` and `iloc`. Each is blanked where it lies, its
// bytes written over and nothing moved or resized, so that no offset in the file changes and the picture, whose bytes
// are not touched, cannot be damaged: Exif as an Exif block saying nothing (an empty TIFF directory), XMP as an empty
// packet padded with spaces, as XMP pads itself, so that a reader that reads them finds them well formed; anything else
// with zeros. Boxes that say only such things (a `uuid` box, the properties naming a description or the times a
// picture was made, a sequence's `udta` and `meta`, free space where old details may linger) are made free space of
// the same size, zeroed. The picture, its colour, its size and its rotation (HEIF's `irot`, not Exif's orientation,
// which a reader does not apply to it) are kept, and the thumbnail beside it, a picture of the same picture.
//
// Only what is read with certainty is cleaned: a box that runs past its container, an `iloc` of a version or sizes
// this does not know, an item kept in another file or built from other items' bytes (construction method 2), an extent
// of no stated length, a detail whose bytes are not wholly in the file's `mdat` or `idat`, or that share bytes with the
// picture, a box at the top or in `meta` this does not know: the file is not cleaned (null), and so not kept (0108).
//
// No library was found that does this in JavaScript without native code (readers such as exifr only read; the
// strippers are JPEG's, or native: libheif, sharp, ExifTool): this is small, written for this, and tested on files a
// Mac's ImageIO made (test/heif.test.ts).
import type { ImageDetail } from '@kuraa-writer/format-kit';

/** The two kinds of HEIF photo it cleans. */
export type HeifKind = 'heic' | 'avif';

/** What reading a detail's bytes tells of it (clean.ts's readers of Exif and XMP), into `removed`. */
export interface HeifReaders {
  exif(tiff: Uint8Array, removed: Set<ImageDetail>): void;
  xmp(text: string, removed: Set<ImageDetail>): void;
}

const AVIF_BRANDS = new Set(['avif', 'avis', 'avio']);
const HEIC_BRANDS = new Set(['mif1', 'msf1', 'mif2', 'heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs', 'heif']);

const ascii = (b: Uint8Array, at: number, n: number) => {
  let s = '';
  for (let i = at; i < at + n && i < b.length; i++) s += String.fromCharCode(b[i]!);
  return s;
};
const u16 = (b: Uint8Array, i: number) => (b[i]! << 8) | b[i + 1]!;
const u32 = (b: Uint8Array, i: number) => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;

/** The kind of HEIF photo the bytes are, by the brands of their `ftyp`, or null. */
export function heifKind(b: Uint8Array): HeifKind | null {
  if (b.length < 16 || ascii(b, 4, 4) !== 'ftyp') return null;
  const size = u32(b, 0);
  if (size < 16 || size > b.length) return null;
  const brands = [ascii(b, 8, 4)];
  for (let at = 16; at + 4 <= size; at += 4) brands.push(ascii(b, at, 4));
  if (brands.some((x) => AVIF_BRANDS.has(x))) return 'avif';
  if (brands.some((x) => HEIC_BRANDS.has(x))) return 'heic';
  return null;
}

/** Not read with certainty: the file is not cleaned. */
class Unsure extends Error {}
function unsure(why: string): never {
  throw new Unsure(why);
}

interface Box {
  type: string;
  /** Where the box starts, where its contents start (after its header, a full box's version and flags not counted), and where it ends. */
  start: number;
  body: number;
  end: number;
}

/** The boxes from `from` to `to`, each within it; one of size 0 runs to `to`, only where `last` allows it (the top). */
function boxesIn(b: Uint8Array, from: number, to: number, last = false): Box[] {
  const out: Box[] = [];
  let at = from;
  while (at < to) {
    if (at + 8 > to) unsure('a box cut short');
    let size = u32(b, at);
    const type = ascii(b, at + 4, 4);
    let body = at + 8;
    if (size === 1) {
      if (at + 16 > to) unsure('a box cut short');
      const high = u32(b, at + 8);
      if (high > 0x1fffff) unsure('a box too large');
      size = high * 2 ** 32 + u32(b, at + 12);
      body = at + 16;
    } else if (size === 0) {
      if (!last) unsure('a box of no size inside another');
      size = to - at;
    }
    if (type === 'uuid') body += 16;
    const end = at + size;
    if (size < body - at || end > to) unsure(`${type} runs past what holds it`);
    out.push({ type, start: at, body, end });
    at = end;
  }
  return out;
}

interface Item {
  id: number;
  type: string;
  contentType: string;
}

/** `iinf`'s items: each `infe`, of any version (0 and 1: no type, a content type; 2 and 3: a type, `mime`'s a content type). */
function itemsOf(b: Uint8Array, iinf: Box): Item[] {
  const version = b[iinf.body]!;
  const first = iinf.body + 4 + (version === 0 ? 2 : 4);
  if (first > iinf.end) unsure('iinf cut short');
  const items: Item[] = [];
  const text = (at: number, end: number): [string, number] => {
    let i = at;
    while (i < end && b[i] !== 0) i++;
    return [new TextDecoder().decode(b.subarray(at, i)), Math.min(i + 1, end)];
  };
  for (const infe of boxesIn(b, first, iinf.end)) {
    if (infe.type !== 'infe') continue;
    const v = b[infe.body]!;
    let at = infe.body + 4;
    if (v <= 1) {
      const id = u16(b, at);
      at += 4;
      const [, afterName] = text(at, infe.end);
      const [contentType] = text(afterName, infe.end);
      items.push({ id, type: 'mime', contentType });
      continue;
    }
    if (v > 3) unsure('an infe of a version not known');
    const id = v === 2 ? u16(b, at) : u32(b, at);
    at += (v === 2 ? 2 : 4) + 2;
    if (at + 4 > infe.end) unsure('an infe cut short');
    const type = ascii(b, at, 4);
    at += 4;
    const [, afterName] = text(at, infe.end);
    items.push({ id, type, contentType: type === 'mime' ? text(afterName, infe.end)[0] : '' });
  }
  return items;
}

interface Located {
  method: number;
  extents: { offset: number; length: number }[];
}

/**
 * The most extents a file's items may have in all, and how deep a sequence's boxes may hold one another: past either
 * the file is not read (a file made to, with sizes of no bytes or boxes inside boxes, would otherwise take the host's
 * memory or time). A photo of many tiles has a few thousand extents; a sequence's boxes are four or five deep.
 */
const MOST_EXTENTS = 100_000;
const DEEPEST = 12;

/** `iloc`'s places, versions 0 to 2: each item's construction method and extents (their offsets made whole with its base). */
function placesOf(b: Uint8Array, iloc: Box): Map<number, Located> {
  const version = b[iloc.body]!;
  if (version > 2) unsure('an iloc of a version not known');
  let at = iloc.body + 4;
  const sizes = (x: number) => [x >> 4, x & 0x0f] as const;
  const [offsetSize, lengthSize] = sizes(b[at]!);
  const [baseSize, indexSize] = sizes(b[at + 1]!);
  at += 2;
  for (const s of [offsetSize, lengthSize, baseSize, ...(version > 0 ? [indexSize] : [])]) if (s !== 0 && s !== 4 && s !== 8) unsure('an iloc size not known');
  const read = (n: number): number => {
    if (at + n > iloc.end) unsure('iloc cut short');
    let v = 0;
    if (n === 8) {
      const high = u32(b, at);
      if (high > 0x1fffff) unsure('an offset too large');
      v = high * 2 ** 32 + u32(b, at + 4);
    } else if (n === 4) v = u32(b, at);
    else if (n === 2) v = u16(b, at);
    at += n;
    return v;
  };
  const count = read(version < 2 ? 2 : 4);
  const out = new Map<number, Located>();
  let all = 0;
  for (let k = 0; k < count; k++) {
    const id = read(version < 2 ? 2 : 4);
    const method = version > 0 ? read(2) & 0x0f : 0;
    const dataRef = read(2);
    const base = read(baseSize);
    const n = read(2);
    if ((all += n) > MOST_EXTENTS) unsure('more extents than a photo has');
    const extents: Located['extents'] = [];
    for (let e = 0; e < n; e++) {
      if (version > 0) read(indexSize);
      const offset = read(offsetSize);
      const length = read(lengthSize);
      extents.push({ offset: base + offset, length });
    }
    // Kept in another file: not this file's to clean.
    if (dataRef !== 0) unsure('an item kept in another file');
    if (out.has(id)) unsure('an item placed twice');
    out.set(id, { method, extents });
  }
  return out;
}

/** `iref`'s references: of a type, from an item, to items. */
function referencesOf(b: Uint8Array, iref: Box): { type: string; from: number; to: number[] }[] {
  const wide = b[iref.body]! === 1;
  if (b[iref.body]! > 1) unsure('an iref of a version not known');
  const id = (at: number) => (wide ? u32(b, at) : u16(b, at));
  const w = wide ? 4 : 2;
  return boxesIn(b, iref.body + 4, iref.end).map((r) => {
    if (r.body + w + 2 > r.end) unsure('a reference cut short');
    const from = id(r.body);
    const n = u16(b, r.body + w);
    if (r.body + w + 2 + n * w > r.end) unsure('a reference cut short');
    return { type: r.type, from, to: Array.from({ length: n }, (_, k) => id(r.body + w + 2 + k * w)) };
  });
}

/** The byte ranges of an item, in the file: within the `mdat`s (method 0) or `idat` (method 1); none other is read. */
function rangesOf(place: Located, idat: Box | undefined, mdats: Box[], o: { open: boolean }): [number, number][] {
  return place.extents.map(({ offset, length }) => {
    if (place.method === 0) {
      const within = mdats.find((m) => offset >= m.body && offset < m.end);
      if (!within) unsure('an item outside the file’s mdat');
      const end = length === 0 ? (o.open ? within.end : unsure('an extent of no stated length')) : offset + length;
      if (end > within.end) unsure('an item running past its mdat');
      return [offset, end];
    }
    if (place.method === 1) {
      if (!idat) unsure('an item in an idat there is not');
      const start = idat.body + offset;
      const end = length === 0 ? (o.open ? idat.end : unsure('an extent of no stated length')) : start + length;
      if (end > idat.end) unsure('an item running past its idat');
      return [start, end];
    }
    return unsure('an item made of other items’ bytes');
  });
}

/** An Exif block saying nothing: no offset to its TIFF header, which is big-endian with one empty directory and no next. */
const EMPTY_EXIF = new Uint8Array([0, 0, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0]);
const XMP_HEAD = '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"/>';
const XMP_TAIL = '<?xpacket end="w"?>';

/** What a detail of this kind and length is blanked to. */
function blankOf(kind: 'exif' | 'xmp' | 'other', length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (kind === 'exif' && length >= EMPTY_EXIF.length) out.set(EMPTY_EXIF);
  if (kind === 'xmp') {
    const head = new TextEncoder().encode(XMP_HEAD);
    const tail = new TextEncoder().encode(XMP_TAIL);
    out.fill(0x20);
    if (length >= head.length + tail.length) {
      out.set(head);
      out.set(tail, length - tail.length);
    }
  }
  return out;
}

const XMP_TYPES = new Set(['application/rdf+xml', 'application/xmp+xml', 'text/xml', 'application/xml']);

/** A property naming what is not the picture (a description, its alternative text, when it was made or changed). */
const PROPERTY_DETAIL: Record<string, ImageDetail> = { udes: 'description', altt: 'description', crtt: 'date', mdft: 'date', uuid: 'other' };
/** In `meta`, what this knows; anything else and it is not sure. Of these, `xml `, `bxml` and `uuid` say only details. */
const META_KNOWN = new Set(['hdlr', 'pitm', 'iloc', 'iinf', 'iref', 'iprp', 'idat', 'dinf', 'grpl', 'ipro', 'free', 'skip', 'xml ', 'bxml', 'uuid']);
/** In a sequence's `moov`, the boxes that hold others, looked into for `udta` and `meta`. */
const MOOV_HOLDS = new Set(['trak', 'mdia', 'minf', 'edts', 'mvex']);

/**
 * A HEIF photo (HEIC, AVIF) with its details blanked, the same size and every offset the same; null where it is not
 * read with certainty. What was there is said in `removed`.
 */
export function cleanHeif(given: Uint8Array, removed: Set<ImageDetail>, read: HeifReaders): Uint8Array<ArrayBuffer> | null {
  if (!heifKind(given)) return null;
  const b = new Uint8Array(given);
  try {
    blankAll(b, removed, read);
  } catch (e) {
    if (e instanceof Unsure) return null;
    throw e;
  }
  return b;
}

/** A box made free space of its size, zeroed (its header's size kept): what it said noted where it said anything. */
function freed(b: Uint8Array, box: Box, detail: ImageDetail, removed: Set<ImageDetail>): void {
  const head = box.body - box.start - (box.type === 'uuid' ? 16 : 0);
  if (b.subarray(box.start + head, box.end).some((x) => x !== 0)) removed.add(detail);
  b.set([0x66, 0x72, 0x65, 0x65], box.start + 4);
  b.fill(0, box.start + head, box.end);
}

function blankAll(b: Uint8Array, removed: Set<ImageDetail>, read: HeifReaders): void {
  const top = boxesIn(b, 0, b.length, true);
  if (top[0]?.type !== 'ftyp') unsure('no ftyp first');
  const metas = top.filter((x) => x.type === 'meta');
  if (metas.length !== 1) unsure('not one meta');
  const mdats = top.filter((x) => x.type === 'mdat');
  for (const box of top) {
    if (box.type === 'ftyp' || box.type === 'meta' || box.type === 'mdat') continue;
    if (box.type === 'free' || box.type === 'skip' || box.type === 'uuid') freed(b, box, 'other', removed);
    else if (box.type === 'moov') blankMoov(b, box, removed);
    else unsure(`a box not known at the top: ${box.type}`);
  }

  const meta = metas[0]!;
  if (b[meta.body] !== 0) unsure('a meta of a version not known');
  const inMeta = boxesIn(b, meta.body + 4, meta.end);
  const one = (type: string) => {
    const found = inMeta.filter((x) => x.type === type);
    if (found.length > 1) unsure(`${type} twice`);
    return found[0];
  };
  const hdlr = one('hdlr');
  if (!hdlr || ascii(b, hdlr.body + 8, 4) !== 'pict') unsure('not a picture’s meta');
  for (const box of inMeta) {
    if (!META_KNOWN.has(box.type)) unsure(`a box not known in meta: ${box.type}`);
    if (box.type === 'xml ' || box.type === 'bxml' || box.type === 'uuid' || box.type === 'free' || box.type === 'skip') freed(b, box, 'other', removed);
  }
  // A property that names a detail (its index in `ipma` kept, as free space): 0974.
  const iprp = one('iprp');
  if (iprp) {
    for (const ipco of boxesIn(b, iprp.body, iprp.end).filter((x) => x.type === 'ipco')) {
      for (const property of boxesIn(b, ipco.body, ipco.end)) {
        const detail = PROPERTY_DETAIL[property.type];
        if (detail) freed(b, property, detail, removed);
      }
    }
  }

  const iinf = one('iinf');
  const iloc = one('iloc');
  const iref = one('iref');
  const idat = one('idat');
  const items = iinf ? itemsOf(b, iinf) : [];
  const places = iloc ? placesOf(b, iloc) : new Map<number, Located>();
  const describing = new Set((iref ? referencesOf(b, iref) : []).filter((r) => r.type === 'cdsc').map((r) => r.from));
  const kindOf = (item: Item): 'exif' | 'xmp' | 'other' | null => {
    if (item.type === 'Exif') return 'exif';
    if (item.type === 'mime' && XMP_TYPES.has(item.contentType.split(';')[0]!.trim().toLowerCase())) return 'xmp';
    return describing.has(item.id) ? 'other' : null;
  };
  const details = items.flatMap((item) => {
    const kind = kindOf(item);
    if (!kind) return [];
    const place = places.get(item.id);
    if (!place) unsure('a detail with no place');
    return [{ kind, ranges: rangesOf(place!, idat, mdats, { open: false }) }];
  });
  if (!details.length) return;
  // Every other item's bytes, which a detail's must not touch.
  const detailIds = new Set(items.filter((i) => kindOf(i)).map((i) => i.id));
  const picture: [number, number][] = [];
  for (const [id, place] of places) {
    if (detailIds.has(id) || place.method === 2) continue;
    picture.push(...rangesOf(place, idat, mdats, { open: true }));
  }
  for (const d of details) {
    for (const [s, e] of d.ranges) if (picture.some(([ps, pe]) => s < pe && ps < e)) unsure('a detail sharing bytes with the picture');
  }

  for (const d of details) {
    const length = d.ranges.reduce((n, [s, e]) => n + (e - s), 0);
    const was = new Uint8Array(length);
    let at = 0;
    for (const [s, e] of d.ranges) {
      was.set(b.subarray(s, e), at);
      at += e - s;
    }
    const blank = blankOf(d.kind, length);
    if (was.every((x, i) => x === blank[i])) continue;
    if (d.kind === 'exif') {
      // Its TIFF header where the block says (ISO 23008-12 A.2.1: an offset, then the payload).
      const tiff = length >= 4 ? 4 + u32(was, 0) : length;
      const before = removed.size;
      if (tiff < length) read.exif(was.subarray(tiff), removed);
      if (removed.size === before) removed.add('other');
    } else if (d.kind === 'xmp') read.xmp(new TextDecoder().decode(was), removed);
    else removed.add('other');
    at = 0;
    for (const [s, e] of d.ranges) {
      b.set(blank.subarray(at, at + (e - s)), s);
      at += e - s;
    }
  }
}

/** A sequence's `moov`: its `udta` and `meta`, wherever they are, made free space. */
function blankMoov(b: Uint8Array, box: Box, removed: Set<ImageDetail>, depth = 0): void {
  if (depth > DEEPEST) unsure('boxes too deep in one another');
  for (const inner of boxesIn(b, box.body, box.end)) {
    if (inner.type === 'udta' || inner.type === 'meta') freed(b, inner, 'other', removed);
    else if (MOOV_HOLDS.has(inner.type)) blankMoov(b, inner, removed, depth + 1);
  }
}
