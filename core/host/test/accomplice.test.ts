// Three holes the audit of 19 December found in how the policy is read, mended (0931): a revocation of the owner's
// signing key by someone else's identity, placed, no longer stops the owner's checkpoints; a device of the owner's
// dropped in the policy writes no checkpoint that counts; and an unlink shuts a link as judging has it, for every group
// where an admin of the workspace made it, for its own group where an admin of that group did.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { checkpointMessage, claimKey, judge as verdictOn, readRecord, recordKey, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, rotate, type KeyEvent } from '../src/peers/kel.js';
import { WORKSPACE, type Role } from '../src/peers/policy.js';
import { handoverMessage, makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { ORDERED_KINDS, judgeFor, policyRead, recordOrder } from '../src/peers/policyOrder.js';
import { stateSaid } from './policyOrderOf.js';
import { checkpointId, nextCheckpoint } from '../src/peers/checkpoints.js';
import { logKey } from '../src/peers/log.js';
import { PEOPLE_MOST, overShares } from '../src/peers/peopleQuota.js';
import { OPERATIONS_MOST, SHARE_MOST, STRANGER_MOST } from '../src/peers/judging.js';
import { appointsAfter, evaluate, joinOp, newSpace } from './policyOf.js';

/**
 * A handover by its giver's identity's own act (0979): to `who` (or, with `link`, whoever joins by it), the `n`th of the
 * workspace's, signed by `by`'s identity key for the operation `d`'s signing key makes.
 */
const handedBy = (genesis: string, by: Person, who: Person, d: Device, n = 1, link?: string): PolicyOp => ({
  t: 'owner', who: who.id, n, ...(link ? { link } : {}), personKey: hex(by.key),
  given: sign(handoverMessage(WS, genesis, { who: who.id, ...(link ? { link } : {}) }, n, hex(d.signing)), by.key, 'identity'),
});

type Key = ReturnType<typeof crypto.keyPair>;
interface Person { id: string; key: Key; events: KeyEvent[]; recovery?: Key }
/** A device: its own key and the key it signs operations with. */
interface Device { device: Key; signing: Key }

const WS = 'ab'.repeat(16);
const hex = (k: Key) => k.publicKey.toString('hex');
let clock = 1000;
const at = () => ++clock;

function person(): Person {
  const key = crypto.keyPair();
  const recovery = crypto.keyPair();
  const icp = incept(key, recovery);
  return { id: identityId(icp), key, events: [icp], recovery };
}
const device = (): Device => ({ device: crypto.keyPair(), signing: crypto.keyPair() });
const events = (p: Person, d: Device) => p.events.map((e) => signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: e, at: at() }, d.device));
/** A person's statement for a device's signing key (0702). */
function statement(d: Device, p: Person) {
  const m = vouchMessage(hex(d.signing), p.id, 'X', false, 'cd'.repeat(32));
  return signRecord({ kind: 'vouch', workspace: WS, subject: hex(d.signing), person: p.id, personKey: hex(p.key), name: 'X', proof: sign(m, p.key, 'identity'), keyProof: sign(m, d.signing, 'device'), box: 'cd'.repeat(32), at: at() }, d.device);
}
const signs = (d: Device) => signRecord({ kind: 'signs', workspace: WS, subject: hex(d.signing), proof: sign(signsMessage(hex(d.device)), d.signing, 'device'), at: at() }, d.device);
const who = (p: Person, d: Device) => [...events(p, d), statement(d, p), signs(d)];
const record = (e: PolicyEntry, d: Device) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof, at: at() }, d.device);
const member = (p: Person): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: p.id, role: 'member' });

/** A workspace of Ada's as its records, read as every device reads them (recordOrder, its own judge of the chain). */
function workspace() {
  const ada = person();
  const laptop = device();
  const records: MemberRecord[] = [...who(ada, laptop)];
  const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop.signing);
  records.push(record(genesis, laptop));
  world = { records, pin: genesis.id };
  let tip = genesis.id;
  /** `parents`: made beside the others, after these alone; else after the last. */
  const op = (o: PolicyOp, d: Device, parents?: string[]) => {
    const e = makeOp(WS, o, parents ?? [tip], d.signing);
    if (!parents) tip = e.id;
    records.push(record(e, d));
    return e;
  };
  // As every device reads them.
  const read = () => recordOrder(records, WS, genesis.id);
  const policy = () => policyRead(read(), WS, genesis.id);
  /** The next checkpoint as the order reads it, written by `d`. */
  const settle = (d: Device) => {
    const said = nextCheckpoint(read());
    if (!said) return null;
    const c = checkpoint(said, d);
    records.push(c);
    return c;
  };
  return { ada, laptop, records, genesis, op, read, policy, settle, tip: () => tip };
}

/** The workspace made last (workspace): what a checkpoint made by hand says the state of. */
let world: { records: MemberRecord[]; pin: string } | null = null;

/**
 * A checkpoint by `d`, named and signed by the key it signs with (0940), saying the state the log makes up to its last
 * place (1013): the one given (nextCheckpoint's), or, made by hand, as the records of the workspace made last have it now
 * (what it places must be among them already). It appoints its key the writer where an honest device would (appointsAfter).
 */
function checkpoint(said: { previous: string | null; placed: string[]; state?: string }, d: Device, signing = d.signing, appoints = appointsAfter(world!.records, said.previous, hex(signing))): MemberRecord {
  const state = said.state ?? stateSaid(world!.records, WS, world!.pin, said.previous, said.placed);
  const id = checkpointId(said.previous, said.placed, state, appoints);
  return signRecord({ kind: 'checkpoint', workspace: WS, subject: id, placed: said.placed, state, ...(said.previous ? { previous: said.previous } : {}), ...(appoints ? { n: appoints.n } : {}), signer: hex(signing), proof: sign(checkpointMessage(WS, id), signing, 'device'), at: at() }, d.device);
}

/** Ada's identity's revocation of a signing key, passed on by `by`, as having seen `heads` of the policy alone (0708). */
const revocation = (w: ReturnType<typeof workspace>, key: Key, by: Device, heads: string[]) =>
  signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: w.ada.id, personKey: hex(w.ada.key), proof: sign(revokeKeyMessage(hex(key)), w.ada.key, 'identity'), policyHeads: heads, at: at() }, by.device);

