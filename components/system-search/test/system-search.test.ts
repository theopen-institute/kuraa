// The system's search (0391, step 3; a component since 0629): what is given to it, and only what changed, from the
// person's workspaces on the device (`kuraa.workspaces`), its record kept by its part.
import { describe, expect, it } from 'vitest';
import { fakePersonContext, fakeWorkspaces, type FakeWorkspace } from '@kuraa-writer/component-fakes';
import type { SearchIndexService, SearchItem } from '@kuraa-writer/platform-kit';
import { systemSearchFeature } from '../src/index.js';
import { MOST_TEXT, searchItem, SystemSearch } from '../src/system-search.js';

/** The system's index, as calls to it (whose each is, the core's to say: not said here). */
function index() {
  const calls: unknown[][] = [];
  const service: SearchIndexService = {
    put: async (items) => void calls.push(['put', items]),
    remove: async (ws, paths) => void calls.push(['remove', ws, paths]),
    forget: async (ws) => void calls.push(['forget', ws]),
    clear: async () => void calls.push(['clear']),
  };
  return { service, calls, take: () => calls.splice(0) };
}

/** A search over these workspaces, its record kept as its part keeps one. */
function search(workspaces: FakeWorkspace[], o: { index?: ReturnType<typeof index> | null } = {}) {
  const i = o.index === undefined ? index() : o.index;
  const ws = fakeWorkspaces({ workspaces });
  const ctx = fakePersonContext({ id: 'system-search' });
  const s = new SystemSearch({ index: () => i?.service ?? null, workspaces: ws, kept: ctx.kept('given'), log: () => undefined });
  return { s, i: i!, ws, kept: () => ctx.keptFiles.get('given') ?? null };
}

describe('the system search', () => {
  it('is given a document by its title, its workspace and how it starts, and its words', () => {
    const item = searchItem({ id: 'w1', name: 'Thesis' }, 'ch/one.md', 'One', 'One\n\nIt  began\nwith a word.');
    expect(item).toEqual({ workspace: 'w1', path: 'ch/one.md', title: 'One', description: 'Thesis · It began with a word.', text: 'One\n\nIt  began\nwith a word.' });
    // No title: its file's name; no words: the workspace alone.
    expect(searchItem({ id: 'w1', name: 'Thesis' }, 'ch/two.md', null, '')).toMatchObject({ title: 'two', description: 'Thesis' });
    // A long one: its line cut at a word, its words at the most given.
    const long = searchItem({ id: 'w1', name: 'T' }, 'a.md', null, `${'word '.repeat(50_000)}`);
    expect(long.description!.length).toBeLessThan(170);
    expect(long.description!.endsWith('word…')).toBe(true);
    expect(long.text!.length).toBe(MOST_TEXT);
  });

  it('gives everything once, after clearing what it cannot know of, then only what changed', async () => {
    const w: FakeWorkspace = {
      id: 'w1',
      name: 'Thesis',
      documents: {
        'a.md': { title: 'A', text: 'A\n\nalpha', stamp: 'file:1' },
        'b.md': { title: 'B', text: 'B\n\nbeta', stamp: 'file:1' },
      },
    };
    const { s, i, kept } = search([w]);
    await s.keep();
    const first = i.take();
    expect(first[0]).toEqual(['clear']);
    expect((first[1] as ['put', SearchItem[]])[1].map((x) => x.path)).toEqual(['a.md', 'b.md']);
    expect(first).toHaveLength(2);
    expect(JSON.parse(kept()!).workspaces.w1.items['a.md'][0]).toBe('file:1');

    // Nothing changed: nothing said.
    await s.keep();
    expect(i.take()).toEqual([]);

    // a's stamp changed but not its words (its room closed): not given again; b's words changed; c new; then b gone.
    w.documents!['a.md']!.stamp = 'room:x';
    w.documents!['b.md'] = { title: 'B', text: 'B\n\nbeta two', stamp: 'file:2' };
    w.documents!['c.md'] = { title: 'C', text: 'C', stamp: 'file:1' };
    await s.keep();
    const put = i.take();
    expect(put).toHaveLength(1);
    expect((put[0] as ['put', SearchItem[]])[1].map((x) => x.path)).toEqual(['b.md', 'c.md']);
    delete w.documents!['b.md'];
    await s.keep();
    expect(i.take()).toEqual([['remove', 'w1', ['b.md']]]);
  });

  it('gives every document again when its workspace is renamed, and forgets a workspace off the list', async () => {
    const w: FakeWorkspace = { id: 'w1', name: 'Thesis', documents: { 'a.md': { title: 'A', text: 'A', stamp: 'file:1' } } };
    const v: FakeWorkspace = { id: 'w2', name: 'Notes', documents: { 'n.md': { title: 'N', text: 'N', stamp: 'file:1' } } };
    const { s, i, ws } = search([w, v]);
    await s.keep();
    i.take();
    w.name = 'Dissertation';
    await s.keep();
    const again = i.take();
    expect(again).toHaveLength(1);
    expect((again[0] as ['put', SearchItem[]])[1][0]).toMatchObject({ path: 'a.md', description: 'Dissertation' });
    // Not open (opening, or failed to): kept; off the list: taken out.
    v.open = false;
    await s.keep();
    expect(i.take()).toEqual([]);
    ws.workspaces.splice(1, 1);
    await s.keep();
    expect(i.take()).toEqual([['forget', 'w2']]);
  });

  it('starts again from nothing where its record is of another version, and gives nothing where there is no index', async () => {
    const w: FakeWorkspace = { id: 'w1', name: 'T', documents: { 'a.md': { title: 'A', text: 'A', stamp: 'file:1' } } };
    const none = search([w], { index: null });
    await none.s.keep();
    expect(none.kept()).toBe(null);

    const ctx = fakePersonContext({ id: 'system-search' });
    await ctx.kept('given').setJson({ version: 0, workspaces: { w1: { name: 'T', items: { 'a.md': ['file:1', 'x'] } } } });
    const i = index();
    await new SystemSearch({ index: () => i.service, workspaces: fakeWorkspaces({ workspaces: [w] }), kept: ctx.kept('given'), log: () => undefined }).keep();
    expect(i.take().map((c) => c[0])).toEqual(['clear', 'put']);
  });

  it('as its part: kept in step on its clock, a workspace taken off the list forgotten at once, its record gone as its person leaves (0402)', async () => {
    const i = index();
    const ws = fakeWorkspaces({ feature: 'system-search', workspaces: [{ id: 'w1', name: 'T', documents: { 'a.md': { title: 'A', text: 'A', stamp: 'file:1' } } }] });
    const ctx = fakePersonContext({ feature: systemSearchFeature, services: { workspaces: ws, 'platform.searchIndex': i.service } });
    const part = systemSearchFeature.person!(ctx);
    // Nothing until its first round, a minute after it starts.
    await ctx.advance(30_000);
    expect(i.take()).toEqual([]);
    await ctx.advance(30_000);
    expect(i.take().map((c) => c[0])).toEqual(['clear', 'put']);
    expect(ctx.keptFiles.has('given')).toBe(true);

    await ws.tell({ kind: 'removed', workspace: 'w1' });
    expect(i.take()).toEqual([['forget', 'w1']]);

    // Its person leaving: its record taken away, and nothing more given.
    ws.workspaces[0]!.documents!['b.md'] = { title: 'B', text: 'B', stamp: 'file:1' };
    await ws.tell({ kind: 'left' });
    expect(ctx.keptFiles.has('given')).toBe(false);
    await ctx.advance(10 * 60_000);
    expect(i.take()).toEqual([]);
    await ctx.close(part);
  });
});
