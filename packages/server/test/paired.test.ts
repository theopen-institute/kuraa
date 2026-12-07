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
import { pairingWords, personKeys, serverAdds, startHost, type AddRequest, type Person, type RunningHost } from '@kuraa-writer/host';
import { listServer, ownerServer, pairedServer, pairServer, peopleServer, startServer, unadminServer, unpairServer, type RunningServer } from '../src/index.js';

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
    expect(readFileSync(join(s.data, 'paired.json'), 'utf8')).not.toContain(line.secret!);

    const a = await owner();
    // A wrong secret: refused, and nothing joined.
    const wrong = { ...line, secret: line.secret!.replace(/^./, (ch) => (ch === 'A' ? 'B' : 'A')) };
    await expect(askServer(line.at, { t: 'add', pair: wrong.pair, secret: wrong.secret, link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Laptop' }, { bootstrap: bootstrap() })).rejects.toThrow(/not paired/);
    // Not a link: refused.
    await expect(askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret!, link: 'hello', by: 'Laptop' }, { bootstrap: bootstrap() })).rejects.toThrow(/not an invite link/);
    // A link for a member, not a server: refused, as server join refuses it.
    await expect(askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret!, link: await a.host.peers!.inviteLink({ hours: 24, once: true }), by: 'Laptop' }, { bootstrap: bootstrap() })).rejects.toThrow(/link for a server/);

    // The owner's link for a server: it joins, as server join would.
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    expect(await askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret!, link, by: 'Laptop' }, { bootstrap: bootstrap() })).toEqual({ t: 'joining' });
    await until(async () => (await listServer(s.data)).find((w) => w.in), 60_000, 'the server taken in');
    expect((await listServer(s.data)).map((w) => w.id)).toHaveLength(1);
    expect(await pairedServer(s.data)).toEqual([expect.objectContaining({ id: line.pair, by: 'Laptop', used: expect.any(Number) })]);

    // Ended from the computer: refused after.
    expect(await askServer(line.at, { t: 'unpair', pair: line.pair!, secret: line.secret! }, { bootstrap: bootstrap() })).toEqual({ t: 'unpaired' });
    expect(await pairedServer(s.data)).toEqual([]);
    await expect(askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret!, link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Laptop' }, { bootstrap: bootstrap() })).rejects.toThrow(/not paired/);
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
    expect(await askServer(line.at, { t: 'add', pair: line.pair, secret: line.secret!, link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Desk' }, { bootstrap: bootstrap() })).toEqual({ t: 'joining' });
    await unpairServer(line.pair!, again.data);
    expect(await pairedServer(again.data)).toEqual([]);
  }, 120_000);
});

/** Words for a role (0451) taken, as the app takes them: the line read, its claim honoured as `who`. */
async function claimed(s: RunningServer, role: 'owner' | 'admin', who: Person, code?: string) {
  const { readServerLine, askServer } = await serverAdds();
  const { redeemPairing } = await pairingWords();
  const offer = code ? null : await pairServer(s.data, role);
  const got = await redeemPairing(code ?? offer!.code, { bootstrap: bootstrap(), ms: 20_000 });
  const line = readServerLine(got.line)!;
  expect(line.claim).toBeTruthy();
  expect(line.pair).toBeUndefined();
  if (offer) expect(await offer.until).toBe('paired');
  expect(await askServer(line.at, { t: 'claim', claim: line.claim! }, { bootstrap: bootstrap(), as: who })).toEqual({ t: 'claimed', role });
  return line;
}

