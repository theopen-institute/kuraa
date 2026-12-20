// An Office file's fields (0766, after 0207): its custom properties, kept in the file, where Word, Excel and PowerPoint
// show them (File › Properties › Custom) and LibreOffice too (File › Properties › Custom Properties). A Word, Excel or
// PowerPoint file keeps them in `docProps/custom.xml`, named in `[Content_Types].xml` and `_rels/.rels`; an OpenDocument
// file as `<meta:user-defined>` in `meta.xml`. Each holds one value: text, a number, or yes or no. A date is kept as
// its text, as it was typed.
//
// What the file keeps beyond them (its text, styles, pictures, its built-in title and author) is left as it was. Its
// parts are written again in the order they were (an OpenDocument file's `mimetype` first, not compressed, as its
// format requires).
import { strFromU8, strToU8, zipSync, type Zippable } from 'fflate';
import { officeParts } from './zip.js';

type Kind = 'ooxml' | 'odf';
type Parts = Record<string, Uint8Array>;
export type Properties = Record<string, string | number | boolean>;

const CUSTOM = 'docProps/custom.xml';
const TYPES = '[Content_Types].xml';
const RELS = '_rels/.rels';
const META = 'meta.xml';
const MANIFEST = 'META-INF/manifest.xml';
const CUSTOM_TYPE = 'application/vnd.openxmlformats-officedocument.custom-properties+xml';
const CUSTOM_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties';
/** The property set every custom property of an Office file is in. */
const FMTID = '{D5CDD505-2E9C-101B-9397-08002B2CF9AE}';

/** The parts that hold the properties, or name the part that does: what a change to the properties alone changes. */
const PROPERTY_PARTS: Record<Kind, Set<string>> = {
  ooxml: new Set([CUSTOM, TYPES, RELS]),
  odf: new Set([META, MANIFEST]),
};

/** The file's parts and its kind; null where it is not a zip of parts in either form. */
function partsOf(bytes: Uint8Array): { parts: Parts; kind: Kind } | null {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return null;
  let parts: Parts;
  try {
    // Within bounds (0972): a file past them is as one of neither form, its fields not shown.
    parts = officeParts(bytes);
  } catch {
    return null;
  }
  if (parts.mimetype && strFromU8(parts.mimetype).startsWith('application/vnd.oasis.opendocument.')) return { parts, kind: 'odf' };
  if (parts[TYPES]) return { parts, kind: 'ooxml' };
  return null;
}

const unescape = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    const k = e.toLowerCase();
    if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
    if (k.startsWith('#')) return String.fromCodePoint(parseInt(k.slice(1), 10));
    return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[k]!;
  });
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name.replace(/[.:]/g, '\\$&')}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs);
  return m ? unescape(m[1] ?? m[2] ?? '') : null;
};

const NUMBER_KINDS = new Set(['i1', 'i2', 'i4', 'i8', 'int', 'ui1', 'ui2', 'ui4', 'ui8', 'uint', 'r4', 'r8', 'decimal']);

/** A value as its kind says: a number, yes or no, else its text. */
function valueOf(kind: string, text: string): string | number | boolean {
  if (NUMBER_KINDS.has(kind) || kind === 'float' || kind === 'percentage' || kind === 'currency') {
    const n = Number(text.trim());
    return Number.isFinite(n) ? n : text;
  }
  if (kind === 'bool' || kind === 'boolean') return /^\s*(true|1)\s*$/i.test(text);
  return text;
}

function readOoxml(parts: Parts): Properties {
  const out: Properties = {};
  const xml = parts[CUSTOM] ? strFromU8(parts[CUSTOM]) : '';
  for (const m of xml.matchAll(/<(?:[\w.-]+:)?property\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?property>)/g)) {
    const name = attr(m[1]!, 'name');
    if (!name) continue;
    const inner = m[2] ?? '';
    const v = /<(?:[\w.-]+:)?(\w+)\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?\1>)/.exec(inner);
    out[name] = v ? valueOf(v[1]!, unescape(v[2] ?? '')) : '';
  }
  return out;
}

function readOdf(parts: Parts): Properties {
  const out: Properties = {};
  const xml = parts[META] ? strFromU8(parts[META]) : '';
  for (const m of xml.matchAll(/<meta:user-defined\b([^>]*?)(?:\/>|>([\s\S]*?)<\/meta:user-defined>)/g)) {
    const name = attr(m[1]!, 'meta:name');
    if (!name) continue;
    out[name] = valueOf(attr(m[1]!, 'meta:value-type') ?? 'string', unescape(m[2] ?? ''));
  }
  return out;
}

/** The custom properties in an Office file's bytes ({} for none); null where the bytes are not one it reads. */
export function readProperties(bytes: Uint8Array): Properties | null {
  const found = partsOf(bytes);
  if (!found) return null;
  return found.kind === 'odf' ? readOdf(found.parts) : readOoxml(found.parts);
}

