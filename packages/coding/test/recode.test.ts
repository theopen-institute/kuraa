// A code split (0609): codings of yours given another code, in your own file beside each document; a document open
// here left (its codings are kept in its room), and others' never touched. And a merged code's name its synonym.
import { describe, expect, it } from 'vitest';
import { callRoute } from '@kuraa-writer/host-kit';
import { FAKE_ME, fakeHostContext } from '@kuraa-writer/component-fakes';
import { codeOf, readPage, SUFFIX, writePage, type Item } from '@kuraa-writer/annotations/contract';
import { codingFeature, CODEBOOK, synonymsOf, writeCodebook, type Codebook } from '../src/index.js';
import { RECODE, RETRIEVE } from '../src/routes.js';

const other = '2'.repeat(64);
const book: Codebook = {
  scheme: 'urn:s',
  label: 'Codebook',
  codes: [
    { id: 'care', label: 'Care' },
    { id: 'kin', label: 'Kin care', broader: 'care' },
    { id: 'tending', label: 'Tending', replacedBy: 'care' },
    { id: 'minding', label: 'Minding', replacedBy: 'tending' },
  ],
};
const coding = (id: string, code: string, exact: string, person = FAKE_ME): Item => ({
  id, type: 'Annotation', motivation: 'classifying', creator: { id: person, type: 'Person', name: person === FAKE_ME ? 'Me' : 'Ana' },
  body: { type: 'SpecificResource', source: code, purpose: 'classifying' }, target: { source: 'a.md', selector: [{ type: 'TextQuoteSelector', exact }] },
});
const mine = (doc: string) => `${doc}${SUFFIX}/@${FAKE_ME}.jsonld`;
const theirs = (doc: string) => `${doc}${SUFFIX}/@${other}.jsonld`;

describe('codings given another code', () => {
  const files = {
    [CODEBOOK]: writeCodebook(book),
    'a.md': 'She cares for her mother. Her son visits.',
    [mine('a.md')]: writePage([coding('urn:uuid:1', 'care', 'She cares for her mother.'), coding('urn:uuid:2', 'care', 'Her son visits.')], FAKE_ME)!,
    [theirs('a.md')]: writePage([coding('urn:uuid:3', 'care', 'Her son visits.', other)], other)!,
    'b.md': 'Open here.',
    [mine('b.md')]: writePage([coding('urn:uuid:4', 'care', 'Open here.')], FAKE_ME)!,
  };
  const md = { id: 'markdown', header: true } as never;

  it('says which passages are yours; moves yours alone, leaving a document open here', async () => {
    const host = fakeHostContext({ feature: { ...codingFeature, companions: [SUFFIX] }, files, live: { 'b.md': 'Open here.' }, typeOf: (p) => (p.endsWith('.md') ? md : undefined) });
    const part = codingFeature.workspace!(host);
    const rows = await callRoute(part.routes, RETRIEVE, { query: { code: 'care', below: '0' } });
    expect(rows.map((r) => [r.path, r.id, r.mine])).toEqual([['a.md', 'urn:uuid:1', true], ['a.md', 'urn:uuid:2', true], ['a.md', 'urn:uuid:3', false], ['b.md', 'urn:uuid:4', true]]);

    const r = await callRoute(part.routes, RECODE, { body: { into: 'kin', items: [{ path: 'a.md', id: 'urn:uuid:2' }, { path: 'a.md', id: 'urn:uuid:3' }, { path: 'b.md', id: 'urn:uuid:4' }] } });
    expect(r).toEqual({ recoded: 1, open: ['b.md'] });
    expect(readPage(host.files.get(mine('a.md'))!).map((i) => [i.id, codeOf(i)])).toEqual([['urn:uuid:1', 'care'], ['urn:uuid:2', 'kin']]);
    expect(host.files.get(theirs('a.md'))).toBe(files[theirs('a.md')]);
    expect(host.files.get(mine('b.md'))).toBe(files[mine('b.md')]);
  });

  it('refuses a code that is not there', async () => {
    const host = fakeHostContext({ feature: { ...codingFeature, companions: [SUFFIX] }, files });
    const part = codingFeature.workspace!(host);
    await expect(callRoute(part.routes, RECODE, { body: { into: 'nothing', items: [{ path: 'a.md', id: 'urn:uuid:1' }] } })).rejects.toThrow('No such code');
  });
});

describe('a code’s synonyms', () => {
  it('are the names of the codes merged into it, all through', () => {
    expect(synonymsOf(book, 'care')).toEqual(['Minding', 'Tending']);
    expect(synonymsOf(book, 'kin')).toEqual([]);
  });
});
