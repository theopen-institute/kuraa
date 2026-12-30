// The fonts an office document is drawn with beyond LibreOffice's own (0765): those it names, found on this computer
// or fetched from Google Fonts' open fonts (once), and carried to a running LibreOffice by a document of their own.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { fontCarrier } from '../src/engine/host-engine.js';
import { OfficeFonts, familiesNamed, googleFontUrls, googleQuery, sfntFamilies } from '../src/fonts.js';

/** A font as little as its family's name: a TrueType header and a 'name' table naming it (Windows, UTF-16). */
function font(family: string): Uint8Array {
  const name = Buffer.from(family, 'utf16le').swap16();
  const table = Buffer.alloc(6 + 12 + name.length);
  table.writeUInt16BE(0, 0);
  table.writeUInt16BE(1, 2);
  table.writeUInt16BE(18, 4);
  [3, 1, 0x409, 1, name.length, 0].forEach((v, i) => table.writeUInt16BE(v, 6 + i * 2));
  name.copy(table, 18);
  const head = Buffer.alloc(12 + 16);
  head.writeUInt32BE(0x00010000, 0);
  head.writeUInt16BE(1, 4);
  head.write('name', 12, 'latin1');
  head.writeUInt32BE(28, 20);
  head.writeUInt32BE(table.length, 24);
  return new Uint8Array(Buffer.concat([head, table]));
}

const read = (b: Uint8Array) => (at: number, n: number) => b.subarray(at, at + n);

let dirs: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-fonts-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

describe('the fonts a document names', () => {
  it("are read from Word's font table and runs, DrawingML's Latin typefaces, Excel's fonts and OpenDocument's faces", () => {
    const docx = zipSync({
      'word/fontTable.xml': strToU8('<w:fonts><w:font w:name="Lato"><w:panose1/></w:font><w:font w:name="Calibri"/></w:fonts>'),
      'word/document.xml': strToU8('<w:body><w:bookmarkStart w:name="_GoBack"/><w:rFonts w:ascii="Montserrat Light" w:hAnsi="Montserrat Light" w:cs="Noto Sans Devanagari"/><w:rFonts w:asciiTheme="minorHAnsi"/></w:body>'),
      'word/theme/theme1.xml': strToU8('<a:minorFont><a:latin typeface="+mn-lt"/><a:ea typeface=""/><a:font script="Jpan" typeface="Yu Mincho"/><a:latin typeface="Open Sans"/></a:minorFont>'),
      'word/media/notes.xml': strToU8('<w:rFonts w:ascii="Not Read"/>'),
    });
    expect(familiesNamed(docx).sort()).toEqual(['Calibri', 'Lato', 'Montserrat Light', 'Noto Sans Devanagari', 'Open Sans']);
    const xlsx = zipSync({ 'xl/styles.xml': strToU8('<fonts><font><sz val="11"/><name val="Roboto"/></font></fonts><cellStyles><cellStyle name="Normal"/></cellStyles>') });
    expect(familiesNamed(xlsx)).toEqual(['Roboto']);
    const odt = zipSync({ 'content.xml': strToU8('<office:font-face-decls><style:font-face style:name="Open Sans" svg:font-family="&apos;Open Sans&apos;"/></office:font-face-decls>') });
    expect(familiesNamed(odt)).toEqual(['Open Sans']);
  });

  it('are none in a file that is not a zip (an old binary .doc)', () => {
    expect(familiesNamed(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3]))).toEqual([]);
  });
});

describe("a font file's families", () => {
  it("are read from its 'name' table", () => {
    expect(sfntFamilies(read(font('Lato Light')))).toEqual(['Lato Light']);
  });

  it('are none in what is not a font', () => {
    expect(sfntFamilies(read(strToU8('<!doctype html><title>Not found</title>')))).toEqual([]);
  });
});

describe('Google Fonts', () => {
  it('is asked for a family in regular, bold and their italics, and for a weight its name ends in', () => {
    expect(googleQuery('Open Sans')).toEqual({ family: 'Open Sans', styles: '400,400i,700,700i' });
    expect(googleQuery('Lato Light')).toEqual({ family: 'Lato', styles: '300,300i' });
    expect(googleQuery('Montserrat Semi Bold')).toEqual({ family: 'Montserrat', styles: '600,600i' });
    expect(googleQuery('Black')).toEqual({ family: 'Black', styles: '400,400i,700,700i' });
  });

  it('gives only its open fonts, never the fonts it is licensed to show in its own apps', () => {
    const css = `@font-face { src: url(https://fonts.gstatic.com/s/lato/v25/S6uyw4BMUTPHvxk.ttf) format('truetype'); }
      @font-face { src: url(https://fonts.gstatic.com/l/font?kit=J7afnpV-BGlaFfdAhLEY7g&skey=a1&v=v15) format('truetype'); }`;
    expect(googleFontUrls(css)).toEqual(['https://fonts.gstatic.com/s/lato/v25/S6uyw4BMUTPHvxk.ttf']);
  });
});

