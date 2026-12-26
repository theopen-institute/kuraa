// The workspace's one log (1013): each entry judged by who was who and what the policy was just before it, and by
// nothing after it. The past bugs of reading it otherwise, each as a log; and, for any log, that more after it changes
// nothing before, and that every device holding the same records reads the same log.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { revokeKeyMessage, sign, signRecord, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, move, rotate, type KeyEvent } from '../src/peers/kel.js';
import { WORKSPACE } from '../src/peers/policy.js';
import { handoverMessage, makeOp, firstState, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { logKey, logOrder, logState, policyByLog } from '../src/peers/log.js';

type Key = ReturnType<typeof crypto.keyPair>;
interface Person { id: string; key: Key; recovery: Key; events: KeyEvent[] }

const WS = 'ab'.repeat(16);
const hex = (k: Key) => k.publicKey.toString('hex');
const relay = crypto.keyPair();
const local = (k: Key) => ({ publicKey: hex(k), sign: async (t: Uint8Array) => crypto.sign(Buffer.from(t), k.secretKey) });

function person(): Person {
  const key = crypto.keyPair();
  const recovery = crypto.keyPair();
  const icp = incept(key, recovery);
  return { id: identityId(icp), key, recovery, events: [icp] };
}
const event = (p: Person, e: KeyEvent) => signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: e }, relay);
const began = (p: Person) => event(p, p.events[0]!);
/** The person's identity recovered (their recovery key its key from now), keeping `keep` as their devices' keys. */
function recovered(p: Person, keep: Key[]): MemberRecord {
  const next = crypto.keyPair();
  const e = rotate(p.events, p.recovery, next, keep.map(hex));
  p.events.push(e);
  p.key = p.recovery;
  p.recovery = next;
  return event(p, e);
}
/** The person's identity moved to a new key, keeping `keep`. */
async function moved(p: Person, keep: Key[]): Promise<MemberRecord> {
  const to = crypto.keyPair();
  const e = await move(p.events, local(p.key), local(to), keep.map(hex));
  p.events.push(e);
  p.key = to;
  return event(p, e);
}
/** A person's statement for a device's signing key (0702), their `n`th. */
function device(key: Key, p: Person, n?: number): MemberRecord {
  const box = 'cd'.repeat(32);
  const m = vouchMessage(hex(key), p.id, 'X', false, box);
  return signRecord({ kind: 'vouch', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), name: 'X', proof: sign(m, p.key, 'identity'), keyProof: sign(m, key, 'device'), box, ...(n !== undefined ? { n } : {}) }, relay);
}
const revoke = (key: Key, p: Person, heads?: string[]) =>
  signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key, 'identity'), ...(heads ? { policyHeads: heads } : {}) }, relay);
const record = (e: PolicyEntry) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, relay);
const member = (who: Person): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: who.id, role: 'member' });
const admin = (who: Person): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: who.id, role: 'admin' });
const handover = (genesis: string, by: Person, to: Person, with_: Key): PolicyOp => ({
  t: 'owner', who: to.id, n: 1, personKey: hex(by.key),
  given: sign(handoverMessage(WS, genesis, { who: to.id }, 1, hex(with_)), by.key, 'identity'),
});
const isIn = (log: MemberRecord[], pin: string, who: Person) => policyByLog(log, WS, pin).groups.get(WORKSPACE)!.has(who.id);

/** Ada's workspace: her laptop and phone, and Bo's and Cy's identities known. */
function workspace() {
  const [ada, bo, cy] = [person(), person(), person()];
  const [laptop, phone, bos] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop);
  let tip = genesis.id;
  const op = (o: PolicyOp, key: Key) => {
    const e = makeOp(WS, o, [tip], key);
    tip = e.id;
    return record(e);
  };
  const start = [began(ada), device(laptop, ada), device(phone, ada), began(bo), device(bos, bo), began(cy), record(genesis)];
  return { ada, bo, cy, laptop, phone, bos, pin: genesis.id, start, op };
}