// A handover that counted when a checkpoint placed it counts for good, and a device that followed it reads no chain
// without it (0942): what the audit found of handovers, in 0931's *Later*.
describe('a handover is final (0942)', () => {
  it('a former owner’s longer chain from the genesis, never placing it, does not make them owner again', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    const grant = w.op(member(bo), w.laptop);
    w.settle(w.laptop);
    w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
    w.settle(w.laptop);
    w.op({ t: 'revoke', group: WORKSPACE, who: w.ada.id }, bos);
    w.settle(bos);
    expect(w.policy().owner).toBe(bo.id);
    // Ada, with the key she always had: Bo taken out beside the handover, and a chain of her own, a record each.
    const out = w.op({ t: 'revoke', group: WORKSPACE, who: bo.id }, w.laptop, [grant.id]);
    const more = [1, 2].map((i) => w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, w.laptop, [out.id]));
    let previous: string | null = null;
    for (const e of [w.genesis, grant, out, ...more]) {
      // The first places who she is too (1013): her identity and her laptop's claim, as the chain she forks from did.
      const placed = [...(previous ? [] : w.records.filter((r) => (r.kind === 'key-event' && r.subject === w.ada.id) || (r.kind === 'vouch' && r.person === w.ada.id)).map(logKey)), `p:${e.id}`];
      const c = checkpoint({ previous, placed }, w.laptop);
      w.records.push(c);
      previous = c.subject;
    }
    expect(w.policy().owner).toBe(bo.id);
    // Every device reads the same (0974): the giver's chain loses to the one making her handover final, however long.
    expect(policyRead(recordOrder(w.records, WS, w.genesis.id), WS, w.genesis.id).owner).toBe(bo.id);
  });

  /** Ada's workspace handed to Bo by her laptop, each step settled, Bo's device settling after; her phone a device of hers too. */
  function handedOver() {
    const w = workspace();
    const phone = device();
    const bo = person();
    const bos = device();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(bo, bos));
    w.op(member(bo), w.laptop);
    const first = w.settle(w.laptop)!;
    const handover = w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
    w.settle(w.laptop);
    w.op(member(person()), bos);
    w.settle(bos);
    return { w, phone, bo, bos, first, handover };
  }

  // The giver's own way back: their identity revokes the key that signed the handover, passed on by another of
  // their devices as having seen the genesis alone, and the handover would be cut as unseen (0708). The records
  // cannot tell this from an owner undoing what a stolen device did.
  it('the giver revoking the key that signed it, as having seen the genesis alone, does not make them owner again', () => {
    const { w, phone, bo, handover } = handedOver();
    expect(w.policy().owner).toBe(bo.id);
    expect(w.read().final).toEqual([handover.id]);
    w.records.push(revocation(w, w.laptop.signing, phone, [w.genesis.id]));
    const p = w.policy();
    expect(p.owner).toBe(bo.id);
    expect(p.counted.has(handover.id)).toBe(true);
    // Whoever the new owner let in since is in still: their word goes on counting.
    expect(w.read().chain.length).toBe(3);
  });

  it('nor does a chain of the giver’s from before it, placing that revocation first', () => {
    const { w, phone, bo, first, handover } = handedOver();
    expect(w.policy().owner).toBe(bo.id);
    const cut = revocation(w, w.laptop.signing, phone, [w.genesis.id]);
    w.records.push(cut);
    w.records.push(checkpoint({ previous: first.subject, placed: [recordKey(cut), `p:${handover.id}`] }, phone));
    // The chain that made the handover final was written by the key now revoked; the handover is her identity's own
    // act all the same (0979), which no revocation of a device's key undoes, so her branch, not making it final, loses
    // to it: a device that never followed it reads the new owner too (0974 had left the giver owner there, the
    // handover then a device's key's alone, as a stolen device's would be).
    expect(policyRead(recordOrder(w.records, WS, w.genesis.id), WS, w.genesis.id).owner).toBe(bo.id);
    expect(w.policy().owner).toBe(bo.id);
    expect(w.read().chain.length).toBe(3);
  });

  it('a handover a stolen device of the owner’s made, placed with the revocation that had not seen it, is not final', () => {
    const w = workspace();
    const phone = device();
    const mal = person();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(mal, device()));
    w.settle(w.laptop);
    w.op(member(mal), w.laptop);
    w.op(handedBy(w.genesis.id, w.ada, mal, w.laptop), w.laptop);
    w.records.push(revocation(w, w.laptop.signing, phone, [w.genesis.id]));
    w.settle(phone);
    expect(w.read().chain.length).toBe(2);
    expect(w.read().final).toEqual([]);
    expect(w.policy().owner).toBe(w.ada.id);
  });

  // 0945, 1013: a handover comes after every revocation of the key that made it, not placed, that had not seen it
  // (the test above), as no later entry undoes one. A revocation that names a change not held here waits for nothing:
  // it goes by what is here, and the handover after it counts for nothing.
  it('a handover counts for nothing beside its key’s revocation, though that names a change not held yet', () => {
    const w = workspace();
    const phone = device();
    const mal = person();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(mal, device()));
    w.settle(w.laptop);
    w.op(member(mal), w.laptop);
    w.op(handedBy(w.genesis.id, w.ada, mal, w.laptop), w.laptop);
    const unseen = makeOp(WS, member(person()), [w.genesis.id], w.laptop.signing);
    w.records.push(revocation(w, w.laptop.signing, phone, [unseen.id]));
    while (w.settle(phone));
    expect(w.read().tail).toEqual([]);
    expect(w.read().final).toEqual([]);
    expect(w.policy().owner).toBe(w.ada.id);
  });

  // The review of 23 December: a revocation that had seen the handover rests on it, so the handover does not wait for
  // it (each waited for the other, and the log never settled: what retiring an identity, 1010, makes).
  it('a handover its key’s revocation had seen stands, and both settle', () => {
    const w = workspace();
    const phone = device();
    const bo = person();
    const bos = device();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(bo, bos));
    w.settle(w.laptop);
    w.op(member(bo), w.laptop);
    const handover = w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
    w.records.push(revocation(w, w.laptop.signing, phone, [handover.id]));
    const read = w.read();
    expect(read.settles).toBe(read.tail.length);
    while (w.settle(phone) ?? w.settle(bos));
    expect(w.read().tail).toEqual([]);
    expect(w.read().final).toEqual([handover.id]);
    expect(w.policy().owner).toBe(bo.id);
  });

  it('someone else’s revocation of the key holds no handover back', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.settle(w.laptop);
    w.op(member(bo), w.laptop);
    const handover = w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
    w.records.push(signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(w.laptop.signing), person: bo.id, personKey: hex(bo.key), proof: sign(revokeKeyMessage(hex(w.laptop.signing)), bo.key, 'identity'), policyHeads: ['ee'.repeat(32)], at: at() }, bos.device));
    w.settle(w.laptop);
    expect(w.read().final).toEqual([handover.id]);
    expect(w.policy().owner).toBe(bo.id);
  });
});

