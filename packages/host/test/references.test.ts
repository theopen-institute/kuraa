// Reference libraries on a host (docs/decisions/0173-reference-libraries.md):
// a person's key kept on this computer and never shown, the library a workspace
// cites from in its settings, and citing putting the entry (only what citing
// needs) in the workspace's bibliography, committed and credited, its key never
// changing once written. A source of the tests' own stands in for Zotero.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { defineRunComponent, type CslItem, type ReferenceItem, type ReferenceSource } from '@kuraa/run-kit';
import { startHost, type RunningHost } from '../src/index.js';
import { citedEntry, entriesText, makeKey, readEntries, withItem } from '../src/references.js';
import { personFile } from '../src/peers/person.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const KEY = 'good-key-1234';
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

const article = (family: string, year: number, title: string, more: CslItem = {}): CslItem => ({
  type: 'article-journal', title, author: [{ family, given: 'A.' }], issued: { 'date-parts': [[year]] }, ...more,
});
const item = (id: string, csl: CslItem, citationKey: string | null = null): ReferenceItem => ({ id: `http://refs.test/items/${id}`, citationKey, csl });

const ITEMS = [
  item('HALL', article('Hall', 2017, 'The City as a Refuge', { abstract: 'Private reading notes.', note: 'tex.x: y', 'citation-key': 'hall2017city', 'container-title': 'Urban Studies' }), 'hall2017city'),
  item('OKAF', article('Okafor', 2020, 'Borders')),
];

/** A reference source of the tests' own: one key, one library. */
function testSource(): ReferenceSource {
  let updates = 0;
  return {
    id: 'refs',
    label: 'Refs',
    credential: { label: 'API key' },
    async connect(credential) {
      if (credential !== KEY) throw new Error('Refs did not accept this key.');
      return { name: 'ana', libraries: [{ id: 'lib/1', name: 'Refuge project', read: true, notes: false, write: false }] };
    },
    open(credential, library) {
      if (credential !== KEY || library !== 'lib/1') throw new Error('not reachable');
      let updated: string | null = null;
      return {
        async update() {
          updates++;
          updated = new Date().toISOString();
        },
        updated: () => updated,
        size: () => (updated ? ITEMS.length : 0),
        async search(text, limit) {
          return ITEMS.filter((i) => JSON.stringify(i.csl).toLowerCase().includes(text.toLowerCase())).slice(0, limit);
        },
        async item(id) {
          return ITEMS.find((i) => i.id === id) ?? null;
        },
        close() {},
      };
    },
    get updates() {
      return updates;
    },
  } as ReferenceSource;
}

