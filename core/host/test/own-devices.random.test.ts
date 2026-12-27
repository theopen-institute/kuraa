// Random histories with sign-outs, recoveries and changes made beside them (1052): at the end of each, no two
// devices under one log read another policy. A person's devices are read from their own records, in no order, and the
// log holds operations and the primary device's notes alone, so every device holding the same chain answers alike.
// Counted too, to a file where asked (KURAA_TRIAL_OUT): how many end in more than one log, with a handover undone,
// and with none of it said on any device. KURAA_TRIAL_RUNS histories of KURAA_TRIAL_STEPS steps, from
// KURAA_TRIAL_SEED; KURAA_TRIAL_MIX=signout for more sign-outs; KURAA_TRIAL_SHOW for each log.
import { appendFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { another, clean, found, grant, handOver, letIn, meet, recover, removeP, revokeBy, someone, type Dev, type P } from './policySim.js';

afterEach(clean);
const MODE = 'own devices';
const RUNS = Number(process.env.KURAA_TRIAL_RUNS ?? 12), STEPS = Number(process.env.KURAA_TRIAL_STEPS ?? 25), SEED = Number(process.env.KURAA_TRIAL_SEED ?? 1);
const out = (line: string) => appendFileSync(process.env.KURAA_TRIAL_OUT ?? '/dev/null', `${line}\n`);

const rng = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** KURAA_TRIAL_MIX=signout: more sign-outs, recoveries and changes by devices signed out; fewer handovers and tidyings. */
const HEAVY = process.env.KURAA_TRIAL_MIX === 'signout';
// Where each kind of step ends, of 1: meet, write, a change, a change by a device signed out, a handover, a sign-out, a recovery, a term taken; the rest tidy.
const AT = HEAVY ? [0.38, 0.5, 0.62, 0.74, 0.77, 0.89, 0.95, 0.99] : [0.45, 0.6, 0.69, 0.74, 0.8, 0.88, 0.93, 0.97];

async function history(seed: number) {
  const r = rng(seed);
  const pick = <T>(l: T[]): T => l[Math.floor(r() * l.length)]!;
  const [ada, bo, cy, dee] = [someone('Ada'), someone('Bo'), someone('Cy'), someone('Dee')];
  const laptop = await found(ada);
  await laptop.cp.writeNow();
  const phone = await another(laptop, 'Ada-2');
  const bos = (await letIn(laptop, bo))!;
  await grant(laptop, bo, 'admin');
  const cys = (await letIn(laptop, cy))!;
  await laptop.cp.writeNow();
  const bo2 = await another(bos, 'Bo-2');
  const devices: Dev[] = [laptop, phone, bos, bo2, cys];
  for (let i = 0; i < 2; i++) { for (const a of devices) for (const b of devices) await meet(a, b); for (const d of devices) await d.cp.writeNow().catch(() => null); }
  // What the history did, as it would be told: who owns the workspace by the handovers made, and which devices were put out.
  let owner: P = ada;
  const out_ = new Set<Dev>();
  const log: string[] = [];
  let handovers = 0, joined = false;
  const live = () => devices.filter((d) => !out_.has(d));
  const of = (p: P) => live().filter((d) => d.p === p);
  for (let step = 0; step < STEPS; step++) {
    const x = r();
    try {
      if (x < AT[0]!) { const a = pick(devices), b = pick(devices); await meet(a, b); log.push(`meet ${a.label} ${b.label}`); }
      else if (x < AT[1]!) { const d = pick(devices); await d.cp.writeNow(); log.push(`write ${d.label}`); }
      else if (x < AT[2]!) {
        const d = pick(live());
        const what = pick(['admin', 'member', 'remove', 'join'] as const);
        if (what === 'join') { if (!joined) { const n = await letIn(d, dee); if (n) { devices.push(n); joined = true; } } } else if (what === 'remove') await removeP(d, cy); else await grant(d, cy, what);
        log.push(`${what} by ${d.label}`);
      } else if (x < AT[3]!) {
        // A device signed out goes on making changes, as one lost or stolen may, and passes them on where it is heard.
        const gone = [...out_];
        if (gone.length) { const d = pick(gone); const what = pick(['admin', 'member', 'remove'] as const); if (what === 'remove') await removeP(d, cy); else await grant(d, cy, what); log.push(`${what} by ${d.label}, signed out`); }
      } else if (x < AT[4]!) {
        // A handover, by a device of whoever owns it as told, which reads itself the owner's: to someone else in.
        const d = pick(of(owner));
        const to = pick([ada, bo, cy].filter((p) => p !== owner));
        // Only on the device that confirms changes, as the app asks (mayPlace): made and placed at once.
        if (d && (await d.id.policy()).owner === owner.id && (await d.cp.takeTerm().catch(() => false)) && !(await d.id.settled()).tail.length) {
          await handOver(d, to);
          await d.cp.writeNow(); await d.cp.writeNow();
          // Told as made once a device of whoever takes it has heard: one that never left its maker's device (signed
          // out before it met anyone) is lost under any rule, and is not counted as undone.
          const takers = of(to);
          const t = takers.length ? pick(takers) : undefined;
          if (t) { await meet(d, t); await t.cp.writeNow().catch(() => null); await meet(d, t); }
          if (t && (await t.id.policy()).owner === to.id) { owner = to; handovers++; log.push(`HANDOVER by ${d.label} to ${to.name}, heard on ${t.label}`); } else log.push(`handover by ${d.label} to ${to.name} not heard`);
        }
      } else if (x < AT[5]!) {
        // Signed out by another device of its person's, which goes on.
        const p = pick([ada, bo]);
        const [d, gone] = [pick(of(p)), pick(of(p))];
        if (d && gone && d !== gone) { await revokeBy(d, gone.key); out_.add(gone); await d.cp.takeTerm().catch(() => false); log.push(`sign out ${gone.label} on ${d.label}`); }
      } else if (x < AT[6]!) {
        const p = pick([ada, bo]);
        const d = pick(of(p));
        if (d && of(p).length > 1) { await recover(d, [d.key]); for (const o of of(p)) if (o !== d) out_.add(o); await d.cp.takeTerm().catch(() => false); log.push(`recover on ${d.label}`); }
      } else if (x < AT[7]!) { const d = pick(live()); await d.cp.takeTerm(); log.push(`take ${d.label}`); }
      else { const d = pick(live()); await d.cp.beginAgain(); log.push(`tidy ${d.label}`); }
    } catch { /* not allowed there: as the app would refuse */ }
  }
  const on = live();
  for (let i = 0; i < 8; i++) { for (const a of on) for (const b of on) await meet(a, b); for (const d of on) await d.cp.writeNow().catch(() => null); }
  const pins = new Set<string>(), owners = new Set<string>();
  // What each device under a log reads the policy to be, said one way: more than one under one log is what must not be.
  const reads = new Map<string, Set<string>>();
  let said = false;
  // Who is in, as a device of whoever owns it as told reads it: someone taken out is not told on their own device.
  const ins = new Set<string>([owner.id]);
  for (const d of of(owner)) { const policy = await d.id.policy(); for (const p of [ada, bo, cy, dee]) if (policy.role(p.id)) ins.add(p.id); }
  for (const d of on) {
    const policy = await d.id.policy();
    if (!policy.role(d.p.id) || !ins.has(d.p.id)) continue;
    pins.add((await d.id.pin()) ?? '');
    const pin = (await d.id.pin()) ?? '';
    reads.set(pin, (reads.get(pin) ?? new Set()).add((policy as unknown as { said(): string }).said()));
    owners.add(policy.owner ?? '');
    const s = (await d.cp.settling()) as unknown as Record<string, unknown>;
    const b = (await d.id.begunSaid().catch(() => ({}))) as Record<string, unknown>;
    if (s.dispute || s.besideBegun || s.disagrees || b.differs || b.missed || b.back || b.begun) said = true;
  }
  if (process.env.KURAA_TRIAL_SHOW) {
    out(`--- ${MODE} seed ${seed}, told owner ${owner.name}; out: ${[...out_].map((d) => d.label).join(' ')}\n  ${log.join('\n  ')}`);
    const names = new Map([ada, bo, cy, dee].map((p) => [p.id, p.name]));
    for (const d of devices) {
      const policy = await d.id.policy();
      const s = (await d.cp.settling()) as unknown as Record<string, unknown>;
      out(`  ${d.label.padEnd(6)} log ${((await d.id.pin()) ?? '').slice(0, 6)} owner ${names.get(policy.owner ?? '') ?? '?'} role ${policy.role(d.p.id) ?? '-'} writer ${String(s.writer)} unplaced ${Number(s.of) - Number(s.settled)} waits ${String(s.waitingFor ?? '')} ${JSON.stringify(await d.id.begunSaid().catch(() => ({})))}`);
    }
  }
  // Whether any device holds a change the writer placed as passed over (the trial's `x:`), and who is in, as read on the told owner's device.
  let passed = false;
  for (const d of on) if ((await d.id.settled()).keys.some((k) => k.startsWith('x:'))) passed = true;
  const roles = of(owner)[0] ? await of(owner)[0]!.id.policy().then((p) => [ada, bo, cy, dee].map((x) => `${x.name}:${p.role(x.id) ?? '-'}`).join(' ')) : '';
  if (process.env.KURAA_TRIAL_SHOW && of(owner)[0]) {
    // The log as the told owner's device reads it: each change in its order, who made it, whether it counts.
    const d = of(owner)[0]!;
    const read = await d.id.settled();
    const policy = (await d.id.policy()) as unknown as { counted: Set<string> };
    const label = new Map(devices.map((x) => [Buffer.from(x.key.publicKey).toString('hex'), x.label]));
    const byKey = new Map((await d.id.records()).filter((x) => x.kind === 'policy').map((x) => [`p:${x.subject}`, x]));
    const line = (k: string) => { const x = byKey.get(k); return x ? `${x.op?.t}${x.op && 'role' in x.op ? `:${String(x.op.role)}` : ''} by ${label.get(x.signer ?? '') ?? '?'}${policy.counted.has(x.subject) ? '' : ' (not counted)'}` : k.startsWith('o:') ? `NOTE out ${label.get(k.slice(2)) ?? '?'}` : k.slice(0, 2) + (label.get(k.slice(-64)) ?? ''); };
    out(`  log on ${d.label}: ${read.keys.map(line).join(' | ')} || tail: ${read.tail.map((x) => line(`p:${x.subject}`)).join(' | ')}`);
  }
  const undone = handovers > 0 && [...owners].some((o) => o !== owner.id);
  return { seed, logs: pins.size, owners: owners.size, undone, said, handovers, log, differ: [...reads.values()].some((x) => x.size > 1), passed, roles };
}

describe('random histories with sign-outs (1052)', () => {
  it(`${RUNS} histories of ${STEPS} steps from seed ${SEED}`, async () => {
    const c = { n: 0, passed: 0, differ: 0, differSilent: 0, withHandover: 0, split: 0, splitSilent: 0, owners: 0, undone: 0, undoneSilent: 0 };
    for (let i = 0; i < RUNS; i++) {
      const h = await history(SEED + i);
      clean();
      c.n++;
      if (h.differ) { c.differ++; if (!h.said) c.differSilent++; }
      if (h.passed) c.passed++;
      out(`${MODE} roles ${h.seed}: ${h.roles}`);
      if (h.handovers) c.withHandover++;
      if (h.logs > 1) { c.split++; if (!h.said) c.splitSilent++; }
      if (h.owners > 1) c.owners++;
      if (h.undone) { c.undone++; if (!h.said) c.undoneSilent++; }
      if (h.logs > 1 || h.undone || h.differ) out(`${MODE} seed ${h.seed}: differ ${h.differ}, logs ${h.logs}, owners ${h.owners}, undone ${h.undone}, said ${h.said} :: ${h.log.filter((l) => !l.startsWith('meet') && !l.startsWith('write')).join('; ')}`);
    }
    out(`${MODE} TOTAL from seed ${SEED}: ${JSON.stringify(c)}`);
    expect(c.differ).toBe(0);
  }, 3_600_000);
});
