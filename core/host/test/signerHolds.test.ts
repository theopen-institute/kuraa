// This device's keys read into the app's signer, or made there (0743, step 2): the host keeps their public halves and
// the store's names alone, never asks the store for them (`get`), and asks the signer by their public halves; the
// identity's key, for an act you start, the same way (`unlockHold`). A stand-in for the app: its key store and its signer.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { KeyStoreService } from '@kuraa-writer/platform-kit';
import { useKeyStore } from '../src/credentials.js';
import { createPerson, identityAct, identityKeyOf, identityUnderApp, personHere, sayName, renamePerson, signingFile, signingKey, vouchedHere, whileIdentityHeld, type Person } from '../src/peers/person.js';
import { nameXwing, readXwingStatement, xwingNamedHere, type XwingStatement } from '../src/peers/xwingNamed.js';
import { xwingKeyMessage, xwingStatementMessage } from '../src/peers/records.js';
import { boxFile, boxKeys } from '../src/sealing.js';
import { xwingFile, xwingKeys } from '../src/boxKey.js';
import { forgetHeld } from '../src/storedKeys.js';
import { openSealed, sign, signer, useSigner } from '../src/signer.js';
import { InHostSigner, xwingMake, xwingPublicOf, xwingSeal, type KeyKind, type SignerBackend } from '../src/signerCore.js';

const hex = (b: Buffer) => b.toString('hex');
const onFile = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;

/** The app's signer, as the host sees it: apart from it (`kind`), answering as the one inside it does. */
function appSigner(): SignerBackend {
  const inner = new InHostSigner();
  return new Proxy(inner, {
    get: (t, p) => (p === 'kind' ? 'app' : typeof t[p as keyof InHostSigner] === 'function' ? (t[p as keyof InHostSigner] as (...a: unknown[]) => unknown).bind(t) : t[p as keyof InHostSigner]),
  }) as unknown as SignerBackend;
}

/** The app's key store: `get` refuses this device's keys, which `hold` reads into its signer and `make` makes there. */
function appStore(s: SignerBackend) {
  const kept = new Map<string, string>();
  const asked: string[] = [];
  const isHeld = (name: string) => /(?:^|\/)(signing|box|xwing)\/[0-9a-f]{64}$/.test(name);
  const into = (kind: KeyKind, secret: string, publicKey: string): boolean => {
    const b = Buffer.from(secret, 'hex');
    const pub = kind === 'sign' ? b.subarray(32) : kind === 'xwing' ? xwingPublicOf(b) : Buffer.alloc(32);
    if (kind === 'box') sodium.crypto_scalarmult_base(pub, b);
    if (hex(pub) !== publicKey) return false;
    s.adopt(kind, b, pub);
    return true;
  };
  const store: KeyStoreService = {
    get: async (name) => {
      asked.push(`get ${name}`);
      if (isHeld(name) || name.includes('identity/')) throw new Error('given to the signer alone');
      return kept.get(name) ?? null;
    },
    set: async (name, secret) => void kept.set(name, secret),
    remove: async (name) => void kept.delete(name),
    unlock: async (name) => {
      asked.push(`unlock ${name}`);
      return kept.get(name) ?? null;
    },
    hold: async (name, kind, publicKey) => {
      asked.push(`hold ${name}`);
      const secret = kept.get(name);
      return secret === undefined ? null : into(kind, secret, publicKey);
    },
    make: async (prefix, kind) => {
      asked.push(`make ${prefix}`);
      let secret: Buffer;
      let pub: Buffer;
      if (kind === 'sign') ({ secretKey: secret, publicKey: pub } = crypto.keyPair());
      else if (kind === 'xwing') ({ secretKey: secret, publicKey: pub } = xwingMake());
      else {
        pub = Buffer.alloc(32);
        secret = Buffer.alloc(32);
        sodium.crypto_box_keypair(pub, secret);
      }
      // An X-Wing key by its first 64 hex digits, as the app's store names it (0755).
      kept.set(`${prefix}${hex(pub).slice(0, 64)}`, hex(secret));
      s.adopt(kind, secret, pub);
      return hex(pub);
    },
    unlockHold: async (name, reason, publicKey) => {
      asked.push(`unlockHold ${name} (${reason})`);
      const secret = kept.get(name);
      return secret === undefined ? null : into('sign', secret, publicKey);
    },
  };
  return { kept, asked, store };
}

