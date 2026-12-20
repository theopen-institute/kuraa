// Open in Browser's code good once (0976): the desktop app has its hub make it, and the browser is given that, never the
// access code; the page trades it at the hub's one open path that is not a file. Good once and for a minute, a few at
// most, spent by its trade (a try that fails spends none); answered only where the hub answers otherwise (its Host,
// a page it lets read it), and by no hub the device's app does not ask (a server device's, one listening for others).
import { afterEach, describe, expect, it } from 'vitest';
import { request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ONCE_PATH } from '@kuraa-writer/kernel/once';
import { startHub, type RunningHub } from './kuraa-host.js';
import { HUB_OPEN } from '../src/hub-routes.js';
import { OnceCodes, ONCE_LASTS_MS, ONCE_MOST } from '../src/once-codes.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const dirs: string[] = [];
const running: RunningHub[] = [];
afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

/** The trade, as a page asks it: a POST of `{ code }`, with the headers given. */
function trade(url: string, code: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  const sent = JSON.stringify({ code });
  return new Promise((done, fail) => {
    const req = request(url + ONCE_PATH, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(sent), ...headers } }, (res) => {
      const parts: Buffer[] = [];
      res.on('data', (b: Buffer) => parts.push(b));
      res.on('end', () => {
        const text = Buffer.concat(parts).toString('utf8');
        const json = (res.headers['content-type'] ?? '').startsWith('application/json');
        done({ status: res.statusCode ?? 0, body: json ? (JSON.parse(text) as Record<string, unknown>) : { text } });
      });
    });
    req.on('error', fail);
    req.end(sent);
  });
}

describe('codes good once', () => {
  it('are random, good once, and for a minute', () => {
    let now = 1_000_000;
    const codes = new OnceCodes({ now: () => now });
    const a = codes.mint();
    const b = codes.mint();
    // At least 128 bits, each its own.
    expect(Buffer.from(a, 'base64url').length).toBeGreaterThanOrEqual(16);
    expect(a).not.toBe(b);
    expect(codes.take(a)).toBe(true);
    expect(codes.take(a)).toBe(false);
    // Gone a minute after it is made.
    const c = codes.mint();
    now += ONCE_LASTS_MS;
    expect(codes.take(c)).toBe(false);
  });

  it('a try that fails spends no code: a page of another site, which can send one, does not keep Open in Browser from working', () => {
    const codes = new OnceCodes();
    const a = codes.mint();
    const b = codes.mint();
    expect(codes.take(`${a}x`)).toBe(false);
    for (const given of [undefined, null, 1, '', {}, 'x'.repeat(10_000)]) expect(codes.take(given), String(given)).toBe(false);
    expect(codes.size).toBe(2);
    expect(codes.take(a)).toBe(true);
    expect(codes.take(a)).toBe(false);
    expect(codes.take(b)).toBe(true);
    expect(codes.size).toBe(0);
  });

  it('a few at most: the oldest let go of', () => {
    const codes = new OnceCodes();
    const made = Array.from({ length: ONCE_MOST + 1 }, () => codes.mint());
    expect(codes.size).toBe(ONCE_MOST);
    expect(codes.take(made.at(-1))).toBe(true);
    expect(codes.take(made[1])).toBe(true);
    // The first, let go of: a try at it fails, the rest waiting still.
    expect(codes.take(made[0])).toBe(false);
    expect(codes.take(made[2])).toBe(true);
  });
});

describe('the trade, on a hub', () => {
  it('gives the access code for a code the hub made, once; anything else is refused as a request without the code, and spends none', async () => {
    const h = await startHub({ root: temp('kuraa-once-hub-'), hosts: { timings: FAST } });
    running.push(h);
    expect(HUB_OPEN.filter((o) => o.is('POST', ONCE_PATH, { hub: h.hub, own: null as never, req: null as never, res: null as never }))).toHaveLength(1);

    const code = h.hub.onceCode();
    expect(code).not.toBe(h.token);
    expect(await trade(h.url, code)).toEqual({ status: 200, body: { token: h.token } });
    expect(await trade(h.url, code)).toEqual({ status: 401, body: { error: 'Unauthorized' } });

    // A wrong code: refused, the same words; the right one waits still.
    const waiting = h.hub.onceCode();
    expect(await trade(h.url, `${waiting.slice(0, -1)}${waiting.endsWith('A') ? 'B' : 'A'}`)).toEqual({ status: 401, body: { error: 'Unauthorized' } });
    expect((await trade(h.url, waiting)).status).toBe(200);

    // From a page at another origin, which the hub does not let read it: refused, though the code is right, and not
    // spent (such a page can send the request, so it must not be able to spend the code the browser is about to trade).
    const fromElsewhere = h.hub.onceCode();
    expect((await trade(h.url, fromElsewhere, { origin: 'http://127.0.0.1:9' })).status).toBe(401);
    expect((await trade(h.url, fromElsewhere)).status).toBe(200);
    // The page's own origin is the hub's.
    const own = h.hub.onceCode();
    const host = new URL(h.url).host;
    expect(await trade(h.url, own, { origin: `http://${host}` })).toEqual({ status: 200, body: { token: h.token } });

    // At a name that is not this computer's (DNS rebinding): not answered at all, as nothing of the hub's is there.
    expect((await trade(h.url, h.hub.onceCode(), { host: 'evil.example' })).status).toBe(421);

    // Not JSON: refused, as any other failed try.
    const plain = h.hub.onceCode();
    const asText = await new Promise<number>((done, fail) => {
      const req = request(h.url + ONCE_PATH, { method: 'POST', headers: { 'content-type': 'text/plain' } }, (res) => {
        res.resume();
        done(res.statusCode ?? 0);
      });
      req.on('error', fail);
      req.end(JSON.stringify({ code: plain }));
    });
    expect(asText).toBe(401);
    expect((await trade(h.url, plain)).status).toBe(200);
  }, 60_000);

  it('a hub the device’s app does not ask makes none, and answers the trade as any request without the code', async () => {
    const serverDevice = await startHub({ root: temp('kuraa-once-server-device-'), owner: false, hosts: { timings: FAST } });
    running.push(serverDevice);
    expect(serverDevice.hub.once).toBeNull();
    expect(() => serverDevice.hub.onceCode()).toThrow();
    expect((await trade(serverDevice.url, 'anything')).status).toBe(401);
    expect(HUB_OPEN.filter((o) => o.is('POST', ONCE_PATH, { hub: serverDevice.hub, own: null as never, req: null as never, res: null as never }))).toHaveLength(0);
  }, 60_000);
});
