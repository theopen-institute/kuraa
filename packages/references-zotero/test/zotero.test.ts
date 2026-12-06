import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectZotero, ownCitationKey, ZoteroApi, ZoteroLibrary } from '../src/index.js';
import { article, FakeZotero } from './fake-zotero.js';

let z: FakeZotero;
let cacheDir: string;
const noWait = async () => undefined;
const ctx = () => ({ cacheDir, log: () => undefined, type: () => pandocMarkdown });

beforeEach(async () => {
  z = new FakeZotero();
  cacheDir = await mkdtemp(join(tmpdir(), 'kuraa-zotero-'));
});

describe('connecting a key', () => {
  it('says whose key it is and the libraries it reaches, with what it may do', async () => {
    z.groups.push({ id: 7, name: 'Refuge project', write: true });
    const account = await connectZotero(z.key, { base: 'https://zotero.test', fetch: z.fetch });
    expect(account.name).toBe('ana');
    expect(account.libraries).toEqual([
      { id: 'users/4242', name: 'My Library', read: true, notes: false, write: false },
      { id: 'groups/7', name: 'Refuge project', read: true, notes: true, write: true },
    ]);
  });

  it('refuses a key Zotero does not accept, in words', async () => {
    await expect(connectZotero('WRONGKEY0123456', { base: 'https://zotero.test', fetch: z.fetch })).rejects.toThrow(/did not accept this API key/);
  });

  it('refuses what is not a key before asking Zotero', async () => {
    await expect(connectZotero('not a key', { base: 'https://zotero.test', fetch: z.fetch })).rejects.toThrow(/letters and digits/);
    expect(z.asked).toEqual([]);
  });

  it('refuses a key that reads no library', async () => {
    z.access = { library: false, notes: false, write: false };
    await expect(connectZotero(z.key, { base: 'https://zotero.test', fetch: z.fetch })).rejects.toThrow(/reading no library/);
  });

  it('sends the key in a header, never in the address', async () => {
    await connectZotero(z.key, { base: 'https://zotero.test', fetch: z.fetch });
    expect(z.asked.join(' ')).not.toContain(z.key);
  });
});

describe('the copy of a library', () => {
  const open = () => new ZoteroLibrary(z.key, 'users/4242', ctx(), { base: 'https://zotero.test', fetch: z.fetch, sleep: noWait });

  it('is fetched once, then only what changed, and leaves out notes and attachments', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'NOTE0001', itemType: 'note' });
    z.put('users/4242', { key: 'ATCH0001', itemType: 'attachment' });
    const lib = open();
    await lib.update();
    expect(lib.size()).toBe(1);
    expect(lib.updated()).not.toBeNull();

    z.asked.length = 0;
    z.put('users/4242', { key: 'BBBB2222', itemType: 'book', csl: article('Okafor', 2020, 'Borders') });
    await lib.update();
    expect(lib.size()).toBe(2);
    // Only the new item was fetched in full.
    expect(z.asked.filter((a) => a.includes('itemKey'))).toEqual([expect.stringContaining('itemKey=BBBB2222')]);

    z.asked.length = 0;
    await lib.update();
    // Nothing changed: one request, answered 304.
    expect(z.asked).toHaveLength(1);
  });

  it('takes away what was deleted in Zotero', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    const lib = open();
    await lib.update();
    z.remove('users/4242', 'AAAA1111');
    await lib.update();
    expect(lib.size()).toBe(0);
    expect(await lib.item('http://zotero.org/users/4242/items/AAAA1111')).toBeNull();
  });

  it('is kept on this computer, readable only by its owner, and read again by another opening', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    await open().update();
    const file = join(cacheDir, 'users-4242.json');
    if (process.platform !== 'win32') expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(await readFile(file, 'utf8')).not.toContain(z.key);
    const again = open();
    expect((await again.search('hall', 5)).map((i) => i.id)).toEqual(['http://zotero.org/users/4242/items/AAAA1111']);
  });

  it('waits when Zotero asks it to, then goes on', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.refusals.push({ status: 429, headers: { 'retry-after': '1' } });
    const lib = open();
    await lib.update();
    expect(lib.size()).toBe(1);
  });

  it('finds items by key, author, year or title, accents not minded, best first', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', citationKey: 'hall2017city', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'BBBB2222', itemType: 'book', csl: article('Müller', 2020, 'Halls of Memory') });
    z.put('users/4242', { key: 'CCCC3333', itemType: 'book', csl: article('Okafor', 2019, 'Borders') });
    const lib = open();
    await lib.update();
    const ids = async (q: string) => (await lib.search(q, 10)).map((i) => i.id.slice(-8));
    expect(await ids('hall2017')).toEqual(['AAAA1111']);
    expect(await ids('hall')).toEqual(['AAAA1111', 'BBBB2222']);
    expect(await ids('muller')).toEqual(['BBBB2222']);
    expect(await ids('borders 2019')).toEqual(['CCCC3333']);
    expect(await ids('nothing like it')).toEqual([]);
    expect((await lib.search('hall2017', 1))[0]!.citationKey).toBe('hall2017city');
  });
});

