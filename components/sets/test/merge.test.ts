// A set's file changed on two devices at once, merged by its settings (../src/merge.ts, 1087).
import { describe, expect, it } from 'vitest';
import { mergeSet } from '../src/merge.js';
import { emptySet, readSet, writeSet, type DocumentSet, type Property } from '../src/set.js';

const column = (key: string, over: Partial<Property> = {}): Property => ({ key, name: key, type: 'text', default: null, options: [], finishes: false, ...over });
const stage = (options: string[]) => column('stage', { type: 'select', options });
const start: DocumentSet = { ...emptySet('Issues'), properties: [column('done', { type: 'checkbox' }), stage(['new', 'open'])], list: { ...emptySet('').list, sort: { key: 'done', descending: true } } };
const base = writeSet(start);
const change = (over: Partial<DocumentSet>) => writeSet({ ...start, ...over }, base);
const list = (over: Partial<DocumentSet['list']>) => change({ list: { ...start.list, ...over } });

/** Merged with Ada's first and Bo's the later, and the other way about: no marks, no conflict. */
function merged(a: string, b: string, [ada, bo]: [number?, number?] = [1, 2], from = base): DocumentSet {
  const { text, conflicts } = mergeSet(from, a, b, [{ by: 'Ada', changed: ada }, { by: 'Bo', changed: bo }]);
  expect(conflicts).toBe(0);
  expect(text).not.toMatch(/^[<|=>]{7}/m);
  return readSet('Issues', text);
}

describe('a set’s file merged by its settings', () => {
  it('keeps the later of two sorts, whole, whichever side it is on', () => {
    const byStage = list({ sort: { key: 'stage', descending: false } });
    const byTime = list({ sort: { key: 'file.modified', descending: true } });
    expect(merged(byStage, byTime, [1, 2]).list.sort).toEqual({ key: 'file.modified', descending: true });
    expect(merged(byStage, byTime, [2, 1]).list.sort).toEqual({ key: 'stage', descending: false });
    // When is not known, or the same: the same one, whichever side is first.
    expect(merged(byStage, byTime, []).list.sort).toEqual(merged(byTime, byStage, []).list.sort);
    expect(merged(byStage, byTime, [3, 3]).list.sort).toEqual(merged(byTime, byStage, [3, 3]).list.sort);
  });

  it('takes both of two different settings changed, the earlier’s too', () => {
    const s = merged(list({ sort: null, body: false }), list({ hideFinished: true, titleAt: 1 }));
    expect(s.list).toMatchObject({ sort: null, body: false, hideFinished: true, titleAt: 1 });
  });

  it('meets a column by its key: one added on each side, one changed, one taken away', () => {
    const [done, st] = start.properties as [Property, Property];
    const s = merged(change({ properties: [{ ...done, name: 'Finished' }, st, column('due', { type: 'date' })] }), change({ properties: [done, column('who')] }));
    expect(s.properties.map((p) => [p.key, p.name])).toEqual([['done', 'Finished'], ['due', 'due'], ['who', 'who']]);
  });

  it('keeps the options both sides added to a column, the later change’s last, and drops one taken away', () => {
    const options = (o: string[]) => change({ properties: [start.properties[0]!, stage(o)] });
    expect(merged(options(['new', 'open', 'held']), options(['open', 'closed'])).properties[1]!.options).toEqual(['open', 'held', 'closed']);
    expect(merged(options(['new', 'open', 'held']), options(['open', 'closed']), [2, 1]).properties[1]!.options).toEqual(['open', 'closed', 'held']);
  });

  it('shows one view, the later chosen, the other kept', () => {
    const board = change({ board: 'stage' });
    const calendar = change({ calendar: 'due' });
    expect(merged(board, calendar)).toMatchObject({ calendar: 'due' });
    expect(merged(board, calendar, [2, 1])).toMatchObject({ board: 'stage' });
    expect(mergeSet(base, board, calendar, [{ by: 'Ada', changed: 1 }, { by: 'Bo', changed: 2 }]).text).toContain('type: board');
  });

  it('keeps each side’s comments where their lines do not meet, and what Kuraa does not know', () => {
    const a = base.replace('properties:', 'owner: Ana # who looks after it\nproperties:');
    const { text } = mergeSet(base, a, list({ sort: null }), [{ by: 'Ada' }, { by: 'Bo' }]);
    expect(text).toContain('owner: Ana # who looks after it');
    expect(readSet('Issues', text).list.sort).toBeNull();
  });

  it('merges by lines a file that is not YAML, and never throws', () => {
    const { text, conflicts } = mergeSet(base, `${base}\t: [`, list({ sort: null }), [{ by: 'Ada' }, { by: 'Bo' }]);
    expect(text).toContain('\t: [');
    expect(text).toContain('order: descending');
    expect(conflicts).toBe(1);
    expect(() => mergeSet('', 'a: &x 1\nb: *x\n', 'b: 2\n', [{ by: 'Ada' }, { by: 'Bo' }])).not.toThrow();
  });
});
