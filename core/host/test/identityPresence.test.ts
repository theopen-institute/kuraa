// The person's presence for an act (0578): where the identity's key is in the system's key store, it is read only for an
// act the person started, the app asking that it is them, once for the act, and let go of after it; declined, the act
// is refused and nothing kept; what runs without the person never asks, this device's own vouch saying it instead.
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useKeyStore } from '../src/credentials.js';
import { errorBody } from '../src/error-kinds.js';
import {
  createPerson, holdsIdentity, identityAct, identityInHand, identityKey, IdentityNotAsked, IdentityNotConfirmed, identityUnderApp, keepOwnVouch, personHere, personInfo,
  readPerson, renamePerson, revokeKey, sayName, signingFile, signingKey, unlocked, vouchedHere, vouchFor,
} from '../src/peers/person.js';
import { noteRevokedSeen, revokedFile } from '../src/peers/revoked.js';
import { adoptLog } from '../src/peers/holder.js';
import { SignRefused } from '../src/signer.js';

/** The system's key store, as the app gives it: `unlock` asks the person (here: `confirm`), each reason it gave kept. */
function presenceStore(confirm = true) {
  const kept = new Map<string, string>();
  const asked: string[] = [];
  const read: string[] = [];
  const store = {
    kept,
    asked,
    read,
    confirm,
    get: async (name: string) => (read.push(name), kept.get(name) ?? null),
    set: async (name: string, secret: string) => void kept.set(name, secret),
    remove: async (name: string) => void kept.delete(name),
    unlock: async (name: string, reason: string) => {
      asked.push(reason);
      if (!store.confirm) throw Object.assign(new Error('You did not confirm it was you'), { presenceDeclined: true });
      return kept.get(name) ?? null;
    },
  };
  return store;
}

const SIGNING = 'ab'.repeat(32);

