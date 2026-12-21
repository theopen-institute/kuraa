// Your servers, a server's side (0442, 0456): paired by the words `server pair` shows, whoever takes them first is its
// owner and later ones admins; it takes an invite link for a server handed to it over the DHT by one of them, and
// joins by it, with nothing typed on it; one with no role, or a link not for a server, is refused; its people are kept
// across a restart. And its owner and admins (0451): the owner's acts, the shell's, and leaving.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pairingWords, personKeys, serverAdds, startHost, type AddRequest, type Person, type RunningHost } from '../../host/test/kuraa-host.js';
import { listServer, ownerServer, pairServer, peopleServer, startServer, unadminServer, type RunningServer } from '../src/index.js';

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

/**
 * Pairing words taken, as the app takes them: the line read, its claim honoured as `who`, given `role`. The words
 * `server pair` shows (with `owner`, `--owner`'s), or `code`, words the owner passed on.
 */
async function claimed(s: RunningServer, who: Person, role: 'owner' | 'admin', o: { owner?: boolean; code?: string } = {}) {
  const { readServerLine, askServer } = await serverAdds();
  const { redeemPairing } = await pairingWords();
  const offer = o.code ? null : await pairServer(s.data, { owner: !!o.owner });
  const got = await redeemPairing(o.code ?? offer!.code, { bootstrap: bootstrap(), ms: 20_000 });
  expect(got.kind).toBe('server');
  const line = readServerLine(got.line)!;
  expect(line.key).toBe(s.key);
  expect(line.claim).toBeTruthy();
  expect(Object.keys(line).sort()).toEqual(['at', 'claim', 'key', 'name']);
  expect(await askServer(line.at, { t: 'claim', claim: line.claim! }, { bootstrap: bootstrap(), as: who })).toEqual({ t: 'claimed', role, name: line.name });
  // Paired once the claim is honoured, not when the words were taken.
  if (offer) expect(await offer.until).toBe('paired');
  return line;
}

const twoPeople = async () => {
  const keys = await personKeys();
  return { ada: await keys.createPerson('Ada', join(tmp('ada-id'), 'person.json')), bob: await keys.createPerson('Bob', join(tmp('bob-id'), 'person.json')) };
};

