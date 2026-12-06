// Your servers, a server's side (0442): paired by the words `server pair` shows, the server takes an invite link for a
// server handed to it over the DHT with the pairing, and joins by it, with nothing typed on it; a wrong secret, a
// pairing ended, or a link not for a server is refused; the pairing is kept across a restart, by its hash alone.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pairingWords, personKeys, serverAdds, startHost, type RunningHost } from '@kuraa-writer/host';
import { listServer, pairedServer, pairServer, startServer, unpairServer, type RunningServer } from '../src/index.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
let testnet: Testnet;
const dirs: string[] = [];
const running: { close(): Promise<void> }[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const r of running.splice(0).reverse()) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-paired-${name}-`));
  dirs.push(d);
  return d;
};

async function until<T>(cond: () => T | Promise<T>, ms = 30_000, what = 'condition'): Promise<NonNullable<T>> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    const v = await cond();
    if (v) return v as NonNullable<T>;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const timings = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 };
const bootstrap = () => testnet.bootstrap as never;

async function owner(): Promise<RunningHost> {
  const person = await (await personKeys()).createPerson('Ada', join(tmp('person'), 'person.json'));
  const dir = tmp('ada');
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Initial');
  const h = await startHost({ dir, invites: {}, managePerson: true, timings, peers: { bootstrap: bootstrap(), signing: crypto.keyPair(), person } });
  running.push(h);
  await h.host.peersForInvites();
  return h;
}

async function server(data = tmp('data')): Promise<RunningServer> {
  const s = await startServer({ data, port: 0, peerPort: 0, dhtPort: 0, bootstrap: bootstrap() });
  running.push(s);
  return s;
}

/** The server paired, as the app pairs it: the words typed, the line they carry read. */
async function paired(s: RunningServer) {
  const { readServerLine } = await serverAdds();
  const { redeemPairing } = await pairingWords();
  const offer = await pairServer(s.data);
  const got = await redeemPairing(offer.code, { bootstrap: bootstrap(), ms: 20_000 });
  expect(got.kind).toBe('server');
  expect(await offer.until).toBe('paired');
  const line = readServerLine(got.line);
  expect(line).not.toBeNull();
  return line!;
}

describe('your servers, a server’s side (0442)', () => {
  it('paired by words, takes a link for a server handed over the DHT and joins by it; refuses a wrong secret or a pairing ended', async () => {
    const { askServer } = await serverAdds();
    const s = await server();
    const line = await paired(s);
    expect(line.key).toBe(s.key);
    expect(await pairedServer(s.data)).toEqual([expect.objectContaining({ id: line.pair })]);
    // Kept by its hash alone.
    expect(readFileSync(join(s.data, 'paired.json'), 'utf8')).not.toContain(line.secret);

    const a = await owner();
    // A wrong secret: refused, and nothing joined.
    const wrong = { ...line, secret: line.secret.replace(/^./, (ch) => (ch === 'A' ? 'B' : 'A')) };
    await expect(askServer(line.at, { t: 'add', pair: wrong.pair, secret: wrong.secret, link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Laptop' }, { bootstrap: bootstrap() })).rejects.toThrow(/not paired/);
    // Not a link: refused.
    await expect(askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret, link: 'hello', by: 'Laptop' }, { bootstrap: bootstrap() })).rejects.toThrow(/not an invite link/);
    // A link for a member, not a server: refused, as server join refuses it.
    await expect(askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret, link: await a.host.peers!.inviteLink({ hours: 24, once: true }), by: 'Laptop' }, { bootstrap: bootstrap() })).rejects.toThrow(/link for a server/);

    // The owner's link for a server: it joins, as server join would.
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    expect(await askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret, link, by: 'Laptop' }, { bootstrap: bootstrap() })).toEqual({ t: 'joining' });
    await until(async () => (await listServer(s.data)).find((w) => w.in), 60_000, 'the server taken in');
    expect((await listServer(s.data)).map((w) => w.id)).toHaveLength(1);
    expect(await pairedServer(s.data)).toEqual([expect.objectContaining({ id: line.pair, by: 'Laptop', used: expect.any(Number) })]);

    // Ended from the computer: refused after.
    expect(await askServer(line.at, { t: 'unpair', pair: line.pair, secret: line.secret }, { bootstrap: bootstrap() })).toEqual({ t: 'unpaired' });
    expect(await pairedServer(s.data)).toEqual([]);
    await expect(askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret, link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Laptop' }, { bootstrap: bootstrap() })).rejects.toThrow(/not paired/);
  }, 120_000);

  it('keeps its pairings across a restart, listening under the same key; unpair ends one', async () => {
    const { askServer } = await serverAdds();
    const data = tmp('data');
    const first = await server(data);
    const line = await paired(first);
    await first.close();
    running.splice(running.indexOf(first), 1);
    const again = await server(data);
    // Same key pair: the line's `at` still reaches it. A link from no workspace still says the pairing is good (refused by the join, not the pairing).
    const a = await owner();
    expect(await askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret, link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Desk' }, { bootstrap: bootstrap() })).toEqual({ t: 'joining' });
    await unpairServer(line.pair, again.data);
    expect(await pairedServer(again.data)).toEqual([]);
  }, 120_000);
});