describe('browsing a library (0177, step 2)', () => {
  const open = (library = 'users/4242') => new ZoteroLibrary(z.key, library, ctx(), { base: 'https://zotero.test', fetch: z.fetch, sleep: noWait });

  it('keeps its collections as a tree, each with how many items are in it, and follows changes and deletions', async () => {
    z.putCollection('users/4242', { key: 'COLL0001', name: 'Refuge' });
    z.putCollection('users/4242', { key: 'COLL0002', name: 'Cities', parentCollection: 'COLL0001' });
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', collections: ['COLL0001', 'COLL0002'], csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'BBBB2222', itemType: 'book', collections: ['COLL0001'], csl: article('Okafor', 2020, 'Borders') });
    const lib = open();
    await lib.update();
    expect(await lib.collections!()).toEqual([
      { id: 'COLL0002', name: 'Cities', parent: 'COLL0001', size: 1 },
      { id: 'COLL0001', name: 'Refuge', parent: null, size: 2 },
    ]);
    z.putCollection('users/4242', { key: 'COLL0002', name: 'Towns', parentCollection: 'COLL0001' });
    z.removeCollection('users/4242', 'COLL0001');
    await lib.update();
    // A collection whose parent went is at the top.
    expect(await lib.collections!()).toEqual([{ id: 'COLL0002', name: 'Towns', parent: null, size: 1 }]);
  });

  it('gives a page of items, of a collection or matching words, in the order asked, with how many in all', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', collections: ['COLL0001'], dateAdded: '2021-01-01T00:00:00Z', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'BBBB2222', itemType: 'book', collections: ['COLL0001'], dateAdded: '2023-01-01T00:00:00Z', csl: article('Okafor', 2020, 'Borders') });
    z.put('users/4242', { key: 'CCCC3333', itemType: 'book', dateAdded: '2022-01-01T00:00:00Z', csl: article('Ames', 2019, 'Atlases') });
    const lib = open();
    await lib.update();
    const keys = async (q: Parameters<NonNullable<typeof lib.items>>[0]) => {
      const r = await lib.items!(q);
      return { total: r.total, keys: r.items.map((i) => i.id.slice(-8)) };
    };
    expect(await keys({ start: 0, limit: 10 })).toEqual({ total: 3, keys: ['CCCC3333', 'AAAA1111', 'BBBB2222'] });
    expect(await keys({ start: 1, limit: 1 })).toEqual({ total: 3, keys: ['AAAA1111'] });
    expect(await keys({ sort: 'year', start: 0, limit: 10 })).toEqual({ total: 3, keys: ['BBBB2222', 'CCCC3333', 'AAAA1111'] });
    expect(await keys({ sort: 'added', start: 0, limit: 10 })).toEqual({ total: 3, keys: ['BBBB2222', 'CCCC3333', 'AAAA1111'] });
    expect(await keys({ sort: 'title', start: 0, limit: 10 })).toEqual({ total: 3, keys: ['CCCC3333', 'BBBB2222', 'AAAA1111'] });
    expect(await keys({ collection: 'COLL0001', start: 0, limit: 10 })).toEqual({ total: 2, keys: ['AAAA1111', 'BBBB2222'] });
    expect(await keys({ collection: 'COLL0001', text: 'borders', start: 0, limit: 10 })).toEqual({ total: 1, keys: ['BBBB2222'] });
  });

  it('says of an item its collections, type, when added, its notes and attachments, and where Zotero shows it', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', collections: ['COLL0001'], dateAdded: '2021-01-01T00:00:00Z', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'NOTE0001', itemType: 'note', parentItem: 'AAAA1111' });
    z.put('users/4242', { key: 'NOTE0002', itemType: 'note', parentItem: 'AAAA1111' });
    z.put('users/4242', { key: 'ATCH0001', itemType: 'attachment', parentItem: 'AAAA1111' });
    z.put('groups/7', { key: 'GGGG0001', itemType: 'book', csl: article('Ames', 2019, 'Atlases') });
    const lib = open();
    await lib.update();
    expect(await lib.item('http://zotero.org/users/4242/items/AAAA1111')).toMatchObject({
      collections: ['COLL0001'], kind: 'journalArticle', added: '2021-01-01T00:00:00Z', notes: 2, attachments: 1,
      openIn: 'zotero://select/library/items/AAAA1111',
    });
    const group = open('groups/7');
    await group.update();
    expect((await group.item('http://zotero.org/groups/7/items/GGGG0001'))?.openIn).toBe('zotero://select/groups/7/items/GGGG0001');
  });

  it('makes a copy kept before collections were again, from the start', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', collections: ['COLL0001'], csl: article('Hall', 2017, 'The City as a Refuge') });
    const { writeFile, mkdir } = await import('node:fs/promises');
    await mkdir(cacheDir, { recursive: true });
    await writeFile(join(cacheDir, 'users-4242.json'), JSON.stringify({ version: z.version, updated: '2026-01-01T00:00:00Z', items: { AAAA1111: { v: z.version, csl: article('Hall', 2017, 'Old') } } }));
    const lib = open();
    await lib.update();
    expect((await lib.item('http://zotero.org/users/4242/items/AAAA1111'))?.collections).toEqual(['COLL0001']);
  });
});

