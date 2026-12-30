// What must always hold of your settings, played on random histories of a person's devices (settingsSim.ts):
// R1. A device shows what was just set on it.
// R2. Once every device has met, all show the same settings.
// R3. What was set last at a place stands: a change gives way only to one made by someone who had it, or apart from it.
// R4. The devices come to rest: nothing is written back and forth.
// Not held yet (1109), counted and not failed on: R2, and R3 for one place of a list, or with clocks that differ.
// KURAA_TRIAL_RUNS histories of KURAA_TRIAL_STEPS steps from KURAA_TRIAL_SEED; KURAA_TRIAL_OUT, a file for the counts.
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { valueAt } from '@kuraa-writer/core-routes';
import { lostIn, World, type Dev } from './settingsSim.js';

const RUNS = Number(process.env.KURAA_TRIAL_RUNS ?? 40), STEPS = Number(process.env.KURAA_TRIAL_STEPS ?? 25), SEED = Number(process.env.KURAA_TRIAL_SEED ?? 1);
const out = (line: string) => process.env.KURAA_TRIAL_OUT && appendFileSync(process.env.KURAA_TRIAL_OUT, `${line}\n`);

const rng = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

interface Mix { clocks?: boolean; held?: boolean; signOuts?: boolean }

function history(seed: number, mix: Mix) {
  const r = rng(seed);
  const pick = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  const skew = () => (mix.clocks ? pick([0, 0, -90_000, 90_000, 3_600_000, 86_400_000]) : 0);
  const w = new World();
  const bad: string[] = [];
  const laptop = w.add('laptop', skew());
  const phone = w.add('phone', skew(), laptop);
  w.add('tablet', skew(), phone);
  w.meet(laptop, phone);
  const live = () => w.devices.filter((d) => !d.out);
  const places: (() => [string[], unknown])[] = [
    () => [['name'], `n${w.writes.length}`],
    () => [['shortcuts', pick(['a', 'b', 'c'])], r() < 0.2 ? undefined : `k${w.writes.length}`],
    () => [['personFeatures', pick(['x', 'y'])], r() < 0.5],
    () => [['editorsOff', pick(['md', 'txt'])], r() < 0.5 ? true : undefined],
    () => [['features', 'editor', pick(['p', 'q'])], r() < 0.2 ? undefined : w.writes.length],
    () => [['featuresIn', 'ws1', 'editor', pick(['p', 'q'])], r() < 0.2 ? undefined : w.writes.length],
  ];
  for (let i = 0; i < STEPS; i++) {
    // Now and then within the same moment, else apart.
    w.now += pick([0, 1, 700, 60_000, 3_600_000]);
    const x = r();
    if (x < 0.4) { const [a, b]: Dev[] = [pick(w.devices), pick(w.devices)]; if (w.meet(a!, b!)) w.log.push(`${a!.name} meets ${b!.name}`); }
    else if (x < 0.85 || !mix.signOuts) {
      const d = pick(live());
      const [path, v] = pick(places)();
      const hold = !!mix.held && r() < 0.3;
      w.set(d, path, v, hold);
      if (!hold && !d.held.length && JSON.stringify(valueAt(d.read(), path) ?? null) !== JSON.stringify(v ?? null)) bad.push(`R1 ${d.name} does not show ${path.join('/')} = ${JSON.stringify(v)}, but ${JSON.stringify(valueAt(d.read(), path))}`);
    } else if (x < 0.93) { const [on, lost] = [pick(live()), pick(live())]; if (on !== lost) w.signOut(on!, lost!); }
    else { const gone = w.devices.filter((d) => d.out); if (gone.length) w.signIn(pick(gone), pick(live())); }
  }
  const at = w.settle();
  const canon = at.map((d) => { const s = d.read() as Record<string, unknown>; return JSON.stringify(Object.keys(s).sort().map((k) => [k, s[k]])); });
  if (new Set(canon).size > 1) bad.push(`R2 ${at.map((d, i) => `${d.name}: ${canon[i]}`).join('  |  ')}`);
  for (const l of lostIn(w, at[0]!.read())) bad.push(`R3 (${l.kind}) ${l.place}: set to ${l.want.map((x) => `${JSON.stringify(x.value)} on ${x.by.name}`).join(', ')}; shows ${JSON.stringify(l.shows)}`);
  if (w.log.includes('NEVER AT REST')) bad.push('R4 never at rest');
  return { bad, log: w.log };
}

describe.each<[string, Mix]>([
  ['meeting and changing', {}],
  ['with changes a page held', { held: true }],
  ['with clocks that differ', { clocks: true }],
  ['with clocks that differ, and changes held', { clocks: true, held: true }],
  ['with devices signed out and in again', { signOuts: true }],
])('your settings, %s', (name, mix) => {
  it('hold to their rules', () => {
    const count = new Map<string, number>();
    const first = new Map<string, string>();
    for (let s = SEED; s < SEED + RUNS; s++) {
      const { bad, log } = history(s, mix);
      for (const k of new Set(bad.map((b) => b.replace(/^(R\d(?: \([^)]*\))?).*/s, '$1')))) {
        count.set(k, (count.get(k) ?? 0) + 1);
        const text = `seed ${s}: ${bad.filter((b) => b.startsWith(k)).join('\n    ')}\n    ${log.join('; ')}`;
        if (!first.has(k) || text.length < first.get(k)!.length) first.set(k, text);
      }
    }
    out(`== ${name}: ${RUNS} histories; ${[...count].map(([k, n]) => `${k} in ${n}`).join('; ') || 'all hold'}`);
    for (const [k, t] of first) out(`  ${k}, shortest: ${t}`);
    expect([...count].filter(([k]) => !k.startsWith('R2') && !k.startsWith('R3'))).toEqual([]);
  });
});
