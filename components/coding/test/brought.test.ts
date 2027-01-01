// Codes that come with a move, and codes found elsewhere (0798): a move into the workspace brings the codes its codings
// name from the codebook of the workspace it came from, marked as brought; codes the codings name that the codebook
// lacks are listed, found in other workspaces' codebooks, brought, or named by their id; a brought code kept.
import { describe, expect, it } from 'vitest';
import { callRoute, MOVED_IN, type MovedIn } from '@kuraa-writer/host-kit';
import { FAKE_ME, fakeHostContext } from '@kuraa-writer/component-fakes';
import { SUFFIX, writePage, type Item } from '@kuraa-writer/annotations/contract';
import { bringCodes, classifiedAs, codingFeature, CODEBOOK, parseCodebook, writeCodebook, type Codebook } from '../src/index.js';
import { BRING, CHANGE_CODEBOOK, MISSING } from '../src/routes.js';

const coding = (id: string, code: string, exact: string): Item => ({
  id, type: 'Annotation', motivation: 'classifying', creator: { id: FAKE_ME, type: 'Person', name: 'Me' },
  body: { type: 'SpecificResource', source: code, purpose: 'classifying' }, target: { source: 'a.md', selector: [{ type: 'TextQuoteSelector', exact }] },
});
const mine = (doc: string) => `${doc}${SUFFIX}/@${FAKE_ME}.jsonld`;

/** The codebook of the workspace things came from: Trust under Feeling, Doubt merged into Distrust, Lost deleted. */
const fieldwork: Codebook = {
  scheme: 'urn:s:field',
  label: 'Codebook',
  codes: [
    { id: 'urn:feeling', label: 'Feeling', color: '#112233' },
    { id: 'urn:trust', label: 'Trust', broader: 'urn:feeling', color: '#445566', definition: 'Relying on someone' },
    { id: 'urn:distrust', label: 'Distrust', color: '#778899' },
    { id: 'urn:doubt', label: 'Doubt', replacedBy: 'urn:distrust' },
    { id: 'urn:lost', label: 'Lost', deleted: true },
  ],
};
/** This workspace's own: Care, and Feeling already (the same code, kept as it is here). */
const here: Codebook = { scheme: 'urn:s:here', label: 'Codebook', codes: [{ id: 'urn:care', label: 'Care' }, { id: 'urn:feeling', label: 'Feeling here' }] };

const elsewhere = [
  { keys: ['ws-other'], name: 'Other', files: [{ path: CODEBOOK, text: writeCodebook({ scheme: 'urn:s:o', label: 'Codebook', codes: [{ id: 'urn:stray', label: 'Stray' }] }) }] },
  { keys: ['ws-field', 'root-abc'], name: 'Fieldwork', files: [{ path: CODEBOOK, text: writeCodebook(fieldwork) }] },
];

const files = {
  [CODEBOOK]: writeCodebook(here),
  'a.md': 'One. Two. Three. Four. Five.',
  [mine('a.md')]: writePage([
    coding('urn:uuid:1', 'urn:care', 'One.'),
    coding('urn:uuid:2', 'urn:trust', 'Two.'),
    coding('urn:uuid:3', 'urn:doubt', 'Three.'),
    coding('urn:uuid:4', 'urn:trust', 'Four.'),
    coding('urn:uuid:5', 'urn:nowhere', 'Five.'),
  ], FAKE_ME)!,
};

const setUp = (o: { otherOwnFiles?: typeof elsewhere; files?: Record<string, string> } = {}) => {
  const host = fakeHostContext({ feature: { ...codingFeature, companions: [SUFFIX] }, files: o.files ?? files, otherOwnFiles: o.otherOwnFiles ?? elsewhere });
  const part = codingFeature.workspace!(host);
  const movedIn = part.contributes!.find((c) => c.point.id === MOVED_IN.id)!.contribution as MovedIn;
  const book = () => parseCodebook(host.files.get(CODEBOOK) ?? null)!;
  return { host, part, movedIn, book };
};