// The audit of 20 December (0974, P-2): a former owner, an admin still, wrote a longer chain from before their
// handover and showed it to whoever they invited by a link naming no handover. Of two branches, one written by the
// person who gave the workspace away on the other, and not making that handover final, now loses to it, whatever their
// lengths, on every device.
describe('a handover is final, whoever reads (0974)', () => {
  /** A device reading `w`'s records as they come: every one reads them alike, keeping nothing of what it read before. */
  const newcomer = (w: ReturnType<typeof workspace>) => (records: MemberRecord[] = w.records) => policyRead(recordOrder(records, WS, w.genesis.id), WS, w.genesis.id);
  /** A chain of `d`'s from `previous`, a checkpoint for each operation; the last checkpoint's ID. */
  const chainOf = (w: ReturnType<typeof workspace>, previous: string, ops: PolicyEntry[], d: Device) => {
    for (const e of ops) {
      const c = checkpoint({ previous, placed: [`p:${e.id}`] }, d);
      w.records.push(c);
      previous = c.subject;
    }
    return previous;
  };
  /** Ada's workspace handed to Bo, settled by her laptop; Bo's device settling after it. */
  function handed() {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    const grant = w.op(member(bo), w.laptop);
    const first = w.settle(w.laptop)!;
    const handover = w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
    const placing = w.settle(w.laptop)!;
    w.op(member(person()), bos);
    w.settle(bos);
    return { w, bo, bos, grant, first, handover, placing };
  }

  it('a former owner’s longer chain from before their handover does not make them owner', () => {
    const { w, bo, grant, first, placing } = handed();
    // Ada, an admin still, with her laptop's key: Bo taken out, and more, each in a checkpoint of her own from before it.
    const out = w.op({ t: 'revoke', group: WORKSPACE, who: bo.id }, w.laptop, [grant.id]);
    const more = [1, 2, 3].map((i) => w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, w.laptop, [out.id]));
    chainOf(w, first.subject, [out, ...more], w.laptop);
    // Cy joins by Ada's link, which names no handover: holding both branches, Cy reads Bo's.
    const cy = newcomer(w);
    expect(cy().owner).toBe(bo.id);
    expect(cy().role(bo.id)).toBe('admin');
    // However the records came.
    expect(newcomer(w)([...w.records].reverse()).owner).toBe(bo.id);
    // Holding Ada's alone first (Bo's checkpoints not yet come), Cy reads hers; as soon as Bo's come, Bo's.
    const late = new Set([placing.subject, ...w.records.filter((r) => r.kind === 'checkpoint' && r.previous === placing.subject).map((r) => r.subject)]);
    const dee = newcomer(w);
    expect(dee(w.records.filter((r) => !(r.kind === 'checkpoint' && late.has(r.subject)))).owner).toBe(w.ada.id);
    expect(dee().owner).toBe(bo.id);
  });

  it('nor does one with keys she stated since, or an admin she made on it, who writes nothing', () => {
    const { w, bo, grant, first } = handed();
    // A new device of Ada's, stated after the handover: its key is hers, and her branch is still hers.
    const tablet = device();
    w.records.push(statement(tablet, w.ada), signs(tablet));
    const eve = person();
    w.records.push(...who(eve, device()));
    const ops = [w.op({ t: 'grant', group: WORKSPACE, who: eve.id, role: 'admin' }, tablet, [grant.id])];
    ops.push(...[1, 2, 3].map((i) => w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, tablet, [ops[0]!.id])));
    chainOf(w, first.subject, ops, tablet);
    expect(newcomer(w)().owner).toBe(bo.id);
    expect(newcomer(w)().role(eve.id)).toBeNull();
  });

  it('two handovers one after the other: a fork by either giver from before theirs loses', () => {
    const { w, bo, bos, grant } = handed();
    const dee = person();
    const dees = device();
    w.records.push(...who(dee, dees));
    const deeIn = w.op(member(dee), bos);
    const before = w.settle(bos)!;
    w.op(handedBy(w.genesis.id, bo, dee, bos, 2), bos);
    w.settle(bos);
    w.op(member(person()), dees);
    w.settle(dees);
    expect(w.policy().owner).toBe(dee.id);
    // Bo, from before his handover, Dee taken out first; Ada, from before hers, Bo taken out first: each longer than the
    // chain that made theirs final.
    const deeOut = w.op({ t: 'revoke', group: WORKSPACE, who: dee.id }, bos, [deeIn.id]);
    const byBo = [deeOut, ...[1, 2, 3].map((i) => w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, bos, [deeOut.id]))];
    chainOf(w, before.subject, byBo, bos);
    expect(newcomer(w)().owner).toBe(dee.id);
    const boOut = w.op({ t: 'revoke', group: WORKSPACE, who: bo.id }, w.laptop, [grant.id]);
    const byAda = [boOut, ...[5, 6, 7, 8, 9].map((i) => w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, w.laptop, [boOut.id]))];
    chainOf(w, w.read().chain[0]!.id, byAda, w.laptop);
    expect(newcomer(w)().owner).toBe(dee.id);
  });

  it('two of the owner’s devices each placing the handover, apart: the writer’s is read, and the new owner goes on after it', () => {
    const w = workspace();
    const phone = device();
    const bo = person();
    const bos = device();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(bo, bos));
    const grant = w.op(member(bo), w.laptop);
    const first = w.settle(w.laptop)!;
    const handover = w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
    const extra = w.op({ t: 'unlink', link: '1'.padStart(16, '0'), group: WORKSPACE }, phone, [grant.id]);
    w.records.push(checkpoint({ previous: first.subject, placed: [`p:${handover.id}`] }, w.laptop));
    const onPhone = checkpoint({ previous: first.subject, placed: [`p:${extra.id}`, `p:${handover.id}`] }, phone);
    w.records.push(onPhone);
    const cy = w.op(member(person()), bos, [handover.id]);
    // After the phone's (which appointed itself while the laptop's term stood: no writer), Bo's is not read; after the laptop's, it is.
    w.records.push(checkpoint({ previous: onPhone.subject, placed: [`p:${cy.id}`] }, bos));
    expect(recordOrder(w.records, WS, w.genesis.id).chain.map((c) => c.id)).not.toContain(onPhone.subject);
    const byLaptop = w.read().chain.at(-1)!.id;
    const byBo = checkpoint({ previous: byLaptop, placed: [`p:${extra.id}`, `p:${cy.id}`] }, bos);
    w.records.push(byBo);
    const read = recordOrder(w.records, WS, w.genesis.id);
    expect(read.chain.at(-1)!.id).toBe(byBo.subject);
    expect(read.tail).toEqual([]);
    expect(policyRead(read, WS, w.genesis.id).owner).toBe(bo.id);
  });

  // A stolen device of the owner's, revoked: its holder forks from before the revocation and hands the workspace to
  // an identity of their own, by the identity's own act (a device of the owner's holds the identity's key). Till 24
  // December that branch, appointing itself, was read (left so by the owner on the 23rd: the way out a fork). Since an
  // appointment counts only where the writer's term has ended, it is not: the laptop's term stood, and the handover,
  // by a key whose revocation the chain had placed, counts for nothing.
  it('ACCOMPLICE: a signed-out stolen device hands on from before its sign-out, its accomplice taking over', () => {
    const w = workspace(); const phone = device(); w.records.push(statement(phone, w.ada), signs(phone));
    const mal = person(); const mals = device(); w.records.push(...who(mal, mals));
    const base = w.op(member(mal), w.laptop); w.settle(w.laptop);
    w.records.push(revocation(w, phone.signing, w.laptop, [w.tip()])); w.settle(w.laptop);
    w.op(member(person()), w.laptop); w.settle(w.laptop);
    const taken = makeOp(WS, handedBy(w.genesis.id, w.ada, mal, phone), [base.id], phone.signing); w.records.push(record(taken, phone));
    const from = w.read().chain[0]!.id; const placed = [`p:${taken.id}`]; const state = stateSaid(w.records, WS, w.genesis.id, from, placed);
    w.records.push(checkpoint({ previous: from, placed, state }, mals, mals.signing, { n: 2, key: hex(mals.signing) }));
    expect(newcomer(w)().owner).toBe(w.ada.id);
  });

  it('a stolen device’s handover by its owner’s identity’s act, on a branch from before its key’s revocation, takes nothing', () => {
    const w = workspace();
    const phone = device();
    w.records.push(statement(phone, w.ada), signs(phone));
    const mal = person();
    w.records.push(...who(mal, device()));
    const base = w.op(member(mal), w.laptop);
    w.settle(w.laptop);
    w.records.push(revocation(w, phone.signing, w.laptop, [w.tip()]));
    const honest = w.settle(w.laptop)!;
    w.op(member(person()), w.laptop);
    w.settle(w.laptop);
    const taken = makeOp(WS, handedBy(w.genesis.id, w.ada, mal, phone), [base.id], phone.signing);
    w.records.push(record(taken, phone));
    w.records.push(checkpoint({ previous: w.read().chain[0]!.id, placed: [`p:${taken.id}`] }, phone));
    const read = newcomer(w);
    expect(read().owner).toBe(w.ada.id);
    const r = recordOrder(w.records, WS, w.genesis.id);
    expect(r.chain.map((c) => c.id)).toContain(honest.subject);
    expect(r.final).toEqual([]);
    // By the device's key alone it takes nothing, the honest chain read whole.
    const w2 = workspace();
    const phone2 = device();
    const mal2 = person();
    w2.records.push(statement(phone2, w2.ada), signs(phone2), ...who(mal2, device()));
    const base2 = w2.op(member(mal2), w2.laptop);
    w2.settle(w2.laptop);
    w2.records.push(revocation(w2, phone2.signing, w2.laptop, [w2.tip()]));
    w2.settle(w2.laptop);
    const taken2 = makeOp(WS, { t: 'owner', who: mal2.id }, [base2.id], phone2.signing);
    w2.records.push(record(taken2, phone2), checkpoint({ previous: w2.read().chain[0]!.id, placed: [`p:${taken2.id}`] }, phone2));
    expect(newcomer(w2)().owner).toBe(w2.ada.id);
    expect(recordOrder(w2.records, WS, w2.genesis.id).chain).toHaveLength(2);
  });

  // Its mirror (0974 left it open; closed by 0979): a giver who revokes the key that made their handover, and forks from
  // before it. The handover is their identity's own act, which no revocation of a device's key undoes: a device that
  // kept no handover reads the new owner too.
  it('a giver who revokes the key that handed over, and forks from before it: the new owner, whoever reads', () => {
    const w = workspace();
    const phone = device();
    const bo = person();
    const bos = device();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(bo, bos));
    const grant = w.op(member(bo), w.laptop);
    const first = w.settle(w.laptop)!;
    w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
    w.settle(w.laptop);
    w.op(member(person()), bos);
    w.settle(bos);
    // Ada's identity revokes the laptop's key, passed on by her phone; the phone writes on from before the handover.
    w.records.push(revocation(w, w.laptop.signing, phone, [grant.id]));
    const out = w.op({ t: 'revoke', group: WORKSPACE, who: bo.id }, phone, [grant.id]);
    chainOf(w, first.subject, [out], phone);
    expect(newcomer(w)().owner).toBe(bo.id);
    expect(newcomer(w)().role(bo.id)).toBe('admin');
    expect(newcomer(w)().owner).toBe(bo.id);
  });

  // A handover by a device's key alone, as made before 0979: for nothing (since 0.37; the audit of 22 December, 2), so
  // the giver is the owner still, placed or not, and whatever she does with that key after.
  it('a handover by a device’s key alone, as made before 0979, counts for nothing: the giver is the owner still', () => {
    const w = workspace();
    const phone = device();
    const bo = person();
    const bos = device();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(bo, bos));
    const grant = w.op(member(bo), w.laptop);
    const first = w.settle(w.laptop)!;
    const handover = w.op({ t: 'owner', who: bo.id }, w.laptop);
    w.settle(w.laptop);
    expect(w.read().placed.some((r) => r.subject === handover.id)).toBe(true);
    expect(w.read().final).toEqual([]);
    expect(w.policy().owner).toBe(w.ada.id);
    expect(w.policy().counted.has(handover.id)).toBe(false);
    expect(w.policy().role(bo.id)).toBe('member');
    // Bo's device settles nothing: he is not the owner.
    w.op(member(person()), bos);
    expect(w.settle(bos)).not.toBeNull();
    expect(w.read().chain.length).toBe(2);
    // Ada revoking that key and forking from before it, as in the test above: the owner as she was, whoever reads.
    w.records.push(revocation(w, w.laptop.signing, phone, [grant.id]));
    const out = w.op({ t: 'revoke', group: WORKSPACE, who: bo.id }, phone, [grant.id]);
    chainOf(w, first.subject, [out], phone);
    expect(newcomer(w)().owner).toBe(w.ada.id);
    expect(newcomer(w)([...w.records].reverse()).owner).toBe(w.ada.id);
  });

  // What the rule cannot tell (0974, Not decided): the giver handing the workspace to someone else on a branch of their
  // own makes the two branches alike, each written by her and making a handover of hers final that the other does not.
  // The rule says nothing then, and every device reads the longer (till 0.37 a device kept the handover it had
  // followed and read no chain without it, so devices could part for good: no device keeps one now).
  it('the giver handing it to an accomplice on her own branch: the rule says nothing, and the longer is read', () => {
    const { w, bo, grant, first, handover } = handed();
    const eve = person();
    const eves = device();
    const eveIs = who(eve, eves);
    w.records.push(...eveIs);
    const made = w.op(member(eve), w.laptop, [grant.id]);
    const given = w.op(handedBy(w.genesis.id, w.ada, eve, w.laptop), w.laptop, [made.id]);
    const more = [1, 2, 3].map((i) => w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, eves, [given.id]));
    // Her own device places who she is (1013: its key hers as the log stands with the checkpoint's own places), then goes on.
    const hers = checkpoint({ previous: chainOf(w, first.subject, [made, given], w.laptop), placed: eveIs.filter((r) => r.kind !== 'signs').map(logKey) }, eves);
    w.records.push(hers);
    chainOf(w, hers.subject, more, eves);
    expect(newcomer(w)().owner).toBe(eve.id);
    void [bo, handover];
  });
});

