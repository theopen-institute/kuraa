// A lock file held by one process on a computer (processLock.ts): your settings' store's (0205) and a server's folder's
// (0121). One left by a process gone, or by one before the computer last started, is taken over; one still held is not.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { bootedAt, bootId, clearRefLocks, fromAnotherStart, heldAcrossRestart, holdFolder, holdShared, lockForProcess, lockHolder, lockText, takeLock } from '../src/processLock.js';
import { initWorkspace, startHost } from './kuraa-host.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const lockIn = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-lock-'));
  dirs.push(d);
  return join(d, 'it.lock');
};

describe('a lock held by one process', () => {
  it('says whether it was left under another start of the computer (1081)', async () => {
    // This start's own: a Kuraa killed since the computer started left it, and what it wrote the system kept.
    expect(fromAnotherStart(lockText())).toBe(false);
    expect(fromAnotherStart('')).toBe(false);
    // Another start: by the kernel's name for it where there is one, else by when it began.
    if (bootId()) expect(fromAnotherStart(`${process.ppid} ${bootedAt()} not-this-boot\n`)).toBe(true);
    else expect(fromAnotherStart(`${process.ppid} ${bootedAt() - 3_600_000}\n`)).toBe(true);
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-lock-'));
    dirs.push(dir);
    expect(await heldAcrossRestart(dir)).toBe(false);
    mkdirSync(join(dir, 'kuraa'), { recursive: true });
    writeFileSync(join(dir, 'kuraa', 'host.lock'), `${process.ppid} ${bootedAt() - 3_600_000} not-this-boot\n`);
    expect(await heldAcrossRestart(dir)).toBe(true);
  });

  it('is not taken while another process running since the computer started holds it', async () => {
    const file = lockIn();
    // This process's parent: alive, and started since the computer did.
    writeFileSync(file, `${process.ppid} ${bootedAt()}\n`);
    expect(await lockForProcess(file)).toEqual({ heldBy: process.ppid });
    // One written with no start in it (before 0121, or by your settings' store before 0497): by a Kuraa long gone.
    expect(lockHolder(String(process.ppid))).toBe(0);
  });

  it('tells the start of the computer by the kernel’s name for it where there is one, however the clock is set (0832)', () => {
    const id = bootId();
    if (!id) return; // Windows: the start's time alone says.
    // Taken by a holder running now, when the clock said an hour on (or back): held still.
    expect(lockHolder(`${process.ppid} ${bootedAt() + 3_600_000} ${id}\n`)).toBe(process.ppid);
    expect(lockHolder(`${process.ppid} ${bootedAt() - 3_600_000} ${id}\n`)).toBe(process.ppid);
    // Another start's, whenever the clock put it: let go of.
    expect(lockHolder(`${process.ppid} ${bootedAt()} not-this-boot\n`)).toBe(0);
    // One before 0832, with no name for its start: by its time, as before.
    expect(lockHolder(`${process.ppid} ${bootedAt()}\n`)).toBe(process.ppid);
  });

  it('is taken over from a process before the computer last started, whose number a running one has now', async () => {
    const file = lockIn();
    // The number of a process running now (this one's parent), written before a restart an hour ago.
    writeFileSync(file, `${process.ppid} ${bootedAt() - 3_600_000}\n`);
    expect(lockHolder(readFileSync(file, 'utf8'))).toBe(0);
    const took = await lockForProcess(file);
    expect('release' in took).toBe(true);
    expect(readFileSync(file, 'utf8').split(' ')[0]).toBe(String(process.pid));
    // Named with this start of the computer's.
    expect(Math.abs(Number(readFileSync(file, 'utf8').split(' ')[1]) - bootedAt())).toBeLessThan(5_000);
    if ('release' in took) await took.release();
    expect(readdirSync(dirname(file))).toEqual([]);
  });

  it('is taken over from a process gone, and let go of only while it is still this one’s', async () => {
    const file = lockIn();
    writeFileSync(file, `999999 ${bootedAt()}\n`);
    const took = await lockForProcess(file);
    expect('release' in took).toBe(true);
    // Taken by another since (this one thought gone): left to it.
    writeFileSync(file, `${process.ppid} ${bootedAt()}\n`);
    if ('release' in took) await took.release();
    expect(readFileSync(file, 'utf8')).toBe(`${process.ppid} ${bootedAt()}\n`);
  });

  it('is held by one alone where several take over a lock left by one gone at once', async () => {
    const file = lockIn();
    // Each round: a lock left by a holder gone, and eight taking it over at once, each holding its own name live.
    for (let round = 0; round < 100; round++) {
      writeFileSync(file, 'gone');
      const takers = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
      const took = await Promise.all(takers.map((me) => takeLock(file, me, (text) => text !== 'gone')));
      expect(took.filter(Boolean), `round ${round}`).toHaveLength(1);
      expect(readFileSync(file, 'utf8')).toBe(takers[took.indexOf(true)]);
    }
    // None half made: what is there names its holder whole, from the moment it is there.
    expect(readdirSync(dirname(file))).toEqual(['it.lock']);
  });

  it('is shared by the holders in one process: taken by the first, let go of by the last, refused to another process (0613 L8)', async () => {
    const file = lockIn();
    const refused = (pid: number) => new Error(`held by ${pid}`);
    const [a, b] = await Promise.all([holdShared(file, refused), holdShared(file, refused)]);
    expect(readFileSync(file, 'utf8').split(' ')[0]).toBe(String(process.pid));
    await a();
    await a();
    expect(readFileSync(file, 'utf8').split(' ')[0]).toBe(String(process.pid));
    await b();
    expect(readdirSync(dirname(file))).toEqual([]);
    // Let go of and taken again at once: held after.
    const c = await holdShared(file, refused);
    const letting = c();
    const d = await holdShared(file, refused);
    await letting;
    expect(readFileSync(file, 'utf8').split(' ')[0]).toBe(String(process.pid));
    await d();
    // Another process's: refused, and nothing changed.
    writeFileSync(file, `${process.ppid} ${bootedAt()}\n`);
    await expect(holdShared(file, refused)).rejects.toThrow(`held by ${process.ppid}`);
    expect(readFileSync(file, 'utf8')).toBe(`${process.ppid} ${bootedAt()}\n`);
  });

  it('keeps a host in another process off a workspace\'s folder, saying so (0613 L8)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-lock-'));
    dirs.push(dir);
    await initWorkspace(dir, 'Held');
    const gitDir = join(dir, '.git');
    // Another process holds it (this one's parent, alive).
    await (await holdFolder(gitDir))();
    writeFileSync(join(gitDir, 'kuraa', 'host.lock'), `${process.ppid} ${bootedAt()}\n`);
    await expect(startHost({ dir, run: { engines: [] }, watchFiles: false })).rejects.toThrow(/open in another Kuraa on this computer \(process \d+\)/);
    // Let go of there: opened here, and let go of as the host closes.
    rmSync(join(gitDir, 'kuraa', 'host.lock'));
    const one = await startHost({ dir, run: { engines: [] }, watchFiles: false });
    expect(readFileSync(join(gitDir, 'kuraa', 'host.lock'), 'utf8').split(' ')[0]).toBe(String(process.pid));
    await one.close();
    expect(readdirSync(join(gitDir, 'kuraa'))).not.toContain('host.lock');
  });
});

