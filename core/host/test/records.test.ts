// Membership as signed records, taken from every member, and commits signed for
// attribution (docs/decisions/0031-signed-membership.md, 0038-equal-peers.md).
import { describe, expect, it } from 'vitest';
import { signedList } from '@kuraa-writer/kernel/signed';
import fc from 'fast-check';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { RecordStore } from '../src/peers/recordStore.js';
import { decodeLink, secretHashOf, type InviteLink } from '../src/peers/invite.js';
import { bindingDeviceMessage, bindingMessage, checkpointMessage, judge, keyNameMessage, readRecord, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, xwingKeyMessage, type MemberRecord, type Standing } from '../src/peers/records.js';
import { nameXwing, readXwingStatement, xwingWord } from '../src/peers/xwingNamed.js';
import { cutKeysOf, identitiesOf, whoOf } from '../src/peers/who.js';
import { xwingMake } from '../src/signerCore.js';
import { keepPersonKey, namePersonKey } from '../src/peers/personKey.js';
import { xwingKeys } from '../src/boxKey.js';
import { lockboxFor } from '../src/peers/spaceKeys.js';
import { backupXwingFile, backupXwingHere, nameBackupXwing, readBackupXwing } from '../src/peers/backupXwing.js';
import { backupNamed } from '../src/peers/backupKey.js';
import { backupsOfLine, createPerson, nameBackupXwingWith, personInfo, readPerson, readRecoveryLine, recoverPerson, recoveryLine, recoverySaved, recoveryState, renamePerson } from '../src/peers/person.js';
import { eventHash, identityId, incept, move, moveText, readEvent, rotate, type KeyEvent } from '../src/peers/kel.js';
import { adoptLog, moveOffer } from '../src/peers/holder.js';
import { vouchedDevice } from './vouchedDevice.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { keyFromSecret } from '../src/base/keys.js';
import { makeOp } from '../src/peers/policyOps.js';
import { checkpointId } from '../src/peers/checkpoints.js';
import { commitSigned, commitSigner, splitSignature, sshPublicKey, writeAllowedSigners } from '../src/signing.js';
import { Git } from '../src/git.js';
import { repositoryAt } from '../src/repositoryAt.js';
import type { Repository } from '../src/repository.js';

const WS = 'ab'.repeat(16);
const ada = crypto.keyPair();
const bo = crypto.keyPair();
const cy = crypto.keyPair();
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
/** A device's box key, which its person's statement names (0702): a statement, which alone makes a key a device. */
const BOX = 'cd'.repeat(32);

const standing = (over: Partial<Standing> = {}): Standing => ({
  workspace: WS, self: hex(ada), members: new Set([hex(bo), hex(cy)]), removed: new Set(), managers: null, ...over,
});

describe('signed records', () => {
  it('are refused with a name or workspace that holds their signed text’s separator, which could be read two ways (0361)', () => {
    const at = Date.now();
    // Signed as a device would have signed it by joining the fields by hand.
    const text = (name: string, workspace = WS) => ['kuraa-record', 1, 'ack', workspace, 'ee'.repeat(32), name, hex(bo), at, '', '', '', 'policyHeads', signedList([])].join('\0');
    const made = (name: string, workspace = WS) => ({ v: 1, kind: 'ack', workspace, subject: 'ee'.repeat(32), name, policyHeads: [], by: hex(bo), at, sig: sign(Buffer.from(text(name, workspace)), bo, 'device') });
    expect(readRecord(made('Desk'))).not.toBeNull();
    expect(readRecord(made(`Desk\0${hex(cy)}`))).toBeNull();
    expect(readRecord(made('Desk', `${WS}\0x`))).toBeNull();
    // Nor made: what is signed is never a text that could be read two ways.
    expect(() => signRecord({ kind: 'ack', workspace: WS, subject: 'ee'.repeat(32), policyHeads: [], name: 'a\0b' }, bo)).toThrow('NUL');
  });

  it('are taken only as signed, for this workspace; those not signed in themselves, only from a device in it', () => {
    const r = signRecord({ kind: 'ack', workspace: WS, subject: 'ee'.repeat(32), policyHeads: [] }, bo);
    expect(readRecord(JSON.parse(JSON.stringify(r)))).toEqual(r);
    // Changed after signing: not a record.
    expect(readRecord({ ...r, subject: 'ff'.repeat(32) })).toBeNull();
    expect(judge(r, standing())).toBe('take');
    // Another workspace's, or from a device out: refused. From a device not known to be in yet: later.
    expect(judge(signRecord({ kind: 'ack', workspace: 'cd'.repeat(16), subject: 'ee'.repeat(32), policyHeads: [] }, bo), standing())).toBe('refuse');
    expect(judge(r, standing({ removed: new Set([hex(bo)]) }))).toBe('refuse');
    expect(judge(r, standing({ members: new Set() }))).toBe('wait');
    // Signed in itself (0072): a device's key, a person's word, the policy; taken from a device not known yet, which is how it comes to be known.
    const signs = signRecord({ kind: 'signs', workspace: WS, subject: hex(cy), proof: sign(signsMessage(hex(bo)), cy, 'device') }, bo);
    expect(judge(signs, standing({ members: new Set() }))).toBe('take');
  });

  it('revoking a key are taken from its own person’s device, and from an admin’s (0708)', () => {
    const r = signRecord({ kind: 'revoke-key', workspace: WS, subject: 'ee'.repeat(32), person: 'p1', personKey: 'ff'.repeat(32), proof: '00'.repeat(64) }, bo);
    // Bo's device is the person's own: taken.
    expect(judge(r, standing({ managers: new Set(), persons: new Map([[hex(bo), 'p1']]) }))).toBe('take');
    // Someone else's, not an admin's: waits.
    expect(judge(r, standing({ managers: new Set(), persons: new Map([[hex(bo), 'p2']]) }))).toBe('wait');
    // An admin's: taken, where the person may have no device in to say it.
    expect(judge(r, standing({ managers: new Set([hex(bo)]), persons: new Map([[hex(bo), 'p2']]) }))).toBe('take');
  });

  it('making an invite link are taken from a device of someone who may make one; checkpoints, of someone who could own the workspace (0974)', () => {
    const link = signRecord({ kind: 'link', workspace: WS, subject: '12'.repeat(8), topic: 'ee'.repeat(32) }, bo);
    const persons = new Map([[hex(bo), 'p1']]);
    expect(judge(link, standing({ managers: new Set(), persons, linkMakers: new Set() }))).toBe('wait');
    expect(judge(link, standing({ managers: new Set(), persons, linkMakers: new Set([hex(bo)]) }))).toBe('take');
    // With no policy yet, anyone's (0038).
    expect(judge(link, standing({ persons }))).toBe('take');
    const placed = [`p:${'ee'.repeat(32)}`];
    const state = 'ab'.repeat(32);
    const id = checkpointId(null, placed, state);
    const signing = crypto.keyPair();
    const checkpoint = signRecord({ kind: 'checkpoint', workspace: WS, subject: id, placed, state, signer: hex(signing), proof: sign(checkpointMessage(WS, id), signing, 'device') }, bo);
    // One from before the log began again (1013), saying no state: taken from no one.
    expect(judge(signRecord({ kind: 'checkpoint', workspace: WS, subject: id, placed }, bo), standing({ managers: new Set(), persons, owners: new Set(['p1']) }))).toBe('refuse');
    expect(judge(checkpoint, standing({ managers: new Set(), persons, owners: new Set(['p0']) }))).toBe('wait');
    expect(judge(checkpoint, standing({ managers: new Set(), persons, owners: new Set(['p1']) }))).toBe('take');
    expect(judge(checkpoint, standing({ managers: new Set(), once: persons, owners: new Set(['p1']) }))).toBe('take');
  });

  it('saying where the workspace went on are taken from someone who left by themselves, not from one taken out (0702, M15)', () => {
    const founded = signRecord({ kind: 'founded', workspace: WS, subject: 'ee'.repeat(32), person: hex(cy), signer: hex(bo), places: [], proof: '00'.repeat(64) }, bo);
    expect(judge(founded, standing({ removed: new Set([hex(bo)]) }))).toBe('refuse');
    expect(judge(founded, standing({ removed: new Set([hex(bo)]), left: new Set([hex(bo)]) }))).toBe('take');
  });

});

