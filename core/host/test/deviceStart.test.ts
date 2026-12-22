// The start every device's host passes through (deviceStart.ts, 1000 S1): its log kept, errors nothing caught borne
// (saving what each part of it gave), memory and the network heard from the app, and its data folder held, a second
// process refused or waited for.
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { deviceStart } from '../src/deviceStart.js';
import { bootedAt, bootId } from '../src/processLock.js';

const dirs: string[] = [];
const levels = ['log', 'info', 'warn', 'error', 'debug'] as const;
const was = Object.fromEntries(levels.map((l) => [l, console[l]]));
afterEach(() => {
  for (const l of levels) console[l] = was[l]!;
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-start-'));
  dirs.push(d);
  return d;
}

/** Errors told here, not to the test's process. */
const quietErrors = (said: string[] = []) => ({ say: (m: string) => void said.push(m), stop: () => undefined, on: new EventEmitter() as unknown as NodeJS.Process });

describe("a device host's start", () => {
  it('keeps its log, without the console where the process’s output is its channel to the app', async () => {
    const file = join(temp(), 'host.log');
    const out: string[] = [];
    for (const l of levels) console[l] = (...args: unknown[]) => out.push(args.join(' '));
    const told: string[] = [];
    const begun = deviceStart({ log: { file, also: (line) => told.push(line), console: false }, errors: quietErrors() });
    expect(begun.logFile).toBe(file);
    expect(begun.logs).toEqual([file, file.replace(/\.log$/, '.old.log')]);
    console.log('syncing: 2 devices');
    expect(out).toEqual([]);
    expect(told).toEqual(['syncing: 2 devices']);
    await expect.poll(() => (existsSync(file) ? readFileSync(file, 'utf8') : '')).toMatch(/^\S+ syncing: 2 devices\n$/);
  });

  it('bears an error nothing caught, saving what each part gave it', async () => {
    const on = new EventEmitter();
    const said: string[] = [];
    const begun = deviceStart({ errors: { say: (m) => void said.push(m), stop: () => undefined, on: on as unknown as NodeJS.Process } });
    let saved = 0;
    begun.saves(async () => void saved++);
    const stop = begun.saves(async () => void (saved += 10));
    stop();
    on.emit('uncaughtException', new Error('a callback threw'));
    await expect.poll(() => saved).toBe(1);
    expect(said[0]).toContain('a callback threw');
  });

  it('hears memory short and the network changed, and leaves the rest to its entry', () => {
    const begun = deviceStart({ errors: quietErrors() });
    const short: string[] = [];
    let changed = 0;
    begun.memory.onShort((level) => short.push(level));
    begun.onNetwork(() => changed++);
    expect(begun.heard({ memory: 'critical' })).toBe(true);
    expect(begun.heard({ network: 'changed' })).toBe(true);
    // Not the start's: the notes app asking what memory it uses, the device's facts, an answer.
    expect(begun.heard({ memory: true })).toBe(false);
    expect(begun.heard({ device: { battery: 0.5 } })).toBe(false);
    expect(begun.heard(null)).toBe(false);
    expect(short).toEqual(['critical']);
    expect(changed).toBe(1);
  });

  it('holds its data folder, refusing it where another process holds it still, waiting for it a while if asked', async () => {
    const data = temp();
    const file = join(data, 'host.lock');
    // Held by another process, running since this computer started: this test's parent.
    writeFileSync(file, `${process.ppid} ${bootedAt()}${bootId() ? ` ${bootId()}` : ''}\n`);
    const said: string[] = [];
    const started = Date.now();
    expect(await deviceStart({ errors: quietErrors() }).hold(file, { waitMs: 700, say: (m) => void said.push(m) })).toEqual({ pid: process.ppid, as: null });
    expect(Date.now() - started).toBeGreaterThanOrEqual(600);
    expect(said).toEqual([`waiting for process ${process.ppid}, which holds ${data}, to finish closing`]);
    // Let go of meanwhile: held, and let go of again as it goes.
    rmSync(file);
    const begun = deviceStart({ errors: quietErrors() });
    expect(await begun.hold(file)).toBeNull();
    expect(readFileSync(file, 'utf8').split(' ')[0]).toBe(String(process.pid));
    await begun.letGo();
    expect(existsSync(file)).toBe(false);
  });

  it('says which program holds it, waits by which it is, and may be asked again once refused (1000 S1)', async () => {
    const file = join(temp(), 'hub.lock');
    writeFileSync(file, `${process.ppid} ${bootedAt()}${bootId() ? ` ${bootId()}` : ''} as=kuraa\n`);
    const begun = deviceStart({ errors: quietErrors() });
    const app = { as: 'app', waitMs: (by: { as: string | null }) => (by.as === 'kuraa' ? 0 : 60_000) };
    const asked = Date.now();
    expect(await begun.hold(file, app)).toEqual({ pid: process.ppid, as: 'kuraa' });
    expect(Date.now() - asked).toBeLessThan(5_000);
    // It stopped: held now, by this one, said as the app.
    rmSync(file);
    expect(await begun.hold(file, app)).toBeNull();
    expect(readFileSync(file, 'utf8')).toMatch(new RegExp(`^${process.pid} .* as=app\\n$`));
    await begun.letGo();
  });
});
