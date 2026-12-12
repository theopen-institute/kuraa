// The server's proxy to a seat's hub (Web's `pass`), on its own: a seat's hub stood in for by a server of the test's
// own. As the hub's own proxy (packages/host/test/hub.test.ts), a browser gone stops what the seat was doing for it, and
// a seat's answer cut off cuts off the browser's (the review of 3 December 2026, §5).
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { Web } from '../src/web.js';
import type { SeatEntry } from '../src/seats.js';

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

const SEAT: SeatEntry = { id: 'seat', person: 'p', name: 'Ada', kind: 'vouched', created: 0 };

/** The server's front, passing every request to a seat whose hub answers as `answer` does; `closed` once the hub's answer closes. */
async function front(answer: (req: IncomingMessage, res: ServerResponse) => void): Promise<{ url: string; closed: Promise<void> }> {
  let closedNow!: () => void;
  const closed = new Promise<void>((r) => (closedNow = r));
  const hub = await listen(
    createServer((req, res) => {
      res.on('close', closedNow);
      answer(req, res);
    }),
  );
  const seats = { open: async () => ({ url: hub, token: 't' }), touch: () => undefined, onSessionsEnded: () => undefined };
  // A Web of its own, made as the server makes one (its proxy, http-proxy-3 since 0497, and what answers for it are
  // made with it), given only what passing a request needs; never started.
  const web = new Web({ seats, name: 'server' } as unknown as ConstructorParameters<typeof Web>[0]) as unknown as { pass(...a: unknown[]): Promise<void> };
  const url = await listen(createServer((req, res) => void web.pass(req, res, SEAT, new URL(req.url!, 'http://x'), false)));
  return { url, closed };
}

const inTime = (p: Promise<void>, what: string) => Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error(what)), 3000))]);

describe('the server passing requests to a seat', () => {
  it('passes on a browser gone: what the seat was answering stops with it', async () => {
    const { url, closed } = await front((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.write('first part');
    });
    const req = request(`${url}/w/x/slow`, (res) => res.once('data', () => req.destroy()));
    req.on('error', () => undefined);
    req.end();
    await inTime(closed, 'the seat never heard the browser had gone');
  });

  it('passes on a browser gone while it sends: the seat stops reading', async () => {
    const { url, closed } = await front((req) => void req.resume());
    const req = request(`${url}/w/x/upload`, { method: 'POST', headers: { 'content-length': '1000000' } });
    req.on('error', () => undefined);
    req.write('a'.repeat(1000));
    setTimeout(() => req.destroy(), 200);
    await inTime(closed, 'the seat never heard the browser had gone');
  });

  it('cuts off the browser where the seat’s answer is cut off, rather than leave it waiting for the rest', async () => {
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
});
