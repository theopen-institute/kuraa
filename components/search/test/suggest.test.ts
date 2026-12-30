// Suggestions in the search field (0217), and what the workspace can be narrowed by (GET properties).
import { describe, expect, it } from 'vitest';
import type { Property } from '@kuraa-writer/sets/contract';
import { propertyList, type Fact, type PropertyList } from '../src/properties.js';
import { nameOf, narrowBy, suggest, tokenAt } from '../src/suggest.js';

const LIST: PropertyList = {
  fields: [
    { key: 'status', count: 12, kind: 'text', values: [{ value: 'First draft', count: 7 }, { value: 'Final draft', count: 3 }, { value: 'Done', count: 2 }] },
    { key: 'keywords', count: 5, kind: 'tags', values: [{ value: 'harbour', count: 4 }, { value: 'night', count: 1 }] },
    { key: 'tags', count: 2, kind: 'tags', values: [{ value: 'Harbour', count: 1 }, { value: 'storm', count: 1 }] },
    { key: 'stage', count: 3, kind: 'text', values: [] },
    { key: 'due', count: 4, kind: 'date', values: [] },
    { key: 'done', count: 6, kind: 'checkbox', values: [] },
    { key: 'words', count: 1, kind: 'text', values: [{ value: 'many', count: 1 }] },
    { key: 'importance-to-mateo', name: 'Importance to Mateo', count: 2, kind: 'text', values: [{ value: 'High', count: 2 }] },
  ],
  folders: ['Draft', 'Draft/Chapters', 'Notes'],
  types: [{ id: 'pandoc-markdown', label: 'Pandoc Markdown', count: 30 }],
};
const at = (q: string, caret = q.length) => suggest(q, caret, LIST);
const labels = (q: string, caret?: number) => at(q, caret).map((s) => s.label);

describe('where the cursor is', () => {
  it('finds the part it is in, a part in quotes whole', () => {
    expect(tokenAt('tide status:"first dr', 21)).toEqual({ start: 5, end: 21, text: 'status:"first dr' });
    expect(tokenAt('tide kelp', 2)).toEqual({ start: 0, end: 4, text: 'tide' });
    expect(tokenAt('tide  kelp', 5)).toBeNull();
  });
});

describe('suggestions as a key is typed', () => {
  it('offers the keys a word may be, built-ins first, after two letters', () => {
    expect(labels('st')).toEqual(['status:', 'stage:']);
    expect(labels('mo')).toEqual(['modified:', 'modified by:']);
    expect(labels('s')).toEqual([]);
    // After -, one letter will do.
    expect(labels('-s')).toEqual(['status:', 'stage:']);
    // A field named as a built-in, by its own name.
    expect(labels('wo')).toEqual(['words:', 'header.words:']);
  });

  it('shows a property by what its set calls it, found by any of its words, and takes its key', () => {
    expect(at('mat')).toEqual([{ label: 'Importance to Mateo:', key: 'importance-to-mateo', detail: '2 files', query: 'importance-to-mateo:', caret: 20 }]);
    expect(labels('impo')).toEqual(['Importance to Mateo:']);
    expect(labels('importance-to')).toEqual(['Importance to Mateo:']);
    // A built-in of two words, by them; its key taken.
    expect(at('cr')[1]).toMatchObject({ label: 'created by:', key: 'created-by', query: 'created-by:' });
  });

  it('takes a key with its colon, the cursor after it, keeping its - and the rest of the query', () => {
    const [s] = at('tide -sta kelp', 9);
    expect(s).toMatchObject({ label: 'status:', query: 'tide -status: kelp', caret: 13 });
  });
});

