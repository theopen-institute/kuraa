// The HTTP helpers the host and the hub share.
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BODY_MAX, dispatch, localUrl, readBody, sameToken, send, type Route } from '../src/http-core.js';
import { HttpError, NotAllowed } from '../src/base/errors.js';
import { keptForGood, RENDER_PAGE_CSP, StaticFiles } from '../src/static-files.js';

describe('sameToken', () => {
  it('matches only the same token', () => {
    expect(sameToken('abc', 'abc')).toBe(true);
    expect(sameToken('abd', 'abc')).toBe(false);
    expect(sameToken('abcd', 'abc')).toBe(false);
    expect(sameToken('', 'abc')).toBe(false);
    expect(sameToken(null, 'abc')).toBe(false);
    expect(sameToken(undefined, 'abc')).toBe(false);
    // Nothing matches an empty token: git with no password (kuraa:) and a room with no code send one.
    expect(sameToken('', '')).toBe(false);
  });
});

describe('localUrl', () => {
  it('reaches an address from this computer', () => {
    expect(localUrl({ address: '127.0.0.1', port: 4321, family: 'IPv4' })).toBe('http://127.0.0.1:4321');
    expect(localUrl({ address: '0.0.0.0', port: 80, family: 'IPv4' })).toBe('http://127.0.0.1:80');
    expect(localUrl({ address: '::1', port: 9, family: 'IPv6' })).toBe('http://[::1]:9');
  });
});