describe('an item’s notes (0177, step 3)', () => {
  const open = () => new ZoteroLibrary(z.key, 'users/4242', ctx(), { base: 'https://zotero.test', fetch: z.fetch, sleep: noWait });
  const HTML = '<div data-schema-version="9">\n<h1>Reading notes</h1>\n<p>On <strong>refuge</strong> <span class="math">$x^2$</span>.</p>\n</div>';

  it('are kept with the copy, listed by their first line, and read as Markdown and as safe HTML', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'NOTE0001', itemType: 'note', parentItem: 'AAAA1111', note: HTML });
    z.put('users/4242', { key: 'NOTE0002', itemType: 'note', parentItem: 'AAAA1111', note: '<div data-schema-version="8"><p>A second <script>alert(1)</script>thought</p></div>' });
    const lib = open();
    await lib.update();
    const notes = await lib.notes!('http://zotero.org/users/4242/items/AAAA1111');
    expect(notes.map((n) => [n.id.slice(-8), n.title])).toEqual([['NOTE0002', 'A second alert(1)thought'], ['NOTE0001', 'Reading notes']]);
    const read = (await lib.note!('http://zotero.org/users/4242/items/NOTE0001', () => null))!;
    expect(read.note).toMatchObject({ parent: 'http://zotero.org/users/4242/items/AAAA1111', title: 'Reading notes' });
    expect(read.markdown).toBe('# Reading notes\n\nOn **refuge** $x^2$.\n');
    expect(read.lost).toEqual([]);
    expect(read.shown).toContain('<h1 dir="auto">Reading notes</h1>');
    // Drawn from the schema's own elements: nothing of the note's HTML that would run.
    const second = (await lib.note!('http://zotero.org/users/4242/items/NOTE0002', () => null))!;
    expect(second.shown).not.toContain('<script');
    expect(await lib.note!('http://zotero.org/users/4242/items/AAAA1111', () => null)).toBeNull();
  });

  it('on their own (no item’s) are listed apart, and read as any', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'NOTE0001', itemType: 'note', parentItem: 'AAAA1111', note: HTML });
    z.put('users/4242', { key: 'NOTE0009', itemType: 'note', note: '<div data-schema-version="8"><h1>Ideas</h1><p>Loose.</p></div>' });
    const lib = open();
    await lib.update();
    expect((await lib.notes!(null)).map((n) => [n.id.slice(-8), n.title, n.parent])).toEqual([['NOTE0009', 'Ideas', null]]);
    expect((await lib.notes!('http://zotero.org/users/4242/items/AAAA1111')).map((n) => n.id.slice(-8))).toEqual(['NOTE0001']);
    expect((await lib.note!('http://zotero.org/users/4242/items/NOTE0009', () => null))!.markdown).toBe('# Ideas\n\nLoose.\n');
  });

  it('are fetched again, alone, for a copy kept before their text was', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'NOTE0001', itemType: 'note', parentItem: 'AAAA1111', note: HTML });
    const { writeFile, mkdir } = await import('node:fs/promises');
    await mkdir(cacheDir, { recursive: true });
    const items = { AAAA1111: { v: 2, csl: article('Hall', 2017, 'The City as a Refuge'), t: 'journalArticle', c: [] }, NOTE0001: { v: 3, t: 'note', p: 'AAAA1111' } };
    await writeFile(join(cacheDir, 'users-4242.json'), JSON.stringify({ format: 2, version: z.version, updated: '2026-01-01T00:00:00Z', items, collections: {} }));
    const lib = open();
    z.asked.length = 0;
    await lib.update();
    expect(z.asked.filter((a) => a.includes('itemKey'))).toEqual([expect.stringContaining('itemKey=NOTE0001')]);
    expect((await lib.notes!('http://zotero.org/users/4242/items/AAAA1111')).map((n) => n.title)).toEqual(['Reading notes']);
  });
});

