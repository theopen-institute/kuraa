// A server's reports inbox (0936), a component of the server's since 1001 §5 (components/server-reports): it takes none
// until whoever runs the server has it take them (its option `takes`); reports sent by devices sealed to its key, kept,
// opened here alone; its web side's `/reports`, at most so many coming at once, each written as it comes.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { request, type ClientRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import { makeReport, openReport, packReport, sendReport, unpackReport } from '@kuraa-writer/host';
import { ReportInbox } from '@kuraa-writer/server-reports/inbox';
import { Web } from '../src/web.js';
import { ServerParts, serverPartFolder } from '../src/serverParts.js';
import { serverComponentsOf } from '../src/index.js';

const dirs: string[] = [];
const closing: { close(): Promise<void> }[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-inbox-'));
  dirs.push(d);
  return d;
};
afterEach(async () => {
  for (const w of closing.splice(0).reverse()) await w.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A web side with the reports inbox on, its options as `options` says now: where it is, and the inbox's store. */
async function site(options: FeatureSettings): Promise<{ url: string; inbox: ReportInbox }> {
  const data = temp();
  const parts = new ServerParts({ data, address: null, on: {}, kept: () => ({ 'server-reports': options }) });
  await parts.open(serverComponentsOf().filter((c) => c.feature.id === 'server-reports'));
  closing.push(parts);
  const staticDir = temp();
  mkdirSync(join(staticDir, 'assets'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>Kuraa</title>');
  writeFileSync(join(staticDir, 'auth.html'), '<!doctype html><title>Sign in</title>');
  const serverDevices = { onSessionsEnded: () => undefined, onDied: () => undefined, session: async () => null, sessionOf: async () => null, findPasskey: async () => null };
  const web = new Web({ domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir, serverDevices: serverDevices as never, server: { publishedPage: async () => null } as never, serverKey: 'ab'.repeat(32), name: 'Field server', parts });
  const { port } = await web.start();
  closing.push(web);
  return { url: `http://127.0.0.1:${port}`, inbox: new ReportInbox(serverPartFolder(data, 'server-reports')) };
}

const report = async (what: string) => packReport(await makeReport([], { why: 'asked', what, console: [], device: { name: 'Laptop', release: null, platform: 'darwin arm64', system: '' }, workspaces: [] }));

/** A report kept, opened as `kuraa server reports <id>` opens it: with the inbox's seed. */
async function opened(inbox: ReportInbox, id: string) {
  const [seed, sealed] = await Promise.all([inbox.seed(), inbox.sealed(id)]);
  const packed = seed && sealed ? openReport(seed, sealed) : null;
  return packed ? unpackReport(packed) : null;
}

describe('a server’s reports inbox', () => {
  it('takes none until turned on, then keeps them sealed, opened here; off, takes no more', async () => {
    const options: FeatureSettings = {};
    const { url, inbox } = await site(options);
    expect((await fetch(`${url}/reports/key`)).status).toBe(404);
    await expect(sendReport(url, await report('nothing'))).rejects.toThrow('takes no reports');

    // Taken (its option, as the app or `kuraa server reports on` sets it): read as it works.
    options.takes = true;
    const { key } = (await (await fetch(`${url}/reports/key`)).json()) as { key: string };
    expect(key).toBe(await inbox.key());
    const { id } = await sendReport(url, await report('It froze.'));
    expect((await inbox.list()).map((r) => r.id)).toEqual([id]);
    expect((await opened(inbox, id))?.what).toBe('It froze.');
    // Not a report: refused, nothing kept.
    expect((await fetch(`${url}/reports`, { method: 'POST', body: 'hello', headers: { 'content-type': 'application/octet-stream' } })).status).toBe(400);
    expect(await inbox.list()).toHaveLength(1);
    // Too large: refused before it is read.
    expect((await fetch(`${url}/reports`, { method: 'POST', body: new Uint8Array(17 * 1024 * 1024) })).status).toBe(413);

    options.takes = false;
    expect((await fetch(`${url}/reports/key`)).status).toBe(404);
    expect((await opened(inbox, id))?.what).toBe('It froze.');
  });

  it('takes at most two reports at once from one network and eight in all, each written to the disk as it comes, never held (0969, S-2)', async () => {
    const at = await site({ takes: true });
    const { inbox } = at;
    const dir = inbox.dir;
    const url = new URL(at.url);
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
});
