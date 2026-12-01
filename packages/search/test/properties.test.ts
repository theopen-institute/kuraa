// Searching by a document's properties (0201): conditions read from a query, and whether a file's facts hold to them.
import { describe, expect, it } from 'vitest';
import type { Property } from '@kuraa/sets/contract';
import { holds, plainFields, shownValues, takeConditions, type Condition, type Fact } from '../src/properties.js';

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

describe('what is kept and shown', () => {
  it('shows a file’s values for the conditions, not for those turned round or on its place', () => {
    const { conditions } = take('words:>10 tag:night -label:x in:draft status:');
    expect(shownValues(fact(), conditions, null)).toEqual([
      { key: 'words', value: '2,340' },
      { key: 'tag', value: 'harbour, Night' },
      { key: 'status', value: 'First draft' },
    ]);
  });

  it('keeps a header’s fields as plain data', () => {
    expect(plainFields({ due: new Date('2026-11-20T00:00:00Z'), n: 3, tags: ['a', { x: 1 }], map: { a: 1 }, none: null })).toEqual({ due: '2026-11-20', n: 3, tags: ['a'], none: null });
  });
});