describe('what is done later changes nothing before it (1013)', () => {
  it('whom a device let in stays in after its person recovers their identity without it, and nothing it signs after counts', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.phone);
    const recovery = recovered(w.ada, [w.laptop]);
    const toCy = w.op(member(w.cy), w.phone);
    const log = [...w.start, toBo, recovery, toCy];
    expect(isIn(log, w.pin, w.bo)).toBe(true);
    expect(isIn(log, w.pin, w.cy)).toBe(false);
    // The same recovery before both: neither.
    expect(isIn([...w.start, recovery, toBo, toCy], w.pin, w.bo)).toBe(false);
  });

  it('whom a device let in stays in after the device’s key is revoked, whatever the revocation says its maker had seen', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.phone);
    const log = [...w.start, toBo, revoke(w.phone, w.ada, [w.pin]), w.op(member(w.cy), w.phone)];
    expect(isIn(log, w.pin, w.bo)).toBe(true);
    expect(isIn(log, w.pin, w.cy)).toBe(false);
  });

  it('a device stated only by a later key of its identity signs what counts from that statement on (0.34.0’s loss of a member)', () => {
    // Dee's identity began with one key and was recovered; the key it has since stated her old device, which let Bo in
    // and was revoked after.
    const w = workspace();
    const dee = person();
    const [old, now] = [crypto.keyPair(), crypto.keyPair()];
    const first = began(dee);
    const rot = recovered(dee, []);
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(dee.id) }, [], now);
    const toBo = makeOp(WS, member(w.bo), [genesis.id], old);
    const log = [first, rot, device(old, dee), device(now, dee), began(w.bo), record(genesis), record(toBo), revoke(old, dee)];
    expect(isIn(log, genesis.id, w.bo)).toBe(true);
    const toCy = makeOp(WS, member(w.cy), [toBo.id], old);
    expect(isIn([...log, began(w.cy), record(toCy)], genesis.id, w.cy)).toBe(false);
  });

  it('a handover stands after its giver moves their identity, and after they recover it; one made with a key left behind before it does not', async () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.laptop);
    const given = w.op(handover(w.pin, w.ada, w.bo, w.laptop), w.laptop);
    const log = [...w.start, toBo, given];
    expect(policyByLog(log, WS, w.pin).owner).toBe(w.bo.id);
    log.push(await moved(w.ada, [w.laptop, w.phone]));
    expect(policyByLog(log, WS, w.pin).owner).toBe(w.bo.id);
    log.push(recovered(w.ada, []));
    expect(policyByLog(log, WS, w.pin).owner).toBe(w.bo.id);
    // The identity recovered first: its key of before hands nothing over.
    const v = workspace();
    const stale = handover(v.pin, v.ada, v.bo, v.laptop);
    const to = v.op(member(v.bo), v.laptop);
    expect(policyByLog([...v.start, to, recovered(v.ada, [v.laptop]), v.op(stale, v.laptop)], WS, v.pin).owner).toBe(v.ada.id);
  });

  it('an operation is its maker’s only once their statement for its key is before it', () => {
    const w = workspace();
    const [toBo, makeAdmin] = [w.op(member(w.bo), w.laptop), w.op(admin(w.bo), w.laptop)];
    const byBo = w.op(member(w.cy), w.bos);
    const without = w.start.filter((r) => !(r.kind === 'vouch' && r.subject === hex(w.bos)));
    expect(isIn([...w.start, toBo, makeAdmin, byBo], w.pin, w.cy)).toBe(true);
    expect(isIn([...without, toBo, makeAdmin, byBo, device(w.bos, w.bo)], w.pin, w.cy)).toBe(false);
  });

  it('for any log, what a longer log counts of its operations is what it counted', () => {
    for (let run = 0; run < 30; run++) {
      const w = workspace();
      const keys = [w.laptop, w.phone, w.bos];
      const people = [w.bo, w.cy, person(), person()];
      const log = [...w.start, w.op(admin(w.bo), w.laptop)];
      const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]!;
      for (let i = 0; i < 14; i++) {
        const roll = Math.random();
        if (roll < 0.6) log.push(w.op(Math.random() < 0.7 ? member(pick(people)) : { t: 'revoke', group: WORKSPACE, who: pick(people).id }, pick(keys)));
        else if (roll < 0.75) log.push(revoke(pick([w.phone, w.bos]), roll < 0.7 ? w.ada : w.bo));
        else if (roll < 0.9) log.push(recovered(pick([w.ada, w.bo]), Math.random() < 0.5 ? [w.laptop, w.bos] : []));
        else log.push(device(pick(keys), pick([w.ada, w.bo])));
      }
      for (let n = w.start.length; n < log.length; n++) {
        const short = policyByLog(log.slice(0, n), WS, w.pin);
        const whole = policyByLog(log, WS, w.pin);
        const ops = log.slice(0, n).filter((r) => r.kind === 'policy').map((r) => r.subject);
        expect(ops.filter((id) => whole.counted.has(id))).toEqual(ops.filter((id) => short.counted.has(id)));
      }
    }
  });
});

