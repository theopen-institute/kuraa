// The writer's rules as they are (1013, 1020, 1021), played at random on the policy's simulator (policySim.ts: real
// Identity and Checkpointing on copies that pass each other their records): who becomes the writer, which of two
// chains every device reads, and the log begun again. Their set histories are in writer-lost.test.ts, begun-again.test.ts
// and the audits' tests; these are histories no one wrote.
//
// A workspace of Ada's (the owner: a laptop, the writer, a phone and a tablet), Bo (an admin) and Cy (a member), with
// Dee to let in. A history is steps taken in turn: two devices meet; a device writes the next checkpoint where it may;
// someone is let in, granted a role, taken out; one of Ada's devices is made the writer where there is none to wait
// for (Confirm changes on this device); the writer ends its term; the log is begun again; Ada signs one of her
// devices out from another, or recovers her identity; a device goes off, or comes back. A device signed out goes on
// as it was, as one mislaid does.
//
// Then every device is on, they meet until nothing more passes, one of Ada's devices still in is made the writer if
// there is none, and they meet again. What is asked then:
// - Agreement: every device in reads the same beginning, the same chain, the same writer, and everyone as the same.
// - Progress: nothing that may be placed is left unplaced.
// - No writer out: the writer's key is one a device of the owner's, in, signs with.
// - Nothing settled moved without cause: what a device read as settled stays so, in its order, under one beginning,
//   unless the writer was signed out, the owner recovered, or the term was ended (only those leave two chains).
// And counted, for what the rules cost (`survey`): how often a history leaves a dispute, moves what was settled, or
// leaves something once settled not settled at its end.
//
// The seed is fixed (KURAA_FUZZ_SEED changes it), printed on failure by fast-check with the shrunk steps.
// KURAA_FUZZ_RUNS and KURAA_FUZZ_STEPS say how many histories and how long; KURAA_FUZZ_SURVEY=1 counts, and says the
// counts (into the file KURAA_FUZZ_OUT names, where it names one).
import { afterEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readFileSync, writeFileSync } from 'node:fs';
import { another, clean, found, grant, letIn, meet, recover, removeP, revokeBy, someone, type Dev, type P } from './policySim.js';

afterEach(clean);

const RUNS = Number(process.env.KURAA_FUZZ_RUNS ?? 12);
const STEPS = Number(process.env.KURAA_FUZZ_STEPS ?? 18);
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 1013);
const SURVEY = !!process.env.KURAA_FUZZ_SURVEY;
/** The rare moves (a term ended, taken up, the log begun again, a device signed out, one going off) made common, for the survey (1048, Later). */
const RARE = !!process.env.KURAA_FUZZ_RARE;
const w = (usual: number, rare: number) => (RARE ? rare : usual);

type Step =
  | { t: 'meet'; a: number; b: number }
  | { t: 'write'; a: number }
  | { t: 'letIn'; a: number }
  | { t: 'grant'; a: number; b: number; admin: boolean }
  | { t: 'remove'; a: number; b: number }
  | { t: 'take'; a: number }
  | { t: 'end'; a: number }
  | { t: 'begin'; a: number }
  | { t: 'signOut'; a: number; b: number }
  | { t: 'recover'; a: number }
  | { t: 'toggle'; a: number };

const n = fc.nat({ max: 11 });
const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 9, arbitrary: fc.record({ t: fc.constant('meet' as const), a: n, b: n }) },
  { weight: 5, arbitrary: fc.record({ t: fc.constant('write' as const), a: n }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('letIn' as const), a: n }) },
  { weight: w(3, 2), arbitrary: fc.record({ t: fc.constant('grant' as const), a: n, b: n, admin: fc.boolean() }) },
  { weight: w(2, 1), arbitrary: fc.record({ t: fc.constant('remove' as const), a: n, b: n }) },
  { weight: w(3, 5), arbitrary: fc.record({ t: fc.constant('take' as const), a: n }) },
  { weight: w(1, 3), arbitrary: fc.record({ t: fc.constant('end' as const), a: n }) },
  { weight: w(1, 5), arbitrary: fc.record({ t: fc.constant('begin' as const), a: n }) },
  { weight: w(2, 4), arbitrary: fc.record({ t: fc.constant('signOut' as const), a: n, b: n }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('recover' as const), a: n }) },
  { weight: w(2, 3), arbitrary: fc.record({ t: fc.constant('toggle' as const), a: n }) },
);

/** What leaves two chains, by the rules: only after one of these may what was settled move. */
const VACATES = new Set<Step['t']>(['signOut', 'recover', 'end']);

