// The words of Office documents, as search finds them (1113).
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { officeText } from '../src/text.js';
import { tinyDocx, tinyOdp, tinyOds, tinyXlsx } from './files.js';

const zipped = (parts: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(parts).map(([name, xml]) => [name, strToU8(xml)])));
const text = async (bytes: Uint8Array) => (await officeText(bytes)).text;

describe('officeText', () => {
  it("reads a Word document's paragraphs, tabs and lines, and its notes after them", async () => {
    expect(await text(tinyDocx('Tea & salt', 'müde'))).toBe('Tea & salt\nmüde\n');
    const doc = '<w:document><w:body><w:p><w:r><w:t>One</w:t><w:tab/><w:t>two</w:t><w:br/><w:t>three</w:t></w:r></w:p></w:body></w:document>';
    expect(await text(zipped({ 'word/footnotes.xml': '<w:footnotes><w:p><w:t>A note.</w:t></w:p></w:footnotes>', 'word/document.xml': doc }))).toBe('One\ttwo\nthree\nA note.\n');
  });

  it('leaves out what was deleted, a field’s code and what is drawn again for older programs', async () => {
    const doc =
      '<w:p><w:t>Kept</w:t><w:del><w:r><w:delText>gone</w:delText></w:r></w:del><w:instrText>PAGE</w:instrText>' +
      '<mc:AlternateContent><mc:Choice><w:t> box</w:t></mc:Choice><mc:Fallback><w:t> box</w:t></mc:Fallback></mc:AlternateContent></w:p>';
    expect(await text(zipped({ 'word/document.xml': doc }))).toBe('Kept box\n');
  });

  it("reads a spreadsheet's words, a row a line, and not its numbers", async () => {
    const sheets = [{ name: 'S', rows: [['Tea', 12, 'green'], [3, 4], ['Salt']] }];
    expect((await text(tinyXlsx(sheets))).trim()).toBe('Tea\tgreen\n\nSalt');
    expect((await text(tinyOds(sheets))).trim()).toBe('Tea\tgreen\n\nSalt');
  });

  it("reads a workbook's shared strings by their number, without how each is said, and a formula's words", async () => {
    const parts = {
      'xl/sharedStrings.xml': '<sst><si><t>first</t></si><si><r><t>two </t></r><r><t>stretches</t></r><rPh><t>said</t></rPh></si></sst>',
      'xl/worksheets/sheet10.xml': '<worksheet><row><c t="s"><v>0</v></c></row></worksheet>',
      'xl/worksheets/sheet2.xml': '<worksheet><row><c t="s"><v>1</v></c><c t="str"><f>A1</f><v>made</v></c><c><v>7</v></c></row></worksheet>',
    };
    expect(await text(zipped(parts))).toBe('two stretches\tmade\nfirst\n');
  });

  it("reads a presentation's slides by number, then what is said with them", async () => {
    const slide = (words: string) => `<p:sld><a:p><a:r><a:t>${words}</a:t></a:r></a:p></p:sld>`;
    const parts = { 'ppt/notesSlides/notesSlide1.xml': slide('say this'), 'ppt/slides/slide10.xml': slide('ten'), 'ppt/slides/slide2.xml': slide('two') };
    expect(await text(zipped(parts))).toBe('two\nten\nsay this\n');
    expect(await text(tinyOdp([{ name: 'A', text: 'Hello' }]))).toBe('Hello\n');
  });

  it('reads an OpenDocument text without its comments or its deleted text', async () => {
    const body =
      '<office:text><text:tracked-changes><text:p>gone</text:p></text:tracked-changes><text:h>Title</text:h>\n  ' +
      '<text:p>One<text:s text:c="2"/>two<office:annotation><text:p>a comment</text:p></office:annotation><text:line-break/>three</text:p></office:text>';
    expect(await text(zipped({ 'content.xml': body }))).toBe('Title\nOne  two\nthree\n');
  });

  it('refuses what is no Office file, and stops when told', async () => {
    await expect(officeText(strToU8('not a zip'))).rejects.toThrow();
    const stop = new AbortController();
    stop.abort();
    await expect(officeText(tinyDocx('words'), { signal: stop.signal })).rejects.toThrow();
  });
});
