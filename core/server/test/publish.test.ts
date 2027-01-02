// Pages published (0268, step 1): a workspace's owner publishes a document; its server, told by the policy, serves the
// page from its own copy at its web side, as the document was then, under a policy that runs nothing; updated, it shows
// the document as it is now; unpublished, nothing. A file in a space is published by its hash, and served the same.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { personKeys, startHost, type RunningHost } from '../../host/test/kuraa-host.js';
import { standardFeatures, standardManifests } from '@kuraa-writer/own-components/node';
import { joinServer, startServer, type RunningServer } from '../src/index.js';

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
  const d = mkdtempSync(join(tmpdir(), `kuraa-publish-${name}-`));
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

const freePort = () => new Promise<number>((done) => {
  const s = createServer();
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address() as { port: number };
    s.close(() => done(port));
  });
});

const timings = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 };

/** `features`: with Kuraa's own, which a folder's book needs (Export). */
async function owner(features = false): Promise<{ h: RunningHost; dir: string; id: string }> {
  const person = await (await personKeys()).createPerson('Ada', join(tmp('person'), 'person.json'));
  const dir = tmp('ada');
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe first version.\n');
  git(dir, 'add', '-A');
  git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Initial');
  const h = await startHost({ dir, invites: {}, managePerson: true, timings, ...(features ? { features: standardFeatures, manifests: standardManifests } : {}), peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person, unsealed: true } });
  running.push(h);
  await h.host.peersForInvites();
  return { h, dir, id: person.id };
}

