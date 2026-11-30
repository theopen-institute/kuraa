import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { connectZotero, ownCitationKey, zoteroSource } from '../src/index.js';
import { article, FakeZotero } from './fake-zotero.js';

let z: FakeZotero;
let cacheDir: string;
const noWait = async () => undefined;
const ctx = () => ({ cacheDir, log: () => undefined });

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
  const open = () => zoteroSource({ base: 'https://zotero.test', fetch: z.fetch, sleep: noWait }).open(z.key, 'users/4242', ctx());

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

describe('an item’s own citation key', () => {
  it('is Zotero’s field, else Better BibTeX’s line in Extra, else none', () => {
    expect(ownCitationKey({ citationKey: 'smith2020' })).toBe('smith2020');
    expect(ownCitationKey({ citationKey: '', extra: 'tex.foo: x\nCitation Key: jones2019a\n' })).toBe('jones2019a');
    expect(ownCitationKey({ extra: 'Nothing here' })).toBeNull();
    expect(ownCitationKey(undefined)).toBeNull();
  });
});