describe('the log in one order (1013)', () => {
  const shuffled = <T>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

  it('is read alike from the same records however they came, placed or not', () => {
    const w = workspace();
    const records = [...w.start, w.op(member(w.bo), w.laptop), revoke(w.phone, w.ada, [w.pin]), w.op(member(w.cy), w.laptop), recovered(w.ada, [w.laptop])];
    const whole = logOrder(records, WS, []);
    const placed = whole.tail.slice(0, 5);
    for (let i = 0; i < 20; i++) {
      const mixed = shuffled(records);
      expect(logOrder(mixed, WS, []).tail).toEqual(whole.tail);
      expect(logOrder(mixed, WS, placed).order.map(logKey)).toEqual(logOrder(records, WS, placed).order.map(logKey));
    }
    expect(whole.settles).toBe(whole.tail.length);
  });

  it('keeps what is placed where it was placed, whatever comes after', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.phone);
    const first = logOrder([...w.start, toBo], WS, []);
    // The phone's key left behind by a recovery that comes after Bo was placed: after him in the log, and he stays.
    const records = [...w.start, toBo, recovered(w.ada, [w.laptop])];
    const log = logOrder(records, WS, first.tail);
    expect(log.order.map(logKey).slice(0, first.tail.length)).toEqual(first.order.map(logKey));
    expect(isIn(log.order, w.pin, w.bo)).toBe(true);
    // Not placed either: a change of an identity comes as late as what rests on it lets it, so what the phone signed
    // before its person recovered without it stands (a revocation saying what it had seen is what cuts).
    expect(isIn(logOrder(records, WS, []).order, w.pin, w.bo)).toBe(true);
  });

  it('a signing key is the first identity’s that claims it in the log, whoever claims it after', () => {
    const w = workspace();
    const eve = person();
    const theirs = signRecord({ ...device(w.laptop, eve), sig: undefined } as never, relay);
    const toBo = w.op(member(w.bo), w.laptop);
    const placed = logOrder([...w.start, toBo], WS, []).tail;
    const log = logOrder([...w.start, toBo, began(eve), theirs, w.op(member(w.cy), w.laptop)], WS, placed);
    expect(isIn(log.order, w.pin, w.bo)).toBe(true);
    expect(isIn(log.order, w.pin, w.cy)).toBe(true);
  });

  it('places nothing from the first entry that names a record not held', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.laptop);
    const toCy = w.op(member(w.cy), w.laptop);
    const log = logOrder([...w.start, toCy], WS, []);
    expect(log.waitsFor).toBe(toBo.subject);
    expect(log.tail.slice(0, log.settles)).not.toContain(`p:${toCy.subject}`);
  });

  it('has each entry not placed after what it rests on: its identity, the claim on its key, what its maker had seen', () => {
    const w = workspace();
    const records = [...w.start, w.op(admin(w.bo), w.laptop), w.op(member(w.cy), w.bos)];
    for (let i = 0; i < 10; i++) {
      const { tail } = logOrder(shuffled(records), WS, []);
      const at = (r: MemberRecord) => tail.indexOf(logKey(r));
      expect(at(records[0]!)).toBeLessThan(at(records[1]!));
      expect(at(records[1]!)).toBeLessThan(at(records[6]!));
      expect(at(records[3]!)).toBeLessThan(at(records[4]!));
      expect(at(records[4]!)).toBeLessThan(at(records[8]!));
      expect(at(records[7]!)).toBeLessThan(at(records[8]!));
      expect(isIn(logOrder(shuffled(records), WS, []).order, w.pin, w.cy)).toBe(true);
    }
  });

  it('puts a revocation after what its key made beside it, which stands, and a handover after the revocation, counting for nothing', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.phone);
    // The phone, stolen, lets Cy in and hands the workspace to him; Ada's revocation had seen Bo let in, no more.
    // Cy is in, to be taken out by a new entry; the handover, which nothing undoes, falls after the cut.
    const toCy = w.op(member(w.cy), w.phone);
    const given = w.op(handover(w.pin, w.ada, w.cy, w.phone), w.phone);
    const cut = revoke(w.phone, w.ada, [toBo.subject]);
    for (let i = 0; i < 10; i++) {
      const log = logOrder(shuffled([...w.start, toBo, toCy, given, cut]), WS, []);
      expect(log.tail.indexOf(logKey(toBo))).toBeLessThan(log.tail.indexOf(logKey(cut)));
      expect(log.tail.indexOf(logKey(toCy))).toBeLessThan(log.tail.indexOf(logKey(cut)));
      expect(log.tail.indexOf(logKey(cut))).toBeLessThan(log.tail.indexOf(logKey(given)));
      const p = policyByLog(log.order, WS, w.pin);
      expect(p.groups.get(WORKSPACE)!.has(w.bo.id)).toBe(true);
      expect(p.groups.get(WORKSPACE)!.has(w.cy.id)).toBe(true);
      expect(p.owner).toBe(w.ada.id);
    }
    // The revocation naming an operation not held here waits for nothing (it would wait for good where that
    // operation was let go of): it settles by what is here. What the phone signed after that operation waits for it,
    // as any operation whose parents are not held.
    const lacking = logOrder([...w.start, toCy, given, cut], WS, []);
    expect(lacking.tail.slice(0, lacking.settles)).toContain(logKey(cut));
    expect(lacking.waitsFor).toBe(toBo.subject);
    expect(lacking.tail.slice(lacking.settles).sort()).toEqual([logKey(toCy), logKey(given)].sort());
    expect(policyByLog(lacking.order, WS, w.pin).owner).toBe(w.ada.id);
  });

  it('someone taken out gains nothing by taking out whoever did it: their rule beside the removal comes after it, whatever the keys (1039, finding 2)', () => {
    for (let i = 0; i < 12; i++) {
      const w = workspace();
      const toBo = w.op(admin(w.bo), w.laptop);
      // Apart, each on what both had seen: Ada takes Bo out; Bo says only he may change any file, then takes Ada out.
      const out = record(makeOp(WS, { t: 'revoke', group: WORKSPACE, who: w.bo.id }, [toBo.subject], w.phone));
      const rule = makeOp(WS, { t: 'perm', path: '', write: [w.bo.id] }, [toBo.subject], w.bos);
      const back = record(makeOp(WS, { t: 'revoke', group: WORKSPACE, who: w.ada.id }, [rule.id], w.bos));
      const records = [...w.start, toBo, out, record(rule), back];
      const log = logOrder(shuffled(records), WS, [], true, null, w.pin);
      expect(new Set(log.tail).size).toBe(log.tail.length);
      expect(log.settles).toBe(log.tail.length);
      expect(log.tail.indexOf(logKey(out))).toBeLessThan(log.tail.indexOf(`p:${rule.id}`));
      const p = policyByLog(log.order, WS, w.pin);
      expect(p.groups.get(WORKSPACE)!.has(w.bo.id)).toBe(false);
      expect(p.mayWrite(w.ada.id, 'notes.md')).toBe(true);
      expect(logOrder(shuffled(records), WS, [], true, null, w.pin).tail).toEqual(log.tail);
    }
  });

  it('what a dropped key signed beside its drop comes after it, and counts for nothing; what its dropper had seen stands (1039, finding 2)', () => {
    for (let i = 0; i < 6; i++) {
      const w = workspace();
      const toBo = w.op(member(w.bo), w.phone);
      // Ada's laptop drops her phone, having seen Bo let in; whoever holds the phone lets Cy in beside it.
      const drop = record(makeOp(WS, { t: 'drop', key: hex(w.phone) }, [toBo.subject], w.laptop));
      const toCy = record(makeOp(WS, member(w.cy), [toBo.subject], w.phone));
      const log = logOrder(shuffled([...w.start, toBo, drop, toCy]), WS, [], true, null, w.pin);
      expect(log.tail.indexOf(logKey(toBo))).toBeLessThan(log.tail.indexOf(logKey(drop)));
      expect(log.tail.indexOf(logKey(drop))).toBeLessThan(log.tail.indexOf(logKey(toCy)));
      expect(isIn(log.order, w.pin, w.bo)).toBe(true);
      expect(isIn(log.order, w.pin, w.cy)).toBe(false);
    }
  });

  it('cuts everything its key makes after a revocation placed', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.phone);
    const cut = revoke(w.phone, w.ada, [toBo.subject]);
    // The owner's device has placed the revocation: what the phone signs then comes after it, and counts for nothing.
    const placed = logOrder([...w.start, toBo, cut], WS, []).tail;
    const toCy = w.op(member(w.cy), w.phone);
    const p = policyByLog(logOrder(shuffled([...w.start, toBo, cut, toCy]), WS, placed).order, WS, w.pin);
    expect(p.groups.get(WORKSPACE)!.has(w.bo.id)).toBe(true);
    expect(p.groups.get(WORKSPACE)!.has(w.cy.id)).toBe(false);
  });

  it('goes on where two keys’ revocations each name what the other’s key did', () => {
    const w = workspace();
    // Made apart, each on the genesis: the phone's revocation had seen the laptop's alone, and the laptop's the phone's.
    const x = makeOp(WS, member(w.bo), [w.pin], w.phone);
    const y = makeOp(WS, member(w.cy), [w.pin], w.laptop);
    const records = [...w.start, record(x), record(y), revoke(w.phone, w.ada, [y.id]), revoke(w.laptop, w.ada, [x.id])];
    const whole = logOrder(records, WS, []);
    expect(new Set(whole.tail).size).toBe(whole.tail.length);
    expect(whole.settles).toBe(whole.tail.length);
    for (let i = 0; i < 10; i++) expect(logOrder(shuffled(records), WS, []).tail).toEqual(whole.tail);
  });

  it('has a handover after a recovery of its giver’s identity, neither placed: it counts for nothing, and so after a move', async () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.laptop);
    const given = w.op(handover(w.pin, w.ada, w.bo, w.laptop), w.laptop);
    const before = [...w.start, toBo, given];
    expect(policyByLog(logOrder(before, WS, []).order, WS, w.pin).owner).toBe(w.bo.id);
    const other = workspace();
    const otherBo = other.op(member(other.bo), other.laptop);
    const otherGiven = other.op(handover(other.pin, other.ada, other.bo, other.laptop), other.laptop);
    const afterMove = [...other.start, otherBo, otherGiven, await moved(other.ada, [other.laptop, other.phone])];
    expect(policyByLog(logOrder(afterMove, WS, []).order, WS, other.pin).owner).toBe(other.ada.id);
    const afterRecovery = [...before, recovered(w.ada, [w.laptop, w.phone])];
    expect(policyByLog(logOrder(afterRecovery, WS, []).order, WS, w.pin).owner).toBe(w.ada.id);
    // Placed first, it stands.
    const placed = logOrder(before, WS, []).tail;
    expect(policyByLog(logOrder(afterRecovery, WS, placed).order, WS, w.pin).owner).toBe(w.bo.id);
  });

  // A real workspace read so (2026-12-22): its owner's key vouched for before 0702, and stated as a device only by
  // the key their identity moved to. Its claim placed by the vouch, all the key signed came before what made it a device.
  it('has a claim after the change that brought in the key of the statement that makes it a device, not of a vouch of before', async () => {
    const [ada, bo] = [person(), person()];
    const laptop = crypto.keyPair();
    const m = vouchMessage(hex(laptop), ada.id, 'X', false);
    const before = signRecord({ kind: 'vouch', workspace: WS, subject: hex(laptop), person: ada.id, personKey: hex(ada.key), name: 'X', proof: sign(m, ada.key, 'identity'), keyProof: sign(m, laptop, 'device') }, relay);
    const start = began(ada);
    const move_ = await moved(ada, [laptop]);
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop);
    const toBo = makeOp(WS, member(bo), [genesis.id], laptop);
    const records = [start, before, move_, device(laptop, ada), began(bo), record(genesis), record(toBo)];
    const log = logOrder(records, WS, []);
    // The statement under the key moved to is a claim of its own (the review of 22 December): after the move, and
    // all the key signed after it.
    const stated = records[3]!;
    expect(log.tail.indexOf(logKey(move_))).toBeLessThan(log.tail.indexOf(logKey(stated)));
    expect(log.tail.indexOf(logKey(stated))).toBeLessThan(log.tail.indexOf(logKey(record(genesis))));
    expect(isIn(log.order, genesis.id, bo)).toBe(true);
  });
});