interface Seen { pin: string | null; keys: string[] }
interface Moved { at: number; step: Step['t']; device: string; lost: number }
interface Played {
  devices: Dev[];
  adas: Dev[];
  people: P[];
  signedOut: Set<Dev>;
  moved: Moved[];
  /** Every key a device read as settled under the beginning it reads now (`seen`: which that is). */
  everSettled: Map<Dev, Set<string>>;
  seen: Map<Dev, Seen>;
  /** What `d` reads as settled now, noted against what it read before. */
  look(d: Dev, at: number, t: Step['t']): Promise<void>;
  did: Step['t'][];
}

const quiet = async <T>(run: () => Promise<T>): Promise<T | null> => run().catch(() => null);
const pick = <T>(list: T[], i: number): T | undefined => (list.length ? list[i % list.length] : undefined);

async function play(steps: Step[]): Promise<Played> {
  const [ada, bo, cy, dee] = [someone('Ada'), someone('Bo'), someone('Cy'), someone('Dee')];
  const laptop = await found(ada);
  await laptop.cp.writeNow();
  const phone = await another(laptop, 'Ada-2');
  const tablet = await another(laptop, 'Ada-3');
  const bos = (await letIn(laptop, bo))!;
  await grant(laptop, bo, 'admin');
  const cys = (await letIn(laptop, cy))!;
  await laptop.cp.writeNow();
  const devices = [laptop, phone, tablet, bos, cys];
  const adas = [laptop, phone, tablet];
  const people = [ada, bo, cy];
  const pool = [dee];
  for (let i = 0; i < 2; i++) for (const d of devices) await meet(laptop, d);
  const signedOut = new Set<Dev>();
  const moved: Moved[] = [];
  const seen = new Map<Dev, Seen>();
  const everSettled = new Map<Dev, Set<string>>();
  const did: Step['t'][] = [];

  /** What `d` reads as settled now, against what it read before: moved where that is no longer how it begins. */
  const look = async (d: Dev, at: number, t: Step['t']) => {
    const pin = await d.id.pin();
    const keys = (await d.id.settled()).keys;
    const was = seen.get(d);
    if (was && was.pin === pin && !was.keys.every((k, i) => keys[i] === k)) {
      const now = new Set(keys);
      moved.push({ at, step: t, device: d.label, lost: was.keys.filter((k) => !now.has(k)).length });
    }
    if (!was || was.pin !== pin) everSettled.set(d, new Set());
    for (const k of keys) everSettled.get(d)!.add(k);
    seen.set(d, { pin, keys });
  };
  for (const d of devices) await look(d, -1, 'meet');

  for (const [at, s] of steps.entries()) {
    const on = devices.filter((d) => d.on);
    const a = s.t === 'toggle' ? pick(devices, s.a) : pick(on, s.a);
    if (!a) continue;
    const touched = [a];
    if (s.t === 'meet') {
      const b = pick(on, s.b);
      if (!b || b === a) continue;
      await meet(a, b);
      touched.push(b);
    } else if (s.t === 'write') await quiet(() => a.cp.writeNow());
    else if (s.t === 'letIn') {
      const p = pool.shift();
      if (!p) continue;
      const d = await quiet(() => letIn(a, p));
      if (!d) {
        pool.unshift(p);
        continue;
      }
      devices.push(d);
      people.push(p);
      touched.push(d);
    } else if (s.t === 'grant') {
      const p = pick(people.filter((x) => x !== ada), s.b);
      if (!p) continue;
      await quiet(() => grant(a, p, s.admin ? 'admin' : 'member'));
    } else if (s.t === 'remove') {
      const p = pick(people.filter((x) => x !== ada && x !== a.p), s.b);
      if (!p) continue;
      await quiet(() => removeP(a, p));
    } else if (s.t === 'take') {
      const d = pick(adas.filter((x) => x.on), s.a);
      if (!d) continue;
      await quiet(() => d.cp.takeTerm());
      touched[0] = d;
    } else if (s.t === 'end') await quiet(() => a.cp.endTerm());
    else if (s.t === 'begin') await quiet(() => a.cp.beginAgain());
    else if (s.t === 'signOut') {
      const by = pick(adas.filter((x) => x.on && !signedOut.has(x)), s.a);
      const whom = pick(adas.filter((x) => x !== by && !signedOut.has(x)), s.b);
      // One of Ada's is left in, always: the workspace is never without an owner's device.
      if (!by || !whom || adas.length - signedOut.size < 2) continue;
      await quiet(() => revokeBy(by, whom.key));
      signedOut.add(whom);
      touched[0] = by;
    } else if (s.t === 'recover') {
      const d = pick(adas.filter((x) => x.on && !signedOut.has(x)), s.a);
      if (!d) continue;
      // Kept: the devices not signed out. The others are left behind by it.
      await quiet(() => recover(d, adas.filter((x) => !signedOut.has(x)).map((x) => x.key)));
      touched[0] = d;
    } else if (s.t === 'toggle') a.on = !a.on;
    did.push(s.t);
    for (const d of touched) await look(d, at, s.t);
  }
  return { devices, adas, people, signedOut, moved, everSettled, seen, look, did };
}

