// Find in the document: matches are where the words are, whatever setting case aside
// does to the characters before them (0135).
import { describe, expect, it } from 'vitest';
import { Schema } from 'prosemirror-model';
import { findMatches, foldCase } from '../src/find.js';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'text*' },
    code: { group: 'block', content: 'text*', code: true },
    text: {},
  },
});
const doc = (...paragraphs: string[]) => schema.node('doc', null, paragraphs.map((t) => schema.node('paragraph', null, t ? [schema.text(t)] : [])));

describe('foldCase', () => {
  it('sets case aside with every character where it was', () => {
    expect(foldCase('The Tide')).toBe('the tide');
    // İ in lower case is two characters (i and a combining dot): kept as it is.
    expect('İ'.toLowerCase()).toHaveLength(2);
    expect(foldCase('İzmir Tide')).toBe('İzmir tide');
    expect(foldCase('İİ İ TIDE')).toHaveLength('İİ İ TIDE'.length);
    // Characters outside the first plane keep their two halves.
    expect(foldCase('𝒜 İ Tide')).toBe('𝒜 İ tide');
  });
});

describe('findMatches', () => {
  it('finds a word where it is, after characters whose lower case is longer', () => {
    const d = doc('İstanbul’da İyi Tide today', 'No tide.');
    const found = findMatches(d, 'tide', false);
    expect(found.map((m) => d.textBetween(m.from, m.to))).toEqual(['Tide', 'tide']);
    // As with case kept, which never changed the text.
    expect(findMatches(d, 'Tide', true).map((m) => d.textBetween(m.from, m.to))).toEqual(['Tide']);
    expect(findMatches(d, 'İYI', false).map((m) => d.textBetween(m.from, m.to))).toEqual(['İyi']);
  });

  it('looks in no code block, and for nothing finds nothing', () => {
    const d = schema.node('doc', null, [schema.node('code', null, [schema.text('tide')]), schema.node('paragraph', null, [schema.text('tide')])]);
    expect(findMatches(d, 'tide', false)).toEqual([{ from: 7, to: 11 }]);
    expect(findMatches(d, '', false)).toEqual([]);
  });
});
