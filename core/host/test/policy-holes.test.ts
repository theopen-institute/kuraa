// Three holes the audit of 19 December found in how the policy is read, mended (0931): a revocation of the owner's
// signing key by someone else's identity, placed, no longer stops the owner's checkpoints; a device of the owner's
// dropped in the policy writes no checkpoint that counts; and an unlink shuts a link as judging has it, for every group
// where an admin of the workspace made it, for its own group where an admin of that group did.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { checkpointMessage, claimKey, judge as verdictOn, readRecord, recordKey, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, type KeyEvent } from '../src/peers/kel.js';
import { WORKSPACE, type Role } from '../src/peers/policy.js';
import { makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { policyInOrder } from '../src/peers/who.js';
import { recordOrder } from '../src/peers/policyOrder.js';
import { checkpointId, nextCheckpoint } from '../src/peers/checkpoints.js';
import { OPERATIONS_MOST, SHARE_MOST, STRANGER_MOST } from '../src/peers/judging.js';
import { evaluate, joinOp, newSpace } from './policyOf.js';

type Key = ReturnType<typeof crypto.keyPair>;
interface Person { id: string; key: Key; events: KeyEvent[] }
/** A device: its own key and the key it signs operations with. */
interface Device { device: Key; signing: Key }

const WS = 'ab'.repeat(16);
const hex = (k: Key) => k.publicKey.toString('hex');
let clock = 1000;
const at = () => ++clock;

function person(): Person {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { id: identityId(icp), key, events: [icp] };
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
  let tip = genesis.id;
  /** `parents`: made beside the others, after these alone; else after the last. */
  const op = (o: PolicyOp, d: Device, parents?: string[]) => {
    const e = makeOp(WS, o, parents ?? [tip], d.signing);
    if (!parents) tip = e.id;
    records.push(record(e, d));
    return e;
  };
  const read = () => recordOrder(records, WS, genesis.id);
  const policy = () => policyInOrder(read().order, WS, genesis.id);
  /** The next checkpoint as the order reads it, written by `d`; `before`: as one from before 0934, naming no signing key. */
  const settle = (d: Device, before = false) => {
    const said = nextCheckpoint(read());
    if (!said) return null;
    const c = checkpoint(said, d, before);
    records.push(c);
    return c;
  };
  return { ada, laptop, records, genesis, op, read, policy, settle, tip: () => tip };
}

/** A checkpoint by `d`, named and signed by the key it signs with (0934); `before`: naming none, as before. */
function checkpoint(said: { previous: string | null; placed: string[] }, d: Device, before = false, signing = d.signing): MemberRecord {
  const id = checkpointId(said.previous, said.placed);
  const signed = before ? {} : { signer: hex(signing), proof: sign(checkpointMessage(WS, id), signing, 'device') };
  return signRecord({ kind: 'checkpoint', workspace: WS, subject: id, placed: said.placed, ...(said.previous ? { previous: said.previous } : {}), ...signed, at: at() }, d.device);
}

// What the audit found and 0931 leaves for records of their own (its *Later*): each says what should hold, and fails
// until it does (`it.fails`: mended, it passes as a plain `it`).
describe('holes still open (0931, Later)', () => {
  it.fails('a handover is final: a former owner’s longer chain from the genesis, never placing it, does not make them owner again', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    const grant = w.op(member(bo), w.laptop);
    w.settle(w.laptop);
    w.op({ t: 'owner', who: bo.id }, w.laptop);
    w.settle(w.laptop);
    w.op({ t: 'revoke', group: WORKSPACE, who: w.ada.id }, bos);
    w.settle(bos);
    expect(w.policy().owner).toBe(bo.id);
    // Ada, with the key she always had: Bo taken out beside the handover, and a chain of her own, a record each.
    const out = w.op({ t: 'revoke', group: WORKSPACE, who: bo.id }, w.laptop, [grant.id]);
    const more = [1, 2].map((i) => w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, w.laptop, [out.id]));
    let previous: string | null = null;
    for (const e of [w.genesis, grant, out, ...more]) {
      const placed = [`p:${e.id}`];
      const c = signRecord({ kind: 'checkpoint', workspace: WS, subject: checkpointId(previous, placed), placed, ...(previous ? { previous } : {}), at: at() }, w.laptop.device);
      w.records.push(c);
      previous = c.subject;
    }
    expect(w.policy().owner).toBe(bo.id);
  });

  // The giver's own way back: their identity revokes the key that signed the handover, passed on by another of
  // their devices as having seen the genesis alone, and the handover is cut as unseen (0708). The records
  // cannot tell this from an owner undoing what a stolen device did.
  it.fails('a handover is final: the giver revoking the key that signed it, as having seen the genesis alone, does not make them owner again', () => {
    const w = workspace();
    const phone = device();
    const bo = person();
    const bos = device();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(bo, bos));
    w.op(member(bo), w.laptop);
    w.settle(w.laptop);
    w.op({ t: 'owner', who: bo.id }, w.laptop);
    w.settle(w.laptop);
    w.op(member(person()), bos);
    w.settle(bos);
    expect(w.policy().owner).toBe(bo.id);
    w.records.push(signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(w.laptop.signing), person: w.ada.id, personKey: hex(w.ada.key), proof: sign(revokeKeyMessage(hex(w.laptop.signing)), w.ada.key, 'identity'), policyHeads: [w.genesis.id], at: at() }, phone.device));
    expect(w.policy().owner).toBe(bo.id);
  });
});

