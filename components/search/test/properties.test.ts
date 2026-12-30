// Searching by a document's properties (0203): conditions read from a query, and whether a file's facts hold to them.
import { describe, expect, it } from 'vitest';
import type { Json } from '@kuraa-writer/feature-kit';
import type { Property } from '@kuraa-writer/sets/contract';
import { addedList, editableFields, holds, needsHistory, period, plainFields, propertyList, shownValues, takeConditions, type Condition, type Fact } from '../src/properties.js';

const known = (key: string) => ['status', 'due', 'label', 'keywords', 'done', 'words', 'Priority'].includes(key);
const take = (q: string) => takeConditions(q, known);
const one = (q: string): Condition => take(q).conditions[0]!;

const fact = (over: Partial<Fact> = {}): Fact => ({
  path: 'Draft/Chapters/harbour.md',
  fields: { title: 'The harbour', status: 'First draft', label: 'Chapter', keywords: ['harbour', 'Night'], due: '2026-11-20', done: false, words: 'header words' },
  words: 2340,
  title: 'The harbour',
  type: 'pandoc-markdown',
  typeLabel: 'Pandoc Markdown',
  ...over,
});
const is = (q: string, f: Fact = fact(), set: Property[] | null = null) => take(q).conditions.every((c) => holds(f, c, set));

describe('conditions in a query', () => {
  it('takes out conditions on built-ins and known fields, leaving the words', () => {
    const { conditions, rest } = take('tide words:>2000 tag:harbour status:"first draft" -label:red kelp');
    expect(conditions).toEqual([
      { key: 'words', op: '>', value: '2000', not: false },
      { key: 'tag', op: ':', value: 'harbour', not: false },
      { key: 'status', op: ':', value: 'first draft', not: false },
      { key: 'label', op: ':', value: 'red', not: true },
    ]);
    expect(rest.split(/\s+/).filter(Boolean)).toEqual(['tide', 'kelp']);
  });

  it('leaves as words what only looks like a condition', () => {
    expect(take('at 10:30 note: x http://example.org').conditions).toEqual([]);
    expect(take('Words:>10').conditions[0]).toMatchObject({ key: 'words' });
  });

  it('reads ranges, comparisons, typographic quotes, a header field named as a built-in, and one being typed', () => {
    expect(one('words:1000..5000')).toEqual({ key: 'words', op: ':', value: '1000', to: '5000', not: false });
    expect(one('due:<=2026-12')).toMatchObject({ op: '<=', value: '2026-12' });
    expect(one('status:“final draft”')).toMatchObject({ value: 'final draft' });
    expect(one('status:"final dr')).toMatchObject({ value: 'final dr' });
    expect(one('header.words:many')).toMatchObject({ key: 'header.words', value: 'many' });
    expect(one('status:')).toMatchObject({ key: 'status', value: '' });
  });

  it('ends the words being typed where a condition is', () => {
    expect(take('tide status:draft').rest.endsWith(' ')).toBe(true);
  });
});

