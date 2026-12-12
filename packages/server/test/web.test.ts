// A server's web side (0170): signing in from a browser, to a seat of one's own. Passkeys from a software
// authenticator (softAuthenticator.ts), as a browser would answer; the server's own page's origin on every request
// that changes something, as a browser sends it.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { joinWorkspace, personKeys, startHost, type Person, type RunningHost } from '../../host/test/kuraa-host.js';
import { keepVouched } from '../../host/src/peers/holder.js';
import { joinServer, startServer, type RunningServer } from '../src/index.js';
import { SoftAuthenticator } from './softAuthenticator.js';
import type { Mail } from '../src/mail.js';
// What a browser does (0174, step 2), as the sign-in page does it.
import * as web from '../../../apps/web/src/identity.js';
import { recoveryLine } from '../../../apps/web/src/recoveryKey.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
let testnet: Testnet;
const dirs: string[] = [];
const running: { close(): Promise<void> }[] = [];
const log = process.env.PEER_LOG ? (m: string) => console.log(m) : undefined;

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const r of running.splice(0).reverse()) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  delete process.env.KURAA_PERSON;
});

/** The files under a folder holding `text` (none: nothing found). */
const filesWith = (text: string, dir: string): string[] => {
  try {
    return execFileSync('grep', ['-rl', text, dir], { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  } catch {
    return [];
  }
};

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-web-${name}-`));
  dirs.push(d);
  return d;
};

async function until<T>(cond: () => T | Promise<T>, ms = 20_000, what = 'condition'): Promise<NonNullable<T>> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    const v = await cond();
    if (v) return v as NonNullable<T>;
    await new Promise((r) => setTimeout(r, 100));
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

async function desktop(name: string, invitation?: string): Promise<{ h: RunningHost; person: Person; file: string }> {
  const file = join(tmp('person'), 'person.json');
  const person = await (await personKeys()).createPerson(name, file);
  const signing = crypto.keyPair();
  let dir: string;
  if (invitation) {
    dir = join(tmp(name.toLowerCase()), 'w');
    await joinWorkspace({ dir, invitation, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000, person, signing });
  } else {
    dir = tmp(name.toLowerCase());
    git(dir, 'init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, '-c', `user.name=${name}`, '-c', 'user.email=x@example.org', 'commit', '-q', '-m', 'Initial');
  }
  // managePerson: its owner's identity, as the desktop app's host has it (read from KURAA_PERSON, set where used).
  const h = await startHost({ dir, invites: {}, managePerson: true, timings, peers: { bootstrap: testnet.bootstrap as never, signing, person } });
  running.push(h);
  await h.host.peersForInvites();
  return { h, person, file };
}

/** The hash of the sign-in page's import map, as its own policy names it. */
const AUTH_MAP_HASH = 'sha256-dGVzdGluZy10aGUtaW1wb3J0LW1hcC1oYXNoLTAxMjM=';

/** A built web client, as small as will do: the app's page and the sign-in page. */
function webClient(): string {
  const d = tmp('static');
  mkdirSync(join(d, 'assets'));
  writeFileSync(join(d, 'index.html'), '<!doctype html><html><head><title>Kuraa</title></head><body>app</body></html>');
  // As the build makes it (0196, step 6): the import map first in the head, its hash in the page's own policy.
  writeFileSync(join(d, 'auth.html'), `<!doctype html><html><head><script type="importmap">{"imports":{}}</script><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' '${AUTH_MAP_HASH}'; style-src 'self' 'unsafe-inline'" /><title>Sign in</title></head><body>sign in</body></html>`);
  mkdirSync(join(d, 'shared'));
  writeFileSync(join(d, 'shared', 'kuraa__feature-kit__storage.js'), 'export const shared = true;\n');
  return d;
}

async function server(data = tmp('data'), more: { accounts?: { mailer: (m: Mail) => Promise<void> } } = {}): Promise<RunningServer & { origin: string }> {
  const port = await freePort();
  const s = await startServer({
    data, port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never, log,
    // The accounts' key kept beside the data in a test, never in the user's config (0702).
    web: { domain: 'localhost', behindProxy: true, port, staticDir: webClient(), name: 'Test server', seatTimings: timings, ...more, ...(more.accounts ? { accounts: { ...more.accounts, keyFile: join(data, '..', 'accounts.key') } } : {}) },
  });
  running.push(s);
  return Object.assign(s, { origin: s.web!.origin });
}

let browsers = 0;

/**
 * A browser: its cookie, and requests from the server's own page; from an address of its own, as its proxy says (the
 * server counts tries at signing in by address), as each person's browser is.
 */
class Browser {
  cookie = '';
  readonly passkeys = new SoftAuthenticator();
  readonly address = `10.0.0.${++browsers % 250}`;
  constructor(readonly origin: string) {}

  async call<T = Record<string, unknown>>(path: string, body?: unknown, o: { method?: string; origin?: string | null } = {}): Promise<{ status: number; body: T; headers: Headers }> {
    const method = o.method ?? (body === undefined ? 'GET' : 'POST');
    const headers: Record<string, string> = { accept: 'application/json', 'x-forwarded-for': this.address };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.cookie) headers.cookie = this.cookie;
    if (method !== 'GET' && o.origin !== null) headers.origin = o.origin ?? this.origin;
    const r = await fetch(this.origin + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    const set = r.headers.get('set-cookie');
    if (set) this.cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0]!;
    const text = await r.text();
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch { /* a page */ }
    return { status: r.status, body: parsed as T, headers: r.headers };
  }
}

/** A seat's sessions, changed on the disk by the test: read from it again (they are read once and kept, 0613 2H). */
function forgetKept(seats: object): void {
  (seats as { lists: Map<string, unknown> }).lists.clear();
}

/**
 * A page's WebSocket to its workspace's change feed (0204), through the server, as a browser opens it with its cookie:
 * once let in (the feed says it is ready), whether it is open still.
 */
