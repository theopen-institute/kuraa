// The audit of 27 December, a person's devices: one left behind by a recovery added back with the words, a removal
// made again after a recovery undid it, the backup key held before anything is started again (your settings' key is
// made anew no more: 1058), and the answer to a device's request deleted with the keys.
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { createPerson, deleteKeys, identityKeyOf, recoveryLine, revokeKey, signingFile, signingKey, vouchFor } from '../src/peers/person.js';
import { deviceRequest, deviceToVouch, keepVouched, readDeviceRequest, requestKey } from '../src/peers/holder.js';
import { keepRevoked, revokedFile, revokedKeys } from '../src/peers/revoked.js';
import { revokeKeyMessage } from '../src/peers/records.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { signHex } from '../src/signer.js';
import { keptToSay, keysKept, keysRemoved, recoveringHere } from '../src/person-acts.js';
import { recoverIdentity, type Recovering } from '../src/recovery.js';
import type { PersonHere } from '../src/person-scope.js';

const dir = () => mkdtempSync(join(tmpdir(), 'kuraa-audit-1227-devices-'));
const hex = () => crypto.keyPair().publicKey.toString('hex');

/** A host for its person's acts: their keys beside `file`, and what its workspaces say of them. */
const hostOf = (file: string, said: { cut?: string[]; removed?: boolean } = {}): PersonHere => ({
  options: { managePerson: true },
  keys: new PersonKeys(file),
  person: {
    keysSeen: async () => ({ keys: [], cut: said.cut ?? [] }),
    knownKeys: async () => [],
    identityLog: async () => [],
    vouchesOf: async () => [],
    removedHere: async () => said.removed === true,
    comeBack: async () => undefined,
    personChanged: async () => undefined,
    recovered: async () => undefined,
    spacesReopened: async () => 0,
  },
  log: () => undefined,
}) as unknown as PersonHere;

