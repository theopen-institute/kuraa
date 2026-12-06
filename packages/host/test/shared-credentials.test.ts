// Credentials on all your computers (decision 0206, choice B): sealed in your settings' store with a key only your own
// computers have, taken by each as its own, kept in step as it changes, forgotten where it is taken out; a component's
// word for whether it may travel, and reMarkable's pairing only where you allow it. Two computers of one person, each
// its own folder beside its identity (KURAA_PERSON), sharing one store.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HostFeature } from '@kuraa-writer/feature-kit/host';
import type { Host } from '../src/host.js';
import { changeSealed, readSealed, readYou } from '../src/you.js';
import { keepSealKey, readSealKey, seal, unseal } from '../src/sealing.js';
import { credentialNamed, keptChanged, setAllowed, setShared, sharingOf, takeShared, type CredentialStore } from '../src/shared-credentials.js';
import { keptOf } from '../src/credentialed.js';
import { youOfLine, exportPerson } from '../src/peers/person.js';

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
  const host = (o: { store?: CredentialStore | null } = {}) => ({
    options: { managePerson: true, youCredentials: () => (o.store === undefined ? shared : o.store) },
    features: { loaded: new Map([[voices.id, voices], [tablet.id, tablet]]), backupKinds: () => [], networkRule: () => ({ may: true, hosts: [] }) },
    syncs: new Map(),
    log: () => undefined,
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
    expect(readSealed(text)).toEqual({ sealed: { 'features.test-voices/refs': 'v1.x.y.z' }, travel: { 'features.test-tablet/pairing': true } });
    expect(readYou(text)).toEqual({});
    // Taken out: kept as such, so that the later of sealing and taking out wins.
    expect(readSealed(changeSealed(text, { sealed: { 'features.test-voices/refs': null } }, 2000)).sealed).toEqual({});
  });

  it('is shared from one computer, taken by another of yours once it has the key, and follows it', async () => {
    // Computer A: a key given, put on all your computers.
    on(a);
    await give('features.test-voices/refs', 'key-1');
    expect(await sharingOf(host(), credentialNamed(host(), 'features.test-voices/refs'))).toEqual({ travels: true, allowed: false, shared: false, why: null });
    await setShared(host(), credentialNamed(host(), 'features.test-voices/refs'), true);
    expect((await sharingOf(host(), credentialNamed(host(), 'features.test-voices/refs'))).shared).toBe(true);
    const sealKey = (await readSealKey())!.toString('hex');

    // Computer B, without the key yet: nothing taken, and it says how to have it.
    on(b);
    await takeShared(host());
    expect(await read('features.test-voices/refs')).toBeNull();
    expect((await sharingOf(host(), credentialNamed(host(), 'features.test-voices/refs'))).why).toMatch(/take your identity from it again/);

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
  });

  it('takes a pairing that asks to be allowed only once it is, and none whose component keeps it on one computer', async () => {
    on(a);
    await give('features.test-tablet/pairing', 'one');
    await give('features.test-tablet/kept', 'two');
    expect(await sharingOf(host(), credentialNamed(host(), 'features.test-tablet/pairing'))).toMatchObject({ travels: 'if-allowed', allowed: false, shared: false });
    await expect(setShared(host(), credentialNamed(host(), 'features.test-tablet/pairing'), true)).rejects.toThrow(/Allow it on all your computers first/);
    await expect(setShared(host(), credentialNamed(host(), 'features.test-tablet/kept'), true)).rejects.toThrow(/stays on the computer it was given to/);
    await setAllowed(host(), credentialNamed(host(), 'features.test-tablet/pairing'), true);
    await setShared(host(), credentialNamed(host(), 'features.test-tablet/pairing'), true);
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

  it('offers nothing where your settings are not kept', async () => {
    on(a);
    expect((await sharingOf(host({ store: null }), credentialNamed(host({ store: null }), 'features.test-voices/refs'))).why).toMatch(/not kept on this computer/);
    await expect(setShared(host({ store: null }), credentialNamed(host({ store: null }), 'features.test-voices/refs'), true)).rejects.toThrow(/not kept on this computer/);
  });

  it('carries the key in your identity’s line, to your own computers alone', () => {
    const p = { name: 'Ana', secretKey: Buffer.alloc(64, 1), events: [] } as unknown as Parameters<typeof exportPerson>[0];
    const you = { workspace: { id: 'w', secret: 's', forkedFrom: null, genesis: null, branch: 'main', records: [] }, from: { key: 'k', name: 'mac' }, seal: 'ab'.repeat(32) };
    expect(youOfLine(exportPerson(p, you))?.seal).toBe('ab'.repeat(32));
    expect(youOfLine(exportPerson(p, { ...you, seal: 'not a key' }))?.seal).toBeUndefined();
  });
});
