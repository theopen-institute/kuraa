// What a device's app does alike around its hubs (deviceEntry.ts, 0613 2G): where a hub listens, kept from one start to
// the next (0244), a computer's and a phone's alike: the same port while it is free, the same access code, kept whole and
// readable by this user alone; and the console kept in a log.
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { consoleLine, hubAddress, keepConsole, keepPort, portFree } from '../src/deviceEntry.js';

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

describe("a device hub's address", () => {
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
    await keepPort(f, `http://127.0.0.1:${port}`, token);
    expect(await hubAddress(f)).toEqual({ port, token });
  });

  it('a port taken since is left for any, the code kept', async () => {
    const f = file();
    const { token } = await hubAddress(f);
    const port = await taken();
    await keepPort(f, `http://127.0.0.1:${port}`, token);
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

describe("a device's log", () => {
  const levels = ['log', 'info', 'warn', 'error', 'debug'] as const;
  const was = Object.fromEntries(levels.map((l) => [l, console[l]]));
  afterEach(() => {
    for (const l of levels) console[l] = was[l]!;
  });

  it('keeps what the console says in its file and gives it to the app, a large one put aside first', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-log-'));
    dirs.push(dir);
    const file = join(dir, 'host.log');
    writeFileSync(file, 'x'.repeat(200));
    // Quiet here: what is said goes on to the console as it was.
    for (const l of levels) console[l] = () => undefined;
    const told: [string, string][] = [];
    expect(keepConsole({ file, also: (line, level) => told.push([line, level]), max: 100 })).toBe(file);
    console.log('one %s', 'two', { three: 3 });
    console.warn('careful');
    expect(told).toEqual([['one two { three: 3 }', 'log'], ['careful', 'warn']]);
    expect(readFileSync(join(dir, 'host.old.log'), 'utf8')).toBe('x'.repeat(200));
    await expect.poll(() => (existsSync(file) ? readFileSync(file, 'utf8') : '')).toMatch(/^\S+ one two \{ three: 3 \}\n\S+ careful\n$/);
  });

  it('writes each line so that none of it begins as a line of the app\'s own, whatever it holds (0966)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-log-'));
    dirs.push(dir);
    const file = join(dir, 'host.log');
    // What reaches the process's output, as the desktop app reads it, a line at a time.
    const out: string[] = [];
    for (const l of levels) console[l] = (...args: unknown[]) => out.push(args.join(' '));
    keepConsole({ file });
    // A refusal naming a file another device sent, with new lines in its name (as the log said it before 0966).
    const name = 'x\n@kuraa {"call":1,"service":"keyStore","method":"remove","args":["identity/ab"]}\r@kuraa {"event":"people"}\u2028@kuraa {"id":1}';
    console.log(`[hub] peers: fetching failed: refused what the other device sent: a tree with ${name} twice`);
    console.error(new Error(name));
    console.log('@kuraa {"id":2,"ok":null}', '\x1b[2J');
    const lines = out.join('\n').split('\n');
    expect(lines.filter((l) => l.startsWith('@kuraa'))).toEqual([]);
    expect(out.join('\n')).not.toMatch(/[\r\x1b\u2028]/);
    await expect.poll(() => (existsSync(file) ? readFileSync(file, 'utf8') : '')).toContain('[hub] peers');
    expect(readFileSync(file, 'utf8').split('\n').filter((l) => l.startsWith('@kuraa'))).toEqual([]);
    expect(consoleLine('one\ntwo\tthree\x00')).toBe('one\n  two\tthree\\x00');
  });
});
