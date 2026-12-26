// A device of yours that was off while others were removed (each removal makes every workspace's secret, and your
// settings', anew), on again: it finds the others by itself and has what was written meanwhile (1040, 3a). With the
// folders of before carried under the device's one key as it starts (3b), on one device or on all at once. With a
// server among the devices, and with only the server on. On Node and on the phone's runtime.
import { beforeAll, describe, expect, it } from 'vitest';
import { addedAndRemoved, bring, firstDevice, phonePacked, sleep, trial, within, type Runtime } from './harness.js';

beforeAll(() => phonePacked(), 400_000);

interface Trial {
  runtime: Runtime;
  /** A server in the workspace. */
  server?: boolean;
  /** The laptop off as the tablet comes back: the server alone has what was written. */
  laptopOff?: boolean;
  /** Which devices' folders are carried as they start again. */
  carried?: 'tablet' | 'both';
}

const TRIALS: [string, Trial][] = [
  ['on Node', { runtime: 'node' }],
  ['on the phone’s runtime', { runtime: 'bare' }],
  ['on Node, with a server', { runtime: 'node', server: true }],
  ['on Node, with only the server on', { runtime: 'node', server: true, laptopOff: true }],
  ['on the phone’s runtime, with only the server on', { runtime: 'bare', server: true, laptopOff: true }],
  ['on Node, carried as it comes back, with only the server on', { runtime: 'node', server: true, laptopOff: true, carried: 'tablet' }],
  ['on Node, both devices carried at once', { runtime: 'node', carried: 'both' }],
  ['on the phone’s runtime, both devices carried at once', { runtime: 'bare', carried: 'both' }],
  ['on the phone’s runtime, both devices carried at once, with a server', { runtime: 'bare', carried: 'both', server: true }],
];

describe.concurrent('a device off while two others were removed, on again (1040)', () => {
  it.each(TRIALS)('%s: finds the others by itself and has what was written meanwhile', (_, t) =>
    trial('behind', async (w) => {
      const a = await w.device('laptop').start();
      const ws = await firstDevice(a);
      if (t.server) await w.server(a, ws.id);
      const tablet = await w.device('tablet', t.runtime).start();
      const wt = await bring(a, tablet);
      await a.write(ws.id, 'one.md');
      expect(await within(() => tablet.has(wt, 'one.md'), Boolean, 60_000), 'the tablet in and syncing').toBe(true);
      await tablet.stop();
      for (const n of [1, 2]) expect(await addedAndRemoved(w, a, `phone${n}`), `removal ${n}`).toBe(200);
      await a.write(ws.id, 'two.md');
      await sleep(4000);
      if (t.laptopOff || t.carried === 'both') await a.stop();
      if (t.carried) expect(tablet.unkey(), 'the tablet’s one key taken away').toBeGreaterThan(0);
      if (t.carried === 'both') {
        expect(a.unkey(), 'the laptop’s one key taken away').toBeGreaterThan(0);
        await a.start();
      }
      await tablet.start();
      expect(await within(() => tablet.has(wt, 'two.md'), Boolean, 150_000), 'the tablet has what was written while it was off').toBe(true);
      const st = await tablet.peers(wt);
      expect(st.removed).toBe(false);
      expect((await tablet.person())?.removed ?? false).toBe(false);
      if (t.laptopOff) return;
      // And the other way, and in your settings: each device meets the other, once.
      await tablet.write(wt, 'three.md');
      expect(await within(() => a.has(ws.id, 'three.md'), Boolean, 60_000), 'the laptop has what the tablet wrote after').toBe(true);
      expect(await within(() => tablet.yours(), (y) => y.computers?.some((c) => c.name === 'laptop' && c.online), 60_000), 'the tablet’s settings meet the laptop').toBe(true);
      const mine = (s: Awaited<ReturnType<typeof tablet.peers>>) => (s.devices ?? []).filter((d) => !d.server).map((d) => d.name.replace(/-\d+$/, ''));
      expect(await within(async () => mine(await tablet.peers(wt)), (l) => l.length === 1, 30_000), 'the tablet lists the laptop once').toBe(true);
      expect(mine(await tablet.peers(wt))).toEqual(['laptop']);
      expect(await within(async () => mine(await a.peers(ws.id)), (l) => l.length === 1 && l[0] === 'tablet', 30_000), 'the laptop lists the tablet once').toBe(true);
      if (t.carried) for (const d of t.carried === 'both' ? [a, tablet] : [tablet]) expect(d.said(/under this device’s one key now/).length, `${d.name} carried`).toBeGreaterThan(0);
    }), 900_000);
});
