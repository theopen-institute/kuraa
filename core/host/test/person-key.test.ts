// A person's own sealing key (1039, step 1): named by their identity, counted by which of its keys named it, said in
// each workspace, and given to each device of theirs sealed to that device's X-Wing key, by a record any device carries.
import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { move, resolve } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { keepVouched, keepXwingAnswered, requestKey } from '../src/peers/holder.js';
import { createPerson, identityKeyOf, readPerson, recoverPerson, recoveryLine, revokeKey, signingFile, signingKey, vouchFor } from '../src/peers/person.js';
import { backupHalvesHere, keepBackupHalf, namePersonKey, offerPersonKey, ownPersonKeyNamed, personKeyFor, personKeyForAccount, personKeyHere, personKeyNamedHere, personKeyOf, personKeyPlace, personKeysHere, readPersonKeyStatement, recoverPersonKey, sealPersonKey, takePersonKey } from '../src/peers/personKey.js';
import { nameXwing } from '../src/peers/xwingNamed.js';
import { readRecord, revokeKeyMessage, sign, signRecord } from '../src/peers/records.js';
import { noteRevokedSeen, revokedFile } from '../src/peers/revoked.js';
import { identitiesOf, sealedByOwn, whoOf } from '../src/peers/who.js';
import { xwingKeys } from '../src/boxKey.js';
import { xwingMake } from '../src/signerCore.js';
import { SLOW, deviceFileFor, dirs, inviteFrom, joinWorkspace, repo, signingKeys, start, testnet, until } from './peers-setup.js';

const home = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-person-key-'));
  dirs.push(d);
  return join(d, 'person.json');
};
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