describe('a new note (0177, step 3: it only adds)', () => {
  const open = () => new ZoteroLibrary(z.key, 'users/4242', ctx(), { base: 'https://zotero.test', fetch: z.fetch, sleep: noWait });
  const HALL = 'http://zotero.org/users/4242/items/AAAA1111';
  const w = { uriOf: (key: string) => (key === 'hall2017' ? HALL : null), itemData: () => undefined };

  it('is added on an item as Zotero’s editor saves notes, with a write token, and is then in the copy', async () => {
    z.access.write = true;
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    const lib = open();
    await lib.update();
    const r = await lib.addNote!(HALL, '# Thoughts\n\nOn **refuge** [@hall2017, p. 3].\n', w);
    expect('note' in r && r.note).toMatchObject({ parent: HALL, title: 'Thoughts' });
    expect(z.posted).toHaveLength(1);
    expect(z.posted[0]!.token).toMatch(/^[0-9a-f]{32}$/);
    expect(z.posted[0]!.objects[0]).toMatchObject({ itemType: 'note', parentItem: 'AAAA1111', note: expect.stringMatching(/^<div data-schema-version="8">\n<h1>Thoughts<\/h1>\n<p>On <strong>refuge<\/strong> <span class="citation"/) });
    expect((await lib.notes!(HALL)).map((n) => n.title)).toEqual(['Thoughts']);
  });

  it('is added empty, as Zotero’s own New Note makes one, to be written in place (0239)', async () => {
    z.access.write = true;
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    const lib = open();
    await lib.update();
    const r = await lib.addNote!(HALL, '', w);
    expect('note' in r && r.note).toMatchObject({ parent: HALL, title: '' });
    expect(z.posted[0]!.objects[0]).toMatchObject({ itemType: 'note', parentItem: 'AAAA1111', note: '' });
  });

  it('is not sent where the document holds what a note cannot, and says what', async () => {
    z.access.write = true;
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    const lib = open();
    await lib.update();
    const r = await lib.addNote!(HALL, 'A footnote.[^1]\n\n[^1]: Here.\n\nAnd [@smith1999].\n', w);
    expect(r).toEqual({ cannot: expect.arrayContaining(['a footnote', 'a citation of @smith1999, which is not from your libraries']) });
    expect(z.posted).toEqual([]);
  });

  it('is refused, in words, where the key may not write', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    const lib = open();
    await lib.update();
    await expect(lib.addNote!(HALL, 'Hello.\n', w)).rejects.toThrow(/give it write access/);
  });
});

