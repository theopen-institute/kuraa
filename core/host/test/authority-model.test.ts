// "Authority one way", parts 1 and 2 as amended, tried on a model of the rules alone (authorityModel.ts), on histories
// made at random and on the histories its review and the random histories of today's rules (writer-properties.test.ts)
// turned up. Both answers to its one open tie are tried: a naming, or a tidying, where the two go on from one point.
// The tidying counting fails (a test below says how), so the random histories ask the rest of the naming counting.
//
// What is asked of every history, once every device is on and they have met until nothing more passes:
// - Agreement: every device in reads the same beginning, chain, writer, and the same settled, in its order.
// - Progress: nothing the device that keeps the identity holds is left unplaced.
// - A writer that is in.
// - Nothing a writer never put out settled is lost: every checkpoint of such a writer counts.
// - Nothing settled moves on any device unless the identity put a key out (signed out, or left by a recovery).
// And counted (KURAA_FUZZ_SURVEY, into the file KURAA_FUZZ_OUT names): how often what was settled moved, and how
// often a device went back.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { writeFileSync } from 'node:fs';
import { World, type Device, type Read, type Tie } from './authorityModel.js';

const RUNS = Number(process.env.KURAA_FUZZ_RUNS ?? 400);
const STEPS = Number(process.env.KURAA_FUZZ_STEPS ?? 40);
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 1043);

type Step =
  | { t: 'meet'; a: number; b: number }
  | { t: 'op' | 'write' | 'end' | 'tidy' | 'name' | 'signOut' | 'toggle'; a: number }
  | { t: 'recover'; a: number; keep: number };

const n = fc.nat({ max: 9 });
const one = (t: 'op' | 'write' | 'end' | 'tidy' | 'name' | 'signOut' | 'toggle') => fc.record({ t: fc.constant(t), a: n });
const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 10, arbitrary: fc.record({ t: fc.constant('meet' as const), a: n, b: n }) },
  { weight: 6, arbitrary: one('op') },
  { weight: 6, arbitrary: one('write') },
  { weight: 2, arbitrary: one('end') },
  { weight: 3, arbitrary: one('tidy') },
  { weight: 4, arbitrary: one('name') },
  { weight: 3, arbitrary: one('signOut') },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('recover' as const), a: n, keep: fc.nat({ max: 7 }) }) },
  { weight: 3, arbitrary: one('toggle') },
);

interface Outcome { agree: string[]; unplaced: number; writerOut: boolean; lost: string[]; moved: number; movedWithoutCause: number; back: number; putOut: boolean }

function play(tie: Tie, steps: Step[]): Outcome {
  const w = new World(tie);
  const owners = w.devices.filter((d) => d.owners);
  const seen = new Map<Device, Read>();
  let moved = 0, movedWithoutCause = 0, back = 0, putOut = false;
  const look = () => {
    for (const d of w.devices) {
      const now = w.read(d);
      const was = seen.get(d);
      if (was) {
        if (!was.settled.every((k, i) => now.settled[i] === k)) {
          moved++;
          if (!putOut) movedWithoutCause++;
        }
        if (!now.line.includes(was.begin)) back++;
      }
      seen.set(d, now);
    }
  };
  look();
  for (const s of steps) {
    const d = w.devices[s.a % w.devices.length]!;
    const mine = owners[s.a % owners.length]!;
    if (s.t === 'toggle') d.on = !d.on;
    else if (s.t === 'meet') {
      const b = w.devices[s.b % w.devices.length]!;
      if (d.on && b.on) w.meet(d, b);
    } else if (!d.on && s.t !== 'name' && s.t !== 'signOut' && s.t !== 'recover') continue;
    else if (s.t === 'op') w.op(d);
    else if (s.t === 'write') w.write(d);
    else if (s.t === 'end') w.end(d);
    else if (s.t === 'tidy') w.tidy(d);
    else if (s.t === 'name') w.name(mine);
    else if (s.t === 'signOut') putOut = w.signOut(mine) || putOut;
    else if (s.t === 'recover') putOut = w.recover(mine, owners.filter((_, i) => (s.keep >> i) & 1)) || putOut;
    look();
  }
  w.settleDown();
  look();
  const ref = w.holder;
  const r = w.read(ref);
  const said = (x: Read) => JSON.stringify({ begin: x.begin, chain: x.chain, settled: x.settled, writer: x.writer });
  const agree = w.devices.filter((d) => !w.out.has(d.key) && !r.outs.has(d.key) && said(w.read(d)) !== said(r)).map((d) => `${d.name}: ${said(w.read(d))} against ${ref.name}: ${said(r)}`);
  const settled = new Set(r.settled);
  const unplaced = [...ref.held.values()].filter((x) => x.k === 'op' && !settled.has(x.id)).length;
  const counted = new Set(r.counted);
  const lost = [...ref.held.values()].flatMap((x) => (x.k === 'cp' && !w.out.has(x.signer) && !counted.has(x.id) ? [`${x.id} by ${x.signer}`] : []));
  return { agree, unplaced, writerOut: w.out.has(r.writer), lost, moved, movedWithoutCause, back, putOut };
}

const TIES: Tie[] = ['naming', 'tidy'];