describe('the fonts a document is drawn with', () => {
  function setUp(google: Record<string, string>) {
    const folder = temp();
    mkdirSync(join(folder, 'Supplemental'));
    writeFileSync(join(folder, 'Supplemental', 'Georgia.ttf'), font('Georgia'));
    const asked: string[] = [];
    const fetch = (async (url: string) => {
      asked.push(url);
      const family = /family=([^:]+)/.exec(url)?.[1]?.replace(/\+/g, ' ');
      if (url.startsWith('https://fonts.googleapis.com/')) {
        const file = family && google[family];
        return file ? new Response(`@font-face { src: url(https://fonts.gstatic.com/s/x/v1/${file}.ttf) format('truetype'); }`) : new Response('', { status: 400 });
      }
      return new Response(Buffer.from(font(decodeURIComponent(url.slice(url.lastIndexOf('/') + 1, -4)))));
    }) as typeof globalThis.fetch;
    const cache = temp();
    const make = () => new OfficeFonts({ libreoffice: () => null, cache, log: () => undefined, folders: [folder], fetch });
    return { make, asked, cache };
  }
  const doc = (...fonts: string[]) => zipSync({ 'word/fontTable.xml': strToU8(fonts.map((f) => `<w:font w:name="${f}"/>`).join('')) });

  it("are this computer's first, then Google Fonts', each fetched once and kept", async () => {
    const { make, asked, cache } = setUp({ Lato: 'Lato' });
    const files = await make().forDocument(doc('Georgia', 'Lato', 'Wingdings'));
    expect(files.map((f) => f.family)).toEqual(['Georgia', 'Lato']);
    expect(sfntFamilies(read(readFileSync(files[1]!.path)))).toEqual(['Lato']);
    expect(asked.filter((u) => u.includes('googleapis')).map((u) => /family=([^:]+)/.exec(u)?.[1])).toEqual(['Lato', 'Wingdings']);
    // Another host process, the same computer: Lato kept, Wingdings known not to be there.
    asked.length = 0;
    const again = await make().forDocument(doc('Lato', 'Wingdings'));
    expect(again.map((f) => f.family)).toEqual(['Lato']);
    expect(asked).toEqual([]);
    expect(Object.keys(JSON.parse(readFileSync(join(cache, 'google.json'), 'utf8')) as object).sort()).toEqual(['lato', 'wingdings']);
  });

  it('are not asked of Google Fonts where its fetching is off, those fetched before still used', async () => {
    const { make, asked } = setUp({ Lato: 'Lato', Inter: 'Inter' });
    const fonts = make();
    await fonts.forDocument(doc('Lato'));
    asked.length = 0;
    expect((await fonts.forDocument(doc('Lato', 'Inter'), false)).map((f) => f.family)).toEqual(['Lato']);
    expect(asked).toEqual([]);
  });

  it('opens a document without waiting long for Google Fonts, keeping what comes for the next time', async () => {
    const cache = temp();
    let answer: (r: Response) => void = () => undefined;
    const fetch = ((url: string) => url.includes('googleapis')
      ? new Promise<Response>((resolve) => { answer = resolve; })
      : Promise.resolve(new Response(Buffer.from(font('Lato'))))) as typeof globalThis.fetch;
    const fonts = new OfficeFonts({ libreoffice: () => null, cache, log: () => undefined, folders: [], fetch, waitMs: 20 });
    expect(await fonts.forDocument(doc('Lato'))).toEqual([]);
    answer(new Response("@font-face { src: url(https://fonts.gstatic.com/s/lato/v1/Lato.ttf) format('truetype'); }"));
    await expect.poll(async () => (await fonts.forDocument(doc('Lato'))).map((f) => f.family)).toEqual(['Lato']);
  });
});

describe('fonts carried to a running LibreOffice', () => {
  it('are embedded in an OpenDocument text of their own, each face by a name of its own', () => {
    const folder = temp();
    writeFileSync(join(folder, 'a.ttf'), font('Lato'));
    writeFileSync(join(folder, 'b.otf'), font('Lato'));
    const parts = unzipSync(fontCarrier([{ path: join(folder, 'a.ttf'), family: 'Lato' }, { path: join(folder, 'b.otf'), family: 'Lato' }], 5));
    expect(Object.keys(parts)[0]).toBe('mimetype');
    expect(strFromU8(parts.mimetype!)).toBe('application/vnd.oasis.opendocument.text');
    expect(Object.keys(parts).filter((p) => p.startsWith('Fonts/'))).toEqual(['Fonts/0.ttf', 'Fonts/1.otf']);
    const content = strFromU8(parts['content.xml']!);
    expect(content).toContain('style:name="kuraa-5" svg:font-family="Lato"');
    expect(content).toContain('style:name="kuraa-6" svg:font-family="Lato"');
    expect(strFromU8(parts['META-INF/manifest.xml']!)).toContain('manifest:full-path="Fonts/1.otf"');
  });
});