describe('an item’s files (0179)', () => {
  const open = () => new ZoteroLibrary(z.key, 'users/4242', ctx(), { base: 'https://zotero.test', fetch: z.fetch, sleep: noWait });
  const HALL = 'http://zotero.org/users/4242/items/AAAA1111';
  const setup = async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'PDF00001', itemType: 'attachment', parentItem: 'AAAA1111', title: 'Full text', contentType: 'application/pdf', filename: 'hall-2017.pdf', linkMode: 'imported_url' });
    z.put('users/4242', { key: 'LNK00001', itemType: 'attachment', parentItem: 'AAAA1111', title: 'Publisher’s page', linkMode: 'linked_url', url: 'https://example.org/hall' });
    z.put('users/4242', { key: 'DSK00001', itemType: 'attachment', parentItem: 'AAAA1111', title: 'Scan', contentType: 'application/pdf', filename: 'scan.pdf', linkMode: 'linked_file' });
    z.put('users/4242', { key: 'BBBB2222', itemType: 'book', csl: article('Okafor', 2020, 'Borders') });
    z.put('users/4242', { key: 'PDF00002', itemType: 'attachment', parentItem: 'BBBB2222', title: 'Other', contentType: 'application/pdf', filename: 'o.pdf', linkMode: 'imported_file' });
    z.files.set('PDF00001', { bytes: new Uint8Array([37, 80, 68, 70]), type: 'application/pdf' });
    z.files.set('PDF00002', { bytes: new Uint8Array([1]), type: 'application/pdf' });
    const lib = open();
    await lib.update();
    return lib;
  };

  it('are listed with the item: kept at Zotero, on someone’s disk, or a web page', async () => {
    const lib = await setup();
    const files = (await lib.item(HALL))!.files!;
    expect(files).toEqual(expect.arrayContaining([
      { key: 'PDF00001', title: 'Full text', type: 'application/pdf', name: 'hall-2017.pdf', kind: 'stored' },
      { key: 'LNK00001', title: 'Publisher’s page', type: '', name: null, kind: 'link', url: 'https://example.org/hall' },
      { key: 'DSK00001', title: 'Scan', type: 'application/pdf', name: 'scan.pdf', kind: 'linked' },
    ]));
    expect(files).toHaveLength(3);
  });

  it('kept at Zotero is fetched without the key where Zotero sends to, once, then kept here; nothing else is', async () => {
    const lib = await setup();
    const f = await lib.file!(HALL, 'PDF00001');
    expect(f).toEqual({ bytes: new Uint8Array([37, 80, 68, 70]), type: 'application/pdf', name: 'hall-2017.pdf' });
    expect(z.fileAsks).toEqual([{ path: '/PDF00001', key: null }]);
    // Again: from this computer.
    expect((await lib.file!(HALL, 'PDF00001'))?.bytes).toEqual(new Uint8Array([37, 80, 68, 70]));
    expect(z.fileAsks).toHaveLength(1);
    // Not a link, nor a file on someone's disk, nor another item's.
    expect(await lib.file!(HALL, 'LNK00001')).toBeNull();
    expect(await lib.file!(HALL, 'DSK00001')).toBeNull();
    expect(await lib.file!(HALL, 'PDF00002')).toBeNull();
    expect(z.fileAsks).toHaveLength(1);
  });

  it('come as they are fetched, their size said; one stopped before it is whole is not kept (0185)', async () => {
    const lib = await setup();
    const read = async (f: { body: AsyncIterable<Uint8Array> }) => {
      const pieces: number[] = [];
      for await (const piece of f.body) pieces.push(...piece);
      return pieces;
    };
    // Stopped at its first piece: nothing kept, nothing half kept.
    const first = (await lib.fileStream!(HALL, 'PDF00001'))!;
    expect(first).toMatchObject({ type: 'application/pdf', name: 'hall-2017.pdf', size: 4 });
    for await (const _ of first.body) break;
    const { readdir } = await import('node:fs/promises');
    expect(await readdir(join(cacheDir, 'files'))).toEqual([]);
    // Fetched again, whole: kept, readable by its owner alone.
    const second = (await lib.fileStream!(HALL, 'PDF00001'))!;
    expect(await read(second)).toEqual([37, 80, 68, 70]);
    expect(z.fileAsks).toHaveLength(2);
    const kept = await readdir(join(cacheDir, 'files'));
    expect(kept).toHaveLength(1);
    if (process.platform !== 'win32') expect((await stat(join(cacheDir, 'files', kept[0]!))).mode & 0o777).toBe(0o600);
    // Then from this computer, its size from there.
    const third = (await lib.fileStream!(HALL, 'PDF00001'))!;
    expect(third.size).toBe(4);
    expect(await read(third)).toEqual([37, 80, 68, 70]);
    expect(z.fileAsks).toHaveLength(2);
    expect(await lib.fileStream!(HALL, 'LNK00001')).toBeNull();
  });

  it('too large, said by its size, is refused before it comes', async () => {
    const lib = await setup();
    z.files.set('PDF00001', { bytes: new Uint8Array(1), type: 'application/pdf' });
    const big = new ZoteroApi(z.key, { base: 'https://zotero.test', fetch: z.fetch, sleep: noWait });
    await expect(big.downloadStream('/users/4242/items/PDF00001/file', 0)).rejects.toThrow(/too large/);
    expect(lib).toBeTruthy();
  });

  it('are fetched again, alone, for a copy kept before their details were', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'PDF00001', itemType: 'attachment', parentItem: 'AAAA1111', title: 'Full text', contentType: 'application/pdf', filename: 'hall-2017.pdf', linkMode: 'imported_url' });
    const { writeFile, mkdir } = await import('node:fs/promises');
    await mkdir(cacheDir, { recursive: true });
    const items = { AAAA1111: { v: 2, csl: article('Hall', 2017, 'The City as a Refuge'), t: 'journalArticle', c: [] }, PDF00001: { v: 3, t: 'attachment', p: 'AAAA1111' } };
    await writeFile(join(cacheDir, 'users-4242.json'), JSON.stringify({ format: 3, version: z.version, updated: '2026-01-01T00:00:00Z', items, collections: {} }));
    const lib = open();
    z.asked.length = 0;
    await lib.update();
    expect(z.asked.filter((a) => a.includes('itemKey'))).toEqual([expect.stringContaining('itemKey=PDF00001')]);
    expect((await lib.item(HALL))!.files).toEqual([{ key: 'PDF00001', title: 'Full text', type: 'application/pdf', name: 'hall-2017.pdf', kind: 'stored' }]);
  });
});

