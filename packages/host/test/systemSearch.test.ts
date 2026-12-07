// The system's search (0391, step 3): what is given to it, and only what changed.
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SearchIndexService, SearchItem } from '@kuraa-writer/platform-kit';
import { makePlatform, reportFor } from '@kuraa-writer/platform-kit';
import { MOST_TEXT, searchItem, SystemSearch, type SearchedWorkspace } from '../src/systemSearch.js';

/** The system's index, as calls to it. */
function index() {
  // Whose (0479), where it is said.
  const calls: unknown[][] = [];
  const whose = (person: string | undefined) => (person === undefined ? [] : [person]);
  const service: SearchIndexService = {
    put: async (items) => void calls.push(['put', items]),
    remove: async (ws, paths, person) => void calls.push(['remove', ws, paths, ...whose(person)]),
    forget: async (ws, person) => void calls.push(['forget', ws, ...whose(person)]),
    clear: async (person) => void calls.push(['clear', ...whose(person)]),
  };
  return { service, calls, take: () => calls.splice(0) };
}

/** A workspace of documents, each its title, its words and its stamp. */
function workspace(id: string, name: string, docs: { [path: string]: { title: string | null; text: string; stamp: string } }): SearchedWorkspace & { docs: typeof docs } {
  const ws = {
    id,
    name,
    docs,
    host: {
      dir: '/nowhere',
      log: () => undefined,
      workspaceIndex: {
        documents: async () => Object.entries(ws.docs).map(([path, d]) => ({ path, title: d.title, id: null, fields: {}, headings: [], links: [] })),
        stampOf: (path: string) => ws.docs[path]?.stamp,
      },
      // Its type reads its words as they are.
      typeFor: () => ({ parse: (t: string) => ({ doc: { content: { size: t.length }, textBetween: () => t } }) }),
      liveTextOf: async (path: string) => ws.docs[path]?.text,
    },
  };
  return ws as unknown as SearchedWorkspace & { docs: typeof docs };
}

