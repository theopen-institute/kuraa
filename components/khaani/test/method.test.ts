import { describe, expect, it } from 'vitest';
import { freeName } from '../src/arrange.js';
import { argumentsOf, bodyFor, kindFoldersMoved, placeFor, withKindFolder, codeSteps, dateFields, datedBy, datedIn, datesSaid, favoritesFirst, favoritesMoved, fieldValues, latestFirst, LINES, makeStep, nudges, NUDGES, pairsOf, stepsOf, guessKind, kindFields, kindFrom, mapCode, conceptMapFrom, readFavorites, readProject, titleFrom, withKindsFrom, withProjectCode, withProjectLibrary, workflow, writeFavorites, type KhaaniDocument } from '../src/method.js';
import { codesUnder } from '@kuraa-writer/coding/contract';
import { checkShape } from '@kuraa-writer/shapes/contract';
import { pandocMarkdown as md } from '@kuraa-writer/format-pandoc';
import { SHAPES, starterBody } from '../src/shapes.js';

/** A concept map's body read as the host reads it: through its shape (0586), over Pandoc's tree. */
const readConceptMap = (body: string) => conceptMapFrom(checkShape(SHAPES['concept-map'], { doc: md.parse(body).doc, semantics: md.semantics!, fields: {} }));

const doc = (o: Partial<KhaaniDocument> & Pick<KhaaniDocument, 'path' | 'kind'>): KhaaniDocument => ({
  title: o.path.replace(/^.*\/|\.md$/g, ''),
  id: null,
  from: [],
  fromMissing: 0,
  written: [],
  argument: null,
  source: null,
  code: null,
  map: null,
  ...o,
});

describe('a project’s favorites (1033)', () => {
  it('are a document a line, in one order whoever writes them, and no file for none', () => {
    const text = writeFavorites(['b.md', '# a.md', 'b.md'])!;
    expect(text).toBe('# a.md\nb.md\n');
    expect([...readFavorites(text)]).toEqual(['# a.md', 'b.md']);
    expect(writeFavorites([])).toBeNull();
    expect(readFavorites(null).size).toBe(0);
  });

  it('are both sides’, where two devices changed them at once and the merge kept both', () => {
    const merged = 'a.md\n<<<<<<< Ana, 1234567\nb.md\n||||||| both started from\nold.md\n=======\nc.md\n>>>>>>> Bo, 89abcde\nz.md\n';
    expect([...readFavorites(merged)]).toEqual(['a.md', 'b.md', 'c.md', 'z.md']);
  });

  it('follow a document or its folder renamed or moved, and leave with one taken out of the project', () => {
    const was = new Set(['Notes/a.md', 'b.md']);
    expect([...favoritesMoved(was, 'study', 'study/Notes/a.md', 'study/c.md')]).toEqual(['c.md', 'b.md']);
    expect([...favoritesMoved(was, 'study', 'study/Notes', 'study/Old')]).toEqual(['Old/a.md', 'b.md']);
    expect([...favoritesMoved(was, 'study', 'study/b.md', 'elsewhere/b.md')]).toEqual(['Notes/a.md']);
    // The project's own folder renamed, its file with it; another document moved: nothing to write.
    expect(favoritesMoved(was, 'study', 'study/Notes/other.md', 'study/x.md')).toBe(was);
    expect(favoritesMoved(was, 'thesis', 'study', 'thesis')).toBe(was);
    expect([...favoritesMoved(new Set(['b.md']), '', 'b.md', 'x/b.md')]).toEqual(['x/b.md']);
  });

  it('are first in a list, each part in the order it had', () => {
    expect(favoritesFirst([{ n: 1 }, { n: 2, favorite: true }, { n: 3, favorite: false }, { n: 4, favorite: true }]).map((d) => d.n)).toEqual([2, 4, 1, 3]);
  });
});

