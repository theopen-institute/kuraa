// One device is one device (1037): reconnected by its words, twice, it is one row on each side; under one key in every
// workspace it shares with another device, it goes on in one when taken out of another; and removed as lost while it
// was off, it is told so, gets nothing written since, and is brought back by its words.
import { beforeAll, describe, expect, it } from 'vitest';
import { addByWords, bring, firstDevice, newWorkspace, phonePacked, sleep, trial, within, type Runtime } from './harness.js';

const RUNTIMES: Runtime[] = ['node', 'bare'];

beforeAll(() => phonePacked(), 400_000);

describe.concurrent('one device, one device (1037)', () => {
  it.each(RUNTIMES)('reconnected by its words twice (%s): one row on each side, and its work goes both ways', (runtime) =>
    trial('again', async (w) => {
      const a = await w.device('laptop').start();
      const ws = await firstDevice(a);
      const b = await w.device('phone', runtime).start();
      const wb = await bring(a, b);
      await sleep(5000);
      for (const n of [1, 2]) {
        expect((await addByWords(a, b)).status, `the laptop's page told, at Reconnect ${n}`).toBeLessThan(300);
        await sleep(15_000);
        expect((await a.listed()).sort(), `the laptop's You after Reconnect ${n}`).toEqual(['laptop', 'phone']);
        expect((await b.listed()).sort(), `the phone's You after Reconnect ${n}`).toEqual(['laptop', 'phone']);
        expect(((await a.peers(ws.id)).devices ?? []).filter((d) => !d.server).map((d) => d.name), `the laptop's workspace after Reconnect ${n}`).toHaveLength(1);
        expect(((await b.peers(wb)).devices ?? []).filter((d) => !d.server), `the phone's workspace after Reconnect ${n}`).toHaveLength(1);
      }
      await a.write(ws.id, 'from-laptop.md');
      await b.write(wb, 'from-phone.md');
      expect(await within(() => b.has(wb, 'from-laptop.md'), Boolean, 60_000), 'the laptop’s file on the phone').toBe(true);
      expect(await within(() => a.has(ws.id, 'from-phone.md'), Boolean, 60_000), 'the phone’s file on the laptop').toBe(true);
    }), 600_000);

  it('is under one key in two workspaces two people share, and goes on in one when taken out of the other', () =>
    trial('onekey', async (w) => {
      const a = await w.device('laptop').start();
      const one = await firstDevice(a);
      const two = await newWorkspace(a, 'Second');
      const c = await w.device('guest').start();
      await c.post('/api/person', { name: 'Bo' });
      await sleep(3000);
      const theirs: string[] = [];
      for (const ws of [one, two]) {
        const link = (await a.post(`/w/${ws.id}/api/peers/links`, { hours: 1, once: true })).body.link as string;
        const j = await c.post('/hub/api/workspaces', { kind: 'join', invitation: link }, { ms: 150_000 });
        expect(j.status, JSON.stringify(j.body).slice(0, 300)).toBe(201);
        theirs.push(j.body.workspace.id as string);
      }
      // Each is one device to the other in both: the same key listed there.
      const keys = async (d: typeof a, ids: string[]) => Promise.all(ids.map(async (id) => ((await d.peers(id)).devices ?? []).filter((x) => !x.server).map((x) => x.key)));
      expect(await within(() => keys(a, [one.id, two.id]), (k) => k.every((l) => l.length === 1) && k[0]![0] === k[1]![0], 60_000), 'the guest under one key in both, for the laptop').toBe(true);
      expect(await within(() => keys(c, theirs), (k) => k.every((l) => l.length === 1) && k[0]![0] === k[1]![0], 60_000), 'the laptop under one key in both, for the guest').toBe(true);
      await a.write(one.id, 'in-one.md');
      await a.write(two.id, 'in-two.md');
      expect(await within(async () => (await c.has(theirs[0]!, 'in-one.md')) && (await c.has(theirs[1]!, 'in-two.md')), Boolean, 60_000), 'both workspaces reach the guest').toBe(true);
      // Taken out of the first: still in the second, and nothing more of the first.
      const bo = (await a.peers(one.id)).people?.people?.find((p) => p.name === 'Bo');
      expect((await a.call('DELETE', `/w/${one.id}/api/peers/people/${bo?.id}`, {})).status).toBeLessThan(300);
      await sleep(6000);
      await a.write(two.id, 'after.md');
      await a.write(one.id, 'not-for-bo.md');
      expect(await within(() => c.has(theirs[1]!, 'after.md'), Boolean, 60_000), 'the second workspace still reaches the guest').toBe(true);
      await sleep(3000);
      expect(await c.has(theirs[0]!, 'not-for-bo.md'), 'what is written in the first after reaches the guest').toBe(false);
      expect(await within(() => c.peers(theirs[0]!), (s) => s.removed === true, 30_000), 'the guest told it is out of the first').toBe(true);
      expect((await c.peers(theirs[1]!)).removed).toBe(false);
    }), 600_000);

  it.each(RUNTIMES)('removed as lost while off with work unsent (%s): told so, given nothing since, and brought back by its words', (runtime) =>
    trial('removed', async (w) => {
      const a = await w.device('laptop').start();
      const ws = await firstDevice(a);
      const b = await w.device('phone', runtime).start();
      const wb = await bring(a, b);
      await a.write(ws.id, 'from-laptop.md');
      expect(await within(() => b.has(wb, 'from-laptop.md'), Boolean, 60_000), 'the phone in and syncing').toBe(true);
      // Work written on the phone that the laptop never hears of: the laptop frozen as it is written, the phone off after.
      a.freeze();
      await sleep(500);
      await b.write(wb, 'unsent.md');
      await sleep(2500);
      await b.stop();
      a.thaw();
      await sleep(3000);
      expect(await a.has(ws.id, 'unsent.md')).toBe(false);
      const key = (await a.person())?.keys?.find((k) => !k.thisComputer && (k.names ?? []).includes('phone'))?.key;
      expect((await a.post('/api/person/revoke', { key, elsewhere: true })).status).toBe(200);
      await a.write(ws.id, 'after-removal.md');
      await sleep(8000);
      await b.start();
      expect(await within(() => b.person(), (p) => p?.removed === true, 60_000), 'the phone says it was removed').toBe(true);
      expect(await within(() => b.has(wb, 'after-removal.md'), Boolean, 15_000), 'the removed phone given what was written after').toBe(false);
      expect(await a.has(ws.id, 'unsent.md'), 'the removed phone’s unsent work taken').toBe(false);
      // Brought back by its words.
      expect((await addByWords(a, b)).status).toBeLessThan(300);
      expect(await within(() => b.has(wb, 'after-removal.md'), Boolean, 110_000), 'back, the phone has what was written while it was out').toBe(true);
      expect((await a.listed()).filter((n) => n === 'phone'), 'one row for the phone').toHaveLength(1);
    }), 600_000);
});
