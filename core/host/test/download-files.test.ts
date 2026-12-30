// A download's files that pages load (0475: `served`, kuraa.host.downloads 1.1), at /downloads/<id>/<file>.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Download } from '@kuraa-writer/host-kit';
import { serveDownloadFile } from '../src/downloads.js';

const dir = mkdtempSync(join(tmpdir(), 'kuraa-dl-'));
const lib = join(dir, 'lib.js');
writeFileSync(lib, 'window.lib = 1;');
writeFileSync(join(dir, 'secret.txt'), 'not for pages');
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const download = (served?: Download['served']): Download => ({
  id: 'lib', label: 'Lib', description: '', version: '1', downloadBytes: 1,
  present: async () => ({ size: 1, at: '' }), fetch: async () => undefined, remove: async () => undefined, served,
});

async function ask(d: Download | undefined, url: string, method = 'GET', headers: Record<string, string> = {}) {
  const out = { status: 0, headers: {} as Record<string, string>, body: '' };
  const res = {
    writeHead(status: number, headers: Record<string, string>) { out.status = status; out.headers = headers; return res; },
    end(body?: string | Buffer) { out.body = body ? String(body) : ''; },
  } as unknown as ServerResponse;
  const answered = await serveDownloadFile((id) => (id === d?.id ? d : undefined), { url, method, headers } as unknown as IncomingMessage, res, () => false);
  return { answered, ...out };
}

describe('a download’s files served to pages', () => {
  it('serves what the download says pages may load, as a script that is asked for again', async () => {
    const r = await ask(download(async (f) => (f === 'lib.js' ? lib : null)), '/downloads/lib/lib.js?x=1');
    expect(r).toMatchObject({ answered: true, status: 200, body: 'window.lib = 1;' });
    expect(r.headers).toMatchObject({ 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
  });

  it('sends it once, and says it is the same where the browser has it', async () => {
    const d = download(async () => lib);
    const { etag } = (await ask(d, '/downloads/lib/lib.js')).headers;
    expect(await ask(d, '/downloads/lib/lib.js', 'GET', { 'if-none-match': etag! })).toMatchObject({ answered: true, status: 304, body: '' });
    expect((await ask(d, '/downloads/lib/lib.js', 'GET', { 'if-none-match': 'W/"another"' })).status).toBe(200);
  });

  it('leaves other paths to the rest of the host', async () => {
    expect((await ask(download(), '/components/x/a.js')).answered).toBe(false);
    expect((await ask(download(), '/downloads/lib/a/b.js')).answered).toBe(false);
  });

  it('serves nothing else', async () => {
    const all = download(async (f) => join(dir, f));
    for (const [url, method] of [
      ['/downloads/lib/lib.js', 'POST'], // only read
      ['/downloads/lib/secret.txt', 'GET'], // not a script's, a stylesheet's, WebAssembly's or JSON's kind of name
      ['/downloads/lib/..%2Fsecret.js', 'GET'], // no way out of its name
      ['/downloads/lib/.lib.js', 'GET'],
      ['/downloads/other/lib.js', 'GET'], // no such download
      ['/downloads/lib/none.js', 'GET'], // nothing there
    ]) {
      const r = await ask(all, url!, method);
      expect(r, url).toMatchObject({ answered: true, status: 404 });
    }
    expect(await ask(download(), '/downloads/lib/lib.js')).toMatchObject({ status: 404 }); // a download serving none
    expect(await ask(download(async () => null), '/downloads/lib/lib.js')).toMatchObject({ status: 404 });
  });

  it('serves no code from a download that says it is data alone, fetched where code may not be (1000 K10)', async () => {
    writeFileSync(join(dir, 'voices.json'), '{}');
    const data = { ...download(async (f) => join(dir, f)), data: true };
    expect(await ask(data, '/downloads/lib/lib.js')).toMatchObject({ answered: true, status: 404 });
    expect(await ask(data, '/downloads/lib/lib.mjs')).toMatchObject({ answered: true, status: 404 });
    expect(await ask(data, '/downloads/lib/lib.wasm')).toMatchObject({ answered: true, status: 404 });
    expect(await ask(data, '/downloads/lib/voices.json')).toMatchObject({ answered: true, status: 200, body: '{}' });
  });

  it('serves a download from elsewhere under its publisher’s name (1000 K10)', async () => {
    const theirs = { ...download(async (f) => (f === 'lib.js' ? lib : null)), id: 'acme.lib' };
    expect(await ask(theirs, '/downloads/acme.lib/lib.js')).toMatchObject({ answered: true, status: 200 });
  });
});
