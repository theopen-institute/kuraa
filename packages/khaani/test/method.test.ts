import { describe, expect, it } from 'vitest';
import { bodyFor, codeSteps, mapCode, readConceptMap, readProject, titleFrom, withProjectCode, workflow, type KhaaniDocument } from '../src/method.js';
import { codesUnder } from '@kuraa-writer/coding/contract';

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
    expect(readConceptMap(bodyFor('concept-map')).missing).toEqual([]);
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
    const { steps } = workflow([doc({ path: 'C/m.md', kind: 'concept-map', map: readConceptMap(bodyFor('concept-map')) })]);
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