describe('suggestions after a key', () => {
  it('offers the values in use, those starting with what is typed first, and takes one in quotes where it has a space', () => {
    expect(labels('status:')).toEqual(['First draft', 'Final draft', 'Done']);
    expect(labels('status:dr')).toEqual(['First draft', 'Final draft']);
    expect(labels('status:fi')).toEqual(['First draft', 'Final draft']);
    expect(at('status:fin')[0]).toMatchObject({ label: 'Final draft', detail: '3 files', query: 'status:"Final draft" ', caret: 21 });
    // What is typed is all there is: nothing more.
    expect(labels('status:done')).toEqual([]);
  });

  it('keeps a comparison and a -, and the words after', () => {
    expect(at('-status:dr kelp', 10)[0]).toMatchObject({ query: '-status:"First draft" kelp', caret: 22 });
    expect(at('due:<', 5)[0]).toMatchObject({ label: 'today', query: 'due:<today ' });
  });

  it('offers tags from keywords and tags together, folders, types, keys, periods and yes or no', () => {
    expect(at('tag:').map((s) => [s.label, s.detail])).toEqual([['harbour', '5 files'], ['night', '1 file'], ['storm', '1 file']]);
    expect(labels('in:ch')).toEqual(['Draft/Chapters']);
    expect(labels('type:')).toEqual(['pandoc-markdown']);
    expect(labels('has:sta')).toEqual(['status', 'stage']);
    expect(at('has:mat')).toMatchObject([{ label: 'Importance to Mateo', key: 'importance-to-mateo', query: 'has:importance-to-mateo ' }]);
    expect(labels('modified:')).toContain('7d');
    expect(labels('due:la')).toEqual(['last-week', 'last-month', 'last-year']);
    expect(labels('done:')).toEqual(['yes', 'no']);
  });

  it('offers nothing for what is typed, not chosen, or for a key that is no property', () => {
    expect(labels('words:')).toEqual([]);
    expect(labels('stage:')).toEqual([]);
    expect(labels('by:')).toEqual([]);
    expect(labels('colour:')).toEqual([]);
  });
});

describe('what a property is called where it is shown', () => {
  it('is a built-in’s word for it, a set’s name for a field, else its key as written', () => {
    expect(nameOf('created-by', LIST)).toBe('created by');
    expect(nameOf('Words', LIST)).toBe('words');
    expect(nameOf('importance-to-mateo', LIST)).toBe('Importance to Mateo');
    expect(nameOf('Importance-To-Mateo', LIST)).toBe('Importance to Mateo');
    expect(nameOf('status', LIST)).toBe('status');
    expect(nameOf('header.words', LIST)).toBe('header.words');
    expect(nameOf('colour', LIST)).toBe('colour');
    // Before the workspace's properties are known: the key.
    expect(nameOf('importance-to-mateo', null)).toBe('importance-to-mateo');
  });
});

describe('while nothing is typed', () => {
  it('offers what a search can be narrowed by: the built-ins, then the fields, by name or their keys in plain words, no counts (0900)', () => {
    const all = narrowBy(LIST).map((s) => s.label);
    expect(all.slice(0, 3)).toEqual(['words:', 'title:', 'tag:']);
    expect(all).toContain('modified:');
    expect(all).not.toContain('created-by:');
    expect(all).toContain('Status:');
    expect(all).toContain('Importance to Mateo:');
    expect(narrowBy(LIST).find((s) => s.label === 'Importance to Mateo:')).toMatchObject({ key: 'importance-to-mateo', query: 'importance-to-mateo:', detail: '' });
    expect(narrowBy(LIST).find((s) => s.label === 'Status:')).toMatchObject({ key: 'status', query: 'status:', caret: 7, detail: '' });
    expect(narrowBy(LIST).find((s) => s.label === 'words:')).toMatchObject({ detail: 'its words' });
    // A field named as a built-in: by its name too, said to be the header's, taken by header.
    expect(narrowBy(LIST).find((s) => s.key === 'header.words')).toMatchObject({ label: 'Words:', detail: 'a field in its header', query: 'header.words:' });
  });
});

