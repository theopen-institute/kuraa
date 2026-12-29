// The page's own files answered from the first (1094), while the hub gets ready; everything else held until it is.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hub, portFree, startHub, type RunningHub } from '../src/index.js';

const token = 'a-token-for-the-page';
const temp = (name: string) => mkdtempSync(join(tmpdir(), name));

/** A hub whose getting ready waits for `go`: where its page is, once it is told. */
function held() {
  let go!: (fails?: Error) => void;
  const gate = new Promise<void>((done, failed) => (go = (fails) => (fails ? failed(fails) : done())));
  const own = Hub.prototype as unknown as { makeReady(): Promise<void> };
  const real = own.makeReady;
  vi.spyOn(own, 'makeReady').mockImplementation(async function (this: unknown) {
    await gate;
    await real.call(this);
  });
  const staticDir = temp('kuraa-page-');
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><head></head><p>the page</p>');
  writeFileSync(join(staticDir, 'app.js'), 'the code');
  let told!: (url: string) => void;
  const page = new Promise<string>((r) => (told = r));
  const starting = startHub({ root: temp('kuraa-hub-'), registry: join(temp('kuraa-reg-'), 'list.json'), token, staticDir, pageServed: (at) => told(at.url) });
  starting.catch(() => undefined);
  return { go, page, starting };
}

/** Whether a promise is still waited for, a moment on. */
const waits = async (p: Promise<unknown>) => (await Promise.race([p.then(() => false, () => false), new Promise((r) => setTimeout(() => r(true), 150))])) === true;

describe('a hub’s page served before the hub is ready', () => {
  let hub: RunningHub | null = null;
  afterEach(async () => {
    vi.restoreAllMocks();
    await hub?.close();
    hub = null;
  });

  it('answers the page’s files at once, and what is asked of the hub once it is ready', async () => {
    const h = held();
    const url = await h.page;
    expect(await (await fetch(`${url}/`)).text()).toContain('the page');
    expect(await (await fetch(`${url}/app.js`)).text()).toBe('the code');
    const list = fetch(`${url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${token}` } });
    const refused = fetch(`${url}/hub/api/workspaces`);
    expect(await waits(list)).toBe(true);
    expect(await waits(refused)).toBe(true);
    h.go();
    hub = await h.starting;
    expect(hub.url).toBe(url);
    expect(((await (await list).json()) as { workspaces: unknown[] }).workspaces).toEqual([]);
    expect((await refused).status).toBe(401);
  });

  it('holds a WebSocket too, and closes one it has nothing for once it is ready', async () => {
    const h = held();
    const url = new URL(await h.page);
    const socket = createConnection(Number(url.port), url.hostname);
    const closed = new Promise<void>((r) => socket.on('error', () => r()).on('close', () => r()));
    socket.write(`GET /w/none/api/rooms HTTP/1.1\r\nHost: ${url.host}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`);
    expect(await waits(closed)).toBe(true);
    h.go();
    hub = await h.starting;
    await closed;
  });

  it('that could not start lets go of its address and of those waiting', async () => {
    const h = held();
    const url = await h.page;
    const list = fetch(`${url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${token}` } });
    list.catch(() => undefined);
    expect(await waits(list)).toBe(true);
    h.go(new Error('no start today'));
    await expect(h.starting).rejects.toThrow('no start today');
    await expect(list).rejects.toThrow();
    expect(await portFree(Number(new URL(url).port))).toBe(true);
  });
});