// A handover the giver's identity's own act (0979), as a key's revocation is: a device's key alone hands nothing on that
// a later revocation of it could not undo, and the identity's word is for one handover, of one workspace, by one key.
describe('a handover by the identity’s own act (0979)', () => {
  /** Ada's workspace with Bo in, settled; her phone a device of hers too. */
  function withBo() {
    const w = workspace();
    const phone = device();
    const bo = person();
    const bos = device();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(bo, bos));
    const grant = w.op(member(bo), w.laptop);
    const first = w.settle(w.laptop)!;
    return { w, phone, bo, bos, grant, first };
  }

  it('counts, and is final: a revocation of the laptop’s key after it, as having seen none of it, undoes nothing', () => {
    const { w, phone, bo, grant } = withBo();
    const handover = w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
    w.settle(w.laptop);
    expect(w.policy().owner).toBe(bo.id);
    expect(w.read().final).toEqual([handover.id]);
    w.records.push(revocation(w, w.laptop.signing, phone, [grant.id]));
    expect(w.policy().owner).toBe(bo.id);
    expect(policyRead(recordOrder(w.records, WS, w.genesis.id), WS, w.genesis.id).owner).toBe(bo.id);
  });

  it('only by the giver’s identity’s key now, for this workspace’s genesis, the next handover and the key making it', () => {
    const { w, bo, bos } = withBo();
    const mal = person();
    // Signed by another identity's key (Bo's, whom it would make owner), naming it as the giver's.
    const notHers = w.op(handedBy(w.genesis.id, bo, bo, w.laptop), w.laptop);
    // Her word, for a second handover where none has been; for another genesis; for another device's key.
    const notNext = w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop, 2), w.laptop);
    const otherGenesis = w.op(handedBy('ee'.repeat(32), w.ada, bo, w.laptop), w.laptop);
    const otherKey = w.op(handedBy(w.genesis.id, w.ada, bo, bos), w.laptop);
    // Someone else's identity's word for a handover of Ada's workspace to them, made by their own device: not the owner's.
    const theirs = makeOp(WS, handedBy(w.genesis.id, mal, mal, bos), [w.tip()], bos.signing);
    w.records.push(record(theirs, bos));
    w.settle(w.laptop);
    const p = w.policy();
    expect(p.owner).toBe(w.ada.id);
    for (const e of [notHers, notNext, otherGenesis, otherKey, theirs]) expect(p.counted.has(e.id)).toBe(false);
    expect(w.read().final).toEqual([]);
  });

  it('is said once: Ada’s word for her first handover, made again after Bo hands it back, counts for nothing', () => {
    const { w, bo, bos } = withBo();
    const word = handedBy(w.genesis.id, w.ada, bo, w.laptop);
    w.op(word, w.laptop);
    w.settle(w.laptop);
    w.op(handedBy(w.genesis.id, bo, w.ada, bos, 2), bos);
    w.settle(bos);
    expect(w.policy().owner).toBe(w.ada.id);
    // Her laptop (stolen, say) makes the first again, after what it holds: the third handover would be the next.
    const again = w.op(word, w.laptop);
    w.settle(w.laptop);
    expect(w.policy().owner).toBe(w.ada.id);
    expect(w.policy().counted.has(again.id)).toBe(false);
  });

  // A stolen device of the owner's, not yet revoked, its holder with an app made to sign a handover by its key alone, as
  // before 0979 (for nothing since 0.37): on a branch of its own beside one making a handover by the identity's act final, it
  // is no reason for that branch to lose.
  it('a handover by a device’s key alone is no reason for a branch making one by the identity’s act final to lose', () => {
    const { w, phone, bo, bos, grant, first } = withBo();
    const mal = person();
    w.records.push(...who(mal, device()));
    w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
    w.settle(w.laptop);
    w.op(member(person()), bos);
    w.settle(bos);
    // From before Ada's handover: Mal let in, and the workspace handed to them, by the phone's key alone; longer.
    const malIn = w.op(member(mal), phone, [grant.id]);
    const taken = w.op({ t: 'owner', who: mal.id }, phone, [malIn.id]);
    const more = [1, 2, 3].map((i) => w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, phone, [taken.id]));
    let previous = first.subject;
    for (const e of [malIn, taken, ...more]) {
      const c = checkpoint({ previous, placed: [`p:${e.id}`] }, phone);
      w.records.push(c);
      previous = c.subject;
    }
    expect(policyRead(recordOrder(w.records, WS, w.genesis.id), WS, w.genesis.id).owner).toBe(bo.id);
  });

  // A claim handed back by its link (0862): the owner's word, given as the link was made, to whoever joins by it.
  it('by a link for one person: to whom its join let in, and no one else', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    const eve = person();
    w.records.push(...who(bo, bos), ...who(eve, device()));
    w.op(member(eve), w.laptop);
    const link = '0123456789abcdef';
    w.op({ t: 'admit', link, key: hex(bos.signing) }, w.laptop);
    w.op(joinOp(WS, w.genesis.id, { signer: hex(bos.signing), granter: w.laptop.signing, link, role: 'member', once: true, issuer: hex(w.laptop.device) }), bos);
    w.settle(w.laptop);
    expect(w.policy().role(bo.id)).toBe('member');
    // To Eve, by the link's word: she did not join by it.
    const toEve = w.op(handedBy(w.genesis.id, w.ada, eve, w.laptop, 1, link), w.laptop);
    w.settle(w.laptop);
    expect(w.policy().counted.has(toEve.id)).toBe(false);
    const toBo = w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop, 1, link), w.laptop);
    w.settle(w.laptop);
    expect(w.policy().owner).toBe(bo.id);
    expect(w.read().final).toEqual([toBo.id]);
  });
});

