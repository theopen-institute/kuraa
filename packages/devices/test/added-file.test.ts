// A file dropped on a device's folder (0720): told by its bytes, named as the tablet shows it.
import { describe, expect, it } from 'vitest';
import { addedName, fileFormat, MOST_NAME } from '../src/added-file.js';

const bytes = (...parts: (string | number[])[]) => new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...new TextEncoder().encode(p)] : p)));
const zip = (first: string) => bytes('PK', [3, 4], new Array(26).fill(0), first);

describe('a file dropped on a device (0720)', () => {
  it('is a PDF or an EPUB by its bytes, never by its name alone', () => {
    expect(fileFormat(bytes('%PDF-1.7\n'), 'a.pdf')).toBe('pdf');
    // Within its first kilobyte, as readers take it; not after.
    expect(fileFormat(bytes('\n'.repeat(500), '%PDF-1.4'), 'x')).toBe('pdf');
    expect(fileFormat(bytes(' '.repeat(2000), '%PDF-1.4'), 'x.pdf')).toBeNull();
    expect(fileFormat(zip('mimetypeapplication/epub+zip'), 'book')).toBe('epub');
    // A zip not saying so, named an EPUB: as the tablet would take it.
    expect(fileFormat(zip('OEBPS/content.opf'), 'Book.EPUB')).toBe('epub');
    expect(fileFormat(zip('word/document.xml'), 'report.docx')).toBeNull();
    expect(fileFormat(bytes('<html>'), 'page.pdf')).toBeNull();
    expect(fileFormat(new Uint8Array(), 'empty.pdf')).toBeNull();
  });

  it('is named by its file, without its extension or folders', () => {
    expect(addedName('Reading list.pdf')).toBe('Reading list');
    expect(addedName('A Book.EPUB')).toBe('A Book');
    expect(addedName('/Users/me/Papers/paper.v2.pdf')).toBe('paper.v2');
    expect(addedName('C:\\Papers\\notes.pdf')).toBe('notes');
    expect(addedName('.pdf')).toBe('.pdf');
    expect(addedName('   ')).toBe('Untitled');
    expect([...addedName(`${'é'.repeat(300)}.pdf`)]).toHaveLength(MOST_NAME);
  });
});
