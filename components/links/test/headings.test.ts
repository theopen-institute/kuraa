// Headings a link may go to (0182): pandoc's identifiers, their lines, and a heading reworded followed.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '@kuraa-writer/format-pandoc';
import { anchorNow, headingsOf, pandocIdentifier, reworded } from '../src/headings.js';

const of = (text: string) => headingsOf(md.parse(text).doc, text, md);

describe('headings a link may go to', () => {
  it('are named as pandoc names them', () => {
    expect(pandocIdentifier('The Harbour at Dawn')).toBe('the-harbour-at-dawn');
    expect(pandocIdentifier('1. Café, “first” — notes!')).toBe('café-first-notes');
    expect(pandocIdentifier('2024')).toBe('section');
    expect(pandocIdentifier('Version 1.2_beta')).toBe('version-1.2_beta');
  });

  it('by their own identifier where they have one; a second of a name numbered; their lines in the file', () => {
    const text = '---\ntitle: T\n---\n\n# The Harbour\n\nText.\n\n## Boats {#boats-here .x}\n\n```\n# not a heading\n```\n\nThe Harbour\n-----------\n';
    expect(of(text)).toEqual([
      { anchor: 'the-harbour', text: 'The Harbour', level: 1, own: false, line: 5 },
      { anchor: 'boats-here', text: 'Boats', level: 2, own: true, line: 9 },
      { anchor: 'the-harbour-1', text: 'The Harbour', level: 2, own: false, line: 15 },
    ]);
  });

  it('reworded, are followed from what they were', () => {
    const before = of('# The Harbour\n\n## Boats {#boats}\n');
    const after = of('# The Old Harbour\n\n## Small boats {#boats}\n');
    const aliases = Object.fromEntries(reworded(before, after));
    expect(aliases).toEqual({ 'the-harbour': 'the-old-harbour' });
    expect(anchorNow('the-harbour', after, aliases)).toBe('the-old-harbour');
    expect(anchorNow('boats', after, aliases)).toBe('boats');
    // Reworded twice: followed through both.
    const again = of('# The Harbour Wall\n\n## Small boats {#boats}\n');
    const more = { ...aliases, ...Object.fromEntries(reworded(after, again)) };
    expect(anchorNow('the-harbour', again, more)).toBe('the-harbour-wall');
    expect(anchorNow('gone', again, more)).toBeNull();
  });

  it('are not taken for reworded where headings came or went', () => {
    expect(reworded(of('# A\n\n# B\n'), of('# A\n\n# C\n\n# D\n'))).toEqual([]);
    expect(reworded(of('# A\n'), of('## B\n'))).toEqual([]);
  });
});
