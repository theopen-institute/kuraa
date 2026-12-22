// R's images moved into its options (1000 M1, a carry: 0754): a device's settings with `rImages` carried as the hub
// starts into `componentOptions['engine-r'].images`, every image kept; carried twice, the second time nothing is needed
// and nothing changes. What the hub's settings then apply.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carryDevice, forgetCarried } from '../src/carries/run.js';
import rImagesAnOption from '../src/carries/r-images-an-option.js';
import { SettingsStore, startHub, type RunningHub } from './kuraa-host.js';

const dirs: string[] = [];
const running: RunningHub[] = [];
afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  forgetCarried();
});

function folder(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-r-images-'));
  dirs.push(d);
  return d;
}

describe('R’s images into its options (1000 M1)', () => {
  it('moves rImages into engine-r’s images, each kept and none taken from those there; twice, nothing more', async () => {
    const d = folder();
    const file = join(d, 'settings.json');
    writeFileSync(file, JSON.stringify({ memory: '3g', rImages: [' docker.io/rocker/r-ver:4.4.2 ', 'docker.io/a:1', 3], componentOptions: { 'engine-r': { images: ['docker.io/a:1', 'docker.io/b:2'] }, other: { x: true } } }));
    const log: string[] = [];
    const ctx = { person: d, root: join(d, 'w'), settings: file, log: (m: string) => log.push(m), server: false };
    const list = [rImagesAnOption];
    expect(await carryDevice(ctx, list)).toMatchObject([{ id: 'r-images-an-option', carried: true }]);
    const once = readFileSync(file, 'utf8');
    expect(JSON.parse(once)).toEqual({ memory: '3g', componentOptions: { 'engine-r': { images: ['docker.io/a:1', 'docker.io/b:2', 'docker.io/rocker/r-ver:4.4.2'] }, other: { x: true } } });
    expect(await carryDevice(ctx, list)).toEqual([]);
    expect(readFileSync(file, 'utf8')).toBe(once);
    expect(log).toEqual(['carried (1000, r-images-an-option): moving the R images a workspace may name into R’s options (Settings › Components › R)']);
  });

  it('takes an empty list away, saying none; needs nothing where there are no settings, or they say no rImages', async () => {
    const d = folder();
    const file = join(d, 'settings.json');
    const ctx = { person: d, root: join(d, 'w'), settings: file, log: () => undefined, server: false };
    expect(await rImagesAnOption.needed(ctx)).toBe(false);
    expect(await rImagesAnOption.needed({ ...ctx, settings: undefined })).toBe(false);
    writeFileSync(file, '{ not json');
    expect(await rImagesAnOption.needed(ctx)).toBe(false);
    writeFileSync(file, JSON.stringify({ rImages: [] }));
    expect(await rImagesAnOption.needed(ctx)).toBe(true);
    await rImagesAnOption.carry(ctx);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({});
  });

  it('is carried as the hub starts, its settings then applying them', async () => {
    const d = folder();
    const file = join(d, 'app', 'settings.json');
    mkdirSync(join(d, 'app'));
    writeFileSync(file, JSON.stringify({ rImages: ['docker.io/rocker/r-ver:4.4.2'] }));
    // Read as the shells read it, before the hub starts: without them, until carried.
    const store = new SettingsStore(file, {}, join(d, 'app'));
    expect(store.current.componentOptions).toBeUndefined();
    const h = await startHub({ defaultRoot: join(d, 'workspaces'), registry: join(d, 'app', 'workspaces.json'), settings: store, hosts: { timings: { flushMs: 100 } } });
    running.push(h);
    expect(store.current.componentOptions).toEqual({ 'engine-r': { images: ['docker.io/rocker/r-ver:4.4.2'] } });
  });
});
