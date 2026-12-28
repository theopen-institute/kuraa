// A device whose clock runs ahead (1013, the seventh audit): what it makes is taken by the others at once where no
// date decides anything, and of the records of which the latest counts, the higher number counts, not the later date.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { continuesMessage, foundedMessage, joinedMessage, judge, readRecord, sign, signRecord, statementNumber, type MemberRecord } from '../src/peers/records.js';
import { saidLater } from '../src/peers/recordIndex.js';
import { foundedRecords } from '../src/peers/founding.js';
import { continuing } from '../src/peers/continuity.js';

const WS = 'ab'.repeat(16);
const DAY = 86_400_000;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const id = () => hex(crypto.keyPair());

describe('a record dated a day ahead of this device’s clock (1013)', () => {
  const by = crypto.keyPair();
  const key = crypto.keyPair();
  const ahead = Date.now() + DAY;
  const standing = { workspace: WS, self: 'ff'.repeat(32), members: new Set([hex(by)]), removed: new Set<string>(), managers: null, persons: new Map([[hex(by), 'ada']]) };
  const founded = (n?: number) => signRecord({ kind: 'founded', workspace: WS, subject: 'cd'.repeat(32), person: id(), signer: hex(key), places: [], ...(n ? { n } : {}), proof: sign(foundedMessage(WS, 'cd'.repeat(32), id(), [], false, n), key, 'device'), at: ahead }, by);

  it('is taken at once where its date decides nothing: an operation, a key’s revocation, a checkpoint, anything numbered', () => {
    const taken: MemberRecord[] = [
      signRecord({ kind: 'policy', workspace: WS, subject: 'cd'.repeat(32), op: { t: 'revoke', group: 'workspace', who: id() }, parents: ['ee'.repeat(32)], signer: hex(key), proof: 'aa'.repeat(64), at: ahead }, by),
      signRecord({ kind: 'revoke-link', workspace: WS, subject: 'cd'.repeat(8), at: ahead }, by),
      signRecord({ kind: 'checkpoint', workspace: WS, subject: 'cd'.repeat(32), placed: [], state: '0'.repeat(64), n: 1, signer: hex(key), proof: 'aa'.repeat(64), at: ahead }, by),
      signRecord({ kind: 'ack', workspace: WS, subject: 'ee'.repeat(32), policyHeads: [], n: statementNumber(), at: ahead }, by),
      founded(statementNumber()),
    ];
    for (const r of taken) expect(judge(r, standing), r.kind).toBe('take');
  });

  it('waits where the later by date counts: one of before, numbered nothing; and a link, set against a lost device’s signing out', () => {
    expect(judge(signRecord({ kind: 'ack', workspace: WS, subject: 'ee'.repeat(32), policyHeads: [], at: ahead }, by), standing)).toBe('wait');
    expect(judge(founded(), standing)).toBe('wait');
    expect(judge(signRecord({ kind: 'link', workspace: WS, subject: 'cd'.repeat(8), at: ahead }, by), standing)).toBe('wait');
  });
});

