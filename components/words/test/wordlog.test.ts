// Words written by day (0094), and templates (0211) not among them: a history of a few commits in memory.
import { describe, expect, it } from 'vitest';
import type { FileChange, WorkspaceContext } from '@kuraa-writer/host-kit';
import { dayOf, WordLog } from '../src/wordlog.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org' };
const DAY = '2026-12-29';
type Commit = { id: string; files: (FileChange & { before?: string; after?: string })[] };

/** A workspace with these commits, all on one day, and these templates folders; what it keeps outlives a WordLog. */
function workspace(commits: Commit[], folders: string[]) {
  const kept = new Map<string, unknown>();
  const edited: { path: string; before: string | null; after: string; people: (typeof ANA)[] }[] = [];
  const ctx = {
    belongsTo: () => null,
    typeOf: () => ({ prose: (text: string) => text }),
    service: () => ({ list: async () => folders }),
    kept: (name: string) => ({ json: async () => kept.get(name) ?? null, setJson: async (v: unknown) => void kept.set(name, v), remove: async () => void kept.delete(name) }),
    edited: async () => edited,
    history: {
      log: async () => commits.map((c) => ({ id: c.id, date: `${DAY}T10:00:00+01:00`, author: ANA, coAuthors: [], merge: false })),
      changes: async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, commits.find((c) => c.id === id)!.files])),
      read: async (asks: { commit: string; path: string; before?: boolean }[]) => asks.map((a) => {
        const f = commits.find((c) => c.id === a.commit)!.files.find((x) => (a.before ? x.from : x.to) === a.path);
        return (a.before ? f?.before : f?.after) ?? null;
      }),
    },
  } as unknown as WorkspaceContext;
  const net = async (day = DAY) => (await new WordLog(ctx).days(DAY)).find((d) => d.date === day)?.people[0]?.net ?? 0;
  return { net, edited };
}

describe('templates and the words written each day', () => {
  it('counts what is written elsewhere, and nothing written in, moved into or deleted from a templates folder', async () => {
    const { net } = workspace([
      { id: 'a', files: [{ from: null, to: 'novel/a.md', after: 'one two three' }, { from: null, to: 'Kit/scene.md', after: 'where and who' }] },
      { id: 'b', files: [{ from: 'novel/a.md', to: 'Kit/a.md', before: 'one two three', after: 'one two three' }] },
      { id: 'c', files: [{ from: 'Kit/scene.md', to: null, before: 'where and who' }] },
      // Moved out: only what changed in it.
      { id: 'd', files: [{ from: 'Kit/a.md', to: 'novel/a.md', before: 'one two three', after: 'one two three four' }] },
    ], ['Kit']);
    expect(await net()).toBe(4);
  });

  it('leaves out a template being typed in', async () => {
    const { net, edited } = workspace([], ['Kit']);
    edited.push({ path: 'Kit/scene.md', before: 'where', after: 'where and who', people: [ANA] }, { path: 'novel/a.md', before: 'one', after: 'one two', people: [ANA] });
    expect(await net(dayOf())).toBe(1);
  });

  it('keeps a day already counted as it was, once a folder becomes a templates folder', async () => {
    const commits: Commit[] = [{ id: 'a', files: [{ from: null, to: 'Kit/scene.md', after: 'where and who' }] }];
    const folders: string[] = [];
    const { net } = workspace(commits, folders);
    expect(await net()).toBe(3);
    folders.push('Kit');
    commits.push({ id: 'b', files: [{ from: 'Kit/scene.md', to: 'Kit/scene.md', before: 'where and who', after: 'where and who and when' }] });
    expect(await net()).toBe(3);
  });
});
