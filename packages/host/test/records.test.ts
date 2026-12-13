// Membership as signed records, taken from every member, and commits signed for
// attribution (docs/decisions/0031-signed-membership.md, 0038-equal-peers.md).
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { HELD_HERE } from '../src/peers/policyMaking.js';
import { decodeLink } from '../src/peers/invite.js';
import { heldMessage, judge, keyNameMessage, readRecord, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, witnessMessage, type Standing } from '../src/peers/records.js';
import { createPerson, exportPerson, importPerson, readPerson, readRecoveryLine, recoverPerson, recoveryLine, recoverySaved, recoveryState, renamePerson } from '../src/peers/person.js';
import { eventHash, identityId, incept, move, readEvent, rotate, type KeyEvent } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { keyFromSecret } from '../src/keys.js';
import { DEVICE_RULES } from '../src/peers/policy.js';
import { makeOp } from '../src/peers/policyOps.js';
import { commitSigned, commitSigner, sshPublicKey, writeAllowedSigners } from '../src/signing.js';
import { Git } from '../src/git.js';
import { repositoryAt } from '../src/repositoryAt.js';
import type { Repository } from '../src/repository.js';

const WS = 'ab'.repeat(16);
const ada = crypto.keyPair();
const bo = crypto.keyPair();
const cy = crypto.keyPair();
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

const standing = (over: Partial<Standing> = {}): Standing => ({
  workspace: WS, self: hex(ada), members: new Set([hex(bo), hex(cy)]), removed: new Set(), managers: null, ...over,
});

