// Placing a device's highlights in a document's source (docs/decisions/0181-devices.md, step 2): the text as the
// tablet read it from the rendered PDF, found in the Markdown it was rendered from. The four passages are those
// the owner highlighted on their reMarkable, on field-note.md rendered by Kuraa's own renderer (the spike).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readable, readableQuote } from '@kuraa-writer/feature-kit/workspace';
import { placeHighlight } from '../src/marks.js';

const NOTE = readFileSync(new URL('./field-note.md', import.meta.url), 'utf8');

describe('placing a highlight made on a device (0181, step 2)', () => {
  it('finds each passage the owner highlighted, as the source has it, its markup and line breaks within', () => {
    const exact = (t: string) => placeHighlight(NOTE, t)?.exact;
    expect(exact('I never trusted the council')).toBe('I never trusted the council');
    expect(exact('reached the affluent streets first')).toBe('reached the affluent streets first');
    expect(exact('Her neighbour put it differently: the officials were not cruel, only overwhelmed, and the difference mattered to him. He'))
      .toBe('Her neighbour put it differently: the officials were not cruel, only *overwhelmed*, and the\ndifference mattered to him. He');
    expect(exact('described the same sequence:')).toBe('described the same sequence:');
  });

  it('names a passage as an annotation does: the quote, 32 characters either side, and where, in code points', () => {
    const p = placeHighlight(NOTE, 'I never trusted the council')!;
    const at = NOTE.indexOf('I never trusted the council');
    expect(p.prefix).toBe(NOTE.slice(at - 32, at));
    expect(p.suffix).toBe(NOTE.slice(at + p.exact.length, at + p.exact.length + 32));
    expect([p.start, p.end]).toEqual([[...NOTE.slice(0, at)].length, [...NOTE.slice(0, at)].length + p.exact.length]);
    // In code points: an emoji before it counts once.
    const q = placeHighlight(`🌊 ${NOTE.slice(NOTE.indexOf('After the flood'))}`, 'After the flood')!;
    expect([q.start, q.end]).toEqual([2, 17]);
  });

  it('reads typography as plain: curly quotes, dashes, ligatures, a word broken over a line', () => {
    expect(placeHighlight(NOTE, '“I never trusted the council,” one resident said')?.exact).toBe('"I never trusted the council,"\none resident said');
    expect(placeHighlight(NOTE, 'The eﬃcient oﬃcial response')?.exact).toBe('The\nefficient official response');
    expect(placeHighlight(NOTE, 'school — reached')?.exact).toBe('school — reached');
    expect(placeHighlight(NOTE, 'the differ- ence mattered')?.exact).toBe('the\ndifference mattered');
    expect(readableQuote('twenty- two years')).toBe('twentytwo years');
  });

  it('leaves out what is not read: the header, heading and list marks, footnote marks, a link’s address', () => {
    const md = '---\ntitle: Notes\n---\n\n# A heading\n\n- a **bold** item[^1] and [a link](https://example.org)\n\n[^1]: The note.\n';
    expect(readable(md).text).toBe('A heading a bold item and a link The note. ');
    // Its emphasis marks balanced at its ends.
    expect(placeHighlight(md, 'bold item and a link')?.exact).toBe('**bold** item[^1] and [a link');
    expect(placeHighlight(md, 'Notes')).toBeNull();
  });

  it('finds a passage approximately where the text changed a little since, and none where it is not there', () => {
    // A word changed in the document since it was sent: still found, as it is now.
    const changed = NOTE.replace('the officials were not cruel', 'the officials were never cruel');
    expect(placeHighlight(changed, 'Her neighbour put it differently: the officials were not cruel, only overwhelmed')?.exact)
      .toBe('Her neighbour put it differently: the officials were never cruel, only *overwhelmed*');
    expect(placeHighlight(NOTE, 'Nothing like this is in the field note at all')).toBeNull();
    expect(placeHighlight(NOTE, '   ')).toBeNull();
  });
});
