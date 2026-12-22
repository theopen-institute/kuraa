// The notes app's entry (src/notes.ts, 0601), run as a program of its own (as apps/notes-mac's sync check runs it under
// Bare; here under Node): it passes through the start every device's host does (deviceStart.ts, 1000 S1), so what it says
// is kept in a log in the app's own folder too, never on its output, which is its channel to the app; and memory short
// and the network changed, as the app says them, reach its host.
import { afterEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '../../..');
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1);
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function until(cond: () => boolean, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

describe("the notes app's entry", () => {
  it('keeps what it says in a log in the app’s folder, its output the app’s lines alone, and hears memory short (1000 S1)', async () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-notes-entry-'));
    dirs.push(base);
    const data = join(base, 'data');
    // Its own person, DHT nodes and relay key, in its folder: none given by the tests' setting.
    const { KURAA_PERSON: _p, KURAA_DHT_NODES: _d, KURAA_RELAY_KEY: _r, ...env } = process.env;
    const child = spawn(join(ROOT, 'node_modules/.bin/tsx'), ['core/host-bare/src/notes.ts'], {
      cwd: ROOT,
      // No DHT to reach: syncing starts all the same (apps/notes-mac's sync check, NO_DHT).
      env: { ...env, KURAA_NOTES_DIR: join(base, 'Notes'), KURAA_NOTES_DATA: data, KURAA_BOOTSTRAP: '127.0.0.1:9', KURAA_COMMIT_MS: '200' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const lines: unknown[] = [];
    const notJson: string[] = [];
    let rest = '';
    let err = '';
    child.stdout.on('data', (d: Buffer) => {
      const all = (rest + d.toString()).split('\n');
      rest = all.pop()!;
      for (const l of all) {
        try {
          lines.push(JSON.parse(l));
        } catch {
          notJson.push(l);
        }
      }
    });
    child.stderr.on('data', (d: Buffer) => (err += d.toString()));
    const exited = new Promise<number | null>((r) => child.once('exit', r));
    const logs = () => lines.flatMap((l) => (l && typeof l === 'object' && 'log' in l ? [String((l as { log: unknown }).log)] : []));
    const log = join(data, 'host.log');
    try {
      await until(() => lines.some((l) => (l as { ready?: boolean }).ready) || /failed/.test(JSON.stringify(lines)), 30_000, `it to start (${err})`);
      expect(lines.find((l) => (l as { failed?: unknown }).failed)).toBeUndefined();
      // What it said as it started, told the app and kept in its log.
      expect(logs().length).toBeGreaterThan(0);
      await until(() => existsSync(log) && readFileSync(log, 'utf8').includes(logs()[0]!), 10_000, 'its log written');
      // Memory short on the device, as the app says it: its host lets go of what it can make again, and says so.
      child.stdin.write('{"memory":"critical"}\n');
      await until(() => logs().some((l) => l.includes('memory is very short')), 10_000, 'memory short heard');
      await until(() => readFileSync(log, 'utf8').includes('memory is very short'), 10_000, 'memory short in its log');
      // What it uses, asked as ever: still the app's own question, answered.
      child.stdin.write('{"memory":true}\n');
      await until(() => lines.some((l) => l && typeof l === 'object' && 'memory' in l && typeof (l as { memory: unknown }).memory === 'object'), 10_000, 'its memory said');
      child.stdin.write('{"close":true}\n');
      expect(await exited).toBe(0);
      // Its output is the app's lines alone: nothing it or a library said on the console among them.
      expect(notJson.filter((l) => l.trim())).toEqual([]);
    } finally {
      if (child.exitCode === null) {
        child.kill('SIGKILL');
        await exited;
      }
    }
  });
});
