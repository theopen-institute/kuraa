// 0972 (security audit of 2026-12-20, F-4): a small office file whose parts say they unpack to gigabytes stopped each
// host that opened it, listed its fonts or showed its fields. Its parts are counted as they are listed, and the file
// refused past the bounds, before any is unpacked.
import { describe, expect, it } from 'vitest';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { familiesNamed } from '../src/fonts.js';
import { keptOffice } from '../src/kept.js';
import { readProperties } from '../src/properties.js';
import { OFFICE_ZIP_MOST, officeParts, OfficeZipTooLarge } from '../src/zip.js';

const THEME = '<a:theme><a:clrScheme><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1></a:clrScheme><a:fontScheme><a:majorFont><a:latin typeface="Aptos"/></a:majorFont></a:fontScheme></a:theme>';
const CUSTOM = '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="status"><vt:lpwstr>draft</vt:lpwstr></property></Properties>';

/** A .pptx of `slides` slides, each compressed; `claimed`: the size each slide's part says it unpacks to, in the zip's directory. */
function pptx(slides: number, claimed?: number): Uint8Array {
  const files: Zippable = {
    '[Content_Types].xml': strToU8('<Types><Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/></Types>'),
    'docProps/custom.xml': strToU8(CUSTOM),
    'ppt/theme/theme1.xml': strToU8(THEME),
  };
  for (let i = 1; i <= slides; i++) files[`ppt/slides/slide${i}.xml`] = [strToU8(`<p:sld><a:latin typeface="Slide ${i}"/></p:sld>`), { level: 9 }];
  const zip = zipSync(files);
  if (claimed === undefined) return zip;
  // Each slide's directory entry made to say it unpacks to `claimed` (as a part of one byte repeated would).
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  for (let at = 0; at + 46 <= zip.length; at++) {
    if (view.getUint32(at, true) !== 0x02014b50) continue;
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength));
    if (name.startsWith('ppt/slides/')) view.setUint32(at + 24, claimed, true);
  }
  return zip;
}

describe('an office file’s parts, within bounds', () => {
  it('reads a file within them, as before', () => {
    const file = pptx(3);
    expect(Object.keys(officeParts(file))).toHaveLength(6);
    expect(familiesNamed(file).sort()).toEqual(['Aptos', 'Slide 1', 'Slide 2', 'Slide 3']);
    expect(readProperties(file)).toEqual({ status: 'draft' });
    expect(keptOffice(file)).not.toBeNull();
  });

  it('refuses a file whose parts would unpack past them, before unpacking any', () => {
    // 200 slides each saying 30 MB: 6 GB, from a file of a few kilobytes.
    const bomb = pptx(200, 30 * 1024 * 1024);
    expect(bomb.length).toBeLessThan(100_000);
    expect(() => officeParts(bomb)).toThrow(OfficeZipTooLarge);
    const started = Date.now();
    expect(familiesNamed(bomb)).toEqual([]);
    expect(readProperties(bomb)).toBeNull();
    expect(keptOffice(bomb)).toBeNull();
    expect(Date.now() - started).toBeLessThan(5_000);
    // Too many parts, however small.
    expect(() => officeParts(pptx(20), undefined, { ...OFFICE_ZIP_MOST, parts: 10 })).toThrow(/more than 10 parts/);
    // Only what is kept counts: the fonts' parts alone, each under its own bound.
    expect(() => officeParts(pptx(20), (name) => name.startsWith('ppt/theme/'), { ...OFFICE_ZIP_MOST, bytes: 1_000 })).not.toThrow();
  });
});
