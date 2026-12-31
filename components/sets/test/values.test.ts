// A document set's values (0142): a field read as its property's type, the
// default where a document has none, filters and sorts.
import { describe, expect, it } from 'vitest';
import { innateProperty, type Filter, type Property } from '../src/set.js';
import { coerce, fieldsFor, filtered, guessType, holds, isFinished, newFields, nextSort, parseInput, sorted, sortedBy, sortWithin, valueOf, type SetItem } from '../src/values.js';

const prop = (key: string, type: Property['type'], d: Property['default'] = null): Property => ({ key, name: key, type, default: d, options: [], finishes: false });
const DONE = prop('done', 'checkbox', false);
const DUE = prop('due', 'date');
const POINTS = prop('points', 'number', 1);
const TAGS = prop('tags', 'tags');
const PROPS = [DONE, DUE, POINTS, TAGS];
const item = (path: string, fields: SetItem['fields'], body = ''): SetItem => ({ path, title: typeof fields.title === 'string' ? fields.title : null, fields, body });
const titleOf = (i: SetItem) => i.title ?? i.path;

const A = item('a.md', { title: 'Buy milk', done: true, due: '2026-12-01', points: 3, tags: ['home'] }, 'Semi-skimmed.');
const B = item('b.md', { title: 'Write report', due: '2026-11-30', tags: ['work', 'urgent'] }, 'The quarterly one.');
const C = item('c.md', { title: 'Call Ana', done: 'no', points: '5' });