describe('authority one way, parts 1 and 2 as amended, on a model of the rules', () => {
  it('holds on histories made at random, a naming counting where a naming and a tidying go on from one point', () => {
    fc.assert(
      fc.property(fc.array(step, { minLength: 4, maxLength: STEPS }), (history) => {
        const o = play('naming', history);
        expect(o.agree, 'devices in that read otherwise').toEqual([]);
        expect(o.unplaced, 'left unplaced').toBe(0);
        expect(o.writerOut, 'the writer is out').toBe(false);
        expect(o.lost, 'checkpoints of a writer never put out that count no more').toEqual([]);
        expect(o.movedWithoutCause, 'settled, and moved with no key put out').toBe(0);
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it('loses what the next writer settled, were the tidying to count instead (found at random: why the naming counts)', () => {
    const kept: Record<Tie, boolean> = { naming: false, tidy: false };
    for (const tie of TIES) {
      const w = new World(tie);
      const [laptop, , tablet] = w.devices as [Device, Device, Device];
      // The owner recovers on the tablet, keeping no other device: the laptop, the writer, is out, and has not heard.
      expect(w.recover(tablet, [])).toBe(true);
      w.op(tablet);
      expect(w.tidy(laptop)).toBe(true);
      // The tablet names itself, and settles what waits.
      expect(w.name(tablet)).toBe(true);
      expect(w.write(tablet)).toBe(true);
      const settledThen = w.read(tablet).chain[0]!;
      // The laptop's beginning arrives late, by devices that had not heard it was out.
      w.settleDown();
      kept[tie] = w.read(tablet).counted.includes(settledThen);
    }
    expect(kept).toEqual({ naming: true, tidy: false });
  });

  it('names no writer over one that is only away, so what that one settles meanwhile stays (the review’s first finding)', () => {
    for (const tie of TIES) {
      const w = new World(tie);
      const [laptop, phone, , other] = w.devices as [Device, Device, Device, Device];
      w.op(other);
      w.meet(other, phone);
      w.meet(phone, laptop);
      w.write(laptop);
      // The phone takes nothing over: the laptop, which keeps the identity, is the writer, and is only away from it.
      laptop.on = false;
      expect(w.name(phone)).toBe(false);
      laptop.on = true;
      // The laptop ends its term, and names the phone: what it settled stays, and the phone goes on from there.
      const before = w.read(laptop).settled;
      expect(w.end(laptop)).toBe(true);
      expect(w.name(phone)).toBe(true);
      w.op(other);
      w.settleDown();
      expect(w.read(phone).writer).toBe(phone.key);
      expect(w.read(other).settled.slice(0, before.length)).toEqual(before);
      expect(w.read(other).settled.length).toBe(before.length + 1);
    }
  });

  it('ends on one beginning where the writer tidied and was signed out beside it (the split today’s rules leave)', () => {
    const ends: Record<Tie, { begins: Set<string>; writer: string }> = { naming: { begins: new Set(), writer: '' }, tidy: { begins: new Set(), writer: '' } };
    for (const tie of TIES) {
      const w = new World(tie);
      // The phone keeps the identity; the laptop is the writer.
      const [phone, laptop, , other] = w.devices as [Device, Device, Device, Device];
      expect(w.end(phone)).toBe(true);
      expect(w.name(laptop)).toBe(true);
      w.settleDown();
      const first = w.read(other).begin;
      // The laptop begins the log again, and one device hears; the phone, which has not, signs it out and names itself.
      expect(w.tidy(laptop)).toBe(true);
      w.meet(laptop, other);
      expect(w.read(other).begin).not.toBe(first);
      expect(w.signOut(laptop)).toBe(true);
      expect(w.name(phone)).toBe(true);
      w.settleDown();
      for (const d of w.devices.filter((x) => x !== laptop)) ends[tie].begins.add(w.read(d).begin);
      ends[tie].writer = w.read(phone).writer;
      expect(ends[tie].begins.size, tie).toBe(1);
      expect(ends[tie].writer, tie).toBe(phone.key);
    }
    // The naming counting, every device is back under the first beginning; the tidying counting, under the new one.
    expect([...ends.naming.begins][0]).not.toBe([...ends.tidy.begins][0]);
  });

  it.runIf(!!process.env.KURAA_FUZZ_SURVEY)('counted: how often what was settled moved, and a device went back', () => {
    const histories = fc.sample(fc.array(step, { minLength: 4, maxLength: STEPS }), { seed: SEED + 1, numRuns: RUNS });
    const lines: string[] = [];
    for (const tie of TIES) {
      const count = { histories: 0, putOut: 0, moved: 0, back: 0 };
      for (const history of histories) {
        const o = play(tie, history);
        count.histories++;
        if (o.putOut) count.putOut++;
        if (o.moved) count.moved++;
        if (o.back) count.back++;
      }
      lines.push(`authority model, ${tie}: ${JSON.stringify(count)}`);
    }
    if (process.env.KURAA_FUZZ_OUT) writeFileSync(process.env.KURAA_FUZZ_OUT, `${lines.join('\n')}\n`);
    else console.log(lines.join('\n'));
  });
});