describe('this device’s keys held by the app’s signer (0743, step 2)', () => {
  const before = process.env.KURAA_PERSON;
  let dir = '';
  let file = '';
  let was: SignerBackend;
  let app: ReturnType<typeof appStore>;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-signer-holds-'));
    file = join(dir, 'person.json');
    process.env.KURAA_PERSON = file;
    was = useSigner(appSigner());
    app = appStore(signer());
    useKeyStore(app.store, () => undefined);
    personHere(file, 'people/ada/');
    identityUnderApp(true, false);
  });
  afterEach(() => {
    forgetHeld('');
    identityUnderApp(false);
    useKeyStore(null);
    useSigner(was);
    process.env.KURAA_PERSON = before;
    rmSync(dir, { recursive: true, force: true });
  });

  it('makes them in the signer, the host keeping their public halves and the store’s names; asks the store once', async () => {
    const signing = await signingKey();
    expect(signing.secretKey).toBeUndefined();
    const name = `people/ada/signing/${hex(signing.publicKey)}`;
    expect(onFile(signingFile())).toEqual({ publicKey: hex(signing.publicKey), keyStore: name, format: 1 });
    expect(app.kept.has(name)).toBe(true);
    const m = Buffer.from('kuraa-policy\0w\0{}');
    expect(crypto.verify(m, sign('device', signing, m), signing.publicKey)).toBe(true);
    const box = await boxKeys();
    expect(box.secretKey).toBeUndefined();
    expect(onFile(boxFile()).keyStore).toBe(`people/ada/box/${hex(box.publicKey)}`);
    const sealed = Buffer.alloc(5 + sodium.crypto_box_SEALBYTES);
    sodium.crypto_box_seal(sealed, Buffer.from('hello'), box.publicKey);
    // Held there, and nothing sealed to it opened for the host (0871: an X25519 box binds no purpose).
    expect(() => openSealed(box, sealed, 'kuraa-settings-key')).toThrow(/box key/);
    // Asked again: the same, the store not asked again; nothing asked of it by `get`.
    expect(hex((await signingKey()).publicKey)).toBe(hex(signing.publicKey));
    expect(hex((await boxKeys()).publicKey)).toBe(hex(box.publicKey));
    expect(app.asked).toEqual(['make people/ada/signing/', 'make people/ada/box/']);
  });

  it('makes an X-Wing key in the signer where the store holds them (0755), named by its first 64 hex digits; else kept as before', async () => {
    useKeyStore(app.store, () => undefined, true);
    const x = await xwingKeys();
    expect(x.secretKey).toBeUndefined();
    expect(x.publicKey.length).toBe(1216);
    const name = `people/ada/xwing/${hex(x.publicKey).slice(0, 64)}`;
    expect(onFile(xwingFile())).toEqual({ publicKey: hex(x.publicKey), keyStore: name, format: 1 });
    expect(openSealed(x, xwingSeal(x.publicKey, Buffer.from('hello'), 'kuraa-settings-key'), 'kuraa-settings-key')?.toString()).toBe('hello');
    // Asked again, and after the signer let go of it: the same key, read from the store.
    expect(hex((await xwingKeys()).publicKey)).toBe(hex(x.publicKey));
    forgetHeld('');
    signer().forget('xwing', hex(x.publicKey));
    expect(hex((await xwingKeys()).publicKey)).toBe(hex(x.publicKey));
    expect(openSealed(x, xwingSeal(x.publicKey, Buffer.from('again'), 'kuraa-settings-key'), 'kuraa-settings-key')?.toString()).toBe('again');
    expect(app.asked).toEqual(['make people/ada/xwing/', `hold ${name}`]);
    // A store before 1.3 (the iPhone's): not asked to make one; kept as box keys were before the signer, and held.
    rmSync(xwingFile());
    forgetHeld('');
    useKeyStore(app.store, () => undefined, false);
    const y = await xwingKeys();
    expect(openSealed(y, xwingSeal(y.publicKey, Buffer.from('there'), 'kuraa-settings-key'), 'kuraa-settings-key')?.toString()).toBe('there');
    expect(app.asked.filter((a) => a.startsWith('make'))).toEqual(['make people/ada/xwing/']);
  });

  it('reads one the store keeps into the signer, once; one let go of, again', async () => {
    const pair = crypto.keyPair();
    const name = `people/ada/signing/${hex(pair.publicKey)}`;
    app.kept.set(name, hex(pair.secretKey));
    writeFileSync(signingFile(), JSON.stringify({ publicKey: hex(pair.publicKey), keyStore: name, format: 1 }));
    const signing = await signingKey();
    expect(hex(signing.publicKey)).toBe(hex(pair.publicKey));
    await signingKey();
    expect(app.asked).toEqual([`hold ${name}`]);
    // Let go of (its folder's store given back): no longer held, read again as it is asked for.
    forgetHeld('people/ada/');
    expect(() => sign('device', signing, 'kuraa-policy\0w')).toThrow(/no key/);
    await signingKey();
    expect(app.asked).toEqual([`hold ${name}`, `hold ${name}`]);
    expect(() => sign('device', signing, 'kuraa-policy\0w')).not.toThrow();
  });

  it('leaves a signing key kept in its file from before there, the store not asked to take it (0971)', async () => {
    const pair = crypto.keyPair();
    const body = JSON.stringify({ publicKey: hex(pair.publicKey), secretKey: hex(pair.secretKey) });
    writeFileSync(signingFile(), body);
    // The app's store takes its signer's keys from no host, as the iPhone's and the desktop app's refuse them.
    const sets: string[] = [];
    app.store.set = async (name) => {
      sets.push(name);
      throw new Error('This device’s keys are put in the store only by the app’s signer (keyStore.make).');
    };
    const signing = await signingKey();
    await signingKey();
    expect(hex(signing.publicKey)).toBe(hex(pair.publicKey));
    expect(() => sign('device', signing, 'kuraa-policy\0w')).not.toThrow();
    expect(sets).toEqual([]);
    expect(readFileSync(signingFile(), 'utf8')).toBe(body);
  });

  it('refuses a signing key its file names that the store keeps as another’s, and makes a box key anew', async () => {
    const pair = crypto.keyPair();
    const other = crypto.keyPair();
    const name = `people/ada/signing/${hex(pair.publicKey)}`;
    app.kept.set(name, hex(other.secretKey));
    writeFileSync(signingFile(), JSON.stringify({ publicKey: hex(pair.publicKey), keyStore: name, format: 1 }));
    await expect(signingKey()).rejects.toThrow();
    const boxName = `people/ada/box/${'ab'.repeat(32)}`;
    app.kept.set(boxName, 'cd'.repeat(32));
    writeFileSync(boxFile(), JSON.stringify({ publicKey: 'ab'.repeat(32), keyStore: boxName, format: 1 }));
    const box = await boxKeys();
    expect(hex(box.publicKey)).not.toBe('ab'.repeat(32));
    expect(app.kept.has(boxName)).toBe(false);
  });

  it('holds the identity’s key for an act you start, never given to the host', async () => {
    const p = await createPerson('Ada');
    await renamePerson('Ada L');
    app.asked.length = 0;
    await identityAct('say your name, Ada L, in your workspaces', () => sayName());
    expect(app.asked.filter((a) => a.includes('identity/'))).toEqual([`unlockHold people/ada/identity/${hex(p.publicKey)} (say your name, Ada L, in your workspaces)`]);
    expect((await vouchedHere())!.name).toBe('Ada L');
    // Let go of as the act ended.
    expect(() => sign('identity', { publicKey: p.publicKey }, 'kuraa-key-name\0x')).toThrow(/no key/);
  });

  it('names X-Wing keys in any act, each with its device’s own word, which the signer checks; asks nothing of its own (0755)', async () => {
    const p = await createPerson('Ada');
    const own = hex((await signingKey()).publicKey);
    const ownXwing = hex((await xwingKeys()).publicKey);
    // Another device of Ada’s, and its word for its X-Wing key; and a word for it by someone else’s key.
    const phone = crypto.keyPair();
    const phoneXwing = hex(xwingMake().publicKey);
    const word = hex(crypto.sign(xwingKeyMessage(hex(phone.publicKey), phoneXwing), phone.secretKey));
    const forged = hex(crypto.sign(xwingKeyMessage(hex(phone.publicKey), phoneXwing), crypto.keyPair().secretKey));
    const named: XwingStatement[] = [];
    let refused: unknown = null;
    const stop = whileIdentityHeld(async (held: Person) => {
      named.push(nameXwing(held, hex(phone.publicKey), phoneXwing, word));
      try {
        sign('identity', identityKeyOf(held), xwingStatementMessage(hex(phone.publicKey), held.id, phoneXwing, 1, forged));
      } catch (e) {
        refused = e;
      }
    });
    try {
      app.asked.length = 0;
      await identityAct('say your name, Ada, in your workspaces', () => sayName());
    } finally {
      stop();
    }
    expect(app.asked.filter((a) => a.startsWith('unlockHold'))).toHaveLength(1);
    // This device’s own, kept beside its person’s file; the other’s, as the hook made it.
    const kept = await xwingNamedHere(own, ownXwing);
    expect(kept).toMatchObject({ key: own, person: p.id, personKey: hex(p.publicKey), xwing: ownXwing });
    expect(named).toHaveLength(1);
    expect(readXwingStatement(named[0])).toEqual(named[0]);
    expect(String(refused)).toMatch(/Not signed/);
  });
});