describe('a note’s images (0177)', () => {
  it('are fetched where Zotero sends to, without the key; only those the note names; shown where asked', async () => {
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'NOTE0001', itemType: 'note', parentItem: 'AAAA1111', note: '<div data-schema-version="8"><p>A map: <img alt="the river" data-attachment-key="IMG00001"></p></div>' });
    z.files.set('IMG00001', { bytes: new Uint8Array([137, 80, 78, 71]), type: 'image/png' });
    z.files.set('IMG00002', { bytes: new Uint8Array([1]), type: 'image/png' });
    const lib = new ZoteroLibrary(z.key, 'users/4242', ctx(), { base: 'https://zotero.test', fetch: z.fetch, sleep: noWait });
    await lib.update();
    const NOTE = 'http://zotero.org/users/4242/items/NOTE0001';
    const read = (await lib.note!(NOTE, () => null, { imageSrc: (k) => `notes.md.files/${k}.png` }))!;
    expect(read.images).toEqual(['IMG00001']);
    expect(read.why).toEqual([]);
    expect(read.markdown).toBe('A map: ![the river](notes.md.files/IMG00001.png){data-attachment-key="IMG00001"}\n');
    const f = await lib.image!(NOTE, 'IMG00001');
    expect(f).toEqual({ bytes: new Uint8Array([137, 80, 78, 71]), type: 'image/png' });
    // The key went to Zotero alone, never where its files are kept.
    expect(z.fileAsks).toEqual([{ path: '/IMG00001', key: null }]);
    // An attachment the note does not name is none of its images.
    expect(await lib.image!(NOTE, 'IMG00002')).toBeNull();
  });
});

