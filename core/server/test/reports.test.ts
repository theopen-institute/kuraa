// A server's reports inbox (0933): off until turned on; reports sent by devices sealed to its key, kept 30 days, opened
// here alone; its web side's `/reports`.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeReport, packReport, sendReport } from '@kuraa-writer/host';
import { ReportInbox } from '../src/reports.js';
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
});