// The audit of 20 December (0974, P-3): a member's device wrote thousands of first checkpoints, each a policy worked
// out on every device at every read before its signers were looked at.
describe('junk checkpoints (0974)', () => {
  /** How many policies reading `records` works out (the chain's judge, counted). */
  const evaluations = (records: MemberRecord[], pin: string) => {
    const real = judgeFor(records.filter((r) => r.workspace === WS && ORDERED_KINDS.has(r.kind)), WS, pin);
    let n = 0;
    recordOrder(records, WS, pin, undefined, { ...real, policy: (...a) => (n++, real.policy(...a)) });
    return n;
  };
  const junk = (w: ReturnType<typeof workspace>, d: Device, n: number) =>
    Array.from({ length: n }, () => checkpoint({ previous: null, placed: [`p:${w.genesis.id}`, `c:${crypto.randomBytes(64).toString('hex')}`] }, d));

  it('a member’s are passed over before anything is judged for them, and not taken', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op(member(bo), w.laptop);
    w.settle(w.laptop);
    w.op(member(person()), w.laptop);
    w.settle(w.laptop);
    const without = evaluations(w.records, w.genesis.id);
    const flood = junk(w, bos, 2000);
    expect(evaluations([...w.records, ...flood], w.genesis.id)).toBeLessThanOrEqual(without);
    expect(recordOrder([...w.records, ...flood], WS, w.genesis.id).chain).toHaveLength(2);
    // Not taken from a member's device: only from one of someone who could own the workspace.
    const standing = { workspace: WS, self: 'ee'.repeat(32), members: new Set([hex(bos.device), hex(w.laptop.device)]), removed: new Set<string>(), managers: new Set([hex(w.laptop.device)]), persons: new Map([[hex(bos.device), bo.id], [hex(w.laptop.device), w.ada.id]]), owners: new Set([w.ada.id]) };
    expect(verdictOn(flood[0]!, standing)).toBe('wait');
    expect(verdictOn(w.records.find((r) => r.kind === 'checkpoint')!, standing)).toBe('take');
  });

  it('an owner’s saying the same places, with claims no one else makes, are judged once', () => {
    const w = workspace();
    w.op(member(person()), w.laptop);
    w.settle(w.laptop);
    const without = evaluations(w.records, w.genesis.id);
    expect(evaluations([...w.records, ...junk(w, w.laptop, 500)], w.genesis.id)).toBeLessThanOrEqual(without + 1);
  });

  it('count in their signing key’s share, those of the chain read kept first', () => {
    const w = workspace();
    const chain = [1, 2, 3].map(() => {
      w.op(member(person()), w.laptop);
      return w.settle(w.laptop)!;
    });
    const flood = junk(w, w.laptop, 10);
    const { over } = overShares([...w.records, ...flood], { ...PEOPLE_MOST, checkpoints: 5 }, new Set(chain.map((c) => c.subject)));
    expect(over.size).toBe(8);
    expect(chain.some((c) => over.has(c))).toBe(false);
  });
});

describe('junk and the limits (0941)', () => {
  it('keys that are no one’s do not use up the share the members have together, and their operations are no heads', () => {
    const ada = { key: crypto.keyPair(), id: 'a1'.repeat(32) };
    const bo = { key: crypto.keyPair(), id: 'b0'.repeat(32) };
    const personOf = (k: string) => [ada, bo].find((p) => hex(p.key) === k)?.id ?? null;
    const genesis = makeOp(WS, { t: 'genesis', state: { ...firstState(ada.id), groups: [[WORKSPACE, [[ada.id, 'admin'], [bo.id, 'member']]]] } }, [], ada.key);
    const junk: PolicyEntry[] = [];
    const tips: string[] = [];
    for (let k = 0; k < OPERATIONS_MOST / SHARE_MOST; k++) {
      const key = crypto.keyPair();
      let tip = genesis.id;
      for (let i = 0; i < SHARE_MOST; i++) {
        const e = makeOp(WS, { t: 'admit', link: i.toString(16).padStart(16, '0'), key: 'c0'.repeat(32) }, [tip], key);
        tip = e.id;
        junk.push(e);
      }
      tips.push(tip);
    }
    const space = makeOp(WS, newSpace(WS, bo.id, [bo.id]), tips, bo.key);
    // Before Bo's: no tip of theirs past each key's allowance is a head a new operation would name.
    const before = evaluate([genesis, ...junk], { workspace: WS, pin: genesis.id, personOf });
    expect(before.heads.filter((h) => tips.includes(h))).toEqual([]);
    expect(before.heads.length).toBeLessThanOrEqual(1 + tips.length);
    expect(before.judged.length).toBe(tips.length * STRANGER_MOST);
    const p = evaluate([genesis, ...junk, space], { workspace: WS, pin: genesis.id, personOf });
    expect(p.counted.has(space.id)).toBe(true);
    expect(p.heads).toContain(space.id);
  });
});

describe('a key’s first claim stands (0939)', () => {
  it('someone taken out, stating their old key under a second identity, takes out no one they let in', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op({ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, w.laptop);
    const cy = person();
    w.op(member(cy), bos);
    w.op({ t: 'revoke', group: WORKSPACE, who: bo.id }, w.laptop);
    // The owner's device places whose each key is, with the rest.
    expect(w.settle(w.laptop)!.placed).toContain(claimKey(w.records.find((r) => r.kind === 'vouch' && r.person === bo.id)!));
    expect(w.read().tail).toEqual([]);
    expect(w.policy().role(cy.id)).toBe('member');
    const second = person();
    const claim = statement(bos, second);
    w.records.push(...events(second, bos), claim);
    expect(w.policy().role(cy.id)).toBe('member');
    // Its statement is not in the order, and the claim does not wait to be placed: the second identity's beginning alone (1013).
    expect(w.read().order).not.toContain(claim);
    expect(w.read().tail.map((r) => r.kind)).toEqual(['key-event']);
  });

  it('a second identity’s claim on the owner’s key ends no checkpoint it wrote, and nothing it signed', () => {
    const w = workspace();
    const cy = person();
    w.op(member(cy), w.laptop);
    w.settle(w.laptop);
    w.op(member(person()), w.laptop);
    w.settle(w.laptop);
    const second = person();
    w.records.push(...events(second, w.laptop), statement(w.laptop, second));
    expect(w.read().chain).toHaveLength(2);
    expect(w.policy().owner).toBe(w.ada.id);
    expect(w.policy().role(cy.id)).toBe('member');
    // And the owner's device goes on settling.
    w.op(member(person()), w.laptop);
    expect(w.settle(w.laptop)).not.toBeNull();
    expect(w.read().chain).toHaveLength(3);
  });

  it('a claim placed stands though its statement is replaced by a later one of the same identity', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op({ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, w.laptop);
    const cy = person();
    w.op(member(cy), bos);
    w.settle(w.laptop);
    // As the store keeps it: the later statement in the earlier one's place.
    const at = w.records.findIndex((r) => r.kind === 'vouch' && r.person === bo.id);
    w.records[at] = statement(bos, bo);
    const second = person();
    w.records.push(...events(second, bos), statement(bos, second));
    expect(w.read().chain).toHaveLength(1);
    expect(w.read().tail.map((r) => r.kind)).toEqual(['key-event']);
    expect(w.policy().role(cy.id)).toBe('member');
  });

  it('where the chain places neither claim, the first by key is the one, before the owner’s device places it and after (1013)', () => {
    const w = workspace();
    w.settle(w.laptop);
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op({ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, w.laptop);
    const cy = person();
    w.op(member(cy), bos);
    const second = person();
    w.records.push(...events(second, bos), statement(bos, second));
    // Every device reads the same, whichever statement came to it first; settling changes nothing of it.
    const role = bo.id < second.id ? 'member' : null;
    expect(w.policy().role(cy.id)).toBe(role);
    expect(policyRead(recordOrder([...w.records].reverse(), WS, w.genesis.id), WS, w.genesis.id).role(cy.id)).toBe(role);
    w.settle(w.laptop);
    expect(w.policy().role(cy.id)).toBe(role);
  });

  it('a checkpoint placing a claim waits, on a device that holds no statement for it yet, for one (1013)', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op(member(bo), w.laptop);
    w.settle(w.laptop);
    const without = w.records.filter((r) => !(r.kind === 'vouch' && r.person === bo.id));
    const read = recordOrder(without, WS, w.genesis.id);
    expect(read.chain).toEqual([]);
    expect(read.waitingFor).toBe(claimKey(w.records.find((r) => r.kind === 'vouch' && r.person === bo.id)!));
    expect(read.disagrees).toEqual([]);
    expect(w.read().chain).toHaveLength(1);
  });
});

