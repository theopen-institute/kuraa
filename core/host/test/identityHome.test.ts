// Where the identity's secret half is kept (0454, step 4): in the system's key store under an app, never in its file;
// in memory alone under an app with no key store; in its file for development and a host with no app; and pasted for
// one act where the device has it nowhere.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useKeyStore } from '../src/credentials.js';
import { createPerson, deleteKeys, identityHome, IdentityKeyNeeded, identityUnderApp, personHere, readPerson, recoverPerson, recoveryLine, vouchFor } from '../src/peers/person.js';

/** A stand-in for the system's key store: names to secrets. */
function fakeStore() {
  const kept = new Map<string, string>();
  return {
    kept,
    get: async (name: string) => kept.get(name) ?? null,
    // The app's: what it gives once the person says it is them (0578), here at once.
    unlock: async (name: string) => kept.get(name) ?? null,
    set: async (name: string, secret: string) => void kept.set(name, secret),
    remove: async (name: string) => void kept.delete(name),
  };
}

const onFile = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
const SIGNING = 'ab'.repeat(32);

describe('the identity’s key, where it is kept (0454)', () => {
  const before = process.env.KURAA_PERSON;
  let file = '';
  beforeEach(() => {
    file = join(mkdtempSync(join(tmpdir(), 'kuraa-identity-home-')), 'person.json');
    process.env.KURAA_PERSON = file;
  });
  afterEach(() => {
    identityUnderApp(false);
    useKeyStore(null);
    process.env.KURAA_PERSON = before;
  });

  it('is in the key store under an app, the file keeping the public half and the store’s name for it', async () => {
    const store = fakeStore();
    useKeyStore(store, () => undefined);
    personHere(file, 'people/ada/');
    identityUnderApp(true, false);
    expect(identityHome()).toBe('store');
    const made = await createPerson('Ada');
    const kept = onFile(file);
    expect(kept.secretKey).toBeUndefined();
    expect(kept.keyStore).toBe(`people/ada/identity/${made.publicKey.toString('hex')}`);
    expect(readFileSync(file, 'utf8')).not.toContain(made.secretKey!.toString('hex'));
    expect(store.kept.get(kept.keyStore as string)).toBe(made.secretKey!.toString('hex'));
    // Read without its secret half (0578): only its name in the store, for an act the person starts to read it by.
    const read = (await readPerson())!;
    expect(read.secretKey).toBeNull();
    expect(read.inStore?.name).toBe(kept.keyStore);
    // Recovered: the key it was replaced by is taken out of the store, the recovery key (its key now) put in.
    const recovered = await recoverPerson((await recoveryLine())!, []);
    const after = onFile(file);
    expect(after.keyStore).toBe(`people/ada/identity/${recovered.publicKey.toString('hex')}`);
    // (Beside it, this device's own keys and the next recovery key, 0576, 0577.)
    expect([...store.kept.keys()].filter((n) => n.includes('/identity/'))).toEqual([after.keyStore]);
    // Signed out: the store's copy goes with the file.
    await deleteKeys();
    expect(store.kept.size).toBe(0);
  });

  it('is moved out of a file from before into the key store as it is first read', async () => {
    const made = await createPerson('Bo');
    expect(onFile(file).secretKey).toBe(made.secretKey!.toString('hex'));
    const store = fakeStore();
    useKeyStore(store, () => undefined);
    identityUnderApp(true, false);
    const read = (await readPerson())!;
    expect(read.secretKey?.equals(made.secretKey!)).toBe(true);
    expect(onFile(file).secretKey).toBeUndefined();
    expect(store.kept.get(onFile(file).keyStore as string)).toBe(made.secretKey!.toString('hex'));
  });

  it('stays in its file from before under an app with no key store: the only copy is not let go of', async () => {
    const made = await createPerson('Gil');
    identityUnderApp(true, false);
    expect((await readPerson())!.secretKey?.equals(made.secretKey!)).toBe(true);
    expect(onFile(file).secretKey).toBe(made.secretKey!.toString('hex'));
  });

  it('is in memory alone under an app with no key store, never in its file', async () => {
    identityUnderApp(true, false);
    expect(identityHome()).toBe('memory');
    const made = await createPerson('Cy');
    expect(onFile(file).secretKey).toBeUndefined();
    expect(onFile(file).keyStore).toBeUndefined();
    expect((await readPerson())!.secretKey?.equals(made.secretKey!)).toBe(true);
  });

  it('is not in hand where this device has it nowhere (beside the app that keeps it): the act is the app’s (0702: no line pasted)', async () => {
    useKeyStore(fakeStore(), () => undefined);
    identityUnderApp(true, false);
    const made = await createPerson('Fay');
    // Another program's host on this computer (`pnpm dev`): no app, so no key store.
    identityUnderApp(false);
    useKeyStore(null);
    const here = (await readPerson())!;
    expect(here.id).toBe(made.id);
    expect(here.secretKey).toBeNull();
    expect(() => vouchFor(here, SIGNING)).toThrow(IdentityKeyNeeded);
    // Written again here (renamed, say), the file still names where the app keeps it.
    const { renamePerson } = await import('../src/peers/person.js');
    await renamePerson('Fay B');
    expect(onFile(file).keyStore).toBe(`identity/${made.publicKey.toString('hex')}`);
  });

  it('stays in its file for development, and on a host with no app', async () => {
    useKeyStore(fakeStore(), () => undefined);
    identityUnderApp(true, true);
    expect(identityHome()).toBe('file');
    identityUnderApp(false);
    expect(identityHome()).toBe('file');
    const made = await createPerson('Eve');
    expect(onFile(file).secretKey).toBe(made.secretKey!.toString('hex'));
  });

  it('is refused, never read as none, in a file from before identities had logs (0066, 0754): nothing made in its place', async () => {
    const made = await createPerson('Ada');
    const old = JSON.stringify({ name: 'Ada', secretKey: made.secretKey!.toString('hex') });
    writeFileSync(file, old);
    await expect(readPerson()).rejects.toThrow(/much older Kuraa/);
    await expect(createPerson('Ada')).rejects.toThrow(/much older Kuraa/);
    expect(readFileSync(file, 'utf8')).toBe(old);
  });
});