describe('whether a file holds to them', () => {
  it('compares words as numbers, by order and in a range', () => {
    expect(is('words:>2000')).toBe(true);
    expect(is('words:<2000')).toBe(false);
    expect(is('words:2340')).toBe(true);
    expect(is('words:2000..3000')).toBe(true);
    expect(is('words:3000..4000')).toBe(false);
    // A file without prose has no words.
    expect(is('words:>0', fact({ words: null }))).toBe(false);
  });

  it('finds text inside a field, whatever its case and accents', () => {
    expect(is('status:draft')).toBe(true);
    expect(is('status:"FIRST DRAFT"')).toBe(true);
    expect(is('status:final')).toBe(false);
    expect(is('label:chápter')).toBe(true);
  });

  it('finds a tag whole, among keywords and tags', () => {
    expect(is('tag:night')).toBe(true);
    expect(is('tag:nigh')).toBe(false);
    expect(is('tag:x', fact({ fields: { tags: 'x, y' } }))).toBe(true);
    expect(is('keywords:harbour')).toBe(true);
  });

  it('compares dates by the day, a month or a year as a whole', () => {
    expect(is('due:2026-11')).toBe(true);
    expect(is('due:2026')).toBe(true);
    expect(is('due:2026-11-20')).toBe(true);
    expect(is('due:<2026-12')).toBe(true);
    // After November is after its last day; before it, before its first.
    expect(is('due:>2026-11')).toBe(false);
    expect(is('due:<2026-11')).toBe(false);
    expect(is('due:>=2026-11')).toBe(true);
    expect(is('due:2026-11-01..2026-11-30')).toBe(true);
  });

  it('takes a checkbox by yes or no', () => {
    expect(is('done:no')).toBe(true);
    expect(is('done:yes')).toBe(false);
  });

  it('turns a condition round with -, a file without the field among those kept', () => {
    expect(is('-label:chapter')).toBe(false);
    expect(is('-label:scene')).toBe(true);
    expect(is('-label:scene', fact({ fields: {} }))).toBe(true);
    expect(is('label:scene', fact({ fields: {} }))).toBe(false);
  });

  it('finds by folder, by type, and by whether a field has a value', () => {
    expect(is('in:chapters')).toBe(true);
    expect(is('in:draft/chapters')).toBe(true);
    expect(is('in:draft')).toBe(true);
    expect(is('in:notes')).toBe(false);
    expect(is('type:markdown')).toBe(true);
    expect(is('type:md')).toBe(true);
    expect(is('type:R')).toBe(false);
    expect(is('type:.R', fact({ path: 'model.R', type: null, typeLabel: null }))).toBe(true);
    expect(is('header.words:header')).toBe(true);
    expect(is('has:due')).toBe(true);
    expect(is('has:synopsis')).toBe(false);
    expect(is('-has:synopsis')).toBe(true);
  });

  it('keeps every file while a condition waits for its value', () => {
    expect(is('status:')).toBe(true);
    expect(is('-status:')).toBe(true);
  });

  it('takes a document in a set as its list shows it: the type and default its set gives', () => {
    const set: Property[] = [
      { key: 'priority', name: 'Priority', type: 'number', default: 2, options: [], finishes: false },
      { key: 'reviewed', name: 'Reviewed', type: 'checkbox', default: false, options: [], finishes: false },
    ];
    const f = fact({ fields: { priority: '5' } });
    expect(is('Priority:>3', f, set)).toBe(true);
    // Without the field, the set's default.
    expect(is('Priority:2', fact({ fields: {} }), set)).toBe(true);
    expect(is('Priority:2', fact({ fields: {} }), null)).toBe(false);
  });
});

// Tuesday 1 December 2026, here.
const TODAY = new Date(2026, 11, 1, 15, 0);
/** A moment of that day, here, in UTC as the history keeps it. */
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12, 0).toISOString();
const withHistory = fact({
  history: {
    created: { date: at(2026, 3, 2), by: ['Ana'] },
    modified: { date: at(2026, 11, 28), by: ['Bo Lind'] },
    people: ['Bo Lind', 'Ana'],
  },
});
const when = (q: string, f: Fact = withHistory) => take(q).conditions.every((c) => holds(f, c, null, TODAY));