describe('a checkpoint is its signing key’s (0940)', () => {
  /** The device says it signs with another key, one no one stated. */
  const signsAnother = (d: Device) => {
    const other = crypto.keyPair();
    return signRecord({ kind: 'signs', workspace: WS, subject: hex(other), proof: sign(signsMessage(hex(d.device)), other, 'device'), at: at() }, d.device);
  };

  it('a later `signs` of its device, naming another key, ends none', () => {
    const w = workspace();
    w.op(member(person()), w.laptop);
    w.settle(w.laptop);
    w.op(member(person()), w.laptop);
    w.settle(w.laptop);
    w.records.push(signsAnother(w.laptop));
    expect(w.read().chain).toHaveLength(2);
  });

  it('one that names a key the key did not sign is no record; one naming a key and no signature, neither', () => {
    const w = workspace();
    const said = nextCheckpoint(w.read())!;
    const good = checkpoint(said, w.laptop);
    expect(readRecord(JSON.parse(JSON.stringify(good)))).not.toBeNull();
    // Another key's signature under the owner's key's name.
    const forged = signRecord({ ...good, proof: sign(checkpointMessage(WS, good.subject), crypto.keyPair(), 'device') }, w.laptop.device);
    expect(readRecord(JSON.parse(JSON.stringify(forged)))).toBeNull();
    const { proof: _, ...bare } = good;
    expect(readRecord(JSON.parse(JSON.stringify(signRecord(bare, w.laptop.device))))).toBeNull();
  });

  it('a revoked key’s chain from before its revocation, appointing itself, is not read; a key that is no one’s adds nothing to it', () => {
    const w = workspace();
    const phone = device();
    w.records.push(statement(phone, w.ada), signs(phone));
    const base = w.op(member(person()), w.laptop);
    w.settle(w.laptop);
    // The phone is stolen and revoked; the laptop places the revocation.
    w.records.push(signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(phone.signing), person: w.ada.id, personKey: hex(w.ada.key), proof: sign(revokeKeyMessage(hex(phone.signing)), w.ada.key, 'identity'), policyHeads: [w.tip()], at: at() }, w.laptop.device));
    const honest = w.settle(w.laptop)!;
    // Its holder builds on from before the revocation, two checkpoints to the laptop's one, each said too by a key of
    // their own making.
    const stranger = crypto.keyPair();
    let previous = w.read().chain[0]!.id;
    for (const i of [1, 2]) {
      const e = makeOp(WS, { t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, [base.id], phone.signing);
      w.records.push(record(e, phone));
      const said = { previous, placed: [`p:${e.id}`] };
      const c = checkpoint(said, phone);
      w.records.push(c, checkpoint({ ...said, state: c.state }, phone, stranger));
      previous = c.subject;
    }
    // It appointed itself while the laptop's term stood: no writer (1013, 24 December).
    expect(w.read().chain.map((c) => c.id)).toContain(honest.subject);
    expect(w.read().chain).toHaveLength(2);
    expect(w.read().writer).toBe(hex(w.laptop.signing));
    expect(w.read().chain.every((c) => !c.signers.includes(hex(stranger)))).toBe(true);
  });
});

describe('who may write the next checkpoint (0931)', () => {
  it('a revocation of the owner’s signing key by someone else’s identity, placed, stops nothing', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op(member(bo), w.laptop);
    w.settle(w.laptop);
    // Bo's identity "revokes" Ada's laptop's key: signed as any revocation is, and taken from a device of Bo's.
    const bogus = signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(w.laptop.signing), person: bo.id, personKey: hex(bo.key), proof: sign(revokeKeyMessage(hex(w.laptop.signing)), bo.key, 'identity'), policyHeads: [w.tip()], at: at() }, bos.device);
    expect(readRecord(JSON.parse(JSON.stringify(bogus)))).not.toBeNull();
    expect(verdictOn(bogus, { workspace: WS, self: 'ee'.repeat(32), members: new Set([hex(bos.device)]), removed: new Set(), managers: new Set(), persons: new Map([[hex(bos.device), bo.id]]) })).toBe('take');
    w.records.push(bogus);
    const cy = person();
    w.op(member(cy), w.laptop);
    // Ada's device places it with the rest, and goes on settling after it.
    expect(w.settle(w.laptop)!.placed).toContain(recordKey(bogus));
    w.op(member(person()), w.laptop);
    expect(w.settle(w.laptop)).not.toBeNull();
    const read = w.read();
    expect(read.chain).toHaveLength(3);
    expect(read.tail).toEqual([]);
    expect(w.policy().role(cy.id)).toBe('member');
  });

  it('the owner’s own revocation of a device’s key, placed, still ends that device’s checkpoints', () => {
    const w = workspace();
    const phone = device();
    w.records.push(statement(phone, w.ada), signs(phone));
    w.op(member(person()), w.laptop);
    w.settle(w.laptop);
    w.records.push(signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(phone.signing), person: w.ada.id, personKey: hex(w.ada.key), proof: sign(revokeKeyMessage(hex(phone.signing)), w.ada.key, 'identity'), policyHeads: [w.tip()], at: at() }, w.laptop.device));
    w.settle(w.laptop);
    expect(w.read().chain).toHaveLength(2);
    w.op(member(person()), w.laptop);
    w.settle(phone);
    expect(w.read().chain).toHaveLength(2);
    w.settle(w.laptop);
    expect(w.read().chain).toHaveLength(3);
  });

  it('a device of the owner’s dropped in the policy writes no checkpoint that counts after the drop is placed', () => {
    const w = workspace();
    const phone = device();
    w.records.push(statement(phone, w.ada), signs(phone));
    // Before the drop, its checkpoint counts as any of the owner's.
    w.op(member(person()), w.laptop);
    w.settle(phone);
    expect(w.read().chain).toHaveLength(1);
    w.op({ t: 'drop', key: hex(phone.signing) }, w.laptop);
    w.settle(w.laptop);
    expect(w.read().chain).toHaveLength(2);
    expect(w.policy().out.keys.has(hex(phone.signing))).toBe(true);
    w.op(member(person()), w.laptop);
    w.settle(phone);
    expect(w.read().chain).toHaveLength(2);
    expect(w.read().tail).toHaveLength(1);
    // What it wrote before stays, and the laptop goes on.
    w.settle(w.laptop);
    expect(w.read().chain).toHaveLength(3);
    expect(w.read().tail).toEqual([]);
  });
});

describe('a link unlinked (0931)', () => {
  const ada = { key: crypto.keyPair(), id: 'a1'.repeat(32) };
  const bo = { key: crypto.keyPair(), id: 'b0'.repeat(32) };
  const cy = { key: crypto.keyPair(), id: 'c0'.repeat(32) };
  const personOf = (k: string) => [ada, bo, cy].find((p) => hex(p.key) === k)?.id ?? null;
  // Ada the owner; Bo a member, and an admin of the group `g` alone.
  const groups: [string, [string, Role][]][] = [['g', [[bo.id, 'admin']]], [WORKSPACE, [[ada.id, 'admin'], [bo.id, 'member']]]];
  const genesis = makeOp(WS, { t: 'genesis', state: { ...firstState(ada.id), groups } }, [], ada.key);
  const ctx = { workspace: WS, pin: genesis.id, personOf };
  const link = '12'.repeat(8);
  /** Cy let in by Ada's device and joining by a link of Ada's into `group`, after `unlink`. */
  const joinAfter = (unlink: PolicyEntry, group: string) => {
    const admit = makeOp(WS, { t: 'admit', link, key: hex(cy.key) }, [unlink.id], ada.key);
    const join = makeOp(WS, joinOp(WS, genesis.id, { signer: hex(cy.key), granter: ada.key, link, group, role: 'member', once: false, issuer: hex(ada.key) }), [admit.id], cy.key);
    return evaluate([genesis, unlink, admit, join], ctx);
  };

  it('by an admin of one group alone, naming that group: shut for that group, and no other', () => {
    const unlink = makeOp(WS, { t: 'unlink', link, group: 'g' }, [genesis.id], bo.key);
    // A link to the workspace: the join by it counts, and no device is told it is shut.
    const open = joinAfter(unlink, WORKSPACE);
    expect(open.role(cy.id)).toBe('member');
    expect(open.unlinked.has(link)).toBe(false);
    expect(open.unlinks(link, WORKSPACE)).toBe(false);
    expect(open.unlinks(link, 'g')).toBe(true);
    // A link to the group: shut.
    const shut = joinAfter(unlink, 'g');
    expect(shut.role(cy.id)).toBeNull();
    expect(shut.clashes.map((c) => c.refused)).toEqual(['unlinked']);
  });

  it('by an admin of the workspace: shut for every group, whatever group the unlink names', () => {
    // Ada's device, unlinking a link it did not make, can only guess its group.
    const unlink = makeOp(WS, { t: 'unlink', link, group: WORKSPACE }, [genesis.id], ada.key);
    const p = joinAfter(unlink, 'g');
    expect(p.unlinked.has(link)).toBe(true);
    expect(p.unlinks(link, 'g')).toBe(true);
    expect(p.role(cy.id, 'g')).toBeNull();
    expect(p.clashes.map((c) => c.refused)).toEqual(['unlinked']);
  });
});