describe('the identity’s key, read only for an act you start (0578)', () => {
  const before = process.env.KURAA_PERSON;
  let file = '';
  let store = presenceStore();
  beforeEach(() => {
    file = join(mkdtempSync(join(tmpdir(), 'kuraa-presence-')), 'person.json');
    process.env.KURAA_PERSON = file;
    store = presenceStore();
    useKeyStore(store, () => undefined);
    personHere(file, '');
    identityUnderApp(true, false);
  });
  afterEach(() => {
    identityUnderApp(false);
    useKeyStore(null);
    process.env.KURAA_PERSON = before;
  });

  it('no longer holds the identity once its key is gone from the key store: the ways back open (0702, M7)', async () => {
    await createPerson('Ada');
    const p = (await readPerson())!;
    expect(holdsIdentity(p)).toBe(true);
    store.kept.clear();
    await expect(identityAct('add Bo’s iPhone to your devices', () => identityKey(p))).rejects.toThrow('no longer in this computer’s key store');
    const after = (await readPerson())!;
    expect(after.id).toBe(p.id);
    expect(holdsIdentity(after)).toBe(false);
  });

  it('asks once for an act, the dialog saying what it is, and keeps nothing after it', async () => {
    const made = await createPerson('Ada');
    const p = (await readPerson())!;
    expect(p.secretKey).toBeNull();
    // Outside an act: refused without asking.
    await expect(identityKey(p)).rejects.toBeInstanceOf(IdentityNotAsked);
    expect(() => vouchFor(p, SIGNING)).toThrow(IdentityNotAsked);
    expect(store.asked).toEqual([]);

    const BO = 'cd'.repeat(32);
    const proofs = await identityAct(
      'add Bo’s iPhone to your devices',
      async () => {
        const first = vouchFor(await unlocked(p), BO);
        // Several signatures, and the person read again, in one act: asked once.
        const again = (await readPerson())!;
        const second = vouchFor(await unlocked(again), BO, 'Ada', { held: true });
        // Nothing the act did not say (0743, step 5): another key's vouch refused, as the app's signer refuses it.
        expect(() => vouchFor(again, SIGNING)).toThrow(SignRefused);
        return [first, second];
      },
      { t: 'add', name: 'Bo’s iPhone', key: BO },
    );
    // The dialog's words made from the act, not the host's (0743, step 5).
    expect(store.asked).toEqual(['add “Bo’s iPhone” (cdcdcdcd…) to your devices']);
    expect(proofs.map((v) => v.personKey)).toEqual([made.publicKey.toString('hex'), made.publicKey.toString('hex')]);
    // Never read by `get`, and let go of once the act is over.
    expect(store.read).toEqual([]);
    expect(identityInHand(p)).toBeNull();
    expect((await readPerson())!.secretKey).toBeNull();
    // Another act asks again.
    await identityAct('remove a device from yours', () => revokeKey(SIGNING), { t: 'remove', name: 'old laptop', key: SIGNING });
    expect(store.asked).toEqual(['add “Bo’s iPhone” (cdcdcdcd…) to your devices', 'remove “old laptop” (abababab…) from your devices']);
  });

  it('refuses the act where the person declines, and keeps nothing of it', async () => {
    await createPerson('Ada');
    store.confirm = false;
    const removal = { t: 'remove', name: 'old laptop', key: SIGNING } as const;
    const refused = identityAct('remove a device from yours', () => revokeKey(SIGNING), removal);
    await expect(refused).rejects.toBeInstanceOf(IdentityNotConfirmed);
    // Said to the page as its own kind, for its words (strings.ts: errors.notConfirmed).
    expect(errorBody(await refused.catch((e: unknown) => e))).toMatchObject({ kind: 'not-confirmed' });
    expect(existsSync(revokedFile())).toBe(false);
    expect(identityInHand((await readPerson())!)).toBeNull();
    // Confirmed the next time: done.
    store.confirm = true;
    await identityAct('remove a device from yours', () => revokeKey(SIGNING), removal);
    expect(readFileSync(revokedFile(), 'utf8')).toContain(SIGNING);
  });

  it('asks nothing of what runs without the person: this device’s own key vouched for once, as made', async () => {
    const made = await createPerson('Ada');
    // Made with its key in hand: this device's own signing key vouched for by it, for every workspace to be told.
    const own = (await vouchedHere())!;
    expect(own.personKey).toBe(made.publicKey.toString('hex'));
    expect(own.name).toBe('Ada');
    // Read, shown, renamed as your settings say, a log no newer taken in: nothing asked, nothing read.
    await readPerson();
    await personInfo();
    await renamePerson('Ada L');
    expect(await adoptLog((await readPerson())!.events)).toBeNull();
    expect(store.asked).toEqual([]);
    expect(store.read).toEqual([]);
    // Renamed: the new name waits to be said, asked for once the person chooses to.
    expect((await personInfo()).identity).toMatchObject({ keyHere: 'store', nameToSay: true });
    await identityAct('say your name, Ada L, in your workspaces', () => sayName());
    expect(store.asked).toEqual(['say your name, Ada L, in your workspaces']);
    expect((await vouchedHere())!.name).toBe('Ada L');
    expect((await personInfo()).identity?.nameToSay).toBeUndefined();
    // Their own key (1041) is named in any act; one owed since (a key of theirs a workspace knows revoked, which the
    // statement leaves in) is asked for once, and named in the act that confirms it is them.
    expect((await personInfo()).identity?.keyToConfirm).toBeUndefined();
    await noteRevokedSeen([{ key: 'ab'.repeat(32) }], revokedFile());
    expect((await personInfo()).identity?.keyToConfirm).toBe(true);
    await identityAct('finish updating Kuraa on your devices', async () => void (await unlocked((await readPerson())!)));
    expect((await personInfo()).identity?.keyToConfirm).toBeUndefined();
  });

  it('keeps as its own a vouch a workspace already has, signed by the identity’s key now', async () => {
    const made = await createPerson('Ada');
    const signing = (await signingKey(signingFile(file))).publicKey.toString('hex');
    const v = (await vouchedHere())!;
    // Lost (kept before this device kept its own): found again, as a workspace said it.
    const { rm } = await import('node:fs/promises');
    await rm(join(file, '..', 'vouched.json'));
    expect(await vouchedHere()).toBeNull();
    expect(await keepOwnVouch({ ...v, proof: '00'.repeat(64) })).toBe(false);
    expect(await keepOwnVouch(v)).toBe(true);
    expect((await vouchedHere())?.personKey).toBe(made.publicKey.toString('hex'));
    expect(signing).toHaveLength(64);
    expect(store.asked).toEqual([]);
  });
});
