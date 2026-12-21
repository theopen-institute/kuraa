// Credentials on all your computers (decision 0206, choice B): sealed in your settings' store with a key only your own
// computers have, taken by each as its own, kept in step as it changes, forgotten where it is taken out; a component's
// word for whether it may travel, and reMarkable's pairing only where you allow it. Two computers of one person, each
// its own folder beside its identity (KURAA_PERSON), sharing one store.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HostFeature } from '@kuraa-writer/host-kit';
import type { Host } from '../src/host.js';
import { changeSealed, readSealed, readYou } from '../src/you.js';
import { ensureSealKey, keepSealKey, readSealKey, seal, unseal } from '../src/sealing.js';
import { credentialNamed, keptChanged, setAllowed, setShared, sharingOf, takeShared, type CredentialStore } from '../src/shared-credentials.js';
import { keptOf } from '../src/credentialed.js';
import { youOf, personFile } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';

const ACCOUNT = { name: 'ana' };
/** A key that travels: a feature's credential (a cloud voice's, as Cloud voices declares one since 0427). */
const voices: HostFeature = {
  id: 'test-voices',
  credentials: [{
    name: 'refs', label: 'Key', travels: true,
    check: async ({ secret }: { secret: string }) => {
      if (!secret.startsWith('key-')) throw new Error('not a key');
      return { credential: secret, account: ACCOUNT };
    },
  }],
};
/** A pairing that travels only where allowed (a tablet's, as device-remarkable declares one since 0427 §4), and one that stays. */
const pairing = { name: 'pairing', label: 'Code', reach: 'everything', travels: 'if-allowed' as const, check: async ({ secret }: { secret: string }) => ({ credential: `token-${secret}`, account: { name: 'ana@tablet' } }) };
const tablet: HostFeature = { id: 'test-tablet', credentials: [pairing, { ...pairing, name: 'kept', travels: undefined }] };

/** One store, as the hub keeps it: its one file's text. */
function store(): CredentialStore & { text: string } {
  const s = {
    text: '',
    sealed: async () => readSealed(s.text),
    changeSealed: async (change: Parameters<CredentialStore['changeSealed']>[0]) => {
      s.text = changeSealed(s.text, change, Date.now());
    },
  };
  return s;
}