describe('StaticFiles', () => {
  it('answers a path that does not decode with 400, not an error', () => {
    let status = 0;
    const res = { writeHead: (s: number) => (status = s), end: () => undefined, setHeader: () => undefined, hasHeader: () => false } as unknown as ServerResponse;
    expect(new StaticFiles('/nonexistent').serve({ url: '/%E0%A4%A', headers: {} } as IncomingMessage, res)).toBe(true);
    expect(status).toBe(400);
  });

  // The built web client, served by sirv: its files, index.html for a page's path, nothing outside its folder.
  let server: Server | null = null;
  afterEach(() => server?.close());
  async function serving(root: string): Promise<(path: string, headers?: Record<string, string>) => Promise<Response>> {
    const page = new StaticFiles(root);
    server = createServer((req, res) => void page.serve(req, res));
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
    const url = localUrl(server.address() as AddressInfo);
    // Raw, so the path is sent as written (fetch would take out `..`).
    return (path, headers = {}) => new Promise((resolveAnswer, reject) => {
      const req = request(`${url}${path}`, { path, headers }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolveAnswer(new Response(res.statusCode === 304 ? null : Buffer.concat(chunks), { status: res.statusCode, headers: res.headers as Record<string, string> })));
      });
      req.on('error', reject);
      req.end();
    });
  }
  function webClient(): string {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-static-'));
    writeFileSync(join(base, 'secret.txt'), 'outside');
    const root = join(base, 'web');
    mkdirSync(join(root, 'assets'), { recursive: true });
    writeFileSync(join(root, 'index.html'), '<!doctype html><title>Kuraa</title>');
    writeFileSync(join(root, 'assets', 'index-abc123.js'), 'console.log(1)');
    writeFileSync(join(root, '.env'), 'TOKEN=1');
    return root;
  }

  it('serves the client’s files, its pages as index.html, and hashed assets for good', async () => {
    const get = await serving(webClient());
    const page = await get('/w/abc/');
    expect(page.status).toBe(200);
    expect(page.headers.get('content-type')).toMatch(/^text\/html/);
    expect(page.headers.get('cache-control')).toBe('no-cache');
    expect(await page.text()).toContain('<title>Kuraa</title>');
    const js = await get('/assets/index-abc123.js');
    expect(js.status).toBe(200);
    expect(js.headers.get('content-type')).toBe('text/javascript');
    expect(js.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    // A file that is not there is not a page.
    expect((await get('/assets/gone-123.js')).status).toBe(404);
  });

  // 0972 (security audit of 2026-12-20, CP-3): a page of another port on the same site could frame the app, logged in.
  it('says no page of it is to be framed, keeping a policy already given', async () => {
    const root = webClient();
    writeFileSync(join(root, 'render.html'), '<!doctype html><title>Render</title>');
    const get = await serving(root);
    for (const path of ['/', '/w/abc/', '/index.html', '/assets/index-abc123.js']) {
      const answer = await get(path);
      expect(answer.headers.get('x-frame-options'), path).toBe('DENY');
      // Not as a policy of frame-ancestors, which WebKit hands on to the page's own blob: frames and refuses them by.
      expect(answer.headers.get('content-security-policy'), path).toBeNull();
    }
    expect((await get('/render.html')).headers.get('content-security-policy')).toBe(RENDER_PAGE_CSP);
    // The page told whose it is (a hub's, 0402), and a policy of its own already set (a server's sign-in page): kept.
    const page = new StaticFiles(root);
    server?.close();
    server = createServer((req, res) => {
      if (req.url === '/signin') res.setHeader('content-security-policy', "default-src 'self'; frame-ancestors 'none'");
      void page.serve(req, res, '<meta name="kuraa-person" content="ab12" />');
    });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
    const url = localUrl(server.address() as AddressInfo);
    const headed = await fetch(`${url}/`);
    expect(await headed.text()).toContain('kuraa-person');
    expect(headed.headers.get('x-frame-options')).toBe('DENY');
    expect(headed.headers.get('content-security-policy')).toBeNull();
    expect((await fetch(`${url}/signin`)).headers.get('content-security-policy')).toBe("default-src 'self'; frame-ancestors 'none'");
  });

  // 0911: to a browser elsewhere (a proxy on this computer saying so), compressed; to one on this computer, as it is.
  it('compresses its scripts for a browser elsewhere, once, and keeps the content-named ones for good', async () => {
    const root = webClient();
    const script = `export const words = ${JSON.stringify('a writer writes '.repeat(400))};\n`;
    writeFileSync(join(root, 'assets', 'main-abc.js'), script);
    mkdirSync(join(root, 'shared'));
    writeFileSync(join(root, 'shared', 'vue.js'), script);
    const get = await serving(root);
    const elsewhere = { 'x-forwarded-for': '203.0.113.9', 'accept-encoding': 'gzip, deflate, br' };

    const br = await get('/assets/main-abc.js', elsewhere);
    expect(br.headers.get('content-encoding')).toBe('br');
    expect(br.headers.get('vary')).toBe('accept-encoding');
    expect(br.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    const body = Buffer.from(await br.arrayBuffer());
    expect(body.length).toBeLessThan(script.length / 4);
    expect(brotliDecompressSync(body).toString()).toBe(script);
    // Asked again with its tag: not sent again.
    expect((await get('/assets/main-abc.js', { ...elsewhere, 'if-none-match': br.headers.get('etag')! })).status).toBe(304);

    const gz = await get('/assets/main-abc.js', { 'x-forwarded-for': '203.0.113.9', 'accept-encoding': 'gzip' });
    expect(gz.headers.get('content-encoding')).toBe('gzip');
    expect(gunzipSync(Buffer.from(await gz.arrayBuffer())).toString()).toBe(script);

    // A shared module asked for by its hash: for good; by its name alone, asked again.
    expect((await get('/shared/vue.js?v=1a2b3c', elsewhere)).headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect((await get('/shared/vue.js', elsewhere)).headers.get('cache-control')).toBe('no-cache');

    // From a browser on this computer (the desktop app's page): as it is.
    const here = await get('/assets/main-abc.js', { 'accept-encoding': 'gzip, br' });
    expect(here.headers.get('content-encoding')).toBeNull();
    expect(await here.text()).toBe(script);
    // And kept for good there too when named by its content (0966), asked again when not.
    expect((await get('/shared/vue.js?v=1a2b3c', { 'accept-encoding': 'gzip, br' })).headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect((await get('/shared/vue.js')).headers.get('cache-control')).toBe('no-cache');
    expect((await get('/index.html')).headers.get('cache-control')).toBe('no-cache');
    // Nor a dotfile, compressed or not.
    expect(await (await get('/.env', elsewhere)).text()).not.toMatch(/TOKEN/);
  });

  it('keeps for good only what is named by its content', () => {
    expect(keptForGood('/assets/main-abc.js', '')).toBe(true);
    expect(keptForGood('/shared/vue.js', '?v=d2360d8fcf7c')).toBe(true);
    expect(keptForGood('/shared/chunk-BJ_vX_KD.js', '')).toBe(true);
    expect(keptForGood('/shared/vue.js', '')).toBe(false);
    expect(keptForGood('/index.html', '?v=1')).toBe(false);
  });

  it('serves nothing outside its folder, nor a dotfile in it', async () => {
    const get = await serving(webClient());
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/assets/..%2f..%2fsecret.txt', '/.env']) {
      const r = await get(path);
      expect(await r.text(), path).not.toMatch(/outside|TOKEN/);
    }
  });

  it('takes up the client built again while it runs', async () => {
    const root = webClient();
    const get = await serving(root);
    expect((await get('/assets/index-abc123.js')).status).toBe(200);
    writeFileSync(join(root, 'assets', 'index-def456.js'), 'console.log(2)');
    writeFileSync(join(root, 'index.html'), '<!doctype html><title>Kuraa again</title>');
    utimesSync(join(root, 'index.html'), new Date(), new Date(Date.now() + 5000));
    expect((await get('/assets/index-def456.js')).status).toBe(200);
  });
});

describe('dispatch', () => {
  // One table, answered as every table is (0831 R4): its route found and run, what it threw answered by its kind.
  let server: Server | null = null;
  afterEach(() => server?.close());
  async function table(routes: Route<string, 'closed' | 'open'>[], o: { none?: string; check?: (gate: 'closed' | 'open') => void; error?: (err: unknown, c: { res: ServerResponse }) => void } = {}): Promise<{ url: string; logged: string[]; passed: string[] }> {
    const logged: string[] = [];
    const passed: string[] = [];
    server = createServer((req, res) => void (async () => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (!(await dispatch(routes, { host: 'the host', req, res, url, q: url.searchParams }, { log: (m) => logged.push(m), ...o }))) {
        passed.push(url.pathname);
        res.writeHead(418).end();
      }
    })());
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
    return { url: localUrl(server.address() as AddressInfo), logged, passed };
  }
  const routes: Route<string>[] = [
    { method: 'GET', path: '/api/here', handle: ({ host, res }) => void res.writeHead(200).end(host) },
    { method: 'GET', path: /^\/api\/items\/([a-z]+)$/, handle: ({ res, params }) => void res.writeHead(200).end(params[0]) },
    { method: 'POST', path: '/api/refused', handle: () => { throw new HttpError(409, 'Not now'); } },
    { method: 'POST', path: '/api/policy', handle: () => { throw new NotAllowed('Not yours'); } },
    { method: 'POST', path: '/api/broken', handle: () => { throw new Error('went wrong'); } },
  ];

  it('runs the route a request names, its groups given', async () => {
    const t = await table(routes);
    expect(await (await fetch(`${t.url}/api/here`)).text()).toBe('the host');
    expect(await (await fetch(`${t.url}/api/items/abc`)).text()).toBe('abc');
  });

  it('answers what a route throws by its kind, logging only what went wrong', async () => {
    const t = await table(routes);
    const r1 = await fetch(`${t.url}/api/refused`, { method: 'POST' });
    expect([r1.status, await r1.json()]).toEqual([409, { error: 'Not now' }]);
    expect((await fetch(`${t.url}/api/policy`, { method: 'POST' })).status).toBe(403);
    expect(t.logged).toEqual([]);
    const r3 = await fetch(`${t.url}/api/broken`, { method: 'POST' });
    expect([r3.status, await r3.json()]).toEqual([500, { error: 'went wrong' }]);
    expect(t.logged).toHaveLength(1);
    expect(t.logged[0]).toMatch(/^error: Error: went wrong/);
  });

  it('leaves what a route throws to the table that answers its own refusals', async () => {
    const t = await table(routes, { none: 'No route here', error: (err, { res }) => void res.writeHead(422).end(`said: ${(err as Error).message}`) });
    const r = await fetch(`${t.url}/api/broken`, { method: 'POST' });
    expect([r.status, await r.text()]).toEqual([422, 'said: went wrong']);
    // A request no route takes, too, and nothing logged: the table says what it logs.
    expect(await (await fetch(`${t.url}/api/elsewhere`)).text()).toBe('said: No route here');
    expect(t.logged).toEqual([]);
  });

  it('answers a request no route takes with its words, or leaves it to the caller', async () => {
    const said = await table(routes, { none: 'No route here' });
    const r = await fetch(`${said.url}/api/elsewhere`);
    expect([r.status, await r.json()]).toEqual([404, { error: 'No route here' }]);
    // The same path by another method is no route either.
    expect((await fetch(`${said.url}/api/here`, { method: 'POST' })).status).toBe(404);
    server!.close();
    const left = await table(routes);
    expect((await fetch(`${left.url}/api/elsewhere`)).status).toBe(418);
    expect(left.passed).toEqual(['/api/elsewhere']);
  });
});