/** Every device on, and meeting through `hub` until nothing more passes; each writes where it may. */
async function settleDown(w: Played, hub: Dev): Promise<void> {
  const { devices } = w;
  for (const d of devices) d.on = true;
  let before = -1;
  for (let round = 0; round < 6; round++) {
    for (let twice = 0; twice < 2; twice++) for (const d of devices) await meet(hub, d);
    for (const d of devices) await quiet(() => d.cp.writeNow());
    for (const d of devices) await w.look(d, Infinity, 'meet');
    let held = 0;
    for (const d of devices) held += (await d.id.records()).length;
    if (held === before) return;
    before = held;
  }
}

interface Outcome {
  /** No device of Ada's is in at the end: nothing more is asked. */
  ownerless: boolean;
  disagree: string[];
  unplaced: number;
  writerOut: boolean;
  dispute: boolean;
  movedWithoutCause: Moved[];
  moved: Moved[];
  /** Keys a device in at the end once read as settled, under the beginning it ends on, that are not settled there now. */
  unsettled: number;
  /** Devices in at the end that hold a beginning they cannot follow, and say so (Identity.begunSaid). */
  stuck: number;
  /** How often the owner was asked to tidy, and did (1048). */
  tidied: number;
  did: Step['t'][];
}

async function outcome(steps: Step[]): Promise<Outcome> {
  const w = await play(steps);
  const kept = w.adas.filter((d) => !w.signedOut.has(d));
  const hub = kept[0]!;
  await settleDown(w, hub);
  // One of Ada's still in is made the writer, where there is none: her word, as the rules ask (1021).
  const inNow = async (d: Dev) => (await d.id.devices()).in.has(d.self);
  let ref: Dev | undefined;
  for (const d of kept) if (await inNow(d)) { ref = d; break; }
  const cause = w.did.some((t) => VACATES.has(t));
  const movedWithoutCause = cause ? [] : w.moved;
  if (!ref) return { ownerless: true, disagree: [], unplaced: 0, writerOut: false, dispute: false, movedWithoutCause, moved: w.moved, unsettled: 0, stuck: 0, tidied: 0, did: w.did };
  if ((await ref.cp.settling()).writer !== 'here') {
    let taken = false;
    for (const d of kept) if ((await inNow(d)) && (await quiet(() => d.cp.takeTerm()))) { taken = true; break; }
    if (taken) await settleDown(w, ref);
  }
  await settleDown(w, ref);
  // Where the device that confirms changes says another beginning was made beside its own, with changes confirmed under
  // it (1048), the owner does as Health asks: tidies the record there. Once for each, as each is said.
  let tidied = 0;
  for (let i = 0; i < 3; i++) {
    let asks: Dev | undefined;
    for (const d of kept) if ((await inNow(d)) && (await d.cp.settling()).besideBegun !== undefined) { asks = d; break; }
    if (!asks || !(await quiet(() => asks.cp.beginAgain()))) break;
    tidied++;
    await settleDown(w, asks);
    await settleDown(w, ref);
  }

  const said = async (d: Dev) => {
    const read = await d.id.settled();
    const policy = await d.id.policy();
    return { pin: await d.id.pin(), chain: read.chain.map((c) => c.id.slice(0, 8)), writer: read.writer?.slice(0, 8) ?? null, roles: w.people.map((p) => `${p.name}:${policy.role(p.id) ?? '-'}`), settled: read.keys.length };
  };
  const refIn = (await ref.id.devices()).in;
  const refSaid = await said(ref);
  const disagree: string[] = [];
  let unsettled = 0;
  let stuck = 0;
  for (const d of w.devices) {
    if (!refIn.has(d.self) || !(await inNow(d))) continue;
    const held = await d.id.begunSaid();
    if (held.missed || held.differs) stuck++;
    const mine = await said(d);
    if (JSON.stringify(mine) !== JSON.stringify(refSaid)) disagree.push(`${d.label}: ${JSON.stringify(mine)} against ${ref.label}: ${JSON.stringify(refSaid)}`);
    await w.look(d, Infinity, 'meet');
    const now = new Set(w.seen.get(d)!.keys);
    unsettled += [...w.everSettled.get(d)!].filter((k) => !now.has(k)).length;
  }
  const read = await ref.id.settled();
  // As the device asked reads it: the keys Ada's devices that are in sign with. (One she signed out from a device
  // itself signed out before it met anyone is in still, to every device: no one heard.)
  const keysIn = new Set<string>();
  for (const d of w.adas) if (refIn.has(d.self)) {
    const key = await ref.id.signingKeyOf(d.self);
    if (key) keysIn.add(key);
  }
  return { ownerless: false, disagree, unplaced: read.settles, writerOut: !!read.writer && !read.open && !keysIn.has(read.writer), dispute: read.dispute, movedWithoutCause, moved: w.moved, unsettled, stuck, tidied, did: w.did };
}