describe('what the workspace can be narrowed by', () => {
  const file = (path: string, fields: Fact['fields'], type = 'pandoc-markdown', typeLabel = 'Pandoc Markdown'): Fact => ({ path, fields, words: 1, title: null, type, typeLabel });

  it('lists fields with their kinds and values in use, folders and types; a set’s properties with its kinds, defaults and options', () => {
    const files = [
      file('Draft/Chapters/a.md', { title: 'A', status: 'First draft', keywords: ['harbour', 'night'], due: '2026-11-20', synopsis: 'One.' }),
      file('Draft/Chapters/b.md', { title: 'B', status: 'first draft', keywords: ['harbour'], due: '2026-12-01', synopsis: 'Two.' }),
      file('Draft/c.md', { status: 'Done', synopsis: 'Three.' }),
      file('Notes/d.md', { synopsis: 'Four.' }),
      file('tasks/x.md', { priority: '3' }),
      file('tasks/y.md', {}),
      file('code.R', null, 'r', 'R'),
    ];
    const sets = new Map<string, Property[]>([['tasks', [{ key: 'priority', name: 'Priority', type: 'number', default: 2, options: [], finishes: false }, { key: 'phase', name: 'Phase', type: 'select', default: null, options: ['plan', 'do'], finishes: false }]]]);
    const list = propertyList(files, sets);
    const field = (k: string) => list.fields.find((f) => f.key === k);
    expect(field('status')).toEqual({ key: 'status', count: 3, kind: 'text', values: [{ value: 'First draft', count: 2 }, { value: 'Done', count: 1 }] });
    expect(field('keywords')).toEqual({ key: 'keywords', count: 2, kind: 'tags', values: [{ value: 'harbour', count: 2 }, { value: 'night', count: 1 }] });
    expect(field('due')).toMatchObject({ kind: 'date', values: [] });
    // Every value its own: written, not chosen.
    expect(field('synopsis')).toMatchObject({ count: 4, kind: 'text', values: [] });
    // A set's: its kind, its default counted, its choices offered though none is used.
    expect(field('priority')).toMatchObject({ count: 2, kind: 'number', values: [] });
    expect(field('phase')).toEqual({ key: 'phase', name: 'Phase', count: 0, kind: 'text', values: [{ value: 'do', count: 0 }, { value: 'plan', count: 0 }] });
    expect(field('title')).toBeUndefined();
    expect(list.fields[0]!.key).toBe('synopsis');
    expect(list.folders).toEqual(['Draft', 'Draft/Chapters', 'Notes', 'tasks']);
    expect(list.types).toEqual([{ id: 'pandoc-markdown', label: 'Pandoc Markdown', count: 6 }, { id: 'r', label: 'R', count: 1 }]);
  });

  it('names a property as its sets call it: where they differ, as the set with the most documents does', () => {
    const p = (name: string): Property => ({ key: 'importance-to-mateo', name, type: 'text', default: null, options: [], finishes: false });
    const files = [file('a/1.md', {}), file('b/1.md', {}), file('b/2.md', {})];
    const list = propertyList(files, new Map([['a', [p('Importance to Mateo')]], ['b', [p('Mateo’s priority')]], ['c', [p('  ')]]]));
    expect(list.fields.find((f) => f.key === 'importance-to-mateo')?.name).toBe('Mateo’s priority');
    // As another component names it (Document details, 1118), before any set.
    expect(propertyList(files, new Map([['a', [p('Importance to Mateo')]]]), new Map([['importance-to-mateo', 'Weight']])).fields[0]?.name).toBe('Weight');
    // A field no set has: no name.
    expect(propertyList([file('x.md', { mood: 'calm' })], new Map()).fields[0]).not.toHaveProperty('name');
  });
});

describe('properties other components add (0218)', () => {
  const WITH: PropertyList = {
    ...LIST,
    fields: [...LIST.fields, { key: 'code', count: 2, kind: 'text', values: [{ value: 'header code', count: 2 }] }],
    added: [
      { key: 'code', from: 'annotations', about: 'a code on it', count: 3, kind: 'tags', values: [{ value: 'Harbour', count: 2 }, { value: 'Place', count: 3 }] },
      { key: 'comments', from: 'annotations', about: 'how many comments', count: 0, kind: 'number', values: [] },
    ],
  };
  const sg = (q: string) => suggest(q, q.length, WITH);

  it('offers their keys after the built-ins, saying what each is; a field of the same name by header.', () => {
    expect(sg('co').map((s) => [s.label, s.detail])).toEqual([['code:', 'a code on it · 3 files'], ['comments:', 'how many comments'], ['header.code:', '2 files']]);
  });

  it('offers their values, as a field’s', () => {
    expect(sg('code:').map((s) => s.label)).toEqual(['Harbour', 'Place']);
    expect(sg('header.code:').map((s) => s.label)).toEqual(['header code']);
    expect(sg('has:com').map((s) => s.label)).toEqual(['comments']);
  });

  it('lists those some file has among what a search can be narrowed by', () => {
    const keys = narrowBy(WITH).map((s) => s.label);
    expect(keys).toContain('code:');
    expect(keys).not.toContain('comments:');
    expect(keys.indexOf('code:')).toBeLessThan(keys.indexOf('Status:'));
    expect(narrowBy(WITH).find((s) => s.label === 'code:')).toMatchObject({ detail: 'a code on it' });
  });
});