describe('dispatch, gated', () => {
  let server: Server | null = null;
  afterEach(() => server?.close());
  const ran: string[] = [];
  const routes: Route<null, 'closed' | 'open'>[] = [
    { method: 'POST', path: '/api/gated', gate: 'closed', handle: ({ res }) => void (ran.push('gated'), res.writeHead(200).end()) },
    { method: 'GET', path: '/api/open', gate: 'open', handle: ({ res }) => void (ran.push('open'), res.writeHead(200).end()) },
    { method: '*', path: /^\/api\/rest(\/.*)?$/, handle: ({ req, res }) => void res.writeHead(404).end(`no ${req.method}`) },
  ];
  async function serve(check?: (gate: 'closed' | 'open') => void): Promise<string> {
    server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      void dispatch(routes, { host: null, req, res, url, q: url.searchParams }, { log: () => undefined, none: 'none', ...(check ? { check } : {}) });
    });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
    return localUrl(server.address() as AddressInfo);
  }

  it('checks a route’s gate before it runs, and refuses one no table checks', async () => {
    ran.length = 0;
    const url = await serve((gate) => {
      if (gate === 'closed') throw new HttpError(403, 'Closed');
    });
    const r = await fetch(`${url}/api/gated`, { method: 'POST' });
    expect([r.status, await r.json()]).toEqual([403, { error: 'Closed' }]);
    expect((await fetch(`${url}/api/open`)).status).toBe(200);
    expect(ran).toEqual(['open']);
    server!.close();
    const unchecked = await serve();
    expect((await fetch(`${unchecked}/api/open`)).status).toBe(500);
    expect(ran).toEqual(['open']);
  });

  it('takes any method where a route says `*`', async () => {
    const url = await serve(() => undefined);
    for (const method of ['GET', 'PUT', 'DELETE']) expect(await (await fetch(`${url}/api/rest/x`, { method })).text()).toBe(`no ${method}`);
  });
});