describe('signed records', () => {
  it('are refused with a name or workspace that holds their signed text’s separator, which could be read two ways (0361)', () => {
    const at = Date.now();
    // Signed as a device would have signed it by joining the fields by hand.
    const text = (name: string, workspace = WS) => ['kuraa-record', 1, 'add', workspace, 'ee'.repeat(32), name, hex(bo), at, '', '', ''].join('\0');
    const made = (name: string, workspace = WS) => ({ v: 1, kind: 'add', workspace, subject: 'ee'.repeat(32), name, by: hex(bo), at, sig: sign(Buffer.from(text(name, workspace)), bo) });
    expect(readRecord(made('Desk'))).not.toBeNull();
    expect(readRecord(made(`Desk\0${hex(cy)}`))).toBeNull();
    expect(readRecord(made('Desk', `${WS}\0x`))).toBeNull();
    // Nor made: what is signed is never a text that could be read two ways.
    expect(() => signRecord({ kind: 'add', workspace: WS, subject: 'ee'.repeat(32), name: 'a\0b' }, bo)).toThrow('NUL');
  });

  it('are taken only as signed, for this workspace; those not signed in themselves, only from a device in it', () => {
    const r = signRecord({ kind: 'secret', workspace: WS, subject: 'ee'.repeat(32) }, bo);
    expect(readRecord(JSON.parse(JSON.stringify(r)))).toEqual(r);
    // Changed after signing: not a record.
    expect(readRecord({ ...r, subject: 'ff'.repeat(32) })).toBeNull();
    expect(judge(r, standing())).toBe('take');
    // Another workspace's, or from a device out: refused. From a device not known to be in yet: later.
    expect(judge(signRecord({ kind: 'secret', workspace: 'cd'.repeat(16), subject: 'ee'.repeat(32) }, bo), standing())).toBe('refuse');
    expect(judge(r, standing({ removed: new Set([hex(bo)]) }))).toBe('refuse');
    expect(judge(r, standing({ members: new Set() }))).toBe('wait');
    // Signed in itself (0072): a device's key, a person's word, the policy; taken from a device not known yet, which is how it comes to be known.
    const signs = signRecord({ kind: 'signs', workspace: WS, subject: hex(cy), proof: sign(signsMessage(hex(bo)), cy) }, bo);
    expect(judge(signs, standing({ members: new Set() }))).toBe('take');
  });

  it('that removed a device before (0072: none made now) are taken only from an admin’s device, or one of the same person’s (0066, 0068)', () => {
    const remove = signRecord({ kind: 'remove', workspace: WS, subject: hex(cy) }, bo);
    const secret = signRecord({ kind: 'secret', workspace: WS, subject: 'ee'.repeat(32) }, bo);
    // No policy yet: every member's word counts (0038).
    expect(judge(remove, standing())).toBe('take');
    // Bo's device is not an admin's: waiting (the policy that makes him one may come); Cy's is.
    expect(judge(remove, standing({ managers: new Set([hex(cy)]) }))).toBe('wait');
    expect(judge(remove, standing({ managers: new Set([hex(bo)]) }))).toBe('take');
    // A person removes their own computer, admin or not (0068): Bo's device removes Cy's only if both are the same person's.
    expect(judge(remove, standing({ managers: new Set(), persons: new Map([[hex(bo), 'p1'], [hex(cy), 'p1']]) }))).toBe('take');
    expect(judge(remove, standing({ managers: new Set(), persons: new Map([[hex(bo), 'p1'], [hex(cy), 'p2']]) }))).toBe('wait');
    // An admin's computer (Cy's): an admin removes it only as the owner (0070).
    expect(judge(remove, standing({ managers: new Set([hex(bo), hex(cy)]), adminDevices: new Set([hex(bo), hex(cy)]), assigners: new Set() }))).toBe('wait');
    expect(judge(remove, standing({ managers: new Set([hex(bo), hex(cy)]), adminDevices: new Set([hex(bo), hex(cy)]), assigners: new Set([hex(bo)]) }))).toBe('take');
    // The new secret that goes with a removal is any member's to make.
    expect(judge(secret, standing({ managers: new Set([hex(cy)]), persons: new Map([[hex(bo), 'p1']]) }))).toBe('take');
    // But a person's device's: not a server's, which is no one's (0099).
    expect(judge(secret, standing({ managers: new Set([hex(cy)]), persons: new Map([[hex(cy), 'p2']]) }))).toBe('refuse');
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
    const signs = signRecord({ kind: 'signs', workspace: ws.id, subject: hex(boKey), proof: sign(signsMessage(hex(bo)), boKey) }, bo);
    // A device cannot claim a key it does not hold: the key's own signature is missing.
    expect(readRecord(signRecord({ kind: 'signs', workspace: ws.id, subject: hex(boKey), proof: sign(signsMessage(hex(bo)), mallory) }, bo))).toBeNull();
    const vouch = vouchFor(ws.id, boKey, boIdentity, 'Bo');
    // No one vouches for a key in another's name, nor claims another's key: both the identity and the key sign.
    expect(readRecord({ ...vouch, proof: sign(vouchMessage(hex(boKey), boIdentity.id, 'Bo'), mallory) })).toBeNull();
    expect(readRecord({ ...vouch, keyProof: undefined })).toBeNull();
    // Signed by a key that is not the identity's: on record, but it counts for nothing.
    const imposter = vouchFor(ws.id, boKey, { ...boIdentity, key: mallory }, 'Mallory');
    await id.takeRecords([...eventRecords(ws.id, boIdentity), signs, imposter]);
    expect(await id.personOf(hex(bo))).toBeNull();
    // Records from before identities had logs (no key named) are not records.
    expect(readRecord(signRecord({ kind: 'vouch', workspace: ws.id, subject: hex(boKey), person: hex(boIdentity.key), name: 'Bo', proof: sign(vouchMessage(hex(boKey), hex(boIdentity.key), 'Bo'), boIdentity.key), keyProof: sign(vouchMessage(hex(boKey), hex(boIdentity.key), 'Bo'), boKey) }, bo))).toBeNull();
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
    expect(readRecord({ ...revoke, proof: sign(revokeKeyMessage(hex(boKey)), mallory) })).toBeNull();
    await id.takeRecords([revoke]);
    expect(await id.personOf(hex(boKey))).toBeNull();
    expect(await id.personOf(hex(bo))).toBeNull();
    expect(await id.people()).toEqual([]);
  });

  it('a browser’s key named by its identity in its vouch, for every device to read (0550)', async () => {
    const { id } = repo();
    const ws = await id.found();
    const browser = crypto.keyPair();
    const seat = crypto.keyPair();
    const boIdentity = identity();
    const mallory = crypto.keyPair();
    const named = (signer: { secretKey: Buffer }, o: { keyName?: string; seat?: string; keyNameProof?: string } = {}) => {
      const v = vouchFor(ws.id, browser, boIdentity, 'Bo');
      const { sig: _sig, by: _by, v: _v, ...body } = v;
      return signRecord({ ...body, keyName: 'Safari, on example.org', seat: hex(seat), keyNameProof: sign(keyNameMessage(hex(browser), boIdentity.id, 'Safari, on example.org', hex(seat)), signer), ...o }, bo);
    };
    expect(readRecord(named(boIdentity.key))).not.toBeNull();
    // Only the identity says what its key is; a name needs its proof, and a seat its name.
    expect(readRecord(named(mallory))).toBeNull();
    expect(readRecord(named(boIdentity.key, { keyNameProof: undefined }))).toBeNull();
    expect(readRecord(named(boIdentity.key, { keyName: undefined, keyNameProof: undefined }))).toBeNull();
    // Said as approved before it was signed: named afterwards by the identity, from the vouch as it was.
    await id.takeRecords([...eventRecords(ws.id, boIdentity), vouchFor(ws.id, browser, boIdentity, 'Bo')]);
    expect((await id.keysOf(boIdentity.id)).keys).toEqual([{ key: hex(browser), devices: [], held: false, said: null }]);
    const proof = sign(keyNameMessage(hex(browser), boIdentity.id, 'Firefox, on example.org', hex(seat)), boIdentity.key);
    expect(await id.nameKey(boIdentity.id, hex(boIdentity.key), hex(browser), 'Firefox, on example.org', hex(seat), proof)).toBe(true);
    expect((await id.keysOf(boIdentity.id)).keys).toEqual([{ key: hex(browser), devices: [], held: false, said: { name: 'Firefox, on example.org', seat: hex(seat) } }]);
    expect((await id.personOf(hex(browser)))?.name).toBe('Bo');
    // Said once; and not for a key no vouch here is for.
    expect(await id.nameKey(boIdentity.id, hex(boIdentity.key), hex(browser), 'Firefox, on example.org', hex(seat), proof)).toBe(false);
    expect(await id.nameKey(boIdentity.id, hex(boIdentity.key), hex(mallory), 'Firefox, on example.org', hex(seat), proof)).toBe(false);
  });

  it('a key whose holder vouched for it in two names is no one’s', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const key = crypto.keyPair();
    const one = identity();
    const two = identity();
    await id.takeRecords([...eventRecords(ws.id, one), ...eventRecords(ws.id, two), vouchFor(ws.id, key, one, 'One')]);
    expect((await id.personOf(hex(key)))?.name).toBe('One');
    await id.takeRecords([vouchFor(ws.id, key, two, 'Two')]);
    expect(await id.personOf(hex(key))).toBeNull();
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

  it('an identity: made, exported, imported on another computer, vouching there for that computer’s key', async () => {
    const one = join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');
    const two = join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');
    const made = await createPerson('Ada Lovelace', one);
    await expect(createPerson('Ada again', one)).rejects.toThrow('already');
    expect(exportPerson(made)).toMatch(/^kuraa-id:/);
    const there = await importPerson(exportPerson(made), two);
    // Only kuraa-id: lines.
    await expect(importPerson(exportPerson(made).replace(/^kuraa-id:/, 'kuraa-person:'), two)).rejects.toThrow('Not an identity');
    expect(there.publicKey.equals(made.publicKey)).toBe(true);
    expect(there.id).toBe(made.id);
    expect((await readPerson(two))?.name).toBe('Ada Lovelace');
    const { id } = repo();
    await id.found();
    const key = crypto.keyPair();
    await id.signsWith(key);
    await id.vouch(made, key);
    await id.vouch(made, key);
    const me = hex(await id.deviceKey());
    expect(await id.personOf(me)).toEqual({ key: made.id, name: 'Ada Lovelace' });
    expect((await id.records()).filter((r) => r.kind === 'vouch')).toHaveLength(1);
    expect((await id.records()).filter((r) => r.kind === 'key-event')).toHaveLength(1);
  });

  it('an identity renamed (0292): its file keeps its keys, and every key of theirs goes by the latest name said for any', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'kuraa-person-')), 'person.json');
    const made = await createPerson('Peter', file);
    const { id } = repo();
    await id.found();
    const [laptop, desk] = [crypto.keyPair(), crypto.keyPair()];
    await id.vouch(made, laptop);
    await id.vouch(made, desk);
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
    await id.vouch(renamed, laptop);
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
    await id.vouch({ name: 'Ada', ...adaP.key, id: adaP.id, events: adaP.events }, adaKey);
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
    expect(policy.clashes).toEqual([{ lost: out.id, won: null, why: 'refused', refused: 'ownersOnly' }]);
    const { clashWords } = await import('../src/peers/clashes.js');
    const names = new Map([[me.id, 'Ada'], [b.person.id, 'Bo'], [c.person.id, 'Cy']]);
    const [said] = await clashWords(policy, await id.policyEntries(), (k) => id.personOfKey(k), names, me.id, (k) => k);
    expect(said).toMatchObject({ lost: out.id, redo: true, words: 'Bo took Cy out: it did not count, as only the owner makes and unmakes admins, and takes out a server' });
    // Bo, an admin but not the owner, may not make it again.
    expect((await clashWords(policy, await id.policyEntries(), (k) => id.personOfKey(k), names, b.person.id, (k) => k))[0]!.redo).toBe(false);
    await id.redo(out.id, myKey, []);
    expect((await id.policy()).role(c.person.id)).toBeNull();
    await expect(id.redo('ab'.repeat(32), myKey, [])).rejects.toThrow('No such change');
  });
});