describe('records a device makes about itself', () => {
  it('signing keys: a device says which it signs with, with that key’s word; a person vouches for theirs, and revokes them', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const boKey = crypto.keyPair(); // the key Bo signs with on Bo's device
    const boIdentity = identity();
    const mallory = crypto.keyPair();
    const signs = signRecord({ kind: 'signs', workspace: ws.id, subject: hex(boKey), proof: sign(signsMessage(hex(bo)), boKey, 'device') }, bo);
    // A device cannot claim a key it does not hold: the key's own signature is missing.
    expect(readRecord(signRecord({ kind: 'signs', workspace: ws.id, subject: hex(boKey), proof: sign(signsMessage(hex(bo)), mallory, 'device') }, bo))).toBeNull();
    // Nor can anyone bind another's device to a key of their own making (1039: a binding that names its device, which
    // another carries, holds the device's own word too): by the key's word alone, Bo's device was no one's from then on.
    const n = Date.now();
    const forged = { kind: 'signs' as const, workspace: ws.id, subject: hex(mallory), device: hex(bo), n, proof: sign(bindingMessage(hex(bo), undefined, undefined, n), mallory, 'device') };
    expect(readRecord(signRecord(forged, mallory))).toBeNull();
    expect(readRecord(signRecord({ ...forged, deviceProof: sign(bindingDeviceMessage(hex(bo), hex(mallory), n), mallory, 'device') }, mallory))).toBeNull();
    const carried = { ...forged, subject: hex(boKey), proof: sign(bindingMessage(hex(bo), undefined, undefined, n), boKey, 'device'), deviceProof: sign(bindingDeviceMessage(hex(bo), hex(boKey), n), bo, 'device') };
    expect(readRecord(signRecord(carried, mallory))).not.toBeNull();
    const vouch = vouchFor(ws.id, boKey, boIdentity, 'Bo');
    // No one vouches for a key in another's name, nor claims another's key: both the identity and the key sign.
    expect(readRecord({ ...vouch, proof: sign(vouchMessage(hex(boKey), boIdentity.id, 'Bo'), mallory, 'identity') })).toBeNull();
    expect(readRecord({ ...vouch, keyProof: undefined })).toBeNull();
    // Signed by a key that is not the identity's: on record, but it counts for nothing.
    const imposter = vouchFor(ws.id, boKey, { ...boIdentity, key: mallory }, 'Mallory');
    await id.takeRecords([...eventRecords(ws.id, boIdentity), signs, imposter]);
    expect(await id.personOf(hex(bo))).toBeNull();
    // Records from before identities had logs (no key named) are not records.
    expect(readRecord(signRecord({ kind: 'vouch', workspace: ws.id, subject: hex(boKey), person: hex(boIdentity.key), name: 'Bo', proof: sign(vouchMessage(hex(boKey), hex(boIdentity.key), 'Bo'), boIdentity.key, 'identity'), keyProof: sign(vouchMessage(hex(boKey), hex(boIdentity.key), 'Bo'), boKey, 'device') }, bo))).toBeNull();
    await id.takeRecords([vouch]);
    expect(await id.signingKeyOf(hex(bo))).toBe(hex(boKey));
    expect(await id.personOf(hex(bo))).toEqual({ key: boIdentity.id, name: 'Bo' });
    expect(await id.personOf(hex(boKey))).toEqual({ key: boIdentity.id, name: 'Bo' });
    expect(await id.people()).toEqual([{ key: boIdentity.id, name: 'Bo', keys: [hex(boKey)], devices: [hex(bo)] }]);
    // A later name, from the same identity: the latest counts.
    await id.takeRecords([vouchFor(ws.id, boKey, boIdentity, 'Bo B.', vouch.at + 1)]);
    expect((await id.personOf(hex(bo)))?.name).toBe('Bo B.');
    // Bo's computer is lost: his identity revokes its key. From when this device takes that, the key is no one's.
    const revoke = revokeFor(ws.id, boKey, boIdentity);
    // Only Bo's identity revokes Bo's keys.
    expect(readRecord({ ...revoke, proof: sign(revokeKeyMessage(hex(boKey)), mallory, 'identity') })).toBeNull();
    await id.takeRecords([revoke]);
    expect(await id.personOf(hex(boKey))).toBeNull();
    expect(await id.personOf(hex(bo))).toBeNull();
    expect(await id.people()).toEqual([]);
  });

  it('a browser’s key named by its identity in its vouch, for every device to read (0550)', async () => {
    const { id } = repo();
    const ws = await id.found();
    const browser = crypto.keyPair();
    const server = crypto.keyPair();
    const boIdentity = identity();
    const mallory = crypto.keyPair();
    const named = (signer: { publicKey: Buffer; secretKey: Buffer }, o: { keyName?: string; server?: string; keyNameProof?: string } = {}) => {
      const v = vouchFor(ws.id, browser, boIdentity, 'Bo', undefined, null);
      const { sig: _sig, by: _by, v: _v, ...body } = v;
      return signRecord({ ...body, keyName: 'Safari, on example.org', server: hex(server), keyNameProof: sign(keyNameMessage(hex(browser), boIdentity.id, 'Safari, on example.org', hex(server)), signer, 'identity'), ...o }, bo);
    };
    expect(readRecord(named(boIdentity.key))).not.toBeNull();
    // Only the identity says what its key is; a name needs its proof, and a server device its name.
    expect(readRecord(named(mallory))).toBeNull();
    expect(readRecord(named(boIdentity.key, { keyNameProof: undefined }))).toBeNull();
    expect(readRecord(named(boIdentity.key, { keyName: undefined, keyNameProof: undefined }))).toBeNull();
    // Said as approved before it was signed: named afterwards by the identity, from the vouch as it was.
    await id.takeRecords([...eventRecords(ws.id, boIdentity), vouchFor(ws.id, browser, boIdentity, 'Bo', undefined, null)]);
    expect((await id.keysOf(boIdentity.id)).keys).toEqual([{ key: hex(browser), devices: [], stated: false, said: null, box: null }]);
    const proof = sign(keyNameMessage(hex(browser), boIdentity.id, 'Firefox, on example.org', hex(server)), boIdentity.key, 'identity');
    // A vouch naming no box key: named by the key name's own proof, as before (0713: a statement only where it names one).
    const naming = { statement: () => { throw new Error('no statement for a vouch naming no box key'); }, keyNameProof: () => proof };
    expect(await id.nameKey(boIdentity.id, hex(boIdentity.key), hex(browser), 'Firefox, on example.org', hex(server), naming)).toBe(true);
    expect((await id.keysOf(boIdentity.id)).keys).toEqual([{ key: hex(browser), devices: [], stated: false, said: { name: 'Firefox, on example.org', server: hex(server) }, box: null }]);
    // Said once; and not for a key no vouch here is for.
    expect(await id.nameKey(boIdentity.id, hex(boIdentity.key), hex(browser), 'Firefox, on example.org', hex(server), naming)).toBe(false);
    expect(await id.nameKey(boIdentity.id, hex(boIdentity.key), hex(mallory), 'Firefox, on example.org', hex(server), naming)).toBe(false);
  });

  it('a key whose holder vouched for it in two names is the one’s whose claim is first by key, on every device (1013)', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const key = crypto.keyPair();
    const one = identity();
    const two = identity();
    await id.takeRecords([...eventRecords(ws.id, one), ...eventRecords(ws.id, two), vouchFor(ws.id, key, one, 'One')]);
    expect((await id.personOf(hex(key)))?.name).toBe('One');
    await id.takeRecords([vouchFor(ws.id, key, two, 'Two')]);
    expect((await id.personOf(hex(key)))?.name).toBe(one.id < two.id ? 'One' : 'Two');
  });

  it('a key that signed a server’s join is no person’s, whatever vouches for it (0112)', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const serverKey = crypto.keyPair();
    // Its join as a server, as the server signs it (whether it counts is the policy's to say).
    const join = makeOp(ws.id, { t: 'join', group: 'workspace', role: 'server', link: '0123456789abcdef', once: true, granter: hex(ada), grant: 'cd'.repeat(64), expires: 0, issuer: 'ee'.repeat(32) }, [], serverKey);
    await id.takeRecords([signRecord({ kind: 'policy', workspace: ws.id, subject: join.id, op: join.op, parents: join.parents, signer: join.signer, proof: join.proof }, bo)]);
    // An identity of the server's own making vouches for its key: still no one's.
    const made = identity();
    await id.takeRecords([...eventRecords(ws.id, made), vouchFor(ws.id, serverKey, made, 'Ana')]);
    expect(await id.personOf(hex(serverKey))).toBeNull();
    // A key that signed no such join, vouched for in the same way: that identity's.
    const other = crypto.keyPair();
    await id.takeRecords([vouchFor(ws.id, other, made, 'Ana')]);
    expect((await id.personOf(hex(other)))?.name).toBe('Ana');
  });

  it('an identity recovered: its old key’s word counts only for the keys the recovery kept, on every device alike', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const bo1 = identity();
    const laptop = crypto.keyPair();
    const desk = crypto.keyPair();
    const thief = crypto.keyPair();
    // Bo's device signs with the laptop's key: what it says of Bo's keys (revocations) is Bo's (0071).
    await id.takeRecords([...eventRecords(ws.id, bo1), signsWith(ws.id, laptop), vouchFor(ws.id, laptop, bo1, 'Bo'), vouchFor(ws.id, desk, bo1, 'Bo')]);
    expect((await id.people())[0]!.keys.sort()).toEqual([hex(laptop), hex(desk)].sort());
    // Bo's identity key is stolen: the thief vouches for a key of their own, and renames him, dated far ahead.
    await id.takeRecords([vouchFor(ws.id, thief, bo1, 'Bo'), vouchFor(ws.id, laptop, bo1, 'Not Bo', Date.now() + 1e9)]);
    expect(await id.personOf(hex(thief))).toEqual({ key: bo1.id, name: 'Bo' });
    // Bo recovers it with his recovery key, keeping his laptop's key and his desk's.
    const next = crypto.keyPair();
    const rot = rotate(bo1.events, bo1.recovery, next, [hex(laptop), hex(desk)]);
    const bo2 = { id: bo1.id, key: bo1.recovery, recovery: next, events: [...bo1.events, rot] };
    // The thief cannot recover it: the recovery key is not theirs.
    expect(() => rotate(bo1.events, thief, crypto.keyPair(), [hex(thief)])).toThrow('not the recovery key');
    await id.takeRecords([...eventRecords(ws.id, bo2), vouchFor(ws.id, laptop, bo2, 'Bo')]);
    // The thief's key is no one's; Bo's keys stay his, and his own name (said with his key now) wins over the thief's.
    expect(await id.personOf(hex(thief))).toBeNull();
    expect(await id.personOf(hex(laptop))).toEqual({ key: bo1.id, name: 'Bo' });
    expect(await id.personOf(hex(desk))).toEqual({ key: bo1.id, name: 'Bo' });
    // What the old key says from now on counts for nothing it did not keep.
    const later = crypto.keyPair();
    await id.takeRecords([vouchFor(ws.id, later, bo1, 'Bo'), revokeFor(ws.id, desk, bo1)]);
    expect(await id.personOf(hex(later))).toBeNull();
    expect(await id.personOf(hex(desk))).toEqual({ key: bo1.id, name: 'Bo' });
    // His key now revokes, as before.
    await id.takeRecords([revokeFor(ws.id, desk, bo2)]);
    expect(await id.personOf(hex(desk))).toBeNull();
  });

  it('an identity: made, kept, vouching for a computer’s key', async () => {
    const one = join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');
    const made = await createPerson('Ada Lovelace', one);
    await expect(createPerson('Ada again', one)).rejects.toThrow('already');
    const kept = (await readPerson(one))!;
    expect(kept.publicKey.equals(made.publicKey)).toBe(true);
    expect(kept.id).toBe(made.id);
    expect(kept.name).toBe('Ada Lovelace');
    const { id } = repo();
    await id.found();
    const key = crypto.keyPair();
    await id.signsWith(key);
    await id.vouch(made, key, { box: BOX });
    await id.vouch(made, key, { box: BOX });
    const me = hex(await id.deviceKey());
    expect(await id.personOf(me)).toEqual({ key: made.id, name: 'Ada Lovelace' });
    expect((await id.records()).filter((r) => r.kind === 'vouch')).toHaveLength(1);
    expect((await id.records()).filter((r) => r.kind === 'key-event')).toHaveLength(1);
  });

  it('a device’s X-Wing key named by its identity, with the device’s own word for it, and only so (0755)', async () => {
    const made = await createPerson('Ada', join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json'));
    const { id } = repo();
    await id.found();
    const key = crypto.keyPair();
    await id.signsWith(key);
    await id.vouch(made, key, { box: BOX });
    const k = hex(key);
    const xwing = xwingMake().publicKey.toString('hex');
    const named = nameXwing(made, k, xwing, xwingWord(key, xwing));
    expect(readXwingStatement(named)).toEqual(named);
    await id.xwingNamed(named);
    await id.xwingNamed(named);
    const records = await id.records();
    const said = records.filter((r) => r.kind === 'xwing');
    expect(said).toHaveLength(1);
    expect(readRecord(said[0])).not.toBeNull();
    expect(whoOf(records, identitiesOf(records)).xwings.get(k)).toBe(xwing);
    expect(await id.xwingSaid(k, xwing)).toEqual(named);
    // The identity names no X-Wing key its device did not say: another key's word, or none, is no statement.
    const other = crypto.keyPair();
    expect(() => nameXwing(made, k, xwing, xwingWord(other, xwing))).toThrow();
    const { sig: _sig, by: _by, v: _v, at: _at, ...body } = said[0]!;
    const forged = signRecord({ ...body, keyProof: crypto.sign(xwingKeyMessage(k, xwing), other.secretKey).toString('hex') }, bo);
    expect(readRecord(forged)).toBeNull();
    // A later statement is kept in its place; one by another identity’s key counts for nothing.
    const xwing2 = xwingMake().publicKey.toString('hex');
    await id.xwingNamed(nameXwing(made, k, xwing2, xwingWord(key, xwing2), named.n));
    const after = await id.records();
    expect(after.filter((r) => r.kind === 'xwing')).toHaveLength(1);
    expect(whoOf(after, identitiesOf(after)).xwings.get(k)).toBe(xwing2);
    const mallory = await createPerson('Mallory', join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json'));
    await id.xwingNamed(nameXwing({ ...mallory, id: made.id }, k, xwing, xwingWord(key, xwing), named.n + 10));
    const third = await id.records();
    expect(whoOf(third, identitiesOf(third)).xwings.get(k)).toBe(xwing2);
  });

  it('a backup key’s X-Wing half named by the backup key itself, made from the recovery key, kept once, and only so (0806)', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');
    const made = await createPerson('Ada', file);
    // Named as the identity was made, for the backup key its log names, by what the recovery key makes again.
    const named = (await backupXwingHere(made.id, backupNamed(made.events), file))!;
    expect(named).not.toBeNull();
    const [backup, xwing] = backupsOfLine((await recoveryLine(file))!);
    expect(named.backup).toBe(hex(backup!));
    expect(named.xwing).toBe(hex(xwing!));
    expect(readBackupXwing(named)).toEqual(named);
    const { id } = repo();
    await id.found();
    const key = crypto.keyPair();
    await id.signsWith(key);
    await id.vouch(made, key, { box: BOX });
    await id.backupXwingNamed(named);
    await id.backupXwingNamed(named);
    const records = await id.records();
    const said = records.filter((r) => r.kind === 'backup-xwing');
    expect(said).toHaveLength(1);
    expect(readRecord(said[0])).not.toBeNull();
    expect(await id.backupXwingSaid(made.id, named.backup)).toEqual(named);
    expect((await id.sealing()).people.get(made.id)?.backupXwing).toBe(named.xwing);
    // Another X-Wing key under the backup key's signature does not hold; nor is one any device signed taken.
    const { sig: _sig, by: _by, v: _v, at: _at, ...body } = said[0]!;
    expect(readRecord(signRecord({ ...body, xwing: xwingMake().publicKey.toString('hex') }, bo))).toBeNull();
    expect(readBackupXwing({ ...named, xwing: xwingMake().publicKey.toString('hex') })).toBeNull();
    // A backup key anyone made, naming an X-Wing half for Ada: its word holds, but her log names another backup key.
    await id.backupXwingNamed(nameBackupXwing(made.id, crypto.keyPair()));
    expect((await id.sealing()).people.get(made.id)?.backupXwing).toBe(named.xwing);
  });

  it('an identity from before its backup key’s X-Wing half asks for the recovery key once, and takes only the one it commits to now (0806)', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');
    const made = await createPerson('Ada', file);
    const line = (await recoveryLine(file))!;
    await recoverySaved(file);
    rmSync(backupXwingFile(file));
    expect((await personInfo([], undefined, file)).identity?.backupXwing).toBe('asked');
    // Another identity's key, refused.
    const other = join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');
    await createPerson('Bo', other);
    await expect(nameBackupXwingWith((await recoveryLine(other))!, file)).rejects.toThrow('another identity');
    // Its own: named, kept, and asked no more; nothing rotated.
    const named = await nameBackupXwingWith(line, file);
    expect(named.backup).toBe(backupNamed(made.events));
    expect(await backupXwingHere(made.id, named.backup, file)).toEqual(named);
    expect((await personInfo([], undefined, file)).identity?.backupXwing).toBeUndefined();
    expect((await readPerson(file))!.events).toEqual(made.events);
    // Used in a recovery since: the log commits to another, and the old key names nothing.
    await recoverPerson(line, [], file, [], made.events);
    await expect(nameBackupXwingWith(line, file)).rejects.toThrow('no longer the current one');
  });

  it('an identity renamed (0292): its file keeps its keys, and every key of theirs goes by the latest name said for any', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');
    const made = await createPerson('Peter', file);
    const { id } = repo();
    await id.found();
    const [laptop, desk] = [crypto.keyPair(), crypto.keyPair()];
    await id.vouch(made, laptop, { box: BOX });
    await id.vouch(made, desk, { box: BOX });
    await expect(renamePerson('  ', file)).rejects.toThrow('needs a name');
    await new Promise((r) => setTimeout(r, 5));
    const renamed = (await renamePerson(' Peter Graif ', file))!;
    expect(renamed.name).toBe('Peter Graif');
    const read = (await readPerson(file))!;
    expect(read.name).toBe('Peter Graif');
    expect(!!read.secretKey && !!made.secretKey && read.secretKey.equals(made.secretKey) && read.id === made.id && read.events.length === made.events.length).toBe(true);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readdirSync(dirname(file)).filter((f) => f.includes('.kuraa-tmp-') || f.endsWith('.tmp'))).toEqual([]);
    // Said again by one computer alone: the other's key, last vouched for with the old name, goes by the new one too.
    await id.vouch(renamed, laptop, { box: BOX });
    expect(await id.personOf(hex(laptop))).toEqual({ key: made.id, name: 'Peter Graif' });
    expect(await id.personOf(hex(desk))).toEqual({ key: made.id, name: 'Peter Graif' });
    expect((await id.people()).map((p) => p.name)).toEqual(['Peter Graif']);
  });
});

