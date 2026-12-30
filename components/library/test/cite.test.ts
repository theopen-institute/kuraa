// Citing from a reference library into a CSL JSON bibliography (0177; the Library's since 0196 step 10): an item's
// entry, the key it is cited by, and a bibliography read and written.
import { describe, expect, it } from 'vitest';
import type { CslItem, ReferenceItem } from '@kuraa-writer/references/contract';
import { citedEntry, entriesText, makeKey, readEntries, withItem } from '../src/cite.js';

const article = (family: string, year: number, title: string, more: CslItem = {}): CslItem => ({
  type: 'article-journal', title, author: [{ family, given: 'A.' }], issued: { 'date-parts': [[year]] }, ...more,
});
const ITEMS: ReferenceItem[] = [
  { id: 'http://refs.test/items/HALL', citationKey: 'hall2017city', csl: article('Hall', 2017, 'The City as a Refuge', { abstract: 'Private reading notes.', note: 'tex.x: y', 'citation-key': 'hall2017city', 'container-title': 'Urban Studies' }) },
];

describe('an entry in the bibliography', () => {
  it('leaves out what is not cited, and says where it came from', () => {
    const e = citedEntry(ITEMS[0]!, 'zotero', 'hall2017city');
    expect(e).not.toHaveProperty('abstract');
    expect(e).not.toHaveProperty('note');
    expect(e).not.toHaveProperty('citation-key');
    expect(e.custom).toEqual({ zotero: 'http://refs.test/items/HALL' });
  });

  it('gets a key as Pandoc makes them, a letter after it when taken, in any script', () => {
    expect(makeKey(article('Hall', 2017, 'X'), new Set())).toBe('hall2017');
    expect(makeKey(article('Hall', 2017, 'X'), new Set(['hall2017']))).toBe('hall2017a');
    expect(makeKey(article('Hall', 2017, 'X'), new Set(['hall2017', 'hall2017a']))).toBe('hall2017b');
    // In the name's own script, as file names are (0946), an accent written apart (NFD) put together.
    expect(makeKey(article('Müller', 2020, 'X'), new Set())).toBe('müller2020');
    expect(makeKey(article('Müller'.normalize('NFD'), 2020, 'X'), new Set(['müller2020']))).toBe('müller2020a');
    expect(makeKey(article('Толстой', 1869, 'X'), new Set())).toBe('толстой1869');
    expect(makeKey(article('王', 2021, 'X'), new Set())).toBe('王2021');
    // But for one with marks, which Pandoc reads in no key.
    expect(makeKey(article('प्रेमचंद', 1936, 'X'), new Set())).toMatch(/^[a-z]+1936$/);
    expect(makeKey({ type: 'book', title: 'Anonymous Works' }, new Set())).toBe('anonymous');
  });

  it('keeps its own key where it is free, else makes one; never changes a key once written', () => {
    const one = withItem([], ITEMS[0]!, 'zotero');
    expect(one.key).toBe('hall2017city');
    const taken = withItem([{ id: 'hall2017city', type: 'book' }], ITEMS[0]!, 'zotero');
    expect(taken.key).toBe('hall2017');
    const renamed = { ...ITEMS[0]!, citationKey: 'hallCity' };
    expect(withItem(one.entries, renamed, 'zotero')).toMatchObject({ key: 'hall2017city', added: false });
  });

  it('reads a CSL JSON list, or says why not', () => {
    expect(readEntries(null, 'r.json')).toEqual([]);
    expect(readEntries('  ', 'r.json')).toEqual([]);
    expect(() => readEntries('{', 'r.json')).toThrow(/not valid JSON/);
    expect(() => readEntries('{"a":1}', 'r.json')).toThrow(/not a CSL JSON bibliography/);
    // What the workspace's bibliography's path held before it was one (the library cited from): none yet, there alone.
    const former = '{"source":"zotero","library":"users/1","name":"My Library","file":"references.json"}';
    expect(readEntries(former, '.kuraa/references.json')).toEqual([]);
    expect(() => readEntries(former, 'r.json')).toThrow(/not a CSL JSON bibliography/);
    expect(entriesText([{ id: 'b' }, { id: 'a' }])).toBe('[\n  {\n    "id": "a"\n  },\n  {\n    "id": "b"\n  }\n]\n');
  });
});