async function search() {
  const dir = await mkdtemp(join(tmpdir(), 'kuraa-search-'));
  const file = join(dir, '.kuraa-system-search.json');
  const i = index();
  return { i, file, s: new SystemSearch({ index: i.service, file, log: () => undefined }) };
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
    const { s, i, file } = await search();
    const w = workspace('w1', 'Thesis', {
      'a.md': { title: 'A', text: 'A\n\nalpha', stamp: 'file:1' },
      'b.md': { title: 'B', text: 'B\n\nbeta', stamp: 'file:1' },
    });
    await s.keep([w], ['w1']);
    const first = i.take();
    // The first person's, as each person's is theirs (0479).
    expect(first[0]).toEqual(['clear', 'first']);
    expect(first[1]?.[0]).toBe('put');
    expect((first[1] as ['put', SearchItem[]])[1].map((x) => [x.path, x.person])).toEqual([['a.md', 'first'], ['b.md', 'first']]);
    expect(first).toHaveLength(2);
    expect(JSON.parse(await readFile(file, 'utf8')).workspaces.w1.items['a.md'][0]).toBe('file:1');

    // Nothing changed: nothing said.
    await s.keep([w], ['w1']);
    expect(i.take()).toEqual([]);

    // a's stamp changed but not its words (its room closed): not given again; b's words changed; c new; then b gone.
    w.docs['a.md']!.stamp = 'room:x';
    w.docs['b.md'] = { title: 'B', text: 'B\n\nbeta two', stamp: 'file:2' };
    w.docs['c.md'] = { title: 'C', text: 'C', stamp: 'file:1' };
    await s.keep([w], ['w1']);
    const put = i.take();
    expect(put).toHaveLength(1);
    expect((put[0] as ['put', SearchItem[]])[1].map((x) => x.path)).toEqual(['b.md', 'c.md']);
    delete w.docs['b.md'];
    await s.keep([w], ['w1']);
    expect(i.take()).toEqual([['remove', 'w1', ['b.md'], 'first']]);
  });

  it('gives every document again when its workspace is renamed, and forgets a workspace off the list', async () => {
    const { s, i } = await search();
    const w = workspace('w1', 'Thesis', { 'a.md': { title: 'A', text: 'A', stamp: 'file:1' } });
    const v = workspace('w2', 'Notes', { 'n.md': { title: 'N', text: 'N', stamp: 'file:1' } });
    await s.keep([w, v], ['w1', 'w2']);
    i.take();
    w.name = 'Dissertation';
    await s.keep([w, v], ['w1', 'w2']);
    const again = i.take();
    expect(again).toHaveLength(1);
    expect((again[0] as ['put', SearchItem[]])[1][0]).toMatchObject({ path: 'a.md', description: 'Dissertation' });
    // Not open (opening, or failed to): kept; off the list: taken out.
    await s.keep([w], ['w1', 'w2']);
    expect(i.take()).toEqual([]);
    await s.keep([w], ['w1']);
    expect(i.take()).toEqual([['forget', 'w2', 'first']]);
  });

  it('starts again from nothing where its record is of another version', async () => {
    const { s, i, file } = await search();
    await writeFile(file, JSON.stringify({ version: 0, workspaces: { w1: { name: 'T', items: { 'a.md': ['file:1', 'x'] } } } }));
    const w = workspace('w1', 'T', { 'a.md': { title: 'A', text: 'A', stamp: 'file:1' } });
    await s.keep([w], ['w1']);
    const calls = i.take();
    expect(calls.map((c) => c[0])).toEqual(['clear', 'put']);
  });

  it('keeps each person’s their own, taking out what a record of someone else’s or from before held (0402, 0479)', async () => {
    const { i, file } = await search();
    const w = workspace('w1', 'T', { 'a.md': { title: 'A', text: 'A', stamp: 'file:1' } });
    // Someone else's hub: their documents given as theirs, the record theirs.
    const grace = new SystemSearch({ index: i.service, file, owner: '0123456789abcdef', log: () => undefined });
    await grace.keep([w], ['w1']);
    const given = i.take();
    expect(given[0]).toEqual(['clear', '0123456789abcdef']);
    expect((given[1] as ['put', SearchItem[]])[1][0]!.person).toBe('0123456789abcdef');
    expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ version: 2, owner: '0123456789abcdef' });
    // Theirs again: nothing changed, nothing given.
    await new SystemSearch({ index: i.service, file, owner: '0123456789abcdef', log: () => undefined }).keep([w], ['w1']);
    expect(i.take()).toEqual([]);
    // Their folder another's now: theirs taken out, by whose they were, before this person's are given.
    await new SystemSearch({ index: i.service, file, log: () => undefined }).keep([w], ['w1']);
    expect(i.take().map((c) => c.slice(0, 2))).toEqual([['clear', '0123456789abcdef'], ['clear', 'first'], ['put', expect.anything()]]);
    // Its leaving: theirs alone cleared.
    await grace.clearAll();
    expect(i.take()).toEqual([['clear', '0123456789abcdef']]);

    // A record from before each person's were their own (version 1): each of its workspaces taken out as it was given,
    // by its id alone, then this person's given as theirs.
    await writeFile(file, JSON.stringify({ version: 1, owner: '0123456789abcdef', workspaces: { w1: { name: 'T', items: {} }, w2: { name: 'U', items: {} } } }));
    await new SystemSearch({ index: i.service, file, log: () => undefined }).keep([w], ['w1']);
    expect(i.take().map((c) => c.slice(0, 2))).toEqual([['forget', 'w1'], ['forget', 'w2'], ['clear', 'first'], ['put', expect.anything()]]);
  });

  it('clears everything for good as its person leaves the device, a forgetting under way writing nothing after (0402)', async () => {
    const { s, i, file } = await search();
    const w = workspace('w1', 'T', { 'a.md': { title: 'A', text: 'A', stamp: 'file:1' } });
    await s.keep([w], ['w1']);
    i.take();
    const forgetting = s.forget('w1');
    await s.clearAll();
    await forgetting;
    await s.keep([w], ['w1']);
    await s.forget('w1');
    expect(i.take().filter((c) => c[0] !== 'forget')).toEqual([['clear', 'first']]);
    await expect(readFile(file, 'utf8')).rejects.toThrow();
  });

  it('is the host side only: a page is never given it', () => {
    const report = { searchIndex: 1, notify: 1, links: 1 };
    // Each at the version it is given at, major.minor (0403; a bare 1 from an app before it is 1.0).
    expect(reportFor('page', report)).toEqual({ notify: '1.0', links: '1.0' });
    expect(reportFor('host', report)).toEqual({ searchIndex: '1.0', notify: '1.0' });
    // From calls to the app: each method one call, with only what the contract names.
    const said: unknown[] = [];
    const p = makePlatform({ searchIndex: 1 }, async (service, method, args) => void said.push([service, method, args]));
    void p.get('searchIndex')!.put([{ workspace: 'w', path: 'a.md', title: 'A', extra: 1 } as SearchItem]);
    void p.get('searchIndex')!.forget('w');
    void p.get('searchIndex')!.put([{ workspace: 'w', path: 'b.md', title: 'B', person: 'first' }]);
    void p.get('searchIndex')!.forget('w', 'first');
    void p.get('searchIndex')!.clear('0123456789abcdef');
    expect(said).toEqual([
      ['searchIndex', 'put', [[{ workspace: 'w', path: 'a.md', title: 'A' }]]],
      ['searchIndex', 'forget', ['w']],
      ['searchIndex', 'put', [[{ workspace: 'w', path: 'b.md', title: 'B', person: 'first' }]]],
      ['searchIndex', 'forget', ['w', 'first']],
      ['searchIndex', 'clear', ['0123456789abcdef']],
    ]);
  });
});