describe('a workspace’s policy, on a device (0066)', () => {
  it('none, with no genesis pinned: nothing about it is changed (0163: workspaces from before 0066 are no longer read)', async () => {
    const { id } = repo();
    const ws = await id.found();
    const [adaP, cyP] = [identity(), identity()];
    const adaKey = crypto.keyPair();
    await id.signsWith(adaKey);
    await id.vouch({ name: 'Ada', ...adaP.key, id: adaP.id, events: adaP.events }, adaKey, { box: BOX });
    // A legacy genesis an older device would pass on: not a record any more.
    const g = makeOp(ws.id, { t: 'genesis', admins: [adaP.id], legacy: true as false }, [], adaKey);
    expect(readRecord(JSON.parse(JSON.stringify(signRecord({ kind: 'policy', workspace: ws.id, subject: g.id, op: g.op, parents: [], signer: g.signer, proof: g.proof }, bo))))).toBeNull();
    expect((await id.policy()).founded).toBe(false);
    await expect(id.adminOp({ t: 'grant', group: 'workspace', who: cyP.id, role: 'member' }, adaKey)).rejects.toThrow('no policy yet');
    await expect(id.dropKey(hex(cy), [], adaKey)).rejects.toThrow('no policy yet');
  });
});

describe('clashes, on a device (0078; with no base, in one order: 0616)', () => {
  it('are said in words, and the one refused is made again on purpose, after both', async () => {
    const { id } = repo();
    const { ws, me, myKey } = await founded(id);
    const b = inRecords(ws.id, bo, 'Bo');
    const c = inRecords(ws.id, cy, 'Cy');
    await id.takeRecords([...b.records, ...c.records]);
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'admin' }, myKey);
    await id.adminOp({ t: 'grant', group: 'workspace', who: c.person.id, role: 'member' }, myKey);
    const base = (await id.policy()).heads;
    // Bo takes Cy out as Ada, on another computer of hers that had not heard of it, makes Cy an admin. With no base,
    // the two are put in one order by their IDs (0616): Ada's first here (Bo's cutoff chosen so), so Bo's falls where
    // Cy is an admin, whom only the owner takes out.
    const up = makeOp(ws.id, { t: 'grant', group: 'workspace', who: c.person.id, role: 'admin' }, base, myKey);
    let out = up;
    for (let i = 0; out.id <= up.id; i++) out = makeOp(ws.id, { t: 'revoke', group: 'workspace', who: c.person.id, cutoff: [i.toString(16).padStart(40, '0')] }, base, b.key);
    const record = (e: typeof out) => signRecord({ kind: 'policy', workspace: ws.id, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, bo);
    await id.takeRecords([record(out), record(up)]);
    const policy = await id.policy();
    expect(policy.role(c.person.id)).toBe('admin');
    expect(policy.clashes).toEqual([{ lost: out.id, refused: 'ownersOnly' }]);
    const { clashWords } = await import('../src/peers/clashes.js');
    const names = new Map([[me.id, 'Ada'], [b.person.id, 'Bo'], [c.person.id, 'Cy']]);
    const [said] = await clashWords(policy, await id.policyEntries(), (k) => id.personOfKey(k), names, me.id, (k) => k);
    expect(said).toMatchObject({ lost: out.id, redo: true, words: 'Bo took Cy out, but it had no effect: only the owner can make or unmake admins, or take out a server.' });
    // As Health asks (pathRules.ts), with where it fell in the log (1013): no checkpoint here, so not settled; and it
    // turns on a rule alone (only the owner takes an admin out), so no entry before it is named.
    const [placed] = await clashWords(policy, await id.policyEntries(), (k) => id.personOfKey(k), names, me.id, (k) => k, undefined, await id.refusals());
    expect(placed).toMatchObject({ lost: out.id, words: said!.words, where: 'Not settled in the workspace’s log yet.' });
    expect(placed!.cause).toBeUndefined();
    // Bo, an admin but not the owner, may not make it again.
    expect((await clashWords(policy, await id.policyEntries(), (k) => id.personOfKey(k), names, b.person.id, (k) => k))[0]!.redo).toBe(false);
    await id.redo(out.id, myKey, []);
    expect((await id.policy()).role(c.person.id)).toBeNull();
    // Made again, what the refused one would have done holds: no longer said (0883), though the clash stays on record.
    expect((await id.policy()).clashes.map((x) => x.lost)).toEqual([out.id]);
    expect(await clashWords(await id.policy(), await id.policyEntries(), (k) => id.personOfKey(k), names, me.id, (k) => k)).toEqual([]);
    await expect(id.redo('ab'.repeat(32), myKey, [])).rejects.toThrow('No such change');
  });

  it('a change that would have no effect is not made, and says why; its line offers Make it again only once it would count (0937)', async () => {
    const { id } = repo();
    const { ws, me, myKey } = await founded(id);
    // Bo is known here (his identity, his device), but not in the workspace.
    const b = inRecords(ws.id, bo, 'Bo');
    await id.takeRecords(b.records);
    const { NotCounted } = await import('../src/peers/policyMaking.js');
    const { clashWords, notCountedWords } = await import('../src/peers/clashes.js');
    const policyRecords = async () => (await id.records()).filter((r) => r.kind === 'policy').length;
    const before = await policyRecords();
    // Asked for here: tried first, refused, and nothing kept (a refused one kept would be said as one more line).
    const err = await id.adminOp({ t: 'grant', group: 'team', who: b.person.id, role: 'member' }, myKey).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NotCounted);
    expect((err as InstanceType<typeof NotCounted>).refused).toBe('notMember');
    expect(await policyRecords()).toBe(before);
    const names = new Map([[me.id, 'Ada'], [b.person.id, 'Bo']]);
    expect(notCountedWords('notMember', (err as InstanceType<typeof NotCounted>).op, names, me.id)).toBe('That would have no effect: Bo isn’t in the workspace. Invite them first.');
    // Made on another computer of Ada's, which did not try it first: on record, refused, and said, with its day, and what
    // to do first; no Make it again while Bo is not in.
    const grant = makeOp(ws.id, { t: 'grant', group: 'team', who: b.person.id, role: 'member' }, (await id.policy()).heads, myKey);
    await id.takeRecords([signRecord({ kind: 'policy', workspace: ws.id, subject: grant.id, op: grant.op, parents: grant.parents, signer: grant.signer, proof: grant.proof }, bo)]);
    expect((await id.policy()).clashes).toEqual([{ lost: grant.id, refused: 'notMember' }]);
    const at = Date.UTC(new Date().getFullYear(), 11, 19, 12);
    const [said] = await clashWords(await id.policy(), await id.policyEntries(), (k) => id.personOfKey(k), names, me.id, (k) => k, () => at);
    expect(said).toMatchObject({ lost: grant.id, redo: false, words: 'You put Bo in team on 19 Dec, but it had no effect: they weren’t in the workspace at that point. They need to be invited to the workspace first.' });
    // Made again all the same: refused, and still nothing more kept.
    const records = await policyRecords();
    await expect(id.redo(grant.id, myKey, [])).rejects.toBeInstanceOf(NotCounted);
    expect(await policyRecords()).toBe(records);
    // Once Bo is in, it would count: offered, and made.
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'member' }, myKey);
    expect((await clashWords(await id.policy(), await id.policyEntries(), (k) => id.personOfKey(k), names, me.id, (k) => k))[0]).toMatchObject({ lost: grant.id, redo: true });
    await id.redo(grant.id, myKey, []);
    expect((await id.policy()).role(b.person.id, 'team')).toBe('member');
    // Dismissed on this device: kept by its ID, once.
    await id.dismissClash(grant.id);
    await id.dismissClash(grant.id);
    expect(await id.dismissedClashes()).toEqual([grant.id]);
  });
});