describe('junk and the limits (0935)', () => {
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

describe('a key’s first claim stands (0933)', () => {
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
    expect(w.settle(w.laptop)!.placed).toContain(claimKey({ person: bo.id, subject: hex(bos.signing) }));
    expect(w.read().tail).toEqual([]);
    expect(w.policy().role(cy.id)).toBe('member');
    const second = person();
    const claim = statement(bos, second);
    w.records.push(...events(second, bos), claim);
    expect(w.policy().role(cy.id)).toBe('member');
    // Its statement is not in the order, and nothing of it waits to be placed.
    expect(w.read().order).not.toContain(claim);
    expect(w.read().tail).toEqual([]);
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
    expect(w.read().tail).toEqual([]);
    expect(w.policy().role(cy.id)).toBe('member');
  });

  it('where the chain places neither claim, the key is no one’s, until the owner’s device places them as they came', () => {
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
    expect(w.policy().role(cy.id)).toBeNull();
    w.settle(w.laptop);
    expect(w.policy().role(cy.id)).toBe('member');
  });

  it('a checkpoint placing a claim counts on a device that holds no statement for it yet', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op(member(bo), w.laptop);
    w.settle(w.laptop);
    const without = w.records.filter((r) => !(r.kind === 'vouch' && r.person === bo.id));
    const read = recordOrder(without, WS, w.genesis.id);
    expect(read.chain).toHaveLength(1);
    expect(read.waitingFor).toBeNull();
  });
});

describe('a checkpoint is its signing key’s (0934)', () => {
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

  it('checkpoints from before are their device’s by its latest `signs`, until the owner’s device says them again, signed', () => {
    const w = workspace();
    w.op(member(person()), w.laptop);
    const first = w.settle(w.laptop, true)!;
    w.op(member(person()), w.laptop);
    const second = w.settle(w.laptop, true)!;
    expect(w.read().chain).toHaveLength(2);
    // Said again as they are, signed (checkpointing.ts, signAgain): the same checkpoints, the same chain.
    for (const c of [first, second]) w.records.push(checkpoint({ previous: c.previous ?? null, placed: c.placed! }, w.laptop));
    expect(w.read().chain.map((c) => c.id)).toEqual([first.subject, second.subject]);
    w.records.push(signsAnother(w.laptop));
    expect(w.read().chain).toHaveLength(2);
  });

  it('a revoked key’s checkpoint is no less a revoked key’s for a key that is no one’s saying the same beside it', () => {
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
      w.records.push(checkpoint(said, phone), checkpoint(said, phone, false, stranger));
      previous = checkpointId(said.previous, said.placed);
    }
    expect(w.read().chain.map((c) => c.id)).toContain(honest.subject);
    expect(w.read().chain).toHaveLength(2);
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