describe('dispatch, a body’s limit', () => {
  // Each route takes at most what it says (0831 R4), BODY_MAX unless it says more: more is refused (413).
  let server: Server | null = null;
  afterEach(() => server?.close());
  const routes: Route<null>[] = [
    { method: 'POST', path: '/api/small', body: { max: 64 }, handle: async ({ req, res }) => send(res, 200, await readBody(req)) },
    { method: 'POST', path: '/api/plain', handle: async ({ req, res }) => send(res, 200, await readBody(req)) },
  ];
  async function serve(): Promise<string> {
    server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      void dispatch(routes, { host: null, req, res, url, q: url.searchParams }, { log: () => undefined, none: 'none' });
    });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
    return localUrl(server.address() as AddressInfo);
  }
  const json = { 'content-type': 'application/json' };
  const sized = (n: number) => JSON.stringify({ t: 'x'.repeat(n - 8) });

  it('takes a body up to its route’s limit, and refuses more, said or streamed', async () => {
    const url = await serve();
    expect((await fetch(`${url}/api/small`, { method: 'POST', headers: json, body: sized(64) })).status).toBe(200);
    const over = await fetch(`${url}/api/small`, { method: 'POST', headers: json, body: sized(65) });
    expect([over.status, await over.json()]).toEqual([413, { error: 'Request too large' }]);
    // Sent with no length said: refused as it comes.
    const streamed = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(sized(65))); c.close(); } });
    expect((await fetch(`${url}/api/small`, { method: 'POST', headers: json, body: streamed, duplex: 'half' } as RequestInit)).status).toBe(413);
  });

  it('takes BODY_MAX where a route says nothing', async () => {
    const url = await serve();
    expect((await fetch(`${url}/api/plain`, { method: 'POST', headers: json, body: sized(BODY_MAX) })).status).toBe(200);
    expect((await fetch(`${url}/api/plain`, { method: 'POST', headers: json, body: sized(BODY_MAX + 1) })).status).toBe(413);
  });
});
