// What code in a real container can read of a workspace with files hidden from it (0137): a hidden file under no
// spelling (on a Mac's disk, `PAY.CSV` and a name's other Unicode form are the same file), a folder holding one shown
// read-only, the rest as the policy says, and what is saved or added between runs seen at the next. Skipped without
// Podman, and on CI unless KURAA_TEST_PODMAN=1 (as the host's tests that run code).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_POLICY, type Policy, type SandboxProcess } from '@kuraa-writer/run-kit';
import { podmanEnvironment, podmanWorks } from '../src/index.js';

const PODMAN_OK = !(process.env.CI && process.env.KURAA_TEST_PODMAN !== '1') && podmanWorks();
const NFC = 'café.csv';
const NFD = 'café.csv';

/** A shell in a container, reading one command a line: each answered with what it wrote and its exit status. */
async function shell(ws: string, policy: Policy): Promise<{ proc: SandboxProcess; sh: (cmd: string) => Promise<{ out: string; ok: boolean }> }> {
  // The runner makes these for a session; here, beside the workspace.
  mkdirSync(`${ws}-scratch`);
  mkdirSync(`${ws}-files`);
  const proc = await podmanEnvironment.start({
    name: 'hidden-test', workspace: ws, scratch: `${ws}-scratch`, files: `${ws}-files`, policy,
    image: { containerfile: 'FROM docker.io/library/busybox:1.37\n' },
    command: () => ({ argv: ['sh', '-c', 'while IFS= read -r l; do eval "$l" 2>&1; echo "__END__ $?"; done'], cwd: '/work' }),
    log: () => undefined, status: () => undefined,
  }, undefined);
  // A container that could not start says why on stderr: shown, rather than a test waiting for an answer.
  let errors = '';
  proc.stderr.on('data', (d: Buffer) => void (errors += d.toString()));
  void proc.exited.then((r) => waiting && console.error(`the container ended (${r.code}): ${errors}`));
  let buffer = '';
  let waiting: ((out: string, ok: boolean) => void) | null = null;
  proc.stdout.on('data', (d: Buffer) => {
    buffer += d.toString();
    const m = /__END__ (\d+)\n/.exec(buffer);
    if (!m || !waiting) return;
    const out = buffer.slice(0, m.index).trim();
    buffer = buffer.slice(m.index + m[0].length);
    const w = waiting;
    waiting = null;
    w(out, m[1] === '0');
  });
  const sh = (cmd: string) => new Promise<{ out: string; ok: boolean }>((resolve) => {
    waiting = (out, ok) => resolve({ out, ok });
    proc.stdin.write(`${cmd}\n`);
  });
  return { proc, sh };
}

describe.skipIf(!PODMAN_OK)('a container shown a workspace with hidden files (0137)', () => {
  let ws: string;
  let proc: SandboxProcess;
  let sh: (cmd: string) => Promise<{ out: string; ok: boolean }>;

  beforeAll(async () => {
    ws = mkdtempSync(join(tmpdir(), 'kuraa-hidden-'));
    mkdirSync(join(ws, 'finance', '2024'), { recursive: true });
    writeFileSync(join(ws, 'finance', 'budget.md'), 'budget');
    writeFileSync(join(ws, 'finance', 'pay.csv'), 'secret pay');
    writeFileSync(join(ws, 'finance', NFC), 'secret cafe');
    writeFileSync(join(ws, 'finance', '2024', 'q1.csv'), 'q1');
    mkdirSync(join(ws, 'private'));
    writeFileSync(join(ws, 'private', 'diary.md'), 'secret diary');
    writeFileSync(join(ws, 'readme.md'), 'hello');
    ({ proc, sh } = await shell(ws, { ...DEFAULT_POLICY, workspace: 'read-write', hide: ['.git', 'finance/pay.csv', `finance/${NFC}`, 'private'] }));
  }, 600_000);

  afterAll(async () => {
    proc?.kill();
    await proc?.exited;
    for (const d of [ws, `${ws}-scratch`, `${ws}-files`]) rmSync(d, { recursive: true, force: true });
  });

  it('reads a hidden file under no spelling, in no spelling of its folder', async () => {
    for (const path of ['finance/pay.csv', 'finance/PAY.CSV', 'finance/Pay.csv', 'FINANCE/PAY.CSV', `finance/${NFC}`, `finance/${NFD}`, 'private/diary.md', 'PRIVATE/diary.md']) {
      const r = await sh(`cat '/work/${path}'`);
      expect(r.out, path).not.toContain('secret');
      expect(r.ok, path).toBe(false);
    }
    expect((await sh('ls -A /work/finance')).out.split('\n').sort()).toEqual(['2024', 'budget.md']);
    // The hidden folder is closed (`Permission denied`, not listed): only what was read counts.
    expect((await sh('grep -rl secret /work 2>/dev/null; true')).out).toBe('');
  });

  it('reads what may be seen, in the stand-in and beside it', async () => {
    expect(await sh('cat /work/finance/budget.md')).toEqual({ out: 'budget', ok: true });
    expect(await sh('cat /work/FINANCE/budget.md')).toEqual({ out: 'budget', ok: true });
    expect(await sh('cat /work/finance/2024/q1.csv')).toEqual({ out: 'q1', ok: true });
    expect(await sh('cat /work/readme.md')).toEqual({ out: 'hello', ok: true });
  });

  it('writes nothing in a folder holding a hidden file, and elsewhere as the policy lets it', async () => {
    expect((await sh('echo x > /work/finance/new.txt')).ok).toBe(false);
    expect((await sh('echo x > /work/finance/budget.md')).ok).toBe(false);
    expect(readFileSync(join(ws, 'finance', 'budget.md'), 'utf8')).toBe('budget');
    expect((await sh('echo x > /work/finance/2024/out.csv')).ok).toBe(true);
    expect(readFileSync(join(ws, 'finance', '2024', 'out.csv'), 'utf8')).toBe('x\n');
    expect((await sh('echo y > /work/out.txt')).ok).toBe(true);
    expect(readFileSync(join(ws, 'out.txt'), 'utf8')).toBe('y\n');
  });

  it('sees at the next run what was saved and added meanwhile, never the hidden file saved', async () => {
    const save = (name: string, text: string) => {
      writeFileSync(join(ws, 'finance', `${name}.tmp`), text);
      renameSync(join(ws, 'finance', `${name}.tmp`), join(ws, 'finance', name));
    };
    save('budget.md', 'budget 2');
    save('pay.csv', 'secret pay 2');
    writeFileSync(join(ws, 'finance', 'plan.md'), 'plan');
    expect(await proc.refresh!()).toBe(true);
    // A file read in the last moments and replaced on the Mac is not found for up to some 2 s, the workspace's own mount
    // or a stand-in alike (Podman's machine keeps what it looked up for that long): waited for.
    await expect.poll(() => sh('cat /work/finance/budget.md'), { timeout: 10_000, interval: 500 }).toEqual({ out: 'budget 2', ok: true });
    expect(await sh('cat /work/finance/plan.md')).toEqual({ out: 'plan', ok: true });
    for (const path of ['finance/pay.csv', 'finance/PAY.CSV']) expect((await sh(`cat '/work/${path}'`)).ok, path).toBe(false);
    // The hidden folder is closed (`Permission denied`, not listed): only what was read counts.
    expect((await sh('grep -rl secret /work 2>/dev/null; true')).out).toBe('');
  });
});