describe('git’s locks on the branches, left by a Kuraa killed in the middle of a commit', () => {
  it('are taken away as the folder is held, where they are of a while ago, and one of now left', async () => {
    const gitDir = mkdtempSync(join(tmpdir(), 'kuraa-reflock-'));
    dirs.push(gitDir);
    mkdirSync(join(gitDir, 'refs', 'heads'), { recursive: true });
    const old = [join(gitDir, 'HEAD.lock'), join(gitDir, 'refs', 'heads', 'main.lock')];
    const before = new Date(Date.now() - 60_000);
    for (const f of old) {
      writeFileSync(f, '');
      utimesSync(f, before, before);
    }
    const now = join(gitDir, 'refs', 'heads', 'other.lock');
    writeFileSync(now, '');
    writeFileSync(join(gitDir, 'refs', 'heads', 'main'), 'x');
    await clearRefLocks(gitDir);
    expect(old.map((f) => existsSync(f))).toEqual([false, false]);
    expect(existsSync(now)).toBe(true);
    expect(existsSync(join(gitDir, 'refs', 'heads', 'main'))).toBe(true);
  });

  it('the index’s lock is taken away only where the Kuraa that last held the folder did not close: a person’s own git may hold it for minutes', async () => {
    const before = new Date(Date.now() - 60_000);
    const folder = (left: boolean) => {
      const gitDir = mkdtempSync(join(tmpdir(), 'kuraa-indexlock-'));
      dirs.push(gitDir);
      mkdirSync(join(gitDir, 'kuraa'), { recursive: true });
      writeFileSync(join(gitDir, 'index.lock'), '');
      utimesSync(join(gitDir, 'index.lock'), before, before);
      // A lock of a process that is gone: what a Kuraa killed leaves.
      if (left) writeFileSync(join(gitDir, 'kuraa', 'host.lock'), '999999 0\n');
      return gitDir;
    };
    const closed = folder(false);
    const killed = folder(true);
    const letGo = [await holdFolder(closed), await holdFolder(killed)];
    expect(existsSync(join(closed, 'index.lock'))).toBe(true);
    expect(existsSync(join(killed, 'index.lock'))).toBe(false);
    for (const l of letGo) await l();
  });
});