describe('records of kinds no longer made (0078, 0163)', () => {
  it('are refused cleanly: an attestation, a trustee rotation, a rotation from before naming trustees', () => {
    // An attestation, as an older device would pass one on.
    const attestation = { v: 1, id: 'aa'.repeat(32), claim: 'email:bo@uni.edu', verifier: hex(cy), at: 1, expires: 2, sig: 'ab'.repeat(64) };
    const attest = signRecord({ kind: 'attest' as never, workspace: WS, subject: 'aa'.repeat(32), ...({ attestation } as object) }, bo);
    expect(readRecord(JSON.parse(JSON.stringify(attest)))).toBeNull();
    expect(judge(signRecord({ kind: 'secret', workspace: WS, subject: 'ee'.repeat(32) }, bo), standing())).toBe('take');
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
    expect((await id.cutKeys()).size).toBe(0);
    const heads = ['cd'.repeat(20)];
    await id.takeRecords([signRecord({ kind: 'revoke-key', workspace: ws.id, subject: hex(stolen), person: bo1.id, personKey: hex(bo2.key), proof: sign(revokeKeyMessage(hex(stolen)), bo2.key), heads }, bo)]);
    expect(await id.droppedKeys(bo1.id)).toEqual([]);
    expect(await id.cutKeys()).toEqual(new Map([[hex(stolen), { person: bo1.id, heads }]]));
    // A cutoff's heads are signed with the record: changed after, not a record.
    const r = (await id.records()).find((x) => x.kind === 'revoke-key')!;
    expect(readRecord({ ...r, heads: ['ef'.repeat(20)] })).toBeNull();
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
    // Bo's device is her seat here (it signs with a key her identity vouched for), passing on what her browser said.
    const seat = crypto.keyPair();
    const present = crypto.keyPair();
    const other = crypto.keyPair();
    await id.takeRecords([...eventRecords(ws.id, ada), signsWith(ws.id, seat), vouchFor(ws.id, seat, ada, 'Ada'), vouchFor(ws.id, present, ada, 'Ada'), vouchFor(ws.id, other, ada, 'Ada')]);
    const heads = ['cd'.repeat(20)];
    // Its word about another key: the proof is not that key's, so not a record.
    expect(readRecord(signRecord({ kind: 'revoke-key', workspace: ws.id, subject: hex(other), person: ada.id, personKey: hex(other), proof: sign(revokeKeyMessage(hex(other)), present), heads }, bo))).toBeNull();
    await id.takeRecords([signRecord({ kind: 'revoke-key', workspace: ws.id, subject: hex(present), person: ada.id, personKey: hex(present), proof: sign(revokeKeyMessage(hex(present)), present), heads }, bo)]);
    expect(await id.cutKeys()).toEqual(new Map([[hex(present), { person: ada.id, heads }]]));
  });

  it('says a device lost or stolen in the revocation itself (0454), under the record’s signature', () => {
    const p = identity();
    const key = crypto.keyPair();
    const lost = signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key), lost: true }, bo);
    expect(readRecord(lost)).toMatchObject({ lost: true });
    // Said or unsaid after it was signed: not a record.
    expect(readRecord({ ...lost, lost: undefined })).toBeNull();
    const plain = revokeFor(WS, key, p);
    expect(readRecord({ ...plain, lost: true })).toBeNull();
  });
});

