// Regressions the identity's property tests found (identity-properties.test.ts; 0792, A2): each the shrunk counterexample,
// as a plain test.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { repositoryAt } from '../src/repositoryAt.js';
import { Identity } from '../src/peers/identity.js';
import { judge, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord, type Standing } from '../src/peers/records.js';
import { identityId, incept, move, resolve, resolveAll, rotate, vouchCounts, type KeyEvent } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { overShares, type PeopleMost } from '../src/peers/peopleQuota.js';
import { WORKSPACE } from '../src/peers/policy.js';
import { makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { cutKeysOf, identitiesOf, policyInOrder, whoOf } from '../src/peers/who.js';
import { movingOrder } from '../src/peers/policyOrder.js';

type Key = ReturnType<typeof crypto.keyPair>;
interface Person { id: string; key: Key; events: KeyEvent[] }

const WS = 'ab'.repeat(16);
const hex = (k: Key) => k.publicKey.toString('hex');
const relay = crypto.keyPair();

function person(): Person {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { id: identityId(icp), key, events: [icp] };
}
const events = (p: Person, ws = WS) => p.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: p.id, event: e }, relay));
function stated(key: Key, p: Person, name: string, ws = WS) {
  const box = 'cd'.repeat(32);
  const m = vouchMessage(hex(key), p.id, name, false, box);
  return signRecord({ kind: 'vouch', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), name, proof: sign(m, p.key, 'identity'), keyProof: sign(m, key, 'device'), box }, relay);
}
const signs = (device: Key, key: Key, ws = WS) => signRecord({ kind: 'signs', workspace: ws, subject: hex(key), proof: sign(signsMessage(hex(device)), key, 'device') }, device);
const record = (e: PolicyEntry, ws = WS) => signRecord({ kind: 'policy', workspace: ws, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, relay);
/** `p`'s identity's revocation of `key`, passed on by `by` with what it had seen of the policy and of the commits. */
const revokedBy = (key: Key, p: Person, by: Key, policyHeads: string[], heads: string[] = [], ws = WS) =>
  signRecord({ kind: 'revoke-key', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key, 'identity'), policyHeads, heads }, by);
const member = (who: Person): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: who.id, role: 'member' });

