// TIFF pictures cleaned (1147): a scan, a page of a microscope's, a picture from an editor. A TIFF (Adobe, TIFF 6.0) is
// directories of numbered fields, each holding its value or saying where it is: one directory for each picture in the
// file (a scan's pages), one after another. The fields that say how the picture is drawn are known; every other says
// something about it (where, when, by whom, with what), or is a program's own. So the file is written again with only
// the first kind, each directory and value where it was, the picture's own bytes untouched, and everything nothing
// kept points to zeroed, or cut off at the file's end: no offset changes, and no detail is left behind unnamed.
//
// A smaller copy of the picture beside it (a directory said to be of reduced size, `SubIFDs`) goes too: it may show
// what was cropped away.
//
// Only what is read with certainty is cleaned (else null, and so not kept: 0108): not a field that runs past the file,
// a picture whose bytes' length is not said, a detail sharing bytes with the picture, a compression not known here, or a
// JPEG inside with details of its own. Nor a camera's raw file, which is a TIFF whose picture cannot be developed without
// its maker's fields; nor BigTIFF (files past 4 GB).
import type { ImageDetail } from '@kuraa-writer/format-kit';

/** What each field of a picture's directory tells of, of those not kept; one not here is a program's own (`other`). */
export const TIFF_DETAILS: Record<number, ImageDetail> = {
  0x010d: 'description', 0x010e: 'description', 0x010f: 'camera', 0x0110: 'camera', 0x011d: 'description', 0x0131: 'software', 0x0132: 'date', 0x013b: 'author',
  0x013c: 'software', 0x8298: 'author', 0x9c9b: 'description', 0x9c9c: 'description', 0x9c9d: 'author', 0x9c9e: 'description', 0x9c9f: 'description',
  0x02bc: 'other', 0x83bb: 'other', 0xc4a5: 'other',
  // A map's: where on the earth it is (GeoTIFF).
  0x830e: 'location', 0x8482: 'location', 0x85d8: 'location', 0x87af: 'location', 0x87b0: 'location', 0x87b1: 'location',
};
/** What each field of an Exif directory tells of. */
export const EXIF_DETAILS: Record<number, ImageDetail> = {
  0x9003: 'date', 0x9004: 'date', 0x9010: 'date', 0x9011: 'date', 0x9012: 'date', 0x9290: 'date', 0x9291: 'date', 0x9292: 'date',
  0x927c: 'camera', 0x829a: 'camera', 0x829d: 'camera', 0x8827: 'camera', 0x920a: 'camera', 0x9209: 'camera', 0x9207: 'camera',
  0xa430: 'camera', 0xa431: 'camera', 0xa432: 'camera', 0xa433: 'camera', 0xa434: 'camera', 0xa435: 'camera',
  0x9286: 'description', 0xa420: 'other',
};
const EXIF = 0x8769;
const GPS = 0x8825;
const XMP = 0x02bc;
const SUB_DIRECTORIES = 0x014a;

const NEW_SUBFILE = 254;
const OLD_SUBFILE = 255;
const COMPRESSION = 259;
const PHOTOMETRIC = 262;
const STRIPS = 273;
const STRIP_LENGTHS = 279;
const TILES = 324;
const TILE_LENGTHS = 325;
const JPEG_TABLES = 347;
/** The fields that say how the picture is drawn: its size, its samples, where its bytes are, its colours, its orientation. */
const PICTURE = new Set([
  NEW_SUBFILE, OLD_SUBFILE, 256, 257, 258, COMPRESSION, PHOTOMETRIC, 263, 264, 265, 266, STRIPS, 274, 277, 278, STRIP_LENGTHS, 280, 281, 282, 283,
  284, 290, 291, 292, 293, 296, 297, 301, 317, 318, 319, 320, 321, 322, 323, TILES, TILE_LENGTHS, 326, 327, 328, 332, 334, 336, 338, 339, 340,
  341, 342, JPEG_TABLES, 529, 530, 531, 532,
  // Its colour profile (ICC).
  34675,
]);
/** None, fax, LZW, JPEG, Deflate (both its numbers), PackBits, Zstandard, LZMA. */
const COMPRESSIONS = new Set([1, 2, 3, 4, 5, 7, 8, 32773, 32946, 34925, 50000]);
const JPEG = 7;
/** A sensor's bare reading, to be developed: a camera's raw file. */
const RAW = new Set([32803, 34892]);
/** The length of one value of each type, by its number. */
const SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];