/**
 * Histories that left devices under one beginning and the rest under another for good, found by the survey with the rare
 * moves made common (1102): a device away while the log was begun again by one of the owner's devices that was signed
 * out after; the log begun again more than once, or more than one way, with a device on a branch no one is left on.
 */
const LEFT_APART: Step[][] = [
  [{ t: 'meet', a: 2, b: 1 }, { t: 'meet', a: 9, b: 1 }, { t: 'begin', a: 9 }, { t: 'signOut', a: 5, b: 2 }, { t: 'begin', a: 2 }, { t: 'begin', a: 0 }, { t: 'meet', a: 7, b: 1 }, { t: 'meet', a: 0, b: 9 }, { t: 'end', a: 10 }, { t: 'meet', a: 6, b: 7 }, { t: 'signOut', a: 10, b: 0 }, { t: 'meet', a: 2, b: 7 }, { t: 'meet', a: 9, b: 11 }, { t: 'take', a: 4 }, { t: 'meet', a: 8, b: 8 }, { t: 'toggle', a: 9 }, { t: 'write', a: 3 }, { t: 'begin', a: 4 }],
  [{ t: 'toggle', a: 6 }, { t: 'write', a: 1 }, { t: 'meet', a: 9, b: 7 }, { t: 'meet', a: 8, b: 11 }, { t: 'begin', a: 4 }, { t: 'signOut', a: 11, b: 4 }, { t: 'write', a: 5 }, { t: 'grant', a: 3, b: 7, admin: true }, { t: 'meet', a: 2, b: 1 }, { t: 'take', a: 1 }, { t: 'take', a: 8 }, { t: 'take', a: 5 }, { t: 'toggle', a: 8 }],
  [{ t: 'toggle', a: 2 }, { t: 'meet', a: 1, b: 7 }, { t: 'meet', a: 0, b: 4 }, { t: 'begin', a: 0 }, { t: 'meet', a: 8, b: 9 }, { t: 'grant', a: 2, b: 2, admin: true }, { t: 'take', a: 4 }, { t: 'remove', a: 10, b: 9 }, { t: 'meet', a: 8, b: 9 }, { t: 'letIn', a: 3 }, { t: 'meet', a: 5, b: 10 }, { t: 'meet', a: 1, b: 2 }, { t: 'signOut', a: 0, b: 7 }, { t: 'signOut', a: 5, b: 10 }, { t: 'meet', a: 6, b: 5 }, { t: 'meet', a: 0, b: 8 }, { t: 'take', a: 3 }],
  [{ t: 'write', a: 5 }, { t: 'signOut', a: 2, b: 7 }, { t: 'begin', a: 0 }, { t: 'remove', a: 2, b: 7 }, { t: 'recover', a: 3 }, { t: 'grant', a: 11, b: 6, admin: true }, { t: 'begin', a: 0 }, { t: 'end', a: 0 }, { t: 'write', a: 9 }, { t: 'begin', a: 5 }, { t: 'signOut', a: 3, b: 7 }, { t: 'meet', a: 8, b: 0 }, { t: 'begin', a: 7 }, { t: 'begin', a: 8 }, { t: 'meet', a: 1, b: 3 }, { t: 'take', a: 5 }, { t: 'write', a: 8 }],
  [{ t: 'meet', a: 9, b: 4 }, { t: 'begin', a: 0 }, { t: 'meet', a: 1, b: 0 }, { t: 'meet', a: 1, b: 1 }, { t: 'begin', a: 1 }, { t: 'end', a: 5 }, { t: 'begin', a: 2 }, { t: 'begin', a: 0 }, { t: 'begin', a: 5 }, { t: 'meet', a: 10, b: 0 }, { t: 'toggle', a: 2 }, { t: 'write', a: 1 }, { t: 'take', a: 11 }, { t: 'end', a: 10 }, { t: 'begin', a: 1 }, { t: 'meet', a: 6, b: 5 }, { t: 'take', a: 11 }, { t: 'take', a: 0 }],
  [{ t: 'signOut', a: 11, b: 2 }, { t: 'remove', a: 2, b: 5 }, { t: 'end', a: 4 }, { t: 'remove', a: 4, b: 3 }, { t: 'meet', a: 1, b: 5 }, { t: 'meet', a: 5, b: 2 }, { t: 'meet', a: 2, b: 7 }, { t: 'take', a: 2 }, { t: 'begin', a: 0 }, { t: 'begin', a: 10 }, { t: 'write', a: 2 }],
  [{ t: 'meet', a: 0, b: 7 }, { t: 'meet', a: 6, b: 5 }, { t: 'begin', a: 2 }, { t: 'grant', a: 0, b: 9, admin: false }, { t: 'take', a: 4 }, { t: 'begin', a: 5 }, { t: 'meet', a: 1, b: 0 }, { t: 'take', a: 1 }, { t: 'take', a: 0 }, { t: 'write', a: 6 }, { t: 'signOut', a: 7, b: 4 }],
];

