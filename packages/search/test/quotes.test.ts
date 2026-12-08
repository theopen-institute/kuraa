// Search's quoting rules (0154, 0203, 0217): a phrase or a value in quotes, straight, “typographic”, „German“ or
// «French», closed or still being typed; read alike by the phrases searched for, the conditions taken out and the part
// of the field suggestions are for.
import { describe, expect, it } from 'vitest';
import { takeConditions } from '../src/properties.js';
import { parseQuery } from '../src/query.js';
import { suggest, tokenAt } from '../src/suggest.js';
import type { PropertyList } from '../src/properties.js';

const known = (key: string) => ['status', 'due', 'label'].includes(key);
const take = (q: string) => takeConditions(q, known);
const words = (rest: string) => rest.split(/\s+/).filter(Boolean);
const phrases = (q: string) => parseQuery(q, []).phrases;

describe('phrases in quotes', () => {
  it('reads each kind of quote, closed', () => {
    expect(phrases('"kelp forest"')).toEqual(['kelp forest']);
    expect(phrases('“kelp forest”')).toEqual(['kelp forest']);
    expect(phrases('„kelp forest“')).toEqual(['kelp forest']);
    expect(phrases('„kelp forest”')).toEqual(['kelp forest']);
    expect(phrases('«kelp forest»')).toEqual(['kelp forest']);
  });

  it('reads one still being typed to the end, and several in a query, the words between them words', () => {
    expect(phrases('tide "kelp fo')).toEqual(['kelp fo']);
    expect(phrases('tide “kelp fo')).toEqual(['kelp fo']);
    expect(phrases('tide „kelp fo')).toEqual(['kelp fo']);
    expect(phrases('tide «kelp fo')).toEqual(['kelp fo']);
    const q = parseQuery('“sea wall” tide «kelp forest» "urch', []);
    expect(q.phrases).toEqual(['sea wall', 'kelp forest', 'urch']);
    expect(q.clauses.map((c) => c.terms[0])).toEqual(['sea', 'wall', 'kelp', 'forest', 'urch', 'tide']);
  });

  it('closes a quote only by its own closing mark: a straight one by a straight one, “ by ”, „ by “ or ”, « by »', () => {
    expect(phrases('“a "b" c”')).toEqual(['a "b" c']);
    expect(phrases('"a “b” c"')).toEqual(['a “b” c']);
    expect(phrases('«a “b” c»')).toEqual(['a “b” c']);
    expect(phrases('„a“ b”')).toEqual(['a']);
    // A quote within a word opens a phrase too; an empty one is none.
    expect(phrases('ab"cd" ef')).toEqual(['cd']);
    expect(phrases('"" tide')).toEqual([]);
  });
});

describe('conditions with values in quotes', () => {
  it('reads each kind of quote, closed or still being typed, and a comparison before it', () => {
    for (const q of ['status:"first draft"', 'status:“first draft”', 'status:„first draft“', 'status:«first draft»']) {
      expect(take(q).conditions, q).toEqual([{ key: 'status', op: ':', value: 'first draft', not: false }]);
    }
    for (const q of ['status:"first dr', 'status:“first dr', 'status:„first dr', 'status:«first dr']) {
      expect(take(q).conditions[0], q).toMatchObject({ value: 'first dr' });
    }
    expect(take('due:<="2026-12"').conditions[0]).toMatchObject({ op: '<=', value: '2026-12' });
    expect(take('-label:«red one» tide').conditions[0]).toMatchObject({ key: 'label', value: 'red one', not: true });
  });

  it('takes the condition out, its value in quotes whole, and leaves the words around it', () => {
    const { conditions, rest } = take('tide status:"first draft" kelp “sea wall”');
    expect(conditions).toHaveLength(1);
    expect(words(rest)).toEqual(['tide', 'kelp', '“sea', 'wall”']);
    // A value without quotes runs to the next space.
    expect(take('status:first draft').conditions[0]).toMatchObject({ value: 'first' });
    // After a value's closing quote, what follows is words.
    expect(words(take('status:"first"draft').rest)).toEqual(['draft']);
    // A key not known here is words, its value in quotes with it.
    expect(take('note:"status:draft"').conditions).toEqual([]);
  });

  it('takes none from within a phrase in quotes: the phrase is one part, as suggestions read it', () => {
    const { conditions, rest } = take('tide "kelp status:draft" urchins');
    expect(conditions).toEqual([]);
    expect(parseQuery(rest, []).phrases).toEqual(['kelp status:draft']);
  });
});

describe('the part of the field the cursor is in', () => {
  it('keeps a part in quotes whole, each kind, closed or being typed, with the words joined to it', () => {
    expect(tokenAt('tide status:“first draft” kelp', 14)).toEqual({ start: 5, end: 25, text: 'status:“first draft”' });
    expect(tokenAt('tide status:„first draft“ kelp', 25)).toEqual({ start: 5, end: 25, text: 'status:„first draft“' });
    expect(tokenAt('tide status:«first dr', 21)).toEqual({ start: 5, end: 21, text: 'status:«first dr' });
    expect(tokenAt('a"b c"d e', 4)).toEqual({ start: 0, end: 7, text: 'a"b c"d' });
    // At a part's end, and between parts.
    expect(tokenAt('tide kelp', 4)).toEqual({ start: 0, end: 4, text: 'tide' });
    expect(tokenAt('tide kelp', 5)).toEqual({ start: 5, end: 9, text: 'kelp' });
  });

  it('suggests a value with a space in quotes, whatever quote it was begun with', () => {
    const list: PropertyList = { fields: [{ key: 'status', count: 3, kind: 'text', values: [{ value: 'First draft', count: 3 }] }], folders: [], types: [] };
    for (const q of ['status:"fir', 'status:“fir', 'status:„fir', 'status:«fir']) {
      expect(suggest(q, q.length, list).map((s) => s.query), q).toEqual(['status:"First draft" ']);
    }
  });
});
