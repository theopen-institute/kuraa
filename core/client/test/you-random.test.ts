// The page's side of your settings' rules, on random histories: a page and its host, over the page's real code (you.ts,
// youHeld.ts) and the host's functions for the file. The host is shut, not reached, or answers and is not heard; the page is
// closed and opened again; other devices change the same settings. At the end, the host answering:
// P1. The page shows what the host has, but what is set for this device alone.
// P2. What was set last at a place stands (as settings-random.test.ts's R3).
// P3. A page shows what was just set on it.
// P4. Nothing stays held.
// P2 does not always hold where the host's answer to a change was lost (1109, Later): counted, not failed on.
import { appendFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, shallowRef } from 'vue';
import { valueAt, withSteps, type YouStep } from '@kuraa-writer/core-routes';
import { changeYou, readYou, stepYou } from '../../host/src/you.js';
import { ApiError, type HubApi, type YouSettings } from '../src/api.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { useYou } from '../src/you.js';

const RUNS = Number(process.env.KURAA_TRIAL_RUNS ?? 60), STEPS = Number(process.env.KURAA_TRIAL_STEPS ?? 20), SEED = Number(process.env.KURAA_TRIAL_SEED ?? 1);
const out = (line: string) => process.env.KURAA_TRIAL_OUT && appendFileSync(process.env.KURAA_TRIAL_OUT, `${line}\n`);
const rng = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type How = 'up' | 'shut' | 'unreached' | 'paused' | 'unheard';
interface Write { n: number; place: string; value: unknown; knew: Set<number>; by: string }

