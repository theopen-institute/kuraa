// The history panel's grouping of the host's saves into editing sessions (0317: History's).
import { describe, expect, it } from 'vitest';
import type { DocumentVersion } from '@kuraa-writer/page-kit';
import { groupHistory, partsOf, peopleOf } from '../src/history.js';

const at = (h: number) => new Date(Date.UTC(2026, 10, 18, h)).toISOString();
const c = (id: string, hour: number, kind: DocumentVersion['kind'], subject = 'Edit Notes: Methods (Ada)'): DocumentVersion =>
  ({ id, author: { name: 'Ada', email: 'ada@example.org' }, date: at(hour), subject, coAuthors: [], path: 'n.md', kind });

describe('groupHistory', () => {
  it('folds consecutive saves close in time into sessions; versions and merges stand alone', () => {
    const commits = [c('a', 12, 'autosave'), c('b', 11, 'autosave'), c('v', 10, 'commit', 'Draft for Bo'), c('d', 9, 'autosave'), c('e', 3, 'autosave'), c('m', 2, 'merge')];
    expect(groupHistory(commits).map((e) => (e.kind === 'session' ? e.versions.map((x) => x.id).join('') : e.version.id))).toEqual(['ab', 'v', 'd', 'e', 'm']);
  });

  it('reads the parts a session changed as the core gives them, oldest first, never its messages (1000 K10)', () => {
    const saved = (id: string, hour: number, parts: string[]) => ({ ...c(id, hour, 'autosave', 'Saved: words no pattern reads'), parts });
    expect(partsOf([saved('a', 2, ['Results', 'Methods']), saved('b', 1, ['Methods'])])).toEqual(['Methods', 'Results']);
    expect(partsOf([c('a', 2, 'autosave', 'Edit Notes: Results, Methods (Ada, Bo)')])).toEqual([]);
  });
});

describe('peopleOf (0902)', () => {
  it('names whom each version credits: its co-authors, else its author (git’s, for the device)', () => {
    const moved = { ...c('m', 4, 'commit', 'Move Notes/'), author: { name: 'bo', email: 'bo@laptop.local' }, coAuthors: [{ name: 'Bo Lind', email: 'bo@example.org' }] };
    expect(peopleOf([moved])).toBe('Bo Lind');
    expect(peopleOf([c('a', 2, 'commit')])).toBe('Ada');
    expect(peopleOf([moved, c('a', 2, 'commit'), { ...moved, id: 'n' }])).toBe('Bo Lind, Ada');
  });
});