describe('a concept map', () => {
  it('reads its three sections: categories and locations, claims, and plans done or not', () => {
    const map = readConceptMap(`Intro words.

## Observations

- a location before any category

### At the market
- [Dawn](doc:abc123), the stalls set up
  - commentary on it, not a location of its own
- *Noon*

### At home
1. Supper

## Arguments

- Trust is **made** at the stall
- Prices say who belongs

\`\`\`r
- not an argument
\`\`\`

## Next steps

- [x] Go back at dawn
- [ ] Ask about credit
- Read Geertz
`);
    expect(map.observations).toEqual([
      { category: null, count: 1 },
      { category: 'At the market', count: 2 },
      { category: 'At home', count: 1 },
    ]);
    expect(map.arguments).toEqual(['Trust is made at the stall', 'Prices say who belongs']);
    expect(map.nextSteps).toEqual([
      { text: 'Go back at dawn', done: true },
      { text: 'Ask about credit', done: false },
      { text: 'Read Geertz', done: false },
    ]);
    expect(map.missing).toEqual([]);
  });

  it('says which sections it lacks, and a new one has all three', () => {
    expect(readConceptMap('## Arguments\n- one\n').missing).toEqual(['observations', 'next-steps']);
    expect(starterBody(md, 'concept-map')).toBe('## Observations {#observations}\n\n## Arguments {#arguments}\n\n## Next steps {#next-steps}\n');
    expect(readConceptMap(starterBody(md, 'concept-map')).missing).toEqual([]);
    expect(starterBody(md, 'field-memo')).toBe('');
  });

  it('ends a section at a heading as high as its own', () => {
    const map = readConceptMap('## Arguments\n- a claim\n## Elsewhere\n- not a claim\n');
    expect(map.arguments).toEqual(['a claim']);
  });
});

describe('a project', () => {
  it('reads where each kind goes, passing over what will not do', () => {
    const p = readProject('Study', 'folders:\n  observation: Field/Notes\n  field-memo: ../out\n  extra: x\n');
    expect(p.folders.observation).toBe('Field/Notes');
    expect(p.folders['field-memo']).toBe('Field memos');
    expect(readProject('Study', ': : not yaml [').folders['concept-map']).toBe('Concept maps');
  });
});

describe('the next steps', () => {
  it('asks for a field memo, a literature memo, a source and a theory memo where none is written', () => {
    const { documents, steps } = workflow([
      doc({ path: 'O/dawn.md', kind: 'observation' }),
      doc({ path: 'O/noon.md', kind: 'observation' }),
      doc({ path: 'F/dawn-retold.md', kind: 'field-memo', from: ['O/dawn.md'] }),
      doc({ path: 'R/geertz.md', kind: 'reading-response' }),
      doc({ path: 'C/trust.md', kind: 'concept-map', map: readConceptMap('## Observations\n- x\n## Arguments\n- Trust is made\n- Prices say who belongs\n## Next steps\n- [ ] Ask about credit\n') }),
      doc({ path: 'T/trust.md', kind: 'theory-memo', from: ['C/trust.md'], argument: 'trust is  *made*' }),
    ]);
    expect(documents.find((d) => d.path === 'O/dawn.md')!.written).toEqual(['F/dawn-retold.md']);
    expect(steps.map((s) => [s.about, 'make' in s.action ? s.action.make : 'open'])).toEqual([
      ['O/noon.md', 'field-memo'],
      ['R/geertz.md', 'open'],
      ['R/geertz.md', 'literature-memo'],
      ['C/trust.md', 'theory-memo'],
      ['C/trust.md', 'open'],
    ]);
    const theory = steps.find((s) => 'make' in s.action && s.action.make === 'theory-memo')!;
    expect(theory.action).toEqual({ make: 'theory-memo', from: 'C/trust.md', argument: 'Prices say who belongs', title: 'Prices say who belongs' });
  });

  it('asks for a concept map’s empty sections to be filled in', () => {
    const { steps } = workflow([doc({ path: 'C/m.md', kind: 'concept-map', map: readConceptMap(starterBody(md, 'concept-map')) })]);
    expect(steps.map((s) => s.label)).toEqual(['Fill in Observations', 'Fill in Arguments', 'Fill in Next steps']);
  });

  it('titles what is written from another by it', () => {
    expect(titleFrom('field-memo', 'Dawn')).toBe('Dawn, retold');
    expect(titleFrom('literature-memo', 'Geertz 1973')).toBe('On Geertz 1973');
    expect(bodyFor('theory-memo', { argument: 'Trust is **made**' })).toBe('> Trust is made\n\n');
  });
});

