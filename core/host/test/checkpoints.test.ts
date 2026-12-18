// SPIKE (0899, R6): the policy's order settled by checkpoints in the records (checkpoints.ts). What the spike asks:
// every device reads one order from the same records; a checkpoint closes backdating (a removed admin's operation
// naming old parents, its ID ground lower than the removal's); a fork between the owner's devices is read one way,
// the loser's operations placed again; a handover passes the pen; a checkpoint naming an operation not held waits.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import crypto from 'hypercore-crypto';
import { makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { evaluateInOrder, linearOrder } from '../src/peers/judging.js';
import { firstState } from '../src/peers/start.js';
import { checkpoint, nextCheckpoint, settledOrder, type Checkpoint } from '../src/peers/checkpoints.js';
import { joinOp } from './policyOf.js';

const WS = 'cd'.repeat(16);
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

/** A workspace with its genesis and start (0712) by the owner's first device, and people with devices of their own. */
function history() {
  const keys = new Map<string, string>();
  const entries: PolicyEntry[] = [];
  let pin: string | null = null;
  const personOf = (k: string) => keys.get(k) ?? null;
  const ctx = () => ({ workspace: WS, pin, personOf });
  const add = (op: PolicyOp, key: Key, parents?: string[]) => {
    const e = makeOp(WS, op, op.t === 'genesis' ? [] : (parents ?? (entries.length ? [entries[entries.length - 1]!.id] : [])), key);
    entries.push(e);
    return e;
  };
  const person = () => {
    const id = crypto.keyPair().publicKey.toString('hex');
    const device = () => {
      const k = crypto.keyPair();
      keys.set(hex(k), id);
      return k;
    };
    return { id, key: device(), device };
  };
  const O = person();
  const genesis = add({ t: 'genesis', admins: [O.id], legacy: false }, O.key);
  const start = add({ t: 'start', from: genesis.id, state: firstState(O.id) }, O.key);
  pin = start.id;
  const held = (list: PolicyEntry[] = entries) => new Map(list.map((e) => [e.id, e]));
  const read = (checkpoints: Checkpoint[], list: PolicyEntry[] = entries) => settledOrder(held(list), checkpoints, ctx());
  const judge = (order: PolicyEntry[]) => evaluateInOrder(order, ctx());
  /** Someone let in by a link of `granter`'s (admitted by their device, then their join): the admit and the join. */
  const letIn = (granter: Key, who: { key: Key }, parents?: string[]) => {
    const j = joinOp(WS, start.id, { signer: hex(who.key), granter, link: crypto.randomBytes(8).toString('hex'), role: 'member', once: false, issuer: hex(granter) });
    const admit = add({ t: 'admit', link: j.link, key: hex(who.key) }, granter, parents);
    const joined = add(j, who.key, [admit.id]);
    return { admit, joined };
  };
  return { entries, add, person, O, genesis, start, held, read, judge, ctx, letIn };
}

describe('the policy settled by checkpoints (0899, R6 spike)', () => {
  it('reads one order on every device from the same records, however they came', () => {
    const h = history();
    const bo = h.person();
    h.letIn(h.O.key, bo);
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, h.O.key);
    const c1 = nextCheckpoint(h.read([]), hex(h.O.key))!;
    const cy = h.person();
    h.letIn(h.O.key, cy);
    const c2 = nextCheckpoint(h.read([c1]), hex(h.O.key))!;
    expect(h.judge(h.read([c1, c2]).order).role(cy.id)).toBe('member');
    expect(c2.previous).toBe(c1.id);
    const reference = h.read([c1, c2]);
    expect(reference.settled).toBe(h.entries.length);
    expect(reference.waitingFor).toBeNull();
    fc.assert(fc.property(fc.shuffledSubarray(h.entries, { minLength: h.entries.length }), fc.shuffledSubarray([c1, c2], { minLength: 2 }), (list, cs) => {
      const got = h.read(cs, list);
      expect(got.order.map((e) => e.id)).toEqual(reference.order.map((e) => e.id));
      expect(got.chain.map((c) => c.id)).toEqual([c1.id, c2.id]);
    }));
    // Holding less: what is settled is a prefix of the whole, never another order (nothing flaps as records come).
    fc.assert(fc.property(fc.shuffledSubarray(h.entries), (list) => {
      const got = h.read([c1, c2], list);
      expect(reference.order.slice(0, got.settled).map((e) => e.id)).toEqual(got.order.slice(0, got.settled).map((e) => e.id));
    }));
  });

  it('closes backdating: a removed admin’s operation ground below the removal’s ID lands after it, and counts for nothing', () => {
    const h = history();
    const bo = h.person();
    const cy = h.person();
    h.letIn(h.O.key, bo);
    h.add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, h.O.key);
    const cyIn = h.letIn(h.O.key, cy).joined;
    const out = h.add({ t: 'revoke', group: 'workspace', who: bo.id }, h.O.key);
    expect(h.judge(h.read([]).order).role(bo.id)).toBeNull();
    expect(h.judge(h.read([]).order).role(cy.id)).toBe('member');
    const c1 = nextCheckpoint(h.read([]), hex(h.O.key))!;
    // Bo, out, writes as if not: an operation naming the parent the removal names, its ID ground until it is the lower.
    let forged: PolicyEntry | null = null;
    for (let k = 0; k < 400 && !forged; k++) {
      const e = makeOp(WS, { t: 'grant', group: `team${k}`, who: cy.id, role: 'member' }, [cyIn.id], bo.key);
      if (e.id < out.id) forged = e;
    }
    expect(forged).not.toBeNull();
    const all = [...h.entries, forged!];
    // By the fallback order alone, it falls before the removal, and counts.
    const alone = h.judge(linearOrder(all));
    expect(alone.role(cy.id, (forged!.op as { group: string }).group)).toBe('member');
    // Under the checkpoint, it falls after, and Bo was out by then.
    const read = h.read([c1], all);
    expect(read.order.indexOf(forged!)).toBeGreaterThan(read.order.indexOf(out));
    expect(h.judge(read.order).role(cy.id, (forged!.op as { group: string }).group)).toBeNull();
  });

  it('reads a fork one way: the longer chain, then the least ID; the loser’s operations are placed again', () => {
    const h = history();
    const phone = h.O.device();
    const bo = h.person();
    const cy = h.person();
    const c0 = nextCheckpoint(h.read([]), hex(h.O.key))!;
    // Each of the owner's devices lets one person in, apart from the other, and writes a checkpoint from c0.
    const boIn = h.letIn(h.O.key, bo, [h.start.id]);
    const cyIn = h.letIn(phone, cy, [h.start.id]);
    const ids = (x: { admit: PolicyEntry; joined: PolicyEntry }) => [x.admit.id, x.joined.id];
    const a = checkpoint(c0.id, ids(boIn), hex(h.O.key));
    const b = checkpoint(c0.id, ids(cyIn), hex(phone));
    const tie = h.read([c0, a, b]);
    const least = a.id < b.id ? a : b;
    const lost = least === a ? cyIn : boIn;
    expect(tie.chain.map((c) => c.id)).toEqual([c0.id, least.id]);
    // The loser's operations are in the tail, and judged there: both people are in.
    expect(tie.order.slice(tie.settled).map((e) => e.id)).toEqual(ids(lost));
    expect(h.judge(tie.order).role(bo.id)).toBe('member');
    expect(h.judge(tie.order).role(cy.id)).toBe('member');
    // The next checkpoint places them: whichever device writes next continues the chain it read.
    const c2 = nextCheckpoint(tie, hex(phone))!;
    expect(c2.previous).toBe(least.id);
    expect(c2.places).toEqual(ids(lost));
    const settled = h.read([c0, a, b, c2]);
    expect(settled.settled).toBe(h.entries.length);
    expect(h.judge(settled.order).role(bo.id)).toBe('member');
    expect(h.judge(settled.order).role(cy.id)).toBe('member');
    // A longer chain beats a lower ID: the other side continued once is read over the least alone.
    const other = least === a ? b : a;
    const c3 = checkpoint(other.id, ids(lost === cyIn ? boIn : cyIn), hex(phone));
    expect(h.read([c0, a, b, c3]).chain.map((c) => c.id)).toEqual([c0.id, other.id, c3.id]);
  });

  it('passes the pen at a handover, and a stale device of the old owner cannot take it back', () => {
    const h = history();
    const bo = h.person();
    const oldPhone = h.O.device();
    h.letIn(h.O.key, bo);
    const c1 = nextCheckpoint(h.read([]), hex(h.O.key))!;
    const handover = h.add({ t: 'owner', who: bo.id }, h.O.key);
    // The old owner's device places the handover: its last.
    const c2 = nextCheckpoint(h.read([c1]), hex(h.O.key))!;
    expect(c2.places).toEqual([handover.id]);
    expect(h.judge(h.read([c1, c2]).order).owner).toBe(bo.id);
    const cy = h.person();
    const cyIn = h.letIn(bo.key, cy);
    const places = [cyIn.admit.id, cyIn.joined.id];
    // After it, only Bo's devices write: the old owner's checkpoint from c2 is not read.
    const byOld = checkpoint(c2.id, places, hex(h.O.key));
    expect(h.read([c1, c2, byOld]).chain.map((c) => c.id)).toEqual([c1.id, c2.id]);
    const byNew = checkpoint(c2.id, places, hex(bo.key));
    expect(h.read([c1, c2, byOld, byNew]).chain.map((c) => c.id)).toEqual([c1.id, c2.id, byNew.id]);
    // A device of the old owner's that never saw the handover forks from c1: one checkpoint against two, it loses.
    const stale = checkpoint(c1.id, places, hex(oldPhone));
    expect(h.read([c1, c2, byNew, stale]).chain.map((c) => c.id)).toEqual([c1.id, c2.id, byNew.id]);
    expect(h.judge(h.read([c1, c2, byNew, stale]).order).owner).toBe(bo.id);
  });

  it('waits where a checkpoint places an operation not held, and judges the tail meanwhile', () => {
    const h = history();
    const bo = h.person();
    h.letIn(h.O.key, bo);
    const c1 = nextCheckpoint(h.read([]), hex(h.O.key))!;
    const missing = 'ff'.repeat(32);
    const c2 = checkpoint(c1.id, [missing], hex(h.O.key));
    const cy = h.person();
    const cyIn = h.letIn(h.O.key, cy);
    const read = h.read([c1, c2]);
    expect(read.chain.map((c) => c.id)).toEqual([c1.id]);
    expect(read.waitingFor).toBe(missing);
    expect(read.order.slice(read.settled).map((e) => e.id)).toEqual([cyIn.admit.id, cyIn.joined.id]);
    expect(h.judge(read.order).role(cy.id)).toBe('member');
    expect(h.judge(read.order).role(bo.id)).toBe('member');
    // Nothing written on top of a chain that waits.
    expect(nextCheckpoint(read, hex(h.O.key))).toBeNull();
  });
});
