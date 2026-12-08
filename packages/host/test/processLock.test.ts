// A lock file held by one process on a computer (processLock.ts): your settings' store's (0205) and a server's folder's
// (0121). One left by a process gone, or by one before the computer last started, is taken over; one still held is not.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { bootedAt, lockForProcess, lockHolder, takeLock } from '../src/processLock.js';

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
  it('is not taken while another process running since the computer started holds it', async () => {
    const file = lockIn();
    // This process's parent: alive, and started since the computer did.
    writeFileSync(file, `${process.ppid} ${bootedAt()}\n`);
    expect(await lockForProcess(file)).toEqual({ heldBy: process.ppid });
    // One written with no start in it (before 0121, or by your settings' store before 0493): held as it was.
    writeFileSync(file, String(process.ppid));
    expect(await lockForProcess(file)).toEqual({ heldBy: process.ppid });
    expect(readFileSync(file, 'utf8')).toBe(String(process.ppid));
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
});
