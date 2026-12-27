// Random histories in which the owner moves the writing between their devices, often and while devices are apart: by
// the writer passing it on (checkpointing.ts, passTo), or as before by the writer ending its term and another device
// taking it up where asked (KURAA_TRIAL_MOVE=end). At the end of each, no two devices under one log read another
// policy. Counted too, to a file where asked (KURAA_TRIAL_OUT): in how many a device read as settled something the
// chain it reads at the end does not hold (settled, then undone), how many ended in more than one log, and for how
// many steps the owner's devices read no writer at all. KURAA_TRIAL_RUNS histories of KURAA_TRIAL_STEPS steps, from
// KURAA_TRIAL_SEED.
import { appendFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, grant, hex, letIn, meet, removeP, revokeBy, someone, type Dev } from './policySim.js';

afterEach(clean);
const END = process.env.KURAA_TRIAL_MOVE === 'end';
const MODE = END ? 'ended and taken' : 'passed on';
const RUNS = Number(process.env.KURAA_TRIAL_RUNS ?? 8), STEPS = Number(process.env.KURAA_TRIAL_STEPS ?? 25), SEED = Number(process.env.KURAA_TRIAL_SEED ?? 1);
const out = (line: string) => appendFileSync(process.env.KURAA_TRIAL_OUT ?? '/dev/null', `${line}\n`);

const rng = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

