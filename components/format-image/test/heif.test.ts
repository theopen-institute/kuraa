// HEIC and AVIF photos cleaned (0976): their Exif, XMP and whatever else describes the picture blanked where it lies,
// nothing moved, the picture's bytes untouched; a file not read with certainty not cleaned (null), so not kept (0108).
import { describe, expect, it } from 'vitest';
import { cleanImage } from '../src/clean.js';
import { heifKind } from '../src/heif.js';

const b64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64'));
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s, 'latin1'));

// 16×16 photos a Mac's ImageIO made (sips) from a JPEG whose Exif said a camera (SecretCam, Model X9000), when
// (2026:12:20 10:00:00) and where (52°31′12″ N, 13°24′ E): Exif and XMP items, as a phone's photo has them.
const REAL_HEIC = b64('AAAAJGZ0eXBoZWljAAAAAG1pZjFNaVBybWlhZk1pSEJoZWljAAACCG1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAAADnBpdG0AAAAAAAEAAABhaWluZgAAAAAAAwAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAAClpbmZlAgAAAQADAABtaW1lAGFwcGxpY2F0aW9uL3JkZit4bWwAAAAAKGlyZWYAAAAAAAAADmNkc2MAAgABAAEAAAAOY2RzYwADAAEAAQAAAOZpcHJwAAAAxWlwY28AAAATY29scm5jbHgAAgACAAaAAAAADGNsbGkAywBAAAAAFGlzcGUAAAAAAAAAEAAAABAAAAAJaXJvdAAAAAAQcGl4aQAAAAADCAgIAAAAcWh2Y0MBA3AAAACwAAAAAAAe8AD8/fj4AAALA6AAAQAXQAEMAf//A3AAAAMAsAAAAwAAAwAecCShAAEAI0IBAQNwAAADALAAAAMAAAMAHqAUIEHAkwziHuRZVNwICBgCogABAAlEAcBhcshEU2QAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAAOmlsb2MAAAAARAAAAwABAAAAAQAABGMAAABgAAIAAAABAAACPAAAANgAAwAAAAEAAAMUAAABTwAAAAFtZGF0AAAAAAAAApcAAAAGRXhpZgAATU0AKgAAAAgABAEPAAIAAAAKAAAAPgEQAAIAAAAMAAAASAEyAAIAAAAUAAAAVIglAAQAAAABAAAAaAAAAABTZWNyZXRDYW0ATW9kZWwgWDkwMDAAMjAyNjoxMjoyMCAxMDowMDowMAAABAABAAIAAAACTgAAAAACAAUAAAADAAAAngADAAIAAAACRQAAAAAEAAUAAAADAAAAtgAAAAAAAAA0AAAAAQAAAB8AAAABAAAEsAAAAGQAAAANAAAAAQAAABgAAAABAAAAAAAAAGQ8eDp4bXBtZXRhIHhtbG5zOng9ImFkb2JlOm5zOm1ldGEvIiB4OnhtcHRrPSJYTVAgQ29yZSA2LjAuMCI+CiAgIDxyZGY6UkRGIHhtbG5zOnJkZj0iaHR0cDovL3d3dy53My5vcmcvMTk5OS8wMi8yMi1yZGYtc3ludGF4LW5zIyI+CiAgICAgIDxyZGY6RGVzY3JpcHRpb24gcmRmOmFib3V0PSIiCiAgICAgICAgICAgIHhtbG5zOnhtcD0iaHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wLyI+CiAgICAgICAgIDx4bXA6TW9kaWZ5RGF0ZT4yMDI2LTEyLTIwVDEwOjAwOjAwPC94bXA6TW9kaWZ5RGF0ZT4KICAgICAgPC9yZGY6RGVzY3JpcHRpb24+CiAgIDwvcmRmOlJERj4KPC94OnhtcG1ldGE+CgAAAFwoAa+jwoAqk+72J4TBJFvQZwPBGZBw6RVQt3O5Xhbj+eDPuVCmNX3ZJYe8hOdP/muanv8MvSPwIio1tf/9jJ8V86f9nJRu1L1gPrgVj//hgGD11nf9BYxODmK8HA==');
const REAL_AVIF = b64('AAAAIGZ0eXBhdmlmAAAAAE1pUHJhdmlmbWlhZm1pZjEAAAGjbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAAAOcGl0bQAAAAAAAQAAAGFpaW5mAAAAAAADAAAAFWluZmUCAAAAAAEAAGF2MDEAAAAAFWluZmUCAAABAAIAAEV4aWYAAAAAKWluZmUCAAABAAMAAG1pbWUAYXBwbGljYXRpb24vcmRmK3htbAAAAAAoaXJlZgAAAAAAAAAOY2RzYwACAAEAAQAAAA5jZHNjAAMAAQABAAAAgWlwcnAAAABgaXBjbwAAABNjb2xybmNseAACAAIABoAAAAAMY2xsaQDLAEAAAAAUaXNwZQAAAAAAAAAQAAAAEAAAAAlpcm90AAAAABBwaXhpAAAAAAMICAgAAAAMYXYxQ4EADAAAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAAOmlsb2MAAAAARAAAAwABAAAAAQAAA/oAAABbAAIAAAABAAAB0wAAANgAAwAAAAEAAAKrAAABTwAAAAFtZGF0AAAAAAAAApIAAAAGRXhpZgAATU0AKgAAAAgABAEPAAIAAAAKAAAAPgEQAAIAAAAMAAAASAEyAAIAAAAUAAAAVIglAAQAAAABAAAAaAAAAABTZWNyZXRDYW0ATW9kZWwgWDkwMDAAMjAyNjoxMjoyMCAxMDowMDowMAAABAABAAIAAAACTgAAAAACAAUAAAADAAAAngADAAIAAAACRQAAAAAEAAUAAAADAAAAtgAAAAAAAAA0AAAAAQAAAB8AAAABAAAEsAAAAGQAAAANAAAAAQAAABgAAAABAAAAAAAAAGQ8eDp4bXBtZXRhIHhtbG5zOng9ImFkb2JlOm5zOm1ldGEvIiB4OnhtcHRrPSJYTVAgQ29yZSA2LjAuMCI+CiAgIDxyZGY6UkRGIHhtbG5zOnJkZj0iaHR0cDovL3d3dy53My5vcmcvMTk5OS8wMi8yMi1yZGYtc3ludGF4LW5zIyI+CiAgICAgIDxyZGY6RGVzY3JpcHRpb24gcmRmOmFib3V0PSIiCiAgICAgICAgICAgIHhtbG5zOnhtcD0iaHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wLyI+CiAgICAgICAgIDx4bXA6TW9kaWZ5RGF0ZT4yMDI2LTEyLTIwVDEwOjAwOjAwPC94bXA6TW9kaWZ5RGF0ZT4KICAgICAgPC9yZGY6RGVzY3JpcHRpb24+CiAgIDwvcmRmOlJERj4KPC94OnhtcG1ldGE+ChIACg0AAAABn/n/8CBAQNCAMkgQAZIACCCCIMPbZ3DJxbq8/8QOSfsWVtRM5Ry8/PvReszbelP57BfpB6j4Bj9Rl/TvdDL6JtTtyHJwGvdRAmvgDslSyqUWdEA=');