describe('a revocation that is not its key’s person’s word keeps nothing back (1013, the audit of 22 December)', () => {
  it('an admin’s made-up revocation of the owner’s key, naming an operation no one holds, does not keep the owner’s changes from settling', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op({ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, w.laptop);
    while (w.settle(w.laptop));
    // Bo's device: a revocation naming Ada and her laptop's key, signed by Bo's own identity's key.
    const forged = signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(w.laptop.signing), person: w.ada.id, personKey: hex(bo.key), proof: sign(revokeKeyMessage(hex(w.laptop.signing)), bo.key, 'identity'), policyHeads: ['ee'.repeat(32)], at: at() }, bos.device);
    w.records.push(forged);
    // Ada takes Bo out: placed, and for good.
    const out = w.op({ t: 'revoke', group: WORKSPACE, who: bo.id }, w.laptop);
    while (w.settle(w.laptop));
    expect(w.read().keys).toContain(`p:${out.id}`);
    expect(w.policy().role(bo.id)).toBeNull();
  });
});

describe('a lost device of the owner’s writes no chain that is read beside the one that revokes it (1013, the audit of 22 December)', () => {
  it('where it was the owner’s only device: its longer chain from an early checkpoint loses to the one placing its revocation', () => {
    const w = workspace();
    const mal = person();
    w.records.push(...who(mal, device()));
    const cs = [w.settle(w.laptop)!];
    let last = '';
    for (let i = 1; i <= 3; i++) {
      last = w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, w.laptop).id;
      cs.push(w.settle(w.laptop)!);
    }
    // The laptop is lost: Ada's new device, stated by her identity, revokes its key and places the revocation.
    const fresh = device();
    w.records.push(statement(fresh, w.ada), signs(fresh));
    w.records.push(signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(w.laptop.signing), person: w.ada.id, personKey: hex(w.ada.key), proof: sign(revokeKeyMessage(hex(w.laptop.signing)), w.ada.key, 'identity'), policyHeads: [last], at: at() }, fresh.device));
    while (w.settle(fresh));
    const honest = w.read().chain.map((c) => c.id);
    expect(honest.length).toBeGreaterThan(cs.length);
    // Whoever holds the laptop's key: from the first checkpoint, a longer chain of its own, letting Mal in.
    const theirs = Array.from({ length: honest.length + 2 }, (_, i) => w.op({ t: 'unlink', link: `9${i}`.padStart(16, '0'), group: WORKSPACE }, w.laptop, [w.genesis.id]));
    theirs.push(w.op(member(mal), w.laptop, [w.genesis.id]));
    let previous = cs[0]!.subject;
    for (const e of theirs) {
      const c = checkpoint({ previous, placed: [`p:${e.id}`] }, w.laptop);
      w.records.push(c);
      previous = c.subject;
    }
    expect(w.read().chain.map((c) => c.id)).toEqual(honest);
    expect(w.policy().owner).toBe(w.ada.id);
    expect(w.policy().role(mal.id)).toBeNull();
  });
});


// The review of 23 December (1013): the branches were sorted by a comparison that was no order (a cut key's branch
// lost to the one cutting it, then the longer won), so with three the chain read depended on how the records came. Now
// which is read is a function of the set of branches.
describe('three branches at once: the same chain however the records came (1013)', () => {
  it('a phone revoking the laptop’s key, the laptop and a tablet each writing on apart', () => {
    const w = workspace();
    const [phone, tablet] = [device(), device()];
    w.records.push(statement(phone, w.ada), signs(phone), statement(tablet, w.ada), signs(tablet));
    const base = w.op(member(person()), w.laptop);
    const fork = w.settle(w.laptop)!;
    const shared = [...w.records];
    const from = w.records.length;
    const branch = (d: Device, n: number, first: MemberRecord[] = []) => {
      const start = w.records.length;
      let previous = fork.subject;
      w.records.push(...first);
      const ops = Array.from({ length: n - first.length }, (_, i) => w.op({ t: 'unlink', link: `${start}${i}`.padStart(16, '0'), group: WORKSPACE }, d, [base.id]));
      for (const key of [...first.map(logKey), ...ops.map((e) => `p:${e.id}`)]) {
        const c = checkpoint({ previous, placed: [key] }, d);
        w.records.push(c);
        previous = c.subject;
      }
      return { records: w.records.slice(start), end: previous };
    };
    const phones = branch(phone, 1, [revocation(w, w.laptop.signing, phone, [base.id])]);
    const laptops = branch(w.laptop, 3);
    const tablets = branch(tablet, 2);
    expect(w.records.length).toBeGreaterThan(from);
    const all = [phones, laptops, tablets];
    const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    const ends = orders.map((o) => recordOrder([...shared, ...o.flatMap((i) => all[i]!.records)], WS, w.genesis.id).chain.at(-1)!.id);
    // The phone's is the one read: it placed the laptop's key's cut, so its appointment counts. The laptop's, the
    // longest, has a writer fewer; the tablet's appointed itself while the laptop's term stood.
    expect(new Set(ends)).toEqual(new Set([phones.end]));
    expect(recordOrder([...w.records].reverse(), WS, w.genesis.id).chain.at(-1)!.id).toBe(phones.end);
  });
});


// The audit of 23 December (1013): the owner's lost laptop, which held her identity's key, writes a branch from before
// she recovered her identity: a revocation of her phone's key by the identity's key of before, someone let in, the
// workspace handed to them. Each branch counted the other's writer as cut, and the handover made hers lose, whatever
// the lengths. Now nothing a branch says of a person's keys, or by their identity, counts against a branch where that
// identity has been recovered since: a recovery is made by the recovery key alone, which the laptop never held.
describe('a branch by the identity’s key of before, after its owner recovered (1013)', () => {
  /** Ada with a recovery key kept, a laptop and a phone; the laptop wrote the first checkpoint, then was lost. */
  function recovered() {
    const key = crypto.keyPair();
    const recovery = crypto.keyPair();
    const icp = incept(key, recovery);
    const ada: Person = { id: identityId(icp), key, events: [icp] };
    const laptop = device();
    const phone = device();
    const records: MemberRecord[] = [...who(ada, laptop), statement(phone, ada), signs(phone)];
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop.signing);
    records.push(record(genesis, laptop));
    world = { records, pin: genesis.id };
    const read = (list: MemberRecord[] = records) => recordOrder(list, WS, genesis.id);
    const settle = (d: Device) => {
      const said = nextCheckpoint(read());
      if (!said) return null;
      const c = checkpoint(said, d);
      records.push(c);
      return c;
    };
    const mal = person();
    records.push(...who(mal, device()));
    const first = settle(laptop)!;
    // Ada recovers on her phone, keeping its key alone; the phone states its key again and places it all.
    const rot = rotate(ada.events, recovery, crypto.keyPair(), [hex(phone.signing)]);
    const now: Person = { id: ada.id, key: recovery, events: [...ada.events, rot] };
    records.push(signRecord({ kind: 'key-event', workspace: WS, subject: ada.id, event: rot, at: at() }, phone.device), statement(phone, now));
    while (settle(phone));
    let tip = genesis.id;
    for (let i = 0; i < 3; i++) {
      const e = makeOp(WS, { t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, [tip], phone.signing);
      tip = e.id;
      records.push(record(e, phone));
      while (settle(phone));
    }
    return { ada, before: ada, laptop, phone, records, genesis, read, settle, mal, first };
  }

  it.each(['longer', 'shorter'])('loses to the branch that holds the recovery, %s than it or not, however the records came', (length) => {
    const w = recovered();
    const honest = w.read();
    expect(honest.owner).toBe(w.ada.id);
    expect(honest.tail).toEqual([]);
    // Whoever holds the laptop: from the first checkpoint, with its signing key and the identity's key of before.
    const cut = signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(w.phone.signing), person: w.ada.id, personKey: hex(w.before.key), proof: sign(revokeKeyMessage(hex(w.phone.signing)), w.before.key, 'identity'), policyHeads: [w.genesis.id], at: at() }, w.laptop.device);
    const letIn = makeOp(WS, member(w.mal), [w.genesis.id], w.laptop.signing);
    const given = makeOp(WS, handedBy(w.genesis.id, w.before, w.mal, w.laptop), [letIn.id], w.laptop.signing);
    const junk = length === 'longer' ? Array.from({ length: honest.chain.length + 1 }, (_, i) => makeOp(WS, { t: 'unlink', link: `9${i}`.padStart(16, '0'), group: WORKSPACE }, [w.genesis.id], w.laptop.signing)) : [];
    w.records.push(cut, ...[letIn, given, ...junk].map((e) => record(e, w.laptop)));
    let previous = w.first.subject;
    for (const placed of [[recordKey(cut)], ...junk.map((e) => [`p:${e.id}`]), [`p:${letIn.id}`], [`p:${given.id}`]]) {
      const c = checkpoint({ previous, placed }, w.laptop);
      w.records.push(c);
      previous = c.subject;
    }
    for (const list of [w.records, [...w.records].reverse()]) {
      const after = w.read(list);
      expect(after.chain.map((c) => c.id)).toEqual(honest.chain.map((c) => c.id));
      const p = policyRead(after, WS, w.genesis.id);
      expect(p.owner).toBe(w.ada.id);
      expect(p.role(w.mal.id)).toBeNull();
    }
    // Alone, with the recovery's branch not held, it is all a device has to read: the workspace is whose it says.
    const ids = new Set(honest.chain.slice(1).map((c) => c.id));
    const alone = w.read(w.records.filter((r) => !(r.kind === 'checkpoint' && ids.has(r.subject))));
    expect(policyRead(alone, WS, w.genesis.id).owner).toBe(w.mal.id);
  });
});

