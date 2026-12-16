// A device stated once and bound by number (docs/decisions/0713): the identity's statement for a key and a device's
// binding to its signing key, each ordered by the number its signer signed, never by the time whoever passed it on
// wrote on it; those from before, read as they were, as 0.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { bindingMessage, readRecord, sign, signRecord, signsMessage, statementMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, type KeyEvent } from '../src/peers/kel.js';
import { checkVouched } from '../src/peers/approvals.js';
import { latestBy } from '../src/peers/recordIndex.js';
import { identitiesOf, whoOf } from '../src/peers/who.js';
import { repositoryAt } from '../src/repositoryAt.js';

type Pair = { publicKey: Buffer; secretKey: Buffer };
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const bo = crypto.keyPair();
const cy = crypto.keyPair();

interface TestIdentity { id: string; key: Pair; events: KeyEvent[] }
function identity(): TestIdentity {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { id: identityId(icp), key, events: [icp] };
}
const eventRecords = (ws: string, p: TestIdentity) => p.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: p.id, event: e }, bo));

/** The identity's statement for `key` (0713), numbered `n`, passed on by `by` with its own time `at`. */
function statement(ws: string, key: Pair, p: TestIdentity, o: { box: string; n: number; name?: string; keyName?: string; server?: string; at?: number; by?: Pair }) {
  const name = o.name ?? 'Bo';
  const proof = sign(statementMessage(hex(key), p.id, name, o.box, o.keyName, o.server, o.n), p.key, 'identity');
  const keyProof = sign(vouchMessage(hex(key), p.id, name, false, o.box), key, 'device');
  return signRecord({ kind: 'vouch', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), name, proof, keyProof, box: o.box, n: o.n, ...(o.keyName !== undefined ? { keyName: o.keyName } : {}), ...(o.server !== undefined ? { server: o.server } : {}), at: o.at }, o.by ?? bo);
}

/** 0702's statement, unnumbered, as a device from before made it. */
function oldStatement(ws: string, key: Pair, p: TestIdentity, box: string, at?: number) {
  const m = vouchMessage(hex(key), p.id, 'Bo', false, box);
  return signRecord({ kind: 'vouch', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), name: 'Bo', proof: sign(m, p.key, 'identity'), keyProof: sign(m, key, 'device'), box, at }, bo);
}

/** A record passed on again by `by`, with its own later time: the identity's and the key's words as they were. */
const rewrapped = (r: MemberRecord, by: Pair, at: number) => {
  const { sig: _sig, by: _by, v: _v, at: _at, ...body } = r;
  return signRecord({ ...body, at }, by);
};

function repo(): Identity {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-numbered-'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  return new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
}

const boxOf = (list: MemberRecord[], key: Pair) => whoOf(list, identitiesOf(list), true).boxes.get(hex(key));