// --- HEIF made here, box by box (ISO 14496-12, 23008-12).
const u16 = (n: number) => [n >> 8, n & 0xff];
const u32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const latin = (s: string) => [...Buffer.from(s, 'latin1')];
type Part = number[] | Uint8Array;
const flat = (parts: Part[]) => parts.flatMap((p) => [...p]);
const box = (type: string, ...parts: Part[]) => {
  const body = flat(parts);
  return [...u32(8 + body.length), ...latin(type), ...body];
};
const full = (type: string, version: number, ...parts: Part[]) => box(type, [version, 0, 0, 0], ...parts);

/** Exif as a phone writes it in HEIF: an offset to its TIFF header (after `Exif\0\0`), a camera and where. */
const EXIF = [...u32(6), ...latin('Exif\0\0'), ...latin('MM\0*'), ...u32(8),
  ...u16(2), ...u16(0x010f), ...u16(2), ...u32(4), ...latin('Cam\0'), ...u16(0x8825), ...u16(4), ...u32(1), ...u32(38), ...u32(0),
  ...u16(1), ...u16(1), ...u16(2), ...u32(2), ...latin('N\0\0\0'), ...u32(0)];
const XMP = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description dc:creator="Ada" exif:GPSLatitude="52,31N"/></rdf:RDF></x:xmpmeta>';
const PICTURE = Array.from({ length: 40 }, (_, i) => 0xa0 + (i % 16));

