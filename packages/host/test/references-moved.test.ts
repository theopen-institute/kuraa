// What the core kept for reference libraries before 0427, moved once to where References, Zotero and the Library keep
// it now (packages/host/src/references-moved.ts): the key Zotero's own credential, its account Zotero's, the libraries
// switched off or written to References' choices, the Library's links and drafts its own, the copies Zotero's cache.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Host } from '../src/host.js';
import { keyMark, moveReferencesOnce } from '../src/references-moved.js';
import { personFile } from '../src/peers/person.js';
import { plainAt } from '../src/credentialed.js';

const KEY = 'P9NiFoyLeZu2bZNvvuQPDWsd';
const ACCOUNT = { name: 'ana', libraries: [{ id: 'users/1', name: 'My Library', read: true, notes: true, write: true }, { id: 'groups/2', name: 'Group', read: true, notes: true, write: false }] };

describe('what was kept for reference libraries before 0427, moved once', () => {
  let cache: string;
  let person: string;
  const was = process.env.KURAA_CACHE;
  const wasPerson = process.env.KURAA_PERSON;
  const folder = () => dirname(personFile());
  const json = (...at: string[]) => JSON.parse(readFileSync(join(folder(), ...at), 'utf8')) as unknown;

  // A person folder of its own: the run's (vitest.config.ts) is shared by every test file at once, and one that keeps
  // the Library's links there first would leave nothing to move (moveTo never moves over what is there).
  beforeAll(() => {
    cache = mkdtempSync(join(tmpdir(), 'kuraa-moved-cache-'));
    process.env.KURAA_CACHE = cache;
    person = mkdtempSync(join(tmpdir(), 'kuraa-moved-person-'));
    process.env.KURAA_PERSON = join(person, 'person.json');
  });
  afterAll(() => {
    if (was === undefined) delete process.env.KURAA_CACHE;
    else process.env.KURAA_CACHE = was;
    if (wasPerson === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = wasPerson;
    rmSync(cache, { recursive: true, force: true });
    rmSync(person, { recursive: true, force: true });
  });

  it('moves the key, its account, the choices, the links, the drafts and the copies, then leaves nothing behind', async () => {
    const old = join(folder(), 'references');
    mkdirSync(join(old, 'links'), { recursive: true });
    mkdirSync(join(old, 'drafts'), { recursive: true });
    mkdirSync(join(old, 'cache', 'zotero'), { recursive: true });
    writeFileSync(join(old, 'zotero.json'), JSON.stringify({ credential: KEY, account: ACCOUNT, off: ['groups/2'], edits: ['users/1'], marks: ['users/1'] }));
    writeFileSync(join(old, 'links', 'abc.json'), '{"links":[]}');
    writeFileSync(join(old, 'drafts', 'def.json'), '{"text":"typed"}');
    writeFileSync(join(old, 'cache', 'zotero', 'users_1.json'), '{}');
    const logs: string[] = [];
    const host = { options: {}, log: (m: string) => void logs.push(m) } as unknown as Host;

    await moveReferencesOnce(host, folder());

    // The key, Zotero's own credential now, its account's name kept with it as every feature's is.
    expect(await plainAt('features.references-zotero').read('key')).toMatchObject({ credential: KEY, account: { name: 'ana' } });
    // Its libraries, kept by Zotero by the key's mark, never the key.
    expect(json('features', 'references-zotero', 'account.json')).toEqual({ key: keyMark(KEY), account: ACCOUNT });
    expect(readFileSync(join(folder(), 'features', 'references-zotero', 'account.json'), 'utf8')).not.toContain(KEY);
    // What was switched, References' choices.
    expect(json('features', 'references', 'choices.json')).toEqual({ libraries: { zotero: { 'groups/2': { on: false }, 'users/1': { edits: true, marks: true } } } });
    // The Library's, its own; the copies, Zotero's cache.
    expect(json('features', 'library', 'links', 'abc.json')).toEqual({ links: [] });
    expect(json('features', 'library', 'drafts', 'def.json')).toEqual({ text: 'typed' });
    expect(existsSync(join(cache, 'features', 'references-zotero', 'users_1.json'))).toBe(true);
    // Nothing left where it was, and said so once.
    expect(existsSync(old)).toBe(false);
    expect(logs).toEqual([expect.stringMatching(/moved your Zotero key/)]);

    // Once: started again, nothing to move, nothing said.
    await moveReferencesOnce(host, folder());
    expect(logs).toHaveLength(1);
  });

  it('never moves over what is there already', async () => {
    const old = join(folder(), 'references');
    mkdirSync(old, { recursive: true });
    writeFileSync(join(old, 'zotero.json'), JSON.stringify({ credential: 'OtherKey000000', account: { name: 'bo', libraries: [] } }));
    const host = { options: {}, log: () => undefined } as unknown as Host;
    await moveReferencesOnce(host, folder());
    expect(await plainAt('features.references-zotero').read('key')).toMatchObject({ credential: KEY });
    expect(json('features', 'references-zotero', 'account.json')).toEqual({ key: keyMark(KEY), account: ACCOUNT });
  });
});