describe('the statement, numbered by the identity (0713)', () => {
  it('is read with its key name and server device inside, and refused where any was changed', () => {
    const ws = 'ab'.repeat(16);
    const p = identity();
    const key = crypto.keyPair();
    const box = 'b1'.repeat(32);
    const server = hex(crypto.keyPair());
    const r = statement(ws, key, p, { box, n: 5, keyName: 'Safari, on example.org', server });
    expect(readRecord(JSON.parse(JSON.stringify(r)))).toEqual(r);
    // Its server device named as before 0713 (`seat`), which no signature names: read as `server`.
    const { server: _server, ...unnamed } = r;
    expect(readRecord(JSON.parse(JSON.stringify({ ...unnamed, seat: server })))).toEqual(r);
    const resigned = (o: Partial<MemberRecord>) => {
      const { sig: _sig, by: _by, v: _v, ...body } = r;
      return signRecord({ ...body, ...o }, bo);
    };
    // Whoever passes it on changes nothing the identity said: not its key name, server device, number or box.
    expect(readRecord(resigned({ keyName: 'Firefox, on example.org' }))).toBeNull();
    expect(readRecord(resigned({ server: hex(crypto.keyPair()) }))).toBeNull();
    expect(readRecord(resigned({ n: 6 }))).toBeNull();
    expect(readRecord(resigned({ box: 'b2'.repeat(32) }))).toBeNull();
    // A numbered vouch is a statement: it names a box key, and the key name has no proof of its own.
    expect(readRecord(resigned({ box: undefined }))).toBeNull();
    expect(readRecord(resigned({ keyNameProof: r.proof }))).toBeNull();
    // Signed by someone else than the identity: refused.
    expect(readRecord(resigned({ proof: sign(statementMessage(hex(key), p.id, 'Bo', box, 'Safari, on example.org', server, 5), crypto.keyPair(), 'identity') }))).toBeNull();
  });

  it('passed on again with a later time does not displace a newer one; one from before still reads, as 0', async () => {
    const id = repo();
    const ws = (await id.found()).id;
    await id.addRemote(hex(bo), 'bo');
    await id.addRemote(hex(cy), 'cy');
    const p = identity();
    const key = crypto.keyPair();
    const was = 'b1'.repeat(32), now = 'b2'.repeat(32);
    const t = Date.now() - 60_000;
    const older = statement(ws, key, p, { box: was, n: 100, at: t });
    const newer = statement(ws, key, p, { box: now, n: 200, at: t + 1000 });
    // The older one passed on again by Cy, dated after the newer: the newer still counts.
    const again = rewrapped(older, cy, t + 50_000);
    expect(readRecord(again)).not.toBeNull();
    expect(boxOf([...eventRecords(ws, p), newer, again], key)).toBe(now);
    await id.takeRecords([...eventRecords(ws, p), newer]);
    await id.takeRecords([again]);
    expect((await id.keysOf(p.id)).keys.find((k) => k.key === hex(key))?.box).toBe(now);
    expect((await id.records()).filter((r) => r.kind === 'vouch').map((r) => r.n)).toEqual([200]);

    // From before (0702's, no number): read, and any numbered one counts over it, whatever its time.
    const id2 = repo();
    const ws2 = (await id2.found()).id;
    await id2.addRemote(hex(bo), 'bo');
    const before = oldStatement(ws2, key, p, was, t + 50_000);
    expect(readRecord(before)).not.toBeNull();
    await id2.takeRecords([...eventRecords(ws2, p), before]);
    expect((await id2.keysOf(p.id)).keys.find((k) => k.key === hex(key))?.box).toBe(was);
    await id2.takeRecords([statement(ws2, key, p, { box: now, n: 1, at: t })]);
    expect((await id2.keysOf(p.id)).keys.find((k) => k.key === hex(key))?.box).toBe(now);
  });

  it('naming a key states it anew, numbered past the one there, its key name inside (nameKey)', async () => {
    const id = repo();
    const ws = (await id.found()).id;
    await id.addRemote(hex(bo), 'bo');
    const p = identity();
    const key = crypto.keyPair();
    const box = 'b1'.repeat(32);
    const server = hex(crypto.keyPair());
    await id.takeRecords([...eventRecords(ws, p), oldStatement(ws, key, p, box)]);
    const naming = {
      statement: (name: string, b: string, after: number) => {
        const n = Math.max(Date.now(), after + 1);
        return { proof: sign(statementMessage(hex(key), p.id, name, b, 'Phone', server, n), p.key, 'identity'), n };
      },
      keyNameProof: () => { throw new Error('a statement names its box key: no key name proof'); },
    };
    expect(await id.nameKey(p.id, hex(p.key), hex(key), 'Phone', server, naming)).toBe(true);
    const [v] = (await id.records()).filter((r) => r.kind === 'vouch');
    expect(v).toMatchObject({ box, keyName: 'Phone', server });
    expect(v!.n).toBeGreaterThan(0);
    expect(v!.keyNameProof).toBeUndefined();
    expect(readRecord(v)).not.toBeNull();
    expect((await id.keysOf(p.id)).keys.find((k) => k.key === hex(key))?.said).toEqual({ name: 'Phone', server });
    expect(await id.nameKey(p.id, hex(p.key), hex(key), 'Phone', server, naming)).toBe(false);
  });

  it('as an approval: read with its number and key name, refused where either was changed (checkVouched)', () => {
    const p = identity();
    const key = hex(crypto.keyPair());
    const box = 'b1'.repeat(32);
    const proof = sign(statementMessage(key, p.id, 'Bo', box, 'Laptop', undefined, 7), p.key, 'identity');
    const v = { id: p.id, name: 'Bo', personKey: hex(p.key), events: p.events, proof, box, n: 7, keyName: 'Laptop' };
    expect(checkVouched(v, key, box)).toEqual({ vouched: v });
    expect('why' in checkVouched({ ...v, keyName: 'Desk' }, key, box)).toBe(true);
    expect('why' in checkVouched({ ...v, n: 8 }, key, box)).toBe(true);
    expect('why' in checkVouched({ ...v, n: undefined }, key, box)).toBe(true);
  });
});