describe('a server’s owner and admins (0451)', () => {
  // A server answers ten requests a minute from one address (0442): each test here asks at most that many.
  async function two() {
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada-id'), 'person.json'));
    const bob = await keys.createPerson('Bob', join(tmp('bob-id'), 'person.json'));
    return { ada, bob, s: await server() };
  }
  const asker = async (at: string) => {
    const { askServer } = await serverAdds();
    return (r: AddRequest, as?: Person) => askServer(at, r, { bootstrap: bootstrap(), ...(as ? { as } : {}) });
  };

  it('made by words, the owner and an admin hand it workspaces as themselves; the owner takes an admin off', async () => {
    const { ada, bob, s } = await two();
    // None: as before.
    expect(await peopleServer(s.data)).toEqual({ owner: null, admins: [] });

    // `server pair --owner`: Ada the owner. Its claim is used once.
    const line = await claimed(s, 'owner', ada);
    const ask = await asker(line.at);
    expect(await peopleServer(s.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [] });
    await expect(ask({ t: 'claim', claim: line.claim! }, bob)).rejects.toThrow(/claim has ended, or was used/);
    expect(await ask({ t: 'people' }, ada)).toEqual({ t: 'people', owner: { id: ada.id, name: 'Ada' }, admins: [], you: 'owner' });
    // No role, no answer; no identity, no answer.
    await expect(ask({ t: 'people' }, bob)).rejects.toThrow(/not this server’s owner/);
    await expect(ask({ t: 'people' })).rejects.toThrow(/Not a request this server takes/);

    // The owner's words: Bob an admin.
    const words = await ask({ t: 'admin-words' }, ada);
    expect(words).toEqual({ t: 'words', code: expect.any(String), expires: expect.any(Number) });
    await claimed(s, 'admin', bob, (words as { code: string }).code);
    expect(await ask({ t: 'people' }, bob)).toEqual({ t: 'people', owner: { id: ada.id, name: 'Ada' }, admins: [{ id: bob.id, name: 'Bob' }], you: 'admin' });

    // Bob hands it a workspace as himself, no pairing: it joins.
    const a = await owner();
    expect(await ask({ t: 'add', link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Desk' }, bob)).toEqual({ t: 'joining' });
    await until(async () => (await listServer(s.data)).find((w) => w.in), 60_000, 'the server taken in');

    // Ada takes him off.
    expect(await ask({ t: 'remove-admin', id: bob.id }, ada)).toEqual({ t: 'done' });
    expect(await peopleServer(s.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [] });
    // Kept with no secret in it.
    const kept = readFileSync(join(s.data, 'people.json'), 'utf8');
    expect(kept).toContain(ada.id);
    expect(kept).not.toContain(line.claim!);
  }, 180_000);

  it('only the owner changes who is an admin, and hands the role on; the shell may change anything', async () => {
    const { ada, bob, s } = await two();
    const line = await claimed(s, 'owner', ada);
    const ask = await asker(line.at);
    await claimed(s, 'admin', bob, ((await ask({ t: 'admin-words' }, ada)) as { code: string }).code);

    // The owner's acts are not an admin's.
    await expect(ask({ t: 'admin-words' }, bob)).rejects.toThrow(/only the server’s owner/);
    await expect(ask({ t: 'remove-admin', id: ada.id }, bob)).rejects.toThrow(/only the server’s owner/);
    await expect(ask({ t: 'owner', id: bob.id }, bob)).rejects.toThrow(/only the server’s owner/);
    // The owner stays.
    await expect(ask({ t: 'remove-admin', id: ada.id }, ada)).rejects.toThrow(/owner stays/);

    // The role handed to Bob: Ada an admin.
    expect(await ask({ t: 'owner', id: bob.id }, ada)).toEqual({ t: 'done' });
    expect(await peopleServer(s.data)).toEqual({ owner: { id: bob.id, name: 'Bob' }, admins: [{ id: ada.id, name: 'Ada' }] });

    // From the shell: Ada made the owner again, Bob taken off, each by the start of their id; he can hand it nothing.
    expect(await ownerServer(ada.id.slice(0, 10), s.data)).toBe(ada.id);
    expect(await unadminServer(bob.id.slice(0, 10), s.data)).toBe(bob.id);
    expect(await peopleServer(s.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [] });
    await expect(ask({ t: 'add', link: 'kuraa-invite:none', by: 'Laptop' }, bob)).rejects.toThrow(/not this server’s owner/);
  }, 180_000);
});