describe('the project’s codes (step 2)', () => {
  const codes = [
    { id: 'root', label: 'Market study' },
    { id: 'trust', label: 'Trust', broader: 'root' },
    { id: 'credit', label: 'Credit', broader: 'trust' },
    { id: 'other', label: 'Eviction', broader: 'elsewhere' },
    { id: 'elsewhere', label: 'Housing study' },
  ];

  it('are those under its code, all through, not it', () => {
    expect(codesUnder(codes, 'root').map((c) => c.id)).toEqual(['trust', 'credit']);
    expect(codesUnder(codes, 'nowhere')).toEqual([]);
  });

  it('keeps its code in its file, all else as written', () => {
    const text = '# mine\nfolders:\n  observation: Notes\n';
    const set = withProjectCode(text, 'urn:uuid:1');
    expect(set).toContain('# mine');
    expect(readProject('S', set)).toMatchObject({ code: 'urn:uuid:1', folders: { observation: 'Notes' } });
    expect(readProject('S', withProjectCode(set, null)).code).toBeNull();
  });

  it('keeps its library in its file (0600), all else as written; one without a source or id is none', () => {
    const text = '# mine\ncode: urn:uuid:1\n';
    const set = withProjectLibrary(text, { source: 'zotero', id: 'groups/456', name: 'Seminar readings' });
    expect(set).toContain('# mine');
    expect(readProject('S', set)).toMatchObject({ code: 'urn:uuid:1', library: { source: 'zotero', id: 'groups/456', name: 'Seminar readings' } });
    expect(readProject('S', withProjectLibrary(set, null)).library).toBeNull();
    expect(readProject('S', 'library:\n  source: zotero\n  id: groups/7\n').library).toEqual({ source: 'zotero', id: 'groups/7', name: 'groups/7' });
    expect(readProject('S', 'library:\n  id: groups/7\n').library).toBeNull();
    expect(readProject('S', 'library: groups/7\n').library).toBeNull();
  });

  it('finds a concept map’s code by its id, or by its name as step 1 wrote it', () => {
    const mine = codesUnder(codes, 'root');
    expect(mapCode({ code: 'credit' }, mine)?.label).toBe('Credit');
    expect(mapCode({ code: 'trust' }, mine)?.id).toBe('trust');
    expect(mapCode({ code: 'TRUST' }, mine)?.id).toBe('trust');
    expect(mapCode({ code: 'Eviction' }, mine)).toBeNull();
  });

  it('asks for a concept map of a code with passages, and for a map’s code where it names none of the project’s', () => {
    const mine = codesUnder(codes, 'root');
    const maps = [doc({ path: 'C/t.md', kind: 'concept-map', code: 'Trust' }), doc({ path: 'C/x.md', kind: 'concept-map', code: 'Eviction' }), doc({ path: 'C/y.md', kind: 'concept-map' })];
    const steps = codeSteps(maps, mine, { trust: 4, credit: 2 });
    expect(steps.map((s) => [s.about, s.label])).toEqual([
      ['credit', 'Write a concept map'],
      ['C/x.md', 'Choose its code'],
      ['C/y.md', 'Choose its code'],
    ]);
    expect(steps[0]!.action).toEqual({ make: 'concept-map', code: 'credit', title: 'Credit' });
    expect(codeSteps([], mine, {})).toEqual([]);
  });
});

