// Where the desktop app's hub listens, kept from one start to the next (address.ts, decision 0244): the same port
// while it is free, the same access code, kept readable by this user alone.
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { hubAddress, keepPort, portFree } from '../src/address.js';

const dirs: string[] = [];
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await new Promise((done) => s.close(done));
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function file(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-address-'));
  dirs.push(dir);
  return join(dir, 'hub-address.json');
}

/** A port something listens on, held until the test ends. */
async function taken(): Promise<number> {
  const s = createServer();
  servers.push(s);
  await new Promise<void>((done) => s.listen(0, '127.0.0.1', done));
  return (s.address() as { port: number }).port;
}

/** A port nothing listens on (taken, then let go). */
async function free(): Promise<number> {
  const s = createServer();
  await new Promise<void>((done) => s.listen(0, '127.0.0.1', done));
  const { port } = s.address() as { port: number };
  await new Promise((done) => s.close(done));
  return port;
}

describe("the desktop hub's address", () => {
  it('the first time: any port, and a code made and kept for this user alone', async () => {
    const f = file();
    const first = await hubAddress(f);
    expect(first.port).toBe(0);
    expect(first.token.length).toBeGreaterThanOrEqual(16);
    expect(JSON.parse(readFileSync(f, 'utf8'))).toEqual({ token: first.token });
    if (process.platform !== 'win32') expect(statSync(f).mode & 0o777).toBe(0o600);
    // The same code next time.
    expect((await hubAddress(f)).token).toBe(first.token);
  });

  it('the port it listened on is kept, and used again while it is free', async () => {
    const f = file();
    const { token } = await hubAddress(f);
    const port = await free();
    keepPort(f, `http://127.0.0.1:${port}`, token);
    expect(await hubAddress(f)).toEqual({ port, token });
  });

  it('a port taken since is left for any, the code kept', async () => {
    const f = file();
    const { token } = await hubAddress(f);
    const port = await taken();
    keepPort(f, `http://127.0.0.1:${port}`, token);
    expect(await portFree(port, '127.0.0.1')).toBe(false);
    expect(await hubAddress(f)).toEqual({ port: 0, token });
  });

  it('what is not a port or a code is passed over: a new code made, any port', async () => {
    const f = file();
    writeFileSync(f, JSON.stringify({ port: 'eighty', token: 'short' }));
    const got = await hubAddress(f);
    expect(got.port).toBe(0);
    expect(got.token).not.toBe('short');
    writeFileSync(f, 'not JSON');
    expect((await hubAddress(f)).port).toBe(0);
  });
});
