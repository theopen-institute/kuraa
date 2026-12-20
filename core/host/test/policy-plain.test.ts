// policyInOrder's one pass (0918) against the policy as its rules read plainly (policyPlain.ts): over histories made at
// random, the same members, roles, rules and operations counted. The histories are of people whose identities change
// as real ones do (moved to another key, recovered by a rotation), whose devices are stated by any key their identity
// has had (the one it began with, or one it came to later: 0.34.0's bug), numbered or not (0713), and revoked by their
// person with or without what they had seen of the policy (0708); with operations signed by any of those devices, in
// any order the records may reach a device, and as the one order arranges them. The identity-properties test asks that
// devices agree; this one asks that what they agree on is what the rules say.
//
// The seeds are fixed (KURAA_FUZZ_SEED changes them), printed on failure by fast-check with the shrunk history.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { writeFileSync } from 'node:fs';
import crypto from 'hypercore-crypto';
import { identityId, incept, move, rotate, type Inception, type KeyEvent } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { revokeKeyMessage, sign, signRecord, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { WORKSPACE, type Role } from '../src/peers/policy.js';
import { makeOp, firstState, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { policyInOrder } from '../src/peers/who.js';
import { movingOrder } from '../src/peers/policyOrder.js';
import { policyPlain } from './policyPlain.js';

type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const WS = 'ab'.repeat(16);
const BOX = 'cd'.repeat(32);
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 918);
const relay = crypto.keyPair();

interface Person { name: string; id: string; icp: Inception; first: Key; recoveries: Key[] }
function person(name: string): Person {
  const first = crypto.keyPair();
  const recoveries = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const icp = incept(first, recoveries[0]!, 1);
  return { name, id: identityId(icp), icp, first, recoveries };
}
// Made once: keys are slow to make, and the histories differ by what is done with them.
const people = [person('Ada'), person('Bo'), person('Cy')];
const devices = Array.from({ length: 6 }, () => crypto.keyPair());

type Step =
  | { k: 'move'; who: number; keep: number }
  | { k: 'recover'; who: number; keep: number }
  | { k: 'state'; who: number; device: number; under: number; n: boolean }
  | { k: 'op'; device: number; op: number; target: number }
  | { k: 'revoke'; who: number; device: number; under: number; heads: number };

const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 2, arbitrary: fc.record({ k: fc.constant('move' as const), who: fc.nat(2), keep: fc.nat(63) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('recover' as const), who: fc.nat(2), keep: fc.nat(63) }) },
  { weight: 3, arbitrary: fc.record({ k: fc.constant('state' as const), who: fc.nat(2), device: fc.nat(5), under: fc.nat(4), n: fc.boolean() }) },
  { weight: 5, arbitrary: fc.record({ k: fc.constant('op' as const), device: fc.nat(5), op: fc.nat(3), target: fc.nat(2) }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('revoke' as const), who: fc.nat(2), device: fc.nat(5), under: fc.nat(4), heads: fc.nat(8) }) },
);

/** The records a history makes, in the order it made them, and the genesis it is pinned to. */
async function made(steps: Step[]): Promise<{ records: MemberRecord[]; pin: string }> {
  const records: MemberRecord[] = [];
  const keep = (r: MemberRecord) => records.push(r);
  // Each identity's log, and the keys it has had (the key it is now last); the recovery key used next.
  const logs = people.map((p) => [p.icp] as KeyEvent[]);
  const had = people.map((p) => [p.first]);
  const nextRecovery = people.map(() => 0);
  for (const [i, p] of people.entries()) keep(signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: logs[i]![0]!, at: 1 }, relay));
  const stated = new Map<number, number[]>(); // device → numbers of its statements made, by whom
  let n = 0;
  const statement = (who: number, device: number, under: Key, numbered: boolean) => {
    const p = people[who]!;
    const m = vouchMessage(hex(devices[device]!), p.id, p.name, false, BOX);
    keep(signRecord({ kind: 'vouch', workspace: WS, subject: hex(devices[device]!), person: p.id, personKey: hex(under), name: p.name, proof: sign(m, under, 'identity'), keyProof: sign(m, devices[device]!, 'device'), box: BOX, ...(numbered ? { n: ++n } : {}), at: 2 }, relay));
    stated.set(device, [...(stated.get(device) ?? []), who]);
  };
  // Ada's genesis, by her first device, stated by the key her identity began with: Ada the owner, Bo an admin, Cy a member.
  const byFirst = <T,>(a: [string, T], b: [string, T]) => (a[0] < b[0] ? -1 : 1);
  const state = { ...firstState(people[0]!.id), groups: [[WORKSPACE, ([[people[0]!.id, 'admin'], [people[1]!.id, 'admin'], [people[2]!.id, 'member']] as [string, Role][]).sort(byFirst)]] as [string, [string, Role][]][] };
  statement(0, 0, people[0]!.first, false);
  const genesis = makeOp(WS, { t: 'genesis', state }, [], devices[0]!);
  const ops: PolicyEntry[] = [genesis];
  const opRecord = (e: PolicyEntry) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof, ...(e.person !== undefined ? { person: e.person, n: e.n } : {}), at: 3 }, relay);
  keep(opRecord(genesis));
  const kept = (who: number, mask: number) => devices.map(hex).filter((_, d) => (mask >> d) & 1 && stated.get(d)?.includes(who));
  for (const s of steps) {
    if (s.k === 'move') {
      const from = had[s.who]!.at(-1)!;
      const to = crypto.keyPair();
      let e: KeyEvent;
      try {
        e = await move(logs[s.who]!, edSigner(from), edSigner(to), kept(s.who, s.keep), 4);
      } catch {
        continue;
      }
      logs[s.who]!.push(e);
      had[s.who]!.push(to);
      keep(signRecord({ kind: 'key-event', workspace: WS, subject: people[s.who]!.id, event: e, at: 4 }, relay));
    } else if (s.k === 'recover') {
      const i = nextRecovery[s.who]!;
      const rs = people[s.who]!.recoveries;
      if (i + 1 >= rs.length) continue;
      let e: KeyEvent;
      try {
        e = rotate(logs[s.who]!, rs[i]!, rs[i + 1]!, kept(s.who, s.keep), 5);
      } catch {
        continue;
      }
      nextRecovery[s.who] = i + 1;
      logs[s.who]!.push(e);
      had[s.who]!.push(rs[i]!);
      keep(signRecord({ kind: 'key-event', workspace: WS, subject: people[s.who]!.id, event: e, at: 5 }, relay));
    } else if (s.k === 'state') {
      // By any key the identity has had: the one it began with, or one it came to later.
      const keys = had[s.who]!;
      statement(s.who, s.device, keys[s.under % keys.length]!, s.n);
    } else if (s.k === 'op') {
      const who = people[s.target]!.id;
      const op: PolicyOp = s.op === 0 ? { t: 'grant', group: WORKSPACE, who, role: 'member' }
        : s.op === 1 ? { t: 'grant', group: WORKSPACE, who, role: 'admin' }
          : s.op === 2 ? { t: 'revoke', group: WORKSPACE, who }
            : { t: 'perm', path: ['', 'notes/', 'drafts/'][s.target]!, write: [who] };
      const e = makeOp(WS, op, [ops.at(-1)!.id], devices[s.device]!);
      ops.push(e);
      keep(opRecord(e));
    } else {
      // Revoked by its person, under a key their identity has had, with what they had seen of the policy or nothing.
      const keys = had[s.who]!;
      const under = keys[s.under % keys.length]!;
      const p = people[s.who]!;
      const subject = hex(devices[s.device]!);
      const policyHeads = s.heads === 0 ? undefined : [ops[(s.heads - 1) % ops.length]!.id];
      keep(signRecord({ kind: 'revoke-key', workspace: WS, subject, person: p.id, personKey: hex(under), proof: sign(revokeKeyMessage(subject), under, 'identity'), heads: [], ...(policyHeads ? { policyHeads } : {}), at: 6 }, relay));
    }
  }
  return { records, pin: genesis.id };
}

