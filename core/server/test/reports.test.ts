// A server's reports inbox (0936): off until turned on; reports sent by devices sealed to its key, kept 30 days, opened
// here alone; its web side's `/reports`.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { request, type ClientRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeReport, packReport, sendReport } from '@kuraa-writer/host';
import { ReportInbox, ReportRefused } from '../src/reports.js';
import { Web } from '../src/web.js';

const dirs: string[] = [];
const closing: Web[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-inbox-'));
  dirs.push(d);
  return d;
};
afterEach(async () => {
  for (const w of closing.splice(0)) await w.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function site(reports: ReportInbox): Promise<string> {
  const staticDir = temp();
  mkdirSync(join(staticDir, 'assets'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>Kuraa</title>');
  writeFileSync(join(staticDir, 'auth.html'), '<!doctype html><title>Sign in</title>');
  const serverDevices = { onSessionsEnded: () => undefined, onDied: () => undefined, session: async () => null, sessionOf: async () => null, findPasskey: async () => null };
  const web = new Web({ domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir, serverDevices: serverDevices as never, server: { publishedPage: async () => null } as never, serverKey: 'ab'.repeat(32), name: 'Field server', reports });
  const { port } = await web.start();
  closing.push(web);
  return `http://127.0.0.1:${port}`;
}

const report = async (what: string) => packReport(await makeReport([], { why: 'asked', what, console: [], device: { name: 'Laptop', release: null, platform: 'darwin arm64', system: '' }, workspaces: [] }));

describe('a server’s reports inbox', () => {
  it('takes none until turned on, then keeps them sealed, opened here; off, takes no more', async () => {
    const inbox = new ReportInbox(join(temp(), 'reports'));
    const url = await site(inbox);
    expect((await fetch(`${url}/reports/key`)).status).toBe(404);
    await expect(sendReport(url, await report('nothing'))).rejects.toThrow('takes no reports');

    const key = await inbox.on();
    expect(await inbox.on()).toBe(key);
    const { id } = await sendReport(url, await report('It froze.'));
    expect((await inbox.list()).map((r) => r.id)).toEqual([id]);
    expect((await inbox.open(id))?.what).toBe('It froze.');
    // Not a report: refused, nothing kept.
    expect((await fetch(`${url}/reports`, { method: 'POST', body: 'hello', headers: { 'content-type': 'application/octet-stream' } })).status).toBe(400);
    expect(await inbox.list()).toHaveLength(1);
    // Too large: refused before it is read.
    expect((await fetch(`${url}/reports`, { method: 'POST', body: new Uint8Array(17 * 1024 * 1024) })).status).toBe(413);

    await inbox.off();
    expect((await fetch(`${url}/reports/key`)).status).toBe(404);
    expect((await inbox.open(id))?.what).toBe('It froze.');
    expect(await inbox.open('../key')).toBeNull();
  });

  it('lets go of those kept past 30 days', async () => {
    const dir = join(temp(), 'reports');
    const inbox = new ReportInbox(dir);
    await inbox.on();
    const old = await inbox.keep(Buffer.alloc(2000));
    const fresh = await inbox.keep(Buffer.alloc(2000));
    const long = new Date(Date.now() - 31 * 24 * 60 * 60_000);
    utimesSync(join(dir, `${old}.sealed`), long, long);
    await inbox.sweep();
    expect((await inbox.list()).map((r) => r.id)).toEqual([fresh]);
    expect(readdirSync(dir).sort()).toEqual([`${fresh}.sealed`, 'key.json']);
  });

  it('takes at most two reports at once from one network and eight in all, each written to the disk as it comes, never held (0969, S-2)', async () => {
    const dir = join(temp(), 'reports');
    const inbox = new ReportInbox(dir);
    await inbox.on();
    const url = new URL(await site(inbox));
    const open: ClientRequest[] = [];
    // A report begun, its first 64 KiB sent and the rest held back, as a slow sender's: its answer, when there is one.
    const begun = (from: string) => {
      let status: number | null = null;
      const r = request({ host: url.hostname, port: url.port, path: '/reports', method: 'POST', headers: { 'content-type': 'application/octet-stream', 'content-length': String(4 * 1024 * 1024), 'x-forwarded-for': from } }, (res) => {
        status = res.statusCode ?? 0;
        res.resume();
      });
      r.on('error', () => undefined);
      r.write(Buffer.alloc(64 * 1024, 1));
      open.push(r);
      return () => status;
    };
    const coming = () => readdirSync(dir).filter((n) => n.startsWith('.coming-'));
    const until = async (ok: () => boolean) => {
      for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 25));
      expect(ok()).toBe(true);
    };
    // Thirty at once from one address: two taken, written as they come; the rest refused at once.
    const one = Array.from({ length: 30 }, () => begun('192.0.2.7'));
    await until(() => one.filter((s) => s() === 503).length === 28);
    await until(() => coming().length === 2 && coming().every((n) => statSync(join(dir, n)).size >= 64 * 1024));
    expect(one.filter((s) => s() === null)).toHaveLength(2);
    // Six more networks, one each: eight in all; a ninth refused.
    const others = Array.from({ length: 6 }, (_, i) => begun(`198.51.100.${i + 1}`));
    await until(() => coming().length === 8);
    expect(others.every((s) => s() === null)).toBe(true);
    const ninth = begun('203.0.113.9');
    await until(() => ninth() === 503);
    // Their senders gone: nothing of theirs kept, and a report sent whole after is taken.
    for (const r of open) r.destroy();
    await until(() => coming().length === 0);
    expect(await inbox.list()).toEqual([]);
    expect((await sendReport(url.origin, await report('It froze.'))).id).toEqual(expect.any(String));
  });

  it('keeps no part of a report past its most, and lets the oldest go past the most all may take (0969, S-2)', async () => {
    const dir = join(temp(), 'reports');
    const inbox = new ReportInbox(dir, undefined, { bytesMost: 5000 });
    await inbox.on();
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