/** Fields as properties: those with no value left out; a value that is not one an Office file keeps refused, in words. */
export function propertiesFrom(fields: Record<string, unknown>): Properties {
  const out: Properties = {};
  for (const [key, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    if (v instanceof Date) out[key] = v.toISOString().slice(0, 10);
    else if (typeof v === 'string' || typeof v === 'boolean') out[key] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
    else throw new Error(`“${key}” has more than one value. An Office file’s property takes one.`);
  }
  return out;
}

function writeOoxml(parts: Parts, props: Properties): void {
  const names = Object.keys(props);
  let types = strFromU8(parts[TYPES]!);
  let rels = parts[RELS] ? strFromU8(parts[RELS]) : null;
  const override = new RegExp(`<Override\\b[^>]*PartName="/${CUSTOM.replace(/[.]/g, '\\.')}"[^>]*/>`, 'g');
  const relation = new RegExp(`<Relationship\\b[^>]*Type="${CUSTOM_REL.replace(/[.]/g, '\\.')}"[^>]*/>`, 'g');
  if (!names.length) {
    delete parts[CUSTOM];
    types = types.replace(override, '');
    if (rels !== null) rels = rels.replace(relation, '');
  } else {
    const entries = names.map((name, i) => {
      const v = props[name]!;
      const value = typeof v === 'boolean' ? `<vt:bool>${v}</vt:bool>`
        : typeof v === 'number' ? (Number.isInteger(v) && Math.abs(v) < 2 ** 31 ? `<vt:i4>${v}</vt:i4>` : `<vt:r8>${v}</vt:r8>`)
        : `<vt:lpwstr>${escape(v)}</vt:lpwstr>`;
      return `<property fmtid="${FMTID}" pid="${i + 2}" name="${escape(name)}">${value}</property>`;
    });
    parts[CUSTOM] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">${entries.join('')}</Properties>`);
    if (!override.test(types)) types = types.replace(/<\/Types>\s*$/, `<Override PartName="/${CUSTOM}" ContentType="${CUSTOM_TYPE}"/></Types>`);
    rels ??= '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    if (!relation.test(rels)) {
      const ids = new Set([...rels.matchAll(/\bId="([^"]*)"/g)].map((m) => m[1]));
      let n = 1;
      while (ids.has(`rId${n}`)) n++;
      rels = rels.replace(/<\/Relationships>\s*$/, `<Relationship Id="rId${n}" Type="${CUSTOM_REL}" Target="${CUSTOM}"/></Relationships>`);
    }
  }
  parts[TYPES] = strToU8(types);
  if (rels !== null) parts[RELS] = strToU8(rels);
}

function writeOdf(parts: Parts, props: Properties): void {
  const entries = Object.entries(props).map(([name, v]) => {
    const kind = typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'float' : 'string';
    return `<meta:user-defined meta:name="${escape(name)}" meta:value-type="${kind}">${escape(String(v))}</meta:user-defined>`;
  }).join('');
  let meta = parts[META] ? strFromU8(parts[META]) : null;
  if (meta === null) {
    if (!entries) return;
    meta = '<?xml version="1.0" encoding="UTF-8"?>\n<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2"><office:meta></office:meta></office:document-meta>';
    if (parts[MANIFEST]) {
      const manifest = strFromU8(parts[MANIFEST]);
      if (!/manifest:full-path="meta\.xml"/.test(manifest)) parts[MANIFEST] = strToU8(manifest.replace(/<\/manifest:manifest>\s*$/, '<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/></manifest:manifest>'));
    }
  }
  meta = meta.replace(/<meta:user-defined\b[^>]*?(?:\/>|>[\s\S]*?<\/meta:user-defined>)/g, '');
  meta = /<office:meta\s*\/>/.test(meta) ? meta.replace(/<office:meta\s*\/>/, `<office:meta>${entries}</office:meta>`) : meta.replace(/<\/office:meta>/, `${entries}</office:meta>`);
  parts[META] = strToU8(meta);
}

/** The parts as a file again, in the order they were; an OpenDocument file's `mimetype` first, not compressed. */
function zipParts(parts: Parts, kind: Kind): Uint8Array {
  const ordered: Zippable = {};
  if (kind === 'odf' && parts.mimetype) ordered.mimetype = [parts.mimetype, { level: 0 }];
  if (kind === 'ooxml' && parts[TYPES]) ordered[TYPES] = parts[TYPES];
  for (const [name, part] of Object.entries(parts)) if (!(name in ordered)) ordered[name] = part;
  return zipSync(ordered, { level: 6 });
}

/**
 * The file with these fields its custom properties, every one it had replaced; the rest of it as it was. Throws, in
 * words, where a value is not one it keeps, or the bytes are not an Office file it reads.
 */
export function writeProperties(bytes: Uint8Array, fields: Record<string, unknown>): Uint8Array {
  const found = partsOf(bytes);
  if (!found) throw new Error('This file’s properties can’t be changed.');
  const props = propertiesFrom(fields);
  if (found.kind === 'odf') writeOdf(found.parts, props);
  else writeOoxml(found.parts, props);
  return zipParts(found.parts, found.kind);
}

const same = (a: Properties, b: Properties) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => Object.is(a[k], b[k]));
};

/**
 * What LibreOffice saved (`saved`), with the custom properties of the file as it is on the disk (`disk`): the disk's are
 * the ones kept, as they are set from Document settings while the file is open, and LibreOffice writes again those it
 * read. The saved bytes as they are where the two already agree, or either is not a file of parts.
 */
export function withPropertiesOf(saved: Uint8Array, disk: Uint8Array): Uint8Array {
  const theirs = readProperties(disk);
  const ours = readProperties(saved);
  if (!theirs || !ours || same(theirs, ours)) return saved;
  try {
    return writeProperties(saved, theirs);
  } catch {
    return saved;
  }
}

/**
 * What a file holds besides its custom properties, as parts by name, for telling whether it changed elsewhere in
 * anything else: two files whose properties alone differ give the same. Every part but those that hold the properties,
 * or name the part that does, in order of name; the whole bytes where they are not a file of parts.
 */
export function contentParts(bytes: Uint8Array): Uint8Array[] {
  const found = partsOf(bytes);
  if (!found) return [bytes];
  const skip = PROPERTY_PARTS[found.kind];
  return Object.keys(found.parts).filter((n) => !skip.has(n)).sort().flatMap((n) => [strToU8(`${n}\0${found.parts[n]!.length}\0`), found.parts[n]!]);
}
