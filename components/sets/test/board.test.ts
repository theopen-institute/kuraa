// A document set as a board (1116): its columns, and which documents are in each.
import { describe, expect, it } from 'vitest';
import { boardColumns, boardOf, takesDocuments } from '../src/board.js';
import { emptySet, type Property } from '../src/set.js';
import type { SetItem } from '../src/values.js';

const status = (d: string | null = null, options = ['To do', 'Doing', 'Done']): Property => ({ key: 'status', name: 'Status', type: 'select', default: d, options, finishes: false });
const item = (path: string, value?: unknown, file?: true): SetItem => ({ path, title: null, fields: value === undefined ? {} : { status: value }, body: '', ...(file ? { file } : {}) });
const said = (by: Property, all: SetItem[], shown = all) => boardColumns(by, all, shown).map((c) => `${c.value ?? '-'}: ${c.items.map((i) => i.path).join(' ')}`.trim());

describe('a set’s board', () => {
  it('has a column for each option in their order, then the other values in use, then the documents without one', () => {
    const items = [item('a', 'Done'), item('b'), item('c', 'Waiting'), item('d', 'To do'), item('e', 'Done'), item('f', '')];
    expect(said(status(), items)).toEqual(['To do: d', 'Doing:', 'Done: a e', 'Waiting: c', '-: b f']);
    expect(said(status(), [item('a', 'Done')])).toEqual(['To do:', 'Doing:', 'Done: a']);
    // Nothing to have a column for: the one of those without a value, to add the first document in.
    expect(said(status(null, []), [])).toEqual(['-:']);
  });

  it('puts a document without a value of its own in its default’s column, but not a file that is no document', () => {
    expect(said(status('To do'), [item('a'), item('b', 'Doing'), item('map.png', undefined, true)])).toEqual(['To do: a', 'Doing: b', 'Done:', '-: map.png']);
    expect(said(status('Later'), [item('a')])).toEqual(['To do:', 'Doing:', 'Done:', 'Later: a']);
  });

  it('keeps a column whose documents a filter hides, in the order given', () => {
    const [a, b, c] = [item('a', 'Waiting'), item('b', 'Done'), item('c', 'Done')];
    expect(said(status(), [a, b, c], [c, b])).toEqual(['To do:', 'Doing:', 'Done: c b', 'Waiting:']);
  });

  it('takes a document into the column without a value only where there is no default to have instead', () => {
    expect(takesDocuments(status(), null)).toBe(true);
    expect(takesDocuments(status('To do'), null)).toBe(false);
    expect(takesDocuments(status('To do'), 'Done')).toBe(true);
  });

  it('is grouped by the choice the set names, while it has it and it is one', () => {
    const set = { ...emptySet('x'), properties: [status()] };
    expect(boardOf(set)).toBeNull();
    expect(boardOf({ ...set, board: 'status' })?.key).toBe('status');
    expect(boardOf({ ...set, board: 'gone' })).toBeNull();
    expect(boardOf({ ...set, properties: [{ ...status(), type: 'text' }], board: 'status' })).toBeNull();
  });
});
