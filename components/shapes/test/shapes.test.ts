// Shapes (0586), its host half's pure parts: the shapes components contribute, read (one id once), and the documents a
// link may name or a shape applies to, from the workspace's index.
import { describe, expect, it } from 'vitest';
import type { IndexedDocument } from '@kuraa-writer/host-kit';
import { documentsOf, freeId, isShapeFile, newShapeText, readShapes, shapesOf, workspaceShapes } from '../src/index.js';
import { parse } from 'yaml';

const memo = { id: 'khaani.field-memo', name: 'Field memo', applies: { field: 'khaani-type', is: 'field-memo' } };
const visit = { id: 'survey.visit', name: 'Visit', applies: { folder: 'Visits' } };

const indexed = (path: string, fields: Record<string, string> = {}, id: string | null = null): IndexedDocument => ({ path, title: path.replace(/^.*\/|\.md$/g, ''), id, fields, headings: [], links: [] });

describe('the shapes contributed', () => {
  it('reads each, keeps the first of an id, and says what will not do', () => {
    const { shapes, problems } = readShapes([
      { from: 'khaani', value: memo },
      { from: 'other', value: { ...memo, name: 'Another' } },
      { from: 'survey', value: { ...visit, colour: 'red' } },
      { from: 'broken', value: { name: 'No id' } },
    ]);
    expect([...shapes.keys()]).toEqual(['khaani.field-memo', 'survey.visit']);
    expect(shapes.get('khaani.field-memo')!.name).toBe('Field memo');
    expect(problems).toEqual([
      { from: 'other', shape: 'khaani.field-memo', says: 'Another component defines khaani.field-memo already: this one is passed over' },
      { from: 'broken', shape: null, says: 'A shape needs an id: lower case letters, digits, dots and dashes' },
      { from: 'survey', shape: 'survey.visit', says: '“colour” is not something a shape says' },
    ]);
  });

  it('says which apply to a document', () => {
    const { shapes } = readShapes([{ from: 'k', value: memo }, { from: 's', value: visit }]);
    expect(shapesOf(shapes, { path: 'Visits/a.md', fields: { 'khaani-type': 'field-memo' } }).map((s) => s.id)).toEqual(['khaani.field-memo', 'survey.visit']);
    expect(shapesOf(shapes, { path: 'Other/a.md', fields: {} })).toEqual([]);
  });
});

describe('the documents a link may name', () => {
  it('lists those with a shape, and those with an id though of none, by path', () => {
    const { shapes } = readShapes([{ from: 'k', value: memo }, { from: 's', value: visit }]);
    const docs = documentsOf(shapes, [indexed('Z/plain.md'), indexed('Visits/one.md'), indexed('A/memo.md', { 'khaani-type': 'field-memo' }, 'k7f3q2'), indexed('B/linked.md', {}, 'abc123')], () => 'pandoc-markdown');
    expect(docs).toEqual([
      { path: 'A/memo.md', id: 'k7f3q2', title: 'memo', shapes: ['khaani.field-memo'] },
      { path: 'B/linked.md', id: 'abc123', title: 'linked', shapes: [] },
      { path: 'Visits/one.md', id: null, title: 'one', shapes: ['survey.visit'] },
    ]);
  });

  it('lists none where no shape is defined', () => {
    expect(documentsOf(new Map(), [indexed('A/x.md', {}, 'abc')], () => undefined)).toEqual([]);
  });
});

