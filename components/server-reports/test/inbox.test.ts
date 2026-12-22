// A server's reports inbox as kept (0936, a component since 1001 §5): its key made once, reports kept as they come, each
// for 30 days, no part of one past its most, the oldest let go of past the most all may take.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ReportInbox, ReportRefused } from '../src/inbox.js';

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
