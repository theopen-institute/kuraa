// The device's own state (device.ts, 0831 R7): one object the device's app makes for all its hubs, given to every
// workspace's host they open, closed as the hubs all stop; the process's own for a hub or host made without one.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Device, thisDevice } from '../src/device.js';
import { DeviceHub } from '../src/deviceHub.js';
import { startHub, type RunningHub } from '../src/hub.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const dirs: string[] = [];
const running: RunningHub[] = [];
afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-device-'));
  dirs.push(d);
  return d;
}

describe("the device's own state", () => {
  it('is the process’s own for whatever is made without one: made once', () => {
    expect(thisDevice()).toBe(thisDevice());
    expect(thisDevice().isClosed).toBe(false);
  });

  it('closes once, again nothing', async () => {
    const d = new Device();
    await d.close();
    expect(d.isClosed).toBe(true);
    await d.close();
    expect(d.isClosed).toBe(true);
  });

  it('holds one tool store per data folder, the device’s own, let go of as it closes', async () => {
    const [d, other] = [new Device(), new Device()];
    const data = temp();
    const store = d.tools.at(data);
    expect(d.tools.at(data)).toBe(store);
    expect(other.tools.at(data)).not.toBe(store);
    await d.close();
    expect(d.tools.at(data)).not.toBe(store);
  });

  it('holds what whole copies answered for past versions, for Health: the device’s own, let go of as it closes', async () => {
    const [d, other] = [new Device(), new Device()];
    d.pastVersions.noteChecked('/a/.git', { asked: 2, wrong: 1, unanswered: 0 });
    d.pastVersions.noteLacking('/a/.git', 3);
    expect(d.pastVersions.checked('/a/.git')).toMatchObject({ asked: 2, wrong: 1 });
    expect(other.pastVersions.checked('/a/.git')).toBeNull();
    await d.close();
    expect(d.pastVersions.checked('/a/.git')).toBeNull();
    expect(d.pastVersions.lacking('/a/.git')).toBeNull();
  });

  it('tells every listener on it of a credential changed, a feature’s of its own, and no one once closed', async () => {
    const d = new Device();
    const [any, cover, other] = [vi.fn(), vi.fn(), vi.fn()];
    d.credentialChanges.on(any);
    d.credentialChanges.onFeature('cover', cover);
    new Device().credentialChanges.on(other);
    d.credentialChanges.changed('features.cover/key');
    d.credentialChanges.changed('online/github.com');
    expect(any.mock.calls).toEqual([['features.cover/key'], ['online/github.com']]);
    expect(cover).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    await d.close();
    d.credentialChanges.changed('features.cover/key');
    expect(any).toHaveBeenCalledTimes(2);
  });

  it('is closed by the device’s hubs once they have all stopped', async () => {
    const d = new Device();
    const hubs = new DeviceHub({ data: temp(), device: d, start: () => Promise.reject(new Error('none started')), log: () => undefined });
    expect(d.isClosed).toBe(false);
    await hubs.stop();
    expect(d.isClosed).toBe(true);
  });

  it('is given by a hub to each workspace’s host it opens; a hub given none gives the process’s', async () => {
    const d = new Device();
    const h = await startHub({ root: temp(), device: d, hosts: { timings: FAST } });
    running.push(h);
    expect(h.hub.deviceState).toBe(d);
    await h.hub.create('Thesis');
    expect(h.hub.hostOf('thesis')!.host.device).toBe(d);
    const other = await startHub({ root: temp(), hosts: { timings: FAST } });
    running.push(other);
    expect(other.hub.deviceState).toBe(thisDevice());
    // A hub's closing leaves the device's state alone: it outlives each person's hub.
    await h.close();
    expect(d.isClosed).toBe(false);
  });
});
