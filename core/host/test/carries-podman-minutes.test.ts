// Podman's longest build kept in minutes (1000 M1, a carry: 0754): one kept in ms means the same after; carried twice, the
// second time nothing is needed and nothing changes.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carryDevice, forgetCarried } from '../src/carries/run.js';
import podmanBuildMinutes from '../src/carries/podman-build-minutes.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  forgetCarried();
});

describe('Podman’s longest build in minutes (1000 M1)', () => {
  it('means the same as it did in ms; twice, nothing more', async () => {
    const d = mkdtempSync(join(tmpdir(), 'kuraa-podman-minutes-'));
    dirs.push(d);
    const file = join(d, 'settings.json');
    const ctx = { person: d, root: join(d, 'w'), settings: file, log: () => undefined, server: false };
    const kept = (componentOptions: object) => writeFileSync(file, JSON.stringify({ memory: '3g', componentOptions }));
    const now = () => JSON.parse(readFileSync(file, 'utf8')) as unknown;
    expect(await podmanBuildMinutes.needed(ctx)).toBe(false);
    kept({ 'env-podman': { buildTimeoutMs: 5_400_000 }, 'engine-r': { images: ['a'] } });
    expect(await carryDevice(ctx, [podmanBuildMinutes])).toMatchObject([{ id: 'podman-build-minutes', carried: true }]);
    expect(now()).toEqual({ memory: '3g', componentOptions: { 'env-podman': { buildMinutes: 90 }, 'engine-r': { images: ['a'] } } });
    expect(await carryDevice(ctx, [podmanBuildMinutes])).toEqual([]);
    for (const [was, is] of [[{ buildTimeoutMs: 90_000 }, { buildMinutes: 1.5 }], [{ buildTimeoutMs: 1000 }, { buildMinutes: 1 }], [{ buildTimeoutMs: 60_000, buildMinutes: 7 }, { buildMinutes: 7 }]]) {
      kept({ 'env-podman': was! });
      await podmanBuildMinutes.carry(ctx);
      expect(now()).toEqual({ memory: '3g', componentOptions: { 'env-podman': is } });
    }
    kept({ 'env-podman': { buildTimeoutMs: 'long' } });
    await podmanBuildMinutes.carry(ctx);
    expect(now()).toEqual({ memory: '3g' });
  });
});