describe('codes brought from another codebook', () => {
  it('brings each with the codes it is under and what replaces it, marked, leaving those held alone', () => {
    const into = structuredClone(here);
    const added = bringCodes(into, fieldwork, ['urn:trust', 'urn:doubt', 'urn:care', 'urn:absent'], 'Fieldwork', '2026-12-15T00:00:00Z');
    expect(added.map((c) => [c.id, c.label, c.from])).toEqual([['urn:trust', 'Trust', 'Fieldwork'], ['urn:doubt', 'Doubt', 'Fieldwork'], ['urn:distrust', 'Distrust', 'Fieldwork']]);
    expect(into.codes.find((c) => c.id === 'urn:trust')).toMatchObject({ broader: 'urn:feeling', color: '#445566', definition: 'Relying on someone' });
    // Feeling was here: not brought, and not changed.
    expect(into.codes.find((c) => c.id === 'urn:feeling')).toEqual({ id: 'urn:feeling', label: 'Feeling here' });
  });

  it('keeps the mark in the file, and reads it back', () => {
    const into = structuredClone(here);
    bringCodes(into, fieldwork, ['urn:distrust'], 'Fieldwork', '2026-12-15T00:00:00Z');
    const text = writeCodebook(into);
    expect(text).toContain('"broughtFrom":"Fieldwork"');
    expect(parseCodebook(text)!.codes.find((c) => c.id === 'urn:distrust')!.from).toBe('Fieldwork');
  });
});

describe('a move into the workspace', () => {
  it('brings the codes its codings name from the workspace it came from, and says so', async () => {
    const { movedIn, book, host } = setUp();
    const said = await movedIn.arrived({ paths: ['a.md', mine('a.md')], from: { workspace: 'root-abc', name: 'Fieldwork' } });
    expect(said).toBe('3 codes were added to the codebook from Fieldwork. Keep, merge or delete them in Codes.');
    expect(book().codes.filter((c) => c.from).map((c) => c.id).sort()).toEqual(['urn:distrust', 'urn:doubt', 'urn:trust']);
    expect(host.told).toContainEqual({ message: { codebook: true }, path: null });
  });

  it('brings none from another workspace than the one it came from, and says nothing where none were brought', async () => {
    const { movedIn, book } = setUp();
    expect(await movedIn.arrived({ paths: [mine('a.md')], from: { workspace: 'ws-other', name: 'Other' } })).toBeNull();
    expect(book().codes.map((c) => c.id).sort()).toEqual(['urn:care', 'urn:feeling']);
  });

  it('says nothing, and changes nothing, where the codebook is not one as it stands', async () => {
    const { movedIn, host } = setUp({ files: { ...files, [CODEBOOK]: '{ not a codebook' } });
    expect(await movedIn.arrived({ paths: [mine('a.md')], from: { workspace: 'ws-field', name: 'Fieldwork' } })).toBeNull();
    expect(host.files.get(CODEBOOK)).toBe('{ not a codebook');
  });
});