describe('shapes written in the workspace (step 4)', () => {
  const map = {
    id: 'khaani.concept-map',
    name: 'Concept map',
    applies: { field: 'khaani-type', is: 'concept-map' },
    guard: 'headings',
    fields: { code: { type: 'code', required: true }, notes: 'text' },
    body: 'any* section(observations) any*',
    parts: { observations: { heading: { words: ['Observations'] } } },
  };
  const file = (path: string, value: unknown) => ({ from: 'workspace', file: path, value });

  it('reads a file that extends a component’s shape as laid over it, the extension in its place', () => {
    const { shapes, problems } = readShapes([
      file('.kuraa/shapes/concept-map.yml', {
        id: 'concept-map',
        extends: 'khaani.concept-map',
        fields: { notes: null, site: { type: 'text', label: 'Site' } },
        body: 'any* section(observations) any* section(gaps) any*',
        parts: { gaps: { heading: { words: ['Gaps'] } } },
      }),
      { from: 'khaani', value: map },
    ]);
    expect(problems).toEqual([]);
    const ext = shapes.get('concept-map')!;
    expect(ext.name).toBe('Concept map');
    expect(ext.guard).toBe('headings');
    expect(ext.extends).toBe('khaani.concept-map');
    expect(ext.fields.map((f) => f.id)).toEqual(['code', 'site']);
    expect(Object.keys(ext.parts).sort()).toEqual(['gaps', 'observations']);
    // A concept map is the extension's, not both; and a document of it counts as a concept map for a link.
    expect(shapesOf(shapes, { path: 'a.md', fields: { 'khaani-type': 'concept-map' } }).map((s) => s.id)).toEqual(['concept-map']);
    const docs = documentsOf(shapes, [indexed('a.md', { 'khaani-type': 'concept-map' }, 'abc123')], () => 'pandoc-markdown');
    expect(docs[0]!.shapes).toEqual(['concept-map', 'khaani.concept-map']);
  });

  it('leaves the base where the extension applies more narrowly', () => {
    const { shapes } = readShapes([{ from: 'khaani', value: map }, file('.kuraa/shapes/site-map.yml', { id: 'site-map', extends: 'khaani.concept-map', applies: { folder: 'Sites' } })]);
    expect(shapesOf(shapes, { path: 'Sites/a.md', fields: { 'khaani-type': 'concept-map' } }).map((s) => s.id)).toEqual(['site-map']);
    expect(shapesOf(shapes, { path: 'Other/a.md', fields: { 'khaani-type': 'concept-map' } }).map((s) => s.id)).toEqual(['khaani.concept-map']);
  });

  it('refuses a file with a component’s id, and says what will not do in each file', () => {
    const { shapes, problems } = readShapes([
      { from: 'khaani', value: map },
      file('.kuraa/shapes/a.yml', { ...map, name: 'Mine' }),
      file('.kuraa/shapes/b.yml', { id: 'b', extends: 'nowhere' }),
      file('.kuraa/shapes/c.yml', { id: 'c', extends: 'd' }),
      file('.kuraa/shapes/d.yml', { id: 'd', extends: 'c' }),
      file('.kuraa/shapes/e.yml', { id: 'e', body: 'any*' }),
      file('.kuraa/shapes/f.yml', { id: 'e' }),
    ]);
    expect(shapes.get('khaani.concept-map')!.name).toBe('Concept map');
    expect([...shapes.keys()]).toEqual(['khaani.concept-map', 'e']);
    expect(problems.map((p) => [p.file, p.says])).toEqual([
      ['.kuraa/shapes/a.yml', 'khaani.concept-map is the component khaani’s: a shape of the workspace changes it under an id of its own (extends: khaani.concept-map)'],
      ['.kuraa/shapes/f.yml', '.kuraa/shapes/e.yml defines e already: this one is passed over'],
      ['.kuraa/shapes/b.yml', 'It extends nowhere, which no component in use or file here defines: it is passed over'],
      ['.kuraa/shapes/d.yml', 'It extends c, which extends it: it is passed over'],
      ['.kuraa/shapes/c.yml', 'It extends d, which could not be read: it is passed over'],
    ]);
  });

  it('reads the files of .kuraa/shapes, and says one that is not YAML', () => {
    expect(['.kuraa/shapes/a.yml', '.kuraa/shapes/b.yaml', '.kuraa/shapes/x/c.yml', '.kuraa/a.yml', '.kuraa/shapes/a.json'].filter(isShapeFile)).toEqual(['.kuraa/shapes/a.yml', '.kuraa/shapes/b.yaml']);
    const { given, problems } = workspaceShapes([{ path: '.kuraa/shapes/a.yml', text: 'id: a\n' }, { path: '.kuraa/shapes/b.yml', text: 'id: [b\n' }]);
    expect(given).toEqual([{ from: 'workspace', file: '.kuraa/shapes/a.yml', value: { id: 'a' } }]);
    expect(problems).toHaveLength(1);
    expect(problems[0]!.file).toBe('.kuraa/shapes/b.yml');
  });

  it('begins a new file that reads as it says', () => {
    expect(freeId('concept-map', (id) => id === 'concept-map')).toBe('concept-map-2');
    const { shapes: base } = readShapes([{ from: 'khaani', value: map }]);
    const { shapes, problems } = readShapes([{ from: 'khaani', value: map }, file('.kuraa/shapes/concept-map.yml', parse(newShapeText('concept-map', base.get('khaani.concept-map')!)))]);
    expect(problems).toEqual([]);
    expect(shapes.get('concept-map')!.extends).toBe('khaani.concept-map');
    const fresh = readShapes([file('.kuraa/shapes/new-shape.yml', parse(newShapeText('new-shape', null)))]);
    expect(fresh.problems).toEqual([]);
    expect(fresh.shapes.get('new-shape')!.applies).toEqual([{ field: 'shape', is: 'new-shape' }]);
  });
});
