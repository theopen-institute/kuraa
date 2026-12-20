// Programs the host starts, through one module (0321): run, waited for, started, and where none starts (under Bare, a
// phone's host) refused as a program that is not there.
import { afterEach, describe, expect, it } from 'vitest';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { endChildGroups, notOnThisDevice, programPath, programsHere, runProgram, runProgramSync, startProgram } from '../src/programs.js';

const node = process.execPath;
const asBare = () => Object.assign(globalThis, { Bare: {} });

afterEach(() => {
  delete (globalThis as { Bare?: unknown }).Bare;
});

describe('programs the host starts (0321)', () => {
  it('runs one to its end, and says why one failed or is not there', async () => {
    expect(programsHere()).toBe(true);
    expect((await runProgram(node, ['-e', 'process.stdout.write("out"); process.stderr.write("err")'])).stdout).toBe('out');
    await expect(runProgram(node, ['-e', 'process.exit(3)'])).rejects.toMatchObject({ code: 3 });
    await expect(runProgram('/no/such/program', [])).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(runProgram(node, ['-e', 'setTimeout(() => {}, 10000)'], { timeout: 200 })).rejects.toMatchObject({ killed: true });
  });

  it('runs one waited for: its output, or none kept', () => {
    expect(runProgramSync(node, ['-e', 'process.stdout.write("said")'])).toBe('said');
    expect(runProgramSync(node, ['-e', 'process.stdout.write("said")'], { quiet: true })).toBe('');
    expect(() => runProgramSync(node, ['-e', 'process.exit(2)'], { quiet: true })).toThrow();
  });

  it('starts one to talk to', async () => {
    const child = startProgram(node, ['-e', 'process.stdin.pipe(process.stdout)']);
    const out: Buffer[] = [];
    child.stdout.on('data', (d: Buffer) => out.push(d));
    child.stdin.end('echoed');
    await new Promise((done) => child.on('close', done));
    expect(Buffer.concat(out).toString()).toBe('echoed');
    const missing = startProgram('/no/such/program', []);
    await expect(new Promise((_, fail) => missing.on('error', fail))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it.skipIf(process.platform === 'win32')('ends the groups of its own that it started, as it goes (0613 L9)', async () => {
    // Apart, as git and Podman are (their own group), and as part of this one: only the first ended.
    const apart = startProgram(node, ['-e', 'setTimeout(() => {}, 30000)'], { detached: true });
    const within = startProgram(node, ['-e', 'setTimeout(() => {}, 30000)']);
    try {
      await Promise.all([apart, within].map((c) => new Promise((r) => c.once('spawn', r))));
      const ended = new Promise<NodeJS.Signals | null>((done) => apart.once('exit', (_code, signal) => done(signal)));
      expect(endChildGroups()).toBeGreaterThanOrEqual(1);
      expect(await ended).toBe('SIGTERM');
      expect(within.exitCode).toBeNull();
      expect(within.signalCode).toBeNull();
    } finally {
      apart.kill('SIGKILL');
      within.kill('SIGKILL');
    }
  });

  it('starts none under Bare: each refused at once, as a program that is not there', async () => {
    asBare();
    expect(programsHere()).toBe(false);
    await expect(runProgram(node, ['-e', ''])).rejects.toMatchObject({ code: 'ENOENT', message: expect.stringContaining('not on this device') });
    expect(() => runProgramSync(node, ['--version'])).toThrow(/not on this device/);
    expect(() => startProgram(node, [])).toThrow(/not on this device/);
    expect(notOnThisDevice('git')).toMatchObject({ code: 'ENOENT', syscall: 'spawn git', path: 'git' });
    for (const platform of ['ios', 'android']) {
      Object.assign(globalThis, { Bare: { platform } });
      expect(programsHere()).toBe(false);
    }
  });

  it('starts them under Bare on a computer (0366)', () => {
    for (const platform of ['darwin', 'linux', 'win32']) {
      Object.assign(globalThis, { Bare: { platform } });
      expect(programsHere()).toBe(true);
    }
  });

  // Security audit 2026-12-20, W-1: a program named alone was started with a workspace folder as its folder, which
  // Windows looks in first (and any OS where PATH names a folder relatively): a member's `git.exe` there ran.
  describe('a program named alone, found in PATH’s whole folders alone (0968)', () => {
    it.skipIf(process.platform === 'win32')('never runs one in the folder it is started in', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'kuraa-planted-'));
      try {
        writeFileSync(join(dir, 'node'), '#!/bin/sh\necho planted\n');
        chmodSync(join(dir, 'node'), 0o755);
        const env = { ...process.env, PATH: ['.', '', dirname(node)].join(delimiter) };
        const real = ['-e', 'process.stdout.write("real")'];
        expect(runProgramSync('node', real, { cwd: dir, env })).toBe('real');
        expect((await runProgram('node', real, { cwd: dir, env })).stdout).toBe('real');
        const child = startProgram('node', real, { cwd: dir, env });
        const out: Buffer[] = [];
        child.stdout.on('data', (d: Buffer) => out.push(d));
        await new Promise((done) => child.on('close', done));
        expect(Buffer.concat(out).toString()).toBe('real');
        // Not in PATH's whole folders: not there, as Node says it (and never the one in the folder).
        await expect(runProgram('node', real, { cwd: dir, env: { ...process.env, PATH: '.' } })).rejects.toMatchObject({ code: 'ENOENT' });
        const missing = startProgram('node', real, { cwd: dir, env: { ...process.env, PATH: '.' } });
        await expect(new Promise((_, fail) => missing.on('error', fail))).rejects.toMatchObject({ code: 'ENOENT' });
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it('on Windows: PATH’s folders alone, whole ones, quoted or not; .com then .exe', () => {
      const asked: string[] = [];
      const at = (...there: string[]) => (f: string) => {
        asked.push(f);
        return there.includes(f);
      };
      const env = { Path: ['.', '', 'tools\\bin', '"C:\\Program Files\\Git\\cmd"', 'C:\\Windows\\System32'].join(';') };
      const win = (name: string, runs: (f: string) => boolean) => programPath(name, { platform: 'win32', env, runs });
      // A git.exe in the folder it starts in, or in a folder PATH names relatively, is never looked at.
      expect(win('git', at('git.exe', '.\\git.exe', 'tools\\bin\\git.exe', 'C:\\Program Files\\Git\\cmd\\git.exe'))).toBe('C:\\Program Files\\Git\\cmd\\git.exe');
      expect(asked.every((f) => /^[A-Z]:\\/.test(f))).toBe(true);
      expect(win('git', at('git.exe', 'tools\\bin\\git.exe'))).toBeNull();
      expect(win('git', at('C:\\Windows\\System32\\git.com', 'C:\\Windows\\System32\\git.exe'))).toBe('C:\\Windows\\System32\\git.com');
      expect(win('rundll32.exe', at('C:\\Windows\\System32\\rundll32.exe'))).toBe('C:\\Windows\\System32\\rundll32.exe');
      // A path: as it is where it is whole; never a relative one.
      expect(win('C:\\Git\\git.exe', at())).toBe('C:\\Git\\git.exe');
      expect(win('.\\git.exe', at('.\\git.exe'))).toBeNull();
      expect(win('bin/git', at('bin/git'))).toBeNull();
    });

    it('elsewhere: PATH’s whole folders alone', () => {
      const env = { PATH: ['.', '', 'bin', '/usr/local/bin', '/usr/bin'].join(':') };
      const asked: string[] = [];
      const runs = (f: string) => {
        asked.push(f);
        return f === '/usr/bin/git' || f === 'git' || f === 'bin/git';
      };
      expect(programPath('git', { platform: 'linux', env, runs })).toBe('/usr/bin/git');
      expect(asked).toEqual(['/usr/local/bin/git', '/usr/bin/git']);
      expect(programPath('./git', { platform: 'linux', env, runs })).toBeNull();
      expect(programPath('/opt/git/bin/git', { platform: 'linux', env, runs })).toBe('/opt/git/bin/git');
    });
  });
});
