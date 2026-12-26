// A way in stopped at any moment, and the device started again and left alone (1037, steps 1 and 2): it ends in, by
// itself, or plainly not in; never between, and never as two devices. The new device is killed after each file it
// gives a name to (stop-after.mjs: each step of what it does that lasts), one trial for each step; on the phone's
// runtime, which no preload reaches, at moments after the other device says yes.
import { beforeAll, describe, expect, it } from 'vitest';
import { bring, firstDevice, addedAndRemoved, phonePacked, sayYes, showWords, sleep, typeWords, trial, within, type Device } from './harness.js';

beforeAll(() => phonePacked(), 400_000);

/** How it stands for a device signing in: in (its identity here, its workspace offered), out (no identity here, not listed on the holder), or between. */
async function stands(holder: Device, device: Device, ms = 110_000): Promise<'in' | 'out' | 'between'> {
  const identity = await within(() => device.person(), (p) => p?.identity?.name === 'Ada', 15_000);
  const offered = identity && (await within(() => device.yours(), (x) => x.workspaces?.some((y) => y.name === 'Notes'), ms));
  if (identity && offered) return 'in';
  return !identity && !(await holder.listed()).includes(device.name) ? 'out' : 'between';
}

/**
 * How many steps are tried of a device signing in by its words: more than it writes before it is in (it goes on
 * writing after, as any device in use does), which the first trial of each kind counts.
 */
const SIGN_IN_STEPS = 48;
/** Likewise for a join by a link. */
const JOIN_STEPS = 48;
const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);

describe.concurrent('a device signing in by its words, killed after a step it writes, and started again', () => {
  it('writes fewer steps before it is in than are tried', () =>
    trial('in-count', async (w) => {
      const a = await w.device('laptop').start();
      await firstDevice(a);
      const b = await w.device('phone').start({ trace: true });
      await sleep(2500);
      const asks = await typeWords(a, (await showWords(b)).code);
      b.arm();
      void sayYes(a, asks.asking).catch(() => undefined);
      expect(await stands(a, b)).toBe('in');
      expect(b.trace.length, 'a sign-in writes more steps than are tried: raise SIGN_IN_STEPS').toBeLessThanOrEqual(SIGN_IN_STEPS);
    }), 600_000);

  // 0: before the first thing it keeps of the answer.
  it.each(upTo(SIGN_IN_STEPS))('step %i: ends in by itself, or not in at all', (k) =>
    trial(`in${k}`, async (w) => {
      const a = await w.device('laptop').start();
      await firstDevice(a);
      const b = await w.device('phone').start({ trace: true, stopAfter: k === 0 ? { at: 'vouched\\.json$', nth: 1, when: 'before' } : { at: '.', nth: k, when: 'after' } });
      await sleep(2500);
      const asks = await typeWords(a, (await showWords(b)).code);
      b.arm();
      void sayYes(a, asks.asking).catch(() => undefined);
      const died = await Promise.race([b.exited, sleep(30_000).then(() => 'alive' as const)]);
      // Fewer steps than this: nothing to kill it after. It is in, as any device signing in is.
      // (Unless that step comes only now, as it goes on writing once in: then it was killed after all, and is started again.)
      if (died === 'alive') {
        const stood = await stands(a, b);
        if ((await Promise.race([b.exited, Promise.resolve('alive' as const)])) === 'alive') return void expect(stood).toBe('in');
      }
      await b.start();
      expect(await stands(a, b), `killed after ${b.trace.at(-1) ?? 'nothing'}`).not.toBe('between');
      expect((await a.listed()).filter((n) => n === 'phone').length, 'the phone listed once at most on the laptop').toBeLessThanOrEqual(1);
    }), 600_000);
});

