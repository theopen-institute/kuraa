// The server's proxy to a server device's hub (Web's `pass`), on its own: a server device's hub stood in for by a server of the test's
// own. As the hub's own proxy (core/host/test/hub.test.ts), a browser gone stops what the server device was doing for it, and
// a server device's answer cut off cuts off the browser's (the review of 3 December 2026, §5).
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { ServerDeviceWaits } from '../src/serverDeviceVault.js';
import { Web } from '../src/web.js';
import type { ServerDeviceEntry } from '../src/serverDevices.js';

const servers: Server[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    s.close();
  }
});

const listen = async (s: Server) => {
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(s.address() as { port: number }).port}`;
};

const SERVER_DEVICE: ServerDeviceEntry = { id: 'serverDevice', person: 'p', name: 'Ada', kind: 'vouched', created: 0 };

/** The server's front, passing every request to a server device whose hub answers as `answer` does; `closed` once the hub's answer closes. */
async function front(answer: (req: IncomingMessage, res: ServerResponse) => void): Promise<{ url: string; closed: Promise<void> }> {
  let closedNow!: () => void;
  const closed = new Promise<void>((r) => (closedNow = r));
  const hub = await listen(
    createServer((req, res) => {
      res.on('close', closedNow);
      answer(req, res);
    }),
  );
  const serverDevices = { open: async () => ({ url: hub, token: 't' }), touch: () => undefined, onSessionsEnded: () => undefined, onDied: () => undefined };
  // A Web of its own, made as the server makes one (its proxy, http-proxy-3 since 0497, and what answers for it are
  // made with it), given only what passing a request needs; never started.
  const web = new Web({ serverDevices, name: 'server' } as unknown as ConstructorParameters<typeof Web>[0]) as unknown as { pass(...a: unknown[]): Promise<void> };
  const url = await listen(createServer((req, res) => void web.pass(req, res, SERVER_DEVICE, new URL(req.url!, 'http://x'), false)));
  return { url, closed };
}

const inTime = (p: Promise<void>, what: string) => Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error(what)), 3000))]);

describe('the server passing requests to a server device', () => {
  it('passes on a browser gone: what the server device was answering stops with it', async () => {
    const { url, closed } = await front((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.write('first part');
    });
    const req = request(`${url}/w/x/slow`, (res) => res.once('data', () => req.destroy()));
    req.on('error', () => undefined);
    req.end();
    await inTime(closed, 'the server device never heard the browser had gone');
  });

  it('passes on a browser gone while it sends: the server device stops reading', async () => {
    const { url, closed } = await front((req) => void req.resume());
    const req = request(`${url}/w/x/upload`, { method: 'POST', headers: { 'content-length': '1000000' } });
    req.on('error', () => undefined);
    req.write('a'.repeat(1000));
    setTimeout(() => req.destroy(), 200);
    await inTime(closed, 'the server device never heard the browser had gone');
  });

  it('cuts off the browser where the server device’s answer is cut off, rather than leave it waiting for the rest', async () => {
    const { url } = await front((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain', 'content-length': '1000' });
      res.write('only some', () => setTimeout(() => res.destroy(), 50));
    });
    const outcome = await new Promise<string>((done) => {
      const req = request(`${url}/w/x/cut`, (res) => {
        res.on('data', () => undefined);
        res.on('end', () => done('ended'));
        res.on('aborted', () => done('cut off'));
        res.on('error', () => done('cut off'));
      });
      req.on('error', () => done('cut off'));
      req.end();
      setTimeout(() => done('left waiting'), 3000);
    });
    expect(outcome).toBe('cut off');
  });

  it('answers while a server device waits for its turn: a page loaded, one that asks again; anything else, why (1000 B5)', async () => {
    const serverDevices = { open: async () => { throw new ServerDeviceWaits(); }, touch: () => undefined, onSessionsEnded: () => undefined, onDied: () => undefined };
    const web = new Web({ serverDevices, name: 'server' } as unknown as ConstructorParameters<typeof Web>[0]) as unknown as { pass(...a: unknown[]): Promise<void> };
    const url = await listen(createServer((req, res) => void web.pass(req, res, SERVER_DEVICE, new URL(req.url!, 'http://x'), false)));
    const page = await fetch(url, { headers: { accept: 'text/html' } });
    expect(page.status).toBe(503);
    expect(page.headers.get('refresh')).toBe('5');
    // A sandboxed page would not load itself again.
    expect(page.headers.get('content-security-policy')).not.toContain('sandbox');
    expect(await page.text()).toContain('Waiting for your turn');
    const asked = await fetch(`${url}/hub/api/workspaces`);
    expect(asked.status).toBe(503);
    expect(asked.headers.get('retry-after')).toBe('5');
    expect(await asked.json()).toEqual({ error: expect.stringContaining('Yours opens in its turn') });
  });
});