describe('two recoveries at one place (0453, H2; 0454)', () => {
  /** A signing key's word that it witnessed `e`. */
  const witnessed = (ws: string, id: string, e: KeyEvent, key: { publicKey: Buffer; secretKey: Buffer }) =>
    signRecord({ kind: 'witness', workspace: ws, subject: eventHash(e), person: id, signer: hex(key), proof: sign(witnessMessage(id, eventHash(e)), key) }, bo);

  it('are settled by the person’s devices as witnesses: the one more of them witnessed; even, a dispute', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const ada = identity();
    const [laptop, phone, tablet, thief] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    await id.takeRecords([...eventRecords(ws.id, ada), ...[laptop, phone, tablet].map((k) => vouchFor(ws.id, k, ada, 'Ada'))]);
    // Her recovery, and one by whoever took a device with her recovery key on it: two at one place.
    const keep = [laptop, phone, tablet].map(hex);
    const hers = rotate(ada.events, ada.recovery, crypto.keyPair(), keep);
    // A thief who keeps her devices too, so that they may count for theirs (0473: a witness counts only where kept).
    const theirs = rotate(ada.events, ada.recovery, crypto.keyPair(), [...keep, hex(thief)], hers.at + 1);
    await id.takeRecords([hers, theirs].map((e) => signRecord({ kind: 'key-event', workspace: ws.id, subject: ada.id, event: e }, bo)));
    expect((await id.identityState(ada.id))?.disputed).toBe(true);
    // A witness record is the signer's word: another key's signature over it is none.
    expect(readRecord(signRecord({ kind: 'witness', workspace: ws.id, subject: eventHash(hers), person: ada.id, signer: hex(laptop), proof: sign(witnessMessage(ada.id, eventHash(hers)), phone) }, bo))).toBeNull();
    // One each: even, still a dispute. A key the thief made counts for nothing (no key of hers vouched for it).
    await id.takeRecords([witnessed(ws.id, ada.id, hers, laptop), witnessed(ws.id, ada.id, theirs, phone), witnessed(ws.id, ada.id, theirs, thief)]);
    expect((await id.identityState(ada.id))?.disputed).toBe(true);
    // A third of her devices: hers.
    await id.takeRecords([witnessed(ws.id, ada.id, hers, tablet)]);
    const settled = (await id.identityState(ada.id))!;
    expect(settled.disputed).toBe(false);
    expect(settled.current).toBe(hex(ada.recovery));
    expect(eventHash(settled.events.at(-1)!)).toBe(eventHash(hers));
    // A key that witnessed both counts for neither: even again.
    await id.takeRecords([witnessed(ws.id, ada.id, theirs, tablet)]);
    expect((await id.identityState(ada.id))?.disputed).toBe(true);
  });

  it('count a device only for a recovery that keeps it (0473, H2): one it dropped is no witness of it', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const ada = identity();
    const [laptop, phone, tablet] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    await id.takeRecords([...eventRecords(ws.id, ada), ...[laptop, phone, tablet].map((k) => vouchFor(ws.id, k, ada, 'Ada'))]);
    // Her phone was stolen with her recovery key: her recovery drops it, the thief's keeps it alone.
    const hers = rotate(ada.events, ada.recovery, crypto.keyPair(), [hex(laptop), hex(tablet)]);
    const theirs = rotate(ada.events, ada.recovery, crypto.keyPair(), [hex(phone)], hers.at + 1);
    await id.takeRecords([hers, theirs].map((e) => signRecord({ kind: 'key-event', workspace: ws.id, subject: ada.id, event: e }, bo)));
    // Her laptop saw the thief's first, which drops it: no witness of it. The phone and her tablet: one each, a dispute
    // (the thief's, before, by two to one).
    await id.takeRecords([witnessed(ws.id, ada.id, theirs, phone), witnessed(ws.id, ada.id, theirs, laptop), witnessed(ws.id, ada.id, hers, tablet)]);
    expect((await id.identityState(ada.id))?.disputed).toBe(true);
  });

  it('count no key a server holds (0473, M1), and each witness once, whoever passes it on (M2)', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    await id.addRemote(hex(cy), 'cy');
    const ada = identity();
    const [laptop, seat] = [crypto.keyPair(), crypto.keyPair()];
    const m = vouchMessage(hex(seat), ada.id, 'Ada', true);
    const seatVouch = signRecord({ kind: 'vouch', workspace: ws.id, subject: hex(seat), person: ada.id, personKey: hex(ada.key), name: 'Ada', proof: sign(m, ada.key), keyProof: sign(m, seat), held: true }, bo);
    await id.takeRecords([...eventRecords(ws.id, ada), vouchFor(ws.id, laptop, ada, 'Ada'), seatVouch]);
    const keep = [hex(laptop), hex(seat)];
    const hers = rotate(ada.events, ada.recovery, crypto.keyPair(), keep);
    const theirs = rotate(ada.events, ada.recovery, crypto.keyPair(), keep, hers.at + 1);
    await id.takeRecords([hers, theirs].map((e) => signRecord({ kind: 'key-event', workspace: ws.id, subject: ada.id, event: e }, bo)));
    // The server's seat witnesses the thief's: no more than none, so her laptop's settles it.
    await id.takeRecords([witnessed(ws.id, ada.id, theirs, seat), witnessed(ws.id, ada.id, hers, laptop)]);
    expect(eventHash((await id.identityState(ada.id))!.events.at(-1)!)).toBe(eventHash(hers));
    // Her laptop's word passed on again, by another device: not kept twice.
    const before = (await id.records()).filter((r) => r.kind === 'witness').length;
    const again = signRecord({ kind: 'witness', workspace: ws.id, subject: eventHash(hers), person: ada.id, signer: hex(laptop), proof: sign(witnessMessage(ada.id, eventHash(hers)), laptop) }, cy);
    await id.takeRecords([again]);
    expect((await id.records()).filter((r) => r.kind === 'witness').length).toBe(before);
  });
});