async function server(): Promise<RunningServer & { origin: string }> {
  const staticDir = tmp('static');
  mkdirSync(join(staticDir, 'assets'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>Kuraa</title>');
  writeFileSync(join(staticDir, 'auth.html'), '<!doctype html><title>Sign in</title>');
  const s = await startServer({
    data: tmp('data'), port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never,
    web: { domain: 'localhost', behindProxy: true, port: await freePort(), staticDir, name: 'Test server', serverDeviceTimings: timings },
  });
  running.push(s);
  return Object.assign(s, { origin: s.web!.origin });
}

interface Info { may: boolean; why: string | null; inSpace: boolean; servers: string[]; pages: { id: string; version: string; links: string[]; changes: number; changed: boolean }[] }

describe('pages published (0268)', () => {
  it('serves a document as it was published, at its link, running nothing; updated, as it is now; unpublished, nothing', async () => {
    const { h: a, dir, id: ada } = await owner();
    const s = await server();
    await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    const api = async <T = Info>(path: string, o: { method?: string; body?: unknown } = {}) => {
      const r = await fetch(a.url + path, { method: o.method ?? (o.body === undefined ? 'GET' : 'POST'), headers: { authorization: `Bearer ${a.token}`, 'content-type': 'application/json' }, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
      return { status: r.status, body: (await r.json()) as T };
    };
    // The server says where its web side is: the owner may publish, on it.
    const ready = await until(async () => {
      const r = await api('/api/publications?path=notes.md');
      return r.body.servers.length ? r.body : null;
    }, 30_000, 'the server’s web side, told to Ada');
    expect(ready).toMatchObject({ may: true, why: null, inSpace: false, servers: [s.origin], pages: [] });

    const made = await api('/api/publications', { body: { path: 'notes.md' } });
    expect(made.status).toBe(200);
    const page = made.body.pages[0]!;
    expect(page.links).toEqual([`${s.origin}/p/${page.id}`]);
    expect(page).toMatchObject({ changes: 0, changed: false });
    expect((await a.host.peers!.node.policy()).policy.publications.get(page.id)).toMatchObject({ path: 'notes.md', by: ada });

    // Served once the server has the policy's word and the commit, from its own copy, for anyone: no cookie, no code.
    const shown = await until(async () => {
      const r = await fetch(page.links[0]!);
      return r.status === 200 ? r : null;
    }, 30_000, 'the page, on the server');
    const html = await shown.text();
    expect(html).toContain('The first version.');
    expect(shown.headers.get('content-security-policy')).toMatch(/^sandbox /);
    expect(shown.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(shown.headers.get('x-robots-tag')).toContain('noindex');
    expect(shown.headers.get('set-cookie')).toBeNull();
    expect(await (await fetch(`${s.origin}/robots.txt`)).text()).toContain('Disallow: /p/');
    // A link that never was: not found, as an unpublished one is.
    expect((await fetch(`${s.origin}/p/${'0'.repeat(32)}`)).status).toBe(404);

    // The document moves on: the page stays as it was, and says how far behind it is.
    writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe second version.\n');
    git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-am', 'Second');
    const behind = await until(async () => {
      const r = await api('/api/publications?path=notes.md');
      return r.body.pages[0]?.changed ? r.body.pages[0] : null;
    }, 20_000, 'the page behind the document');
    expect(behind.changes).toBe(1);
    expect(await (await fetch(page.links[0]!)).text()).toContain('The first version.');

    // Updated: the same link, the document as it is now.
    const updated = await api('/api/publications', { body: { path: 'notes.md', update: page.id } });
    expect(updated.body.pages).toEqual([expect.objectContaining({ id: page.id, changes: 0, changed: false })]);
    await until(async () => (await (await fetch(page.links[0]!)).text()).includes('The second version.'), 30_000, 'the page updated, on the server');

    // Unpublished: nothing at its link, for good.
    const gone = await api(`/api/publications?path=notes.md&id=${page.id}`, { method: 'DELETE' });
    expect(gone.body.pages).toEqual([]);
    await until(async () => (await fetch(page.links[0]!)).status === 404, 30_000, 'the page gone from the server');
    expect((await api('/api/publications', { body: { path: 'notes.md', update: page.id } })).status).toBe(404);
  }, 180_000);

  it('publishes a file in a space by its hash; served the same, from the server’s copy of the space', async () => {
    const { h: a, id: ada } = await owner();
    const s = await server();
    await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    const call = (path: string, body?: unknown) => fetch(a.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${a.token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    await until(async () => (await a.host.peers!.people()).people.length >= 1 && ((await (await call('/api/publications?path=notes.md')).json()) as Info).servers.length, 30_000, 'the server’s web side, told to Ada');
    // A second person, so a space can be read by Ada and someone else: named by ID alone (never in the workspace).
    expect((await call('/api/files', { path: 'plan.md', content: '# Plan\n\nOnly for some.\n' })).status).toBe(201);
    const other = crypto.keyPair().publicKey.toString('hex');
    await a.host.peers!.node.identity.makePolicy({ t: 'grant', group: 'workspace', who: other, role: 'member' }, await a.host.peers!.node.signingKeyNow());
    expect((await call('/api/audience', { path: 'plan.md', audience: [ada, other] })).status).toBe(200);
    const info = (await (await call('/api/publications', { path: 'plan.md' })).json()) as Info;
    expect(info.inSpace).toBe(true);
    const page = info.pages[0]!;
    const pub = (await a.host.peers!.node.policy()).policy.publications.get(page.id)!;
    expect(pub.path).toMatch(/^h:[0-9a-f]{64}$/);
    expect(pub.space).toBeTruthy();
    const shown = await until(async () => {
      const r = await fetch(page.links[0]!);
      return r.status === 200 ? r.text() : null;
    }, 40_000, 'the page from a space, on the server');
    expect(shown).toContain('Only for some.');
  }, 180_000);

  it('publishes a folder as a book (1159): its documents as they were, joined as its settings say, those left out or kept to some not in it', async () => {
    const { h: a, dir, id: ada } = await owner(true);
    mkdirSync(join(dir, 'novel', 'art'), { recursive: true });
    const write = (name: string, text: string | Buffer) => writeFileSync(join(dir, 'novel', name), text);
    write('one.md', '---\ntitle: Arrival\n---\n\nThe boat.\n\n![A lamp](art/lamp.png)\n');
    write('two.md', '---\ntitle: Departure\n---\n\nThe tide.\n');
    write('notes.md', '---\ntitle: Research\n---\n\nLeft out.\n');
    write('art/lamp.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
    write('.kuraa-compile.yml', 'title: The Coast\nnumbering: chapters\nexclude:\n  - notes.md\n');
    mkdirSync(join(dir, 'empty'));
    writeFileSync(join(dir, 'empty', 'a.csv'), 'a,b\n');
    git(dir, 'add', '-A');
    git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'A novel');
    const s = await server();
    await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    const call = (path: string, body?: unknown) => fetch(a.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${a.token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    await until(async () => ((await (await call('/api/publications?path=novel')).json()) as Info).may, 30_000, 'the folder, to be published');
    // A chapter only some read: in the folder, and not in its book.
    expect((await call('/api/files', { path: 'novel/secret.md', content: '---\ntitle: Secret\n---\n\nOnly for some.\n' })).status).toBe(201);
    const other = crypto.keyPair().publicKey.toString('hex');
    await a.host.peers!.node.identity.makePolicy({ t: 'grant', group: 'workspace', who: other, role: 'member' }, await a.host.peers!.node.signingKeyNow());
    expect((await call('/api/audience', { path: 'novel/secret.md', audience: [ada, other] })).status).toBe(200);

    const made = await call('/api/publications', { path: 'novel' });
    const info = (await made.json()) as Info;
    expect(made.status, JSON.stringify(info)).toBe(200);
    const page = info.pages[0]!;
    expect(page).toMatchObject({ changes: 0, changed: false });
    const shown = await until(async () => {
      const r = await fetch(page.links[0]!);
      return r.status === 200 ? r.text() : null;
    }, 30_000, 'the book, on the server');
    expect(shown).toContain('The Coast');
    expect(shown).toMatch(/Chapter 1: Arrival[\s\S]*The boat\.[\s\S]*src="data:image\/png[\s\S]*Chapter 2: Departure[\s\S]*The tide\./);
    expect(shown).not.toContain('Left out.');
    expect(shown).not.toContain('Only for some.');

    // A chapter changed: the page as it was, said to be behind; updated, as the folder is now.
    write('two.md', '---\ntitle: Departure\n---\n\nThe ebb.\n');
    git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-am', 'Ebb');
    await until(async () => ((await (await call('/api/publications?path=novel')).json()) as Info).pages[0]?.changed, 20_000, 'the page behind the folder');
    expect(await (await fetch(page.links[0]!)).text()).toContain('The tide.');
    expect((await call('/api/publications', { path: 'novel', update: page.id })).status).toBe(200);
    await until(async () => (await (await fetch(page.links[0]!)).text()).includes('The ebb.'), 30_000, 'the book updated, on the server');

    // A folder with nothing to make a book of says so, and is not published.
    const nothing = await call('/api/publications', { path: 'empty' });
    expect(nothing.status).toBe(409);
    expect(JSON.stringify(await nothing.json())).toContain('has no documents to compile');
  }, 180_000);
});