describe('a note changed (0177, step 3: linking)', () => {
  const open = () => new ZoteroLibrary(z.key, 'users/4242', ctx(), { base: 'https://zotero.test', fetch: z.fetch, sleep: noWait });
  const NOTE = 'http://zotero.org/users/4242/items/NOTE0001';
  const w = { uriOf: () => null };
  const setup = async () => {
    z.access.write = true;
    z.put('users/4242', { key: 'AAAA1111', itemType: 'journalArticle', csl: article('Hall', 2017, 'The City as a Refuge') });
    z.put('users/4242', { key: 'NOTE0001', itemType: 'note', parentItem: 'AAAA1111', note: '<div data-schema-version="8">\n<h1>Notes</h1>\n<p>First.</p>\n</div>' });
    const lib = open();
    await lib.update();
    return lib;
  };

  it('says whether a note can be kept in step with a document, and why not', async () => {
    const lib = await setup();
    expect((await lib.note!(NOTE, () => null))!.why).toEqual([]);
    z.put('users/4242', { key: 'NOTE0002', itemType: 'note', parentItem: 'AAAA1111', note: '<div data-schema-version="8"><p style="text-align: center">Centred.</p></div>' });
    await lib.update();
    expect((await lib.note!('http://zotero.org/users/4242/items/NOTE0002', () => null))!.why).toEqual(['aligned or indented paragraphs']);
  });

  it('is sent only from the version it was read at; changed meanwhile, nothing is written', async () => {
    const lib = await setup();
    const at = (await lib.note!(NOTE, () => null))!.note.version;
    const r = await lib.updateNote!(NOTE, '# Notes\n\nFirst.\n\nSecond.\n', at, w);
    expect('version' in r && r.version).toBeGreaterThan(at);
    expect(z.patched).toEqual([{ library: 'users/4242', key: 'NOTE0001', since: at, note: '<div data-schema-version="8">\n<h1>Notes</h1>\n<p>First.</p>\n<p>Second.</p>\n</div>' }]);
    // The copy holds it as Zotero now has it.
    expect((await lib.note!(NOTE, () => null))!.markdown).toBe('# Notes\n\nFirst.\n\nSecond.\n');
    // From a version gone by: refused, nothing written.
    expect(await lib.updateNote!(NOTE, '# Notes\n\nOther.\n', at, w)).toEqual({ changed: true });
    expect(z.patched).toHaveLength(1);
  });

  it('sends nothing that would change nothing, nor what a note cannot hold', async () => {
    const lib = await setup();
    const at = (await lib.note!(NOTE, () => null))!.note.version;
    expect(await lib.updateNote!(NOTE, '# Notes\n\nFirst.\n', at, w)).toEqual({ version: at });
    expect(await lib.updateNote!(NOTE, 'A note.[^1]\n\n[^1]: Here.\n', at, w)).toEqual({ cannot: ['a footnote'] });
    expect(z.patched).toEqual([]);
  });
});

describe('an item’s own citation key', () => {
  it('is Zotero’s field, else Better BibTeX’s line in Extra, else none', () => {
    expect(ownCitationKey({ citationKey: 'smith2020' })).toBe('smith2020');
    expect(ownCitationKey({ citationKey: '', extra: 'tex.foo: x\nCitation Key: jones2019a\n' })).toBe('jones2019a');
    expect(ownCitationKey({ extra: 'Nothing here' })).toBeNull();
    expect(ownCitationKey(undefined)).toBeNull();
  });
});