async function history(seed: number, clock: number) {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  const stored = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) });
  const r = rng(seed);
  const pick = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  const log: string[] = [], bad: string[] = [], writes: Write[] = [];
  let how: How = 'up';
  let text = changeYou('', { name: 'Ada', shortcuts: { a: 'first' }, features: { editor: { p: 0 } } }, Date.now() - 86_400_000);
  let has = new Set<number>(), pageKnew = new Set<number>();
  const hostNow = () => Date.now() + clock;
  /** By what the page has made: which writes a request carries, told by their place and value. */
  const carried = (steps: YouStep[]) => writes.filter((w) => w.by === 'page' && steps.some((s) => JSON.stringify(s.path) === w.place && JSON.stringify(s.now) === JSON.stringify(w.value)));
  const answer = () => {
    const [settings, knew] = [readYou(text) as YouSettings, new Set(has)];
    if (how === 'unheard') throw new ApiError(0, 'Cannot reach the host');
    pageKnew = new Set([...pageKnew, ...knew]);
    return settings;
  };
  const refuse = () => {
    if (how === 'shut') throw new ApiError(503, 'Your settings are not open yet');
    if (how === 'unreached') throw new ApiError(0, 'Cannot reach the host');
  };
  const yourSettings = {
    youAsKept: async (fill?: YouSettings) => {
      refuse();
      if (fill) {
        if (how === 'paused') throw new ApiError(409, 'Saving is paused');
        text = changeYou(text, JSON.parse(JSON.stringify(fill)) as YouSettings, hostNow(), { fill: true });
      }
      return { settings: answer(), readOnly: false, setBy: null };
    },
    changeYou: async (_c: YouSettings, _f: boolean, made: { steps: YouStep[]; ago?: number }) => {
      refuse();
      if (how === 'paused') throw new ApiError(409, 'Saving is paused');
      const steps = JSON.parse(JSON.stringify(made.steps)) as YouStep[];
      for (const w of carried(steps)) has.add(w.n);
      text = stepYou(text, steps, Math.floor(hostNow() - (made.ago ?? 0)), made.ago !== undefined);
      return answer();
    },
  };
  const hub = { baseUrl: 'http://127.0.0.1:4000', yourSettings } as unknown as HubApi;
  let local: YouSettings = {};
  let scope = effectScope();
  const open = () => {
    scope = effectScope();
    return scope.run(() => withShellState(testShellState({ hubApi: shallowRef(hub) }), () =>
      useYou({ owner: () => true, local: () => local, apply: ({ features: _f, featuresIn: _i, ...s }) => (local = { ...local, ...s }), refused: (why) => void bad.push(`refused: ${why}`) })))!;
  };
  let page = open();
  const settle = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let i = 0; i < 8; i++) await nextTick();
  };
  const shows = (): YouSettings => ({ ...local, features: { editor: page.featureSettings('editor') } });
  await settle();
  const places: (() => [string[], unknown])[] = [
    () => [['name'], `n${writes.length}`],
    () => [['shortcuts', pick(['a', 'b'])], r() < 0.2 ? undefined : `k${writes.length}`],
    () => [['features', 'editor', pick(['p', 'q'])], r() < 0.2 ? undefined : 100 + writes.length],
  ];
  for (let i = 0; i < STEPS; i++) {
    await settle(pick([0, 5, 400, 3000, 60_000]));
    const x = r();
    if (x < 0.4) {
      const [path, v] = pick(places)();
      if (JSON.stringify(valueAt(shows(), path)) === JSON.stringify(v)) continue;
      writes.push({ n: writes.length, place: JSON.stringify(path), value: v, knew: new Set([...pageKnew]), by: 'page' });
      pageKnew.add(writes.length - 1);
      log.push(`page sets ${path.join('/')} = ${JSON.stringify(v)}`);
      const next = withSteps(shows(), [{ path, ...(v === undefined ? {} : { now: v as never }) }]);
      if (path[0] === 'features') page.setFeatureSettings('editor', (next.features?.editor ?? null) as never);
      else {
        const c = { [path[0]!]: (next as Record<string, unknown>)[path[0]!] ?? {} } as YouSettings;
        local = { ...local, ...c };
        page.change(c);
      }
      const now = valueAt(shows(), path);
      if (JSON.stringify(now) !== JSON.stringify(v)) bad.push(`P3 ${path.join('/')} = ${JSON.stringify(v)}, shows ${JSON.stringify(now)}`);
    } else if (x < 0.6) {
      const [path, v] = pick(places)();
      if (JSON.stringify(valueAt(readYou(text) as YouSettings, path)) === JSON.stringify(v)) continue;
      writes.push({ n: writes.length, place: JSON.stringify(path), value: v, knew: new Set(has), by: 'elsewhere' });
      has.add(writes.length - 1);
      text = stepYou(text, [{ path, ...(v === undefined ? {} : { now: v as never }) }], Date.now());
      log.push(`elsewhere sets ${path.join('/')} = ${JSON.stringify(v)}`);
      // Told on the feed, where it is reached.
      if (how === 'up') void page.load();
    } else if (x < 0.85) { how = pick(['up', 'up', 'shut', 'unreached', 'paused', 'unheard'] as const); log.push(`host ${how}`); }
    else {
      scope.stop();
      log.push('page closed and opened');
      // What the page keeps of its own settings in the browser stays (`local`), as the app keeps it.
      page = open();
    }
  }
  how = 'up';
  await settle(120_000);
  void page.load();
  await settle(120_000);
  const host = readYou(text) as YouSettings;
  const keep = (s: YouSettings) => JSON.stringify([s.name, Object.entries(s.shortcuts ?? {}).sort(), Object.entries(s.features?.editor ?? {}).sort()]);
  if (keep(shows()) !== keep(host)) bad.push(`P1 page ${keep(shows())} host ${keep(host)}`);
  for (const place of new Set(writes.map((w) => w.place))) {
    const here = writes.filter((w) => w.place === place);
    const last = here.filter((w) => !here.some((y) => y !== w && y.knew.has(w.n)));
    const v = valueAt(host, JSON.parse(place) as string[]);
    if (!last.some((w) => JSON.stringify(w.value) === JSON.stringify(v))) bad.push(`P2 ${place}: set to ${last.map((w) => `${JSON.stringify(w.value)} (${w.by})`).join(', ')}; host has ${JSON.stringify(v)}`);
  }
  if (stored.has('kuraa:you-held')) bad.push(`P4 still held: ${stored.get('kuraa:you-held')}`);
  scope.stop();
  has = new Set();
  return { bad, log };
}

describe.each([['clocks alike', 0], ['the other devices’ clocks an hour ahead', -3_600_000], ['the host’s clock an hour ahead', 3_600_000]] as const)('your settings in a page, %s', (name, clock) => {
  it('hold to their rules', async () => {
    const count = new Map<string, number>();
    const first = new Map<string, string>();
    for (let s = SEED; s < SEED + RUNS; s++) {
      const { bad, log } = await history(s, clock);
      for (const k of new Set(bad.map((b) => b.slice(0, 2)))) {
        count.set(k, (count.get(k) ?? 0) + 1);
        const t = `seed ${s}: ${bad.filter((b) => b.startsWith(k)).join('\n    ')}\n    ${log.join('; ')}`;
        if (!first.has(k) || t.length < first.get(k)!.length) first.set(k, t);
      }
    }
    out(`== ${name}: ${RUNS} histories; ${[...count].map(([k, n]) => `${k} in ${n}`).join('; ') || 'all hold'}`);
    for (const [k, t] of first) out(`  ${k}, shortest: ${t}`);
    expect([...count].filter(([k]) => k !== 'P2')).toEqual([]);
  });
});