describe('records of kinds no longer made (0078, 0163)', () => {
  it('are refused cleanly: an attestation, a trustee rotation, a rotation from before naming trustees', () => {
    // An attestation, as an older device would pass one on.
    const attestation = { v: 1, id: 'aa'.repeat(32), claim: 'email:bo@uni.edu', verifier: hex(cy), at: 1, expires: 2, sig: 'ab'.repeat(64) };
    const attest = signRecord({ kind: 'attest' as never, workspace: WS, subject: 'aa'.repeat(32), ...({ attestation } as object) }, bo);
    expect(readRecord(JSON.parse(JSON.stringify(attest)))).toBeNull();
    expect(judge(signRecord({ kind: 'ack', workspace: WS, subject: 'ee'.repeat(32), policyHeads: [] }, bo), standing())).toBe('take');
    // A trustee rotation: not an event.
    const p = identity();
    const next = crypto.keyPair();
    const trot = { ...rotate(p.events, p.recovery, next, []), t: 'trot', vouches: [] };
    expect(readEvent(trot)).toBeNull();
    // A rotation that named trustees (with the recovery key, before 0078): no longer read (0163).
    const r = rotate(p.events, p.recovery, next, []);
    const trustees = { threshold: 1, ids: ['bb'.repeat(32)] };
    const body = ['kuraa-identity', 1, 'rot', r.id, r.seq, r.prior, r.key, r.next, '', 'trustees', 1, trustees.ids.join(','), r.at].join('\0');
    expect(readEvent({ ...r, trustees, sig: crypto.sign(Buffer.from(body), p.recovery.secretKey).toString('hex') })).toBeNull();
    // As made now, it is.
    expect(readEvent(r)).toEqual(r);
  });
});

describe('cutoffs for keys no longer a person’s (0066, step 4)', () => {
  it('a key dropped when its identity was recovered is found, and once revoked with the commits seen, is cut there', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const bo1 = identity();
    const laptop = crypto.keyPair();
    const stolen = crypto.keyPair();
    await id.takeRecords([...eventRecords(ws.id, bo1), signsWith(ws.id, laptop), vouchFor(ws.id, laptop, bo1, 'Bo'), vouchFor(ws.id, stolen, bo1, 'Bo')]);
    // Recovered, keeping only the laptop's key.
    const next = crypto.keyPair();
    const bo2 = { id: bo1.id, key: bo1.recovery, recovery: next, events: [...bo1.events, rotate(bo1.events, bo1.recovery, next, [hex(laptop)])] };
    await id.takeRecords(eventRecords(ws.id, bo2));
    expect(await id.droppedKeys(bo1.id)).toEqual([hex(stolen)]);
    // Left behind and not revoked yet (0830): Bo's past word, all of it, until a device of theirs says its cutoff.
    expect(await id.cutKeys()).toEqual(new Map([[hex(stolen), { person: bo1.id, commits: null, ops: null, why: 'revoked' }]]));
    const heads = ['cd'.repeat(20)];
    await id.takeRecords([signRecord({ kind: 'revoke-key', workspace: ws.id, subject: hex(stolen), person: bo1.id, personKey: hex(bo2.key), proof: sign(revokeKeyMessage(hex(stolen)), bo2.key, 'identity'), heads }, bo)]);
    expect(await id.droppedKeys(bo1.id)).toEqual([]);
    expect(await id.cutKeys()).toEqual(new Map([[hex(stolen), { person: bo1.id, commits: heads, ops: null, why: 'revoked' }]]));
    // A cutoff's heads are signed with the record: changed after, not a record.
    const r = (await id.records()).find((x) => x.kind === 'revoke-key')!;
    expect(readRecord({ ...r, heads: ['ef'.repeat(20)] })).toBeNull();
  });

  it('says the spaces’ commits apart, each revoker’s counting with the others’, one made before (in one list) among them (1000 A1)', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const ada = identity();
    const [laptop, phone] = [crypto.keyPair(), crypto.keyPair()];
    await id.takeRecords([...eventRecords(ws.id, ada), signsWith(ws.id, laptop), vouchFor(ws.id, laptop, ada, 'Ada'), vouchFor(ws.id, phone, ada, 'Ada')]);
    const [a, b, c] = ['aa'.repeat(20), 'bb'.repeat(20), 'cc'.repeat(20)];
    const proof = sign(revokeKeyMessage(hex(phone)), ada.key, 'identity');
    const revocation = (o: { heads?: string[]; inSpaces?: string[] }, by = bo) => signRecord({ kind: 'revoke-key', workspace: ws.id, subject: hex(phone), person: ada.id, personKey: hex(ada.key), proof, ...o }, by);
    // The spaces' are signed with the record, and said only beside the workspace's own.
    const said = revocation({ heads: [a], inSpaces: [c] });
    expect(readRecord(said)).not.toBeNull();
    expect(readRecord({ ...said, inSpaces: [b] })).toBeNull();
    expect(readRecord({ ...said, inSpaces: undefined })).toBeNull();
    expect(readRecord(revocation({ inSpaces: [c] }))).toBeNull();
    await id.takeRecords([said]);
    expect((await id.cutKeys()).get(hex(phone))).toEqual({ person: ada.id, commits: [a], inSpaces: [c], ops: null, why: 'revoked' });
    // Another device's of hers, from before 34: its one list is of both.
    const second = crypto.keyPair();
    const signs = signRecord({ kind: 'signs', workspace: ws.id, subject: hex(laptop), proof: sign(signsMessage(hex(second)), laptop, 'device') }, second);
    const list = [...(await id.records()), signs, revocation({ heads: [b] }, second)];
    const ids = identitiesOf(list);
    expect(cutKeysOf(list, ids, whoOf(list, ids), await id.policy()).get(hex(phone))).toMatchObject({ commits: [a, b], inSpaces: [b, c] });
    // As a device makes one.
    const other = repo();
    const theirs = await other.id.found();
    await other.id.revokeKey(ada.id, hex(ada.key), hex(phone), proof, { cutoff: [b, a], inSpaces: [c] });
    expect((await other.id.records()).find((r) => r.kind === 'revoke-key')).toMatchObject({ workspace: theirs.id, heads: [a, b], inSpaces: [c] });
  });

  it('what the key a recovery replaces revoked is listed, by that key, and counts no more once the recovery keeps it (0454)', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const ada = identity();
    const [laptop, phone] = [crypto.keyPair(), crypto.keyPair()];
    await id.takeRecords([...eventRecords(ws.id, ada), signsWith(ws.id, laptop), vouchFor(ws.id, laptop, ada, 'Ada'), vouchFor(ws.id, phone, ada, 'Ada')]);
    // Whoever took her identity's key revokes her phone's.
    await id.takeRecords([revokeFor(ws.id, phone, ada)]);
    const before = await id.keysOf(ada.id);
    expect(before.revoked).toEqual([{ key: hex(phone), by: hex(ada.key), names: [] }]);
    expect(before.keys.map((k) => k.key)).toEqual([hex(laptop)]);
    // Her recovery keeps the phone's key, as she ticked it: the revocation counts no more, and it is hers again.
    const next = crypto.keyPair();
    await id.takeRecords(eventRecords(ws.id, { ...ada, events: [...ada.events, rotate(ada.events, ada.recovery, next, [hex(laptop), hex(phone)])] }));
    const after = await id.keysOf(ada.id);
    expect(after.revoked).toEqual([]);
    expect(after.keys.map((k) => k.key).sort()).toEqual([hex(laptop), hex(phone)].sort());
  });

  it('a key revokes itself by its own word (0454: a browser signed out), and no other by it', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const ada = identity();
    // Bo's device is her server device here (it signs with a key her identity vouched for), passing on what her browser said.
    const server = crypto.keyPair();
    const present = crypto.keyPair();
    const other = crypto.keyPair();
    await id.takeRecords([...eventRecords(ws.id, ada), signsWith(ws.id, server), vouchFor(ws.id, server, ada, 'Ada'), vouchFor(ws.id, present, ada, 'Ada'), vouchFor(ws.id, other, ada, 'Ada')]);
    const heads = ['cd'.repeat(20)];
    // Its word about another key: the proof is not that key's, so not a record.
    expect(readRecord(signRecord({ kind: 'revoke-key', workspace: ws.id, subject: hex(other), person: ada.id, personKey: hex(other), proof: sign(revokeKeyMessage(hex(other)), present, 'identity'), heads }, bo))).toBeNull();
    await id.takeRecords([signRecord({ kind: 'revoke-key', workspace: ws.id, subject: hex(present), person: ada.id, personKey: hex(present), proof: sign(revokeKeyMessage(hex(present)), present, 'identity'), heads }, bo)]);
    expect(await id.cutKeys()).toEqual(new Map([[hex(present), { person: ada.id, commits: heads, ops: null, why: 'revoked' }]]));
  });

  it('says a device lost or stolen in the revocation itself (0454), under the record’s signature', () => {
    const p = identity();
    const key = crypto.keyPair();
    const lost = signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key, 'identity'), lost: true }, bo);
    expect(readRecord(lost)).toMatchObject({ lost: true });
    // Said or unsaid after it was signed: not a record.
    expect(readRecord({ ...lost, lost: undefined })).toBeNull();
    const plain = revokeFor(WS, key, p);
    expect(readRecord({ ...plain, lost: true })).toBeNull();
  });
});