describe('your servers, a server’s side (0442, 0456)', () => {
  it('paired by words, the first its owner and the next an admin; takes a link for a server from them over the DHT and joins by it; refuses anyone else', async () => {
    const { askServer } = await serverAdds();
    const { ada, bob } = await twoPeople();
    const s = await server();
    // No one paired: no one.
    expect(await peopleServer(s.data)).toEqual({ owner: null, admins: [] });
    // `server pair`, no owner yet: Ada the owner.
    const line = await claimed(s, ada, 'owner');
    expect(await peopleServer(s.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [] });
    const ask = (r: AddRequest, as: Person) => askServer(line.at, r, { bootstrap: bootstrap(), as });

    const a = await owner();
    // Bob, with no role: refused, and nothing joined.
    await expect(ask({ t: 'add', link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Laptop' }, bob)).rejects.toThrow(/not this server’s owner.*pair it again/);
    // Not a link: refused.
    await expect(ask({ t: 'add', link: 'hello', by: 'Laptop' }, ada)).rejects.toThrow(/not an invite link/);
    // A link for a member, not a server: refused, as server join refuses it.
    await expect(ask({ t: 'add', link: await a.host.peers!.inviteLink({ hours: 24, once: true }), by: 'Laptop' }, ada)).rejects.toThrow(/link for a server/);

    // The workspace owner's link for a server: it joins, as server join would.
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    expect(await ask({ t: 'add', link, by: 'Laptop' }, ada)).toEqual({ t: 'joining', name: line.name });
    await until(async () => (await listServer(s.data)).find((w) => w.in), 60_000, 'the server taken in');
    expect((await listServer(s.data)).map((w) => w.id)).toHaveLength(1);

    // `server pair` again, an owner now: Bob an admin.
    await claimed(s, bob, 'admin');
    expect(await peopleServer(s.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [{ id: bob.id, name: 'Bob' }] });
  }, 120_000);

  it('keeps its people across a restart, listening under the same key; 0442’s pairings file gone', async () => {
    const { askServer } = await serverAdds();
    const { ada } = await twoPeople();
    const data = tmp('data');
    const first = await server(data);
    const line = await claimed(first, ada, 'owner');
    await first.close();
    running.splice(running.indexOf(first), 1);
    writeFileSync(join(data, 'paired.json'), '{"pairings":[]}\n');
    const again = await server(data);
    expect(existsSync(join(data, 'paired.json'))).toBe(false);
    // Same key pair: the line's `at` still reaches it, and Ada is still its owner.
    const a = await owner();
    expect(await askServer(line.at, { t: 'add', link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Desk' }, { bootstrap: bootstrap(), as: ada })).toEqual({ t: 'joining', name: line.name });
    expect(await peopleServer(again.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [] });
  }, 120_000);
});

describe('a server’s owner and admins (0451)', () => {
  // A server answers ten requests a minute from one address (0442): each test here asks at most that many.
  async function two() {
    return { ...(await twoPeople()), s: await server() };
  }
  const asker = async (at: string) => {
    const { askServer } = await serverAdds();
    return (r: AddRequest, as: Person) => askServer(at, r, { bootstrap: bootstrap(), as });
  };

  it('made by words, the owner and an admin hand it workspaces as themselves; the owner takes an admin off', async () => {
    const { ada, bob, s } = await two();
    // None: as before.
    expect(await peopleServer(s.data)).toEqual({ owner: null, admins: [] });

    // `server pair --owner`: Ada the owner. Its claim is used once.
    const line = await claimed(s, ada, 'owner', { owner: true });
    const ask = await asker(line.at);
    expect(await peopleServer(s.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [] });
    await expect(ask({ t: 'claim', claim: line.claim! }, bob)).rejects.toThrow(/have expired or were used/);
    expect(await ask({ t: 'people' }, ada)).toEqual({ t: 'people', owner: { id: ada.id, name: 'Ada' }, admins: [], you: 'owner', name: line.name });
    // No role, no answer: said by its code (1000 R5), which the app reads, and in words.
    await expect(ask({ t: 'people' }, bob)).rejects.toMatchObject({ code: 'no-role', message: expect.stringMatching(/not this server’s owner/) });

    // The owner's words: Bob an admin.
    const words = await ask({ t: 'admin-words' }, ada);
    expect(words).toEqual({ t: 'words', code: expect.any(String), expires: expect.any(Number), name: line.name });
    await claimed(s, bob, 'admin', { code: (words as { code: string }).code });
    expect(await ask({ t: 'people' }, bob)).toEqual({ t: 'people', owner: { id: ada.id, name: 'Ada' }, admins: [{ id: bob.id, name: 'Bob' }], you: 'admin', name: line.name });

    // Bob hands it a workspace as himself, no pairing: it joins.
    const a = await owner();
    expect(await ask({ t: 'add', link: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), by: 'Desk' }, bob)).toEqual({ t: 'joining', name: line.name });
    await until(async () => (await listServer(s.data)).find((w) => w.in), 60_000, 'the server taken in');

    // Ada takes him off.
    expect(await ask({ t: 'remove-admin', id: bob.id }, ada)).toEqual({ t: 'done', name: line.name });
    expect(await peopleServer(s.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [] });
    // Kept with no secret in it.
    const kept = readFileSync(join(s.data, 'people.json'), 'utf8');
    expect(kept).toContain(ada.id);
    expect(kept).not.toContain(line.claim!);
  }, 180_000);

  it('only the owner changes who is an admin, and hands the role on; the shell may change anything; the owner may leave', async () => {
    const { ada, bob, s } = await two();
    const line = await claimed(s, ada, 'owner');
    const ask = await asker(line.at);
    await claimed(s, bob, 'admin', { code: ((await ask({ t: 'admin-words' }, ada)) as { code: string }).code });

    // The owner's acts are not an admin's.
    await expect(ask({ t: 'admin-words' }, bob)).rejects.toThrow(/only the server’s owner/);
    await expect(ask({ t: 'remove-admin', id: ada.id }, bob)).rejects.toThrow(/only the server’s owner/);
    await expect(ask({ t: 'owner', id: bob.id }, bob)).rejects.toThrow(/only the server’s owner/);

    // The role handed to Bob: Ada an admin.
    expect(await ask({ t: 'owner', id: bob.id }, ada)).toEqual({ t: 'done', name: line.name });
    expect(await peopleServer(s.data)).toEqual({ owner: { id: bob.id, name: 'Bob' }, admins: [{ id: ada.id, name: 'Ada' }] });

    // From the shell: Ada made the owner again, Bob taken off, each by the start of their id; he can hand it nothing.
    expect(await ownerServer(ada.id.slice(0, 10), s.data)).toBe(ada.id);
    expect(await unadminServer(bob.id.slice(0, 10), s.data)).toBe(bob.id);
    expect(await peopleServer(s.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [] });
    await expect(ask({ t: 'add', link: 'kuraa-invite:none', by: 'Laptop' }, bob)).rejects.toThrow(/not this server’s owner/);

    // Ada leaves (0456): no owner, nothing made in her place.
    expect(await ask({ t: 'remove-admin', id: ada.id }, ada)).toEqual({ t: 'done', name: line.name });
    expect(await peopleServer(s.data)).toEqual({ owner: null, admins: [] });
    // `server pair` again, no owner: whoever pairs is the owner.
    await claimed(s, bob, 'owner');
  }, 180_000);
});
