import { describe, expect, it } from 'vitest';
import type { DocumentType } from '@kuraa-writer/feature-kit';
import { COLOURS, detailsOfText, hasDetails, inCommon, isEmpty, colourOf, keywordsOf, labelColour, readColours, type Details } from '../src/details.js';
import { chosenNames, fieldNames, ownFields } from '../src/settings.js';

/** A type whose header is a line of `key=value` pairs (0123: any type's header will do). */
const plain = {
  header: {
    read: (text: string) => (text.startsWith('%') ? Object.fromEntries(text.split('\n')[0]!.slice(1).split(';').map((kv) => kv.split('=').map((x) => x.trim()))) : text.startsWith('!') ? null : {}),
    write: (text: string) => text,
  },
} as unknown as DocumentType;

describe('a document’s details (0094)', () => {
  it('are read from its header, as its type reads it: synopsis, label, status, keywords', () => {
    const d = detailsOfText(plain, '%title=The harbour; synopsis=They arrive at night.; label=Chapter; status=First draft; keywords=harbour, night\n\nText.\n');
    expect(d).toEqual({ synopsis: 'They arrive at night.', label: 'Chapter', status: 'First draft', keywords: ['harbour', 'night'] });
    expect(isEmpty(detailsOfText(plain, 'No header.\n'))).toBe(true);
    expect(isEmpty(detailsOfText(plain, '! a header that cannot be read\n'))).toBe(true);
  });

  it('are had by documents whose type has header fields (0123), none other', () => {
    expect(hasDetails(plain)).toBe(true);
    expect(hasDetails({} as DocumentType)).toBe(false);
    expect(hasDetails(undefined)).toBe(false);
    expect(isEmpty(detailsOfText(undefined, '%synopsis=x\n'))).toBe(true);
  });

  it('take keywords as a list or words with commas between', () => {
    expect(keywordsOf('sea, night , ,sea')).toEqual(['sea', 'night']);
    expect(keywordsOf(['a', 2, null])).toEqual(['a', '2']);
    expect(keywordsOf(undefined)).toEqual([]);
  });

  it('give a label the same colour each time, whatever its case', () => {
    expect(labelColour('Chapter')).toBe(labelColour('chapter'));
    expect(labelColour('Chapter')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('colour a keyword as the workspace chose (any case), else always the same one for its name (0210)', () => {
    const chosen = readColours({ Harbour: '#8e44ad', bad: 'red; x', '': '#000', night: 3 });
    expect(chosen).toEqual({ Harbour: '#8e44ad' });
    expect(colourOf('harbour', chosen)).toBe('#8e44ad');
    expect(colourOf('night', chosen)).toBe(labelColour('night'));
    expect(COLOURS).toContain(colourOf('night', {}));
    expect(readColours(null)).toEqual({});
  });

  it('are called what the workspace calls them (1118): an empty name, or none that is a text, their own', () => {
    expect(chosenNames({ names: { label: ' POV ', status: ' ', synopsis: 'Summary' } })).toEqual({ label: 'POV' });
    expect(chosenNames({})).toEqual({});
    expect(chosenNames({ names: ['POV'] })).toEqual({});
    const settings = { names: { status: 'Stage' }, fields: [{ key: 'pov', name: 'Point of view', type: 'text' }, { key: 'label', name: 'Mine', type: 'text' }] };
    expect(ownFields(settings).map((f) => f.key)).toEqual(['pov']);
    expect(fieldNames(settings)).toEqual({ pov: 'Point of view', status: 'Stage' });
  });
});

describe('what several documents’ details have in common (1159)', () => {
  const d = (more: Partial<Details>): Details => ({ synopsis: null, label: null, status: null, keywords: [], ...more });
  it('is what they all have, and says where they differ', () => {
    expect(inCommon([d({ label: 'Scene', status: 'Done', keywords: ['a', 'b'] }), d({ label: 'Scene', keywords: ['b', 'c'] })])).toEqual({ label: 'Scene', status: undefined, keywords: ['b'] });
    expect(inCommon([undefined, d({ keywords: ['a'] })])).toEqual({ label: null, status: null, keywords: [] });
  });
});