describe('the binding, numbered by the device (0713)', () => {
  const ws = 'ab'.repeat(16);
  const binding = (signing: Pair, o: { n: number; writer?: string; name?: string; at?: number }, by: Pair = bo) =>
    signRecord({ kind: 'signs', workspace: ws, subject: hex(signing), proof: sign(bindingMessage(hex(by), o.writer, o.name, o.n), signing, 'device'), n: o.n, ...(o.writer ? { writer: o.writer } : {}), ...(o.name ? { name: o.name } : {}), at: o.at }, by);

  it('covers the device’s log and name: neither changes without the signing key', () => {
    const signing = crypto.keyPair();
    const writer = 'cd'.repeat(32);
    const r = binding(signing, { n: 3, writer, name: 'laptop' });
    expect(readRecord(r)).not.toBeNull();
    const resigned = (o: Partial<MemberRecord>) => {
      const { sig: _sig, by: _by, v: _v, ...body } = r;
      return signRecord({ ...body, ...o }, bo);
    };
    expect(readRecord(resigned({ writer: 'ef'.repeat(32) }))).toBeNull();
    expect(readRecord(resigned({ name: 'desk' }))).toBeNull();
    expect(readRecord(resigned({ n: 4 }))).toBeNull();
    // An old proof (the device alone) reused with a number: refused; without one, read as before.
    expect(readRecord(resigned({ proof: sign(signsMessage(hex(bo)), signing, 'device') }))).toBeNull();
    expect(readRecord(resigned({ proof: sign(signsMessage(hex(bo)), signing, 'device'), n: undefined }))).not.toBeNull();
  });

  it('the higher number counts over a later time, in the list and in the store', async () => {
    const one = crypto.keyPair(), two = crypto.keyPair();
    const t = Date.now() - 60_000;
    const higher = binding(two, { n: 2, name: 'b', at: t });
    const later = binding(one, { n: 1, name: 'a', at: t + 30_000 });
    expect(latestBy('signs', hex(bo), [higher, later])?.subject).toBe(hex(two));
    expect(latestBy('signs', hex(bo), [later, higher])?.subject).toBe(hex(two));
    // One from before (no number) counts under any numbered one, whatever its time.
    const old = signRecord({ kind: 'signs', workspace: ws, subject: hex(one), proof: sign(signsMessage(hex(bo)), one, 'device'), at: t + 50_000 }, bo);
    expect(latestBy('signs', hex(bo), [old, later])?.subject).toBe(hex(one));
    expect(latestBy('signs', hex(bo), [old, higher])?.subject).toBe(hex(two));

    const id = repo();
    const w = (await id.found()).id;
    await id.addRemote(hex(bo), 'bo');
    const signedFor = (signing: Pair, n: number, at: number) =>
      signRecord({ kind: 'signs', workspace: w, subject: hex(signing), proof: sign(bindingMessage(hex(bo), undefined, undefined, n), signing, 'device'), n, at }, bo);
    await id.takeRecords([signedFor(two, 2, t)]);
    await id.takeRecords([signedFor(one, 1, t + 30_000)]);
    expect(await id.signingKeyOf(hex(bo))).toBe(hex(two));
    expect((await id.records()).filter((r) => r.kind === 'signs').map((r) => r.n)).toEqual([2]);
  });

  it('is made numbered here, past its own and no less than now; a new log is a new binding, signed for (signsWith, nameWriter)', async () => {
    const id = repo();
    await id.found();
    const signing = crypto.keyPair();
    const before = Date.now();
    await id.signsWith(signing);
    const first = (await id.records()).filter((r) => r.kind === 'signs');
    expect(first).toHaveLength(1);
    expect(first[0]!.n).toBeGreaterThanOrEqual(before);
    // Nothing changed: no new binding.
    await id.signsWith(signing);
    expect((await id.records()).filter((r) => r.kind === 'signs').map((r) => r.n)).toEqual([first[0]!.n]);
    const writer = 'cd'.repeat(32);
    await id.nameWriter(writer, signing);
    const [r] = (await id.records()).filter((x) => x.kind === 'signs');
    expect(r).toMatchObject({ writer, subject: hex(signing) });
    expect(r!.n).toBeGreaterThan(first[0]!.n!);
    expect(r!.proof).not.toBe(first[0]!.proof);
    expect(readRecord(r)).not.toBeNull();
  });
});