describe('dates as periods, and the history (0203, step 2)', () => {
  it('takes a typed date as the days it stands for', () => {
    expect(period('2026-11-20', TODAY)).toEqual(['2026-11-20', '2026-11-20']);
    expect(period('2026-02', TODAY)).toEqual(['2026-02-01', '2026-02-28']);
    expect(period('2024-02', TODAY)).toEqual(['2024-02-01', '2024-02-29']);
    expect(period('2026', TODAY)).toEqual(['2026-01-01', '2026-12-31']);
    expect(period('today', TODAY)).toEqual(['2026-12-01', '2026-12-01']);
    expect(period('Yesterday', TODAY)).toEqual(['2026-11-30', '2026-11-30']);
    // Weeks from Monday.
    expect(period('this-week', TODAY)).toEqual(['2026-11-30', '2026-12-06']);
    expect(period('last-week', TODAY)).toEqual(['2026-11-23', '2026-11-29']);
    expect(period('last-month', TODAY)).toEqual(['2026-11-01', '2026-11-30']);
    expect(period('this-year', TODAY)).toEqual(['2026-01-01', '2026-12-31']);
    expect(period('7d', TODAY)).toEqual(['2026-11-24', '2026-12-01']);
    expect(period('2w', TODAY)).toEqual(['2026-11-17', '2026-12-01']);
    expect(period('3m', TODAY)).toEqual(['2026-09-01', '2026-12-01']);
    expect(period('1y', TODAY)).toEqual(['2025-12-01', '2026-12-01']);
    expect(period('draft', TODAY)).toBeNull();
  });

  it('takes months and years ago to the month’s last day where it has no such day, not over into the next', () => {
    expect(period('1m', new Date(2026, 2, 31, 15))).toEqual(['2026-02-28', '2026-03-31']);
    expect(period('3m', new Date(2026, 4, 31, 15))).toEqual(['2026-02-28', '2026-05-31']);
    expect(period('1m', new Date(2024, 2, 30, 15))).toEqual(['2024-02-29', '2024-03-30']);
    expect(period('1y', new Date(2024, 1, 29, 15))).toEqual(['2023-02-28', '2024-02-29']);
    expect(period('2m', new Date(2027, 0, 31, 15))).toEqual(['2026-11-30', '2027-01-31']);
  });

  it('finds by when a file was made and last changed, a period taken whole', () => {
    expect(when('modified:7d')).toBe(true);
    expect(when('modified:last-week')).toBe(true);
    expect(when('modified:this-week')).toBe(false);
    expect(when('modified:2026-11')).toBe(true);
    expect(when('created:<7d')).toBe(true);
    expect(when('created:<2026-03')).toBe(false);
    expect(when('created:2026-03..2026-04')).toBe(true);
    expect(when('modified:>=last-month')).toBe(true);
    // A set's name for the column.
    expect(when('file.modified:2026-11-28')).toBe(true);
    // Never committed: no history, so nothing but what is turned round.
    expect(when('modified:2026', fact())).toBe(false);
    expect(when('-modified:2026', fact())).toBe(true);
    expect(when('has:modified', fact())).toBe(false);
  });

  it('finds by who made it, last changed it, or changed it at all', () => {
    expect(when('by:ana')).toBe(true);
    expect(when('by:lind')).toBe(true);
    expect(when('created-by:bo')).toBe(false);
    expect(when('modified-by:"bo lind"')).toBe(true);
  });

  it('says which conditions need the history', () => {
    expect(needsHistory(take('tag:x words:>3').conditions)).toBe(false);
    expect(needsHistory(take('modified:7d').conditions)).toBe(true);
    expect(needsHistory(take('-has:created').conditions)).toBe(true);
    expect(needsHistory(take('file.created-by:ana').conditions)).toBe(true);
  });

  it('shows a moment from the history as its day', () => {
    expect(shownValues(withHistory, take('modified:7d by:ana').conditions, null)).toEqual([
      { key: 'modified', value: '2026-11-28' },
      { key: 'by', value: 'Bo Lind, Ana' },
    ]);
  });
});

describe('what is kept and shown', () => {
  it('shows a file’s values for the conditions, not for those turned round or on its place', () => {
    const { conditions } = take('words:>10 tag:night -label:x in:draft status:');
    expect(shownValues(fact(), conditions, null)).toEqual([
      { key: 'words', value: '2,340' },
      { key: 'tag', value: 'harbour, Night' },
      { key: 'status', value: 'First draft' },
    ]);
  });

  it('says which header fields a list may be changed by (1117)', () => {
    const { conditions } = take('words:>10 tag:night -status:done has:due by:ana in:draft label:chapter');
    expect(editableFields(fact(), conditions, null)).toEqual([
      { key: 'tag', field: 'keywords', value: ['harbour', 'Night'], kind: 'tags' },
      { key: 'status', field: 'status', value: 'First draft' },
      { key: 'due', field: 'due', value: '2026-11-20' },
      { key: 'label', field: 'label', value: 'Chapter' },
    ]);
    // A set's date with a time of day: as it is written, its time not lost.
    const dated: Property[] = [{ key: 'due', name: 'Due', type: 'date', default: null, options: [], finishes: false }];
    expect(editableFields(fact({ fields: { due: '2026-11-20 14:30' } }), take('due:2026-11').conditions, dated)).toEqual([{ key: 'due', field: 'due', value: '2026-11-20 14:30' }]);
    expect(editableFields(fact({ fields: { due: '2026-11-20' } }), take('due:2026-11').conditions, dated)).toEqual([{ key: 'due', field: 'due', value: '2026-11-20', kind: 'date' }]);
    // Typed in another case: the header's own name for it.
    expect(editableFields(fact({ fields: { priority: 'High' } }), take('Priority:high').conditions, null)).toEqual([{ key: 'Priority', field: 'priority', value: 'High' }]);
    // Keywords and tags both: which is meant cannot be told. A file that is no document: not here.
    expect(editableFields(fact({ fields: { keywords: ['a'], tags: ['b'] } }), take('tag:a').conditions, null)).toEqual([]);
    expect(editableFields(fact({ file: true }), conditions, null)).toEqual([]);
    // As its set has it: its kind, its choices, its default where the document has none.
    const set: Property[] = [{ key: 'status', name: 'Status', type: 'select', default: 'To do', options: ['To do', 'Done'], finishes: false }];
    expect(editableFields(fact({ fields: {} }), take('status:do').conditions, set)).toEqual([{ key: 'status', field: 'status', value: 'To do', imputed: true, kind: 'select', options: ['To do', 'Done'] }]);
  });

  it('keeps a header’s fields as plain data', () => {
    expect(plainFields({ due: new Date('2026-11-20T00:00:00Z'), n: 3, tags: ['a', { x: 1 }], map: { a: 1 }, none: null })).toEqual({ due: '2026-11-20', n: 3, tags: ['a'], none: null });
  });
});

