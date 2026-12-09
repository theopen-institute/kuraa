// Shapes (0586), its host half's pure parts: the shapes components contribute, read (one id once), and the documents a
// link may name or a shape applies to, from the workspace's index.
import { describe, expect, it } from 'vitest';
import type { IndexedDocument } from '@kuraa-writer/host-kit';
import { documentsOf, readShapes, shapesOf } from '../src/index.js';

const memo = { id: 'khaani.field-memo', name: 'Field memo', applies: { field: 'khaani', is: 'field-memo' } };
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
      { from: 'survey', shape: 'survey.visit', says: '“colour” is not something a shape says' },
      { from: 'broken', shape: null, says: 'A shape needs an id: lower case letters, digits, dots and dashes' },
    ]);
  });

  it('says which apply to a document', () => {
    const { shapes } = readShapes([{ from: 'k', value: memo }, { from: 's', value: visit }]);
    expect(shapesOf(shapes, { path: 'Visits/a.md', fields: { khaani: 'field-memo' } }).map((s) => s.id)).toEqual(['khaani.field-memo', 'survey.visit']);
    expect(shapesOf(shapes, { path: 'Other/a.md', fields: {} })).toEqual([]);
  });
});

describe('the documents a link may name', () => {
  it('lists those with a shape, and those with an id though of none, by path', () => {
    const { shapes } = readShapes([{ from: 'k', value: memo }, { from: 's', value: visit }]);
    const docs = documentsOf(shapes, [indexed('Z/plain.md'), indexed('Visits/one.md'), indexed('A/memo.md', { khaani: 'field-memo' }, 'k7f3q2'), indexed('B/linked.md', {}, 'abc123')], () => 'pandoc-markdown');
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