describe('reference libraries on a host', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const post = (path: string, b: object) => api(path, { method: 'POST', body: JSON.stringify(b) });
  const start = async (o: { managePerson?: boolean } = { managePerson: true }) => {
    running = await startHost({ dir, timings: FAST, managePerson: o.managePerson, run: { engines: [], components: [defineRunComponent({ name: 'test-refs', references: [testSource()] })] } });
  };

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-references-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    writeFileSync(join(dir, 'paper.md'), '---\ntitle: Paper\n---\n\nAs shown.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
  });

  afterEach(async () => {
    await api('/api/references/key?source=refs', { method: 'DELETE' }).catch(() => undefined);
    await running?.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('keeps a key on this computer only, readable by its owner, and never shows it', async () => {
    await start();
    expect((await post('/api/references/key', { source: 'refs', key: 'wrong' })).status).toBe(422);
    const r = await post('/api/references/key', { source: 'refs', key: KEY });
    expect(r.status).toBe(200);
    const status = await (await api('/api/references')).json() as { canConnect: boolean; sources: { id: string; account: { name: string } | null }[] };
    expect(status.canConnect).toBe(true);
    expect(status.sources[0]!.account!.name).toBe('ana');
    expect(JSON.stringify(status)).not.toContain(KEY);
    const file = join(dirname(personFile()), 'references', 'refs.json');
    expect(readFileSync(file, 'utf8')).toContain(KEY);
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
    // Nothing of it in the workspace.
    expect(git(dir, 'log', '-p', '--all')).not.toContain(KEY);

    expect((await api('/api/references/key?source=refs', { method: 'DELETE' })).status).toBe(200);
    expect(existsSync(file)).toBe(false);
  }, 30_000);

  it('cites from the library the workspace names: the entry in references.json, committed and credited, its key kept', async () => {
    await start();
    await post('/api/references/key', { source: 'refs', key: KEY });
    expect((await post('/api/references/workspace', { source: 'refs', library: 'lib/1', by: ANA })).status).toBe(200);
    expect(JSON.parse(readFileSync(join(dir, '.kuraa/references.json'), 'utf8'))).toEqual({ source: 'refs', library: 'lib/1', name: 'Refuge project', file: 'references.json' });

    const found = await (await api('/api/references/search?q=hall')).json() as { items: { id: string; authors: string[]; year: string; title: string }[]; library: string };
    expect(found.library).toBe('Refuge project');
    expect(found.items).toEqual([{ id: 'http://refs.test/items/HALL', key: 'hall2017city', authors: ['Hall'], year: '2017', title: 'The City as a Refuge' }]);

    const cite = async (id: string) => (await post('/api/references/cite', { item: `http://refs.test/items/${id}`, by: ANA })).json() as Promise<{ key: string; file: string; commit: string | null }>;
    const first = await cite('HALL');
    expect(first).toMatchObject({ key: 'hall2017city', file: 'references.json' });
    expect(first.commit).toBeTruthy();
    const entries = JSON.parse(readFileSync(join(dir, 'references.json'), 'utf8')) as CslItem[];
    expect(entries).toEqual([{
      id: 'hall2017city', type: 'article-journal', title: 'The City as a Refuge', author: [{ family: 'Hall', given: 'A.' }],
      issued: { 'date-parts': [[2017]] }, 'container-title': 'Urban Studies', custom: { refs: 'http://refs.test/items/HALL' },
    }]);
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/Cite hall2017city from Refs[\s\S]*Co-authored-by: Ana Lima/);

    // Cited again: the same key, nothing written.
    expect(await cite('HALL')).toMatchObject({ key: 'hall2017city', commit: null });
    // Another: a key made for it, the file kept sorted.
    expect((await cite('OKAF')).key).toBe('okafor2020');
    expect((JSON.parse(readFileSync(join(dir, 'references.json'), 'utf8')) as CslItem[]).map((e) => e.id)).toEqual(['hall2017city', 'okafor2020']);
    // What the bibliography holds is not offered again from the library.
    const again = await (await api('/api/references/search?q=a&file=references.json')).json() as { items: unknown[] };
    expect(again.items).toEqual([]);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  }, 30_000);

  it('adds to the bibliography a document names, and refuses one that is not a CSL JSON list', async () => {
    writeFileSync(join(dir, 'refs.json'), '[{"id": "smith1999", "type": "book", "title": "Old"}]\n');
    writeFileSync(join(dir, 'broken.json'), '{"not": "a list"}');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Bibliographies');
    await start();
    await post('/api/references/key', { source: 'refs', key: KEY });
    await post('/api/references/workspace', { source: 'refs', library: 'lib/1', by: ANA });
    expect((await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', file: 'refs.json', by: ANA })).status).toBe(200);
    expect((JSON.parse(readFileSync(join(dir, 'refs.json'), 'utf8')) as CslItem[]).map((e) => e.id)).toEqual(['okafor2020', 'smith1999']);
    const bad = await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', file: 'broken.json', by: ANA });
    expect(bad.status).toBe(409);
    expect(readFileSync(join(dir, 'broken.json'), 'utf8')).toBe('{"not": "a list"}');
    expect((await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', file: '.kuraa/x.json', by: ANA })).status).toBe(400);
    expect((await post('/api/references/cite', { item: 'http://refs.test/items/OKAF', file: 'paper.md', by: ANA })).status).toBe(400);
  }, 30_000);

  it('says why it cannot cite: no library named, no key here', async () => {
    await start();
    expect(((await (await api('/api/references/search?q=hall')).json()) as { reason: string }).reason).toMatch(/cites from no reference library/);
    // Named by someone else's device: this person has no key.
    mkdirSync(join(dir, '.kuraa'), { recursive: true });
    writeFileSync(join(dir, '.kuraa/references.json'), JSON.stringify({ source: 'refs', library: 'lib/1', name: 'Refuge project', file: 'references.json' }));
    const r = await (await api('/api/references/search?q=hall')).json() as { items: unknown[]; reason: string };
    expect(r.items).toEqual([]);
    expect(r.reason).toMatch(/Add your Refs key in Settings › You/);
    expect((await post('/api/references/cite', { item: 'http://refs.test/items/HALL', by: ANA })).status).toBe(409);
  }, 30_000);

  it('uses nobody’s key on a host open to the network', async () => {
    await start({ managePerson: false });
    expect((await post('/api/references/key', { source: 'refs', key: KEY })).status).toBe(404);
    const status = await (await api('/api/references')).json() as { canConnect: boolean; sources: { account: unknown }[] };
    expect(status.canConnect).toBe(false);
    expect(status.sources[0]!.account).toBeNull();
  }, 30_000);
});

describe('an entry in the bibliography', () => {
  it('leaves out what is not cited, and says where it came from', () => {
    const e = citedEntry(ITEMS[0]!, 'zotero', 'hall2017city');
    expect(e).not.toHaveProperty('abstract');
    expect(e).not.toHaveProperty('note');
    expect(e).not.toHaveProperty('citation-key');
    expect(e.custom).toEqual({ zotero: 'http://refs.test/items/HALL' });
  });

  it('gets a key as Pandoc makes them, a letter after it when taken, in any script', () => {
    expect(makeKey(article('Hall', 2017, 'X'), new Set())).toBe('hall2017');
    expect(makeKey(article('Hall', 2017, 'X'), new Set(['hall2017']))).toBe('hall2017a');
    expect(makeKey(article('Hall', 2017, 'X'), new Set(['hall2017', 'hall2017a']))).toBe('hall2017b');
    expect(makeKey(article('Müller', 2020, 'X'), new Set())).toBe('muller2020');
    expect(makeKey(article('王', 2021, 'X'), new Set())).toMatch(/^[a-z]+2021$/);
    expect(makeKey({ type: 'book', title: 'Anonymous Works' }, new Set())).toBe('anonymous');
  });

  it('keeps its own key where it is free, else makes one; never changes a key once written', () => {
    const one = withItem([], ITEMS[0]!, 'zotero');
    expect(one.key).toBe('hall2017city');
    const taken = withItem([{ id: 'hall2017city', type: 'book' }], ITEMS[0]!, 'zotero');
    expect(taken.key).toBe('hall2017');
    const renamed = { ...ITEMS[0]!, citationKey: 'hallCity' };
    expect(withItem(one.entries, renamed, 'zotero')).toMatchObject({ key: 'hall2017city', added: false });
  });

  it('reads a CSL JSON list, or says why not', () => {
    expect(readEntries(null, 'r.json')).toEqual([]);
    expect(readEntries('  ', 'r.json')).toEqual([]);
    expect(() => readEntries('{', 'r.json')).toThrow(/not valid JSON/);
    expect(() => readEntries('{"a":1}', 'r.json')).toThrow(/not a CSL JSON bibliography/);
    expect(entriesText([{ id: 'b' }, { id: 'a' }])).toBe('[\n  {\n    "id": "a"\n  },\n  {\n    "id": "b"\n  }\n]\n');
  });
});