describe('a person’s own sealing key (1039)', () => {
  it('is named by the identity’s key, and read only as it signed it', async () => {
    const ada = await createPerson('Ada', home());
    const key = xwingMake();
    const s = namePersonKey(ada, hex(key));
    expect(readPersonKeyStatement(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(readPersonKeyStatement({ ...s, xwing: hex(xwingMake()) })).toBeNull();
    expect(readPersonKeyStatement({ ...s, n: s.n + 1 })).toBeNull();
    // Numbered past the one before, whatever the clock.
    expect(namePersonKey(ada, hex(key), s.n + 10_000_000).n).toBe(s.n + 10_000_001);
  });

  it('counts under the identity’s key now and one it moved from, not under one of before a recovery', async () => {
    const file = home();
    const ada = await createPerson('Ada', file);
    const line = (await recoveryLine(file))!;
    const first = namePersonKey(ada, hex(xwingMake()));
    const state = resolve(ada.events, ada.id)!;
    expect(personKeyPlace(state, first.personKey)).toBe(0);
    expect(personKeyOf(state, [first])).toEqual(first);
    // A later one under the same key is the one to go by.
    const second = namePersonKey(ada, hex(xwingMake()), first.n);
    expect(personKeyOf(state, [second, first])).toEqual(second);
    // Moved to another key: what the key before named still counts, until the key now names one.
    const to = crypto.keyPair();
    const moved = [...ada.events, await move(ada.events, edSigner(identityKeyOf(ada)), edSigner(to), [])];
    expect(personKeyOf(resolve(moved, ada.id), [second])).toEqual(second);
    // Recovered: whoever held the key of before may hold it still, so what it named counts no more.
    const recovered = await recoverPerson(line, [], file, [], ada.events);
    const after = resolve(recovered.events, recovered.id)!;
    expect(personKeyOf(after, [first, second])).toBeNull();
    const again = namePersonKey(recovered, hex(xwingMake()));
    expect(personKeyOf(after, [first, second, again])).toEqual(again);
  });

  it('is made where the identity’s key is in hand and none is named, once', async () => {
    const file = home();
    const ada = await createPerson('Ada', file);
    const state = resolve(ada.events, ada.id);
    const named = (await ownPersonKeyNamed(ada, state, null, file))!;
    expect(hex((await personKeyHere(file))!)).toBe(named.xwing);
    expect(await personKeyNamedHere(ada.id, file)).toEqual(named);
    // Again, with what is kept: the same statement, nothing signed or made.
    expect(await ownPersonKeyNamed(ada, state, named, file)).toEqual(named);
    expect(hex((await personKeyHere(file))!)).toBe(named.xwing);
  });

  it('opens on a device only as the key the statement names', async () => {
    const [a, b] = [home(), home()];
    const ada = await createPerson('Ada', a);
    const named = (await ownPersonKeyNamed(ada, resolve(ada.events, ada.id), null, a))!;
    const pair = (await personKeyHere(a))!;
    const phone = await xwingKeys(b);
    expect(await takePersonKey(sealPersonKey(pair, hex(phone)), phone, named.xwing, b)).toBe(true);
    expect(hex((await personKeyHere(b))!)).toBe(named.xwing);
    // Another key sealed to the device, by anyone: not taken as the person's.
    const c = home();
    const other = await xwingKeys(c);
    expect(await takePersonKey(sealPersonKey(xwingMake(), hex(other)), other, named.xwing, c)).toBe(false);
    expect(await personKeyHere(c)).toBeNull();
    // Sealed to another device's key: does not open here.
    expect(await takePersonKey(sealPersonKey(pair, hex(phone)), other, named.xwing, c)).toBe(false);
  });

  it('is made anew as a device is removed, the one before kept for what was sealed to it; a recovery opens it with the backup key’s half (decision 6)', async () => {
    const [a, b] = [home(), home()];
    const ada = await createPerson('Ada', a);
    const first = (await ownPersonKeyNamed(ada, resolve(ada.events, ada.id), null, a))!;
    const was = (await personKeyHere(a))!;
    // Removing a device of hers (person.ts, revokeKey): a new key, named past the first, the first kept beside it.
    const removed = hex(crypto.keyPair());
    await revokeKey(removed, a);
    const second = (await personKeyNamedHere(ada.id, a))!;
    expect(second.xwing).not.toBe(first.xwing);
    // Made without the key removed, under the identity's signature: read only as signed.
    expect(second.without).toEqual([removed]);
    expect(readPersonKeyStatement({ ...second, without: undefined })).toBeNull();
    expect(readPersonKeyStatement({ ...second, without: [hex(crypto.keyPair())] })).toBeNull();
    expect(second.n).toBeGreaterThan(first.n);
    expect(personKeyOf(resolve(ada.events, ada.id), [first, second])).toEqual(second);
    expect((await personKeysHere(a)).map(hex)).toEqual([second.xwing, first.xwing]);
    // Another device of hers takes the new one, sealed to it; one it had before is kept there too.
    const phone = await xwingKeys(b);
    expect(await takePersonKey(sealPersonKey(was, hex(phone)), phone, first.xwing, b)).toBe(true);
    expect(await takePersonKey(sealPersonKey((await personKeyHere(a))!, hex(phone)), phone, second.xwing, b)).toBe(true);
    expect((await personKeysHere(b)).map(hex)).toEqual([second.xwing, first.xwing]);
    // With no device left: what a workspace has of her key sealed to her backup key's half opens with it, and is kept
    // as a key of before; anything else is not.
    const c = home();
    const backup = xwingMake();
    const sealed = sealPersonKey(was, hex(backup));
    expect(await recoverPersonKey(sealed, personKeyFor(first.xwing, hex(backup)), backup, c)).toBe(true);
    expect(await personKeyHere(c)).toBeNull();
    expect((await personKeysHere(c)).map(hex)).toEqual([first.xwing]);
    expect(await recoverPersonKey(sealed, personKeyFor(second.xwing, hex(backup)), backup, home())).toBe(false);
    expect(await recoverPersonKey(sealed, personKeyFor(first.xwing, hex(backup)), xwingMake(), home())).toBe(false);
    // The half a recovery was made with is kept beside her keys, and read back as the same key: a workspace whose
    // records come later, or after a restart, opens with it still (the owner, 2026-12-26: no half hour's window).
    const d = home();
    expect(await backupHalvesHere(d)).toEqual([]);
    await keepBackupHalf(backup, d);
    await keepBackupHalf(backup, d);
    const [kept, ...more] = await backupHalvesHere(d);
    expect(more).toEqual([]);
    expect(hex(kept!)).toBe(hex(backup));
    expect(await recoverPersonKey(sealed, personKeyFor(first.xwing, hex(backup)), kept!, d)).toBe(true);
  });

  it('is owed anew where it leaves in a key known revoked, and named before it is kept as the person’s (the fifth review)', async () => {
    const a = home();
    const ada = await createPerson('Ada', a);
    const state = resolve(ada.events, ada.id);
    const first = (await ownPersonKeyNamed(ada, state, null, a))!;
    // A key a workspace knows revoked that the statement leaves in (revoked while another device held the identity, or
    // a removal stopped before its key was named): a key is owed, and made at the next naming, without it.
    const seen = hex(crypto.keyPair());
    expect(await noteRevokedSeen([{ key: seen }], revokedFile(a))).toBe(true);
    expect(await noteRevokedSeen([{ key: seen }], revokedFile(a))).toBe(false);
    const second = (await ownPersonKeyNamed(ada, state, first, a))!;
    expect(second.xwing).not.toBe(first.xwing);
    expect(second.without).toEqual([seen]);
    expect((await personKeysHere(a)).map(hex)).toEqual([second.xwing, first.xwing]);
    expect(await ownPersonKeyNamed(ada, state, second, a)).toEqual(second);
    // Two workspaces starting together with a key owed (the sixth review): one key is made, named once, and it is
    // the one this device has; each naming took its turn, the second finding the first's statement kept.
    await noteRevokedSeen([{ key: hex(crypto.keyPair()) }], revokedFile(a));
    const [x, y] = await Promise.all([ownPersonKeyNamed(ada, state, second, a), ownPersonKeyNamed(ada, state, second, a)]);
    expect(y).toEqual(x);
    expect(x!.xwing).not.toBe(second.xwing);
    expect(await personKeyNamedHere(ada.id, a)).toEqual(x);
    expect(hex((await personKeyHere(a))!)).toBe(x!.xwing);
    // A statement that names a key this device made to be named, and had not yet kept as the person's (stopped between
    // the two): found among those offered, and kept.
    const b = home();
    const bo = await createPerson('Bo', b);
    const offered = await offerPersonKey(null, b);
    const named = namePersonKey(bo, offered.offer!);
    expect(await personKeyHere(b)).toBeNull();
    expect(await ownPersonKeyNamed(bo, resolve(bo.events, bo.id), named, b)).toEqual(named);
    expect(hex((await personKeyHere(b))!)).toBe(offered.offer);
  });

  it('names no key in a workspace that knows revoked a key it leaves in, and is sealed to no key it is made without', async () => {
    const ada = await createPerson('Ada', home());
    const a = await start(repo(), { person: ada });
    const id = a.host.peers!.node.identity;
    const me = hex(await a.host.peers!.node.signingKeyNow());
    await until(async () => (await id.personKeySaid(ada.id)) !== null, 20_000, 'Ada’s key named in the workspace');
    const records = await id.records();
    const who = (list: typeof records) => whoOf(list, identitiesOf(list));
    const named = who(records).personKeys.get(ada.id)!;
    expect(await id.passPersonKey(ada.id, named.xwing, () => 'c2VhbGVk')).toBe(0);
    // The same records with her own device's key revoked by her identity, the statement as it was: it names no key
    // (the device removed may have it), the key is owed, and the workspace's secret goes to each device's own key.
    const revoked = signRecord({ kind: 'revoke-key', workspace: records[0]!.workspace, subject: me, person: ada.id, personKey: hex(ada), proof: sign(revokeKeyMessage(me), identityKeyOf(ada), 'identity') }, crypto.keyPair());
    const after = who([...records, revoked]);
    expect(after.personKeys.has(ada.id)).toBe(false);
    expect(after.personKeyOwes.get(ada.id)).toEqual([me]);
    // A statement made without it names her key again.
    const anew = namePersonKey(ada, hex(xwingMake()), named.n, [me]);
    const said = signRecord({ kind: 'person-key', workspace: records[0]!.workspace, subject: ada.id, person: ada.id, personKey: anew.personKey, proof: anew.proof, xwing: anew.xwing, n: anew.n, without: anew.without }, crypto.keyPair());
    expect(readRecord(JSON.parse(JSON.stringify(said)))?.without).toEqual([me]);
    expect(readRecord({ ...said, without: undefined })).toBeNull();
    const then = who([...records, revoked, said]);
    expect(then.personKeys.get(ada.id)?.xwing).toBe(anew.xwing);
    expect(then.personKeyOwes.has(ada.id)).toBe(false);
    // A key of hers still hers that the statement is made without (a server keeping her identity lists its own device
    // so: decision 3) is sealed to by its own key, by this one signed fact, and never her own key.
    expect(sealedByOwn(who(records), me)).toBe(false);
    const apart = namePersonKey(ada, hex(xwingMake()), named.n, [me]);
    const saidApart = signRecord({ kind: 'person-key', workspace: records[0]!.workspace, subject: ada.id, person: ada.id, personKey: apart.personKey, proof: apart.proof, xwing: apart.xwing, n: apart.n, without: apart.without }, crypto.keyPair());
    const w = who([...records, saidApart]);
    expect(w.personOf.get(me)?.key).toBe(ada.id);
    expect(w.personKeys.get(ada.id)?.xwing).toBe(apart.xwing);
    expect(sealedByOwn(w, me)).toBe(true);
  });

  it('keeps the revocations a workspace showed with their proofs, for a server to be shown, and the key of before first', async () => {
    const a = home();
    const ada = await createPerson('Ada', a);
    const gone = hex(crypto.keyPair());
    const proof = sign(revokeKeyMessage(gone), identityKeyOf(ada), 'identity');
    // Seen plain first (as kept before the proofs were), then with its proof: kept with it, and offered so.
    expect(await noteRevokedSeen([{ key: gone }], revokedFile(a))).toBe(true);
    expect((await offerPersonKey(ada.id, a)).revoked).toBeUndefined();
    expect(await noteRevokedSeen([{ key: gone, proof, by: hex(ada) }], revokedFile(a))).toBe(true);
    expect(await noteRevokedSeen([{ key: gone, proof, by: hex(ada) }], revokedFile(a))).toBe(false);
    expect((await offerPersonKey(ada.id, a)).revoked).toEqual([{ key: gone, proof, by: hex(ada) }]);
    expect(personKeyForAccount(ada, undefined, await offerPersonKey(ada.id, a))?.without).toEqual([gone]);
    // The server's own device for her: every statement it names is made without it, one named before that left it in
    // replaced by the key offered.
    const serverDevice = hex(crypto.keyPair());
    const first = personKeyForAccount(ada, undefined, { offer: hex(xwingMake()) })!;
    const offer = hex(xwingMake());
    const second = personKeyForAccount(ada, first, { offer }, [serverDevice])!;
    expect(second).toMatchObject({ xwing: offer, without: [serverDevice] });
    expect(personKeyForAccount(ada, second, { offer: hex(xwingMake()) }, [serverDevice])).toEqual(second);
  });

  it('travels as records that are read only as signed', async () => {
    const ada = await createPerson('Ada', home());
    const device = crypto.keyPair();
    const s = namePersonKey(ada, hex(xwingMake()));
    const said = signRecord({ kind: 'person-key', workspace: 'w', subject: ada.id, person: ada.id, personKey: s.personKey, proof: s.proof, xwing: s.xwing, n: s.n }, device);
    expect(readRecord(JSON.parse(JSON.stringify(said)))?.kind).toBe('person-key');
    expect(readRecord({ ...said, xwing: hex(xwingMake()) })).toBeNull();
    const sealed = signRecord({ kind: 'person-key-for', workspace: 'w', subject: hex(crypto.keyPair()), person: ada.id, of: 'ab'.repeat(32), sealed: 'c2VhbGVk', n: 1 }, device);
    expect(readRecord(JSON.parse(JSON.stringify(sealed)))?.kind).toBe('person-key-for');
    expect(readRecord({ ...sealed, sealed: 'b3RoZXI' })).toBeNull();
  });

  it('reaches a second device of the person’s, which holds no identity, through the workspace’s records', async () => {
    const ada = await createPerson('Ada', home());
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    // Ada's phone, added as the app adds a device: vouched for by the holder, its X-Wing key named in the same act.
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    const fileB = deviceFileFor(dirB);
    const asked = await requestKey(fileB);
    await keepVouched(JSON.parse(JSON.stringify(vouchFor(ada, hex(asked.key), 'Ada’s phone', { box: asked.box }))) as unknown, asked, fileB);
    expect(await keepXwingAnswered(nameXwing(ada, hex(asked.key), asked.xwing!.xwing, asked.xwing!.proof), asked, fileB)).toBe(true);
    const phone = (await readPerson(fileB))!;
    expect(phone.secretKey).toBeNull();
    signingKeys.set(dirB, (await signingKey(signingFile(fileB))) as never);
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: phone, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: phone });
    const named = (await personKeyNamedHere(ada.id, deviceFileFor(dirA)))!;
    expect(named).not.toBeNull();
    await until(async () => (await personKeyHere(fileB).catch(() => null)) !== null, 30_000, 'the phone to have Ada’s key');
    expect(hex((await personKeyHere(fileB))!)).toBe(named.xwing);
    expect(await personKeyNamedHere(ada.id, fileB)).toEqual(named);
    // Sealed once to each device, and nothing written again while nothing changes.
    const sealedIn = async (h: typeof a) => (await h.host.peers!.node.identity.records()).filter((r) => r.kind === 'person-key-for').map((r) => r.subject).sort();
    await until(async () => (await sealedIn(a)).length === 2 && (await sealedIn(b)).length === 2, 20_000, 'the key sealed to both devices, on both');
    const said = async (h: typeof a) => (await h.host.peers!.node.identity.records()).filter((r) => r.kind === 'person-key' || r.kind === 'person-key-for').map((r) => r.sig).sort();
    const before = await said(a);
    await new Promise((r) => setTimeout(r, 2000));
    expect(await said(a)).toEqual(before);
    expect(await said(b)).toEqual(before);
    expect(before).toHaveLength(3);
  });
});