interface Made {
  version?: 0 | 1 | 2;
  brand?: string;
  /** Where the Exif is: the mdat (0), the idat (1), other items (2). */
  method?: number;
  dataRef?: number;
  /** The Exif's extent said to be of no length, or starting inside the picture. */
  noLength?: boolean;
  overlap?: boolean;
  /** Another item describing the picture (iref cdsc), a note in plain text. */
  note?: boolean;
  /** Properties beside the picture's size. */
  properties?: number[][];
  /** Boxes at the top, after the mdat. */
  after?: number[][];
}

/** A HEIF photo: its picture (item 1), Exif (2) and XMP (3), each said to describe it; where each lies, by `iloc`. */
function heif(o: Made = {}): Uint8Array {
  const version = o.version ?? 0;
  const method = o.method ?? 0;
  const xmp = latin(XMP);
  const note = latin('taken at home');
  const items: { id: number; type: string; content?: string; bytes: number[] }[] = [
    { id: 1, type: 'hvc1', bytes: PICTURE },
    { id: 2, type: 'Exif', bytes: EXIF },
    { id: 3, type: 'mime', content: 'application/rdf+xml', bytes: xmp },
    ...(o.note ? [{ id: 4, type: 'mime', content: 'text/plain', bytes: note }] : []),
  ];
  const wide = version === 2;
  const id = (n: number) => (wide ? u32(n) : u16(n));
  const infe = (i: (typeof items)[number]) => full('infe', 2, u16(i.id), u16(0), latin(i.type), [0], i.content ? [...latin(i.content), 0] : []);
  const iinf = full('iinf', 0, u16(items.length), ...items.map(infe));
  const iref = full('iref', 0, ...items.filter((i) => i.id > 1).map((i) => box('cdsc', u16(i.id), u16(1), u16(1))));
  const ispe = full('ispe', 0, u32(16), u32(16));
  const iprp = box('iprp', box('ipco', ispe, ...(o.properties ?? [])), full('ipma', 0, u32(1), u16(1), [1, 0x81]));
  const hdlr = full('hdlr', 0, u32(0), latin('pict'), u32(0), u32(0), u32(0), [0]);
  const pitm = full('pitm', 0, u16(1));
  const inMdat = items.filter((i) => !(i.id === 2 && method === 1));
  const idat = method === 1 ? box('idat', EXIF) : [];
  const iloc = (mdatAt: number) => {
    let at = mdatAt + 8;
    const where = new Map<number, number>();
    for (const i of inMdat) {
      where.set(i.id, at);
      at += i.bytes.length;
    }
    const entries = items.map((i) => {
      const exif = i.id === 2;
      let offset = exif && method === 1 ? 0 : where.get(i.id)!;
      if (exif && o.overlap) offset = where.get(1)! + 4;
      const length = exif && o.noLength ? 0 : i.bytes.length;
      return [...id(i.id), ...(version > 0 ? u16(exif ? method : 0) : []), ...u16(exif ? (o.dataRef ?? 0) : 0), ...u16(1), ...u32(offset), ...u32(length)];
    });
    return full('iloc', version, [0x44, 0x00], wide ? u32(items.length) : u16(items.length), ...entries);
  };
  const ftyp = box('ftyp', latin(o.brand ?? 'heic'), u32(0), latin('mif1'), latin(o.brand ?? 'heic'));
  const meta = (mdatAt: number) => full('meta', 0, hdlr, pitm, iinf, iref, iprp, iloc(mdatAt), idat);
  const mdatAt = ftyp.length + meta(0).length;
  const mdat = box('mdat', ...inMdat.map((i) => i.bytes));
  return new Uint8Array([...ftyp, ...meta(mdatAt), ...mdat, ...(o.after ?? []).flat()]);
}