describe('two recoveries at one place (0453, H2; 0454)', () => {
  it('stay a dispute, whatever the person’s devices say they saw (0702: no witnesses)', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const ada = identity();
    const [laptop, phone, tablet] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    await id.takeRecords([...eventRecords(ws.id, ada), ...[laptop, phone, tablet].map((k) => vouchFor(ws.id, k, ada, 'Ada'))]);
    // Her recovery, and one by whoever took a device with her recovery key on it: two at one place.
    const keep = [laptop, phone, tablet].map(hex);
    const hers = rotate(ada.events, ada.recovery, crypto.keyPair(), keep);
    const theirs = rotate(ada.events, ada.recovery, crypto.keyPair(), keep, hers.at + 1);
    await id.takeRecords([hers, theirs].map((e) => signRecord({ kind: 'key-event', workspace: ws.id, subject: ada.id, event: e }, bo)));
    expect((await id.identityState(ada.id))?.disputed).toBe(true);
  });
});

describe('two moves at one place (0473, H1)', () => {
  it('stay a dispute, which her recovery after her own move ends (0702)', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const ada = identity();
    const [laptop, phone] = [crypto.keyPair(), crypto.keyPair()];
    await id.takeRecords([...eventRecords(ws.id, ada), ...[laptop, phone].map((k) => vouchFor(ws.id, k, ada, 'Ada'))]);
    // She moves her identity to her laptop; whoever kept a copy of the key she moved from moves it too, at the same place.
    const mine = crypto.keyPair();
    const hers = await move(ada.events, edSigner(ada.key), edSigner(mine), [hex(laptop), hex(phone)]);
    const theirs = await move(ada.events, edSigner(ada.key), edSigner(crypto.keyPair()), [hex(laptop), hex(phone)], hers.at + 1);
    await id.takeRecords([hers, theirs].map((e) => signRecord({ kind: 'key-event', workspace: ws.id, subject: ada.id, event: e }, bo)));
    expect((await id.identityState(ada.id))?.disputed).toBe(true);
    // In dispute no vouch counts, and none is to be revoked for it (0702, M5): her devices stay hers to settle.
    expect(await id.droppedKeys(ada.id)).toEqual([]);
    // Her recovery, made after her own move: the identity hers again, by the recovery key no thief of the key had.
    const back = rotate([...ada.events, hers], ada.recovery, crypto.keyPair(), [hex(laptop), hex(phone)]);
    await id.takeRecords([signRecord({ kind: 'key-event', workspace: ws.id, subject: ada.id, event: back }, bo)]);
    const recovered = (await id.identityState(ada.id))!;
    expect(recovered.disputed).toBe(false);
    expect(recovered.current).toBe(hex(ada.recovery));
    expect(recovered.events.map(eventHash)).toEqual([...ada.events, hers, back].map(eventHash));
  });
});

describe('recovering an identity', () => {
  const file = () => join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');

  it('keeps the recovery key beside the identity until it is saved elsewhere, then removes it', async () => {
    const f = file();
    await createPerson('Ada', f);
    expect(await recoveryState(f)).toBe('here');
    const line = await recoveryLine(f);
    expect(line).toMatch(/^kuraa-recovery:/);
    const p0 = (await readPerson(f))!;
    expect(readRecoveryLine(line!)).toEqual({ id: p0.id, name: 'Ada' });
    await recoverySaved(f);
    expect(await recoveryState(f)).toBe('saved');
    expect(await recoveryLine(f)).toBeNull();
  });

  it('says a recovery key made here and gone without being saved is missing, not saved (0453, M4)', async () => {
    const f = file();
    const made = await createPerson('Ada', f);
    rmSync(join(dirname(f), 'recovery.json'));
    expect(await recoveryState(f)).toBe('missing');
    // Their word that they have it: saved.
    await recoverySaved(f);
    expect(await recoveryState(f)).toBe('saved');
    // On another computer, vouched for by this one: the recovery key is wherever the identity was made, never missing.
    const other = file();
    await vouchedDevice(made, other);
    expect(await recoveryState(other)).toBe('saved');
  });

  it('keeps a recovery’s next key though it stops between writing the identity and putting the key in place (0453, M4)', async () => {
    const first = file();
    const made = await createPerson('Ada', first);
    const line = (await recoveryLine(first))!;
    const second = file();
    const p = await recoverPerson(line, [], second, [], made.events);
    const recovery = join(dirname(second), 'recovery.json');
    // As if stopped before the next key took recovery.json's place: it waits beside it, and is found.
    renameSync(recovery, join(dirname(second), 'recovery.next.json'));
    expect(await recoveryState(second)).toBe('here');
    expect(readRecoveryLine((await recoveryLine(second))!).id).toBe(p.id);
    expect(existsSync(recovery)).toBe(true);
  });

  it('on another computer: the same identity, rotated by its recovery key and moved on to a key made there (0702, M3), a new recovery key made; once only', async () => {
    const first = file();
    const made = await createPerson('Ada', first);
    const line = (await recoveryLine(first))!;
    // The first computer is lost. On a new one, with an identity of its own made for it:
    const second = file();
    const own = await createPerson('Ada (new laptop)', second);
    const kept = '11'.repeat(32);
    // A key this computer revoked, which the workspaces still list as hers (0473, L5): not kept; one she takes back is.
    const revokedHere = '22'.repeat(32);
    const takenBack = '33'.repeat(32);
    writeFileSync(join(dirname(second), 'revoked.json'), JSON.stringify([revokedHere, takenBack].map((key) => ({ key, proof: '00'.repeat(64) }))));
    // Its log heard from the workspaces (0761: the line carries none).
    const p = await recoverPerson(line, [kept, revokedHere], second, [takenBack], made.events);
    expect(p.id).toBe(made.id);
    expect(p.name).toBe('Ada');
    expect(p.events).toHaveLength(3);
    expect(p.events[1]).toMatchObject({ t: 'rot', keep: [kept, takenBack] });
    expect(p.events[2]).toMatchObject({ t: 'mov', from: (p.events[1] as { key: string }).key, key: p.publicKey.toString('hex'), keep: [kept, takenBack] });
    expect((await readPerson(second))?.id).toBe(made.id);
    // The identity made for it, and its unsaved recovery key, are kept aside, not lost.
    const aside = readdirSync(dirname(second));
    expect(aside.some((n) => n.startsWith('person.json.replaced-'))).toBe(true);
    expect(aside.some((n) => n.startsWith('recovery.json.replaced-'))).toBe(true);
    void own;
    // A new recovery key, to save.
    expect(await recoveryState(second)).toBe('here');
    expect(readRecoveryLine((await recoveryLine(second))!).id).toBe(made.id);
    // The old recovery key was used: it recovers nothing again.
    await expect(recoverPerson(line, [], second)).rejects.toThrow('already used');
    // The first computer, found again, sees the recovery: it follows it, and lets go of the key it held.
    const back = await adoptLog(p.events, first);
    expect(back?.publicKey.equals(p.publicKey)).toBe(true);
    expect(back?.secretKey).toBeNull();
  });

  it('keeps the recovery key here when the identity moves to another device, as it still waits for that key (0473, M3)', async () => {
    const f = file();
    const made = await createPerson('Ada', f);
    expect(await recoveryState(f)).toBe('here');
    // Moved by Move… to a key on another device of hers, seen here: the move keeps the recovery key's commitment.
    const to = crypto.keyPair();
    const offer = await moveOffer(made, hex(to), [], f);
    const mv = readEvent({ ...offer.move, keySig: crypto.sign(moveText(offer.move), to.secretKey).toString('hex') })!;
    expect((await adoptLog([...made.events, mv], f))?.secretKey).toBeNull();
    expect(await recoveryState(f)).toBe('here');
    expect(readdirSync(dirname(f)).some((n) => n.startsWith('recovery.json.replaced-'))).toBe(false);
  });

  it('takes no key whose public half is not its secret’s (0473, L2)', () => {
    const k = crypto.keyPair();
    expect(keyFromSecret(k.secretKey.toString('hex'))?.publicKey.equals(k.publicKey)).toBe(true);
    const other = crypto.keyPair();
    expect(keyFromSecret(Buffer.concat([k.secretKey.subarray(0, 32), other.publicKey]).toString('hex'))).toBeNull();
  });
});

interface TestIdentity { id: string; key: ReturnType<typeof crypto.keyPair>; recovery: ReturnType<typeof crypto.keyPair>; events: KeyEvent[] }

function identity(): TestIdentity {
  const key = crypto.keyPair();
  const recovery = crypto.keyPair();
  const icp = incept(key, recovery);
  return { id: identityId(icp), key, recovery, events: [icp] };
}

/** An identity's events on record, as Bo's device passes them on. */
const eventRecords = (ws: string, p: TestIdentity) => p.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: p.id, event: e }, bo));

/** A person's statement for a key as a device (0702); `box` null: a vouch from before statements, naming no box key. */
function vouchFor(ws: string, key: { publicKey: Buffer; secretKey: Buffer }, p: Pick<TestIdentity, 'id' | 'key'>, name: string, at?: number, box: string | null = BOX) {
  const m = vouchMessage(hex(key), p.id, name, false, box ?? undefined);
  return signRecord({ kind: 'vouch', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), name, proof: sign(m, p.key, 'identity'), keyProof: sign(m, key, 'device'), ...(box ? { box } : {}), at }, bo);
}

/** Bo's device says it signs with this key. */
const signsWith = (ws: string, key: { publicKey: Buffer; secretKey: Buffer }) =>
  signRecord({ kind: 'signs', workspace: ws, subject: hex(key), proof: sign(signsMessage(hex(bo)), key, 'device') }, bo);

const revokeFor = (ws: string, key: { publicKey: Buffer }, p: TestIdentity) =>
  signRecord({ kind: 'revoke-key', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key, 'identity') }, bo);

function repo(): { dir: string; git: Repository; id: Identity } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-records-'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const git = repositoryAt(dir);
  return { dir, git, id: new Identity(git, join(dir, '.git', 'kuraa')) };
}

/** A workspace this device made, with a policy: Ada (this device's person) its owner. */
async function founded(id: Identity) {
  const ws = await id.found();
  const me = identity();
  const myKey = crypto.keyPair();
  await id.signsWith(myKey);
  await id.vouch({ name: 'Ada', ...me.key, id: me.id, events: me.events }, myKey, { box: BOX });
  await id.ensureGenesis(me.id, myKey, true);
  return { ws, me, myKey };
}