describe('a revocation passed on by the device of the key it revokes (0708)', () => {
  const ada = person(), bo = person(), cy = person();
  const laptop = crypto.keyPair(), phone = crypto.keyPair(), laptopDevice = crypto.keyPair(), phoneDevice = crypto.keyPair();
  const boKey = crypto.keyPair(), boDevice = crypto.keyPair();
  const who = [...events(ada), ...events(bo), ...events(cy), stated(laptop, ada, 'Ada'), stated(phone, ada, 'Ada'), signs(laptopDevice, laptop), signs(phoneDevice, phone)];
  const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop);
  // Ada's phone, stolen, lets Bo in (her laptop saw it), then Cy (it did not).
  const toBo = makeOp(WS, member(bo), [genesis.id], phone);
  const toCy = makeOp(WS, member(cy), [toBo.id], phone);
  const ops = [genesis, toBo, toCy].map((e) => record(e));
  const honest = revokedBy(phone, ada, laptopDevice, [toBo.id]);
  /** In the base's order as given (the thief's operations appended before the revocations), or with none (movingOrder). */
  const has = (records: MemberRecord[], p: Person, base = true) => policyInOrder(base ? records : movingOrder(records, WS), WS, genesis.id).groups.get(WORKSPACE)!.has(p.id);

  it('cuts what the revoker had not seen, though the thief passes the same revocation on with all it did', () => {
    expect(has([...who, ...ops, honest], cy)).toBe(false);
    // The thief, holding the phone, wraps Ada's revocation of it (her identity signed the key alone) with its own heads.
    const rewrapped = revokedBy(phone, ada, phoneDevice, [toCy.id]);
    expect(has([...who, ...ops, honest, rewrapped], cy)).toBe(false);
    expect(has([...who, ...ops, rewrapped, honest], cy)).toBe(false);
    expect(has([...who, ...ops, honest, rewrapped], bo)).toBe(true);
    expect(has([...who, ...ops, honest, rewrapped], cy, false)).toBe(false);
  });

  it('cuts the key by its own person’s word alone, not by another member’s revocation of it with commits of theirs', () => {
    const [mine, theirs] = ['a'.repeat(40), 'b'.repeat(40)];
    const records = [...who, ...ops, revokedBy(phone, ada, laptopDevice, [toBo.id], [mine])];
    // Bo's identity's key, his now, "revokes" any key: wrapped by a device of his, it named his commits as the phone's.
    const all = [...records, stated(boKey, bo, 'Bo'), signs(boDevice, boKey), revokedBy(phone, bo, boDevice, [toCy.id], [theirs])];
    const ids = identitiesOf(all);
    const w = whoOf(all, ids);
    const cut = cutKeysOf(all, ids, w, policyInOrder(all, WS, genesis.id)).get(hex(phone));
    expect(cut?.person).toBe(ada.id);
    expect(cut?.commits).toEqual([mine]);
  });

  it('is worked out again when the key its device signs with comes after it (Identity.policy’s memo)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-regressions-'));
    try {
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
      const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
      const ws = (await id.found()).id;
      const genesis = makeOp(ws, { t: 'genesis', state: firstState(ada.id) }, [], laptop);
      await id.setPin(genesis.id);
      // The stolen phone lets Dee in beside Bo: ordered before Ada's revocation, which had not seen it (by ID, linearOrder).
      const toBo = makeOp(ws, member(bo), [genesis.id], phone);
      let toDee: PolicyEntry, dee: Person;
      do {
        dee = person();
        toDee = makeOp(ws, member(dee), [genesis.id], phone);
      } while (toDee.id > toBo.id);
      const list = [...[ada, bo, dee].flatMap((p) => events(p, ws)), stated(laptop, ada, 'Ada', ws), stated(phone, ada, 'Ada', ws), signs(phoneDevice, phone, ws), ...[genesis, toBo, toDee].map((e) => record(e, ws)), revokedBy(phone, ada, laptopDevice, [toBo.id], [], ws)];
      // Passed on by a device not yet known to be Ada's: cut by the order alone, Dee before it.
      expect((await id.policy(list)).groups.get(WORKSPACE)!.has(dee.id)).toBe(true);
      // Then its key comes, Ada's: her word, by what it had seen.
      expect((await id.policy([...list, signs(laptopDevice, laptop, ws)])).groups.get(WORKSPACE)!.has(dee.id)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a key a recovery left behind, not revoked (0830; 1000 A1)', () => {
  it('is cut with its person as they are taken out, and counts whole again once they are back', () => {
    const ada = person();
    const key = crypto.keyPair(), recovery = crypto.keyPair();
    const icp = incept(key, recovery);
    const bo: Person = { id: identityId(icp), key, events: [icp] };
    const adas = crypto.keyPair(), bos = crypto.keyPair();
    const [mine, inSpace] = ['aa'.repeat(20), 'cc'.repeat(20)];
    // Bo recovers, keeping no key: the one his device signed with is his past word, all of it, until a cutoff is said.
    const recovered = signRecord({ kind: 'key-event', workspace: WS, subject: bo.id, event: rotate(bo.events, recovery, crypto.keyPair(), []) }, relay);
    const who = [...events(ada), ...events(bo), stated(adas, ada, 'Ada'), stated(bos, bo, 'Bo'), recovered];
    const entries = [makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], adas)];
    const add = (op: PolicyOp) => void entries.push(makeOp(WS, op, [entries.at(-1)!.id], adas));
    const cut = () => {
      const all = [...who, ...entries.map((e) => record(e))];
      const ids = identitiesOf(all);
      return cutKeysOf(all, ids, whoOf(all, ids), policyInOrder(all, WS, entries[0]!.id)).get(hex(bos));
    };
    add(member(bo));
    expect(cut()).toMatchObject({ person: bo.id, commits: null });
    add({ t: 'revoke', group: WORKSPACE, who: bo.id, cutoff: [mine], inSpaces: [inSpace] });
    expect(cut()).toMatchObject({ person: bo.id, commits: [mine], inSpaces: [inSpace] });
    add(member(bo));
    expect(cut()).toMatchObject({ person: bo.id, commits: null });
  });
});