/** Where a run of bytes is in a file. */
const at = (b: Uint8Array, part: number[]) => Buffer.from(b).indexOf(Buffer.from(part));
/** The bytes that differ. */
const changed = (a: Uint8Array, b: Uint8Array) => a.reduce<number[]>((out, x, i) => (x !== b[i] ? [...out, i] : out), []);
const EMPTY_EXIF = [0, 0, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0];

describe('HEIC and AVIF photos', () => {
  it('are known by their brands', () => {
    expect(heifKind(REAL_HEIC)).toBe('heic');
    expect(heifKind(REAL_AVIF)).toBe('avif');
    expect(heifKind(heif({ brand: 'avif' }))).toBe('avif');
    // A film is not a photo.
    expect(heifKind(new Uint8Array(box('ftyp', latin('isom'), u32(0), latin('mp42'))))).toBeNull();
  });

  it('as a Mac makes them: where, the camera and when removed, the picture’s bytes and every offset as they were', () => {
    for (const [file, type] of [[REAL_HEIC, 'heic'], [REAL_AVIF, 'avif']] as const) {
      expect(has(file, 'SecretCam')).toBe(true);
      const clean = cleanImage(file)!;
      expect(clean.type).toBe(type);
      expect(clean.removed).toEqual(expect.arrayContaining(['location', 'camera', 'date']));
      expect(clean.bytes.length).toBe(file.length);
      expect(has(clean.bytes, 'SecretCam')).toBe(false);
      expect(has(clean.bytes, 'Model X9000')).toBe(false);
      expect(has(clean.bytes, '2026:12:20')).toBe(false);
      // An Exif block saying nothing is where the Exif was; the same file again once clean.
      expect(at(clean.bytes, EMPTY_EXIF)).toBeGreaterThan(0);
      const again = cleanImage(clean.bytes)!;
      expect(again.removed).toEqual([]);
      expect(Buffer.from(again.bytes).equals(Buffer.from(clean.bytes))).toBe(true);
    }
  });

  it('blanks Exif and XMP wherever iloc says they are, of each version, in the mdat or the idat', () => {
    for (const made of [{ version: 0 }, { version: 1 }, { version: 2 }, { version: 1, method: 1 }] as Made[]) {
      const file = heif(made);
      const clean = cleanImage(file)!;
      expect(clean, JSON.stringify(made)).not.toBeNull();
      expect(clean.type).toBe('heic');
      expect(clean.removed).toEqual(['location', 'camera', 'author']);
      expect(clean.bytes.length).toBe(file.length);
      // The picture as it was, and nothing else of the file but the details changed.
      expect(at(clean.bytes, PICTURE)).toBe(at(file, PICTURE));
      const exifAt = at(file, EXIF);
      const xmpAt = at(file, latin(XMP));
      for (const i of changed(file, clean.bytes)) expect((i >= exifAt && i < exifAt + EXIF.length) || (i >= xmpAt && i < xmpAt + XMP.length), `byte ${i}`).toBe(true);
      // Well formed, saying nothing: an Exif block of an empty directory, an empty XMP packet padded with spaces.
      expect([...clean.bytes.subarray(exifAt, exifAt + EMPTY_EXIF.length)]).toEqual(EMPTY_EXIF);
      expect(clean.bytes.subarray(exifAt + EMPTY_EXIF.length, exifAt + EXIF.length).every((x) => x === 0)).toBe(true);
      const packet = Buffer.from(clean.bytes.subarray(xmpAt, xmpAt + XMP.length)).toString('utf8');
      expect(packet).toMatch(/^<\?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"\?><x:xmpmeta xmlns:x="adobe:ns:meta\/"\/> +<\?xpacket end="w"\?>$/);
      expect(cleanImage(clean.bytes)!.removed).toEqual([]);
    }
  });

  it('blanks whatever else describes the picture, the properties that say when or what, a uuid box, a sequence’s udta', () => {
    const note = cleanImage(heif({ note: true }))!;
    expect(has(note.bytes, 'taken at home')).toBe(false);
    expect(note.removed).toContain('other');

    const udes = full('udes', 0, latin('en\0'), latin('Holiday\0'), latin('At the lake house\0'), latin('\0'));
    const crtt = full('crtt', 0, u32(0), u32(123456789));
    const withProperties = cleanImage(heif({ properties: [udes, crtt] }))!;
    expect(has(withProperties.bytes, 'lake house')).toBe(false);
    expect(withProperties.removed).toEqual(expect.arrayContaining(['date', 'description']));
    expect(has(withProperties.bytes, 'udes')).toBe(false);

    const uuid = box('uuid', Array(16).fill(7), latin('<x:xmpmeta>photoshop:City="Berlin"</x:xmpmeta>'));
    const moov = box('moov', box('trak', box('udta', box('\u00A9xyz', latin('+52.52+013.40/')))));
    const top = cleanImage(heif({ after: [uuid, moov] }))!;
    expect(top).not.toBeNull();
    expect(has(top.bytes, 'Berlin')).toBe(false);
    expect(has(top.bytes, '+52.52')).toBe(false);
  });

  it('is not cleaned where it is not read with certainty: left out, never kept with its details', () => {
    for (const made of [{ version: 1, method: 2 }, { dataRef: 1 }, { noLength: true }, { overlap: true }, { after: [box('abcd', [1, 2, 3])] }] as Made[]) {
      expect(cleanImage(heif(made)), JSON.stringify(made)).toBeNull();
    }
    const file = heif();
    expect(cleanImage(file.subarray(0, file.length - 10))).toBeNull();
    // Its iloc of a version not known.
    const v3 = new Uint8Array(file);
    v3[at(file, latin('iloc')) + 4] = 3;
    expect(cleanImage(v3)).toBeNull();
  });

  it('is not read where it is made to take the host’s time or memory: boxes too deep in one another, extents past any photo’s', () => {
    // A sequence's boxes inside one another, twenty deep.
    let deep = box('udta', latin('Berlin'));
    for (let i = 0; i < 20; i++) deep = box('trak', deep);
    expect(cleanImage(heif({ after: [box('moov', deep)] }))).toBeNull();
    // Four or five deep, as a sequence is: cleaned.
    const shallow = cleanImage(heif({ after: [box('moov', box('trak', box('mdia', box('minf', box('udta', latin('Berlin'))))))] }));
    expect(shallow && has(shallow.bytes, 'Berlin')).toBe(false);
    // An iloc whose offsets and lengths take no bytes, so that each item may say 65,535 extents in two bytes.
    const hdlr = full('hdlr', 0, u32(0), latin('pict'), u32(0), u32(0), u32(0), [0]);
    const entry = (id: number) => [...u16(id), ...u16(0), ...u16(0xffff)];
    const iloc = full('iloc', 0, [0x00, 0x00], u16(3), entry(1), entry(2), entry(3));
    const made = new Uint8Array([...box('ftyp', latin('heic'), u32(0), latin('mif1'), latin('heic')), ...full('meta', 0, hdlr, iloc), ...box('mdat', PICTURE)]);
    expect(cleanImage(made)).toBeNull();
  });
});
