// An Office file's fields (0766): its custom properties, read and written in the file, the rest of it as it was.
import { describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { contentParts, readProperties, withPropertiesOf, writeProperties } from '../src/properties.js';
import { officeFile } from '../src/index.js';

const TYPES = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>';
const RELS = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
const docx = (more: Record<string, string> = {}) => zipSync({ '[Content_Types].xml': strToU8(TYPES), '_rels/.rels': strToU8(RELS), 'word/document.xml': strToU8('<w:document>Hello</w:document>'), ...Object.fromEntries(Object.entries(more).map(([k, v]) => [k, strToU8(v)])) });
const META = '<?xml version="1.0"?><office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"><office:meta><meta:generator>LibreOffice</meta:generator></office:meta></office:document-meta>';
const odt = (meta: string | null = META) => zipSync({
  mimetype: [strToU8('application/vnd.oasis.opendocument.text'), { level: 0 }],
  'content.xml': strToU8('<office:document-content>Hello</office:document-content>'),
  ...(meta === null ? {} : { 'meta.xml': strToU8(meta) }),
  'META-INF/manifest.xml': strToU8('<manifest:manifest><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/></manifest:manifest>'),
});

describe('an Office file’s custom properties (0766)', () => {
  it('reads none from a file that has none, and nothing from what is not an Office file', () => {
    expect(readProperties(docx())).toEqual({});
    expect(readProperties(odt())).toEqual({});
    expect(readProperties(strToU8('not a zip'))).toBeNull();
    expect(readProperties(zipSync({ 'a.txt': strToU8('a') }))).toBeNull();
  });

  it('reads Word’s kinds as text, numbers and yes or no', () => {
    const custom = '<Properties xmlns:vt="x"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="Status"><vt:lpwstr>Draft &amp; more</vt:lpwstr></property>'
      + '<property fmtid="f" pid="3" name="Pages"><vt:i4>12</vt:i4></property><property fmtid="f" pid="4" name="Checked"><vt:bool>true</vt:bool></property>'
      + '<property fmtid="f" pid="5" name="Due"><vt:filetime>2026-12-14T00:00:00Z</vt:filetime></property><property fmtid="f" pid="6" name="Empty"><vt:lpwstr/></property></Properties>';
    expect(readProperties(docx({ 'docProps/custom.xml': custom }))).toEqual({ Status: 'Draft & more', Pages: 12, Checked: true, Due: '2026-12-14T00:00:00Z', Empty: '' });
  });

  it('writes a Word file’s properties, naming their part, and reads them back; none takes the part away', () => {
    const written = writeProperties(docx(), { status: 'Draft <1>', pages: 3, ratio: 1.5, final: false, gone: null, none: [] });
    expect(readProperties(written)).toEqual({ status: 'Draft <1>', pages: 3, ratio: 1.5, final: false });
    const parts = unzipSync(written);
    expect(Object.keys(parts)[0]).toBe('[Content_Types].xml');
    expect(strFromU8(parts['word/document.xml']!)).toBe('<w:document>Hello</w:document>');
    expect(strFromU8(parts['[Content_Types].xml']!)).toContain('PartName="/docProps/custom.xml"');
    expect(strFromU8(parts['_rels/.rels']!)).toContain('Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"');
    // Written again: named once.
    const again = unzipSync(writeProperties(written, { status: 'Final' }));
    expect(strFromU8(again['[Content_Types].xml']!).match(/custom\.xml/g)).toHaveLength(1);
    expect(strFromU8(again['_rels/.rels']!).match(/custom-properties/g)).toHaveLength(1);
    expect(readProperties(writeProperties(written, { status: 'Final' }))).toEqual({ status: 'Final' });
    // None: the part and its names gone, the file as it was.
    const cleared = unzipSync(writeProperties(written, {}));
    expect(cleared['docProps/custom.xml']).toBeUndefined();
    expect(strFromU8(cleared['[Content_Types].xml']!)).toBe(TYPES);
    expect(strFromU8(cleared['_rels/.rels']!)).toBe(RELS);
  });

  it('writes an OpenDocument file’s properties in meta.xml, its mimetype first and not compressed', () => {
    const written = writeProperties(odt(), { Status: 'Draft', Pages: 3, Final: true });
    expect(readProperties(written)).toEqual({ Status: 'Draft', Pages: 3, Final: true });
    const parts = unzipSync(written);
    expect(Object.keys(parts)[0]).toBe('mimetype');
    // Stored: the name, then the type, as the first bytes after the local header (30 bytes and the name).
    expect(strFromU8(written.slice(38, 38 + 39))).toBe('application/vnd.oasis.opendocument.text');
    expect(strFromU8(parts['meta.xml']!)).toContain('<meta:generator>LibreOffice</meta:generator>');
    expect(readProperties(writeProperties(written, { Status: 'Final' }))).toEqual({ Status: 'Final' });
    // One with no meta.xml: made, and named in the manifest.
    const made = writeProperties(odt(null), { Status: 'Draft' });
    expect(readProperties(made)).toEqual({ Status: 'Draft' });
    expect(strFromU8(unzipSync(made)['META-INF/manifest.xml']!)).toContain('manifest:full-path="meta.xml"');
  });

  it('refuses a list or fields within a field, in words, and what is not an Office file', () => {
    expect(() => writeProperties(docx(), { authors: ['Ada', 'Grace'] })).toThrow(/“authors” has more than one value/);
    expect(() => writeProperties(odt(), { place: { city: 'Kathmandu' } })).toThrow(/“place”/);
    expect(() => writeProperties(strToU8('not a zip'), { a: 'b' })).toThrow(/properties can’t be changed/);
  });

  it('carries the disk’s properties into what LibreOffice saved, which tells apart only in them', () => {
    const disk = writeProperties(docx(), { status: 'Final' });
    const saved = docx({ 'word/document.xml': '<w:document>Hello, world</w:document>' });
    const carried = withPropertiesOf(saved, disk);
    expect(readProperties(carried)).toEqual({ status: 'Final' });
    expect(strFromU8(unzipSync(carried)['word/document.xml']!)).toBe('<w:document>Hello, world</w:document>');
    // Already the same: as saved.
    expect(withPropertiesOf(disk, disk)).toBe(disk);
    // Properties alone differ: the same content; the text differs: not.
    const flat = (b: Uint8Array) => contentParts(b).map((p) => strFromU8(p)).join('|');
    expect(flat(disk)).toBe(flat(docx()));
    expect(flat(saved)).not.toBe(flat(docx()));
  });

  it('is the Office type’s properties', async () => {
    const written = await officeFile.properties!.write(docx(), { status: 'Draft' });
    expect(await officeFile.properties!.read(written)).toEqual({ status: 'Draft' });
  });
});

describe('an Office file’s own title, author, subject and keywords (1116)', () => {
  const CORE = '<?xml version="1.0"?><cp:coreProperties xmlns:cp="c" xmlns:dc="d" xmlns:dcterms="t"><dc:title>Tides &amp; kelp</dc:title><dc:subject/><dc:creator>Ana Lima</dc:creator><cp:keywords>kelp, tides; shore</cp:keywords><cp:lastModifiedBy>Ben</cp:lastModifiedBy></cp:coreProperties>';
  const OWN = '<?xml version="1.0"?><office:document-meta xmlns:office="o" xmlns:meta="m" xmlns:dc="d"><office:meta><meta:generator>LibreOffice</meta:generator><dc:title>Tides</dc:title><meta:initial-creator>Ana Lima</meta:initial-creator><dc:creator>Ben</dc:creator><meta:keyword>kelp</meta:keyword><meta:keyword>tides</meta:keyword></office:meta></office:document-meta>';

  it('are read among its fields, keywords a list', () => {
    expect(readProperties(docx({ 'docProps/core.xml': CORE }))).toEqual({ title: 'Tides & kelp', author: 'Ana Lima', keywords: ['kelp', 'tides', 'shore'] });
    expect(readProperties(odt(OWN))).toEqual({ title: 'Tides', author: 'Ana Lima', keywords: ['kelp', 'tides'] });
  });

  it('are written where Word and LibreOffice keep them, who changed it last left as it was', () => {
    const fields = { title: 'Shores <2>', subject: 'Coasts $& more', keywords: ['a', 'b'], status: 'Draft' };
    const word = writeProperties(docx({ 'docProps/core.xml': CORE }), fields);
    expect(readProperties(word)).toEqual(fields);
    const core = strFromU8(unzipSync(word)['docProps/core.xml']!);
    expect(core).toContain('<cp:lastModifiedBy>Ben</cp:lastModifiedBy>');
    expect(core).not.toContain('Ana Lima');
    expect(core.match(/<dc:title/g)).toHaveLength(1);
    const open = writeProperties(odt(OWN), fields);
    expect(readProperties(open)).toEqual(fields);
    const meta = strFromU8(unzipSync(open)['meta.xml']!);
    expect(meta).toContain('<dc:creator>Ben</dc:creator>');
    expect(meta.match(/<meta:keyword/g)).toHaveLength(2);
    expect(readProperties(writeProperties(word, {}))).toEqual({});
  });

  it('have their part made and named where the file had none, and only then', () => {
    const parts = unzipSync(writeProperties(docx(), { title: 'New', author: ['Ana', 'Ben'] }));
    expect(strFromU8(parts['[Content_Types].xml']!)).toContain('PartName="/docProps/core.xml"');
    expect(strFromU8(parts['_rels/.rels']!)).toContain('Target="docProps/core.xml"');
    expect(parts['docProps/custom.xml']).toBeUndefined();
    expect(readProperties(zipSync(parts))).toEqual({ title: 'New', author: 'Ana; Ben' });
    expect(unzipSync(writeProperties(docx(), { status: 'Draft' }))['docProps/core.xml']).toBeUndefined();
  });

  it('kept elsewhere in the file, as it says, are found there; changed alone, the file holds the same', () => {
    const rels = RELS.replace('</Relationships>', '<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="/package/core.psmdcp"/></Relationships>');
    const file = docx({ '_rels/.rels': rels, 'package/core.psmdcp': CORE });
    expect(readProperties(file)).toMatchObject({ title: 'Tides & kelp' });
    const changed = writeProperties(file, { title: 'Other' });
    expect(unzipSync(changed)['docProps/core.xml']).toBeUndefined();
    expect(readProperties(changed)).toEqual({ title: 'Other' });
    expect(contentParts(changed)).toEqual(contentParts(file));
  });
});
