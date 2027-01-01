// A set's documents' histories (0166): made and last changed, and by whom, from
// the commits newest first, renames followed, what is not committed yet over it.
import { describe, expect, it } from 'vitest';
import type { FileChange, HistoryCommit } from '@kuraa-writer/host-kit';
import { fakeHostContext } from '@kuraa-writer/component-fakes';
import { Histories, historiesFrom, withEdited } from '../src/history.js';

const ana = { name: 'Ana', email: 'ana@example.org' };
const bo = { name: 'Bo', email: 'bo@example.org' };
const device = { name: 'Kuraa', email: 'device@example.org' };
const commit = (id: string, date: string, author = device, coAuthors: (typeof ana)[] = []): HistoryCommit => ({ id, date, author, coAuthors, merge: false });

// Newest first: c4 changes the report (Bo, by an automatic save naming him); c3 moves milk into the set; c2 changes
// milk (Ana's own commit); c1 adds both.
const LOG = [
  commit('c4', '2026-11-30T10:00:00+01:00', device, [bo]),
  commit('c3', '2026-11-29T10:00:00Z', ana),
  commit('c2', '2026-11-28T10:00:00Z', ana),
  commit('c1', '2026-11-27T10:00:00Z', device, [ana, bo]),
];
const CHANGES: Record<string, FileChange[]> = {
  c4: [{ from: 'todo/report.md', to: 'todo/report.md' }],
  c3: [{ from: 'milk.md', to: 'todo/milk.md', moved: true }],
  c2: [{ from: 'milk.md', to: 'milk.md' }, { from: 'other.md', to: 'other.md' }],
  c1: [{ from: null, to: 'milk.md' }, { from: null, to: 'todo/report.md' }],
};
const changes = (id: string) => CHANGES[id] ?? [];

describe('a set’s documents’ histories', () => {
  it('finds each document’s last change and its making, through its moves, crediting co-authors before the author', () => {
    const h = historiesFrom(['todo/milk.md', 'todo/report.md', 'todo/new.md'], LOG, changes);
    expect(h.get('todo/milk.md')).toEqual({
      created: { date: '2026-11-27T10:00:00.000Z', by: ['Ana', 'Bo'] },
      modified: { date: '2026-11-28T10:00:00.000Z', by: ['Ana'] },
    });
    // A moment kept in UTC, so that moments sort as written.
    expect(h.get('todo/report.md')?.modified).toEqual({ date: '2026-11-30T09:00:00.000Z', by: ['Bo'] });
    expect(h.get('todo/report.md')?.created?.date).toBe('2026-11-27T10:00:00.000Z');
    // Only moved, as far as the history goes: changed when it was made.
    expect(historiesFrom(['todo/milk.md'], LOG.slice(1, 2), changes).get('todo/milk.md')?.modified?.date).toBe('2026-11-29T10:00:00.000Z');
    // Not in the history: nothing.
    expect(h.get('todo/new.md')).toEqual({ created: null, modified: null });
  });

  it('takes what is open and not committed as changed now, by those changing it; made now, where it is new', () => {
    const h = historiesFrom(['todo/milk.md', 'todo/new.md'], LOG, changes);
    const now = new Date('2026-11-30T12:00:00Z');
    withEdited(h, [
      { path: 'todo/milk.md', before: 'x', after: 'y', people: [bo] },
      { path: 'todo/new.md', before: null, after: 'z', people: [ana] },
      { path: 'elsewhere.md', before: null, after: 'z', people: [ana] },
    ], now);
    expect(h.get('todo/milk.md')?.modified).toEqual({ date: '2026-11-30T12:00:00.000Z', by: ['Bo'] });
    expect(h.get('todo/milk.md')?.created?.date).toBe('2026-11-27T10:00:00.000Z');
    expect(h.get('todo/new.md')).toEqual({ created: { date: '2026-11-30T12:00:00.000Z', by: ['Ana'] }, modified: { date: '2026-11-30T12:00:00.000Z', by: ['Ana'] } });
    expect(h.has('elsewhere.md')).toBe(false);
  });

  it('takes a document in no commit’s dates from its file, by those writing it now if any are (1155)', async () => {
    const times = { created: '2026-11-25T08:00:00.000Z', modified: '2026-11-26T08:00:00.000Z' };
    const edited = [{ path: 'b.md', before: null, after: 'z', people: [ana] }];
    const h = await new Histories(fakeHostContext({ fileTimes: { 'a.md': times, 'b.md': times }, edited })).of(['a.md', 'b.md', 'gone.md']);
    expect(h.get('a.md')).toEqual({ created: { date: times.created, by: [] }, modified: { date: times.modified, by: [] } });
    expect(h.get('b.md')?.created).toEqual({ date: times.created, by: ['Ana'] });
    expect(h.get('b.md')?.modified?.by).toEqual(['Ana']);
    expect(h.get('gone.md')).toEqual({ created: null, modified: null });
  });

  it('lists everyone credited with any change, newest first, when asked (Search’s by:, 0203)', () => {
    const h = historiesFrom(['todo/milk.md', 'todo/report.md', 'todo/new.md'], LOG, changes, { people: true });
    expect(h.get('todo/milk.md')?.people).toEqual(['Ana', 'Bo']);
    expect(h.get('todo/report.md')?.people).toEqual(['Bo', 'Ana']);
    expect(h.get('todo/new.md')?.people).toEqual([]);
    withEdited(h, [{ path: 'todo/new.md', before: null, after: 'z', people: [ana] }, { path: 'todo/milk.md', before: 'x', after: 'y', people: [bo] }], new Date('2026-11-30T12:00:00Z'));
    expect(h.get('todo/new.md')?.people).toEqual(['Ana']);
    expect(h.get('todo/milk.md')?.people).toEqual(['Bo', 'Ana']);
    // Not asked: as before.
    expect(historiesFrom(['todo/milk.md'], LOG, changes).get('todo/milk.md')).not.toHaveProperty('people');
  });
});
