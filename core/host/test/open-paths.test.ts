// What a hub and a workspace's host answer without the access code (0792 A5): the few paths their lists name, each
// answered by the file it names; everything else asked the code before any route is chosen, paths that used to fall
// past the checks to the page's files included. And no open path made to serve anything outside what it names.
import { afterEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { request, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RENDER_TOOLS_PATH } from '@kuraa-writer/kernel/render-wire';
import { startHost, startHub, type RunningHost, type RunningHub } from './kuraa-host.js';
import { HUB_OPEN, HUB_ROUTES, type HubRoute } from '../src/hub-routes.js';
import { HOST_OPEN } from '../src/http.js';
import { openPathOf, pageFile } from '../src/open-paths.js';
import { renderToolName } from '../src/render-page.js';
import { serveComponentFile, type ComponentClient } from '../src/component-packages.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const dirs: string[] = [];
const running: (RunningHub | RunningHost)[] = [];
afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

/** A built page beside a secret: its index, an asset, a dotfile, and a file outside its folder. */
function page(): string {
  const base = temp('kuraa-open-');
  writeFileSync(join(base, 'secret.js'), 'outside');
  const root = join(base, 'web');
  mkdirSync(join(root, 'assets'), { recursive: true });
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>Kuraa</title>');
  writeFileSync(join(root, 'assets', 'index-abc123.js'), 'console.log(1)');
  writeFileSync(join(root, '.env'), 'TOKEN=1');
  return root;
}

/** A component's client half, its folder beside a secret. */
function component(): ComponentClient {
  const base = temp('kuraa-open-component-');
  writeFileSync(join(base, 'secret.js'), 'outside');
  const dir = join(base, 'client');
  mkdirSync(dir);
  writeFileSync(join(dir, 'client.mjs'), 'export default 1');
  return { id: 'acme.open', version: '1.0.0', dir, module: 'client.mjs' };
}

/** A request sent as written (fetch would take out `..`), with the access code where given. */
function ask(url: string, method: string, path: string, token?: string): Promise<{ status: number; body: string; headers: IncomingMessage['headers'] }> {
  return new Promise((done, fail) => {
    const req = request(url + path, { method, path, headers: token ? { authorization: `Bearer ${token}` } : {} }, (res) => {
      const parts: Buffer[] = [];
      res.on('data', (b: Buffer) => parts.push(b));
      res.on('end', () => done({ status: res.statusCode ?? 0, body: Buffer.concat(parts).toString('utf8'), headers: res.headers }));
    });
    req.on('error', fail);
    req.end();
  });
}

/** A request a route of the table answers: its pattern's groups filled with what each takes. */
function sample(r: HubRoute): [method: string, path: string] {
  const method = r.method === '*' ? 'GET' : r.method;
  if (typeof r.path === 'string') return [method, r.path];
  const fills = ['ab'.repeat(32), '0123456789abcdef', 'notes', 'abcdefgh12', 'resend', 'x', '/x', ''];
  let src = r.path.source.replace(/^\^/, '').replace(/\$$/, '');
  // Each group, innermost first, by the first fill it takes whole.
  for (let m = /\(([^()]*)\)\??/.exec(src); m; m = /\(([^()]*)\)\??/.exec(src)) {
    const group = new RegExp(`^(?:${m[1]})$`);
    const fill = fills.find((f) => group.test(f));
    expect(fill, `a fill for ${m[0]} in ${r.path}`).toBeDefined();
    src = src.slice(0, m.index) + fill! + src.slice(m.index + m[0].length);
  }
  const path = src.replace(/\\\//g, '/');
  expect(r.path.test(path), `${r.path} by ${path}`).toBe(true);
  return [method, path];
}

describe('open paths', () => {
  it('the page’s files are `/` and the files its folder has, never a dotfile, `..`, an escape out, or a path that names none', () => {
    const root = page();
    for (const p of ['/', '/index.html', '/assets/index-abc123.js', '/assets%2Findex-abc123.js']) expect(pageFile(root, p), p).toBe(true);
    for (const p of ['/.env', '/../secret.js', '/%2e%2e/secret.js', '/assets/..%2F..%2Fsecret.js', '/assets/%2E%2E/%2E%2E/secret.js', '/assets\\..\\..\\secret.js', '/assets/', '/some/place', '/hub/api/workspaces', '/api/tree', '/%E0', '/index.html%00']) {
      expect(pageFile(root, p), p).toBe(false);
    }
    // Under the hub's or a host's API, none is the page's, nor looked for: even where the folder had one there.
    for (const f of ['hub/api/workspaces', 'api/tree', 'w/abc/api/tree', 'git/info/refs']) {
      mkdirSync(join(root, f, '..'), { recursive: true });
      writeFileSync(join(root, f), 'not the page');
      expect(pageFile(root, `/${f}`), f).toBe(false);
    }
    expect(pageFile(root, '/hub%2Fapi%2Fworkspaces')).toBe(false);
    // With no page here, the host's own words at `/` alone.
    expect(pageFile(undefined, '/')).toBe(true);
    expect(pageFile(undefined, '/index.html')).toBe(false);
  });

  it('a render tool’s name is one of a renderer’s list, never a path out of it, and an escape that is no UTF-8 is not found, not an error', () => {
    expect(renderToolName('tools.json')).toBe('tools.json');
    expect(renderToolName('fonts/Lib%20Serif.otf')).toBe('fonts/Lib Serif.otf');
    for (const n of ['%E0', '..', '../tools.json', 'fonts/..%2F..%2Fsecret', 'fonts//x.otf', 'fonts/a%5Cb.otf', 'a%00', '', 'fonts/.']) expect(renderToolName(n), n).toBeNull();
  });

  it('a component’s files are its folder’s alone, whatever its path decodes to', async () => {
    const c = component();
    const served = async (path: string) => {
      let status = 0;
      let body = '';
      const res = { writeHead: (s: number) => (status = s), end: (b?: Buffer | string) => (body = String(b ?? '')) } as unknown as ServerResponse;
      await serveComponentFile([c], { url: path, method: 'GET', headers: {} } as IncomingMessage, res);
      return { status, body };
    };
    expect(await served('/components/acme.open/1.0.0/client.mjs')).toEqual({ status: 200, body: 'export default 1' });
    for (const p of ['/components/acme.open/1.0.0/..%2Fsecret.js', '/components/acme.open/1.0.0/%2E%2E/secret.js', '/components/acme.open/1.0.0/a%2F..%2F..%2Fsecret.js', '/components/acme.open/1.0.0/client.mjs%00.js', '/components/acme.open/1.0.0/%E0.js']) {
      const r = await served(p);
      // Not found; or, its `..` taken out as the address is read, no component's file at all (not answered: 0).
      expect([0, 404], p).toContain(r.status);
      expect(r.body, p).not.toContain('outside');
    }
  });

  it('on a hub: those listed answered without the access code, every route of its table and the paths that fell past the checks asked it', async () => {
    const c = component();
    const h = await startHub({ root: temp('kuraa-open-hub-'), staticDir: page(), renderPage: true, hosts: { timings: FAST, clients: [c] } });
    running.push(h);
    // Each open path, without the code: answered by the file it names (or not found), never refused.
    expect(HUB_OPEN.map((o) => o.why.length > 20)).toEqual([true, true, true, true, true]);
    expect((await ask(h.url, 'GET', '/')).body).toContain('<title>Kuraa</title>');
    expect((await ask(h.url, 'GET', '/index.html')).body).toContain('<title>Kuraa</title>');
    expect((await ask(h.url, 'HEAD', '/assets/index-abc123.js')).status).toBe(200);
    expect((await ask(h.url, 'GET', '/components/acme.open/1.0.0/client.mjs')).body).toBe('export default 1');
    expect((await ask(h.url, 'GET', '/components/acme.open/1.0.0/gone.mjs')).status).toBe(404);
    expect((await ask(h.url, 'GET', `${RENDER_TOOLS_PATH}tools.json`)).status).not.toBe(401);
    expect((await ask(h.url, 'GET', `${RENDER_TOOLS_PATH}%E0`)).status).toBe(404);
    expect((await ask(h.url, 'OPTIONS', '/hub/api/workspaces')).status).toBe(204);

    // Every route of the table, without the code: refused before it is chosen.
    for (const r of HUB_ROUTES) {
      const [method, path] = sample(r);
      expect((await ask(h.url, method, path)).status, `${method} ${path}`).toBe(401);
    }
    // What fell past the chain to the page's files before: asked the code now, the page's index never its answer.
    for (const [method, path] of [
      ['GET', '/some/place'], ['POST', '/'], ['PUT', '/index.html'], ['DELETE', '/assets/index-abc123.js'], ['GET', '/hub'], ['GET', '/hub/other'],
      ['POST', `${RENDER_TOOLS_PATH}tools.json`], ['POST', '/components/acme.open/1.0.0/client.mjs'], ['GET', '/api/person'], ['POST', '/api/pair'],
      ['GET', '/api/tree'], ['GET', '/git/info/refs'], ['GET', '/.env'], ['GET', '/../secret.js'], ['GET', '/%2e%2e/secret.js'], ['GET', '/assets/..%2F..%2Fsecret.js'],
      ['GET', `${RENDER_TOOLS_PATH}%2e%2e/api/workspaces`], ['GET', '/downloads/lib/lib.js'],
    ] as const) {
      const r = await ask(h.url, method, path);
      expect(r.status, `${method} ${path}`).toBe(401);
      expect(r.body, `${method} ${path}`).not.toMatch(/outside|TOKEN|<title>/);
    }
    // With the code, a path that names no file is the page, as before.
    expect((await ask(h.url, 'GET', '/some/place', h.token)).body).toContain('<title>Kuraa</title>');
  }, 60_000);

  it('on a hub, any request answered without the access code is one its list names', async () => {
    const h = await startHub({ root: temp('kuraa-open-hub-any-'), staticDir: page(), renderPage: true, hosts: { timings: FAST, clients: [component()] } });
    running.push(h);
    const part = fc.constantFrom('hub', 'api', 'render-tools', 'tools.json', 'components', 'acme.open', '1.0.0', 'client.mjs', 'person', 'pair', 'git', 'assets', 'index.html', 'index-abc123.js', '.env', '..', '%2e%2e', '%2F', '%E0', 'workspaces', 'downloads', 'x', '');
    const method = fc.constantFrom('GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS');
    await fc.assert(fc.asyncProperty(method, fc.array(part, { maxLength: 5 }), async (m, parts) => {
      const path = `/${parts.join('/')}`;
      const r = await ask(h.url, m, path);
      // As the hub reads it (requestUrl): `//x` is no path but a host's name, and `//` no address at all (400).
      const parsed = URL.canParse(path, 'http://localhost') ? new URL(path, 'http://localhost').pathname : null;
      if (parsed === null) return void expect(r.status).toBe(400);
      if (r.status !== 401) expect(openPathOf(HUB_OPEN, m, parsed, { hub: h.hub, own: null as never, req: null as never, res: null as never }), `${m} ${path}: ${r.status}`).toBeDefined();
      expect(r.body).not.toMatch(/outside|TOKEN=/);
    }), { numRuns: 150 });
  }, 60_000);

  it('on a workspace’s host: those listed answered without the access code, its API, git and anything else asked it', async () => {
    const h = await startHost({ dir: temp('kuraa-open-host-'), init: true, timings: FAST, staticDir: page(), clients: [component()] });
    running.push(h);
    expect(HOST_OPEN.length).toBe(4);
    expect((await ask(h.url, 'GET', '/')).body).toContain('<title>Kuraa</title>');
    expect((await ask(h.url, 'GET', '/assets/index-abc123.js')).status).toBe(200);
    expect((await ask(h.url, 'GET', '/components/acme.open/1.0.0/client.mjs')).body).toBe('export default 1');
    expect((await ask(h.url, 'GET', '/downloads/lib/lib.js')).status).toBe(404);
    expect((await ask(h.url, 'OPTIONS', '/api/tree')).status).toBe(204);
    for (const [method, path] of [
      ['GET', '/api/tree'], ['GET', '/api/files?path=a.md'], ['POST', '/api/files'], ['GET', '/git/info/refs?service=git-upload-pack'], ['GET', '/hub/api/workspaces'],
      ['GET', '/some/place'], ['POST', '/'], ['POST', '/downloads/lib/lib.js'], ['POST', '/components/acme.open/1.0.0/client.mjs'], ['GET', '/.env'], ['GET', '/%2e%2e/secret.js'],
    ] as const) {
      const r = await ask(h.url, method, path);
      expect(r.status, `${method} ${path}`).toBe(401);
      expect(r.body, `${method} ${path}`).not.toMatch(/outside|TOKEN|<title>/);
    }
    expect((await ask(h.url, 'GET', '/git/info/refs')).headers['www-authenticate']).toBe('Basic realm="kuraa"');
    // With the code: a hub's API is not here, said so.
    expect((await ask(h.url, 'GET', '/hub/api/workspaces', h.token)).status).toBe(404);
  }, 60_000);
});