function shuffle<T>(list: T[], seed: number): T[] {
  const out = [...list];
  let s = seed >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * The orders a history is read in: as made, shuffled, and as the order every device reads arranges them (policyOrder.ts,
 * movingOrder: an identity's changes leaving keys behind for good after what their revocations had seen, else last).
 */
const orders = (records: MemberRecord[], seed: number) => [records, shuffle(records, seed), movingOrder(shuffle(records, seed), WS)];

const said = (p: ReturnType<typeof policyInOrder>) => ({
  groups: [...p.groups].map(([g, m]) => [g, [...m].sort()]).sort(),
  owner: p.owner,
  counted: [...p.counted].sort(),
  perms: JSON.stringify(p.perms),
});

/** One case, said: each order, the records in it, and what each reading counts (KURAA_PLAIN_CASE: a counterexample's JSON). */
async function sayCase(steps: Step[], seed: number) {
  const { records, pin } = await made(steps);
  const out: string[] = [];
  const short = (r: MemberRecord) => r.kind === 'key-event' ? `${r.event!.t}(${r.subject.slice(0, 4)})` : r.kind === 'policy' ? `${r.op!.t}:${r.subject.slice(0, 4)}/${r.signer!.slice(0, 4)}` : r.kind === 'vouch' ? `vouch(${r.subject.slice(0, 4)} by ${r.personKey!.slice(0, 4)})` : r.kind === 'revoke-key' ? `revoke(${r.subject.slice(0, 4)} by ${r.personKey!.slice(0, 4)}${r.policyHeads ? ' seen ' + r.policyHeads.map((h) => h.slice(0, 4)).join(',') : ''})` : r.kind;
  for (const [i, order] of orders(records, seed).entries()) {
    out.push(`order ${i}: ${order.map(short).join(' ')}`);
    out.push(`  fast  ${[...policyInOrder(order, WS, pin).counted].map((x) => x.slice(0, 4)).sort().join(' ')}`);
    out.push(`  plain ${[...policyPlain(order, WS, pin).counted].map((x) => x.slice(0, 4)).sort().join(' ')}`);
  }
  return out.join('\n');
}

describe('the policy in one pass, as its rules read plainly (0918)', () => {
  it.runIf(!!process.env.KURAA_PLAIN_CASE)('says one case', async () => {
    const [steps, seed] = JSON.parse(process.env.KURAA_PLAIN_CASE!) as [Step[], number];
    writeFileSync(process.env.KURAA_PLAIN_OUT!, await sayCase(steps, seed));
  });

  it.skipIf(!!process.env.KURAA_PLAIN_CASE)('agrees with the plain reading on histories made at random, in any order the records come', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 24 }), fc.nat(), async (steps, seed) => {
        const { records, pin } = await made(steps);
        for (const order of orders(records, seed)) expect(said(policyInOrder(order, WS, pin))).toEqual(said(policyPlain(order, WS, pin)));
      }),
      { seed: SEED, numRuns: Number(process.env.KURAA_FUZZ_RUNS ?? 300) },
    );
  });
});