/** Not read with certainty: the file is not cleaned. */
class Unsure extends Error {}
function unsure(why: string): never {
  throw new Unsure(why);
}

/** Whether the bytes are a TIFF's: its byte order, and 42. */
export const isTiff = (b: Uint8Array): boolean =>
  b.length >= 8 && ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 42 && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 42));

interface Field {
  tag: number;
  type: number;
  count: number;
  /** Where the field is, and where its value is: in it, where it fits. */
  at: number;
  value: number;
  length: number;
}
type Range = [from: number, to: number];

/** A JPEG's markers, to its picture: none may say anything (a strip of a TIFF's is a JPEG stream of its own). */
function bareJpeg(b: Uint8Array): boolean {
  for (let at = 2; at + 4 <= b.length && b[at] === 0xff;) {
    const marker = b[at + 1]!;
    if (marker === 0xda || marker === 0xd9) return true;
    // JFIF's and Adobe's say how the colours are; any other application's, and a comment, something else.
    if ((marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === 0xfe) return false;
    at += 2 + ((b[at + 2]! << 8) | b[at + 3]!);
  }
  return true;
}

/** A TIFF with only its pictures (see above), what it said put in `removed`; an error where it cannot be read with certainty. */
export function cleanTiff(b: Uint8Array, removed: Set<ImageDetail>, readXmp: (text: string, removed: Set<ImageDetail>) => void): Uint8Array<ArrayBuffer> {
  const le = b[0] === 0x49;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = (at: number) => (at + 2 <= b.length ? view.getUint16(at, le) : unsure('past the end'));
  const u32 = (at: number) => (at + 4 <= b.length ? view.getUint32(at, le) : unsure('past the end'));

  /** A directory's fields, and where the next directory is. */
  const directory = (at: number): { at: number; fields: Field[]; next: number } => {
    if (at < 8) unsure('a directory in the header');
    const n = u16(at);
    const fields = Array.from({ length: n }, (_, k): Field => {
      const f = at + 2 + 12 * k;
      const type = u16(f + 2);
      const count = u32(f + 4);
      const length = (SIZES[type] ?? 0) * count;
      return { tag: u16(f), type, count, at: f, length, value: length <= 4 ? f + 8 : u32(f + 8) };
    });
    return { at, fields, next: u32(at + 2 + 12 * n) };
  };
  const end = (d: { at: number; fields: Field[] }) => d.at + 6 + 12 * d.fields.length;
  const numbers = (f: Field | undefined): number[] => {
    if (!f) return [];
    if (f.type !== 3 && f.type !== 4 && f.type !== 13) unsure('a number of another type');
    if (f.value + f.length > b.length) unsure('a field past the end');
    return Array.from({ length: f.count }, (_, i) => (f.type === 3 ? u16(f.value + 2 * i) : u32(f.value + 4 * i)));
  };

  // What is kept, and what is not: no byte may be both.
  const kept: Range[] = [[0, 8]];
  const dropped: Range[] = [];
  const seen = new Set<number>();
  const drop = (f: Field) => {
    if (f.length > 4) dropped.push([f.value, f.value + f.length]);
  };
  /** An Exif or GPS directory: what it says, all of it not kept. */
  const details = (at: number, of: 'exif' | 'gps') => {
    if (seen.has(at)) return;
    seen.add(at);
    const d = directory(at);
    dropped.push([at, end(d)]);
    for (const f of d.fields) {
      drop(f);
      // GPS's first field is the version of its directory alone.
      const detail = of === 'exif' ? EXIF_DETAILS[f.tag] : f.tag ? 'location' : undefined;
      if (detail) removed.add(detail);
    }
  };

  const pictures: { at: number; fields: Field[] }[] = [];
  /** Where the directories end, as they were. */
  let named = 0;
  for (let at = u32(4); at !== 0;) {
    if (seen.has(at)) unsure('directories in a circle');
    seen.add(at);
    const d = directory(at);
    at = d.next;
    named = Math.max(named, end(d));
    const of = (tag: number) => d.fields.find((f) => f.tag === tag);
    const reduced = ((numbers(of(NEW_SUBFILE))[0] ?? 0) & 1) === 1 || numbers(of(OLD_SUBFILE))[0] === 2;
    if (reduced) {
      // A camera's raw file begins with its preview.
      if (!pictures.length) unsure('a preview first');
      removed.add('thumbnail');
      dropped.push([d.at, end(d)]);
      continue;
    }
    const compression = numbers(of(COMPRESSION))[0] ?? 1;
    if (!COMPRESSIONS.has(compression) || RAW.has(numbers(of(PHOTOMETRIC))[0] ?? 0)) unsure('a picture not known here');
    const keep: Field[] = [];
    for (const f of d.fields) {
      if (PICTURE.has(f.tag)) {
        if (!SIZES[f.type] || f.value + f.length > b.length) unsure('a field not read');
        if (f.length > 4) kept.push([f.value, f.value + f.length]);
        keep.push(f);
        continue;
      }
      drop(f);
      if (f.tag === EXIF || f.tag === GPS) details(numbers(f)[0]!, f.tag === EXIF ? 'exif' : 'gps');
      else if (f.tag === SUB_DIRECTORIES) removed.add('thumbnail');
      else if (f.tag === XMP) readXmp(new TextDecoder('utf-8').decode(b.subarray(f.value, f.value + f.length)), removed);
      else removed.add(TIFF_DETAILS[f.tag] ?? 'other');
    }
    if (!keep.length) unsure('a directory with no picture');
    const starts = [...numbers(of(STRIPS)), ...numbers(of(TILES))];
    const lengths = [...numbers(of(STRIP_LENGTHS)), ...numbers(of(TILE_LENGTHS))];
    if (!starts.length || starts.length !== lengths.length) unsure('a picture whose length is not said');
    const tables = of(JPEG_TABLES);
    const parts = starts.map((s, i): Range => [s, s + lengths[i]!]);
    if (parts.some(([, to]) => to > b.length)) unsure('a picture past the end');
    if (compression === JPEG && [...parts, ...(tables ? [[tables.value, tables.value + tables.length] as Range] : [])].some(([from, to]) => !bareJpeg(b.subarray(from, to)))) unsure('a JPEG with details of its own');
    kept.push(...parts);
    pictures.push({ at: d.at, fields: keep });
  }
  if (!pictures.length) unsure('no picture');
  const directories = pictures.map((p): Range => [p.at, p.at + 6 + 12 * p.fields.length]);
  const share = (some: Range[], others: Range[]) => some.some(([from, to]) => others.some(([a, z]) => from < z && a < to));
  if (share(dropped, [...kept, ...directories]) || share(directories, kept)) unsure('a detail in the picture');
  kept.push(...directories);

  const size = Math.max(...kept.map(([, to]) => to));
  // Data after all that the file names: nothing says what it is. (Zeros there are padding.)
  named = Math.max(named, size, ...dropped.map(([, to]) => to));
  if (b.subarray(named).some((x) => x !== 0)) removed.add('appended');
  const out = new Uint8Array(size);
  for (const [from, to] of kept) out.set(b.subarray(from, to), from);
  // Each directory written over its own place with the fields kept, then where the next one kept is.
  const write = new DataView(out.buffer);
  write.setUint32(4, pictures[0]!.at, le);
  pictures.forEach((p, i) => {
    write.setUint16(p.at, p.fields.length, le);
    p.fields.forEach((f, k) => out.set(b.subarray(f.at, f.at + 12), p.at + 2 + 12 * k));
    write.setUint32(p.at + 2 + 12 * p.fields.length, pictures[i + 1]?.at ?? 0, le);
  });
  return out;
}