describe('a set’s values', () => {
  it('reads fields as their property’s type takes them', () => {
    expect(coerce('yes', 'checkbox')).toBe(true);
    expect(coerce('no', 'checkbox')).toBe(false);
    expect(coerce('maybe', 'checkbox')).toBeNull();
    expect(coerce('1,200', 'number')).toBe(1200);
    expect(coerce('lots', 'number')).toBeNull();
    expect(coerce('2026-12-01T10:00', 'date')).toBe('2026-12-01');
    expect(coerce('a, b, a', 'tags')).toEqual(['a', 'b']);
    expect(coerce(['x', 2], 'text')).toBe('x, 2');
    expect(coerce({ nested: 1 }, 'text')).toBeNull();
  });

  it('takes a property’s default where a document has no field, and says it was taken', () => {
    expect(valueOf(B, DONE)).toEqual({ value: false, imputed: true });
    expect(valueOf(A, DONE)).toEqual({ value: true, imputed: false });
    expect(valueOf(C, DONE)).toEqual({ value: false, imputed: false });
    expect(valueOf(B, POINTS)).toEqual({ value: 1, imputed: true });
    expect(valueOf(item('d.md', { done: null }), DONE)).toEqual({ value: false, imputed: true });
  });

  it('filters by every condition, on properties and on the title and text', () => {
    const paths = (f: Parameters<typeof filtered>[1]) => filtered([A, B, C], f, PROPS, titleOf).map((i) => i.path).join(' ');
    expect(paths([{ key: 'done', op: 'unchecked', value: null }])).toBe('b.md c.md');
    expect(paths([{ key: 'done', op: 'checked', value: null }])).toBe('a.md');
    expect(paths([{ key: 'due', op: 'lt', value: '2026-12-01' }])).toBe('b.md');
    expect(paths([{ key: 'due', op: 'empty', value: null }])).toBe('c.md');
    expect(paths([{ key: 'points', op: 'ge', value: 3 }])).toBe('a.md c.md');
    // The default counts: B has 1 point, as taken.
    expect(paths([{ key: 'points', op: 'is', value: '1' }])).toBe('b.md');
    expect(paths([{ key: 'tags', op: 'contains', value: 'URGENT' }])).toBe('b.md');
    expect(paths([{ key: 'title', op: 'contains', value: 'ana' }])).toBe('c.md');
    expect(paths([{ key: 'body', op: 'contains', value: 'quarterly' }])).toBe('b.md');
    expect(paths([{ key: 'done', op: 'unchecked', value: null }, { key: 'tags', op: 'not-empty', value: null }])).toBe('b.md');
  });

  it('keeps every document for a condition half made, or on a column taken away', () => {
    expect(holds(C, { key: 'tags', op: 'contains', value: null }, PROPS, titleOf)).toBe(true);
    expect(holds(C, { key: 'gone', op: 'is', value: 'x' }, PROPS, titleOf)).toBe(true);
    expect(holds(C, { key: 'done', op: 'lt', value: 'x' }, PROPS, titleOf)).toBe(true);
  });

  it('sorts, those without a value last either way, ties in the folder’s order', () => {
    const order = (key: string, descending: boolean) => sorted([A, B, C], { key, descending }, PROPS, titleOf).map((i) => i.path).join(' ');
    expect(order('due', false)).toBe('b.md a.md c.md');
    expect(order('due', true)).toBe('a.md b.md c.md');
    expect(order('title', false)).toBe('a.md c.md b.md');
    expect(order('done', false)).toBe('b.md c.md a.md');
    // A checkbox with no default: those not checked are unchecked, not without a value, so the order turns either way.
    const OPEN = [prop('done', 'checkbox')];
    const open = (descending: boolean) => sorted([A, B, C], { key: 'done', descending }, OPEN, titleOf).map((i) => i.path).join(' ');
    expect(open(false)).toBe('b.md c.md a.md');
    expect(open(true)).toBe('a.md b.md c.md');
    expect(sorted([C, A, B], null, PROPS, titleOf).map((i) => i.path).join(' ')).toBe('c.md a.md b.md');
  });

  it('sorts those alike by one by another, each its own way, those without a value last in each (1122)', () => {
    const P = [prop('doing', 'checkbox'), prop('due', 'date')];
    const item = (name: string, doing: boolean | undefined, due?: string): SetItem => ({ path: name, title: name, fields: { ...(doing === undefined ? {} : { doing }), ...(due ? { due } : {}) }, body: '' });
    const list = [item('a', false, '2026-01-01'), item('b', true, '2026-01-02'), item('c', undefined, '2026-01-03'), item('d', true), item('e', true, '2026-01-04')];
    const order = (then?: { key: string; descending: boolean }) => sorted(list, { key: 'doing', descending: true, ...(then ? { then } : {}) }, P, titleOf).map((i) => i.path).join(' ');
    expect(order()).toBe('b d e a c');
    expect(order({ key: 'due', descending: true })).toBe('e b d c a');
    expect(order({ key: 'due', descending: false })).toBe('b e d a c');
  });

  it('keeps what comes after a sort as the sort is changed, and never one field twice (1122)', () => {
    const sort = { key: 'doing', descending: false, then: { key: 'due', descending: true } };
    expect(nextSort(sort, 'doing')).toEqual({ ...sort, descending: true });
    expect(nextSort(sort, 'title')).toEqual({ key: 'title', descending: false });
    expect(sortedBy(sort, 'title')).toEqual({ ...sort, key: 'title' });
    expect(sortedBy(sort, 'due')).toEqual({ key: 'due', descending: false });
    // A column taken away: by what came after it, or with nothing after it.
    expect(sortWithin(sort, (k) => k !== 'doing')).toEqual({ key: 'due', descending: true });
    expect(sortWithin(sort, (k) => k !== 'due')).toEqual({ key: 'doing', descending: false });
    expect(sortWithin(sort, () => false)).toBeNull();
    expect(sortWithin(sort, () => true)).toEqual(sort);
  });

  it('reads what is typed, and guesses a field’s kind', () => {
    expect(parseInput(' 12.5 ', 'number')).toBe(12.5);
    expect(parseInput('', 'text')).toBeNull();
    expect(parseInput('a,b', 'tags')).toEqual(['a', 'b']);
    expect(guessType([true, false, undefined])).toBe('checkbox');
    expect(guessType([1, 2])).toBe('number');
    expect(guessType(['2026-01-02'])).toBe('date');
    expect(guessType([['a']])).toBe('tags');
    expect(guessType(['x', 1])).toBe('text');
  });

  it('takes a document as finished where a checkbox that finishes is checked, written or by default (0165)', () => {
    // No checkbox says it finishes: nothing is finished.
    expect([A, B, C].map((i) => isFinished(i, PROPS))).toEqual([false, false, false]);
    const FINISHES = { ...DONE, finishes: true };
    expect([A, B, C].map((i) => isFinished(i, [FINISHES]))).toEqual([true, false, false]);
    // Checked by default: finished unless unchecked in its header.
    expect([A, B, C].map((i) => isFinished(i, [{ ...FINISHES, default: true }]))).toEqual([true, true, false]);
  });

  it('reads innate columns from a document’s history: a moment by its day here, who as their names (0166)', () => {
    const MOD = innateProperty('file.modified');
    const BY = innateProperty('file.modified-by');
    const CREATED = innateProperty('file.created');
    const late = new Date(2026, 10, 30, 23, 30).toISOString();
    const a = { ...A, history: { created: null, modified: { date: late, by: ['Ana', 'Bo'] } } };
    const b = { ...B, history: { created: null, modified: { date: '2026-01-01T00:00:00.000Z', by: [] } } };
    expect(valueOf(a, MOD)).toEqual({ value: late, imputed: false });
    expect(valueOf(a, BY).value).toBe('Ana, Bo');
    expect(valueOf(a, CREATED).value).toBeNull();
    expect(valueOf(C, MOD).value).toBeNull();
    // A day compared as it is here, whatever the moment's day in UTC.
    expect(holds(a, { key: 'file.modified', op: 'is', value: '2026-11-30' }, [MOD], titleOf)).toBe(true);
    expect(holds(a, { key: 'file.modified-by', op: 'contains', value: 'bo' }, [BY], titleOf)).toBe(true);
    expect(holds(C, { key: 'file.created', op: 'empty', value: null }, [CREATED], titleOf)).toBe(true);
    // Newest first; without a history, last.
    expect(sorted([C, b, a], { key: 'file.modified', descending: true }, [MOD], titleOf).map((i) => i.path)).toEqual(['a.md', 'b.md', 'c.md']);
  });

  it('gives a new document what the conditions set, nothing a default already holds to (0278)', () => {
    const STATUS = prop('status', 'select');
    const NOTE = prop('note', 'text');
    const props = [...PROPS, STATUS, NOTE, innateProperty('file.modified')];
    const f = (key: string, op: Filter['op'], value: Filter['value'] = null): Filter => ({ key, op, value });
    expect(fieldsFor([f('done', 'checked'), f('status', 'is', 'doing'), f('tags', 'contains', 'work'), f('points', 'ge', '4'), f('due', 'is', '2026-12-24')], props, 'New')).toEqual({ done: true, status: 'doing', tags: ['work'], points: 4, due: '2026-12-24' });
    // Held by default already (unchecked, at least 1): nothing written.
    expect(fieldsFor([f('done', 'unchecked'), f('points', 'ge', 1)], props)).toEqual({});
    // A default checked: unchecked written.
    expect(fieldsFor([f('done', 'unchecked')], [prop('done', 'checkbox', true)])).toEqual({ done: false });
    // Tags: each contained, the default's kept.
    expect(fieldsFor([f('tags', 'contains', 'a'), f('tags', 'contains', 'b')], [prop('tags', 'tags', ['x'])])).toEqual({ tags: ['x', 'a', 'b'] });
    // No one value named, the title or text, a column from history, a half-made condition: nothing.
    expect(fieldsFor([f('status', 'is-not', 'done'), f('points', 'lt', 3), f('note', 'not-empty'), f('title', 'contains', 'x'), f('body', 'contains', 'x'), f('file.modified', 'is', '2026-12-01'), f('status', 'is', '')], props)).toEqual({});
    // Two at odds: the first holds, the second is not written over it.
    expect(fieldsFor([f('status', 'is', 'a'), f('status', 'is', 'b')], props)).toEqual({ status: 'a' });
  });

  it('gives a new document the value of the board’s column it is added in, over a condition’s, never one it has by default (1116)', () => {
    const f: Filter[] = [{ key: 'status', op: 'is', value: 'doing' }, { key: 'done', op: 'checked', value: null }];
    const status = prop('status', 'select');
    const given = (value: string | null, by = status, filters = f) => newFields(filters, [DONE, by], 'New', { key: 'status', value });
    expect(given('later')).toEqual({ done: true, status: 'later' });
    expect(given(null)).toEqual({ done: true });
    expect(given('later', prop('status', 'select', 'later'))).toEqual({ done: true });
    expect(given('doing', prop('status', 'select', 'later'), [])).toEqual({ status: 'doing' });
    expect(newFields(f, [DONE, status], 'New')).toEqual({ done: true, status: 'doing' });
  });
});
