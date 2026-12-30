// The outline's columns and its sort (1118): the columns by what the workspace calls them, one shown or hidden, a heading
// pressed, and the rows in the sort's order, folders and other files among them.
import { describe, expect, it } from 'vitest';
import type { SetItem } from '@kuraa-writer/sets/contract';
import { columnsOf, headed, inOrder, TARGET, toggled, WORDS, type Outline } from '../src/outline.js';

const pov = { key: 'pov', name: 'Point of view', type: 'text' as const, default: 'Mara', options: [], finishes: false };
const COLUMNS = columnsOf({ label: 'Strand' }, [pov]);

describe('the outline’s columns', () => {
  it('are named as the workspace names its fields, its own among them', () => {
    expect(COLUMNS.map((c) => c.name)).toEqual(['Strand', 'Status', 'Keywords', 'Words', 'Target', 'Point of view']);
  });

  it('are shown and hidden, the sort by one hidden let go of, a sort by another kept', () => {
    const o: Outline = { columns: ['label', WORDS], sort: { key: 'label', descending: true } };
    expect(toggled(o, 'pov')).toEqual({ columns: ['label', WORDS, 'pov'], sort: o.sort });
    expect(toggled(o, WORDS).sort).toEqual(o.sort);
    expect(toggled(o, 'label')).toEqual({ columns: [WORDS], sort: null });
  });

  it('sort the rows at a press of a heading: up, down, back to the folder’s order', () => {
    let o: Outline = { columns: ['label'], sort: null };
    const press = (key: string) => (o = headed(o, o.sort, key)).sort;
    expect(press('label')).toEqual({ key: 'label', descending: false });
    expect(press('label')).toEqual({ key: 'label', descending: true });
    expect(press('label')).toBeNull();
    press('label');
    expect(press('title')).toEqual({ key: 'title', descending: false });
  });
});

describe('the outline’s rows in order', () => {
  const doc = (path: string, fields: SetItem['fields']): SetItem => ({ path, title: path, body: '', fields });
  const ROWS: SetItem[] = [
    { path: 'folder', title: 'folder', body: '', fields: {}, file: true },
    doc('c', { label: 'Two', keywords: ['sea'], [WORDS]: 5, [TARGET]: null }),
    doc('a', { label: null, keywords: [], [WORDS]: 40, [TARGET]: 100, pov: 'Tomas' }),
    doc('b', { label: 'One', keywords: ['night'], [WORDS]: 7, [TARGET]: 90 }),
  ];
  const by = (key: string, descending = false) => inOrder(ROWS, { key, descending }, COLUMNS).map((r) => r.path).join(' ');

  it('are the folder’s without a sort', () => {
    expect(inOrder(ROWS, null, COLUMNS)).toEqual(ROWS);
  });

  it('are by the column’s values either way, those without one last, in the folder’s order', () => {
    expect(by('label')).toBe('b c folder a');
    expect(by('label', true)).toBe('c b folder a');
    expect(by('keywords')).toBe('b c folder a');
    expect(by(WORDS)).toBe('c b a folder');
    expect(by(TARGET)).toBe('b a folder c');
    expect(by('title')).toBe('a b c folder');
    // A field not written, by the workspace's default for it; a folder has none.
    expect(by('pov')).toBe('c b a folder');
  });
});