const steps = fc.array(step, { minLength: 4, maxLength: STEPS });

describe('the writer’s rules, on histories made at random (1013, 1020, 1021)', () => {
  it('leave every device in agreeing, all that may be placed placed, a writer that is in, and nothing settled moved without cause', async () => {
    await fc.assert(
      fc.asyncProperty(steps, async (history) => {
        const o = await outcome(history);
        clean();
        expect(o.movedWithoutCause, 'settled, and moved with no writer signed out, no recovery and no term ended').toEqual([]);
        if (o.ownerless) return;
        expect(o.disagree, 'devices in that read otherwise').toEqual([]);
        expect(o.unplaced, 'what may be placed, left unplaced').toBe(0);
        expect(o.writerOut, 'the writer’s key is no device’s of the owner’s that is in').toBe(false);
      }),
      { seed: SEED, numRuns: RUNS },
    );
  }, 600_000);

  it('leave every device in under one beginning, in the histories that once did not (1102)', async () => {
    for (const [i, history] of LEFT_APART.entries()) {
      const o = await outcome(history);
      clean();
      expect(o.disagree, `history ${i}`).toEqual([]);
      expect(o.stuck, `history ${i}: devices that say they cannot follow`).toBe(0);
    }
  }, 120_000);

  it.runIf(SURVEY)('counted: what the rules cost over as many histories', async () => {
    // Those a survey found and kept (KURAA_FUZZ_CASES: a file of histories, one a line), each as many times, or as many made.
    const again = process.env.KURAA_FUZZ_CASES;
    const histories = again
      ? readFileSync(again, 'utf8').split('\n').filter(Boolean).flatMap((l) => Array.from({ length: RUNS }, () => JSON.parse(l) as Step[]))
      : fc.sample(steps, { seed: SEED + 1, numRuns: RUNS });
    const count = { histories: 0, ownerless: 0, disagree: 0, unplaced: 0, writerOut: 0, dispute: 0, moved: 0, movedLost: 0, movedWithoutCause: 0, unsettled: 0, stuck: 0, tidied: 0, withCause: 0 };
    const cases: string[] = [];
    for (const history of histories) {
      const o = await outcome(history);
      clean();
      count.histories++;
      if (o.did.some((t) => VACATES.has(t))) count.withCause++;
      if (o.ownerless) count.ownerless++;
      const bad = { disagree: o.disagree.length > 0, unplaced: o.unplaced > 0, writerOut: o.writerOut, dispute: o.dispute, moved: o.moved.length > 0, movedLost: o.moved.some((m) => m.lost > 0), movedWithoutCause: o.movedWithoutCause.length > 0, unsettled: o.unsettled > 0, stuck: o.stuck > 0, tidied: o.tidied > 0 };
      for (const [k, v] of Object.entries(bad)) if (v) count[k as keyof typeof bad]++;
      if (bad.disagree || bad.unplaced || bad.writerOut || bad.movedWithoutCause) cases.push(JSON.stringify({ bad, history, disagree: o.disagree, moved: o.moved }));
    }
    const lines = [`writer survey: ${JSON.stringify(count)}`, ...cases.slice(0, 40).map((c) => `writer survey case: ${c}`)];
    if (process.env.KURAA_FUZZ_OUT) writeFileSync(process.env.KURAA_FUZZ_OUT, `${lines.join('\n')}\n`);
    else console.log(lines.join('\n'));
  }, 3_600_000);
});