describe('credentials on all your computers (0206)', () => {
  const dirs: string[] = [];
  const before = process.env.KURAA_PERSON;
  const computer = () => {
    const d = mkdtempSync(join(tmpdir(), 'kuraa-shared-'));
    dirs.push(d);
    return join(d, 'person.json');
  };
  let a: string;
  let b: string;
  const shared = store();
  const on = (person: string) => {
    process.env.KURAA_PERSON = person;
  };
  /**
   * The key to seal with (0660), as the hub's SettingsKeys says it, stood in for: this computer's, or one made where the
   * store holds nothing sealed yet (no key said there); none while another computer's key is what is sealed with.
   */
  const sealKeyNow = async (st: CredentialStore | null): Promise<Buffer | null> => {
    const key = await readSealKey();
    if (key) return key;
    const held = await st?.sealed();
    return held && Object.keys(held.sealed).length ? null : ensureSealKey();
  };
  const host = (o: { store?: CredentialStore | null } = {}) => ({
    options: { managePerson: true, youCredentials: () => (o.store === undefined ? shared : o.store), youSealKey: () => sealKeyNow(o.store === undefined ? shared : o.store) },
    features: { loaded: new Map([[voices.id, voices], [tablet.id, tablet]]), backupKinds: () => [], networkRule: () => ({ may: true, hosts: [] }) },
    syncs: new Map(),
    log: () => undefined,
    // Whose: the computer's KURAA_PERSON says, as it is asked (as a host on its own, 0719).
    get keys() {
      return new PersonKeys(personFile());
    },
  }) as unknown as Host;
  /** A credential by its name (0298), as the routes find it. */
  const named = (name: string) => credentialNamed(host(), name);
  /** What is entered, checked by its component and kept, as the routes do. */
  const give = async (name: string, secret: string) => {
    const n = named(name);
    await n.asker.keeper.keep(n.id, await n.asker.declared.check({ secret }, { cacheDir: '', log: () => {} }));
  };
  const read = (name: string) => keptOf(named(name));

  beforeAll(() => {
    a = computer();
    b = computer();
  });
  /** Another computer of another person's, with a store of its own. */
  const fresh = () => {
    const st = store();
    return { a: computer(), store: st, host: () => host({ store: st }) };
  };
  afterAll(() => {
    process.env.KURAA_PERSON = before;
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  });

  it('seals with a key only your own computers have: another’s cannot open it, nor a changed one', async () => {
    on(a);
    expect(await readSealKey()).toBeNull();
    const key = Buffer.alloc(32, 7);
    const text = seal(key, { credential: 'key-1' }, 'features.test-voices/refs');
    expect(text).toMatch(/^v2\./);
    expect(text).not.toContain('key-1');
    expect(unseal(key, text, 'features.test-voices/refs')).toEqual({ credential: 'key-1' });
    expect(unseal(Buffer.alloc(32, 8), text, 'features.test-voices/refs')).toBeNull();
    expect(unseal(key, `${text.slice(0, -2)}AA`, 'features.test-voices/refs')).toBeNull();
    // Bound to its name: moved to another credential's, it does not open.
    expect(unseal(key, text, 'references/other')).toBeNull();
  });

  it('keeps what is sealed apart from your settings, merged as they are, never given to a page', () => {
    const text = changeSealed('', { sealed: { 'features.test-voices/refs': 'v1.x.y.z', 'nothing/else': 'no' }, travel: { 'features.test-tablet/pairing': true } }, 1000);
    expect(readSealed(text)).toEqual({ sealed: { 'features.test-voices/refs': 'v1.x.y.z' }, travel: { 'features.test-tablet/pairing': true }, out: [] });
    expect(readYou(text)).toEqual({});
    // Taken out: kept as such, so that the later of sealing and taking out wins, and said (0440).
    expect(readSealed(changeSealed(text, { sealed: { 'features.test-voices/refs': null } }, 2000))).toMatchObject({ sealed: {}, out: ['features.test-voices/refs'] });
  });

  it('keeps a credential of a component from elsewhere (acme.words), as its feature’s id is its publisher’s, a dot, and its own (b03, 1000 K2)', () => {
    const text = changeSealed('', { sealed: { 'features.acme.words/key': 'v1.x.y.z' }, travel: { 'features.acme.words/key': false } }, 1000);
    expect(readSealed(text)).toEqual({ sealed: { 'features.acme.words/key': 'v1.x.y.z' }, travel: { 'features.acme.words/key': false }, out: [] });
    // Never more than one dot in the feature's id, as a feature's id has (FEATURE_ID).
    expect(readSealed(changeSealed('', { sealed: { 'features.acme.words.more/key': 'v1.x.y.z', 'features..words/key': 'v1.x.y.z' } }, 1000)).sealed).toEqual({});
  });

  it('is shared from one computer as it is given, taken by another of yours once it has the key, and follows it', async () => {
    // Computer A: a key given, as the routes keep it: on all your computers unless you say otherwise (0440).
    on(a);
    await give('features.test-voices/refs', 'key-1');
    await keptChanged(host(), named('features.test-voices/refs'));
    expect(await sharingOf(host(), credentialNamed(host(), 'features.test-voices/refs'))).toEqual({ travels: true, allowed: true, shared: true, why: null });
    const sealKey = (await readSealKey())!.toString('hex');

    // Computer B, without the key yet: nothing taken, and it says how to have it.
    on(b);
    await takeShared(host());
    expect(await read('features.test-voices/refs')).toBeNull();
    expect((await sharingOf(host(), credentialNamed(host(), 'features.test-voices/refs'))).why).toMatch(/has not reached this computer yet/);

    // The key carried in your identity's line (Copy identity): B takes the credential as its own.
    expect(await keepSealKey(sealKey)).toBe(true);
    await takeShared(host());
    expect(await read('features.test-voices/refs')).toMatchObject({ credential: 'key-1', account: { name: 'ana' }, fromStore: true });

    // A new key given on A: sealed again, and B takes it.
    on(a);
    await give('features.test-voices/refs', 'key-2');
    await keptChanged(host(), named('features.test-voices/refs'));
    on(b);
    await takeShared(host());
    expect((await read('features.test-voices/refs'))?.credential).toBe('key-2');

    // Off on A: B forgets it; A keeps it.
    on(a);
    await setShared(host(), credentialNamed(host(), 'features.test-voices/refs'), false);
    on(b);
    await takeShared(host());
    expect(await read('features.test-voices/refs')).toBeNull();
    on(a);
    expect((await read('features.test-voices/refs'))?.credential).toBe('key-2');
    // Off stays off, for you: a key given anew on A stays on A, and opening a workspace there does not share it.
    await give('features.test-voices/refs', 'key-3');
    await keptChanged(host(), named('features.test-voices/refs'));
    await takeShared(host());
    expect(await sharingOf(host(), credentialNamed(host(), 'features.test-voices/refs'))).toMatchObject({ allowed: false, shared: false });
    // On again: sealed as it is now, and B takes it.
    await setShared(host(), credentialNamed(host(), 'features.test-voices/refs'), true);
    on(b);
    await takeShared(host());
    expect((await read('features.test-voices/refs'))?.credential).toBe('key-3');
  });

  it('takes a pairing that asks to be allowed only once it is, and none whose component keeps it on one computer', async () => {
    on(a);
    await give('features.test-tablet/pairing', 'one');
    await keptChanged(host(), named('features.test-tablet/pairing'));
    await give('features.test-tablet/kept', 'two');
    await keptChanged(host(), named('features.test-tablet/kept'));
    // Given, but not shared: its component asks you first.
    expect(await sharingOf(host(), credentialNamed(host(), 'features.test-tablet/pairing'))).toMatchObject({ travels: 'if-allowed', allowed: false, shared: false });
    await expect(setShared(host(), credentialNamed(host(), 'features.test-tablet/kept'), true)).rejects.toThrow(/stays on the computer it was given to/);
    await takeShared(host());
    on(b);
    await takeShared(host());
    expect(await read('features.test-tablet/pairing')).toBeNull();
    // Allowed: its one switch, which shares it as it is.
    on(a);
    await setAllowed(host(), credentialNamed(host(), 'features.test-tablet/pairing'), true);
    expect(await sharingOf(host(), credentialNamed(host(), 'features.test-tablet/pairing'))).toMatchObject({ allowed: true, shared: true });
    on(b);
    await takeShared(host());
    expect(await read('features.test-tablet/pairing')).toMatchObject({ credential: 'token-one', fromStore: true });
    expect(await read('features.test-tablet/kept')).toBeNull();
    // No longer allowed: taken off your other computers.
    on(a);
    await setAllowed(host(), credentialNamed(host(), 'features.test-tablet/pairing'), false);
    on(b);
    await takeShared(host());
    expect(await read('features.test-tablet/pairing')).toBeNull();
  });

  it('shares one given before 0440 as its computer opens a workspace, once, unless the store held it once', async () => {
    // Given on a computer and kept there alone, as before sharing was on by default: no word from the routes.
    const c = fresh();
    const refs = 'features.test-voices/refs';
    on(c.a);
    await give(refs, 'key-old');
    expect((await sharingOf(c.host(), named(refs))).shared).toBe(false);
    // Several workspaces opening at once: one key made, the credential sealed once.
    await Promise.all([takeShared(c.host()), takeShared(c.host()), takeShared(c.host())]);
    expect((await sharingOf(c.host(), named(refs))).shared).toBe(true);
    const key = (await readSealKey())!;
    expect(unseal(key, (await c.store.sealed())!.sealed[refs]!, refs)).toMatchObject({ credential: 'key-old' });

    // Taken out (its key removed on another computer of yours): not put back by itself from where it is still kept.
    await c.store.changeSealed({ sealed: { [refs]: null } });
    await takeShared(c.host());
    expect((await sharingOf(c.host(), named(refs))).shared).toBe(false);
    // Given anew: it goes.
    await give(refs, 'key-new');
    await keptChanged(c.host(), named(refs));
    expect((await sharingOf(c.host(), named(refs))).shared).toBe(true);
  });

  it('offers nothing where your settings are not kept', async () => {
    on(a);
    expect((await sharingOf(host({ store: null }), credentialNamed(host({ store: null }), 'features.test-voices/refs'))).why).toMatch(/does not have your settings/);
    await expect(setShared(host({ store: null }), credentialNamed(host({ store: null }), 'features.test-voices/refs'), true)).rejects.toThrow(/does not have your settings/);
  });

  it('carries the key with your settings’ store, as the holder hands it to a device it vouches for (0454)', () => {
    const you = { workspace: { id: 'w', secret: 's', forkedFrom: null, genesis: null, branch: 'main', records: [] }, from: { key: 'k', name: 'mac' }, seal: 'ab'.repeat(32) };
    expect(youOf(you)?.seal).toBe('ab'.repeat(32));
    expect(youOf({ ...you, seal: 'not a key' })?.seal).toBeUndefined();
  });
});
