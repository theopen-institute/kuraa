// The app's host beside a `kuraa` host on one data folder (1000 S1): its hub refused as in use, which the shell does not
// take for an update's failing, and started once the folder is let go of.
import { describe, expect, it, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lockForProcess } from '@kuraa-writer/host';

const base = mkdtempSync(join(tmpdir(), 'kuraa-in-use-'));
afterAll(() => rmSync(base, { recursive: true, force: true }));

describe('the app beside the kuraa host', () => {
  it('answers that its data is in use, and starts its hub once it is not', async () => {
    const held = await lockForProcess(join(base, 'hub.lock'), { as: 'kuraa' });
    if (!('release' in held)) throw new Error('not held');
    const TAG = 'a'.repeat(32);
    const repo = join(import.meta.dirname, '../../..');
    const child = spawn(process.execPath, ['--import', 'tsx', 'apps/tauri/src/host.ts', '--workspaces', join(base, 'workspaces'), '--engine', 'none'], {
      cwd: repo,
      env: { ...process.env, KURAA_USER_DATA: base, KURAA_LOGS: join(base, 'logs'), KURAA_SHELL_TAG: TAG, KURAA_YOU: 'off', KURAA_PERSON: join(base, 'person', 'person.json') },
    });
    const gone = new Promise((r) => child.once('exit', r));
    let out = '';
    const waiting = new Map<number, (m: { ok?: unknown; error?: string }) => void>();
    child.stderr.on('data', (d: Buffer) => (out += d.toString()));
    let rest = '';
    child.stdout.on('data', (d: Buffer) => {
      out += d.toString();
      const lines = (rest + d.toString()).split('\n');
      rest = lines.pop()!;
      for (const l of lines) {
        if (!l.startsWith(`@kuraa ${TAG} `)) continue;
        const m = JSON.parse(l.slice(TAG.length + 8)) as { id?: number; ok?: unknown; error?: string };
        if (m.id !== undefined) waiting.get(m.id)?.(m);
      }
    });
    const ask = (id: number, op: string) => new Promise<{ ok?: unknown; error?: string }>((done, fail) => {
      waiting.set(id, done);
      void gone.then(() => fail(new Error(`the host stopped: ${out}`)));
      child.stdin.write(`${JSON.stringify({ id, op })}\n`);
    });
    try {
      const refused = await ask(1, 'start');
      expect(refused.error).toBeUndefined();
      expect(refused.ok).toEqual({ inUse: expect.stringContaining(`The kuraa command is running on this computer (process ${process.pid})`) });
      await held.release();
      const started = await ask(2, 'start');
      expect(started.ok).toMatchObject({ url: expect.stringMatching(/^http/) });
    } finally {
      child.stdin.end();
      await gone;
    }
  }, 90_000);
});