describe('kinds copied from another field', () => {
  it('guesses the kind a value names, as people write it', () => {
    expect(['Observation', 'Observation data', 'Field notes', 'Field memo', 'Reading response', 'Lit memo', 'Literature Memo', 'Concept map', 'concept-map', 'Theory memo', 'Errand'].map(guessKind)).toEqual([
      'observation', 'observation', 'observation', 'field-memo', 'reading-response', 'literature-memo', 'literature-memo', 'concept-map', 'concept-map', 'theory-memo', null,
    ]);
  });

  it('offers the fields with few values, those that look like kinds first, leaving out Kuraa’s own', () => {
    const docs = [
      { fields: { type: ['Observation'], status: ['Draft'], date: ['2026-01-01'], title: ['A'] } },
      { fields: { type: ['Field memo'], status: ['Draft'], date: ['2026-01-02'], title: ['B'] } },
      { fields: { type: ['Observation'], status: ['Done'], date: ['2026-01-03'], title: ['C'] } },
    ];
    const offered = kindFields(docs);
    expect(offered[0]).toEqual({ field: 'type', documents: 3, values: [{ value: 'Observation', documents: 2 }, { value: 'Field memo', documents: 1 }] });
    expect(offered.map((o) => o.field)).not.toContain('title');
  });

  it('reads a document’s kind from the first of its values named, a list’s too', () => {
    const from = { field: 'tags', values: { 'Field memo': 'field-memo' as const } };
    expect(kindFrom({ tags: fieldValues(['urgent', 'Field memo']) }, from)).toBe('field-memo');
    expect(kindFrom({ tags: ['urgent'] }, from)).toBeNull();
    expect(kindFrom({}, from)).toBeNull();
  });

  it('keeps where kinds are copied from in the project’s file', () => {
    const text = withKindsFrom('# mine\nfolders:\n  observation: Notes\n', { field: 'type', values: { Observation: 'observation', 'Field memo': 'field-memo' } });
    expect(text).toContain('# mine');
    expect(readProject('S', text).kindsFrom).toEqual({ field: 'type', values: { Observation: 'observation', 'Field memo': 'field-memo' } });
    expect(readProject('S', 'kindsFrom:\n  field: type\n  values:\n    X: not-a-kind\n').kindsFrom).toEqual({ field: 'type', values: {} });
  });
});

describe('observations dated from another field (0602)', () => {
  it('dates an observation by its own date alone, another kind by the latest day its header names', () => {
    expect(datedBy('observation', { 'khaani-date': '2025-12-13 14:30', 'last-edited-time': '2026-01-02' })).toBe('2025-12-13 14:30');
    expect(datedBy('observation', { 'created-time': '2025-12-13' })).toBeNull();
    expect(datedBy('field-memo', { 'created-time': '2025-12-13', 'last-edited-time': '2026-01-02' })).toBe('2026-01-02');
  });

  it('reads the dates an observation not dated says elsewhere, as khaani-date takes them, leaving out Kuraa’s own', () => {
    expect(datesSaid({ title: '2025-12-13', 'created-time': '2025-12-13', 'last-edited-time': 'January 2, 2026 3:05 PM', status: 'Done', 'kuraa-document-id': '2025-12-13' }))
      .toEqual({ 'created-time': '2025-12-13', 'last-edited-time': '2026-01-02 15:05' });
    expect(datesSaid({ 'khaani-date': '2025-12-01', 'created-time': '2025-12-13' })).toBeNull();
    expect(datesSaid({ status: 'Done' })).toBeNull();
  });

  it('offers the fields that date the most first; among as many, when it was made', () => {
    const d = (datesSaid: Record<string, string> | null) => ({ datesSaid });
    expect(dateFields([d({ 'last-edited-time': '2026-01-02', 'created-time': '2025-12-13' }), d({ 'last-edited-time': '2026-01-03', 'created-time': '2025-12-14' }), d(null)]))
      .toEqual([{ field: 'created-time', documents: 2 }, { field: 'last-edited-time', documents: 2 }]);
    expect(dateFields([d({ when: '2026-01-02' }), d({ when: '2026-01-03', 'created-time': '2025-12-14' })]).map((f) => f.field)).toEqual(['when', 'created-time']);
  });
});