describe('of several words, the higher number counts (1013)', () => {
  const [key, relay, other] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const genesis = 'cd'.repeat(32);
  const owner = id();
  const founded = (places: [string, string, 'admin' | 'member'][], n: number | undefined, at: number, passer = relay) =>
    signRecord({ kind: 'founded', workspace: WS, subject: genesis, person: owner, signer: hex(key), places, ...(n ? { n } : {}), proof: sign(foundedMessage(WS, genesis, owner, places, false, n), key, 'device'), at }, passer);
  const here = (records: MemberRecord[]) => foundedRecords(records, new Map([[genesis, { signer: hex(key) } as never]]), { owner, workspace: WS, forks: [] } as never, genesis, () => owner).here?.roles;
  const now = Date.now();

  it('whatever the dates say, and whoever passes a word on again', () => {
    const first: [string, string, 'member'][] = [['workspace', 'a'.repeat(64), 'member']];
    // The first made on a device a day ahead; the second, numbered past it, on one whose clock is right.
    const [a, b] = [founded(first, now + DAY, now + DAY), founded([], now + DAY + 1, now)];
    for (const list of [[a, b], [b, a]]) expect(here(list)).toEqual([]);
    // The first passed on again by another device, dated later still: the same word, the same number.
    const again = founded(first, now + DAY, now + 3 * DAY, other);
    expect(here([b, again, a])).toEqual([]);
    expect(saidLater(b, again)).toBe(true);
  });

  it('a numbered word over one of before, and between two of before the later by date still', () => {
    const [old, older] = [founded([['workspace', 'b'.repeat(64), 'member']], undefined, now + DAY), founded([['workspace', 'c'.repeat(64), 'member']], undefined, now)];
    expect(here([older, old])).toEqual(old.places);
    expect(here([old, founded([], 1, now - DAY), older])).toEqual([]);
  });

  it('the number is in what the key signs: changed on the way, the record is none', () => {
    const p = id();
    const n = statementNumber();
    for (const r of [
      signRecord({ kind: 'founded', workspace: WS, subject: genesis, person: owner, signer: hex(key), places: [], n, proof: sign(foundedMessage(WS, genesis, owner, [], false, n), key, 'device') }, relay),
      signRecord({ kind: 'joined', workspace: WS, subject: genesis, person: p, signer: hex(key), n, proof: sign(joinedMessage(WS, genesis, p, n), key, 'device') }, relay),
      signRecord({ kind: 'continues', workspace: WS, subject: genesis, person: p, signer: hex(key), n, proof: sign(continuesMessage(WS, genesis, p, n), key, 'device') }, relay),
    ]) {
      expect(readRecord(r), r.kind).not.toBeNull();
      const { sig: _sig, by: _by, v: _v, ...rest } = r;
      expect(readRecord(signRecord({ ...rest, n: n + DAY }, other)), r.kind).toBeNull();
      // One of before, with no number, is read still.
      const { n: _n, ...before } = rest;
      const proof = r.kind === 'founded' ? foundedMessage(WS, genesis, owner, []) : r.kind === 'joined' ? joinedMessage(WS, genesis, p) : continuesMessage(WS, genesis, p);
      expect(readRecord(signRecord({ ...before, proof: sign(proof, key, 'device') }, relay)), r.kind).not.toBeNull();
    }
  });

  it('whose place a new identity takes: the higher numbered word, not the later dated', async () => {
    const [lostA, lostB, next] = [id(), id(), id()];
    const [devA, devB] = [crypto.keyPair(), crypto.keyPair()];
    // Each lost one taken out by an admin's device, whose word it then is that `next` continues them.
    const persons = new Map([[hex(devA), 'admin'], [hex(devB), 'admin']]);
    const removals = new Map([[lostA, 'a'.repeat(64)], [lostB, 'b'.repeat(64)]]);
    const removed = (lost: string, dev: typeof devA) => [removals.get(lost)!, { id: removals.get(lost)!, op: { t: 'revoke', group: 'workspace', who: lost }, signer: hex(dev) }] as const;
    const continues = (lost: string, dev: typeof devA, n: number, at: number) =>
      signRecord({ kind: 'continues', workspace: WS, subject: removals.get(lost)!, person: next, signer: hex(dev), n, proof: sign(continuesMessage(WS, removals.get(lost)!, next, n), dev, 'device'), at }, relay);
    const work = (records: MemberRecord[]) => ({
      policy: async () => ({ policy: { role: (p: string) => (p === next ? 'member' : null), counted: new Set(removals.values()) } as never, me: next }),
      entries: async () => new Map([removed(lostA, devA), removed(lostB, devB)]) as never, personOfKey: async (k: string) => persons.get(k) ?? null, records: async () => records,
    });
    const [a, b] = [continues(lostA, devA, 5, now + DAY), continues(lostB, devB, 6, now)];
    for (const list of [[a, b], [b, a]]) expect(await continuing(work(list))).toEqual(new Map([[next, lostB]]));
  });
});