describe('a recovery after a thief’s moves, and the thief’s flood of moves after it (0793)', () => {
  const MOST: PeopleMost = { keyEvents: 4, person: 6, key: 2, outsiders: 30 };

  it('is still followed: the moves its rotation goes on from are kept before others made beside them', async () => {
    const key = crypto.keyPair(), recovery = crypto.keyPair();
    const log: KeyEvent[] = [incept(key, recovery, 1)];
    const id = identityId(log[0] as Parameters<typeof identityId>[0]);
    // The thief, holding the identity's key, moves it twice; Ada's device sees both and recovers after them.
    const k1 = crypto.keyPair(), k2 = crypto.keyPair();
    log.push(await move(log, edSigner(key), edSigner(k1), [], 2));
    log.push(await move(log, edSigner(k1), edSigner(k2), [], 3));
    const recovered = rotate(log, recovery, crypto.keyPair(), [], 4);
    // Then floods moves from the inception, beside the first, with the key it still holds.
    const flood: KeyEvent[] = [];
    for (let i = 0; i < 5; i++) flood.push(await move(log.slice(0, 1), edSigner(key), edSigner(crypto.keyPair()), [], 10 + i));
    const records = [...log, recovered, ...flood].map((e) => signRecord({ kind: 'key-event', workspace: WS, subject: id, event: e }, relay));
    const { over } = overShares(records, MOST);
    const kept = records.filter((r) => !over.has(r)).map((r) => r.event!);
    const state = resolveAll(kept).get(id)!;
    expect(state.disputed).toBe(false);
    expect(state.current).toBe(hex(recovery));
  });
});

describe('the lines a recovery is on, kept first past an identity’s share (0793, 0801)', () => {
  const MOST: PeopleMost = { keyEvents: 4, person: 6, key: 2, outsiders: 30 };
  const recordsOf = (id: string, events: KeyEvent[]) => events.map((e) => signRecord({ kind: 'key-event', workspace: WS, subject: id, event: e }, relay));
  const keptOf = (records: MemberRecord[], most = MOST) => {
    const { over } = overShares(records, most);
    return records.filter((r) => !over.has(r));
  };

  it('keeps the moves the person made after recovering before a flood beside the log’s first', async () => {
    const key = crypto.keyPair(), recovery = crypto.keyPair();
    const log: KeyEvent[] = [incept(key, recovery, 1)];
    const id = identityId(log[0] as Parameters<typeof identityId>[0]);
    log.push(await move(log, edSigner(key), edSigner(crypto.keyPair()), [], 2));
    log.push(rotate(log, recovery, crypto.keyPair(), [], 3));
    const after = crypto.keyPair();
    log.push(await move(log, edSigner(recovery), edSigner(after), [], 4));
    const flood: KeyEvent[] = [];
    for (let i = 0; i < 5; i++) flood.push(await move(log.slice(0, 1), edSigner(key), edSigner(crypto.keyPair()), [], 10 + i));
    const state = resolveAll(keptOf(recordsOf(id, [...flood, ...log])).map((r) => r.event!)).get(id)!;
    expect(state.disputed).toBe(false);
    expect(state.current).toBe(hex(after));
  });

  it('keeps the same on a device that holds its own events beside them, counted as the others count (seed 1)', async () => {
    // Ada moves, then recovers after her move, on her laptop; the thief, holding her first key and her recovery key,
    // moves and rotates beside her (a dispute: not hers to settle), and floods moves from the inception. Ranked by the log
    // as followed, the laptop, which never lets go of its own move and rotation, followed her log where it had let go of
    // the thief's move, Bo's the dispute: each kept other events, and they differed on whether Ada was in dispute.
    const MOST8: PeopleMost = { ...MOST, keyEvents: 8 };
    const key = crypto.keyPair(), recovery = crypto.keyPair(), next = crypto.keyPair();
    const icp = incept(key, recovery, 1);
    const id = identityId(icp);
    const mine = await move([icp], edSigner(key), edSigner(crypto.keyPair()), [], 2);
    const recovered = rotate([icp, mine], recovery, next, [], 3);
    const theirs = await move([icp], edSigner(key), edSigner(crypto.keyPair()), [], 4);
    const leaked = rotate([icp, theirs], recovery, crypto.keyPair(), [], 5);
    const flood: KeyEvent[] = [];
    for (let i = 0; i < 8; i++) flood.push(await move([icp], edSigner(key), edSigner(crypto.keyPair()), [], 10 + i));
    const all = recordsOf(id, [icp, mine, recovered, theirs, leaked, ...flood]);
    const sorted = (rs: MemberRecord[]) => rs.map((r) => r.sig).sort();
    const atOnce = sorted(keptOf(all, MOST8));
    // The lines of both rotations, whatever the flood.
    expect(atOnce).toEqual(expect.arrayContaining(sorted(all.slice(0, 5))));
    // The laptop: its own line and the flood first (its own never let go of), then the thief's move and rotation too.
    const own = new Set([all[1]!, all[2]!]);
    const letGo = (offered: MemberRecord[]) => {
      const now = [...new Set(offered)];
      const { over } = overShares(now, MOST8);
      return now.filter((r) => !over.has(r) || own.has(r));
    };
    const laptop = letGo([...letGo([...all.slice(0, 3), ...all.slice(5)]), ...all.slice(3)]);
    expect(sorted(keptOf(laptop, MOST8))).toEqual(atOnce);
    // Bo: the thief's first.
    expect(sorted(keptOf(letGo([...keptOf([all[0]!, ...all.slice(3)], MOST8), ...all.slice(1, 3)]), MOST8))).toEqual(atOnce);
  });
});

