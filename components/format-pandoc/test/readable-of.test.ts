// A Pandoc document read as a reader sees it by its type (0298: the kernel's `readableOf`, from the type's parse and
// source map), as Markdown's syntax read it before: its header, marks and addresses left out, each character where it
// is in the source.
import { describe, expect, it } from 'vitest';
import { readable, readableOf } from '@kuraa-writer/kernel/readable';
import { pandocMarkdown } from '../src/index.js';

const MD = '---\ntitle: Notes\n---\n\n# A heading\n\n- a **bold** item[^1] and [a link](https://example.org)\n\n[^1]: The note.\n';

describe('readableOf', () => {
  it('leaves out what is not read: the header, heading and list marks, emphasis, footnote marks, a link’s address', () => {
    const r = readableOf(pandocMarkdown, MD);
    expect(r.text).toBe('A heading a bold item and a link The note.');
    // As Markdown's syntax reads it, but for the space it left at the end.
    expect(r.text).toBe(readable(MD).text.trim());
    expect(r.at).toHaveLength(r.text.length);
    // Each character read where it is in the source.
    for (const [i, ch] of [...r.text].entries()) if (ch !== ' ') expect(MD[r.at[i]!]).toBe(ch);
  });

  it('reads typography plain, as `readable` does, still where it is', () => {
    const src = 'She said “it’s late” — and left…\n';
    const r = readableOf(pandocMarkdown, src);
    expect(r.text).toBe('She said "it\'s late" - and left...');
    expect(src[r.at[r.text.indexOf('"')]!]).toBe('“');
  });

  it('reads nothing of a document that is only a header', () => {
    expect(readableOf(pandocMarkdown, '---\ntitle: Only\n---\n')).toEqual({ text: '', at: [] });
  });
});
