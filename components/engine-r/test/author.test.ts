// The person exporting named as the author in what R made (0458, 1000 M5): in each format's own details, where the file
// names none; what the render's process left there read only where it is a plain file.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { finishedOutput } from '../src/author.js';

describe('what R made, named', () => {
  let scratch: string;
  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), 'kuraa-r-author-'));
    mkdirSync(join(scratch, 'out'));
  });
  afterEach(() => rmSync(scratch, { recursive: true, force: true }));

  const NAME = 'Ada $& <L>';
  const named = async (format: string, bytes: Uint8Array | string) => {
    writeFileSync(join(scratch, 'out', `document.${format}`), bytes);
    const output = await finishedOutput(scratch, `out/document.${format}`, format, { author: NAME });
    return { output, bytes: new Uint8Array(readFileSync(join(scratch, output))) };
  };
  const core = (creator: string) => zipSync({ 'docProps/core.xml': strToU8(`<cp:coreProperties xmlns:dc="d">${creator}</cp:coreProperties>`) });
  const book = (more: string) => zipSync({ mimetype: strToU8('application/epub+zip'), 'META-INF/container.xml': strToU8('<rootfile full-path="b.opf"/>'), 'b.opf': strToU8(`<metadata>${more}</metadata>`) });

  it('names its author in each format', async () => {
    expect(strFromU8((await named('html', '<html><head></head></html>')).bytes)).toContain('<meta name="author" content="Ada $&amp; &lt;L&gt;" />');
    for (const creator of ['<dc:creator></dc:creator>', '<dc:creator/>', '']) {
      expect(strFromU8(unzipSync((await named('docx', core(creator))).bytes)['docProps/core.xml']!)).toContain('<dc:creator>Ada $&amp; &lt;L&gt;</dc:creator></cp:coreProperties>');
    }
    const epub = (await named('epub', book(''))).bytes;
    expect(strFromU8(epub.subarray(30, 58))).toBe('mimetypeapplication/epub+zip');
    expect(strFromU8(unzipSync(epub)['b.opf']!)).toContain('>Ada $&amp; &lt;L&gt;</dc:creator>');
    const pdf = await PDFDocument.create();
    pdf.addPage();
    expect((await PDFDocument.load((await named('pdf', await pdf.save())).bytes)).getAuthor()).toBe(NAME);
  });

  it('leaves a file that names one, and one it cannot read, as it is', async () => {
    const own = (format: string) => ({ output: `out/document.${format}` });
    expect(await named('html', '<head><meta name="author" content="Grace"></head>')).toMatchObject(own('html'));
    expect(await named('docx', core('<dc:creator>Grace</dc:creator>'))).toMatchObject(own('docx'));
    expect(await named('epub', book('<dc:creator>Grace</dc:creator>'))).toMatchObject(own('epub'));
    expect(await named('docx', 'no zip')).toMatchObject(own('docx'));
    expect(await named('odt', 'another')).toMatchObject(own('odt'));
  });

  it('reads through no link the document\'s code left where its output should be', async () => {
    const secret = join(scratch, 'secret.html');
    writeFileSync(secret, '<head></head>SECRET');
    symlinkSync(secret, join(scratch, 'out', 'document.html'));
    expect(await finishedOutput(scratch, 'out/document.html', 'html', { author: NAME })).toBe('out/document.html');
    mkdirSync(join(scratch, 'elsewhere'));
    writeFileSync(join(scratch, 'elsewhere', 'document.html'), '<head></head>SECRET');
    symlinkSync(join(scratch, 'elsewhere'), join(scratch, 'linked'));
    expect(await finishedOutput(scratch, 'linked/document.html', 'html', { author: NAME })).toBe('linked/document.html');
    expect(readdirSync(scratch).filter((f) => f.startsWith('finished-'))).toEqual([]);
  });
});