/** What makes a device in (0072): it signs with a key its person vouched for, and the person is in the policy. All signed in themselves, passed on by `device`. */
function inRecords(ws: string, device: typeof bo, name: string) {
  const p = identity();
  const key = crypto.keyPair();
  const m = vouchMessage(hex(key), p.id, name, false, BOX);
  return {
    person: p,
    key,
    records: [
      ...p.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: p.id, event: e }, device)),
      signRecord({ kind: 'signs', workspace: ws, subject: hex(key), proof: sign(signsMessage(hex(device)), key, 'device'), name: name.toLowerCase() }, device),
      signRecord({ kind: 'vouch', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), name, proof: sign(m, p.key, 'identity'), keyProof: sign(m, key, 'device'), box: BOX }, device),
    ],
  };
}

describe('a device and its records', () => {
  it('has in it the devices whose people the policy has in it; a device dropped is out (0072)', async () => {
    const { id } = repo();
    const { ws, myKey } = await founded(id);
    const b = inRecords(ws.id, bo, 'Bo');
    await id.takeRecords(b.records);
    // Bo's device says who it is, but Bo is not in the workspace yet: neither in nor out.
    expect(await id.members()).toEqual([]);
    expect(await id.removed()).toEqual([]);
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'member' }, myKey);
    expect((await id.members()).map((m) => [m.name, m.key])).toEqual([['bo', hex(bo)]]);
    // Bo's computer dropped (an admin's to do): out, and its remote gone.
    await id.dropKey(hex(b.key), [], myKey);
    expect(await id.members()).toEqual([]);
    expect(await id.removed()).toEqual([hex(bo)]);
    expect((await id.remotes()).map((m) => m.key)).toEqual([]);
    // Bo is still in the workspace: a computer of his that his identity vouches for is in.
    const desk = crypto.keyPair();
    const deskKey = crypto.keyPair();
    const m = vouchMessage(hex(deskKey), b.person.id, 'Bo', false, BOX);
    await id.takeRecords([
      signRecord({ kind: 'signs', workspace: ws.id, subject: hex(deskKey), proof: sign(signsMessage(hex(desk)), deskKey, 'device'), name: 'desk' }, desk),
      signRecord({ kind: 'vouch', workspace: ws.id, subject: hex(deskKey), person: b.person.id, personKey: hex(b.person.key), name: 'Bo', proof: sign(m, b.person.key, 'identity'), keyProof: sign(m, deskKey, 'device'), box: BOX }, desk),
    ]);
    expect((await id.members()).map((x) => x.name)).toEqual(['desk']);
  });

  it('takes records in any order: one from a device, and those that show it to be in', async () => {
    const { id } = repo();
    const { ws, myKey } = await founded(id);
    const c = inRecords(ws.id, cy, 'Cy');
    await id.takeRecords(c.records);
    // Cy's link revoked, by Cy's device, arriving before Cy is in: waits, then taken once Cy is.
    const fromCy = signRecord({ kind: 'revoke-link', workspace: ws.id, subject: 'ab'.repeat(8) }, cy);
    expect(await id.takeRecords([fromCy])).toEqual([]);
    await id.adminOp({ t: 'grant', group: 'workspace', who: c.person.id, role: 'member' }, myKey);
    expect((await id.takeRecords([fromCy])).map((r) => r.kind)).toEqual(['revoke-link']);
    // Taken out of the workspace: Cy's devices are out with him, and nothing more is taken from them.
    await id.adminOp({ t: 'revoke', group: 'workspace', who: c.person.id }, myKey);
    expect(await id.removed()).toEqual([hex(cy)]);
    expect(await id.takeRecords([signRecord({ kind: 'ack', workspace: ws.id, subject: 'cd'.repeat(32), policyHeads: [] }, cy)])).toEqual([]);
  });

  it('makes the remotes what the records say, if git config was held by another writer, before its next change', async () => {
    const { dir, id } = repo();
    const { ws, myKey } = await founded(id);
    const b = inRecords(ws.id, bo, 'Bo');
    await id.takeRecords(b.records);
    // Another writer holds .git/config for longer than git.ts waits: Bo is in, but has no remote yet.
    writeFileSync(join(dir, '.git', 'config.lock'), '');
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'member' }, myKey);
    expect(await id.members()).toEqual([]);
    // Let go of: the next change makes it first, though nothing in it is new.
    rmSync(join(dir, '.git', 'config.lock'));
    expect(await id.takeRecords(b.records)).toEqual([]);
    expect((await id.members()).map((m) => m.name)).toEqual(['bo']);
  }, 30_000);

  it('keeps what a key revoked signed of the policy before, and what it signs beside its revocation, not placed (0072, 1013)', async () => {
    const { id } = repo();
    const { ws, me, myKey } = await founded(id);
    const b = inRecords(ws.id, bo, 'Bo');
    await id.takeRecords(b.records);
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'admin' }, myKey);
    // Ada's laptop (myKey) is lost: she revokes its key, with the policy as she has it.
    await id.revokeKey(me.id, hex(me.key), hex(myKey), sign(revokeKeyMessage(hex(myKey)), me.key, 'identity'));
    const policy = await id.policy();
    // What it signed before still counts: Bo is still an admin, Ada still the owner.
    expect(policy.role(b.person.id)).toBe('admin');
    expect(policy.owner).toBe(me.id);
    // Whoever has the laptop signs more, beside the revocation and before the owner's device has placed it: it
    // counts, to be undone by a new entry (1013). After the revocation's place nothing of the key's does (log.test.ts).
    const thief = await id.makePolicy({ t: 'grant', group: 'workspace', who: identity().id, role: 'member' }, myKey);
    expect((await id.policy()).applied).toContain(thief);
  });


  it('tells a device joining which devices are in, from the records it is sent, under the genesis it holds (0072)', async () => {
    const { id } = repo();
    const { ws, myKey } = await founded(id);
    const b = inRecords(ws.id, bo, 'Bo');
    await id.takeRecords(b.records);
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'member' }, myKey);
    const records = await id.records();
    // A device joining holds the genesis its link names, and nothing else.
    const joiner = repo().id;
    await joiner.setPin((await id.pin())!);
    const self = hex(await id.deviceKey());
    expect([...(await joiner.devicesIn(records, ws.id))].sort()).toEqual([hex(bo), self].sort());
    // Another genesis (another history of the workspace): no one.
    await joiner.setPin('ef'.repeat(32));
    expect([...(await joiner.devicesIn(records, ws.id))]).toEqual([]);
  });

  it('confirms a removal by the people whose devices acknowledge holding it (0072)', async () => {
    const { id } = repo();
    const { ws, myKey } = await founded(id);
    const b = inRecords(ws.id, bo, 'Bo');
    const c = inRecords(ws.id, cy, 'Cy');
    await id.takeRecords([...b.records, ...c.records]);
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'member' }, myKey);
    await id.adminOp({ t: 'grant', group: 'workspace', who: c.person.id, role: 'member' }, myKey);
    // This device says how much of the policy it holds, once for each change.
    expect(await id.acknowledge()).toBe(true);
    expect(await id.acknowledge()).toBe(false);
    // Ada takes Bo out: no one but Ada holds it yet.
    await id.adminOp({ t: 'revoke', group: 'workspace', who: b.person.id }, myKey);
    expect(await id.confirmations()).toEqual([expect.objectContaining({ kind: 'person', who: b.person.id, confirmedBy: [] })]);
    // Cy's device acknowledges a policy that holds it: Cy confirms it.
    const ack = (heads: string[]) => signRecord({ kind: 'ack', workspace: ws.id, subject: 'ab'.repeat(32), policyHeads: heads }, cy);
    expect(readRecord(JSON.parse(JSON.stringify(ack((await id.policy()).heads))))).not.toBeNull();
    await id.takeRecords([ack((await id.policy()).heads)]);
    expect((await id.confirmations())[0]).toMatchObject({ confirmedBy: [c.person.id] });
    // An acknowledgement from a device not in the workspace (Bo's, out now) is not taken.
    expect(await id.takeRecords([signRecord({ kind: 'ack', workspace: ws.id, subject: 'cd'.repeat(32), policyHeads: (await id.policy()).heads }, bo)])).toEqual([]);
  });

  it('carries the secret anew in the removal that takes someone out (0916), sealed, and keeps its records from other users of the computer', async () => {
    const { dir, id } = repo();
    const { ws, myKey } = await founded(id);
    const b = inRecords(ws.id, bo, 'Bo');
    await id.takeRecords(b.records);
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'member' }, myKey);
    // Taking Bo out: the removal carries a new secret, which this device goes on by, the old one kept beside; the
    // record holds its hash and what is sealed to each device still in, never the secret.
    await id.adminOp({ t: 'revoke', group: 'workspace', who: b.person.id, cutoff: [] }, myKey);
    const made = (await id.workspace())!.secret;
    expect(made).not.toBe(ws.secret);
    expect(await id.secretBefore()).toBe(ws.secret);
    const removal = (await id.records()).find((r) => r.kind === 'policy' && r.op?.t === 'revoke')!;
    expect(removal.op!.t === 'revoke' && removal.op.secret).toMatchObject({ hash: secretHashOf(made) });
    expect(JSON.stringify(await id.records())).not.toContain(made);
    expect((await new Git(dir).out(['config', 'kuraa.secret']))).toBe(made);
    if (process.platform !== 'win32') expect(statSync(join(dir, '.git', 'kuraa', 'records.json')).mode & 0o077).toBe(0);
  });

  // 0136, 0916: which secret counts is which removal counts, in the records' one order: a device taking the records in
  // any order ends on the secret the counted removal carries, opened with the X-Wing key the removal sealed it to.
  describe('the secret a removal carries', () => {
    /** Ada's device (the owner's, no X-Wing key named); Bo in; Cy in, with a device whose X-Wing key his identity named. */
    async function shared(o: { named?: boolean } = {}) {
      const a = repo();
      const { ws, myKey } = await founded(a.id);
      const b = inRecords(ws.id, bo, 'Bo');
      const c = inRecords(ws.id, cy, 'Cy');
      await a.id.takeRecords([...b.records, ...c.records]);
      for (const p of [b, c]) await a.id.adminOp({ t: 'grant', group: 'workspace', who: p.person.id, role: 'member' }, myKey);
      // Cy's device's X-Wing key, kept beside a person file of its own, named by his identity (0755).
      const personC = join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');
      const xwing = (await xwingKeys(personC)).publicKey.toString('hex');
      await a.id.xwingNamed(nameXwing({ name: 'Cy', ...c.person.key, id: c.person.id, events: c.person.events }, hex(c.key), xwing, xwingWord(c.key, xwing)));
      // Cy's own key (1039), named by his identity and kept beside it: what is sealed for him is sealed to it.
      const own = xwingMake();
      await keepPersonKey(own, personC);
      const nameOwn = () => a.id.personKeyNamed(namePersonKey({ name: 'Cy', ...c.person.key, id: c.person.id, events: c.person.events }, own.publicKey.toString('hex')));
      if (o.named !== false) await nameOwn();
      /** A copy on Cy's device: it opens what is sealed to the key beside `personC`. */
      const another = async (person?: string) => {
        const r = repo();
        const id = person ? new Identity(r.git, join(r.dir, '.git', 'kuraa'), person) : r.id;
        await id.adopt(ws);
        await id.setPin((await a.id.pin())!);
        return id;
      };
      const secretOf = async (id: Identity) => (await id.workspace())!.secret;
      /** Ada takes Bo out: the removal carries the secret anew (Peers.removePerson). */
      const remove = async () => {
        await a.id.adminOp({ t: 'revoke', group: 'workspace', who: b.person.id, cutoff: [] }, myKey);
        expect(await a.id.removed()).toContain(hex(bo));
        return secretOf(a.id);
      };
      return { a, ws, another, personC, xwing: own.publicKey.toString('hex'), secretOf, remove, b, nameOwn };
    }

    it('is opened by a device in with its person’s own key, which it was sealed to (1039), in whichever order the records come, the one before kept; and checked as a welcome hands it', async () => {
      const { a, ws, another, personC, xwing, secretOf, remove } = await shared();
      const before = await a.id.records();
      const made = await remove();
      expect(made).not.toBe(ws.secret);
      const after = await a.id.records();
      const removal = after.find((r) => r.kind === 'policy' && r.op?.t === 'revoke')!;
      // Sealed to Cy's own key and to no other: Ada's identity named none, and Bo is out.
      expect(removal.op!.t === 'revoke' && removal.op.secret!.to.map(([f]) => f)).toEqual([lockboxFor(xwing)]);
      // Cy's device: the records as this one had them, then the removal.
      const c = await another(personC);
      await c.takeRecords(before);
      expect(await secretOf(c)).toBe(ws.secret);
      await c.takeRecords(after);
      expect(await secretOf(c)).toBe(made);
      expect(await c.secretBefore()).toBe(ws.secret);
      // Another copy of Cy's: one record at a time, the newest first.
      const d = await another(personC);
      for (const r of [...after].reverse()) await d.takeRecords([r]);
      await d.takeRecords(after);
      expect(await secretOf(d)).toBe(made);
      // A welcome's secret checked against the removal (0916), from a person's device or a server alike.
      expect(await c.secretMatches(after, ws.id, made, undefined, false)).toBe(true);
      expect(await c.secretMatches(after, ws.id, ws.secret, undefined, false)).toBe(false);
      expect(await c.secretMatches(after, ws.id, ws.secret, { secretHash: secretHashOf(ws.secret) } as InviteLink, true)).toBe(false);
    });

    it('is sealed to a person’s key named after the removal, by a device in that holds it, once (1039, 2a)', async () => {
      const { a, ws, another, personC, secretOf, remove, nameOwn } = await shared({ named: false });
      const made = await remove();
      // Cy's identity has named no key: the removal seals to his device's own key, as before 1039 (decision 2, as
      // amended: sealed nothing, he opened nothing written after until his holder's next act), and there is no more to seal.
      expect(await a.id.passSecret()).toBe(0);
      const c = await another(personC);
      await c.takeRecords(await a.id.records());
      expect(await secretOf(c)).toBe(made);
      expect(ws.secret).not.toBe(made);
      // Named: Ada's device seals the secret to it too, as a record of its own, for his devices to come.
      await nameOwn();
      expect(await a.id.passSecret()).toBe(1);
      expect(await a.id.passSecret()).toBe(0);
      await c.takeRecords(await a.id.records());
      expect(await secretOf(c)).toBe(made);
      expect(JSON.stringify(await a.id.records())).not.toContain(made);
    });

    it('is handed, not opened, where the removal sealed it to no key of the device’s (0136)', async () => {
      const { a, ws, another, secretOf, remove } = await shared();
      // Ada's device named no X-Wing key: the removal is its own, so it has the secret all the same.
      const made = await remove();
      expect(await secretOf(a.id)).toBe(made);
      // A device with no key the removal was sealed to: on the old secret still, until another device of its person's
      // hands it the new one with what it knows (node.ts, handedOn), which it takes only where it is the counted removal's, once.
      const plain = await another();
      await plain.takeRecords(await a.id.records());
      expect(await secretOf(plain)).toBe(ws.secret);
      expect(await plain.handedSecret('ab'.repeat(32))).toBe(false);
      expect(await plain.handedSecret(made)).toBe(true);
      expect(await secretOf(plain)).toBe(made);
      expect(await plain.handedSecret(made)).toBe(false);
      // Bo out: nothing more of his is taken.
      expect(await a.id.takeRecords([signRecord({ kind: 'ack', workspace: ws.id, subject: 'cc'.repeat(32), policyHeads: [], at: Date.now() + 6 * 60_000 }, bo)])).toEqual([]);
      expect(await secretOf(a.id)).toBe(made);
    });
  });

  // 0136: the secret is in the repository's config, which git makes readable by everyone on the computer.
  it.skipIf(process.platform === 'win32')('keeps the config that holds its secret from other users of the computer: made, at its start, its secret made anew, forked', async () => {
    const { dir, id } = repo();
    const config = join(dir, '.git', 'config');
    const open = () => statSync(config).mode & 0o077;
    expect(open()).not.toBe(0);
    const { ws, myKey } = await founded(id);
    expect(open()).toBe(0);
    // A workspace from before, its config as git made it: closed when the device starts (reconcile).
    chmodSync(config, 0o644);
    await id.reconcile();
    expect(open()).toBe(0);
    // Written again by git (a setting, a remote, the secret made anew): still closed.
    await id.setDeviceName('laptop');
    const b = inRecords(ws.id, bo, 'Bo');
    await id.takeRecords(b.records);
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'member' }, myKey);
    await id.adminOp({ t: 'revoke', group: 'workspace', who: b.person.id, cutoff: [] }, myKey);
    expect((await id.workspace())!.secret).not.toBe(ws.secret);
    expect(open()).toBe(0);
    // Forked: the secret of the one it came from is kept there too.
    chmodSync(config, 0o644);
    await new Git(dir).run(['commit', '-q', '--allow-empty', '-m', 'first'], { env: { GIT_AUTHOR_NAME: 'Ada', GIT_AUTHOR_EMAIL: 'ada@example.org', GIT_COMMITTER_NAME: 'Ada', GIT_COMMITTER_EMAIL: 'ada@example.org' } });
    await id.fork(await new Git(dir).out(['rev-parse', 'HEAD']));
    expect(await id.originSecret()).toMatch(/^[0-9a-f]{64}$/);
    expect(open()).toBe(0);
    // A device joining: closed before the secret is written.
    const other = repo();
    await other.id.adopt({ id: WS, secret: 'cd'.repeat(32), forkedFrom: null });
    expect(statSync(join(other.dir, '.git', 'config')).mode & 0o077).toBe(0);
  });

  it('announces each maker’s latest few links, so someone writing dozens pushes no one else’s out (0974)', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    await id.takeRecords(inRecords(ws.id, bo, 'Bo').records);
    const mine = decodeLink(await id.createLink(null, false));
    const now = Date.now();
    // Bo's device: forty links, dated a little ahead of this device's clock.
    const many = Array.from({ length: 40 }, (_, i) => signRecord({ kind: 'link', workspace: ws.id, subject: i.toString(16).padStart(16, '0'), topic: crypto.randomBytes(32).toString('hex'), at: now + 5 * 60_000 }, bo));
    expect(await id.takeRecords(many)).toHaveLength(40);
    const { topics } = await id.linkTopics(now);
    expect(topics).toContain(mine.topic);
    expect(topics).toHaveLength(9);
  });

  it('puts the links it makes on record, with their topic, announced while they let people in, and spent ones a while to say so (0677)', async () => {
    const { id } = repo();
    await id.found();
    const day = decodeLink(await id.createLink(24, false));
    const gone = decodeLink(await id.createLink(-1, false));
    const revoked = decodeLink(await id.createLink(null, true));
    await id.revokeLink(revoked.id);
    const { topics, next } = await id.linkTopics();
    // The revoked one, which never expires, for a week from when it was made: whoever tries it is told it was revoked.
    expect(topics.sort()).toEqual([day.topic, revoked.topic].sort());
    expect(next).toBe(day.expires);
    expect(gone.topic).not.toBe(day.topic);
    expect((await id.linkTopics(Date.now() + 8 * 24 * 3_600_000)).topics).toEqual([]);
  });

  it('makes invite links for one person or anyone, and knows those used up', async () => {
    const { id } = repo();
    await id.found();
    const once = decodeLink(await id.createLink(24, true));
    const anyone = decodeLink(await id.createLink(null, false));
    expect([once.once, anyone.once, anyone.expires]).toEqual([true, false, 0]);
    expect((await id.links()).map((l) => l.once)).toEqual([true, false]);
    await id.useLink(once.id);
    await id.revokeLink(anyone.id);
    expect((await id.revokedLinks()).sort()).toEqual([once.id, anyone.id].sort());
    expect(await id.usedLinks()).toEqual([once.id]);
  });
});

