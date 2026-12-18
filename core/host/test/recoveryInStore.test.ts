// The recovery key waiting to be saved, in the system's key store (0577): as this device's keys are (0576), the file
// keeping its public half and the store's name; moved over from a file as first read; Settings › You's state and Save
// it… as before; "I have it saved" takes the store's copy out too; a recovery lets go of the key it used. Given from the
// store only once the person says it is them (0578: unlock, as the identity's key), never to pnpm dev's store.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { readRecoveryKeyLine } from '@kuraa-writer/kernel/recovery-key';
import { PresenceDeclined, type KeyStoreService } from '@kuraa-writer/platform-kit';
import { useKeyStore } from '../src/credentials.js';
import { createPerson, deleteKeys, IdentityNotConfirmed, identityUnderApp, personFile, personHere, readRecoveryLine, recoverPerson, recoveryFile, recoveryLine, recoverySaved, recoveryState } from '../src/peers/person.js';
import { KeyStoreUnavailable, outOfStore } from '../src/storedKeys.js';
import { vouchedDevice } from './vouchedDevice.js';

/** As the app's store is (keystore.rs): a recovery key given only by unlock, once the person says it is them. */
function fakeStore() {
  const kept = new Map<string, string>();
  const state = { locked: false, decline: false };
  const asked: string[] = [];
  const store: KeyStoreService = {
    get: async (name) => {
      if (state.locked) throw new Error('locked until first unlock');
      if (/(^|\/)recovery\//.test(name)) throw new Error('given only once you confirm it is you');
      return kept.get(name) ?? null;
    },
    unlock: async (name, reason) => {
      asked.push(reason);
      if (state.decline) throw new PresenceDeclined();
      if (state.locked) throw new Error('locked until first unlock');
      return kept.get(name) ?? null;
    },
    set: async (name, secret) => void kept.set(name, secret),
    remove: async (name) => void kept.delete(name),
  };
  return { kept, state, asked, store };
}

const onFile = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
/** The recovery key's secret half, as it is kept: its line carries the seed (0761), the secret's first half. */
const secretOfLine = (line: string) => crypto.keyPair(Buffer.from(readRecoveryKeyLine(line)!.seed, 'hex')).secretKey.toString('hex');

describe('the recovery key in the key store (0577)', () => {
  const before = process.env.KURAA_PERSON;
  let dir = '';
  let file = '';
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-recovery-store-'));
    file = join(dir, 'person.json');
    process.env.KURAA_PERSON = file;
  });
  afterEach(() => {
    identityUnderApp(false);
    useKeyStore(null);
    process.env.KURAA_PERSON = before;
    rmSync(dir, { recursive: true, force: true });
  });

  /** As another run of the app finds the store: nothing of it held in this process's memory. */
  const anotherRun = async (s: ReturnType<typeof fakeStore>, name: string) => {
    const secret = s.kept.get(name);
    await outOfStore(name, recoveryFile());
    if (secret !== undefined) s.kept.set(name, secret);
  };

  const underApp = (prefix = '') => {
    const s = fakeStore();
    useKeyStore(s.store, () => undefined);
    personHere(file, prefix);
    identityUnderApp(true, false);
    return s;
  };

  it('is kept in the store under the app, read for Save it…, and taken out of it when you say it is saved', async () => {
    const { kept, asked } = underApp('people/ada/');
    await createPerson('Ada');
    const f = onFile(recoveryFile());
    expect(f.secretKey).toBeUndefined();
    expect(f.keyStore).toBe(`people/ada/recovery/${f.publicKey as string}`);
    // Settings › You's state, read as it opens: never asks.
    expect(await recoveryState()).toBe('here');
    expect(asked).toEqual([]);
    const line = (await recoveryLine())!;
    expect(asked).toEqual(['use your recovery key']);
    expect(readRecoveryLine(line).name).toBe('Ada');
    expect(kept.get(f.keyStore as string)).toBe(secretOfLine(line));
    expect(readFileSync(recoveryFile(), 'utf8')).not.toContain(secretOfLine(line));
    // I have it saved: asked that it is me first (0702, low), then the file and the store's copy both gone.
    await recoverySaved();
    expect(asked).toEqual(['use your recovery key', 'remove your recovery key from this device, as you saved it elsewhere']);
    expect(existsSync(recoveryFile())).toBe(false);
    expect(kept.has(f.keyStore as string)).toBe(false);
    expect(await recoveryState()).toBe('saved');
    expect(await recoveryLine()).toBeNull();
  });

  it('is moved out of its file from before as it is first read', async () => {
    await createPerson('Bo');
    const line = (await recoveryLine())!;
    expect(onFile(recoveryFile()).secretKey).toBe(secretOfLine(line));
    const { kept } = underApp();
    expect(await recoveryState()).toBe('here');
    const f = onFile(recoveryFile());
    expect(f.secretKey).toBeUndefined();
    expect(kept.get(f.keyStore as string)).toBe(secretOfLine(line));
    expect(await recoveryLine()).toBe(line);
  });

  it('is still here while the store cannot give it, and its line asked for again later', async () => {
    const s = underApp();
    await createPerson('Cy');
    const line = (await recoveryLine())!;
    const name = onFile(recoveryFile()).keyStore as string;
    const text = readFileSync(recoveryFile(), 'utf8');
    await anotherRun(s, name);
    s.state.locked = true;
    expect(await recoveryState()).toBe('here');
    await expect(recoveryLine()).rejects.toThrow(KeyStoreUnavailable);
    expect(readFileSync(recoveryFile(), 'utf8')).toBe(text);
    expect(s.kept.has(name)).toBe(true);
    s.state.locked = false;
    expect(await recoveryLine()).toBe(line);
  });

  it('is missing, its file put aside, where the store has it not (a file from another device)', async () => {
    const s = underApp();
    await createPerson('Di');
    const name = onFile(recoveryFile()).keyStore as string;
    await anotherRun(s, name);
    s.kept.delete(name);
    // Found as it is asked for (its state reads only its public half, 0578).
    expect(await recoveryLine()).toBeNull();
    expect(await recoveryState()).toBe('missing');
    expect(readdirSync(dir).some((n) => n.startsWith('recovery.json.replaced-'))).toBe(true);
  });

  it('a recovery here lets go of the key it used and keeps the next in the store; another identity’s kept aside with its item', async () => {
    const s = underApp();
    await createPerson('Ada');
    const used = onFile(recoveryFile()).keyStore as string;
    const recovered = await recoverPerson((await recoveryLine())!, []);
    const next = onFile(recoveryFile());
    expect(next.keyStore).toBe(`recovery/${next.publicKey as string}`);
    expect(s.kept.has(next.keyStore as string)).toBe(true);
    expect(s.kept.has(used)).toBe(false);
    expect(s.kept.has(`identity/${recovered.publicKey.toString('hex')}`)).toBe(true);
    expect(existsSync(join(dir, 'recovery.next.json'))).toBe(false);
    expect(await recoveryState()).toBe('here');

    // Another identity in its place (this device vouched for by Bo's): this one's recovery key kept aside, its item with
    // it (it may be the only copy).
    const elsewhere = join(mkdtempSync(join(tmpdir(), 'kuraa-recovery-other-')), 'person.json');
    const bo = await createPerson('Bo', elsewhere);
    await vouchedDevice(bo, personFile());
    expect(s.kept.has(next.keyStore as string)).toBe(true);
    expect(readdirSync(dir).some((n) => n.startsWith('recovery.json.replaced-'))).toBe(true);
    // Signed out with the keys: every item gone.
    await deleteKeys();
    expect([...s.kept.keys()]).toEqual([]);
  });

  it('is not given where the person declines, nor to a store with no unlock (pnpm dev’s): nothing changes', async () => {
    const s = underApp();
    await createPerson('Ed');
    const name = onFile(recoveryFile()).keyStore as string;
    const text = readFileSync(recoveryFile(), 'utf8');
    await anotherRun(s, name);
    s.state.decline = true;
    await expect(recoveryLine()).rejects.toThrow(IdentityNotConfirmed);
    expect(readFileSync(recoveryFile(), 'utf8')).toBe(text);
    expect(s.kept.has(name)).toBe(true);
    // pnpm dev's store (dev/scripts/dev-keychain.ts): no unlock, so never given; its file and item left as they are.
    useKeyStore({ get: s.store.get, set: s.store.set, remove: s.store.remove }, () => undefined);
    await expect(recoveryLine()).rejects.toThrow(KeyStoreUnavailable);
    expect(readFileSync(recoveryFile(), 'utf8')).toBe(text);
    expect(await recoveryState()).toBe('here');
  });
});