describe('two moves at one place (0473, H1)', () => {
  const witnessed = (ws: string, id: string, e: KeyEvent, key: { publicKey: Buffer; secretKey: Buffer }) =>
    signRecord({ kind: 'witness', workspace: ws, subject: eventHash(e), person: id, signer: hex(key), proof: sign(witnessMessage(id, eventHash(e)), key) }, bo);

  it('are not taken by a key moved from, vouching for keys of its own; and her recovery after her move takes it back', async () => {
    const { id } = repo();
    const ws = await id.found();
    await id.addRemote(hex(bo), 'bo');
    const ada = identity();
    const [laptop, phone] = [crypto.keyPair(), crypto.keyPair()];
    await id.takeRecords([...eventRecords(ws.id, ada), ...[laptop, phone].map((k) => vouchFor(ws.id, k, ada, 'Ada'))]);
    // She moves her identity to her laptop; whoever kept a copy of the key she moved from moves it too, at the same place.
    const mine = crypto.keyPair();
    const hers = await move(ada.events, edSigner(ada.key), edSigner(mine), [hex(laptop), hex(phone)]);
    const stolen = crypto.keyPair();
    const fresh = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const theirs = await move(ada.events, edSigner(ada.key), edSigner(stolen), [hex(laptop), hex(phone), ...fresh.map(hex)], hers.at + 1);
    await id.takeRecords([hers, theirs].map((e) => signRecord({ kind: 'key-event', workspace: ws.id, subject: ada.id, event: e }, bo)));
    // Keys of the thief's, vouched for by the key moved from as if before the move, witness theirs; her devices, hers.
    await id.takeRecords([...fresh.map((k) => vouchFor(ws.id, k, ada, 'Ada')), ...fresh.map((k) => witnessed(ws.id, ada.id, theirs, k))]);
    await id.takeRecords([witnessed(ws.id, ada.id, hers, laptop)]);
    const state = (await id.identityState(ada.id))!;
    expect(state.disputed).toBe(false);
    expect(state.current).toBe(hex(mine));
    // A thief keeping none of her devices leaves it in dispute; her recovery, made after her own move, ends it.
    const lone = await move(ada.events, edSigner(ada.key), edSigner(crypto.keyPair()), fresh.map(hex), hers.at + 2);
    await id.takeRecords([signRecord({ kind: 'key-event', workspace: ws.id, subject: ada.id, event: lone }, bo), ...fresh.map((k) => witnessed(ws.id, ada.id, lone, k))]);
    expect((await id.identityState(ada.id))?.disputed).toBe(true);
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
    expect(readRecoveryLine(line!)).toEqual({ id: (await readPerson(f))!.id, name: 'Ada' });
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
    // On another computer, taken from this one: the recovery key is wherever the identity was made, never missing.
    const other = file();
    await importPerson(exportPerson(made), other);
    expect(await recoveryState(other)).toBe('saved');
  });

  it('keeps a recovery’s next key though it stops between writing the identity and putting the key in place (0453, M4)', async () => {
    const first = file();
    await createPerson('Ada', first);
    const line = (await recoveryLine(first))!;
    const second = file();
    const p = await recoverPerson(line, [], second);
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
    const p = await recoverPerson(line, [kept, revokedHere], second, [takenBack]);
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
    await expect(recoverPerson(line, [], second)).rejects.toThrow('used before');
    // The first computer's copy, found again, is older: copying the new one there replaces it.
    const back = await importPerson(exportPerson(p), first);
    expect(back.publicKey.equals(p.publicKey)).toBe(true);
    expect(await importPerson(exportPerson(made), first)).toMatchObject({ id: made.id, events: p.events });
  });

  it('keeps the recovery key here when the identity’s line after a move is pasted, as it still waits for that key (0473, M3)', async () => {
    const f = file();
    const made = await createPerson('Ada', f);
    expect(await recoveryState(f)).toBe('here');
    // Moved to a key on another device of hers; its line pasted here: the move keeps the recovery key's commitment.
    const to = crypto.keyPair();
    const mv = await move(made.events, edSigner({ publicKey: made.publicKey, secretKey: made.secretKey! }), edSigner(to), []);
    await importPerson(exportPerson({ ...made, publicKey: to.publicKey, secretKey: to.secretKey, events: [...made.events, mv] }), f);
    expect(await recoveryState(f)).toBe('here');
    expect(readdirSync(dirname(f)).some((n) => n.startsWith('recovery.json.replaced-'))).toBe(false);
  });

  it('takes no key whose public half is not its secret’s (0473, L2)', () => {
    const k = crypto.keyPair();
    expect(keyFromSecret(k.secretKey.toString('hex'))?.publicKey.equals(k.publicKey)).toBe(true);
    const other = crypto.keyPair();
    expect(keyFromSecret(Buffer.concat([k.secretKey.subarray(0, 32), other.publicKey]).toString('hex'))).toBeNull();
  });

  it('gives an identity kept before logs one, the same for every process upgrading it at once', async () => {
    const f = file();
    const k = crypto.keyPair();
    writeFileSync(f, JSON.stringify({ name: 'Old', publicKey: hex(k), secretKey: k.secretKey.toString('hex') }));
    const [a, b] = await Promise.all([readPerson(f), readPerson(f)]);
    expect(a!.id).toBe(b!.id);
    expect(a!.publicKey.equals(k.publicKey)).toBe(true);
    expect((await readPerson(f))!.id).toBe(a!.id);
    expect(await recoveryState(f)).toBe('here');
    // Lines copied by an older kuraa (no log) are refused, to be copied again.
    const old = `kuraa-id:${Buffer.from(JSON.stringify({ name: 'Old', secretKey: k.secretKey.toString('hex') })).toString('base64url')}`;
    await expect(importPerson(old, file())).rejects.toThrow('older kuraa');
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

function vouchFor(ws: string, key: { publicKey: Buffer; secretKey: Buffer }, p: Pick<TestIdentity, 'id' | 'key'>, name: string, at?: number) {
  const m = vouchMessage(hex(key), p.id, name);
  return signRecord({ kind: 'vouch', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), name, proof: sign(m, p.key), keyProof: sign(m, key), at }, bo);
}

/** Bo's device says it signs with this key. */
const signsWith = (ws: string, key: { publicKey: Buffer; secretKey: Buffer }) =>
  signRecord({ kind: 'signs', workspace: ws, subject: hex(key), proof: sign(signsMessage(hex(bo)), key) }, bo);

const revokeFor = (ws: string, key: { publicKey: Buffer }, p: TestIdentity) =>
  signRecord({ kind: 'revoke-key', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key) }, bo);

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
  await id.vouch({ name: 'Ada', ...me.key, id: me.id, events: me.events }, myKey);
  await id.ensureGenesis(me.id, myKey, true);
  return { ws, me, myKey };
}

/** What makes a device in (0072): it signs with a key its person vouched for, and the person is in the policy. All signed in themselves, passed on by `device`. */
function inRecords(ws: string, device: typeof bo, name: string) {
  const p = identity();
  const key = crypto.keyPair();
  const m = vouchMessage(hex(key), p.id, name);
  return {
    person: p,
    key,
    records: [
      ...p.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: p.id, event: e }, device)),
      signRecord({ kind: 'signs', workspace: ws, subject: hex(key), proof: sign(signsMessage(hex(device)), key), name: name.toLowerCase() }, device),
      signRecord({ kind: 'vouch', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), name, proof: sign(m, p.key), keyProof: sign(m, key) }, device),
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
    const m = vouchMessage(hex(deskKey), b.person.id, 'Bo');
    await id.takeRecords([
      signRecord({ kind: 'signs', workspace: ws.id, subject: hex(deskKey), proof: sign(signsMessage(hex(desk)), deskKey), name: 'desk' }, desk),
      signRecord({ kind: 'vouch', workspace: ws.id, subject: hex(deskKey), person: b.person.id, personKey: hex(b.person.key), name: 'Bo', proof: sign(m, b.person.key), keyProof: sign(m, deskKey) }, desk),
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
    expect(await id.takeRecords([signRecord({ kind: 'secret', workspace: ws.id, subject: 'cd'.repeat(32) }, cy)])).toEqual([]);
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
    // A removal from before, on record but not in the config (stopped in between), is applied when the device starts (reconcile).
    const remove = signRecord({ kind: 'remove', workspace: ws.id, subject: hex(bo) }, await id.deviceKey());
    const file = join(dir, '.git', 'kuraa', 'records.json');
    writeFileSync(file, JSON.stringify([...JSON.parse(readFileSync(file, 'utf8')), remove]));
    await id.reconcile();
    expect(await id.removed()).toEqual([hex(bo)]);
    expect(await id.members()).toEqual([]);
  }, 30_000);

  it('keeps what a key revoked signed of the policy before, and nothing after (0072)', async () => {
    const { id } = repo();
    const { ws, me, myKey } = await founded(id);
    const b = inRecords(ws.id, bo, 'Bo');
    await id.takeRecords(b.records);
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'admin' }, myKey);
    // Ada's laptop (myKey) is lost: she revokes its key, with the policy as she has it.
    await id.revokeKey(me.id, hex(me.key), hex(myKey), sign(revokeKeyMessage(hex(myKey)), me.key));
    const policy = await id.policy();
    // What it signed before still counts: Bo is still an admin, Ada still the owner.
    expect(policy.role(b.person.id)).toBe('admin');
    expect(policy.owner).toBe(me.id);
    // Whoever has the laptop signs more: it counts for nothing.
    const thief = await id.makePolicy({ t: 'grant', group: 'workspace', who: identity().id, role: 'member' }, myKey);
    expect((await id.policy()).applied).not.toContain(thief);
  });

  it('keeps a key a server holds from changing the workspace, under rules 14, but for what it did before its own mark (0174)', async () => {
    const { id } = repo();
    const { ws, me, myKey } = await founded(id);
    const ada = { name: 'Ada', ...me.key, id: me.id, events: me.events };
    const policyRecord = (key: { publicKey: Buffer; secretKey: Buffer }, who: string) => {
      const e = makeOp(ws.id, { t: 'grant', group: 'workspace', who, role: 'member' }, [], key);
      return { e, at: async () => {
        const now = makeOp(ws.id, e.op, (await id.policy()).heads, key);
        await id.takeRecords([signRecord({ kind: 'policy', workspace: ws.id, subject: now.id, op: now.op, parents: now.parents, signer: now.signer, proof: now.proof }, bo)]);
        return now.id;
      } };
    };
    // A seat from before (its key vouched for unmarked) let someone in, under rules 13.
    const oldSeat = crypto.keyPair();
    await id.vouch(ada, oldSeat);
    const before = identity();
    await id.makePolicy({ t: 'grant', group: 'workspace', who: before.id, role: 'member' }, oldSeat);
    expect(await id.adoptRules(myKey)).toBe(true);
    // Up to 16 only: its devices were vouched for the old way, and 17 counts only statements as devices (0702).
    expect((await id.policy()).rulesVersion).toBe(DEVICE_RULES - 1);
    // It marks itself (0174, as a seat does when it next runs): what it did before still counts, nothing after.
    await id.markHeld(oldSeat);
    expect(await id.isHeld(hex(oldSeat))).toBe(true);
    expect((await id.policy()).role(before.id)).toBe('member');
    const after = identity();
    await expect(id.makePolicy({ t: 'grant', group: 'workspace', who: after.id, role: 'member' }, oldSeat)).rejects.toThrow(HELD_HERE);
    // Made anyway (a server's software changed), with the policy's heads: on record, counting for nothing.
    const forced = await policyRecord(oldSeat, after.id).at();
    expect((await id.policy()).applied).not.toContain(forced);
    expect((await id.policy()).role(after.id)).toBeNull();
    // A new seat, approved from the app: marked in the vouch itself, changes nothing at all, and the mark cannot be taken off.
    const seat = crypto.keyPair();
    await id.vouch(ada, seat, { held: true });
    expect(await id.isHeld(hex(seat))).toBe(true);
    const marked = (await id.records()).find((r) => r.kind === 'vouch' && r.subject === hex(seat))!;
    expect(marked.held).toBe(true);
    const { held: _held, sig: _sig, ...unmarked } = marked;
    expect(readRecord(signRecord(unmarked, bo))).toBeNull();
    // Only the identity's own signature (which the server does not have, for a seat approved from the app) vouches unmarked.
    const m = vouchMessage(hex(seat), me.id, 'Ada');
    expect(readRecord(signRecord({ ...unmarked, proof: sign(m, me.key), keyProof: sign(m, seat) }, bo))).not.toBeNull();
    await expect(id.makePolicy({ t: 'grant', group: 'workspace', who: after.id, role: 'member' }, seat)).rejects.toThrow(HELD_HERE);
    expect((await id.policy()).applied).not.toContain(await policyRecord(seat, after.id).at());
    // A key's own mark is only its own: another key's signature over it is not one.
    expect(readRecord(signRecord({ kind: 'held', workspace: ws.id, subject: hex(myKey), keyProof: sign(heldMessage(hex(myKey)), seat), policyHeads: [] }, bo))).toBeNull();
    // The owner's own computer still changes the workspace.
    await id.makePolicy({ t: 'grant', group: 'workspace', who: after.id, role: 'member' }, myKey);
    expect((await id.policy()).role(after.id)).toBe('member');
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

  it('makes its secret anew on record, the latest counting, and keeps its records from other users of the computer', async () => {
    const { dir, id } = repo();
    const { ws, myKey } = await founded(id);
    const b = inRecords(ws.id, bo, 'Bo');
    await id.takeRecords(b.records);
    await id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'member' }, myKey);
    const mine = await id.newSecret();
    expect((await id.workspace())!.secret).toBe(mine);
    expect(mine).not.toBe(ws.secret);
    // Bo's, made later, counts here too; an older one does not.
    const later = signRecord({ kind: 'secret', workspace: ws.id, subject: 'cd'.repeat(32), at: Date.now() + 1000 }, bo);
    const older = signRecord({ kind: 'secret', workspace: ws.id, subject: 'ef'.repeat(32), at: Date.now() - 60_000 }, bo);
    await id.takeRecords([later, older]);
    expect((await new Git(dir).out(['config', 'kuraa.secret']))).toBe('cd'.repeat(32));
    if (process.platform !== 'win32') expect(statSync(join(dir, '.git', 'kuraa', 'records.json')).mode & 0o077).toBe(0);
  });

  // 0136: the latest secret on record counted whoever made it, so one a device made while in, dated after the one made
  // as it was removed, kept the devices that held it on a secret the removed one made, apart from the rest.
  describe('a secret made by a device since removed', () => {
    /** Ada's device (the owner's), Bo a member; and devices that only take records (as another member's would). */
    async function shared() {
      const a = repo();
      const { ws, myKey } = await founded(a.id);
      const b = inRecords(ws.id, bo, 'Bo');
      await a.id.takeRecords(b.records);
      await a.id.adminOp({ t: 'grant', group: 'workspace', who: b.person.id, role: 'member' }, myKey);
      const another = async () => {
        const c = repo();
        await c.id.adopt(ws);
        await c.id.setPin((await a.id.pin())!);
        await c.id.takeRecords(await a.id.records());
        return c.id;
      };
      const secretOf = async (id: Identity) => (await id.workspace())!.secret;
      /** Ada takes Bo out, and makes the secret anew, as removing does (Peers.removePerson). */
      const remove = async () => {
        await a.id.adminOp({ t: 'revoke', group: 'workspace', who: b.person.id, cutoff: [] }, myKey);
        expect(await a.id.removed()).toContain(hex(bo));
        return a.id.newSecret();
      };
      return { a, ws, another, secretOf, remove, b, myKey };
    }

    it('does not count, in whichever order it and the removal come: dated after the remover’s, and never shown to the remover', async () => {
      const { a, ws, another, secretOf, remove } = await shared();
      // Bo's, dated as far ahead as a clock may be, given to some devices only.
      const bos = signRecord({ kind: 'secret', workspace: ws.id, subject: 'bb'.repeat(32), at: Date.now() + 5 * 60_000 }, bo);
      const [first, second, third] = [await another(), await another(), await another()];
      expect(await first.takeRecords([bos])).toHaveLength(1);
      expect(await secretOf(first)).toBe('bb'.repeat(32));
      expect(await third.takeRecords([bos])).toHaveLength(1);
      const before = await a.id.records();
      const made = await remove();
      const after = await a.id.records();
      // It first, then the removal with the new secret.
      await first.takeRecords(after);
      expect(await secretOf(first)).toBe(made);
      // The removal first: Bo's is not taken at all.
      await second.takeRecords(after);
      expect(await second.takeRecords([bos])).toEqual([]);
      expect(await secretOf(second)).toBe(made);
      // It, then the new secret alone (Bo still in, as far as this device knows: his is the later), then the removal.
      const had = new Set(before.map((r) => r.sig));
      await third.takeRecords(after.filter((r) => !had.has(r.sig) && r.kind === 'secret'));
      expect(await secretOf(third)).toBe('bb'.repeat(32));
      await third.takeRecords(after);
      expect(await secretOf(third)).toBe(made);
    });

    it('says nothing of whether the secret was made anew since a device was lost: dated ahead, it is passed over once its maker is out (0473 M7)', async () => {
      const { a, ws, b, myKey } = await shared();
      const lostAt = Date.now();
      // Bo's device, stolen, makes a secret dated ahead before its revocation reaches the others.
      await a.id.takeRecords([signRecord({ kind: 'secret', workspace: ws.id, subject: 'bb'.repeat(32), at: lostAt + 5 * 60_000 }, bo)]);
      expect(await a.id.secretSince({ at: lostAt })).toBe(true);
      // Out: his secret no longer counts as one made since, so the others make it anew (Peers.lostHere).
      await a.id.adminOp({ t: 'revoke', group: 'workspace', who: b.person.id, cutoff: [] }, myKey);
      expect(await a.id.removed()).toContain(hex(bo));
      expect(await a.id.secretSince({ at: lostAt })).toBe(false);
      await a.id.newSecret();
      expect(await a.id.secretSince({ at: lostAt })).toBe(true);
    });

    it('made while in and held by all is replaced by the remover’s, as ever, in either order', async () => {
      const { a, ws, another, secretOf, remove } = await shared();
      const bos = signRecord({ kind: 'secret', workspace: ws.id, subject: 'bb'.repeat(32), at: Date.now() - 60_000 }, bo);
      const [first, second] = [await another(), await another()];
      for (const id of [a.id, first]) expect(await id.takeRecords([bos])).toHaveLength(1);
      expect(await secretOf(a.id)).toBe('bb'.repeat(32));
      const made = await remove();
      expect(await secretOf(a.id)).toBe(made);
      await first.takeRecords(await a.id.records());
      expect(await secretOf(first)).toBe(made);
      // The removal and the new secret before Bo's (one record at a time, the newest first).
      for (const r of (await a.id.records()).reverse()) await second.takeRecords([r]);
      await second.takeRecords(await a.id.records());
      expect(await secretOf(second)).toBe(made);
    });
  });

  // 0136: the secret is in the repository's config, which git makes readable by everyone on the computer.
  it.skipIf(process.platform === 'win32')('keeps the config that holds its secret from other users of the computer: made, at its start, its secret made anew, forked', async () => {
    const { dir, id } = repo();
    const config = join(dir, '.git', 'config');
    const open = () => statSync(config).mode & 0o077;
    expect(open()).not.toBe(0);
    const { ws } = await founded(id);
    expect(open()).toBe(0);
    // A workspace from before, its config as git made it: closed when the device starts (reconcile).
    chmodSync(config, 0o644);
    await id.reconcile();
    expect(open()).toBe(0);
    // Written again by git (a setting, a remote, the secret made anew): still closed.
    await id.setDeviceName('laptop');
    await id.newSecret();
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
    const tmp = join(dir, '.git', 'kuraa', 'tmp');
    const first = await commitSigned(git, ['notes.md'], 'First\n\nCo-authored-by: Bo <bo@example.org>\n', ada, tmp);
    expect(await new Git(dir).out(['rev-parse', 'HEAD'])).toBe(first);
    expect(await commitSigner(git, first)).toBe(hex(ada));
    // Only the paths given, as `git commit -- <paths>`; the index agrees, and the other file waits.
    expect(await new Git(dir).out(['ls-tree', '--name-only', 'HEAD'])).toBe('notes.md');
    expect(await new Git(dir).out(['status', '--porcelain'])).toBe('?? other.md');
    expect(await new Git(dir).out(['log', '-1', '--format=%an%n%B'])).toBe('Ada\nFirst\n\nCo-authored-by: Bo <bo@example.org>');
    writeFileSync(join(dir, 'notes.md'), '# Ünïcode notes, again\n');
    const signed = await commitSigned(git, ['notes.md'], 'Second', ada, tmp);
    expect(await new Git(dir).out(['rev-parse', 'HEAD^'])).toBe(first);
    expect(sshPublicKey(ada.publicKey)).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA/);
    await writeAllowedSigners(git, join(dir, '.git', 'kuraa', 'allowed_signers'), [{ name: 'ada-laptop', key: hex(ada) }]);
    const v = await new Git(dir).run(['verify-commit', signed], { allowFail: true });
    expect(v.code).toBe(0);
    expect(v.stderr).toContain('Good "git" signature for ada-laptop');
  });

  it('commit a file moved into a folder, though the index has already let go of where it was', async () => {
    // A move as the host makes one: the file renamed, both paths staged, then committed (signed when syncing).
    const { dir, git } = repo();
    execFileSync('git', ['config', 'user.name', 'Ada'], { cwd: dir });
    execFileSync('git', ['config', 'user.email', 'ada@example.org'], { cwd: dir });
    const tmp = join(dir, '.git', 'kuraa', 'tmp');
    writeFileSync(join(dir, 'name.md'), '# Name\n');
    await commitSigned(git, ['name.md'], 'Create name.md', ada, tmp);
    mkdirSync(join(dir, 'sub'));
    renameSync(join(dir, 'name.md'), join(dir, 'sub', 'name.md'));
    await git.stage(['name.md', 'sub/name.md']);
    await commitSigned(git, ['name.md', 'sub/name.md'], 'Move name.md to sub/', ada, tmp);
    expect(await new Git(dir).out(['ls-tree', '-r', '--name-only', 'HEAD'])).toBe('sub/name.md');
    expect(await new Git(dir).out(['status', '--porcelain'])).toBe('');
    // A file staged but never committed, moved away: nothing of it is left behind.
    writeFileSync(join(dir, 'draft.md'), 'draft\n');
    await new Git(dir).run(['add', '--', 'draft.md']);
    renameSync(join(dir, 'draft.md'), join(dir, 'sub', 'draft.md'));
    await git.stage(['draft.md', 'sub/draft.md']);
    await commitSigned(git, ['draft.md', 'sub/draft.md'], 'Move draft.md to sub/', ada, tmp);
    expect((await new Git(dir).out(['ls-tree', '-r', '--name-only', 'HEAD'])).split('\n')).toEqual(['sub/draft.md', 'sub/name.md']);
    expect(await new Git(dir).out(['status', '--porcelain'])).toBe('');
  });

  it('are not taken for another device’s', async () => {
    const { dir, git } = repo();
    execFileSync('git', ['config', 'user.name', 'A'], { cwd: dir });
    execFileSync('git', ['config', 'user.email', 'a@b'], { cwd: dir });
    writeFileSync(join(dir, 'x.md'), 'x\n');
    const signed = await commitSigned(git, ['x.md'], 'x', bo, join(dir, '.git', 'kuraa', 'tmp'));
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