async function history(seed: number) {
  const r = rng(seed);
  const pick = <T>(l: T[]): T => l[Math.floor(r() * l.length)]!;
  const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
  const laptop = await found(ada);
  await laptop.cp.writeNow();
  const phone = await another(laptop, 'Ada-2');
  const tablet = await another(laptop, 'Ada-3');
  const bos = (await letIn(laptop, bo))!;
  await grant(laptop, bo, 'admin');
  const cys = (await letIn(laptop, cy))!;
  await laptop.cp.writeNow();
  const devices: Dev[] = [laptop, phone, tablet, bos, cys];
  const adas = [laptop, phone, tablet];
  for (let i = 0; i < 2; i++) { for (const a of devices) for (const b of devices) await meet(a, b); for (const d of devices) await d.cp.writeNow().catch(() => null); }
  const out_ = new Set<Dev>();
  const live = () => devices.filter((d) => !out_.has(d));
  const log: string[] = [];
  // What each device has read as settled, under the log it was under: checkpoints by their IDs.
  const seen = new Map<Dev, Map<string, Set<string>>>(devices.map((d) => [d, new Map()]));
  let vacant = 0, moves = 0;
  const note = async () => {
    let none = true;
    for (const d of live()) {
      const read = await d.id.settled();
      const pin = (await d.id.pin()) ?? '';
      const ids = seen.get(d)!.get(pin) ?? new Set<string>();
      // Those that place something: one that only passes the writing on, or ends a term, settles nothing.
      for (const c of read.chain) if (c.placed.length) ids.add(c.id);
      seen.get(d)!.set(pin, ids);
      if (adas.includes(d) && read.writer && !read.open) none = false;
    }
    if (none) vacant++;
  };
  for (let step = 0; step < STEPS; step++) {
    const x = r();
    try {
      if (x < 0.4) { const a = pick(devices), b = pick(devices); await meet(a, b); log.push(`meet ${a.label} ${b.label}`); }
      else if (x < 0.55) { const d = pick(devices); await d.cp.writeNow(); log.push(`write ${d.label}`); }
      else if (x < 0.67) {
        const d = pick(live());
        const what = pick(['admin', 'member', 'remove'] as const);
        if (what === 'remove') await removeP(d, cy); else await grant(d, cy, what);
        log.push(`${what} by ${d.label}`);
      } else if (x < 0.85) {
        // The owner moves the writing: on the device that reads itself the writer, to another of theirs.
        const mine = adas.filter((d) => !out_.has(d));
        const from = pick(mine);
        const to = pick(mine.filter((d) => d !== from));
        if (from && to && (await from.cp.settling()).writer === 'here') {
          const done = END ? await from.cp.endTerm() : await from.cp.passTo(hex(to.key));
          if (done) moves++;
          log.push(`${END ? 'end' : `pass to ${to.label}`} on ${from.label}: ${done}`);
        }
      } else if (x < 0.95) {
        // The owner chooses a device to confirm the changes, where it may: after a term ended, or a writer signed out.
        const d = pick(adas.filter((a) => !out_.has(a)));
        if (d) { const took = await d.cp.takeTerm(); log.push(`take ${d.label}: ${took}`); }
      } else {
        // A device of the owner's signed out by another, which goes on where it may.
        const mine = adas.filter((d) => !out_.has(d));
        const [d, gone] = [pick(mine), pick(mine)];
        if (mine.length > 2 && d !== gone) { await revokeBy(d, gone.key); out_.add(gone); await d.cp.takeTerm().catch(() => false); log.push(`sign out ${gone.label} on ${d.label}`); }
      }
    } catch { /* not allowed there: as the app would refuse */ }
    await note();
  }
  const on = live();
  // The owner, with every device together again, chooses one where none confirms.
  for (let i = 0; i < 8; i++) {
    for (const a of on) for (const b of on) await meet(a, b);
    for (const d of on) await d.cp.writeNow().catch(() => null);
    if (i === 3) { const first = adas.find((d) => !out_.has(d)); if (first && (await first.cp.settling()).canTake) await first.cp.takeTerm(); }
  }
  const pins = new Set<string>();
  const reads = new Map<string, Set<string>>();
  let undone = false, waits = 0;
  // Who is in, as a device of the owner's reads it: someone taken out is not told on their own device.
  const ins = new Set<string>([ada.id]);
  for (const d of adas.filter((a) => !out_.has(a))) { const policy = await d.id.policy(); for (const p of [bo, cy]) if (policy.role(p.id)) ins.add(p.id); }
  for (const d of on) {
    const policy = await d.id.policy();
    if (!policy.role(d.p.id) || !ins.has(d.p.id)) continue;
    const pin = (await d.id.pin()) ?? '';
    pins.add(pin);
    reads.set(pin, (reads.get(pin) ?? new Set()).add((policy as unknown as { said(): string }).said()));
    const read = await d.id.settled();
    const now = new Set(read.chain.map((c) => c.id));
    for (const id of seen.get(d)!.get(pin) ?? []) if (!now.has(id)) undone = true;
    waits += read.tail.length;
  }
  return { seed, logs: pins.size, differ: [...reads.values()].some((x) => x.size > 1), undone, vacant, moves, waits, log };
}

describe(`random histories with the writing moved (${MODE})`, () => {
  it(`${RUNS} histories of ${STEPS} steps from seed ${SEED}`, async () => {
    const c = { n: 0, differ: 0, split: 0, undone: 0, vacantSteps: 0, moves: 0, leftWaiting: 0 };
    for (let i = 0; i < RUNS; i++) {
      const h = await history(SEED + i);
      clean();
      c.n++;
      if (h.differ) c.differ++;
      if (h.logs > 1) c.split++;
      if (h.undone) c.undone++;
      if (h.waits) c.leftWaiting++;
      c.vacantSteps += h.vacant;
      c.moves += h.moves;
      if (h.differ || h.logs > 1 || h.undone || h.waits) out(`${MODE} seed ${h.seed}: differ ${h.differ}, logs ${h.logs}, undone ${h.undone}, waiting ${h.waits} :: ${h.log.filter((l) => !l.startsWith('meet') && !l.startsWith('write')).join('; ')}`);
    }
    out(`${MODE} TOTAL from seed ${SEED}: ${JSON.stringify(c)}`);
    expect(c.differ).toBe(0);
  }, 3_600_000);
});
