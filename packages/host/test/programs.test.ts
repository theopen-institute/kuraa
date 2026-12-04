// Programs the host starts, through one module (0321): run, waited for, started, and where none starts (under Bare, a
// phone's host) refused as a program that is not there.
import { afterEach, describe, expect, it } from 'vitest';
import { notOnThisDevice, programsHere, runProgram, runProgramSync, startProgram } from '../src/programs.js';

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
});
