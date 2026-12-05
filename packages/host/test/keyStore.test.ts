// Credentials in the system's key store (0391, step 4): the credential there, the rest in its file; one from before
// moved over; the file keeping it where the store will not.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { KeyStoreService } from '@kuraa/feature-kit/platform';
import { keyStoreName, keyStorePrefix, plainKeeper, useKeyStore } from '../src/credentials.js';

let dir = '';
const was = process.env.KURAA_PERSON;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-keystore-'));
  process.env.KURAA_PERSON = join(dir, 'person.json');
});
afterEach(() => {
  useKeyStore(null);
  if (was === undefined) delete process.env.KURAA_PERSON;
  else process.env.KURAA_PERSON = was;
  rmSync(dir, { recursive: true, force: true });
});

/** A store in memory, which may refuse. */
function store(o: { refuse?: boolean; fail?: boolean } = {}) {
  const kept = new Map<string, string>();
  const s: KeyStoreService = {
    get: async (n) => {
      if (o.fail) throw new Error('locked');
      return kept.get(n) ?? null;
    },
    set: async (n, v) => {
      if (o.refuse) throw new Error('refused');
      kept.set(n, v);
    },
    remove: async (n) => void kept.delete(n),
  };
  return { s, kept, o };
}

const fileOf = async (folder: string, id: string) => JSON.parse(await readFile(join(dir, folder, `${id}.json`), 'utf8')) as { [k: string]: unknown };

describe('the key store', () => {
  it('names a credential by its path from the person folder', () => {
    expect(keyStoreName(join(dir, 'voices', 'elevenlabs.json'))).toBe('voices/elevenlabs');
    expect(keyStoreName('/elsewhere/seat/online/github.com.json')).toBe('/elsewhere/seat/online/github.com');
  });

  it('names a credential after its person’s folder on a device several people use (0402)', () => {
    useKeyStore(store().s, undefined, keyStorePrefix('0123456789abcdef'));
    expect(keyStoreName(join(dir, 'voices', 'elevenlabs.json'))).toBe('people/0123456789abcdef/voices/elevenlabs');
    // The first person's, as before.
    useKeyStore(store().s, undefined, keyStorePrefix(''));
    expect(keyStoreName(join(dir, 'voices', 'elevenlabs.json'))).toBe('voices/elevenlabs');
  });

  it('keeps the credential in the store and the rest in its file, and takes it out with it', async () => {
    const { s, kept } = store();
    useKeyStore(s);
    const keeper = plainKeeper(join(dir, 'voices'));
    await keeper.keep('elevenlabs', { credential: 'sk-1', account: { name: 'Ada' } });
    expect(kept.get('voices/elevenlabs')).toBe('sk-1');
    expect(await fileOf('voices', 'elevenlabs')).toEqual({ account: { name: 'Ada' }, inKeyStore: true });
    // Read afresh (another keeper, as another workspace's host would): from the store.
    expect(await plainKeeper(join(dir, 'voices')).read('elevenlabs')).toEqual({ credential: 'sk-1', account: { name: 'Ada' } });
    await keeper.remove('elevenlabs');
    expect(kept.size).toBe(0);
    expect(await plainKeeper(join(dir, 'voices')).read('elevenlabs')).toBeNull();
  });

  it('moves one kept in its file before over as it is first read', async () => {
    await mkdir(join(dir, 'voices'), { recursive: true });
    await writeFile(join(dir, 'voices', 'openai.json'), JSON.stringify({ credential: 'sk-2', account: { name: 'Ada' } }));
    const { s, kept } = store();
    useKeyStore(s);
    expect(await plainKeeper(join(dir, 'voices')).read('openai')).toEqual({ credential: 'sk-2', account: { name: 'Ada' } });
    expect(kept.get('voices/openai')).toBe('sk-2');
    expect(await fileOf('voices', 'openai')).toEqual({ account: { name: 'Ada' }, inKeyStore: true });
  });

  it('keeps it in its file where the store will not take it, and asks again where the store could not give it', async () => {
    const st = store({ refuse: true });
    useKeyStore(st.s);
    const keeper = plainKeeper(join(dir, 'online'));
    await keeper.keep('github.com', { credential: 'tok', account: { name: 'x' } });
    expect(await fileOf('online', 'github.com')).toEqual({ credential: 'tok', account: { name: 'x' } });
    // Taken now: moved as it is read.
    st.o.refuse = false;
    expect(await plainKeeper(join(dir, 'online')).read('github.com')).toMatchObject({ credential: 'tok' });
    expect(await fileOf('online', 'github.com')).toEqual({ account: { name: 'x' }, inKeyStore: true });
    // Locked (a phone not yet unlocked): none for now, and asked again after.
    const later = plainKeeper(join(dir, 'online'));
    st.o.fail = true;
    expect(await later.read('github.com')).toBeNull();
    st.o.fail = false;
    expect(await later.read('github.com')).toMatchObject({ credential: 'tok' });
    // No store (the command line's host): what is in the store is not read.
    useKeyStore(null);
    expect(await plainKeeper(join(dir, 'online')).read('github.com')).toBeNull();
  });
});
