// An Office file's fields (0766, after 0207): its custom properties, kept in the file, where Word, Excel and PowerPoint
// show them (File › Properties › Custom) and LibreOffice too (File › Properties › Custom Properties). A Word, Excel or
// PowerPoint file keeps them in `docProps/custom.xml`, named in `[Content_Types].xml` and `_rels/.rels`; an OpenDocument
// file as `<meta:user-defined>` in `meta.xml`. Each holds one value: text, a number, or yes or no. A date is kept as
// its text, as it was typed. Four fields are its built-in properties instead (1116), as those programs have a place of
// their own for them: `title`, `author`, `subject` and `keywords` (its core properties; `meta.xml`'s Dublin Core).
//
// What the file keeps beyond them (its text, styles, pictures, who changed it last) is left as it was. Its
// parts are written again in the order they were (an OpenDocument file's `mimetype` first, not compressed, as its
// format requires).
import { strFromU8, strToU8, zipSync, type Zippable } from 'fflate';
import { officeParts } from './zip.js';

type Kind = 'ooxml' | 'odf';
type Parts = Record<string, Uint8Array>;
export type Properties = Record<string, string | number | boolean | string[]>;

const CUSTOM = 'docProps/custom.xml';
const TYPES = '[Content_Types].xml';
const RELS = '_rels/.rels';
const META = 'meta.xml';
const MANIFEST = 'META-INF/manifest.xml';
const CUSTOM_TYPE = 'application/vnd.openxmlformats-officedocument.custom-properties+xml';
const CUSTOM_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties';
const CORE = 'docProps/core.xml';
const CORE_TYPE = 'application/vnd.openxmlformats-package.core-properties+xml';
const CORE_REL = 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties';
const DC = 'http://purl.org/dc/elements/1.1/';
const CP = 'http://schemas.openxmlformats.org/package/2006/metadata/core-properties';
const ODF_META = 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0';
/** The fields that are built-in properties, by the element each is in, in either kind of file. */
const BUILT_IN: Record<Kind, Record<string, { name: string; ns: string }>> = {
  ooxml: { title: { name: 'dc:title', ns: DC }, author: { name: 'dc:creator', ns: DC }, subject: { name: 'dc:subject', ns: DC }, keywords: { name: 'cp:keywords', ns: CP } },
  odf: { title: { name: 'dc:title', ns: DC }, author: { name: 'meta:initial-creator', ns: ODF_META }, subject: { name: 'dc:subject', ns: DC }, keywords: { name: 'meta:keyword', ns: ODF_META } },
};
/** The property set every custom property of an Office file is in. */
const FMTID = '{D5CDD505-2E9C-101B-9397-08002B2CF9AE}';

/** The parts that hold the properties, or name the part that does: what a change to the properties alone changes. */
const propertyParts = (parts: Parts, kind: Kind) => new Set(kind === 'odf' ? [META, MANIFEST] : [CUSTOM, coreOf(parts), TYPES, RELS]);