describe('codes the codebook does not hold', () => {
  it('are listed with how many codings name them, and where they are found', async () => {
    const { part } = setUp();
    expect(await callRoute(part.routes, MISSING, {})).toEqual([
      { id: 'urn:doubt', count: 1, found: { label: 'Distrust', color: '#778899', workspace: 'Fieldwork' }, yours: true },
      { id: 'urn:trust', count: 2, found: { label: 'Trust', color: '#445566', workspace: 'Fieldwork' }, yours: true },
      { id: 'urn:nowhere', count: 1, found: null, yours: true },
    ]);
  });

  it('say which your own codings name, not those only someone else’s do (1124)', async () => {
    const bo = 'b'.repeat(64);
    const { part } = setUp({ files: {
      [CODEBOOK]: writeCodebook(here),
      'a.md': 'One. Two.',
      [mine('a.md')]: writePage([coding('urn:uuid:1', 'urn:trust', 'One.')], FAKE_ME)!,
      [`a.md${SUFFIX}/@${bo}.jsonld`]: writePage([{ ...coding('urn:uuid:2', 'urn:distrust', 'Two.'), creator: { id: bo, type: 'Person', name: 'Bo' } }], bo)!,
    } });
    expect((await callRoute(part.routes, MISSING, {})).map((m) => [m.id, !!m.yours])).toEqual([['urn:distrust', false], ['urn:trust', true]]);
  });

  it('are made again from the codings that carry their names, where no workspace here holds them (1158)', async () => {
    const carrying = { ...coding('urn:uuid:5', 'urn:nowhere', 'Five.'), body: classifiedAs({ id: 'urn:nowhere', label: 'Tides', color: '#abcdef' }) };
    const { part, book } = setUp({ files: { ...files, [mine('a.md')]: writePage([carrying], FAKE_ME)! } });
    expect(await callRoute(part.routes, MISSING, {})).toEqual([{ id: 'urn:nowhere', count: 1, found: { label: 'Tides', color: '#abcdef', workspace: 'another workspace' }, yours: true }]);
    await callRoute(part.routes, BRING, { body: {} });
    expect(book().codes.find((c) => c.id === 'urn:nowhere')).toMatchObject({ label: 'Tides', color: '#abcdef', from: 'another workspace' });
  });

  it('are brought where found, each with what it needs, those found nowhere left', async () => {
    const { part, book } = setUp();
    const r = await callRoute(part.routes, BRING, { body: {} });
    expect(r.brought).toBe(3);
    expect(r.said).toBe('3 codes were added to the codebook from Fieldwork. Keep, merge or delete them in Codes.');
    expect(book().codes.map((c) => c.id).sort()).toEqual(['urn:care', 'urn:distrust', 'urn:doubt', 'urn:feeling', 'urn:trust']);
    expect((await callRoute(part.routes, MISSING, {})).map((m) => m.id)).toEqual(['urn:nowhere']);
  });

  it('are named by their id: a new code, or one merged into a code here', async () => {
    const { part, book } = setUp();
    await callRoute(part.routes, CHANGE_CODEBOOK, { body: { op: 'name', id: 'urn:nowhere', label: 'Found again' } });
    expect(book().codes.find((c) => c.id === 'urn:nowhere')).toMatchObject({ label: 'Found again' });
    await callRoute(part.routes, CHANGE_CODEBOOK, { body: { op: 'name', id: 'urn:trust', into: 'urn:care' } });
    expect(book().codes.find((c) => c.id === 'urn:trust')).toMatchObject({ label: 'Care', replacedBy: 'urn:care' });
    await expect(callRoute(part.routes, CHANGE_CODEBOOK, { body: { op: 'name', id: 'urn:care', label: 'Again' } })).rejects.toThrow('That code is already in the codebook');
  });

  it('brought, are kept: the mark taken off', async () => {
    const { part, book } = setUp();
    await callRoute(part.routes, BRING, { body: { ids: ['urn:trust'] } });
    expect(book().codes.find((c) => c.id === 'urn:trust')!.from).toBe('Fieldwork');
    await callRoute(part.routes, CHANGE_CODEBOOK, { body: { op: 'keep', id: 'urn:trust' } });
    expect(book().codes.find((c) => c.id === 'urn:trust')!.from).toBeUndefined();
    // Feeling, held here already, was not brought: nothing of it to keep.
    expect(book().codes.find((c) => c.id === 'urn:feeling')!.from).toBeUndefined();
  });

  it('are only found where its manifest says it may read its own files elsewhere', async () => {
    const host = fakeHostContext({ feature: { ...codingFeature, companions: [SUFFIX] }, files, otherOwnFiles: elsewhere, may: ['workspace.edit'] });
    const part = codingFeature.workspace!(host);
    expect((await callRoute(part.routes, MISSING, {})).every((m) => m.found === null)).toBe(true);
  });
});
