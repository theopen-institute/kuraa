// An OpenDocument text's comments, kept as it is converted (1116).
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { pandocRenderer } from '../src/index.js';
import { pandocWasm } from '../src/where.js';
import { markOdtComments } from '../src/odt-comments.js';

const comment = (name: string, by: string, says: string, more = '') =>
  `<office:annotation office:name="${name}"${more}><dc:creator>${by}</dc:creator><dc:date>2024-01-05T10:00:00</dc:date>${says}</office:annotation>`;
const end = (name: string) => `<office:annotation-end office:name="${name}"/>`;
const odt = (text: string) => zipSync({
  mimetype: [strToU8('application/vnd.oasis.opendocument.text'), { level: 0 }],
  'content.xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:loext="urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0"><office:body><office:text>${text}</office:text></office:body></office:document-content>`),
  'styles.xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"><office:font-face-decls/><office:styles/><office:automatic-styles/><office:master-styles/></office:document-styles>'),
  'META-INF/manifest.xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/></manifest:manifest>'),
});
// As LibreOffice writes a thread: the reply first, both on the same words; and a comment at a point.
const TEXT = `<text:p>We came to ${comment('b', 'Ben', '<text:p>The old one * really.</text:p><text:p>Ask.</text:p>', ' loext:parent-name="a" loext:resolved="true"')}`
  + `${comment('a', 'Ada &amp; Co', '<text:p>Which one?</text:p>', ' loext:resolved="true"')}the harbour${end('a')}${end('b')}.</text:p><text:p>A point${comment('c', 'Ada', '<text:p>Here?</text:p>')} only.</text:p>`;

describe('an OpenDocument text’s comments (1116)', () => {
  it('are marked where they are, with who, when, what they answer and whether they are resolved', () => {
    const marked = markOdtComments(odt(TEXT))!;
    expect(marked.comments).toEqual([
      { id: '0', author: 'Ben', date: '2024-01-05T10:00:00', replyTo: '1' },
      { id: '1', author: 'Ada & Co', date: '2024-01-05T10:00:00', resolved: true },
      { id: '2', author: 'Ada', date: '2024-01-05T10:00:00' },
    ]);
    const xml = strFromU8(unzipSync(marked.bytes)['content.xml']!);
    expect(xml).toContain('We came to ⟦c:0⟧⟦c:1⟧the harbour⟦/c:1⟧⟦/c:0⟧.');
    expect(xml).toContain('A point⟦c:2⟧⟦/c:2⟧ only.');
    expect(xml).not.toContain('office:annotation');
  });

  it('are none where there are none, on deleted words alone, or in what is not one', () => {
    expect(markOdtComments(odt('<text:p>Plain.</text:p>'))).toBeNull();
    expect(markOdtComments(odt(`<text:tracked-changes><text:p>Gone${comment('a', 'Ada', '<text:p>Why?</text:p>')}</text:p></text:tracked-changes><text:p>Plain.</text:p>`))).toBeNull();
    expect(markOdtComments(strToU8('not a zip'))).toBeNull();
  });
});

describe.skipIf(!pandocWasm())('an .odt with comments, converted', () => {
  it('keeps them, their words as Markdown, and leaves them out unasked', async () => {
    const convert = async (comments: boolean) => {
      const s = mkdtempSync(join(tmpdir(), 'kuraa-odt-'));
      writeFileSync(join(s, 'in.odt'), odt(TEXT));
      const ctx = { scratch: s, workspace: s, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {} };
      return pandocRenderer.convert!(ctx as never, { input: join(s, 'in.odt'), ...(comments ? { comments } : {}) });
    };
    const [kept, plain] = await Promise.all([convert(true), convert(false)]);
    expect(kept, kept.log).toMatchObject({ ok: true });
    expect(kept.markdown?.trim()).toBe('We came to ⟦c:0⟧⟦c:1⟧the harbour⟦/c:1⟧⟦/c:0⟧.\n\nA point⟦c:2⟧⟦/c:2⟧ only.');
    expect(kept.comments?.map((c) => c.body)).toEqual(['The old one \\* really.\n\nAsk.', 'Which one?', 'Here?']);
    expect(plain.markdown?.trim()).toBe('We came to the harbour.\n\nA point only.');
    expect(plain.comments).toBeUndefined();
  });
});
