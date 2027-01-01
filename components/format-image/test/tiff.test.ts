// TIFF pictures cleaned (1147): only the fields that say how each picture is drawn are kept, each where it was, and
// everything nothing kept points to is zeroed or cut off; a file not read with certainty is not cleaned (null), so not
// kept (0108).
import { describe, expect, it } from 'vitest';
import { cleanImage } from '../src/clean.js';

const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s, 'latin1'));
const latin = (s: string) => [...Buffer.from(`${s}\0`, 'latin1')];

type Value = { type: number; values: number[] } | { text: string } | { directory: Fields };
type Fields = Record<number, Value>;
const short = (...values: number[]): Value => ({ type: 3, values });
const long = (...values: number[]): Value => ({ type: 4, values });

/** A TIFF made of these pages, each its fields and its picture's bytes (one strip), in either byte order. */
function tiff(pages: { fields?: Fields; picture?: number[]; compression?: number; noLength?: boolean }[], o: { le?: boolean; after?: string } = {}): Uint8Array {
  const le = o.le ?? true;
  const out: number[] = le ? [0x49, 0x49, 42, 0, 0, 0, 0, 0] : [0x4d, 0x4d, 0, 42, 0, 0, 0, 0];
  const u16 = (n: number) => (le ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = (n: number) => (le ? [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24] : [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
  const put = (at: number, bytes: number[]) => bytes.forEach((x, i) => (out[at + i] = x));
  const append = (bytes: number[]) => {
    const at = out.length;
    out.push(...bytes, ...(bytes.length % 2 ? [0] : []));
    return at;
  };
  /** A directory written after its values; where the next one's place is to be said. */
  const write = (fields: Fields): { at: number; next: number } => {
    const entries = Object.entries(fields).map(([tag, v]) => {
      if ('directory' in v) return [Number(tag), 4, 1, u32(write(v.directory).at)] as const;
      const [type, count, bytes] = 'text' in v ? [2, latin(v.text).length, latin(v.text)] : [v.type, v.values.length, v.values.flatMap(v.type === 3 ? u16 : u32)];
      return [Number(tag), type, count, bytes.length > 4 ? u32(append(bytes)) : [...bytes, 0, 0, 0, 0].slice(0, 4)] as const;
    }).sort((a, b) => a[0] - b[0]);
    const at = append([...u16(entries.length), ...entries.flatMap(([tag, type, count, value]) => [...u16(tag), ...u16(type), ...u32(count), ...value]), ...u32(0)]);
    return { at, next: at + 2 + 12 * entries.length };
  };
  let link = 4;
  for (const p of pages) {
    const picture = p.picture ?? PICTURE;
    const strip = append(picture);
    const d = write({ 256: short(4), 257: short(4), 258: short(8, 8, 8), 259: short(p.compression ?? 1), 262: short(2), 273: long(strip), 277: short(3), ...(p.noLength ? {} : { 279: long(picture.length) }), ...p.fields } as Fields);
    put(link, u32(d.at));
    link = d.next;
  }
  if (o.after) out.push(...latin(o.after));
  return new Uint8Array(out);
}
const PICTURE = Array.from({ length: 48 }, (_, i) => 0xa0 + (i % 16));

/** What a reader finds: each page's fields, by tag, with the picture's bytes. */
function read(b: Uint8Array): { tags: number[]; picture: number[]; samples: number[] }[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const le = b[0] === 0x49;
  const pages = [];
  for (let at = v.getUint32(4, le); at; ) {
    const n = v.getUint16(at, le);
    const fields = new Map(Array.from({ length: n }, (_, k) => [v.getUint16(at + 2 + 12 * k, le), at + 2 + 12 * k] as const));
    const value = (tag: number) => v.getUint32(fields.get(tag)! + 8, le);
    pages.push({ tags: [...fields.keys()], picture: [...b.subarray(value(273), value(273) + value(279))], samples: [0, 2, 4].map((i) => v.getUint16(value(258) + i, le)) });
    at = v.getUint32(at + 2 + 12 * n, le);
  }
  return pages;
}

const DETAILS: Fields = {
  0x010f: { text: 'SecretCam' }, 0x010e: { text: 'At the market' }, 0x0132: { text: '2026:12:20 10:00:00' }, 0x013b: { text: 'Ada Lovelace' }, 0x0131: { text: 'Scanner 5' },
  0x02bc: { text: '<x:xmpmeta><rdf:Description dc:title="Hidden"/></x:xmpmeta>' },
  0x8769: { directory: { 0x9003: { text: '2026:12:20 10:00:01' }, 0x927c: { text: 'maker words' } } },
  0x8825: { directory: { 1: { text: 'N' }, 2: { type: 4, values: [52, 1, 31, 1, 12, 1] } } },
  0xfde8: { text: 'a program of its own' },
};
const WORDS = ['SecretCam', 'market', '2026', 'Ada', 'Scanner', 'Hidden', 'maker', 'program'];

describe('a TIFF cleaned', () => {
  it.each([true, false])('keeps what draws the picture, where it was, and nothing it says (little-endian: %s)', (le) => {
    const was = tiff([{ fields: { ...DETAILS, 274: short(6) } }], { le });
    for (const w of WORDS) expect(has(was, w), w).toBe(true);
    const c = cleanImage(was)!;
    expect(c.type).toBe('tiff');
    expect(c.removed).toEqual(['location', 'camera', 'date', 'author', 'description', 'software', 'other']);
    for (const w of WORDS) expect(has(c.bytes, w), w).toBe(false);
    expect(read(c.bytes)).toEqual([{ tags: [256, 257, 258, 259, 262, 273, 274, 277, 279], picture: PICTURE, samples: [8, 8, 8] }]);
    // Clean already: the same file, nothing removed.
    const again = cleanImage(c.bytes)!;
    expect(again.removed).toEqual([]);
    expect(Buffer.from(again.bytes).equals(Buffer.from(c.bytes))).toBe(true);
  });

  it('keeps every page of a scan, without the smaller copies beside them, nor what comes after', () => {
    const small = Array.from({ length: 12 }, () => 0x77);
    const c = cleanImage(tiff([{ fields: { 0x011d: { text: 'Page one' } } }, { fields: { 254: long(1) }, picture: small }, { picture: [...PICTURE].reverse() }], { after: 'left over' }))!;
    expect(c.removed).toEqual(['description', 'thumbnail', 'appended']);
    expect(read(c.bytes).map((p) => p.picture)).toEqual([PICTURE, [...PICTURE].reverse()]);
    expect(has(c.bytes, 'wwww')).toBe(false);
    expect(has(c.bytes, 'left over')).toBe(false);
  });

  it('is not cleaned where its details could not be found with certainty', () => {
    const stream = (...after: number[]) => [0xff, 0xd8, ...after, 0xff, 0xda, 0, 2, 1, 2, 3];
    const exif = [0xff, 0xe1, 0, 6, 0x45, 0x78, 0x69, 0x66];
    expect(cleanImage(tiff([{ picture: stream(), compression: 7 }]))).not.toBeNull();
    for (const [why, bytes] of Object.entries({
      'a JPEG inside with its own details': tiff([{ picture: stream(...exif), compression: 7 }]),
      'a compression not known': tiff([{ compression: 34713 }]),
      'a camera’s raw reading': tiff([{ fields: { 262: short(32803) } }]),
      'a preview first': tiff([{ fields: { 254: long(1) } }, {}]),
      'no length said': tiff([{ noLength: true }]),
      'a field past the end': tiff([{ fields: { 320: { type: 3, values: Array(200).fill(7) as number[] } } }]).slice(0, 200),
      'a detail in the picture': tiff([{ fields: { 273: long(8), 279: long(400), ...DETAILS } }]),
      'no directory': new Uint8Array([0x49, 0x49, 42, 0, 0, 0, 0, 0]),
      'a directory in a circle': (() => {
        const b = tiff([{}]);
        const v = new DataView(b.buffer);
        const at = v.getUint32(4, true);
        v.setUint32(at + 2 + 12 * v.getUint16(at, true), at, true);
        return b;
      })(),
    })) expect(cleanImage(bytes), why).toBeNull();
  });
});