describe('a person’s devices (the audit of 27 December)', () => {
  const before = process.env.KURAA_PERSON;
  let a = '';
  let b = '';
  beforeEach(() => {
    a = join(dir(), 'person.json');
    b = join(dir(), 'person.json');
    process.env.KURAA_PERSON = a;
  });
  afterEach(() => {
    process.env.KURAA_PERSON = before;
  });

  /** A device of the holder's at `b`, asking again with the key it has: its request's line, the key it has and the one made. */
  async function askedAgain() {
    const holder = await createPerson('Ada', a);
    const first = await requestKey(b);
    await keepVouched(JSON.parse(JSON.stringify(vouchFor(holder, first.key.publicKey.toString('hex'), 'Ada', { box: first.box }))) as unknown, first, b);
    const had = (await signingKey(signingFile(b))).publicKey.toString('hex');
    const again = await requestKey(b);
    return { holder, had, again, made: again.key.publicKey.toString('hex') };
  }

  it('A: a device whose key the workspaces know as cut (left behind by a recovery, revoked in each) is vouched for by a new key, not the one it had', async () => {
    const { holder, had, again, made } = await askedAgain();
    const line = deviceRequest(made, 'Ada’s iPhone', again.box, again.xwing, await keptToSay(hostOf(b), again));
    // The holder's own list of keys revoked has none of it: the recovery revoked it in each workspace (self.ts).
    expect(await revokedKeys(revokedFile(a))).toEqual([]);
    expect(deviceToVouch(readDeviceRequest(line), holder.id, await keysRemoved(hostOf(a), holder.id)).signing).toBe(had);
    expect(deviceToVouch(readDeviceRequest(line), holder.id, await keysRemoved(hostOf(a, { cut: [had] }), holder.id)).signing).toBe(made);
    // One the holder removed itself, as before.
    const gone = hex();
    await revokeKey(gone, a);
    expect([...(await keysRemoved(hostOf(a, { cut: [had] }), holder.id))].sort()).toEqual([gone, had].sort());
  });

  it('A: a device that knows it was removed offers no key it has, so the one made for the request is vouched for', async () => {
    const { holder, had, again, made } = await askedAgain();
    expect((await keptToSay(hostOf(b), again))?.signing).toBe(had);
    const said = await keptToSay(hostOf(b, { removed: true }), again);
    expect(said).toBeUndefined();
    const line = deviceRequest(made, 'Ada’s iPhone', again.box, again.xwing, said);
    expect(deviceToVouch(readDeviceRequest(line), holder.id, new Set()).signing).toBe(made);
  });

  it('one answer to which of your keys are out (1064): a move keeps no key a workspace knows as cut, though this device never revoked it', async () => {
    const p = await createPerson('Ada', a);
    const [phone, ipad] = [hex(), hex()];
    // Both known as yours in some workspace; the phone revoked on another device of yours, heard in one workspace only.
    const host = { ...hostOf(a, { cut: [phone] }) };
    host.person = { ...host.person, knownKeys: async () => [phone, ipad] } as PersonHere['person'];
    expect([...(await keysRemoved(host, p.id))]).toEqual([phone]);
    const kept = await keysKept(host, p.id);
    expect(kept).toContain(ipad);
    expect(kept).not.toContain(phone);
  });

  it('B: a key revoked by an earlier key of the identity is revoked again by its key now, the entry of before replaced', async () => {
    const key = hex();
    const file = revokedFile(a);
    const [k1, k2] = [hex(), hex()];
    await keepRevoked({ key, proof: 'aa'.repeat(64), by: k1 }, file);
    const other = { key: hex(), proof: 'cc'.repeat(64), by: k1 };
    await keepRevoked(other, file);
    await keepRevoked({ key, proof: 'bb'.repeat(64), by: k2, lost: true }, file);
    const list = await revokedKeys(file);
    expect(list).toHaveLength(2);
    expect(list.find((r) => r.key === key)).toEqual({ key, proof: 'bb'.repeat(64), by: k2, lost: true });
    expect(list.find((r) => r.key === other.key)).toEqual(other);
    // By the same key again: as it was.
    await keepRevoked({ key, proof: 'dd'.repeat(64), by: k2 }, file);
    expect((await revokedKeys(file)).find((r) => r.key === key)?.proof).toBe('bb'.repeat(64));
  });

  it('C: a recovery holds the backup key before anything is started again, and asks for no new settings key (1058)', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    const left = hex();
    const order: string[] = [];
    const here = await recoveringHere(hostOf(a));
    const r: Recovering = {
      ...here,
      from: { ...here.from, scope: { identityLog: async () => made.events, knownKeys: async () => [], keysSeen: async () => ({ keys: [], cut: [] }), vouchesOf: async () => [] } },
      backupsHeld: (pairs) => void order.push(`backups ${pairs.length}`),
      restart: async () => {
        order.push('restart');
        // Stopped here (the app closed as its copies start again).
        throw new Error('stopped');
      },
    };
    await expect(recoverIdentity(r, { line, besides: [left] })).rejects.toThrow('stopped');
    expect(order).toEqual(['backups 2', 'restart']);
    expect(existsSync(join(dirname(a), 'settings-key-anew.json'))).toBe(false);
  });

  it('D: a device removed as lost is revoked as lost, and no new settings key is asked for (1058)', async () => {
    const p = await createPerson('Ada', a);
    const lost = hex();
    await revokeKey(lost, a, { lost: true });
    expect(existsSync(join(dirname(a), 'settings-key-anew.json'))).toBe(false);
    expect((await revokedKeys(revokedFile(a))).find((r) => r.key === lost)).toEqual({ key: lost, proof: signHex('identity', identityKeyOf(p), revokeKeyMessage(lost)), by: p.publicKey.toString('hex'), lost: true });
  });

  it('E: the answer to this device’s request, left on the disk, is deleted with the keys', async () => {
    await createPerson('Ada', a);
    const answer = join(dirname(a), 'vouch-answer.json');
    writeFileSync(answer, JSON.stringify({ r: {}, was: null, made: 'ab'.repeat(64) }));
    expect(await deleteKeys(a)).toContain('vouch-answer.json');
    expect(existsSync(answer)).toBe(false);
  });

  it('F: the settings taken, a move not finished and the word for the backup key go with the keys (1057)', async () => {
    await createPerson('Ada', a);
    const left = ['settings-taken.json', 'move-in.json', 'backup-xwing.json'];
    for (const n of left) writeFileSync(join(dirname(a), n), '{}');
    expect(await deleteKeys(a)).toEqual(expect.arrayContaining(left));
    for (const n of left) expect(existsSync(join(dirname(a), n))).toBe(false);
  });
});