describe.concurrent('a person joining by a link, their device killed after a step it writes, and started again', () => {
  it('writes fewer steps before the workspace is joined than are tried', () =>
    trial('join-count', async (w) => {
      const a = await w.device('laptop').start();
      const ws = await firstDevice(a);
      const link = (await a.post(`/w/${ws.id}/api/peers/links`, { hours: 1, once: true })).body.link as string;
      const c = await w.device('guest').start({ trace: true });
      await c.post('/api/person', { name: 'Bo' });
      await sleep(4000);
      c.clearTrace();
      c.arm();
      expect((await c.post('/hub/api/workspaces', { kind: 'join', invitation: link }, { ms: 120_000 })).status).toBe(201);
      expect(c.trace.length, 'a join writes more steps than are tried: raise JOIN_STEPS').toBeLessThanOrEqual(JOIN_STEPS);
    }), 600_000);

  it.each(upTo(JOIN_STEPS).slice(1))('step %i: the workspace is joined by itself, and they are in once, with one device', (k) =>
    trial(`join${k}`, async (w) => {
      const a = await w.device('laptop').start();
      const ws = await firstDevice(a);
      const link = (await a.post(`/w/${ws.id}/api/peers/links`, { hours: 1, once: true })).body.link as string;
      const c = await w.device('guest').start({ trace: true, stopAfter: { at: '.', nth: k, when: 'after' } });
      await c.post('/api/person', { name: 'Bo' });
      await sleep(4000);
      c.clearTrace();
      c.arm();
      const joined = c.post('/hub/api/workspaces', { kind: 'join', invitation: link }, { ms: 120_000 }).catch(() => null);
      const died = await Promise.race([c.exited, sleep(40_000).then(() => 'alive' as const)]);
      if (died === 'alive') await joined;
      else {
        await sleep(1500);
        await c.start();
      }
      expect(await within(() => c.get('/hub/api/workspaces'), (r) => r.body?.workspaces?.length === 1, 150_000), `the workspace on the guest’s list by itself, killed after ${c.trace.at(-1) ?? 'nothing'}`).toBe(true);
      const id = (await c.get('/hub/api/workspaces')).body.workspaces[0].id as string;
      await a.write(ws.id, 'after.md');
      expect(await within(() => c.has(id, 'after.md'), Boolean, 90_000), 'what the owner writes after reaches the guest').toBe(true);
      const bo = async () => ((await a.peers(ws.id)).people?.people ?? []).filter((p) => p.name === 'Bo');
      expect(await within(bo, (l) => l.length === 1 && l[0]!.devices.length === 1, 60_000), `Bo in once with one device, for the owner: ${JSON.stringify(await bo())}`).toBe(true);
    }), 600_000);
});

describe.concurrent('a device on the phone’s runtime, killed a moment after the other says yes, and started again', () => {
  it.each([0, 40, 90, 150, 250, 400, 700, 1200])('signing in, %i ms after: ends in by itself', (ms) =>
    trial(`phone${ms}`, async (w) => {
      const a = await w.device('laptop').start();
      await firstDevice(a);
      const b = await w.device('phone', 'bare').start();
      await sleep(2500);
      const asks = await typeWords(a, (await showWords(b)).code);
      void sayYes(a, asks.asking).catch(() => undefined);
      // From the moment the phone says it was vouched for (its answer kept), as near as a line of its log tells.
      await b.waitSaid(/vouched for by your identity/, 30_000, b.sinceStart).catch(() => null);
      await sleep(ms);
      await b.kill();
      await sleep(500);
      await b.start();
      expect(await stands(a, b)).toBe('in');
      expect((await a.listed()).filter((n) => n === 'phone')).toHaveLength(1);
    }), 600_000);

  it.each([0, 250, 1200])('signed in again by its words two removals behind, %i ms after: syncs again, and its settings meet the other', (ms) =>
    trial(`again${ms}`, async (w) => {
      const a = await w.device('laptop').start();
      const ws = await firstDevice(a);
      const b = await w.device('phone', 'bare').start();
      const wb = await bring(a, b);
      await sleep(3000);
      await b.stop();
      for (const n of [1, 2]) await addedAndRemoved(w, a, `other${n}`);
      await a.write(ws.id, 'two.md');
      await b.start();
      const asks = await typeWords(a, (await showWords(b)).code);
      void sayYes(a, asks.asking).catch(() => undefined);
      await b.waitSaid(/vouched for by your identity/, 30_000, b.sinceStart).catch(() => null);
      await sleep(ms);
      await b.kill();
      await sleep(500);
      await b.start();
      expect(await within(() => b.has(wb, 'two.md'), Boolean, 110_000), 'the workspace syncs again').toBe(true);
      expect(await within(() => b.yours(), (x) => x.computers?.some((c) => c.name === 'laptop' && c.online), 60_000), 'its settings meet the laptop again').toBe(true);
      expect((await a.listed()).filter((n) => n === 'phone'), 'one row for the phone').toHaveLength(1);
    }), 900_000);
});