/** Where a Word, Excel or PowerPoint file keeps its built-in properties: as it says, else where Office puts them. */
function coreOf(parts: Parts): string {
  const relation = parts[RELS] && new RegExp(`<Relationship\\b[^>]*Type="${CORE_REL.replace(/[.]/g, '\\.')}"[^>]*>`).exec(strFromU8(parts[RELS]))?.[0];
  return (relation && attr(relation, 'Target')?.replace(/^\//, '')) || CORE;
}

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

/** An element, whatever its value: `<dc:title>…</dc:title>`, or empty. */
const element = (name: string) => new RegExp(`<${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</${name}>)`, 'g');

/** The fields a part keeps as built-in properties, those with a value: keywords a list, however they are kept. */
function readBuiltIn(xml: string, kind: Kind): Properties {
  const out: Properties = {};
  for (const [field, { name }] of Object.entries(BUILT_IN[kind])) {
    const values = [...xml.matchAll(element(name))].map((m) => unescape(m[1] ?? '').trim()).filter(Boolean);
    const words = values.flatMap((v) => v.split(/[,;]/)).map((v) => v.trim()).filter(Boolean);
    if (values.length) out[field] = field === 'keywords' ? words : values[0]!;
  }
  return out;
}

/** The part with these built-in properties, in place of those it had, before its end. */
function writeBuiltIn(xml: string, props: Properties, kind: Kind, end: string): string {
  const entries = Object.entries(BUILT_IN[kind]).flatMap(([field, { name, ns }]) => {
    xml = xml.replace(element(name), '');
    const value = props[field];
    if (value === undefined) return [];
    // An OpenDocument file has an element for each keyword; the others, one of them all.
    const values = Array.isArray(value) ? (kind === 'odf' ? value : [value.join(', ')]) : [String(value)];
    return values.map((v) => `<${name} xmlns:${name.split(':')[0]}="${ns}">${escape(v)}</${name}>`);
  }).join('');
  return xml.replace(end, () => `${entries}${end}`);
}

/** The fields kept as properties of one's own, not built in. */
const customOf = (props: Properties, kind: Kind): Properties => Object.fromEntries(Object.entries(props).filter(([field]) => !Object.hasOwn(BUILT_IN[kind], field)));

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
  const core = parts[coreOf(parts)];
  return { ...out, ...(core ? readBuiltIn(strFromU8(core), 'ooxml') : {}) };
}

function readOdf(parts: Parts): Properties {
  const out: Properties = {};
  const xml = parts[META] ? strFromU8(parts[META]) : '';
  for (const m of xml.matchAll(/<meta:user-defined\b([^>]*?)(?:\/>|>([\s\S]*?)<\/meta:user-defined>)/g)) {
    const name = attr(m[1]!, 'meta:name');
    if (!name) continue;
    out[name] = valueOf(attr(m[1]!, 'meta:value-type') ?? 'string', unescape(m[2] ?? ''));
  }
  return { ...out, ...readBuiltIn(xml, 'odf') };
}

/** The properties in an Office file's bytes, its own four among them ({} for none); null where the bytes are not one it reads. */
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
    if (key === 'keywords') out[key] = (Array.isArray(v) ? v.map(String) : String(v).split(/[,;]/)).map((w) => w.trim()).filter(Boolean);
    else if (key === 'author' && Array.isArray(v) && v.every((a) => typeof a === 'string')) out[key] = v.join('; ');
    else if (v instanceof Date) out[key] = v.toISOString().slice(0, 10);
    else if (typeof v === 'string' || typeof v === 'boolean') out[key] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
    else throw new Error(`“${key}” has more than one value. An Office file’s property takes one.`);
  }
  return out;
}

/** A part named in the file (`[Content_Types].xml`, `_rels/.rels`), once; not there, no longer. */
function namePart(parts: Parts, part: string, type: string, rel: string): void {
  const there = !!parts[part];
  let types = strFromU8(parts[TYPES]!);
  let rels = parts[RELS] ? strFromU8(parts[RELS]) : null;
  const override = new RegExp(`<Override\\b[^>]*PartName="/${part.replace(/[.]/g, '\\.')}"[^>]*/>`);
  const relation = new RegExp(`<Relationship\\b[^>]*Type="${rel.replace(/[.]/g, '\\.')}"[^>]*/>`);
  if (!there) {
    types = types.replace(override, '');
    if (rels !== null) rels = rels.replace(relation, '');
  } else {
    if (!override.test(types)) types = types.replace(/<\/Types>\s*$/, `<Override PartName="/${part}" ContentType="${type}"/></Types>`);
    rels ??= '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    if (!relation.test(rels)) {
      const ids = new Set([...rels.matchAll(/\bId="([^"]*)"/g)].map((m) => m[1]));
      let n = 1;
      while (ids.has(`rId${n}`)) n++;
      rels = rels.replace(/<\/Relationships>\s*$/, `<Relationship Id="rId${n}" Type="${rel}" Target="${part}"/></Relationships>`);
    }
  }
  parts[TYPES] = strToU8(types);
  if (rels !== null) parts[RELS] = strToU8(rels);
}

