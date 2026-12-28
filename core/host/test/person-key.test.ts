// A person's own sealing key (1041, step 1): named by their identity, counted by which of its keys named it, said in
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

describe('a person’s own sealing key (1041)', () => {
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

  it('stays as a device is removed (1058); one a Kuraa from before made anew is followed, the one before kept; a recovery opens it with the backup key’s half', async () => {
    const [a, b] = [home(), home()];
    const ada = await createPerson('Ada', a);
    const state = resolve(ada.events, ada.id);
    const first = (await ownPersonKeyNamed(ada, state, null, a))!;
    const was = (await personKeyHere(a))!;
    // Removing a device of hers (person.ts, revokeKey): her key stays, and nothing is named again.
    const removed = hex(crypto.keyPair());
    await revokeKey(removed, a);
    expect(await personKeyNamedHere(ada.id, a)).toEqual(first);
    expect(await ownPersonKeyNamed(ada, state, first, a)).toEqual(first);
    expect((await personKeysHere(a)).map(hex)).toEqual([first.xwing]);
    // A Kuraa from before made one anew at a removal, naming it without the key removed: read only as signed, and the
    // one to go by.
    const made = xwingMake();
    const second = namePersonKey(ada, hex(made), first.n, [removed]);
    expect(second.without).toEqual([removed]);
    expect(readPersonKeyStatement({ ...second, without: undefined })).toBeNull();
    expect(readPersonKeyStatement({ ...second, without: [hex(crypto.keyPair())] })).toBeNull();
    expect(second.n).toBeGreaterThan(first.n);
    expect(personKeyOf(state, [first, second])).toEqual(second);
    // Another device of hers takes the new one, sealed to it; the one it had before is kept there too, and opens
    // what was sealed to it.
    const phone = await xwingKeys(b);
    expect(await takePersonKey(sealPersonKey(was, hex(phone)), phone, first.xwing, b)).toBe(true);
    expect(await takePersonKey(sealPersonKey(made, hex(phone)), phone, second.xwing, b)).toBe(true);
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

  it('is named once by two namings at once; a recovery names the key the device has, and makes one only where it has none', async () => {
    // Two workspaces starting together with none named (the sixth review): one key is made, named once, and it is
    // the one this device has; each naming took its turn, the second finding the first's statement kept.
    const a = home();
    const ada = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    const state = resolve(ada.events, ada.id);
    const [x, y] = await Promise.all([ownPersonKeyNamed(ada, state, null, a), ownPersonKeyNamed(ada, state, null, a)]);
    expect(y).toEqual(x);
    expect(await personKeyNamedHere(ada.id, a)).toEqual(x);
    expect(hex((await personKeyHere(a))!)).toBe(x!.xwing);
    // Recovered on this device, which has her key: the statement of before counts no more, and the same key is named
    // again under the identity's key now (1058: no new one, so nothing has to reach her other devices again).
    const recovered = await recoverPerson(line, [], a, [], ada.events);
    const after = resolve(recovered.events, recovered.id);
    expect(personKeyOf(after, [x!])).toBeNull();
    const again = (await ownPersonKeyNamed(recovered, after, x, a))!;
    expect(again.xwing).toBe(x!.xwing);
    expect(again.personKey).toBe(hex(recovered));
    expect(again.n).toBeGreaterThan(x!.n);
    expect(personKeyOf(after, [x!, again])).toEqual(again);
    expect((await personKeysHere(a)).map(hex)).toEqual([x!.xwing]);
    // On a device that has none of her keys (recovered with nothing left), one is made: the one of before comes
    // later, with her workspaces' records, and is kept beside it.
    const c = home();
    const fresh = (await ownPersonKeyNamed(recovered, after, x, c))!;
    expect(fresh.xwing).not.toBe(x!.xwing);
    expect(hex((await personKeyHere(c))!)).toBe(fresh.xwing);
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

  it('names her key in a workspace whichever of her devices was removed since (1058), and is sealed to no key it is made without', async () => {
    const ada = await createPerson('Ada', home());
    const a = await start(repo(), { person: ada });
    const id = a.host.peers!.node.identity;
    const me = hex(await a.host.peers!.node.signingKeyNow());
    await until(async () => (await id.personKeySaid(ada.id)) !== null, 20_000, 'Ada’s key named in the workspace');
    const records = await id.records();
    const who = (list: typeof records) => whoOf(list, identitiesOf(list));
    const named = who(records).personKeys.get(ada.id)!;
    expect(await id.passPersonKey(ada.id, named.xwing, () => 'c2VhbGVk')).toBe(0);
    // The same records with a device's key of hers revoked by her identity, the statement as it was: it names her key
    // still.
    const revoked = signRecord({ kind: 'revoke-key', workspace: records[0]!.workspace, subject: me, person: ada.id, personKey: hex(ada), proof: sign(revokeKeyMessage(me), identityKeyOf(ada), 'identity') }, crypto.keyPair());
    const after = who([...records, revoked]);
    expect(after.personKeys.get(ada.id)?.xwing).toBe(named.xwing);
    // A later statement, as a Kuraa from before made one without the key removed, is the one to go by.
    const anew = namePersonKey(ada, hex(xwingMake()), named.n, [me]);
    const said = signRecord({ kind: 'person-key', workspace: records[0]!.workspace, subject: ada.id, person: ada.id, personKey: anew.personKey, proof: anew.proof, xwing: anew.xwing, n: anew.n, without: anew.without }, crypto.keyPair());
    expect(readRecord(JSON.parse(JSON.stringify(said)))?.without).toEqual([me]);
    expect(readRecord({ ...said, without: undefined })).toBeNull();
    const then = who([...records, revoked, said]);
    expect(then.personKeys.get(ada.id)?.xwing).toBe(anew.xwing);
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

  it('is named by a server keeping the identity without the server’s own device, and never anew for a device removed', async () => {
    const a = home();
    const ada = await createPerson('Ada', a);
    // What a device says as it signs in: the statement it has and a key offered, nothing of the keys revoked.
    await revokeKey(hex(crypto.keyPair()), a);
    expect(Object.keys(await offerPersonKey(ada.id, a))).toEqual(['offer']);
    // The server's own device for her: every statement it names is made without it, one named before that left it in
    // replaced by the key offered.
    const serverDevice = hex(crypto.keyPair());
    const first = personKeyForAccount(ada, undefined, { offer: hex(xwingMake()) })!;
    expect(first.without).toBeUndefined();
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