describe('properties other components add (0218)', () => {
  const added = (key: string) => (['code', 'comments'].includes(key.toLowerCase()) ? { key: key.toLowerCase(), from: 'annotations' } : null);
  const takeAdded = (q: string) => takeConditions(q, (k) => k === 'code' || known(k), added);
  const coded = fact({ fields: { code: 'in the header' }, added: { code: ['Harbour', 'Place'], comments: 3 } });
  const isAdded = (q: string, f: Fact = coded) => takeAdded(q).conditions.every((c) => holds(f, c, null));

  it('reads their keys before a header field of the same name, saying whose they are', () => {
    expect(takeAdded('Code:harbour -has:comments header.code:x').conditions).toEqual([
      { key: 'code', op: ':', value: 'harbour', not: false, from: 'annotations' },
      { key: 'has', op: ':', value: 'comments', not: true, from: 'annotations' },
      { key: 'header.code', op: ':', value: 'x', not: false },
    ]);
  });

  it('compares the values they give, as a header field’s are', () => {
    expect(isAdded('code:harbour')).toBe(true);
    expect(isAdded('code:place')).toBe(true);
    expect(isAdded('code:harb')).toBe(false);
    expect(isAdded('comments:>2')).toBe(true);
    expect(isAdded('comments:1..2')).toBe(false);
    expect(isAdded('has:comments')).toBe(true);
    expect(isAdded('-has:comments', fact())).toBe(true);
    expect(isAdded('header.code:header')).toBe(true);
    // None given: no value, whatever the header has.
    expect(isAdded('code:harbour', fact({ fields: { code: 'Harbour' } }))).toBe(false);
  });

  it('shows a file’s values for them', () => {
    expect(shownValues(coded, takeAdded('code:harbour comments:>1').conditions, null)).toEqual([
      { key: 'code', value: 'Harbour, Place' },
      { key: 'comments', value: '3' },
    ]);
  });

  it('lists them with how many files have each and the values in use', () => {
    const values = new Map<string, { [key: string]: Json }>([['a.md', { code: ['Harbour', 'Place'], comments: 2 }], ['b.md', { code: ['Place'] }], ['c.md', {}]]);
    expect(addedList([{ key: 'code', from: 'annotations', kind: 'tags', about: 'a code' }, { key: 'comments', from: 'annotations', kind: 'number', about: 'comments' }], values)).toEqual([
      { key: 'code', from: 'annotations', kind: 'tags', about: 'a code', count: 2, values: [{ value: 'Place', count: 2 }, { value: 'Harbour', count: 1 }] },
      { key: 'comments', from: 'annotations', kind: 'number', about: 'comments', count: 1, values: [] },
    ]);
  });

  it('leaves Kuraa’s own fields out of what is suggested (0207)', () => {
    const list = propertyList([{ ...fact(), fields: { 'kuraa-document-id': 'k7f3q2', status: 'Done' } }], new Map());
    expect(list.fields.map((f) => f.key)).toEqual(['status']);
  });
});