describe('signed commits', () => {
  it('name the device that made them, for this code and for git itself', async () => {
    const { dir, git } = repo();
    execFileSync('git', ['config', 'user.name', 'Ada'], { cwd: dir });
    execFileSync('git', ['config', 'user.email', 'ada@example.org'], { cwd: dir });
    writeFileSync(join(dir, 'notes.md'), '# Ünïcode notes\n');
    writeFileSync(join(dir, 'other.md'), 'not this one\n');
    const first = await commitSigned(git, ['notes.md'], 'First\n\nCo-authored-by: Bo <bo@example.org>\n', ada);
    expect(await new Git(dir).out(['rev-parse', 'HEAD'])).toBe(first);
    expect(await commitSigner(git, first)).toBe(hex(ada));
    // Only the paths given, as `git commit -- <paths>`; the index agrees, and the other file waits.
    expect(await new Git(dir).out(['ls-tree', '--name-only', 'HEAD'])).toBe('notes.md');
    expect(await new Git(dir).out(['status', '--porcelain'])).toBe('?? other.md');
    expect(await new Git(dir).out(['log', '-1', '--format=%an%n%B'])).toBe('Ada\nFirst\n\nCo-authored-by: Bo <bo@example.org>');
    writeFileSync(join(dir, 'notes.md'), '# Ünïcode notes, again\n');
    const signed = await commitSigned(git, ['notes.md'], 'Second', ada);
    expect(await new Git(dir).out(['rev-parse', 'HEAD^'])).toBe(first);
    expect(sshPublicKey(ada.publicKey)).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA/);
    await writeAllowedSigners(git, join(dir, '.git', 'kuraa', 'allowed_signers'), [{ name: 'ada-laptop', key: hex(ada) }]);
    const v = await new Git(dir).run(['verify-commit', signed], { allowFail: true });
    expect(v.code).toBe(0);
    expect(v.stderr).toContain('Good "git" signature for ada-laptop');
  });

  // The security audit of 2026-12-20, CK-4: the signature covers the commit without its armor, so an armor read
  // leniently made a commit of another id that verified all the same (a twin of a device's sealed tip).
  it('name no one for a twin of a signed commit, its signature armored another way (0971)', async () => {
    const { dir, git } = repo();
    execFileSync('git', ['config', 'user.name', 'Ada'], { cwd: dir });
    execFileSync('git', ['config', 'user.email', 'ada@example.org'], { cwd: dir });
    writeFileSync(join(dir, 'notes.md'), 'notes\n');
    const signed = await commitSigned(git, ['notes.md'], 'First', ada);
    expect(await commitSigner(git, signed)).toBe(hex(ada));
    const { payload, armored } = splitSignature((await git.rawCommit(signed))!)!;
    const lines = armored.split('\n');
    const blob = Buffer.from(lines.slice(1, -1).join(''), 'base64');
    const armor = (b: Buffer) => [lines[0], ...(b.toString('base64').match(/.{1,70}/g) ?? []), lines[lines.length - 1]].join('\n');
    // The blob's fields as sshSign writes them: its magic and version, then five strings.
    const fields: Buffer[] = [];
    for (let at = 10; at < blob.length; ) {
      const n = blob.readUInt32BE(at);
      fields.push(blob.subarray(at + 4, at + 4 + n));
      at += 4 + n;
    }
    const str = (b: Buffer | string) => {
      const bytes = Buffer.from(b);
      const n = Buffer.alloc(4);
      n.writeUInt32BE(bytes.length);
      return Buffer.concat([n, bytes]);
    };
    const withReserved = Buffer.concat([blob.subarray(0, 10), str(fields[0]!), str(fields[1]!), str('x'), str(fields[3]!), str(fields[4]!)]);
    const twins = [
      // A character base64 skips, in a line.
      [lines[0], `${lines[1]!.slice(0, 10)}*${lines[1]!.slice(10)}`, ...lines.slice(2)].join('\n'),
      // Bytes after the signature, armored as sshSign armors.
      armor(Buffer.concat([blob, Buffer.alloc(3)])),
      // The reserved field, which the signature does not cover, filled.
      armor(withReserved),
      // In one line, unwrapped.
      [lines[0], blob.toString('base64'), lines[lines.length - 1]].join('\n'),
      // A space after it.
      `${armored} `,
    ];
    const end = payload.indexOf('\n\n');
    for (const twin of twins) {
      const raw = Buffer.concat([payload.subarray(0, end + 1), Buffer.from(`gpgsig ${twin.split('\n').join('\n ')}\n`), payload.subarray(end + 1)]);
      const id = execFileSync('git', ['hash-object', '-t', 'commit', '-w', '--literally', '--stdin'], { cwd: dir, input: raw, encoding: 'utf8' }).trim();
      expect(id).not.toBe(signed);
      expect(await commitSigner(git, id)).toBeNull();
    }
    // Armored again as it was: the commit itself, signed.
    expect(armor(blob)).toBe(armored);
  });

  it('commit a file moved into a folder, though the index has already let go of where it was', async () => {
    // A move as the host makes one: the file renamed, both paths staged, then committed (signed when syncing).
    const { dir, git } = repo();
    execFileSync('git', ['config', 'user.name', 'Ada'], { cwd: dir });
    execFileSync('git', ['config', 'user.email', 'ada@example.org'], { cwd: dir });
    writeFileSync(join(dir, 'name.md'), '# Name\n');
    await commitSigned(git, ['name.md'], 'Create name.md', ada);
    mkdirSync(join(dir, 'sub'));
    renameSync(join(dir, 'name.md'), join(dir, 'sub', 'name.md'));
    await git.stage(['name.md', 'sub/name.md']);
    await commitSigned(git, ['name.md', 'sub/name.md'], 'Move name.md to sub/', ada);
    expect(await new Git(dir).out(['ls-tree', '-r', '--name-only', 'HEAD'])).toBe('sub/name.md');
    expect(await new Git(dir).out(['status', '--porcelain'])).toBe('');
    // A file staged but never committed, moved away: nothing of it is left behind.
    writeFileSync(join(dir, 'draft.md'), 'draft\n');
    await new Git(dir).run(['add', '--', 'draft.md']);
    renameSync(join(dir, 'draft.md'), join(dir, 'sub', 'draft.md'));
    await git.stage(['draft.md', 'sub/draft.md']);
    await commitSigned(git, ['draft.md', 'sub/draft.md'], 'Move draft.md to sub/', ada);
    expect((await new Git(dir).out(['ls-tree', '-r', '--name-only', 'HEAD'])).split('\n')).toEqual(['sub/draft.md', 'sub/name.md']);
    expect(await new Git(dir).out(['status', '--porcelain'])).toBe('');
  });

  it('are not taken for another device’s', async () => {
    const { dir, git } = repo();
    execFileSync('git', ['config', 'user.name', 'A'], { cwd: dir });
    execFileSync('git', ['config', 'user.email', 'a@b'], { cwd: dir });
    writeFileSync(join(dir, 'x.md'), 'x\n');
    const signed = await commitSigned(git, ['x.md'], 'x', bo);
    expect(await commitSigner(git, signed)).toBe(hex(bo));
    expect(await commitSigner(git, signed)).not.toBe(hex(ada));
    const unsigned = await new Git(dir).out(['commit-tree', `${signed}^{tree}`, '-m', 'y'], { env: { GIT_AUTHOR_NAME: 'A', GIT_AUTHOR_EMAIL: 'a@b', GIT_COMMITTER_NAME: 'A', GIT_COMMITTER_EMAIL: 'a@b' } });
    expect(await commitSigner(git, unsigned)).toBeNull();
  });
});