function writeOoxml(parts: Parts, props: Properties): void {
  const custom = customOf(props, 'ooxml');
  const names = Object.keys(custom);
  const entries = names.map((name, i) => {
    const v = custom[name]!;
    const value = typeof v === 'boolean' ? `<vt:bool>${v}</vt:bool>`
      : typeof v === 'number' ? (Number.isInteger(v) && Math.abs(v) < 2 ** 31 ? `<vt:i4>${v}</vt:i4>` : `<vt:r8>${v}</vt:r8>`)
      : `<vt:lpwstr>${escape(String(v))}</vt:lpwstr>`;
    return `<property fmtid="${FMTID}" pid="${i + 2}" name="${escape(name)}">${value}</property>`;
  });
  if (names.length) parts[CUSTOM] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">${entries.join('')}</Properties>`);
  else delete parts[CUSTOM];
  namePart(parts, CUSTOM, CUSTOM_TYPE, CUSTOM_REL);

  // The built-in ones, their part made only where there is one to keep.
  const at = coreOf(parts);
  if (!parts[at] && names.length === Object.keys(props).length) return;
  const core = parts[at] ? strFromU8(parts[at]) : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="${CP}"></cp:coreProperties>`;
  parts[at] = strToU8(writeBuiltIn(core.replace(/<cp:coreProperties\b([^>]*)\/>/, '<cp:coreProperties$1></cp:coreProperties>'), props, 'ooxml', '</cp:coreProperties>'));
  namePart(parts, at, CORE_TYPE, CORE_REL);
}

function writeOdf(parts: Parts, props: Properties): void {
  const entries = Object.entries(customOf(props, 'odf')).map(([name, v]) => {
    const kind = typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'float' : 'string';
    return `<meta:user-defined meta:name="${escape(name)}" meta:value-type="${kind}">${escape(String(v))}</meta:user-defined>`;
  }).join('');
  let meta = parts[META] ? strFromU8(parts[META]) : null;
  if (meta === null) {
    if (!Object.keys(props).length) return;
    meta = '<?xml version="1.0" encoding="UTF-8"?>\n<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2"><office:meta></office:meta></office:document-meta>';
    if (parts[MANIFEST]) {
      const manifest = strFromU8(parts[MANIFEST]);
      if (!/manifest:full-path="meta\.xml"/.test(manifest)) parts[MANIFEST] = strToU8(manifest.replace(/<\/manifest:manifest>\s*$/, '<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/></manifest:manifest>'));
    }
  }
  meta = meta.replace(/<meta:user-defined\b[^>]*?(?:\/>|>[\s\S]*?<\/meta:user-defined>)/g, '');
  meta = meta.replace(/<office:meta\s*\/>/, '<office:meta></office:meta>').replace('</office:meta>', () => `${entries}</office:meta>`);
  meta = writeBuiltIn(meta, props, 'odf', '</office:meta>');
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
 * The file with these fields its properties, every one it had replaced; the rest of it as it was. Throws, in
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
  return ka.length === Object.keys(b).length && ka.every((k) => Object.is(a[k], b[k]) || (Array.isArray(a[k]) && String(a[k]) === String(b[k])));
};

/**
 * What LibreOffice saved (`saved`), with the properties of the file as it is on the disk (`disk`): the disk's are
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
 * What a file holds besides its properties, as parts by name, for telling whether it changed elsewhere in
 * anything else: two files whose properties alone differ give the same. Every part but those that hold the properties,
 * or name the part that does, in order of name; the whole bytes where they are not a file of parts.
 */
export function contentParts(bytes: Uint8Array): Uint8Array[] {
  const found = partsOf(bytes);
  if (!found) return [bytes];
  const skip = propertyParts(found.parts, found.kind);
  return Object.keys(found.parts).filter((n) => !skip.has(n)).sort().flatMap((n) => [strToU8(`${n}\0${found.parts[n]!.length}\0`), found.parts[n]!]);
}