// What the review of 22 December found (1013, its 1): a statement under another of its identity's keys is a claim of
// its own, placed where it comes, so one made later changes nothing placed.
describe('what the review of 22 December found (1013)', () => {
  it('a statement made after its claim was placed changes nothing placed', () => {
    const w = workspace();
    const di = person();
    const bophone = crypto.keyPair();
    const records = [...w.start, device(bophone, w.bo), began(di), w.op(admin(w.bo), w.laptop)];
    // Bo recovers his identity without his phone, whose key then lets Di in: refused, and all of it placed.
    records.push(recovered(w.bo, [w.bos]), w.op(member(di), bophone));
    const placed = [...new Set(records.map(logKey))];
    expect(isIn(logOrder(records, WS, placed).order, w.pin, di)).toBe(false);
    // The phone's key stated again under Bo's new identity key: the same places, and Di must stay out.
    const after = [...records, device(bophone, w.bo)];
    const again = after.at(-1)!;
    expect(logOrder(after, WS, placed).tail).toEqual([logKey(again)]);
    expect(isIn(logOrder(after, WS, placed).order, w.pin, di)).toBe(false);
    expect(logState(logOrder(after, WS, placed, false).order, WS, w.pin)).toBe(logState(logOrder(records, WS, placed, false).order, WS, w.pin));
    // And what the phone signs after its key is stated again counts: Bo is an admin still.
    const toDi = makeOp(WS, member(di), [records.at(-1)!.subject], bophone);
    expect(isIn(logOrder([...after, record(toDi)], WS, placed).order, w.pin, di)).toBe(true);
  });
});