describe('a line’s and a kind’s pages', () => {
  const map = readConceptMap('## Observations\n\n### At the stall\n\n- [[the-weighing-scale]]\n\n## Arguments\n\n- Trust is weighed.\n- Prices are said aloud.\n\n## Next steps\n\n- [ ] Go back\n');
  const project = () => workflow([
    doc({ path: 'P/Observations/a.md', kind: 'observation' }),
    doc({ path: 'P/Observations/b.md', kind: 'observation' }),
    doc({ path: 'P/Observations/c.md', kind: 'observation' }),
    doc({ path: 'P/Field memos/a retold.md', kind: 'field-memo', from: ['P/Observations/a.md'] }),
    doc({ path: 'P/Field memos/alone.md', kind: 'field-memo' }),
    doc({ path: 'P/Reading responses/r.md', kind: 'reading-response', source: 'polanyi' }),
    doc({ path: 'P/Concept maps/trust.md', kind: 'concept-map', map }),
    doc({ path: 'P/Theory memos/weighed.md', kind: 'theory-memo', from: ['P/Concept maps/trust.md'], argument: 'trust is weighed.' }),
    doc({ path: 'P/Theory memos/other.md', kind: 'theory-memo', from: ['P/Concept maps/trust.md'], argument: 'something else' }),
  ]);

  it('pairs each document of a line’s first kind with those of its second written from it, and keeps the rest apart', () => {
    const { documents } = project();
    const { pairs, loose } = pairsOf(documents, LINES[0]!);
    expect(pairs.map((x) => [x.doc.title, x.written.map((w) => w.title)])).toEqual([['a', ['a retold']], ['b', []], ['c', []]]);
    expect(loose.map((d) => d.title)).toEqual(['alone']);
  });

  it('gives a concept map’s arguments each the theory memos taking it up', () => {
    const { documents } = project();
    const m = documents.find((d) => d.kind === 'concept-map')!;
    const { claims, other } = argumentsOf(m, documents);
    expect(claims.map((c) => [c.claim, c.memos.map((x) => x.title)])).toEqual([['Trust is weighed.', ['weighed']], ['Prices are said aloud.', []]]);
    expect(other.map((d) => d.title)).toEqual(['other']);
  });

  it('keeps the next steps of a line’s or a kind’s, and finds the one writing from a document', () => {
    const { documents, steps } = project();
    const kindOf = (p: string) => documents.find((d) => d.path === p)?.kind;
    expect(stepsOf(steps, kindOf, ['observation', 'field-memo']).map((s) => s.id)).toEqual(['field-memo:P/Observations/b.md', 'field-memo:P/Observations/c.md']);
    expect(stepsOf(steps, kindOf, ['reading-response', 'literature-memo']).map((s) => s.id)).toEqual(['literature-memo:P/Reading responses/r.md']);
    expect(makeStep(steps, 'P/Observations/b.md', 'field-memo')?.id).toBe('field-memo:P/Observations/b.md');
    expect(makeStep(steps, 'P/Observations/a.md', 'field-memo')).toBeNull();
    expect(makeStep(steps, 'P/Concept maps/trust.md', 'theory-memo', 'prices are said aloud.')?.action).toMatchObject({ argument: 'Prices are said aloud.' });
  });

  it('nudges with five steps at most, taken in turn from each kind’s', () => {
    const many = workflow([
      ...Array.from({ length: 40 }, (_, i) => doc({ path: `P/o${String(i).padStart(2, '0')}.md`, kind: 'observation' })),
      doc({ path: 'P/r.md', kind: 'reading-response', source: 's' }),
      doc({ path: 'P/m.md', kind: 'concept-map', map }),
    ]);
    const kindOf = (p: string) => many.documents.find((d) => d.path === p)?.kind;
    const shown = nudges(many.steps, kindOf);
    expect(shown).toHaveLength(NUDGES);
    expect(shown.map((s) => kindOf(s.about))).toEqual(['observation', 'reading-response', 'concept-map', 'observation', 'concept-map']);
    expect(nudges(many.steps.slice(0, 2), kindOf)).toHaveLength(2);
  });

  it('puts the latest first: last changed, then the day the header names, then by title', () => {
    expect(datedIn({ title: 'x', created: '2024-01-05', date: '2024-03-01 → 2024-03-04', tags: ['2023-12-31'] })).toBe('2024-03-04');
    expect(datedIn({ title: 'x', status: 'Done' })).toBeNull();
    const d = (title: string, changed: string | null, dated: string | null) => ({ title, changed, dated });
    expect(latestFirst([d('a', null, null), d('b', '2026-12-01T00:00:00.000Z', null), d('c', '2026-12-09T00:00:00.000Z', null), d('d', '2026-12-01T00:00:00.000Z', '2024-01-01'), d('e', null, '2025-01-01')]).map((x) => x.title))
      .toEqual(['c', 'd', 'b', 'e', 'a']);
  });
});