async function feed(b: Browser, workspace: string): Promise<{ open(): boolean }> {
  const [socket, head] = await new Promise<[Socket, Buffer]>((done, fail) => {
    const r = request(`${b.origin}/w/${workspace}/changes`, {
      headers: { cookie: b.cookie, origin: b.origin, 'x-forwarded-for': b.address, connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': randomBytes(16).toString('base64') },
    });
    r.on('upgrade', (_res, s: Socket, h: Buffer) => done([s, h]));
    r.on('response', (res) => fail(new Error(`No WebSocket: ${res.statusCode}`)));
    r.on('error', fail);
    r.end();
  });
  let open = true;
  const closed = new Promise<void>((done) => socket.once('close', () => {
    open = false;
    done();
  }));
  socket.on('error', () => undefined);
  // What came with the upgrade's answer, and what came after.
  let said = head.toString('latin1');
  await new Promise<void>((done, fail) => {
    // Read, all along, as a browser does: a socket left unread, with what the feed said since (its pings, files
    // changed) waiting in it, never sees its end, nor closes, when the server closes it.
    socket.on('data', (d: Buffer) => {
      said += d.toString('latin1');
      if (said.includes('"ready"')) done();
    });
    if (said.includes('"ready"')) return done();
    void closed.then(() => fail(new Error('The WebSocket closed before it was let in')));
  });
  return { open: () => open };
}

describe('a server’s web side (0170)', () => {
  it('lets the sign-in page’s import map and shared modules load (0196, step 6)', async () => {
    const s = await server();
    const page = await fetch(`${s.origin}/auth/`, { headers: { accept: 'text/html', 'x-forwarded-for': '10.0.1.1' } });
    expect(page.status).toBe(200);
    // A browser holds the page to its own policy and to this one: both let its import map in.
    expect(page.headers.get('content-security-policy')).toContain(`script-src 'self' '${AUTH_MAP_HASH}';`);
    const shared = await fetch(`${s.origin}/auth/shared/kuraa__feature-kit__storage.js`, { headers: { 'x-forwarded-for': '10.0.1.1' } });
    expect(shared.status).toBe(200);
    expect(shared.headers.get('content-type')).toMatch(/javascript/);
    expect(await shared.text()).toContain('export const shared');
  });

  it('signs in someone with the Kuraa app, approved from it, to a seat holding what they read', async () => {
    const { h: a, person: ada } = await desktop('Ada');
    const s = await server();
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    const { h: c, person: cy, file: cyFile } = await desktop('Cy', await a.host.peers!.inviteLink({ hours: 24, once: true }));
    await until(async () => (await a.host.peers!.people()).people.length === 2, 20_000, 'Cy in');
    const api = (h: RunningHost, path: string, body?: unknown) => fetch(h.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    expect((await api(a, '/api/files', { path: 'plan.md', content: '# Plan\n\nFriday.\n' })).status).toBe(201);
    expect((await api(a, '/api/audience', { path: 'plan.md', audience: [ada.id, cy.id] })).status).toBe(200);
    await until(() => s.hub.hub.list().length && execFileSync('git', ['for-each-ref', 'refs/spaces/'], { cwd: w.path, encoding: 'utf8' }).trim(), 30_000, 'the plan’s space on the server');

    const browser = new Browser(s.origin);
    // Nothing without signing in: the app's page is the sign-in page's, its API refused.
    expect((await browser.call('/hub/api/workspaces')).status).toBe(401);
    const page = await fetch(`${s.origin}/`, { headers: { accept: 'text/html' }, redirect: 'manual' });
    expect(page.status).toBe(303);
    expect(page.headers.get('location')).toBe('/auth/');
    expect((await browser.call('/auth/api/info')).body).toMatchObject({ name: 'Test server', domain: 'localhost', key: s.key, signedIn: false });

    // The page asks for a code; Cy's app (her host, with her identity here) asks which server and key, then approves.
    const pair = await browser.call<{ id: string; code: string }>('/auth/api/pair', {});
    // Four words (0172), typed however: in capitals by hyphens, or each by its first four letters.
    expect(pair.body.code).toMatch(/^[a-z]+( [a-z]+){3}$/);
    process.env.KURAA_PERSON = cyFile;
    const short = await api(c, '/api/person/server/ask', { address: s.origin, code: pair.body.code.split(' ').slice(0, 3).join(' ') });
    expect(short.status).toBe(400);
    expect(((await short.json()) as { error: string }).error).toContain('4 words');
    const ask = (await (await api(c, '/api/person/server/ask', { address: s.origin, code: pair.body.code.toUpperCase().replace(/ /g, '-') })).json()) as { name: string; key: string; server: string; you: string };
    expect(ask).toMatchObject({ name: 'Test server', domain: 'localhost', server: s.key, you: 'Cy' });
    expect((await browser.call<{ state: string }>(`/auth/api/pair/${pair.body.id}`)).body.state).toBe('waiting');
    const prefixes = pair.body.code.split(' ').map((w) => w.slice(0, 4)).join(' ');
    expect((await api(c, '/api/person/server/approve', { address: s.origin, code: prefixes, key: ask.key })).status).toBe(200);
    // Approved: the browser makes its passkey, and is signed in.
    const approved = await browser.call<{ state: string; options: never; name: string }>(`/auth/api/pair/${pair.body.id}`);
    expect(approved.body).toMatchObject({ state: 'approved', name: 'Cy' });
    const made = await browser.call(`/auth/api/pair/${pair.body.id}/passkey`, { response: browser.passkeys.create(approved.body.options, s.origin) });
    expect(made.status).toBe(200);
    expect(made.headers.get('set-cookie')).toMatch(/^__Host-kuraa=[0-9a-f]{16}\.[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax/);
    // A code is good once.
    const again = await api(c, '/api/person/server/ask', { address: s.origin, code: pair.body.code });
    expect(again.status).toBe(404);

    // A device of Cy's without her identity's key (0473 W3) approves another browser into her place here, by its own
    // key, vouched for: said so, and the place's key the same.
    const personKeysNow = await personKeys();
    const deviceOf = async (who: Person, name: string) => {
      const file = join(tmp('person'), 'person.json');
      const key = crypto.keyPair();
      await keepVouched(personKeysNow.vouchFor(who, key.publicKey.toString('hex'), name), { key, pending: true }, file);
      return file;
    };
    process.env.KURAA_PERSON = await deviceOf(cy, 'Laptop');
    const second = new Browser(s.origin);
    const pair2 = await second.call<{ id: string; code: string }>('/auth/api/pair', {});
    const ask2 = (await (await api(c, '/api/person/server/ask', { address: s.origin, code: pair2.body.code })).json()) as { key: string; byDevice?: boolean };
    expect(ask2).toMatchObject({ key: ask.key, byDevice: true });
    const byDevice = await api(c, '/api/person/server/approve', { address: s.origin, code: pair2.body.code, key: ask2.key });
    expect(await byDevice.json()).toEqual({ ok: true, byDevice: true });
    expect((await second.call<{ state: string; name: string }>(`/auth/api/pair/${pair2.body.id}`)).body).toMatchObject({ state: 'approved', name: 'Cy' });
    // Ada has no place here: her device is asked for her identity's line (428), the first sign-in being her identity's.
    process.env.KURAA_PERSON = await deviceOf(ada, 'Phone');
    const pair3 = await new Browser(s.origin).call<{ id: string; code: string }>('/auth/api/pair', {});
    const first = await api(c, '/api/person/server/ask', { address: s.origin, code: pair3.body.code });
    expect(first.status).toBe(428);
    expect(await first.json()).toMatchObject({ needIdentity: true, error: expect.stringContaining('first sign-in') });
    process.env.KURAA_PERSON = cyFile;

    // Signed in: the app, its page saying who; her seat holds the workspace, copied from the server's, with the plan.
    const app = await browser.call<string>('/');
    expect(app.status).toBe(200);
    // With the seat's id (0173): whose storage in the browser the page uses.
    const seat = /^__Host-kuraa=([0-9a-f]{16})\./.exec(browser.cookie)![1]!;
    expect(app.body).toContain(`<meta name="kuraa-signed-in" content="{&quot;name&quot;:&quot;Cy&quot;,&quot;server&quot;:&quot;Test server&quot;,&quot;seat&quot;:&quot;${seat}&quot;,&quot;keys&quot;:true}" />`);
    const list = await until(async () => {
      const r = await browser.call<{ workspaces: { id: string; opening?: boolean }[] }>('/hub/api/workspaces');
      return r.body.workspaces?.length && !r.body.workspaces[0]!.opening ? r.body.workspaces : null;
    }, 30_000, 'the workspace in Cy’s seat');
    const tree = await until(async () => {
      const r = await browser.call<{ files: { path: string }[] }>(`/w/${list[0]!.id}/api/tree`);
      return r.body.files?.some((f) => f.path === 'plan.md') ? r.body.files : null;
    }, 30_000, 'the plan in Cy’s seat');
    expect(tree.map((f) => f.path)).toContain('notes.md');
    // Her seat is one of her computers, to Ada.
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.person === 'Cy' && d.name === 'On Test server'), 20_000, 'Cy’s seat, on Ada’s computer');
    // Her seat's vouch is in the workspace's records, for Ada (or anyone in it) to read (0453, C1): with it alone, a code
    // of Ada's own approves nothing, as the approval signs this server and this code.
    const records = await a.host.peers!.node.identity.records();
    const vouch = records.find((r) => r.kind === 'vouch' && r.person === cy.id && r.subject === ask.key)!;
    expect(vouch).toBeTruthy();
    const replayed = { id: cy.id, name: vouch.name, personKey: vouch.personKey, proof: vouch.proof, held: true, events: records.filter((r) => r.kind === 'key-event' && r.subject === cy.id).map((r) => r.event) };
    const mallory = new Browser(s.origin);
    const mp = await mallory.call<{ id: string; code: string }>('/auth/api/pair', {});
    const approveAs = (body: unknown) => fetch(`${s.origin}/auth/api/approve/${mp.body.code.replace(/ /g, '-')}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect((await approveAs({ vouched: replayed })).status).toBe(400);
    expect((await approveAs({ vouched: replayed, approval: '0'.repeat(128) })).status).toBe(400);
    expect((await mallory.call<{ state: string }>(`/auth/api/pair/${mp.body.id}`)).body.state).toBe('waiting');
    // Nor does a code of one's own tell whom the server has in, or their seat's key (0453, L1): only an identity's own
    // word for that code does.
    const told = (await (await fetch(`${s.origin}/auth/api/approve/${mp.body.code.replace(/ /g, '-')}?person=${cy.id}`)).json()) as { key?: string; code?: string };
    expect(told.key).toBeUndefined();
    expect(told.code).toMatch(/^[0-9a-f]{64}$/);
    expect((await approveAs({ who: { person: cy.id, personKey: vouch.personKey, proof: '0'.repeat(128) } })).status).toBe(403);
    // A code over two minutes old is approved by no one (0454): one someone was sent has aged by the time it is typed.
    const realNow = Date.now.bind(Date);
    const later = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 3 * 60_000);
    try {
      const old = await fetch(`${s.origin}/auth/api/approve/${mp.body.code.replace(/ /g, '-')}`);
      expect(old.status).toBe(410);
      expect(((await old.json()) as { error: string }).error).toContain('more than two minutes old');
      expect((await approveAs({ vouched: replayed })).status).toBe(410);
    } finally {
      later.mockRestore();
    }
    // No owner's features in a seat; no workspace made there.
    expect((await browser.call('/hub/api/settings')).status).toBe(403);
    expect((await browser.call('/hub/api/workspaces', { kind: 'new', name: 'Mine' })).status).toBe(403);

    // Her seat's key is held by the server (0174): marked in the vouch her app made, and in its own word. Once the
    // workspace is judged by rules 14 (Ada's computer, the owner's, says so), it changes nothing about the workspace.
    const wid = list[0]!.id;
    await until(async () => (await browser.call<{ held?: boolean }>(`/w/${wid}/api/rules`)).body.held === true, 30_000, 'Cy’s seat held, under rules 14');
    const refused = await browser.call<{ error: string }>(`/w/${wid}/api/audience`, { path: 'notes.md', audience: [ada.id, cy.id].sort() });
    expect(refused.status).toBe(403);
    expect(refused.body.error).toContain('Do this in the Kuraa app');
    // Her edits still count, as hers: they reach Ada's computer.
    expect((await browser.call(`/w/${wid}/api/files`, { path: 'from-the-server.md', content: '# From the server\n' })).status).toBe(201);
    await until(async () => ((await (await api(a, '/api/tree')).json()) as { files: { path: string }[] }).files.some((f) => f.path === 'from-the-server.md'), 30_000, 'Cy’s edit on Ada’s computer');

    // From this server's page alone: a request from another origin, or none, changes nothing.
    expect((await browser.call('/hub/api/workspaces', { kind: 'new', name: 'X' }, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await browser.call('/auth/api/pair', {}, { origin: null })).status).toBe(403);

    // Another browser: her passkey (the first browser's, synced) signs in there.
    const other = new Browser(s.origin);
    other.passkeys.credentials.push(...browser.passkeys.credentials);
    const q = await other.call<{ ask: string; options: never }>('/auth/api/signin', {});
    expect((await other.call('/auth/api/signin/finish', { ask: q.body.ask, response: other.passkeys.get(q.body.options, s.origin) })).status).toBe(200);
    expect((await other.call<{ name: string; sessions: number }>('/auth/api/me')).body).toMatchObject({ name: 'Cy', sessions: 2, seat, shared: false });

    // A shared computer (0173): its cookie the browser's to let go of as it closes, its page saying nothing is kept.
    const kiosk = new Browser(s.origin);
    kiosk.passkeys.credentials.push(...browser.passkeys.credentials);
    const k = await kiosk.call<{ ask: string; options: never }>('/auth/api/signin', {});
    const kin = await kiosk.call('/auth/api/signin/finish', { ask: k.body.ask, response: kiosk.passkeys.get(k.body.options, s.origin), shared: true });
    expect(kin.status).toBe(200);
    expect(kin.headers.get('set-cookie')).toMatch(/SameSite=Lax$/);
    expect((await kiosk.call<string>('/')).body).toContain(`&quot;seat&quot;:&quot;${seat}&quot;,&quot;shared&quot;:true,&quot;keys&quot;:true}`);
    expect((await kiosk.call('/auth/api/me')).body).toMatchObject({ seat, shared: true });
    // Approved from the app, a shared computer is signed in at once: no passkey made on it.
    const library = new Browser(s.origin);
    // Its own key for changes to the workspace (0174, step 3), made as it asks, and a one-time key for keys sealed for it.
    const libraryKey = await web.newKey();
    const lp = await library.call<{ id: string; code: string }>('/auth/api/pair', { shared: true, present: libraryKey.publicKey, box: (await web.newBox()).publicKey });
    const lask = (await (await api(c, '/api/person/server/ask', { address: s.origin, code: lp.body.code })).json()) as { key: string; present: string };
    expect(lask.present).toBe(libraryKey.publicKey);
    // Named as the app calls it among her devices (0550), signed by her identity with its vouch.
    expect((await api(c, '/api/person/server/approve', { address: s.origin, code: lp.body.code, key: lask.key, name: 'A library computer, on the server' })).status).toBe(200);
    const lin = await library.call<{ state: string; options?: unknown; present: { id: string; name: string; personKey: string; proof: string; keyName: string; seat: string; keyNameProof: string } }>(`/auth/api/pair/${lp.body.id}`);
    expect(lin.body).toMatchObject({ state: 'signed-in', name: 'Cy', present: { id: cy.id, name: 'Cy', keyName: 'A library computer, on the server', seat: lask.key } });
    expect(lin.body.options).toBeUndefined();
    expect(lin.headers.get('set-cookie')).toMatch(/SameSite=Lax$/);
    expect((await library.call('/auth/api/me')).body).toMatchObject({ seat, shared: true });
    // Its pairing is spent.
    expect((await library.call(`/auth/api/pair/${lp.body.id}`)).status).toBe(404);
    // The app's word for its key, with the key's own: Cy's from now on. Another key's word for it: refused. And
    // another key than the one its approval named: a shared computer keeps only its own.
    const keyProof = await web.sign(web.vouchMessage(libraryKey.publicKey, cy.id, 'Cy'), libraryKey);
    const stranger = await web.newKey();
    expect((await library.call('/auth/api/present', { key: stranger.publicKey, proof: lin.body.present.proof, keyProof: await web.sign(web.vouchMessage(stranger.publicKey, cy.id, 'Cy'), stranger) })).status).toBe(403);
    expect((await library.call('/auth/api/present', { key: libraryKey.publicKey, proof: lin.body.present.proof, keyProof: await web.sign(web.vouchMessage(libraryKey.publicKey, cy.id, 'Cy'), await web.newKey()) })).status).toBe(400);
    const { keyName, seat: within, keyNameProof } = lin.body.present;
    expect((await library.call('/auth/api/present', { key: libraryKey.publicKey, proof: lin.body.present.proof, keyProof, keyName, seat: within, keyNameProof })).status).toBe(200);
    expect((await library.call('/auth/api/vault')).body).toMatchObject({ present: [libraryKey.publicKey] });
    // A change to who reads what, from her seat: no longer refused, but signed in that browser by its key.
    await until(async () => (await library.call<{ present?: boolean }>(`/w/${wid}/api/rules`)).body.present === true, 30_000, 'Cy’s present key signing');
    // Its name and seat reach her computer with its vouch, not only her settings (0550).
    let seen = '';
    await until(async () => {
      const me = (await (await api(c, '/api/person')).json()) as { person: { keys: { key: string; names: string[]; within: string | null }[] } };
      const k = me.person.keys.find((x) => x.key === libraryKey.publicKey);
      seen = JSON.stringify(k ?? me.person.keys);
      return k?.names[0] === 'A library computer, on the server' && k.within === lask.key;
    }, 30_000, 'the library computer named on Cy’s computer').catch((e: Error) => {
      throw new Error(`${e.message}: ${seen}`);
    });
    const audience = [ada.id, cy.id].sort();
    const asking = library.call(`/w/${wid}/api/audience`, { path: 'notes.md', audience });
    const asked = await until(async () => (await library.call<{ asked: { id: string; messages: Record<string, string> }[] }>('/hub/api/signing')).body.asked[0], 20_000, 'the change waiting for her key');
    expect(Object.keys(asked.messages)).toEqual([libraryKey.publicKey]);
    expect((await library.call(`/hub/api/signing/${asked.id}`, { key: libraryKey.publicKey, signature: await web.sign(Buffer.from(asked.messages[libraryKey.publicKey]!, 'hex'), libraryKey) })).status).toBe(200);
    expect((await asking).status).toBe(200);
    // Nothing that would outlast a shared computer's visit, or change her keys, from it: whoever comes to it next while
    // it is signed in cannot add a passkey, remove hers, approve their own browser, or seal keys for one of hers.
    const cyPasskey = browser.passkeys.credentials[0]!.id.toString('base64url');
    const fourth = new Browser(s.origin);
    const box = await web.newBox();
    const fourthKey = await web.newKey();
    const fp = await fourth.call<{ id: string; code: string }>('/auth/api/pair', { present: fourthKey.publicKey, box: box.publicKey });
    for (const shared of [library, kiosk]) {
      expect((await shared.call('/auth/api/me')).body).toMatchObject({ shared: true, confirmed: false });
      const refusals = [
        await shared.call<{ error: string }>('/auth/api/passkeys', {}),
        await shared.call<{ error: string }>('/auth/api/passkeys/finish', { ask: 'x', response: {} }),
        await shared.call<{ error: string }>(`/auth/api/passkeys/${cyPasskey}`, undefined, { method: 'DELETE' }),
        await shared.call<{ error: string }>('/auth/api/approve-here/ask', { code: fp.body.code }),
        await shared.call<{ error: string }>('/auth/api/approve-here', { code: fp.body.code }),
        await shared.call<{ error: string }>('/auth/api/vault', { credential: cyPasskey, sealed: { v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'AAAAAAAAAAAAAAAAAAAAAAAA' } }),
      ];
      for (const r of refusals) expect([r.status, r.body.error]).toEqual([403, expect.stringContaining('shared computer')]);
    }
    expect((await fourth.call<{ state: string }>(`/auth/api/pair/${fp.body.id}`)).body.state).toBe('waiting');
    expect(await s.web!.seats.passkeys(seat)).toHaveLength(1);
    // Approving a fourth browser from one of her own, with her passkey used lately: her identity's word for that
    // browser's own key (0473 M6: never this browser's key), checked as the app's is, and her identity sealed for it,
    // the server passing it on unread. (Cy keeps hers in the app; a browser-only person's browser does this.)
    expect((await other.call('/auth/api/me')).body).toMatchObject({ shared: false, confirmed: true });
    const fask = await other.call<{ browser: string; waited: number; box: string; present: string; vouch: { id: string; name: string; personKey: string } }>('/auth/api/approve-here/ask', { code: fp.body.code });
    expect(fask.body).toMatchObject({ box: box.publicKey, present: fourthKey.publicKey, vouch: { id: cy.id, name: 'Cy', personKey: cy.publicKey.toString('hex') } });
    // Which browser asks, and how long it has waited, for the person approving it (0473 W4).
    expect(fask.body.waited).toBeGreaterThanOrEqual(0);
    expect(typeof fask.body.browser).toBe('string');
    const keys = { v: 1 as const, id: cy.id, identity: 'ab'.repeat(32) };
    const proof = crypto.sign(Buffer.from(web.vouchMessage(fourthKey.publicKey, cy.id, fask.body.vouch.name)), cy.secretKey!).toString('hex');
    // Approved twice at once (0473 L9): the first stands, the other is refused.
    const approving = { code: fp.body.code, keys: await web.sealFor(fask.body.box, keys), present: { proof } };
    const twice = await Promise.all([other.call('/auth/api/approve-here', approving), other.call('/auth/api/approve-here', approving)]);
    expect(twice.map((r) => r.status).sort()).toEqual([200, 409]);
    const fin = await fourth.call<{ state: string; keys: web.Boxed; present: { id: string; name: string; personKey: string; proof: string } }>(`/auth/api/pair/${fp.body.id}`);
    expect(fin.body).toMatchObject({ state: 'approved', present: { id: cy.id, name: 'Cy', personKey: cy.publicKey.toString('hex'), proof } });
    expect(await web.openBox(box.privateKey, fin.body.keys)).toEqual(keys);
    expect(JSON.stringify(fin.body.keys)).not.toContain('ab'.repeat(32));
    // The library's computer signed out (0454): its present key, kept in that tab alone, revoked by its own word and
    // off her seat, kept for her seat to say in each workspace. Another key's word for it is not taken.
    const retiring = web.revokeKeyText(libraryKey.publicKey);
    expect((await kiosk.call('/auth/api/signout', { present: { key: libraryKey.publicKey, proof: await web.sign(retiring, stranger) } })).status).toBe(200);
    expect((await s.web!.seats.present(seat)).map((p) => p.key)).toContain(libraryKey.publicKey);
    expect((await library.call('/auth/api/signout', { present: { key: libraryKey.publicKey, proof: await web.sign(retiring, libraryKey) } })).status).toBe(200);
    expect((await library.call('/auth/api/me')).status).toBe(401);
    expect((await s.web!.seats.present(seat)).map((p) => p.key)).not.toContain(libraryKey.publicKey);
    expect(JSON.parse(readFileSync(join(s.data, 'seats', seat, 'revoked.json'), 'utf8'))).toEqual([{ key: libraryKey.publicKey, proof: expect.any(String), by: libraryKey.publicKey }]);
    // Signing out everywhere else: the first browser is out, and the WebSockets its page had open closed (a cookie
    // taken, with a document open, edited on); this browser's own stay open.
    const browserFeed = await feed(browser, wid);
    const otherFeed = await feed(other, wid);
    expect((await other.call('/auth/api/signout-others', {})).status).toBe(200);
    expect((await browser.call('/hub/api/workspaces')).status).toBe(401);
    await until(() => !browserFeed.open(), 20_000, 'the signed-out browser’s WebSocket closed');
    await new Promise((r) => setTimeout(r, 300));
    expect(otherFeed.open()).toBe(true);

    // Some minutes after she last used her passkey, a passkey is neither added nor removed, nor a browser approved, until
    // she uses it again: a page left open, or its cookie taken, is not her.
    const sessionsFile = join(s.data, 'seats', seat, 'sessions.json');
    const sessions = JSON.parse(readFileSync(sessionsFile, 'utf8')) as { verified?: number }[];
    writeFileSync(sessionsFile, JSON.stringify(sessions.map((x) => ({ ...x, verified: Date.now() - 6 * 60_000 }))));
    forgetKept(s.web!.seats);
    expect((await other.call('/auth/api/me')).body).toMatchObject({ confirmed: false });
    for (const r of [
      await other.call<{ error: string; confirm: boolean }>('/auth/api/passkeys', {}),
      await other.call<{ error: string; confirm: boolean }>(`/auth/api/passkeys/${cyPasskey}`, undefined, { method: 'DELETE' }),
      await other.call<{ error: string; confirm: boolean }>('/auth/api/approve-here/ask', { code: 'maple guitar sunset ocean' }),
    ]) expect([r.status, r.body.confirm]).toEqual([403, true]);
    // Her passkey again, with user verification: one of her own, for that question alone (not one to make a passkey by).
    const c1 = await other.call<{ ask: string; options: { challenge: string; userVerification: string; allowCredentials: { id: string }[] } }>('/auth/api/confirm', {});
    expect(c1.body.options).toMatchObject({ userVerification: 'required', allowCredentials: [{ id: cyPasskey }] });
    expect((await other.call('/auth/api/passkeys/finish', { ask: c1.body.ask, response: new SoftAuthenticator().create({ challenge: c1.body.options.challenge, rp: {}, user: { id: 'eA' } }, s.origin) })).status).toBe(400);
    const c2 = await other.call<{ ask: string; options: never }>('/auth/api/confirm', {});
    expect((await other.call('/auth/api/confirm/finish', { ask: c2.body.ask, response: other.passkeys.get(c2.body.options, s.origin) })).status).toBe(200);
    expect((await other.call('/auth/api/me')).body).toMatchObject({ confirmed: true });
    // Then a second passkey; and the first removed, which signs out where it signed in (but here, where it is removed).
    const add = await other.call<{ ask: string; options: never }>('/auth/api/passkeys', {});
    expect(add.status).toBe(200);
    expect((await other.call('/auth/api/passkeys/finish', { ask: add.body.ask, response: new SoftAuthenticator().create(add.body.options, s.origin) })).status).toBe(200);
    const third = new Browser(s.origin);
    third.passkeys.credentials.push(browser.passkeys.credentials[0]!);
    const t = await third.call<{ ask: string; options: never }>('/auth/api/signin', {});
    expect((await third.call('/auth/api/signin/finish', { ask: t.body.ask, response: third.passkeys.get(t.body.options, s.origin) })).status).toBe(200);
    const thirdFeed = await feed(third, wid);
    expect((await other.call(`/auth/api/passkeys/${cyPasskey}`, undefined, { method: 'DELETE' })).status).toBe(200);
    expect((await third.call('/auth/api/me')).status).toBe(401);
    await until(() => !thirdFeed.open(), 20_000, 'the WebSocket of a session the passkey removed signed in closed');
    expect(otherFeed.open()).toBe(true);
    expect((await other.call<{ passkeys: unknown[] }>('/auth/api/me')).body.passkeys).toHaveLength(1);

    // A browser approved from her app (a phished approval, say), its own key named among her devices: removed there
    // (0473, H3), it is signed out, its passkey gone, while her other browsers stay signed in.
    const phished = new Browser(s.origin);
    const phishedKey = await web.newKey();
    const pp = await phished.call<{ id: string; code: string }>('/auth/api/pair', { present: phishedKey.publicKey });
    const pask = (await (await api(c, '/api/person/server/ask', { address: s.origin, code: pp.body.code })).json()) as { key: string; present: string };
    expect(pask.present).toBe(phishedKey.publicKey);
    expect((await api(c, '/api/person/server/approve', { address: s.origin, code: pp.body.code, key: pask.key })).status).toBe(200);
    const pin = await phished.call<{ state: string; options: never }>(`/auth/api/pair/${pp.body.id}`);
    expect((await phished.call(`/auth/api/pair/${pp.body.id}/passkey`, { response: phished.passkeys.create(pin.body.options, s.origin) })).status).toBe(200);
    expect((await phished.call('/auth/api/me')).status).toBe(200);
    expect((await s.web!.seats.passkeys(seat)).find((p) => p.present === phishedKey.publicKey)).toBeTruthy();
    expect((await api(c, '/api/person/revoke', { key: phishedKey.publicKey })).status).toBe(200);
    await until(async () => {
      await s.web!.seats.sweepNow();
      return (await phished.call('/auth/api/me')).status === 401;
    }, 30_000, 'the browser removed signed out');
    expect((await s.web!.seats.passkeys(seat)).some((p) => p.present === phishedKey.publicKey)).toBe(false);
    expect((await other.call('/auth/api/me')).status).toBe(200);

    // Removed by Cy, from her app (Remove… beside it in Settings › You, 0433): its key revoked, the seat is removed and
    // signed out, as one blocked is (0453, M1), not left signed in with its copies.
    process.env.KURAA_PERSON = cyFile;
    expect((await api(c, '/api/person/revoke', { key: ask.key })).status).toBe(200);
    await until(async () => {
      await s.web!.seats.sweepNow();
      return !s.web!.seats.list().length;
    }, 30_000, 'the removed seat ended');
    expect((await other.call('/hub/api/workspaces')).status).toBe(401);
    await until(() => !otherFeed.open(), 20_000, 'the removed seat’s WebSocket closed');
  }, 240_000);

  it('lets someone with only a browser join from a link, their identity and keys made and sealed in it, sign changes there, and recover there', async () => {
    const { h: a, person: ada } = await desktop('Ada');
    const s = await server();
    await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    const browser = new Browser(s.origin);

    // A link for a workspace the server does not hold, or none: refused.
    expect((await browser.call('/auth/api/join', { invitation: 'nonsense', name: 'Bo' })).status).toBe(400);
    const invitation = await a.host.peers!.inviteLink({ hours: 24, once: true });
    const start = await browser.call<{ ask: string; seatKey: string; options: { hints?: string[]; authenticatorSelection: { authenticatorAttachment?: string } } }>('/auth/api/join', { invitation, name: 'Bo' });
    expect(start.status).toBe(200);
    // Not on a shared computer: the passkey may be kept on this one.
    expect(start.body.options.authenticatorSelection.authenticatorAttachment).toBeUndefined();
    // His browser (0174, step 2): his identity, recovery key and present key made there; the seat's key vouched for, marked.
    const identity = await web.newKey();
    const recovery = await web.newKey();
    const present = await web.newKey();
    const icp = await web.incept(identity, recovery.publicKey);
    const id = await web.identityId(icp);
    const seatVouch = await web.vouchFor(identity, id, [icp], 'Bo', start.body.seatKey, true);
    const pv = await web.vouchPresent(identity, id, [icp], 'Bo', present);
    const presentWord = { key: pv.key, proof: pv.proof, keyProof: pv.keyProof };
    const response = browser.passkeys.create(start.body.options as never, s.origin);
    // Not marked held: refused.
    const { held: _held, ...unmarked } = seatVouch;
    expect((await browser.call('/auth/api/join/finish', { ask: start.body.ask, response, events: [icp], seatVouch: unmarked, present: presentWord })).status).toBe(400);
    const again = await browser.call<{ ask: string; seatKey: string; options: never }>('/auth/api/join', { invitation, name: 'Bo' });
    const seatVouch2 = await web.vouchFor(identity, id, [icp], 'Bo', again.body.seatKey, true);
    const joined = await browser.call<{ name: string; credential: string }>('/auth/api/join/finish', { ask: again.body.ask, response: browser.passkeys.create(again.body.options, s.origin), events: [icp], seatVouch: seatVouch2, present: presentWord });
    expect(joined.status).toBe(200);
    expect(joined.body.name).toBe('Bo');
    // The server never had a secret half: no identity of his kept there.
    const seat = s.web!.seats.list().find((e) => e.person === id)!;
    expect(seat.kind).toBe('browser');
    expect(existsSync(join(s.data, 'seats', seat.id, 'person.json'))).toBe(false);
    for (const secret of [identity.secretKey, recovery.secretKey, present.secretKey]) expect(filesWith(secret.slice(0, 64), join(s.data, 'seats'))).toEqual([]);
    await until(async () => (await a.host.peers!.people()).people.some((p) => p.name === 'Bo'), 20_000, 'Bo in the workspace');
    const list = await browser.call<{ workspaces: { id: string }[] }>('/hub/api/workspaces');
    expect(list.body.workspaces.length).toBe(1);
    const wid = list.body.workspaces[0]!.id;
    expect((await browser.call<{ name: string; kind: string }>('/auth/api/me')).body).toMatchObject({ name: 'Bo', kind: 'browser' });
    expect((await browser.call<string>('/')).body).toContain('&quot;keys&quot;:true');
    // His keys, sealed by his passkey in his browser: kept, unread, for that passkey alone.
    const prf = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const sealed = await web.seal(await web.sealingKey(prf), { v: 1, id, identity: identity.secretKey, present: present.secretKey });
    expect((await browser.call('/auth/api/vault', { credential: 'not-his', sealed })).status).toBe(400);
    // Sealed some minutes after joining (0473 M5: he saved his recovery key first): taken for the passkey he joined with,
    // the first time; sealed again for it, or for another, only once he confirms it is him.
    const sessionsFile = join(s.data, 'seats', seat.id, 'sessions.json');
    const aged = (JSON.parse(readFileSync(sessionsFile, 'utf8')) as { verified?: number }[]).map((x) => ({ ...x, verified: Date.now() - 6 * 60_000 }));
    writeFileSync(sessionsFile, JSON.stringify(aged));
    forgetKept(s.web!.seats);
    expect((await browser.call('/auth/api/me')).body).toMatchObject({ confirmed: false });
    expect((await browser.call('/auth/api/vault', { credential: 'not-his', sealed })).status).toBe(403);
    expect((await browser.call('/auth/api/vault', { credential: joined.body.credential, sealed })).status).toBe(200);
    expect((await browser.call('/auth/api/vault', { credential: joined.body.credential, sealed })).status).toBe(403);
    expect((await browser.call('/auth/api/vault')).body).toEqual({ present: [present.publicKey], sealed: { [joined.body.credential]: sealed } });

    // A change to the workspace: built by his seat, signed in his browser by his present key once he confirms it.
    await until(async () => (await browser.call<{ present?: boolean }>(`/w/${wid}/api/rules`)).body.present === true, 30_000, 'Bo’s seat held, his present key signing');
    const audience = [ada.id, id].sort();
    const asking = browser.call(`/w/${wid}/api/audience`, { path: 'notes.md', audience });
    const asked = await until(async () => (await browser.call<{ asked: { id: string; messages: Record<string, string>; what: string }[] }>('/hub/api/signing')).body.asked[0], 10_000, 'the change waiting for his key');
    const message = Buffer.from(asked.messages[present.publicKey]!, 'hex');
    expect(asked.what).toBe('Change who reads a file or folder');
    // Another key's signature: refused; his: the change made.
    const wrong = await web.newKey();
    expect((await browser.call(`/hub/api/signing/${asked.id}`, { key: wrong.publicKey, signature: await web.sign(message, wrong) })).status).toBe(400);
    expect((await browser.call(`/hub/api/signing/${asked.id}`, { key: present.publicKey, signature: await web.sign(message, present) })).status).toBe(200);
    expect((await asking).status).toBe(200);
    await until(async () => {
      const r = (await (await fetch(`${a.url}/api/access?path=notes.md`, { headers: { authorization: `Bearer ${a.token}` } })).json()) as { readers?: { audience: string[] } | null };
      return JSON.stringify([...(r.readers?.audience ?? [])].sort()) === JSON.stringify(audience);
    }, 30_000, 'who reads notes.md, as Bo said, on Ada’s computer');
    // Cancelled: nothing changed.
    const cancelled = browser.call<{ error: string }>(`/w/${wid}/api/audience`, { path: 'notes.md', audience: [...audience, 'admins'] });
    const second = await until(async () => (await browser.call<{ asked: { id: string }[] }>('/hub/api/signing')).body.asked[0], 10_000, 'the second change waiting');
    expect((await browser.call(`/hub/api/signing/${second.id}`, { refuse: true })).status).toBe(200);
    expect((await cancelled).body.error).toContain('Not confirmed with your passkey');

    // His passkey lost: his recovery key, in his browser (it never comes here), makes a new identity key of itself.
    const line = recoveryLine('Bo', recovery, [icp]);
    const fresh = new Browser(s.origin);
    const was = JSON.parse(Buffer.from(line.slice('kuraa-recovery:'.length), 'base64url').toString('utf8')) as { secretKey: string; events: web.KeyEvent[] };
    const key = await web.keyFromSecret(was.secretKey);
    const { seatKey } = (await fresh.call<{ seatKey: string }>('/auth/api/recover/seat', { id })).body;
    expect(seatKey).toBe(again.body.seatKey);
    const next = await web.newKey();
    const present2 = await web.newKey();
    const events = [...was.events, await web.rotate(was.events, key, next.publicKey, [seatKey])];
    const pv2 = await web.vouchPresent(key, id, events, 'Bo', present2);
    // On a shared computer (0173): the new passkey asked for on a phone or a security key, not kept on it.
    const r = await fresh.call<{ ask: string; options: never; name: string }>('/auth/api/recover', { events, seatVouch: await web.vouchFor(key, id, events, 'Bo', seatKey, true), present: { key: pv2.key, proof: pv2.proof, keyProof: pv2.keyProof }, shared: true });
    expect(r.status).toBe(200);
    expect(r.body.options).toMatchObject({ hints: ['hybrid'], authenticatorSelection: { authenticatorAttachment: 'cross-platform' } });
    // Asked, not yet taken (0453, H3): until the new passkey is made nothing changes, his old sign-in still good, and a
    // recovery begun again (the page closed, the passkey refused) is taken as the first would have been.
    expect((await browser.call('/auth/api/me')).status).toBe(200);
    const begun = await new Browser(s.origin).call('/auth/api/recover', { events, seatVouch: await web.vouchFor(key, id, events, 'Bo', seatKey, true), present: { key: pv2.key, proof: pv2.proof, keyProof: pv2.keyProof } });
    expect(begun.status).toBe(200);
    const finished = await fresh.call<{ credential: string }>('/auth/api/recover/finish', { ask: r.body.ask, response: fresh.passkeys.create(r.body.options, s.origin) });
    expect(finished.status).toBe(200);
    expect(finished.headers.get('set-cookie')).toMatch(/SameSite=Lax$/);
    expect((await fresh.call('/auth/api/me')).body).toMatchObject({ name: 'Bo', shared: true, kind: 'browser' });
    // Its new present key; the old sealings gone with the old passkeys.
    expect((await fresh.call('/auth/api/vault')).body).toEqual({ present: [present2.publicKey], sealed: {} });
    // On a shared computer, his keys sealed for the passkey made there as he recovered, and for no other; and no
    // passkey added from it.
    expect((await fresh.call('/auth/api/vault', { credential: 'another', sealed })).status).toBe(403);
    expect((await fresh.call('/auth/api/vault', { credential: finished.body.credential, sealed })).status).toBe(200);
    expect((await fresh.call('/auth/api/passkeys', {})).status).toBe(403);
    // Everywhere he was signed in is signed out, and the old passkey no longer signs in.
    expect((await browser.call('/auth/api/me')).status).toBe(401);
    const q = await browser.call<{ ask: string; options: never }>('/auth/api/signin', {});
    expect((await browser.call('/auth/api/signin/finish', { ask: q.body.ask, response: browser.passkeys.get(q.body.options, s.origin) })).status).toBe(403);
    // The recovery key, used, does not work again: the log here has gone on past it.
    const stale = [...was.events, await web.rotate(was.events, key, (await web.newKey()).publicKey, [seatKey])];
    expect((await new Browser(s.origin).call('/auth/api/recover', { events: stale, seatVouch: await web.vouchFor(key, id, stale, 'Bo', seatKey, true), present: { key: pv2.key, proof: pv2.proof, keyProof: pv2.keyProof } })).status).toBe(400);
  }, 240_000);

  it('takes an identity a server kept (0170) into the browser with its recovery key, the server’s copy gone (0174)', async () => {
    // A seat from 0.15: its person's identity made and kept on the server, committed to a recovery key the browser made.
    const data = tmp('data');
    const seatId = 'ab12cd34ef56ab78';
    const dir = join(data, 'seats', seatId);
    mkdirSync(dir, { recursive: true });
    const recovery = await web.newKey();
    const keys = await personKeys();
    const kept = await keys.createPersonFor('Dee', recovery.publicKey, join(dir, 'person.json'));
    const seatKey = crypto.keyPair();
    writeFileSync(join(dir, 'signing.json'), JSON.stringify({ publicKey: seatKey.publicKey.toString('hex'), secretKey: seatKey.secretKey.toString('hex') }));
    writeFileSync(join(data, 'seats', 'index.json'), JSON.stringify([{ id: seatId, person: kept.id, name: 'Dee', kind: 'held', created: Date.now() }]));
    const s = await server(data);
    const browser = new Browser(s.origin);
    // Her recovery key, in her browser: a new identity key of itself, the server's copy no longer hers.
    const line = recoveryLine('Dee', recovery, kept.events);
    const was = JSON.parse(Buffer.from(line.slice('kuraa-recovery:'.length), 'base64url').toString('utf8')) as { secretKey: string; events: web.KeyEvent[] };
    const key = await web.keyFromSecret(was.secretKey);
    const { seatKey: found } = (await browser.call<{ seatKey: string }>('/auth/api/recover/seat', { id: kept.id })).body;
    expect(found).toBe(seatKey.publicKey.toString('hex'));
    const present = await web.newKey();
    const events = [...was.events, await web.rotate(was.events, key, (await web.newKey()).publicKey, [found])];
    const pv = await web.vouchPresent(key, kept.id, events, 'Dee', present);
    const r = await browser.call<{ ask: string; options: never }>('/auth/api/recover', { events, seatVouch: await web.vouchFor(key, kept.id, events, 'Dee', found, true), present: { key: pv.key, proof: pv.proof, keyProof: pv.keyProof } });
    expect(r.status).toBe(200);
    expect((await browser.call('/auth/api/recover/finish', { ask: r.body.ask, response: browser.passkeys.create(r.body.options, s.origin) })).status).toBe(200);
    expect((await browser.call('/auth/api/me')).body).toMatchObject({ name: 'Dee', kind: 'browser' });
    expect(existsSync(join(dir, 'person.json'))).toBe(false);
    expect(filesWith(kept.secretKey!.toString('hex').slice(0, 64), join(data, 'seats'))).toEqual([]);
    expect(s.web!.seats.get(seatId)?.kind).toBe('browser');
  }, 120_000);

  it('tells no one but whoever can recover an identity whether it has a place here', async () => {
    const s = await server();
    const browser = new Browser(s.origin);
    // Someone's identity, a place for which this server does not keep: answered as one it keeps, the same each time.
    const recovery = await web.newKey();
    const keys = await personKeys();
    const someone = await keys.createPersonFor('Eve', recovery.publicKey, join(tmp('eve'), 'person.json'));
    const first = await browser.call<{ seatKey: string }>('/auth/api/recover/seat', { id: someone.id });
    expect(first.status).toBe(200);
    expect(first.body.seatKey).toMatch(/^[0-9a-f]{64}$/);
    expect((await new Browser(s.origin).call<{ seatKey: string }>('/auth/api/recover/seat', { id: someone.id })).body.seatKey).toBe(first.body.seatKey);
    expect((await browser.call('/auth/api/recover/seat', { id: 'not-an-id' })).status).toBe(400);
    // Her recovery key says it: then she is told.
    const line = recoveryLine('Eve', recovery, someone.events);
    const was = JSON.parse(Buffer.from(line.slice('kuraa-recovery:'.length), 'base64url').toString('utf8')) as { secretKey: string; events: web.KeyEvent[] };
    const key = await web.keyFromSecret(was.secretKey);
    const events = [...was.events, await web.rotate(was.events, key, (await web.newKey()).publicKey, [first.body.seatKey])];
    const pv = await web.vouchPresent(key, someone.id, events, 'Eve', await web.newKey());
    const r = await browser.call<{ error: string }>('/auth/api/recover', { events, seatVouch: await web.vouchFor(key, someone.id, events, 'Eve', first.body.seatKey, true), present: { key: pv.key, proof: pv.proof, keyProof: pv.keyProof } });
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('This recovery cannot be taken here');
  }, 60_000);

  it('counts against an address only what guesses or costs at signing in: a page waiting for its code asks as often as it likes', async () => {
    const s = await server();
    const b = new Browser(s.origin);
    const pair = await b.call<{ id: string }>('/auth/api/pair', {});
    // Every second and a half for ten minutes would be 400; two people behind one address, pairing at once, twice that.
    for (let i = 0; i < 80; i++) expect((await b.call(`/auth/api/pair/${pair.body.id}`)).status).toBe(200);
    // Given up for a new code (0473 L12): withdrawn, so nothing approves it now.
    expect((await b.call(`/auth/api/pair/${pair.body.id}`, undefined, { method: 'DELETE' })).status).toBe(200);
    expect((await b.call(`/auth/api/pair/${pair.body.id}`)).status).toBe(404);
    expect((await b.call('/auth/api/info')).status).toBe(200);
    // What guesses still is counted: a passkey's question asked too often, from one address, is refused.
    const asked: number[] = [];
    for (let i = 0; i < 61; i++) asked.push((await b.call('/auth/api/signin', {})).status);
    expect(asked.slice(0, 58).every((x) => x === 200)).toBe(true);
    expect(asked.at(-1)).toBe(429);
  }, 60_000);

  it('starts a seat again only once it has stopped: never a hub closing handed out, nor two on its folder (0174)', async () => {
    const data = tmp('data');
    const seatId = 'cd34ef56ab78cd90';
    const dir = join(data, 'seats', seatId);
    mkdirSync(dir, { recursive: true });
    const kept = await (await personKeys()).createPersonFor('Eve', (await web.newKey()).publicKey, join(dir, 'person.json'));
    const seatKey = crypto.keyPair();
    writeFileSync(join(dir, 'signing.json'), JSON.stringify({ publicKey: seatKey.publicKey.toString('hex'), secretKey: seatKey.secretKey.toString('hex') }));
    writeFileSync(join(data, 'seats', 'index.json'), JSON.stringify([{ id: seatId, person: kept.id, name: 'Eve', kind: 'held', created: Date.now() }]));
    const seats = (await server(data)).web!.seats;
    const first = await seats.open(seatId);
    // Stopped (a key given to it, as a browser signs in: the request answered without waiting), and asked for at once.
    let stopped = false;
    void seats.stop(seatId).then(() => (stopped = true));
    const next = await seats.open(seatId);
    expect(stopped).toBe(true);
    expect(next).not.toBe(first);
    expect((await fetch(`${next.url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${next.token}` } })).status).toBe(200);
  }, 60_000);
});

describe('a server keeping accounts (0611, 0643)', () => {
  it('signs a browser in with an account’s passkey, the identity moved there from the app, approving it as the app would', async () => {
    const mails: Mail[] = [];
    const { h: a } = await desktop('Ada');
    const s = await server(tmp('data'), { accounts: { mailer: async (m) => void mails.push(m) } });
    await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    const { h: c, person: cy, file: cyFile } = await desktop('Cy', await a.host.peers!.inviteLink({ hours: 24, once: true }));
    await until(async () => (await s.hub.hub.workspacesOf(cy.id)).length, 30_000, 'Cy in a workspace on the server');
    const api = (h: RunningHost, path: string, body?: unknown) => fetch(h.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

    // Cy's app moves her identity to an account on the server (the bridge from her control to the server's): its ask
    // approved on the server's page by her address, proved by a passcode, and a passkey made there for the account.
    process.env.KURAA_PERSON = cyFile;
    const browser = new Browser(s.origin);
    expect((await browser.call<{ accounts: unknown }>('/auth/api/info')).body.accounts).toMatchObject({ passkeys: true });
    const secret = randomBytes(24).toString('base64url');
    const hash = createHash('sha256').update(secret).digest('hex');
    const ask = (await (await api(c, '/api/person/account/ask', { server: s.origin, for: 'move-in', hash })).json()) as { id: string };
    const passcode = await browser.call<{ id: string }>('/auth/api/account/passcode', { email: 'cy@example.org' });
    const code = /\b(\d{3} \d{3})\b/.exec(mails.at(-1)!.text)![1]!.replace(' ', '');
    const { body: { proof } } = await browser.call<{ proof: string }>('/auth/api/account/confirm', { id: passcode.body.id, code });
    const registering = await browser.call<{ challenge: string; options: never }>('/auth/api/account/passkey/new', { proof });
    const approvedHere = await browser.call<{ code: string }>('/auth/api/account/passkey/made', { challenge: registering.body.challenge, response: browser.passkeys.create(registering.body.options, s.origin), proof, app: ask.id });
    expect(approvedHere.status).toBe(200);
    const moved = await api(c, '/api/person/account/move-in', { server: s.origin, grant: { ask: ask.id, code: approvedHere.body.code, secret } });
    expect(moved.status).toBe(200);
    expect(((await moved.json()) as { person: { identity: { keyHere: string | null } } }).person.identity.keyHere).toBeNull();

    // The browser signs in with that passkey: approved by the identity the server keeps, as the app would approve its
    // code, the passkey signing in to her place here from then on.
    const pair = await browser.call<{ id: string; code: string }>('/auth/api/pair', {});
    const use = async () => {
      const asked = await browser.call<{ challenge: string; options: never }>('/auth/api/account/passkey/use', {});
      return browser.call<{ state: string; name: string; credential: string; error?: string }>('/auth/api/account/passkey/used', { challenge: asked.body.challenge, response: browser.passkeys.get(asked.body.options, s.origin), pair: pair.body.id });
    };
    const signedIn = await use();
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toMatchObject({ state: 'account', name: 'Cy', credential: browser.passkeys.credentials[0]!.id.toString('base64url') });
    expect(mails.at(-1)!.subject).toBe('A browser signed in to your account on Test server');
    expect((await browser.call('/')).status).toBe(200);
    // Once only: the code is spent.
    expect((await use()).status).toBe(404);
    // Signed out, the same passkey signs in to her place as any seat's passkey.
    browser.cookie = '';
    const again = await browser.call<{ ask: string; options: never }>('/auth/api/signin', {});
    expect((await browser.call('/auth/api/signin/finish', { ask: again.body.ask, response: browser.passkeys.get(again.body.options, s.origin) })).status).toBe(200);
    expect((await browser.call('/')).status).toBe(200);
  }, 90_000);
});