describe('the second full audit of 24 December', () => {
  it('R2: a ring of joins and admits across two pairs does not turn the tail\u2019s order off: every operation still after its parents', () => {
    const w = workspace();
    const [k, link] = [crypto.keyPair(), 'ab'.repeat(8)];
    const join = { t: 'join', group: WORKSPACE, role: 'member', link, once: false, granter: hex(w.laptop), grant: 'cd'.repeat(64) } as PolicyOp;
    const admit: PolicyOp = { t: 'admit', link, key: hex(k) };
    const beside = makeOp(WS, member(w.bo), [w.pin], w.laptop);
    const j1 = makeOp(WS, join, [w.pin], k);
    const j2 = makeOp(WS, join, [beside.id], k);
    // Each admit made having seen the other pair's join: each join waits for the admit that does not rest on it.
    const a1 = makeOp(WS, admit, [j1.id], w.laptop);
    const a2 = makeOp(WS, admit, [j2.id], w.laptop);
    const after: PolicyEntry[] = [];
    for (let i = 0, tip = [a1.id, a2.id]; i < 8; i++, tip = [after.at(-1)!.id]) after.push(makeOp(WS, i % 2 ? member(w.cy) : admin(w.cy), tip, w.laptop));
    const ops = [beside, j1, j2, a1, a2, ...after];
    const read = logOrder([...w.start, ...ops.map(record)], WS, []);
    const at = new Map(read.tail.map((key, i) => [key, i]));
    for (const e of ops) for (const parent of e.parents) expect(at.get(`p:${parent}`)!, e.op.t).toBeLessThan(at.get(`p:${e.id}`)!);
    expect(read.settles).toBe(read.tail.length);
  });

  it('R4: a cut beside a long chain of operations is ordered without a call for each', () => {
    const w = workspace();
    // Ada's identity recovered, a tablet stated by its new key, and all the tablet then made: each rests on the one
    // before, the first on the tablet's claim, and that on the recovery.
    const cut = recovered(w.ada, [w.laptop]);
    const tablet = crypto.keyPair();
    const ops: MemberRecord[] = [];
    for (let i = 0; i < 12_000; i++) ops.push(w.op(i % 2 ? member(w.bo) : admin(w.bo), tablet));
    const read = logOrder([...w.start, cut, device(tablet, w.ada), ...ops], WS, []);
    expect(read.tail.length).toBeGreaterThan(12_000);
  });

  it('the third full audit, F: a stranger\u2019s thousands of admits of one link and key, and joins by it, are ordered without a walk for each pair', () => {
    const w = workspace();
    const [k, link] = [crypto.keyPair(), 'ab'.repeat(8)];
    const join = { t: 'join', group: WORKSPACE, role: 'member', link, once: false, granter: hex(w.laptop), grant: 'cd'.repeat(64) } as PolicyOp;
    const ops: PolicyEntry[] = [];
    let tip = w.pin;
    for (let i = 0; i < 2000; i++) {
      ops.push(makeOp(WS, { t: 'admit', link, key: hex(k) }, [tip], k));
      tip = ops.at(-1)!.id;
    }
    for (let i = 0; i < 200; i++) ops.push(makeOp(WS, join, [ops[i * 7]!.id], k));
    const began = Date.now();
    const read = logOrder([...w.start, ...ops.map(record)], WS, []);
    expect(Date.now() - began).toBeLessThan(4000);
    const at = new Map(read.tail.map((key, i) => [key, i]));
    for (const e of ops) for (const parent of e.parents) if (at.has(`p:${parent}`)) expect(at.get(`p:${parent}`)!).toBeLessThan(at.get(`p:${e.id}`)!);
  });
});