// The last review of 23 December (1013): four faults in how the tail is ordered and the chain read, each shown by a
// test of the reviewers' own, mended.
describe('what the last review of 23 December found (1013)', () => {
  it('an admin cannot drop the owner’s new key, stated after she recovered her identity: the drop falls after its claim', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op({ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, w.laptop);
    while (w.settle(w.laptop));
    // Ada recovers on a new computer, keeping no key, and states its key.
    const fresh = device();
    const rot = rotate(w.ada.events, w.ada.recovery!, crypto.keyPair(), []);
    const now: Person = { id: w.ada.id, key: w.ada.recovery!, events: [...w.ada.events, rot] };
    w.records.push(signRecord({ kind: 'key-event', workspace: WS, subject: w.ada.id, event: rot, at: at() }, fresh.device), statement(fresh, now), signs(fresh));
    const drop = w.op({ t: 'drop', key: hex(fresh.signing) }, bos);
    const keys = w.read().tail.map(logKey);
    expect(keys.indexOf(`p:${drop.id}`)).toBeGreaterThan(keys.findIndex((k) => k.startsWith('c:')));
    expect(w.policy().out.keys.has(hex(fresh.signing))).toBe(false);
    expect(w.policy().clashes.map((c) => c.lost)).toContain(drop.id);
  });

  it('someone let in by a device of the owner’s since lost stays in when she recovers, whichever identity’s key is the lesser', () => {
    // By chance of the keys before: one in two. Tried until both orders of the two keys have been read.
    const seen = new Set<boolean>();
    for (let i = 0; i < 40 && seen.size < 2; i++) {
      const w = workspace();
      while (w.settle(w.laptop));
      const bo = person();
      const bos = device();
      w.records.push(...who(bo, bos));
      const link = 'ab'.repeat(8);
      w.op({ t: 'admit', link, key: hex(bos.signing) }, w.laptop);
      const join = w.op(joinOp(WS, w.genesis.id, { signer: hex(bos.signing), granter: w.laptop.signing, link, role: 'member', once: true, issuer: hex(w.laptop.device) }), bos);
      // Ada's laptop lost before it placed any of it; she recovers on a new computer, keeping no key.
      const fresh = device();
      const rot = rotate(w.ada.events, w.ada.recovery!, crypto.keyPair(), []);
      const now: Person = { id: w.ada.id, key: w.ada.recovery!, events: [...w.ada.events, rot] };
      w.records.push(signRecord({ kind: 'key-event', workspace: WS, subject: w.ada.id, event: rot, at: at() }, fresh.device), statement(fresh, now), signs(fresh));
      seen.add(w.ada.id < bo.id);
      expect(w.policy().clashes).toEqual([]);
      expect(w.policy().counted.has(join.id)).toBe(true);
      expect(w.policy().role(bo.id)).toBe('member');
    }
    expect(seen.size).toBe(2);
  });

  it('entries resting on each other in a ring hold nothing back: all settle, and what is made after them', () => {
    const w = workspace();
    w.op(member(person()), w.laptop);
    while (w.settle(w.laptop));
    // Bo, in no workspace of Ada's, with two keys: a handover by each, and a revocation of each naming the other's.
    const bo = person();
    const [d1, d2] = [device(), device()];
    w.records.push(...who(bo, d1), statement(d2, bo), signs(d2));
    const o1 = makeOp(WS, handedBy(w.genesis.id, bo, bo, d1), [w.tip()], d1.signing);
    const o2 = makeOp(WS, handedBy(w.genesis.id, bo, bo, d2), [w.tip()], d2.signing);
    const revoke = (key: Key, by: Device, heads: string[]) =>
      signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: bo.id, personKey: hex(bo.key), proof: sign(revokeKeyMessage(hex(key)), bo.key, 'identity'), policyHeads: heads, at: at() }, by.device);
    w.records.push(record(o1, d1), record(o2, d2), revoke(d2.signing, d1, [o1.id]), revoke(d1.signing, d2, [o2.id]));
    const after = w.op(member(person()), w.laptop);
    const read = w.read();
    expect(read.settles).toBe(read.tail.length);
    expect(read.tailWaitsFor).toBeNull();
    expect(recordOrder([...w.records].reverse(), WS, w.genesis.id).tail.map(logKey)).toEqual(read.tail.map(logKey));
    while (w.settle(w.laptop));
    expect(w.read().tail).toEqual([]);
    expect(w.policy().owner).toBe(w.ada.id);
    expect(w.policy().counted.has(after.id)).toBe(true);
  });

  it('a vouch of before 0702, naming no box key, is no entry: a statement of the same claim after changes nothing placed', () => {
    const w = workspace();
    const old = device();
    const m = vouchMessage(hex(old.signing), w.ada.id, 'X', false);
    w.records.push(signRecord({ kind: 'vouch', workspace: WS, subject: hex(old.signing), person: w.ada.id, personKey: hex(w.ada.key), name: 'X', proof: sign(m, w.ada.key, 'identity'), keyProof: sign(m, old.signing, 'device'), at: at() }, old.device), signs(old));
    const bo = person();
    w.records.push(...who(bo, device()));
    const let_ = w.op(member(bo), old);
    while (w.settle(w.laptop));
    const chain = w.read().chain.map((c) => c.id);
    expect(w.read().keys.some((k) => k.startsWith(`c:${w.ada.id}${hex(old.signing)}`))).toBe(false);
    expect(w.policy().role(bo.id)).toBeNull();
    // The device comes back and states its key, under the same identity key: the same claim's key.
    w.records.push(statement(old, w.ada));
    expect(w.read().chain.map((c) => c.id)).toEqual(chain);
    expect(w.read().disagrees).toEqual([]);
    expect(w.read().tail.map(logKey)).toEqual([`c:${w.ada.id}${hex(old.signing)}${hex(w.ada.key)}`]);
    expect(w.policy().role(bo.id)).toBeNull();
    expect(w.policy().counted.has(let_.id)).toBe(false);
  });

  it('a checkpoint by a key of the owner’s since revoked, naming a record no one holds, does not stop the owner’s devices writing', () => {
    const w = workspace();
    const phone = device();
    w.records.push(statement(phone, w.ada), signs(phone));
    w.op(member(person()), w.laptop);
    while (w.settle(w.laptop));
    w.records.push(revocation(w, w.laptop.signing, phone, [w.tip()]));
    while (w.settle(phone));
    const tip = w.read().chain.at(-1)!.id;
    w.records.push(checkpoint({ previous: tip, placed: [`p:${'ee'.repeat(32)}`], state: 'aa'.repeat(32) }, w.laptop));
    w.op(member(person()), phone);
    expect(w.read().waitingFor).toBeNull();
    expect(w.settle(phone)).not.toBeNull();
    expect(w.read().tail).toEqual([]);
    // One by the owner's key as it stands is waited for, as before.
    w.records.push(checkpoint({ previous: w.read().chain.at(-1)!.id, placed: [`p:${'ef'.repeat(32)}`], state: 'aa'.repeat(32) }, phone));
    expect(w.read().waitingFor).toBe(`p:${'ef'.repeat(32)}`);
  });
});