describe('each kind in its folder (0599)', () => {
  const project = readProject('study', 'folders:\n  observation: Field/Observations\n  field-memo: Field\n  theory-memo: ""\n');

  it('leaves a document in its kind’s folder, or a folder inside it; moves one anywhere else in the project', () => {
    expect(placeFor(project, 'study/Field/Observations/dawn.md', 'observation')).toBeNull();
    expect(placeFor(project, 'study/Field/Observations/Site A/dawn.md', 'observation')).toBeNull();
    expect(placeFor(project, 'study/field/observations/dawn.md', 'observation')).toBeNull();
    expect(placeFor(project, 'study/notes/dawn.md', 'observation')).toBe('study/Field/Observations');
    expect(placeFor(project, 'study/Concept maps/dawn.md', 'observation')).toBe('study/Field/Observations');
    // Deeper in another kind's folder: not in its place, though inside its own.
    expect(placeFor(project, 'study/Field/memo.md', 'field-memo')).toBeNull();
    expect(placeFor(project, 'study/Field/Observations/memo.md', 'field-memo')).toBe('study/Field');
    // A kind kept in the project's own folder: there, or in any folder that is no other kind's.
    expect(placeFor(project, 'study/notes/theory.md', 'theory-memo')).toBeNull();
    expect(placeFor(project, 'study/Field/theory.md', 'theory-memo')).toBe('study');
  });

  it('follows a kind’s folder renamed or moved inside the project, not out of it', () => {
    expect(kindFoldersMoved(project, 'study/Field', 'study/In the field')).toEqual({ observation: 'In the field/Observations', 'field-memo': 'In the field' });
    expect(kindFoldersMoved(project, 'study/Concept maps', 'study/Maps')).toEqual({ 'concept-map': 'Maps' });
    expect(kindFoldersMoved(project, 'study/Field', 'elsewhere/Field')).toEqual({});
    expect(kindFoldersMoved(project, 'study', 'research')).toEqual({});
    expect(kindFoldersMoved(readProject('', ''), 'Observations', 'Obs')).toEqual({ observation: 'Obs' });
  });

  it('keeps a kind’s folder in the project’s file, all else as written', () => {
    const text = '# mine\ncode: urn:uuid:root\nfolders:\n  observation: Observations\n';
    expect(withKindFolder(text, 'observation', 'Obs')).toBe('# mine\ncode: urn:uuid:root\nfolders:\n  observation: Obs\n');
    expect(readProject('', withKindFolder('code: x\n', 'theory-memo', 'Theory')).folders['theory-memo']).toBe('Theory');
  });

  it('names a document moved as it was, or numbered where its name is taken there', () => {
    const files = ['study/Observations/dawn.md', 'study/Observations/Dusk.md', 'study/Observations/Deeper/noon.md'];
    expect(freeName('study/Observations', 'noon.md', files)).toBe('study/Observations/noon.md');
    expect(freeName('study/Observations', 'dawn.md', files)).toBe('study/Observations/dawn-2.md');
    expect(freeName('study/Observations', 'dusk.md', files)).toBe('study/Observations/dusk-2.md');
    expect(freeName('', 'dawn.Rmd', ['dawn.Rmd'])).toBe('dawn-2.Rmd');
  });
});