describe('records read while they are written', () => {
  it('are never found half written: the policy stays founded while records are taken (0075)', { timeout: 60_000 }, async () => {
    const { id } = repo();
    const { ws } = await founded(id);
    const before = (await id.records()).length;
    const taking = Array.from({ length: 300 }, () => eventRecords(ws.id, identity())).flat();
    let reading = true;
    let least = Infinity;
    let unfounded = 0;
    const reader = (async () => {
      while (reading) {
        least = Math.min(least, (await id.records()).length);
        if (!(await id.policy()).founded) unfounded++;
        await new Promise((resolve) => setImmediate(resolve));
      }
    })();
    for (let i = 0; i < taking.length; i += 10) await id.takeRecords(taking.slice(i, i + 10));
    reading = false;
    await reader;
    expect(least).toBeGreaterThanOrEqual(before);
    expect(unfounded).toBe(0);
    expect((await id.records()).length).toBeGreaterThan(before);
  });
});

describe('the records’ count (0831 R3)', () => {
  /** Records from as many devices, each saying it signs with a key of its own: none says the same as another. */
  const pool = Array.from({ length: 12 }, () => {
    const device = crypto.keyPair();
    const key = crypto.keyPair();
    return signRecord({ kind: 'signs', workspace: WS, subject: hex(key), proof: sign(signsMessage(hex(device)), key, 'device') }, device);
  });
  type Step = { k: 'keep'; i: number } | { k: 'drop'; i: number } | { k: 'batch'; is: number[] } | { k: 'elsewhere'; is: number[] } | { k: 'gone' };
  const at = fc.nat({ max: pool.length - 1 });
  const step: fc.Arbitrary<Step> = fc.oneof(
    fc.record({ k: fc.constant('keep' as const), i: at }),
    fc.record({ k: fc.constant('drop' as const), i: at }),
    fc.record({ k: fc.constant('batch' as const), is: fc.array(at, { maxLength: 4 }) }),
    fc.record({ k: fc.constant('elsewhere' as const), is: fc.array(at, { maxLength: 6 }) }),
    fc.constant({ k: 'gone' as const }),
  );

  it('the same count is always the same records, a list handed out never changes, and a change by another process is counted', async () => {
    let n = 0;
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 25 }), async (steps) => {
        const dir = mkdtempSync(join(tmpdir(), 'kuraa-count-'));
        try {
          const store = new RecordStore(dir);
          const file = join(dir, 'records.json');
          const seen = new Map<number, string>();
          let held: MemberRecord[] = [];
          const sigs = (l: readonly MemberRecord[]) => l.map((r) => r.sig).sort().join();
          const check = async () => {
            const list = await store.records();
            expect(Object.isFrozen(list)).toBe(true);
            expect(store.generationOf(list)).toBe(store.generation);
            expect(sigs(list)).toBe(sigs(held));
            const was = seen.get(store.generation);
            if (was !== undefined) expect(sigs(list)).toBe(was);
            seen.set(store.generation, sigs(list));
          };
          for (const s of steps) {
            const before = await store.records();
            const had = sigs(before);
            const counted = store.generation;
            if (s.k === 'keep') {
              if (await store.keepRecord(pool[s.i]!)) held = [...held, pool[s.i]!];
            } else if (s.k === 'drop') {
              await store.drop(new Set(before.filter((r) => r.sig === pool[s.i]!.sig)));
              held = held.filter((r) => r.sig !== pool[s.i]!.sig);
            } else if (s.k === 'batch') {
              await store.batch(async () => {
                for (const i of s.is) if (await store.keepRecord(pool[i]!)) held = [...held, pool[i]!];
              });
            } else if (s.k === 'elsewhere') {
              // Another process (the CLI) writes the file: a time of its own, so its stamp differs whatever its size.
              held = [...new Map(s.is.map((i) => [i, pool[i]!])).values()];
              writeFileSync(file, JSON.stringify(held));
              const t = new Date(Date.UTC(2020, 0, 1) + ++n * 1000);
              utimesSync(file, t, t);
            } else {
              // Another process removes the file: none, and the next record kept is kept alone (not the ones it had).
              rmSync(file, { force: true });
              held = [];
            }
            // A list handed out before stays as it was.
            expect(sigs(before)).toBe(had);
            await check();
            if (sigs(await store.records()) !== had) expect(store.generation).not.toBe(counted);
          }
          // Asked again with nothing changed: the same list, the same count.
          const again = store.generation;
          expect(await store.records()).toBe(await store.records());
          expect(store.generation).toBe(again);
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      }),
      { seed: Number(process.env.KURAA_FUZZ_SEED ?? 831), numRuns: Number(process.env.KURAA_FUZZ_RUNS ?? 60) },
    );
  });

  it('a policy asked again is the one worked out, until something it is worked out from changes', async () => {
    const { id, dir } = repo();
    const { myKey } = await founded(id);
    const first = await id.policy();
    expect(await id.policy()).toBe(first);
    // What changes none of its operations (this device's acknowledgement) keeps it.
    expect(await id.acknowledge()).toBe(true);
    expect(await id.policy()).toBe(first);
    // An operation made: worked out again.
    const b = identity();
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.id, role: 'member' }, myKey);
    const second = await id.policy();
    expect(second).not.toBe(first);
    expect(second.role(b.id)).toBe('member');
    // The records written by another process (the CLI) as they were before it: as the file has them.
    const file = join(dir, '.git', 'kuraa', 'records.json');
    writeFileSync(file, JSON.stringify((await id.records()).filter((r) => !(r.kind === 'policy' && r.op?.t === 'grant' && r.op.who === b.id))));
    const t = new Date(Date.UTC(2020, 0, 1));
    utimesSync(file, t, t);
    expect((await id.policy()).role(b.id)).toBeNull();
    expect((await id.policy()).heads).toEqual(first.heads);
  });
});
