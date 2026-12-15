// What a server's web side answers with no session (0792 A5): its list (Web.opens, AUTH_API_OPEN), each answered without
// one; every other path a signed-in person's, asked a session (sent to sign in, or refused) before it is passed on.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AUTH_API_OPEN, Web } from '../src/web.js';

const dirs: string[] = [];
const closing: Web[] = [];
afterEach(async () => {
  for (const w of closing.splice(0)) await w.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function site(server: object = { publishedPage: async () => null }): Promise<{ web: Web; url: string; origin: string }> {
  const staticDir = mkdtempSync(join(tmpdir(), 'kuraa-web-open-'));
  dirs.push(staticDir);
  mkdirSync(join(staticDir, 'assets'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>Kuraa</title>');
  writeFileSync(join(staticDir, 'auth.html'), '<!doctype html><title>Sign in</title>');
  writeFileSync(join(staticDir, 'assets', 'app-1.js'), 'console.log(1)');
  // No one signed in: every session asked for is none, and no server device is ever opened.
  const serverDevices = { onSessionsEnded: () => undefined, onDied: () => undefined, session: async () => null, sessionOf: async () => null, findPasskey: async () => null, open: async () => { throw new Error('opened a server device with no session'); } };
  const web = new Web({ domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir, serverDevices: serverDevices as never, server: server as never, serverKey: 'ab'.repeat(32), name: 'Field server' });
  const { port } = await web.start();
  closing.push(web);
  return { web, url: `http://127.0.0.1:${port}`, origin: 'http://localhost' };
}

describe('a server’s web side with no session', () => {
  it('answers what its list names, each saying why, and asks a session of everything else', async () => {
    const { web, url, origin } = await site();
    expect(web.opens.every((o) => o.why.length > 20)).toBe(true);
    const ask = (method: string, path: string, headers: Record<string, string> = {}) => fetch(url + path, { method, redirect: 'manual', headers: { origin, ...headers } });

    // Listed: answered, without a session.
    expect((await ask('GET', '/robots.txt')).status).toBe(200);
    expect((await ask('GET', '/auth/api/info')).status).toBe(200);
    expect((await ask('POST', '/auth/api/signin')).status).toBe(200);
    expect((await ask('GET', `/p/${'0'.repeat(32)}`)).status).toBe(404);
    expect(((await (await ask('POST', '/auth/api/account/passcode')).json()) as { error: string }).error).toBe('This server keeps no accounts');
    expect(await (await ask('GET', '/auth/invitation')).text()).toContain('<title>Sign in</title>');
    expect((await ask('GET', '/auth/assets/app-1.js')).status).toBe(200);
    expect((await ask('GET', '/assets/app-1.js')).status).toBe(200);

    // Not listed: a page asked for is sent to sign in, anything else refused, nothing passed on.
    const page = await ask('GET', '/', { accept: 'text/html' });
    expect(page.status).toBe(303);
    expect(page.headers.get('location')).toBe('/auth/');
    for (const [method, path] of [
      ['GET', '/'], ['GET', '/index.html'], ['GET', '/hub/api/workspaces'], ['POST', '/hub/api/workspaces'], ['GET', '/w/notes/api/tree'], ['GET', '/components/acme.x/1.0.0/client.mjs'],
      ['GET', '/hub/render-tools/tools.json'], ['GET', '/shared/kuraa__page-kit.js'], ['GET', '/push'], ['GET', '/p/not-an-id'], ['POST', `/p/${'0'.repeat(32)}`],
      ['GET', '/auth/api/me'], ['POST', '/auth/api/passkeys'], ['POST', '/auth/api/signout'], ['GET', '/auth/api/nothing'], ['GET', '/auth/api/signin'],
    ] as const) {
      expect((await ask(method, path)).status, `${method} ${path}`).toBe(401);
    }
    // The sign-in API's open calls are these alone.
    expect([...AUTH_API_OPEN].sort()).toEqual(['GET /info', 'POST /device', 'POST /device/finish', 'POST /signin', 'POST /signin/finish']);
  });
});

describe('a page published, asked for without a session (0831 R3)', () => {
  it('is paced as the other open paths are, by a count of its own: past their number a minute from one address, refused before it is looked for, and signing in from there goes on', async () => {
    let asked = 0;
    const { url, origin } = await site({ publishedPage: async () => (asked++, null) });
    const page = `${url}/p/${'0'.repeat(32)}`;
    for (let i = 0; i < 60; i++) expect((await fetch(page)).status).toBe(404);
    const refused = await fetch(page);
    expect(refused.status).toBe(429);
    expect(refused.headers.get('retry-after')).toBe('60');
    expect(await refused.text()).toContain('Too many pages');
    expect(asked).toBe(60);
    // Signing in from the same address is not refused for the pages read.
    expect((await fetch(`${url}/auth/api/signin`, { method: 'POST', headers: { origin } })).status).toBe(200);
  });
});