describe('a recovery’s word on the keys it keeps (0708, 0801)', () => {
  it('stands over a thief’s move before it that left them out', async () => {
    const [key, recovery, thiefs] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const [laptop, phone, thief] = ['aa'.repeat(32), 'bb'.repeat(32), 'cc'.repeat(32)];
    const icp = incept(key, recovery);
    // The thief, holding the identity's key, moves it, keeping their own device's key alone.
    const moved = await move([icp], edSigner(key), edSigner(thiefs), [thief]);
    // Ada recovers after it, from the log her laptop holds, keeping her laptop.
    const state = resolve([icp, moved, rotate([icp, moved], recovery, crypto.keyPair(), [laptop])])!;
    expect(state.disputed).toBe(false);
    expect(vouchCounts(state, hex(key), laptop)).toBe(true);
    expect(vouchCounts(state, hex(key), phone)).toBe(false);
    expect(vouchCounts(state, hex(thiefs), thief)).toBe(false);
  });
});

describe('records judged from a device out (0792, A2)', () => {
  const ws = WS;
  const device = crypto.keyPair(), self = crypto.keyPair();
  const standing = (over: Partial<Standing> = {}): Standing => ({ workspace: ws, self: hex(self), members: new Set(), removed: new Set([hex(device)]), managers: new Set(), ...over });
  const p = person();

  it('takes what is its makers’ word in their own signatures, as from a device never seen', () => {
    expect(judge(signRecord({ kind: 'key-event', workspace: ws, subject: p.id, event: p.events[0]! }, device), standing())).toBe('take');
    const key = crypto.keyPair();
    const m = vouchMessage(hex(key), p.id, 'Ada', false, 'cd'.repeat(32));
    const vouch = signRecord({ kind: 'vouch', workspace: ws, subject: hex(key), person: p.id, personKey: hex(p.key), name: 'Ada', proof: sign(m, p.key, 'identity'), keyProof: sign(m, key, 'device'), box: 'cd'.repeat(32) }, device);
    expect(judge(vouch, standing())).toBe('take');
    const genesis = makeOp(ws, { t: 'genesis', state: firstState(p.id) }, [], key);
    expect(judge(signRecord({ kind: 'policy', workspace: ws, subject: genesis.id, op: genesis.op, parents: genesis.parents, signer: genesis.signer, proof: genesis.proof }, device), standing())).toBe('take');
    // Not what the device says of its own (its secret, its name for the workspace): refused, as before.
    expect(judge(signRecord({ kind: 'secret', workspace: ws, subject: 'ee'.repeat(32) }, device), standing())).toBe('refuse');
  });

  it('takes its person’s revocation from a device whose own key the thief revoked, once it says who it is again', () => {
    const r = revokedBy(crypto.keyPair(), p, device, []);
    // Its key revoked (by the thief, with the identity's key they held): out, and no longer its person's device now.
    expect(judge(r, standing())).toBe('refuse');
    expect(judge(r, standing({ back: new Set([hex(device)]) }))).toBe('wait');
    // Its key was its person's (who.ts, personOfKey): their word, as who.ts counts it (ownWrapped).
    expect(judge(r, standing({ back: new Set([hex(device)]), once: new Map([[hex(device), p.id]]) }))).toBe('take');
    expect(judge(r, standing({ removed: new Set(), once: new Map([[hex(device), p.id]]) }))).toBe('take');
    expect(judge(r, standing({ removed: new Set(), once: new Map([[hex(device), 'someone else']]) }))).toBe('wait');
  });
});
