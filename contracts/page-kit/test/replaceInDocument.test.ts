// Part of an open document's text replaced (0907): its source positions checked, its surface's `replaceRange` asked,
// or its text read, changed and given back in the one step where a surface made before 1.1 gives none.
import { describe, expect, it } from 'vitest';
import { replaceInDocument, splicedText, type OpenDocument } from '@kuraa-writer/page-kit';

/** An open document of a surface made before `replaceRange`: its text, and what it was made to read. */
function olderSurface(text: string | null): OpenDocument & { replaced: string[] } {
  let now = text;
  const replaced: string[] = [];
  return {
    replaced,
    text: () => now,
    replaceText: (t: string) => {
      if (now === null) return false;
      replaced.push(t);
      now = t;
      return true;
    },
  } as unknown as OpenDocument & { replaced: string[] };
}

describe('splicedText', () => {
  it('puts the text in place of the range', () => {
    expect(splicedText('one two three', 4, 7, '2')).toBe('one 2 three');
    expect(splicedText('ab', 0, 0, '>')).toBe('>ab');
    expect(splicedText('ab', 2, 2, '<')).toBe('ab<');
    expect(splicedText('ab', 0, 2, '')).toBe('');
  });

  it('refuses positions not within the text', () => {
    for (const [from, to] of [[-1, 0], [0, 3], [2, 1], [0.5, 1], [Number.NaN, 1]] as const) {
      expect(() => splicedText('ab', from, to, 'x')).toThrow(RangeError);
    }
  });
});

describe('replaceInDocument', () => {
  it('asks the surface’s own replaceRange where it has one', () => {
    const asked: unknown[] = [];
    const doc = { ...olderSurface('abc'), replaceRange: (...a: unknown[]) => (asked.push(a), true) } as unknown as OpenDocument;
    expect(replaceInDocument(doc, 1, 2, 'B')).toBe(true);
    expect(asked).toEqual([[1, 2, 'B']]);
  });

  it('reads and replaces in the one step where a surface gives none', () => {
    const doc = olderSurface('The tide was out.');
    expect(replaceInDocument(doc, 4, 8, 'sea')).toBe(true);
    expect(doc.replaced).toEqual(['The sea was out.']);
    expect(() => replaceInDocument(doc, 0, 99, 'x')).toThrow(RangeError);
    expect(doc.replaced).toHaveLength(1);
    expect(replaceInDocument(olderSurface(null), 0, 0, 'x')).toBe(false);
  });
});
