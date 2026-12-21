// What a search can be narrowed by of a document's citations (0218, 0990): `cites`, the keys it cites, read from its
// citations as Pandoc reads them. A document parsed whole is tried by the host's search test (core/host/test/search.test.ts).
import { describe, expect, it } from 'vitest';
import { citedKeys, keysOfCitation } from '../src/cites.js';

describe('the keys a document cites', () => {
  it('reads each key of a citation, bracketed or in the text, its author left out or not', () => {
    expect(keysOfCitation('[see @hall2017, p. 3; -@jones2019]')).toEqual(['hall2017', 'jones2019']);
    expect(keysOfCitation('@smith2020 [p. 3]')).toEqual(['smith2020']);
    expect(keysOfCitation('-@smith2020')).toEqual(['smith2020']);
    expect(keysOfCitation('[@doe:2020.x; @{odd key}]')).toEqual(['doe:2020.x', 'odd key']);
    // Punctuation at a key's end is not in it, nor is an address's @.
    expect(keysOfCitation('[@hall2017.]')).toEqual(['hall2017']);
    expect(keysOfCitation('[mail ada@example.org]')).toEqual([]);
  });

  it('gives a document’s keys from its citations alone, each once, sorted', () => {
    type Node = { type: { name: string }; attrs: Record<string, unknown> };
    const nodes: Node[] = [
      { type: { name: 'paragraph' }, attrs: {} },
      { type: { name: 'citation' }, attrs: { text: '[@smith2020; @hall2017]' } },
      { type: { name: 'text' }, attrs: { text: '@notacitation' } },
      { type: { name: 'citation' }, attrs: { text: '@hall2017' } },
    ];
    const doc = { descendants: (f: (n: Node) => boolean | void) => nodes.forEach((n) => f(n)) };
    expect(citedKeys(doc as unknown as Parameters<typeof citedKeys>[0])).toEqual(['hall2017', 'smith2020']);
  });
});
