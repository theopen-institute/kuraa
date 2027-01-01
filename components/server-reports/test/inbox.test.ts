// A server's reports inbox as kept (0936, a component since 1001 §5): its key made once, reports kept as they come, each
// for 30 days, no part of one past its most, the oldest let go of past the most all may take.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lineReport, newReaderKey, readerSeed, ReportInbox, reportLine, ReportRefused } from '../src/inbox.js';

const dirs: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-inbox-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('a server’s reports inbox, as kept', () => {
  it('makes its key once, and keeps it', async () => {
    const inbox = new ReportInbox(join(temp(), 'reports'));
    expect(await inbox.seed()).toBeNull();
    const key = await inbox.key();
    expect(key).toMatch(/^[0-9a-f]+$/);
    expect(await inbox.key()).toBe(key);
    expect(await new ReportInbox(inbox.dir).key()).toBe(key);
    expect((await inbox.seed())?.length).toBe(32);
  });

  it('seals to a reader’s own key once given it, its seed never here; the key made before kept, for the reports from then (1108)', async () => {
    const file = join(temp(), 'mine', 'reports.key');
    const mine = await newReaderKey(file);
    expect(statSync(file).mode & 0o077).toBe(0);
    await expect(newReaderKey(file)).rejects.toThrow('is there already');
    const inbox = new ReportInbox(join(temp(), 'reports'));
    await expect(inbox.useReader('nonsense')).rejects.toThrow('Not a key');
    const before = await inbox.key();
    const seed = await inbox.seed();
    await inbox.useReader(mine);
    expect(before).not.toBe(mine);
    expect([await inbox.key(), await inbox.reader(), await inbox.seed()]).toEqual([mine, mine, seed]);
    expect(readFileSync(join(inbox.dir, 'key.json'), 'utf8')).not.toContain((await readerSeed(file)).toString('hex'));
    // Given one from the start, none is made here.
    const fresh = new ReportInbox(join(temp(), 'reports'));
    await fresh.useReader(mine);
    expect([await fresh.key(), await fresh.seed()]).toEqual([mine, null]);
  });

  it('hands a report over sealed as a line, any other line passed over (1108)', () => {
    const sealed = Buffer.from([0, 255, 10, 32, 7]);
    const id = '2026-12-19T15-41-44-k2f9a';
    expect(lineReport(reportLine(id, sealed))).toEqual({ id, sealed });
    for (const other of ['', '[kuraa-server] carried', `${id}`, `${id} two words`]) expect(lineReport(other)).toBeNull();
  });

  it('takes no report that comes too slowly, and keeps nothing of it (1156)', async () => {
    const inbox = new ReportInbox(join(temp(), 'reports'));
    // A kilobyte, then silence: what a stranger holding the few places open sends.
    async function* slow() {
      yield Buffer.alloc(1000);
      await new Promise(() => undefined);
    }
    await expect(inbox.keepFrom(slow(), 10_000, { firstMs: 20, bytesPerSecond: 100_000 })).rejects.toThrow('Too slow');
    expect(readdirSync(inbox.dir)).toEqual([]);
    async function* steady() {
      for (let n = 0; n < 5; n++) yield Buffer.alloc(1000);
    }
    await inbox.keepFrom(steady(), 10_000, { firstMs: 2000, bytesPerSecond: 100_000 });
    expect(await inbox.list()).toHaveLength(1);
  });

  it('lets go of those kept past 30 days', async () => {
    const dir = join(temp(), 'reports');
    const inbox = new ReportInbox(dir);
    await inbox.key();
    const old = await inbox.keep(Buffer.alloc(2000));
    const fresh = await inbox.keep(Buffer.alloc(2000));
    const long = new Date(Date.now() - 31 * 24 * 60 * 60_000);
    utimesSync(join(dir, `${old}.sealed`), long, long);
    await inbox.sweep();
    expect((await inbox.list()).map((r) => r.id)).toEqual([fresh]);
    expect(readdirSync(dir).sort()).toEqual([`${fresh}.sealed`, 'key.json']);
    expect(await inbox.sealed('../key')).toBeNull();
    expect((await inbox.sealed(fresh))?.length).toBe(2000);
  });

  it('keeps no part of a report past its most, and lets the oldest go past the most all may take (0969, S-2)', async () => {
    const dir = join(temp(), 'reports');
    const inbox = new ReportInbox(dir, undefined, { bytesMost: 5000 });
    await inbox.key();
    async function* chunks(n: number, size: number) {
      for (let i = 0; i < n; i++) yield Buffer.alloc(size);
    }
    await expect(inbox.keepFrom(chunks(3, 1000), 2500)).rejects.toEqual(expect.objectContaining({ status: 413 }));
    await expect(inbox.keepFrom(chunks(1, 100), 2500)).rejects.toBeInstanceOf(ReportRefused);
    expect(readdirSync(dir)).toEqual(['key.json']);
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push(await inbox.keepFrom(chunks(2, 1000), 2500));
    // Three of 2,000 bytes are more than 5,000: one let go of as the third came (the oldest; here all came in one second).
    const kept = await inbox.list();
    expect(kept).toHaveLength(2);
    expect(kept.every((r) => ids.includes(r.id))).toBe(true);
    expect(kept.reduce((n, r) => n + r.bytes, 0)).toBeLessThanOrEqual(5000);
  });
});
