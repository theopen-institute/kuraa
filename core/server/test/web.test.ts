// A server's web side (0170): signing in from a browser, to a server device of one's own. Passkeys from a software
// authenticator (softAuthenticator.ts), as a browser would answer; the server's own page's origin on every request
// that changes something, as a browser sends it.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { joinWorkspace, personKeys, startHost, type Person, type RunningHost } from '../../host/test/kuraa-host.js';
import { keepVouched } from '../../host/src/peers/holder.js';
import { vouchFor } from '../../host/src/peers/person.js';
import { loadServerTalk, type AddRequest } from '../../host/src/serverAdmin.js';
import { boxKeys, openSealedTo, xwingKeys } from '../../host/src/boxKey.js';
import { serverAt } from '../../host/src/serverDevice.js';
import { readXwingStatement } from '../../host/src/peers/xwingNamed.js';
import { carriable, spaceKeyRecordKey } from '../../host/src/peers/spaceKeys.js';
import { everyoneSpace } from '../../host/src/peers/policy.js';
import { joinServer, startServer, type RunCode, type RunningServer } from '../src/index.js';
import { hashText } from '../../kernel/src/index.js';
import { codeFeatures, codeManifests, standardFeatures, standardManifests } from '@kuraa-writer/own-components/node';
import { sentWithPrf, SoftAuthenticator } from './softAuthenticator.js';
import type { Mail } from '../src/mail.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
let testnet: Testnet;
const dirs: string[] = [];
const running: { close(): Promise<void> }[] = [];
const log = process.env.PEER_LOG ? (m: string) => console.log(m) : undefined;

const before = process.env.KURAA_PERSON;
beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const r of running.splice(0).reverse()) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  // The tests' own again, never none: a server started after would write in this computer's real ~/.kuraa.
  process.env.KURAA_PERSON = before;
});

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-web-${name}-`));
  dirs.push(d);
  return d;
};

async function until<T>(cond: () => T | Promise<T>, ms = 20_000, what = 'condition'): Promise<NonNullable<T>> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    // A check that does not answer (a request to a server device that is starting) waited for no longer than the rest
    // of the time: said as this wait running out, not as the test's limit, which names nothing.
    const asked = Promise.resolve().then(cond);
    asked.catch(() => undefined);
    let timer: NodeJS.Timeout | undefined;
    const v = await Promise.race([asked, new Promise<null>((done) => (timer = setTimeout(done, Math.max(0, end - Date.now()), null)))]).finally(() => clearTimeout(timer));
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

async function desktop(name: string, invitation?: string, features?: { features: unknown[]; manifests: readonly unknown[] }, o: { sealed?: boolean } = {}): Promise<{ h: RunningHost; person: Person; file: string; signing: { publicKey: Buffer; secretKey: Buffer } }> {
  const file = join(tmp('person'), 'person.json');
  const person = await (await personKeys()).createPerson(name, file);
  // Its keys beside its person's file, its box key among them (its statement as a device, 0702, 0712).
  const keys = new (await personKeys()).PersonKeys(file);
  const signing = crypto.keyPair();
  let dir: string;
  if (invitation) {
    dir = join(tmp(name.toLowerCase()), 'w');
    await joinWorkspace({ dir, invitation, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000, person, signing, keys });
  } else {
    dir = tmp(name.toLowerCase());
    git(dir, 'init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, '-c', `user.name=${name}`, '-c', 'user.email=x@example.org', 'commit', '-q', '-m', 'Initial');
  }
  // managePerson: its owner's identity, as the desktop app's host has it (read from KURAA_PERSON, set where used); its
  // peers started with its own keys, its file KURAA_PERSON while they start (0719).
  const was = process.env.KURAA_PERSON;
  process.env.KURAA_PERSON = file;
  try {
    const h = await startHost({ dir, invites: {}, managePerson: true, timings, peers: { bootstrap: testnet.bootstrap as never, signing, person, ...(o.sealed ? {} : { unsealed: true }) }, ...(features ? { features: features.features as never, manifests: features.manifests as never } : {}) });
    running.push(h);
    await h.host.peersForInvites();
    return { h, person, file, signing };
  } finally {
    if (was === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = was;
  }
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

async function server(data = tmp('data'), o: { accounts?: { mailer: (m: Mail) => Promise<void> }; runCode?: RunCode } = {}): Promise<RunningServer & { origin: string }> {
  const { runCode, ...more } = o;
  const port = await freePort();
  const s = await startServer({
    data, port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never, log, ...(runCode ? { runCode } : {}),
    // The accounts' key kept beside the data in a test, never in the user's config (0702).
    web: { domain: 'localhost', behindProxy: true, port, staticDir: webClient(), name: 'Test server', serverDeviceTimings: timings, ...more, ...(more.accounts ? { accounts: { ...more.accounts, keyFile: join(data, '..', 'accounts.key') } } : {}) },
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
    const r = await fetch(this.origin + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(sentWithPrf(body)), redirect: 'manual' });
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

/** A server device's sessions, changed on the disk by the test: read from it again (they are read once and kept, 0613 2H). */
function forgetKept(serverDevices: object): void {
  (serverDevices as { lists: Map<string, unknown> }).lists.clear();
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

  it('signs in someone with the Kuraa app, who made the server one of their devices (0702), to a server device holding what they read', async () => {
    const { h: a, person: ada } = await desktop('Ada');
    // Code run with a test engine, for the server's own person: none, as a server has none; its server devices run their
    // own person's (0073, step 4b).
    const fixtures = join(import.meta.dirname, '../../host/test/fixtures');
    const s = await server(undefined, { runCode: { engines: ['echo'], environment: 'fake', for: 'own', components: [join(fixtures, 'echo-engine'), join(fixtures, 'environments')] } });
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    const { h: c, person: cy, file: cyFile, signing: cySigning } = await desktop('Cy', await a.host.peers!.inviteLink({ hours: 24, once: true }), { features: [...standardFeatures, ...codeFeatures], manifests: [...standardManifests, ...codeManifests] });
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

    // Cy's app (her host, with her identity here) makes the server one of her devices by its address (0702): its server device's
    // key vouched for as hers, and a link, good once, that makes a passkey in the browser it is opened in.
    process.env.KURAA_PERSON = cyFile;
    const device = await api(c, '/api/person/server/device', { address: s.origin });
    expect(device.status).toBe(201);
    const { link, name: serverName } = (await device.json()) as { link: string; name: string };
    expect(serverName).toBe('Test server');
    expect(link.startsWith(`${s.origin}/auth/device#`)).toBe(true);
    const token = link.split('#')[1]!;
    const asked = await browser.call<{ ask: string; options: never; name: string }>('/auth/api/device', { token });
    expect(asked.body.name).toBe('Cy');
    const made = await browser.call('/auth/api/device/finish', { ask: asked.body.ask, response: browser.passkeys.create(asked.body.options, s.origin) });
    expect(made.status).toBe(200);
    expect(made.headers.get('set-cookie')).toMatch(/^__Host-kuraa=[0-9a-f]{16}\.[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict/);
    // A link is good once.
    expect((await new Browser(s.origin).call('/auth/api/device', { token })).status).toBe(404);
    // Her server device's key is hers as a device is (0702): unmarked, not a key a server holds.
    const serverDeviceKey = await s.web!.serverDevices.signingKey(s.web!.serverDevices.byPerson(cy.id)!.id);
    expect((await s.web!.serverDevices.vouched(s.web!.serverDevices.byPerson(cy.id)!.id))?.held).toBeUndefined();

    // A device of Cy's without her identity's key makes no server hers: the device keeping it does.
    const personKeysNow = await personKeys();
    const phoneFile = join(tmp('person'), 'person.json');
    const phoneKey = crypto.keyPair();
    await keepVouched(personKeysNow.vouchFor(cy, phoneKey.publicKey.toString('hex'), 'Phone'), { key: phoneKey, pending: true }, phoneFile);
    process.env.KURAA_PERSON = phoneFile;
    const fromPhone = await api(c, '/api/person/server/device', { address: s.origin });
    expect(fromPhone.status).toBe(409);
    expect(((await fromPhone.json()) as { error: string }).error).toContain('identity key is on another device');
    // Nor is a code approved any more: the page's code and the app's approval are gone (0702).
    expect((await browser.call('/auth/api/pair', {})).status).toBe(404);
    expect((await fetch(`${s.origin}/auth/api/approve/maple-guitar-sunset-ocean`)).status).not.toBe(200);
    process.env.KURAA_PERSON = cyFile;

    // Signed in: the app, its page saying who; her server device holds the workspace, copied from the server's, with the plan.
    const app = await browser.call<string>('/');
    expect(app.status).toBe(200);
    // With the server device's id (0173): whose storage in the browser the page uses.
    const serverDevice = /^__Host-kuraa=([0-9a-f]{16})\./.exec(browser.cookie)![1]!;
    expect(app.body).toContain(`<meta name="kuraa-signed-in" content="{&quot;name&quot;:&quot;Cy&quot;,&quot;server&quot;:&quot;Test server&quot;,&quot;serverDevice&quot;:&quot;${serverDevice}&quot;}" />`);
    const list = await until(async () => {
      const r = await browser.call<{ workspaces: { id: string; opening?: boolean }[] }>('/hub/api/workspaces');
      return r.body.workspaces?.length && !r.body.workspaces[0]!.opening ? r.body.workspaces : null;
    }, 30_000, 'the workspace in Cy’s server device');
    const tree = await until(async () => {
      const r = await browser.call<{ files: { path: string }[] }>(`/w/${list[0]!.id}/api/tree`);
      return r.body.files?.some((f) => f.path === 'plan.md') ? r.body.files : null;
    }, 30_000, 'the plan in Cy’s server device');
    expect(tree.map((f) => f.path)).toContain('notes.md');
    // Its keys sealed by her passkey (0709): each file keeps only its public half; the secrets in keys.json, sealed.
    const serverDeviceDir = join(s.data, 'server-devices', serverDevice);
    const keyFile = (f: string) => JSON.parse(readFileSync(join(serverDeviceDir, f), 'utf8')) as { secretKey?: string; keyStore?: string };
    expect(keyFile('signing.json')).toMatchObject({ publicKey: serverDeviceKey, keyStore: `seat/${serverDevice}/signing/${serverDeviceKey}` });
    expect(keyFile('signing.json').secretKey).toBeUndefined();
    expect(keyFile('box.json').secretKey).toBeUndefined();
    // Its X-Wing key too, made with the others and named as it was made (0779): sealed as they are.
    expect(keyFile('xwing.json').secretKey).toBeUndefined();
    expect(keyFile('xwing.json').keyStore).toMatch(new RegExp(`^seat/${serverDevice}/`));
    const devices = readdirSync(join(serverDeviceDir, 'devices'));
    expect(devices.length).toBeGreaterThan(0);
    for (const f of devices) expect(keyFile(join('devices', f)).secretKey).toBeUndefined();
    const sealedKeys = Object.values(JSON.parse(readFileSync(join(serverDeviceDir, 'keys.json'), 'utf8')) as Record<string, string>);
    expect(sealedKeys.length).toBeGreaterThanOrEqual(2 + devices.length);
    expect(sealedKeys.every((v) => v.startsWith('vault1:'))).toBe(true);
    // Stopped, nothing opens it but her: not the server by itself; her session's cookie, which wraps its vault key, does.
    // And her copy sealed as it stops (0073, step 4b): nothing of hers plain on the disk; opened again as she comes back.
    writeFileSync(join(serverDeviceDir, 'workspaces', 'kept-sealed.txt'), 'only in her copy');
    await s.web!.serverDevices.stop(serverDevice);
    for (const n of ['workspaces', 'you', 'credentials']) expect(existsSync(join(serverDeviceDir, n))).toBe(false);
    const sealedCopy = readFileSync(join(serverDeviceDir, 'copy.sealed'));
    expect(sealedCopy.includes('Friday')).toBe(false);
    expect(sealedCopy.includes('only in her copy')).toBe(false);
    await expect(s.web!.serverDevices.open(serverDevice)).rejects.toThrow(/Sign in again with a passkey to open your keys/);
    // Opened by a computer of hers, no browser (0073, step 4b): its key, sealed for her computer's box key as it stopped
    // (to the X-Wing key her identity named for it: 0755), asked for as that computer, opened there, and given back for
    // it to start with.
    const cyBox = await boxKeys(cyFile);
    const sealedFor = (JSON.parse(readFileSync(join(serverDeviceDir, 'vault.json'), 'utf8')) as { devices?: Record<string, string> }).devices ?? {};
    expect(Object.keys(sealedFor)).toContain(cyBox.publicKey.toString('hex'));
    const line = await serverAt(s.origin);
    const asCyComputer = { name: cy.name, events: cy.events, secretKey: null, device: { key: cySigning, vouched: vouchFor(cy, cySigning.publicKey.toString('hex'), 'Cy', { box: cyBox.publicKey.toString('hex') }) } };
    const { askServer } = await loadServerTalk();
    const ask = (request: AddRequest) => askServer(line.at, request, { bootstrap: testnet.bootstrap as never, name: line.name, as: asCyComputer });
    const sealedVault = await ask({ t: 'device-vault' });
    expect(sealedVault.t).toBe('device-vault');
    const vault = (sealedVault as { vault: string }).vault;
    expect(() => openSealedTo(cyBox, vault, 'kuraa-server-device-vault')).toThrow(/box key/);
    const opened = openSealedTo(await xwingKeys(cyFile), vault, 'kuraa-server-device-vault');
    expect(opened).toBeTruthy();
    // Another key opens nothing; hers starts it, her copy opened.
    await expect(ask({ t: 'device-open', vault: randomBytes(32).toString('hex') })).rejects.toThrow(/That key doesn’t open your keys here/);
    expect(await ask({ t: 'device-open', vault: opened!.toString('hex') })).toMatchObject({ t: 'device-open' });
    expect(readFileSync(join(serverDeviceDir, 'workspaces', 'kept-sealed.txt'), 'utf8')).toBe('only in her copy');
    // Opened, it runs her code with the server's engines (0073, step 4b), for her devices: her computer, which runs none,
    // asks it, and has it done there.
    await until(async () => (await c.host.work.runningFor('echo')).some((d) => d.own && d.online), 30_000, 'her server device’s offer to run echo heard');
    expect((await api(c, '/api/files', { path: 'counts.Rmd', content: '# Counts\n\n```{echo count}\ncrabs\n```\n' })).status).toBe(201);
    const ran = await api(c, '/api/runs', { path: 'counts.Rmd', engine: 'echo', code: 'crabs', chunk: { label: 'count', index: 0, codeHash: hashText('crabs') }, by: { name: 'Cy', color: '#336699' } });
    expect(ran.status, ran.status === 202 ? '' : await ran.clone().text()).toBe(202);
    const runId = ((await ran.json()) as { id: string }).id;
    // Shown on her computer as run elsewhere (by the device's remote there), what the echo said with it.
    const done = await until(async () => (((await (await api(c, '/api/runs?path=counts.Rmd')).json()) as { runs: { id: string; state: string; device?: string; outputs: { text?: string }[] }[] }).runs).find((r) => r.id === runId && r.state === 'done') ?? null, 30_000, 'Cy’s run done on her server device');
    expect(done.device).toBeTruthy();
    expect(done.outputs[0]?.text).toContain('echo crabs');
    await s.web!.serverDevices.open(serverDevice);
    await s.web!.serverDevices.stop(serverDevice);
    expect(existsSync(join(serverDeviceDir, 'workspaces'))).toBe(false);
    expect((await browser.call('/hub/api/workspaces')).status).toBe(200);
    expect(readFileSync(join(serverDeviceDir, 'workspaces', 'kept-sealed.txt'), 'utf8')).toBe('only in her copy');
    expect(existsSync(join(serverDeviceDir, 'copy.sealed'))).toBe(false);
    // Her server device is one of her computers, to Ada.
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.person === 'Cy' && d.name === 'On Test server'), 20_000, 'Cy’s server device, on Ada’s computer');
    // Her server device's vouch is in the workspace's records, for Ada (or anyone in it) to read.
    const records = await a.host.peers!.node.identity.records();
    expect(records.find((r) => r.kind === 'vouch' && r.person === cy.id && r.subject === serverDeviceKey)).toBeTruthy();
    // No owner's features in a server device; no workspace made there.
    expect((await browser.call('/hub/api/settings')).status).toBe(403);
    expect((await browser.call('/hub/api/workspaces', { kind: 'new', name: 'Mine' })).status).toBe(403);

    // Her server device is a device of hers (0702), not a key the server holds (0174): it changes who reads what, as her phone would.
    const wid = list[0]!.id;
    const audience = [ada.id, cy.id].sort();
    const changed = await browser.call(`/w/${wid}/api/audience`, { path: 'notes.md', audience });
    expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    // Her edits still count, as hers: they reach Ada's computer.
    expect((await browser.call(`/w/${wid}/api/files`, { path: 'from-the-server.md', content: '# From the server\n' })).status).toBe(201);
    await until(async () => ((await (await api(a, '/api/tree')).json()) as { files: { path: string }[] }).files.some((f) => f.path === 'from-the-server.md'), 30_000, 'Cy’s edit on Ada’s computer');

    // From this server's page alone: a request from another origin, or none, changes nothing.
    expect((await browser.call('/hub/api/workspaces', { kind: 'new', name: 'X' }, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await browser.call('/auth/api/signout-others', {}, { origin: null })).status).toBe(403);

    // Another browser: her passkey (the first browser's, synced) signs in there.
    const other = new Browser(s.origin);
    other.passkeys.credentials.push(...browser.passkeys.credentials);
    const q = await other.call<{ ask: string; options: never }>('/auth/api/signin', {});
    expect((await other.call('/auth/api/signin/finish', { ask: q.body.ask, response: other.passkeys.get(q.body.options, s.origin) })).status).toBe(200);
    expect((await other.call<{ name: string; sessions: number }>('/auth/api/me')).body).toMatchObject({ name: 'Cy', sessions: 2, serverDevice, shared: false });

    // A shared computer (0173): its cookie the browser's to let go of as it closes, its page saying nothing is kept.
    const kiosk = new Browser(s.origin);
    kiosk.passkeys.credentials.push(...browser.passkeys.credentials);
    const k = await kiosk.call<{ ask: string; options: never }>('/auth/api/signin', {});
    const kin = await kiosk.call('/auth/api/signin/finish', { ask: k.body.ask, response: kiosk.passkeys.get(k.body.options, s.origin), shared: true });
    expect(kin.status).toBe(200);
    expect(kin.headers.get('set-cookie')).toMatch(/SameSite=Strict$/);
    expect((await kiosk.call<string>('/')).body).toContain(`&quot;serverDevice&quot;:&quot;${serverDevice}&quot;,&quot;shared&quot;:true}`);
    expect((await kiosk.call('/auth/api/me')).body).toMatchObject({ serverDevice, shared: true });
    // Nothing that would outlast a shared computer's visit, or change her keys, from it: whoever comes to it next while
    // it is signed in cannot add a passkey, nor remove hers.
    const cyPasskey = browser.passkeys.credentials[0]!.id.toString('base64url');
    expect((await kiosk.call('/auth/api/me')).body).toMatchObject({ shared: true, confirmed: false });
    for (const r of [
      await kiosk.call<{ error: string }>('/auth/api/passkeys', {}),
      await kiosk.call<{ error: string }>('/auth/api/passkeys/finish', { ask: 'x', response: {} }),
      await kiosk.call<{ error: string }>(`/auth/api/passkeys/${cyPasskey}`, undefined, { method: 'DELETE' }),
    ]) expect([r.status, r.body.error]).toEqual([403, expect.stringContaining('shared computer')]);
    expect(await s.web!.serverDevices.passkeys(serverDevice)).toHaveLength(1);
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
    const sessionsFile = join(s.data, 'server-devices', serverDevice, 'sessions.json');
    const sessions = JSON.parse(readFileSync(sessionsFile, 'utf8')) as { verified?: number }[];
    writeFileSync(sessionsFile, JSON.stringify(sessions.map((x) => ({ ...x, verified: Date.now() - 6 * 60_000 }))));
    forgetKept(s.web!.serverDevices);
    expect((await other.call('/auth/api/me')).body).toMatchObject({ confirmed: false });
    for (const r of [
      await other.call<{ error: string; confirm: boolean }>('/auth/api/passkeys', {}),
      await other.call<{ error: string; confirm: boolean }>(`/auth/api/passkeys/${cyPasskey}`, undefined, { method: 'DELETE' }),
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

    // Removed by Cy, from her app (Remove… beside it in Settings › You, 0433): its key revoked, the server device is removed and
    // signed out, as one blocked is (0453, M1), not left signed in with its copies.
    process.env.KURAA_PERSON = cyFile;
    expect((await api(c, '/api/person/revoke', { key: serverDeviceKey })).status).toBe(200);
    await until(async () => {
      await s.web!.serverDevices.sweepNow();
      return !s.web!.serverDevices.list().length;
    }, 30_000, 'the removed server device ended');
    expect((await other.call('/hub/api/workspaces')).status).toBe(401);
    await until(() => !otherFeed.open(), 20_000, 'the removed server device’s WebSocket closed');
  }, 240_000);

  it('opens a sealed workspace on the server device someone made one of their devices, by the keys its statement names (0781)', async () => {
    // Ada's workspace sealed, as every new one is (0778): the server carries it and reads nothing of it.
    const { h: a, person: ada } = await desktop('Ada', undefined, undefined, { sealed: true });
    const s = await server();
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), s.data);
    // Sealed: the server holds none of its history.
    await until(() => s.hub.hub.list().length > 0, 30_000, 'the workspace carried by the server');
    expect(existsSync(join(w.path, 'notes.md'))).toBe(false);
    expect(execFileSync('git', ['for-each-ref', 'refs/heads/'], { cwd: w.path, encoding: 'utf8' }).trim()).toBe('');
    const { h: c, person: cy, file: cyFile } = await desktop('Cy', await a.host.peers!.inviteLink({ hours: 24, once: true }));
    await until(async () => (await a.host.peers!.people()).people.length === 2, 20_000, 'Cy in');
    const api = (h: RunningHost, path: string, body?: unknown) => fetch(h.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

    // Cy's app makes the server one of her devices: its box and X-Wing keys, made on the server, named in her identity's
    // statement for it (0702, 0779), kept in its own folder.
    process.env.KURAA_PERSON = cyFile;
    const device = await api(c, '/api/person/server/device', { address: s.origin });
    expect(device.status).toBe(201);
    const token = ((await device.json()) as { link: string }).link.split('#')[1]!;
    // The server's own identity's folder from here on, as a server process has it: never one of Cy's computer's.
    process.env.KURAA_PERSON = join(tmp('server-person'), 'person.json');
    const browser = new Browser(s.origin);
    const asked = await browser.call<{ ask: string; options: never }>('/auth/api/device', { token });
    expect((await browser.call('/auth/api/device/finish', { ask: asked.body.ask, response: browser.passkeys.create(asked.body.options, s.origin) })).status).toBe(200);
    const serverDevice = s.web!.serverDevices.byPerson(cy.id)!.id;
    const workspaces = () => until(async () => {
      const r = await browser.call<{ workspaces: { id: string; opening?: boolean }[] }>('/hub/api/workspaces');
      return r.body.workspaces?.length && !r.body.workspaces[0]!.opening ? r.body.workspaces : null;
    }, 30_000, 'the workspace in Cy’s server device');
    // Signed in, her server device copies the workspace, and says there the X-Wing key Cy's identity named for it: what
    // Ada's computer seals for Cy's devices from then on, it seals for this one too, to that key, which carriers keep.
    const list = await workspaces();
    const serverDeviceKey = await s.web!.serverDevices.signingKey(serverDevice);
    const xwing = (JSON.parse(readFileSync(join(s.data, 'server-devices', serverDevice, 'xwing.json'), 'utf8')) as { publicKey: string }).publicKey;
    await until(async () => (await a.host.peers!.node.identity.sealing()).sealOfKey.get(serverDeviceKey) === xwing, 30_000, 'the server device’s X-Wing key, as Ada’s computer has it');
    // It stops, as it does a while after her last page closed.
    await s.web!.serverDevices.stop(serverDevice);

    // A plan for Ada and Cy alone, in a space: its first version everyone's for a moment, what is written after the
    // space's alone, sealed in Ada's pack log of it, its key sealed to each of Cy's devices.
    expect((await api(a, '/api/files', { path: 'plan.md', content: '# Plan\n\nFriday.\n' })).status).toBe(201);
    expect((await api(a, '/api/audience', { path: 'plan.md', audience: [ada.id, cy.id] })).status).toBe(200);
    writeFileSync(join(a.host.dir, 'plan.md'), '# Plan\n\nFriday, at Cy’s.\n');
    await a.host.serial((turn) => a.host.commitPaths(turn, ['plan.md'], 'Where'));
    const space = execFileSync('git', ['for-each-ref', '--format=%(refname)', 'refs/spaces/'], { cwd: a.host.dir, encoding: 'utf8' }).split('\n').find(Boolean)!.split('/')[2]!;
    // Both of Ada's logs carried whole: the space's, with what she wrote there, and the everyone-space's (0757), with
    // main, whose last commit moves the plan out of main into the space. Waited for on the space's alone, Ada could go
    // away (a busy runner) before the server held main's move: the server device, never shown the plan as the space has
    // it, asked for that block in vain (REQUEST_TIMEOUT, every 30 seconds) until the test's limit ran out.
    const everyone = everyoneSpace(a.host.peers!.node.ws.id);
    const heads = { [space]: `refs/spaces/${space}/heads/main`, [everyone]: 'refs/heads/main' };
    const packLogs = () => JSON.parse(readFileSync(join(a.host.dir, '.git', 'kuraa', 'history', 'pack-logs.json'), 'utf8')) as { mine: Record<string, { binding: { core: string }; refs: Record<string, string> }> };
    await until(() => existsSync(join(a.host.dir, '.git', 'kuraa', 'history', 'pack-logs.json')) && Object.entries(heads).every(([sp, ref]) => packLogs().mine[sp]?.refs.main === git(a.host.dir, 'rev-parse', ref)), 20_000, 'Ada’s changes in her pack logs of the space and of the workspace’s own history');
    const carrier = [...(s.hub.hub as unknown as { hosts: Map<string, RunningHost> }).hosts.values()][0]!;
    await until(async () => {
      for (const sp of Object.keys(heads)) {
        const core = packLogs().mine[sp]!.binding.core;
        const mine = await a.host.peers!.node.sealedPacks.held(core);
        const carried = await carrier.host.peers!.node.sealedPacks.carriedHeld(core);
        // Every block Ada still holds, held by the server too: she lets go of those between her last two snapshots
        // (the everyone-space's log, a moment after), which the server keeps.
        if (!mine || !carried || carried.length !== mine.length || !mine.held.every((i) => carried.held.includes(i))) return false;
        const held = new Set((await carrier.host.peers!.node.spaceKeys.records(sp)).map(spaceKeyRecordKey));
        if (!(await a.host.peers!.node.spaceKeys.records(sp)).filter(carriable).every((r) => held.has(spaceKeyRecordKey(r)))) return false;
      }
      return true;
    }, 30_000, 'Ada’s pack logs carried whole by the server, and their keys');

    // Ada and Cy go away. Her browser starts her server device again, and it has the plan from Ada's sealed pack logs
    // alone: its key opened with the keys its statement names, its own, not the server's.
    await a.close();
    await c.close();
    expect((await workspaces())[0]!.id).toBe(list[0]!.id);
    await until(async () => {
      const r = await browser.call<string>(`/w/${list[0]!.id}/api/files?path=plan.md`);
      return r.status === 200 && String(r.body).includes('at Cy’s');
    }, 60_000, 'the plan in Cy’s server device, from Ada’s sealed pack logs, opened with its own keys');
    // Its limit KURAA_TEST_SLOW's, as its waits are: one that runs out says what it waited for, before the limit does.
  }, 180_000 * SLOW);

  it('counts against an address only what guesses or costs at signing in: a page asking what the server is, as often as it likes', async () => {
    const s = await server();
    const b = new Browser(s.origin);
    for (let i = 0; i < 80; i++) expect((await b.call('/auth/api/info')).status).toBe(200);
    // A link's token guessed is counted, as a passkey's question is.
    expect((await b.call('/auth/api/device', { token: 'x'.repeat(32) })).status).toBe(404);
    // What guesses still is counted: a passkey's question asked too often, from one address, is refused.
    const asked: number[] = [];
    for (let i = 0; i < 61; i++) asked.push((await b.call('/auth/api/signin', {})).status);
    expect(asked.slice(0, 57).every((x) => x === 200)).toBe(true);
    expect(asked.at(-1)).toBe(429);
  }, 60_000);

  it('starts a server device again only once it has stopped: never a hub closing handed out, nor two on its folder (0174)', async () => {
    const data = tmp('data');
    const serverDeviceId = 'cd34ef56ab78cd90';
    const dir = join(data, 'server-devices', serverDeviceId);
    mkdirSync(dir, { recursive: true });
    const keys = await personKeys();
    const eve = await keys.createPersonFor('Eve', crypto.keyPair().publicKey.toString('hex'), join(tmp('eve'), 'person.json'));
    const serverDeviceKey = crypto.keyPair();
    writeFileSync(join(dir, 'signing.json'), JSON.stringify({ publicKey: serverDeviceKey.publicKey.toString('hex'), secretKey: serverDeviceKey.secretKey.toString('hex') }));
    // A server made one of Eve's devices (0702): her identity's word for its key.
    writeFileSync(join(dir, 'vouch.json'), JSON.stringify(keys.vouchFor(eve, serverDeviceKey.publicKey.toString('hex'))));
    writeFileSync(join(data, 'server-devices', 'index.json'), JSON.stringify([{ id: serverDeviceId, person: eve.id, name: 'Eve', kind: 'vouched', created: Date.now() }]));
    const serverDevices = (await server(data)).web!.serverDevices;
    const first = await serverDevices.open(serverDeviceId);
    // Stopped (a key given to it, as a browser signs in: the request answered without waiting), and asked for at once.
    let stopped = false;
    void serverDevices.stop(serverDeviceId).then(() => (stopped = true));
    const next = await serverDevices.open(serverDeviceId);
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
    await until(async () => (await s.hub.hub.nodes.workspacesOf(cy.id)).length, 30_000, 'Cy in a workspace on the server');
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

    // The browser signs in with that passkey, no code (0702), under the page's one Sign in (0948): the identity the server
    // keeps vouches for her place here, as for any device of hers, the passkey signing in to it from then on. Used with no
    // PIN or fingerprint, it is asked for again with them, as it lends the identity's key.
    const signIn = async (o: { unverified?: boolean } = {}) => {
      const asked = await browser.call<{ ask: string; options: never }>('/auth/api/signin', {});
      return browser.call<{ state: string; name: string; credential: string; error?: string; account?: boolean }>('/auth/api/signin/finish', { ask: asked.body.ask, response: browser.passkeys.get(asked.body.options, s.origin, 0, o) });
    };
    const unverified = await signIn({ unverified: true });
    expect(unverified.status).toBe(409);
    expect(unverified.body.account).toBe(true);
    const signedIn = await signIn();
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toMatchObject({ state: 'account', name: 'Cy', credential: browser.passkeys.credentials[0]!.id.toString('base64url') });
    expect(mails.at(-1)!.subject).toBe('A browser signed in to your account on Test server');
    // Its X-Wing key named by the identity the server keeps, in the same act that vouches for it (0779).
    {
      const id = s.web!.serverDevices.byPerson(cy.id)!.id;
      const xwingPublic = (JSON.parse(readFileSync(join(s.data, 'server-devices', id, 'xwing.json'), 'utf8')) as { publicKey: string }).publicKey;
      const named = readXwingStatement(JSON.parse(readFileSync(join(s.data, 'server-devices', id, 'xwing-named.json'), 'utf8')));
      expect(named).toMatchObject({ key: await s.web!.serverDevices.signingKey(id), person: cy.id, xwing: xwingPublic });
    }
    expect((await browser.call('/')).status).toBe(200);
    // Signed out, the same passkey signs in to her place as any server device's passkey.
    browser.cookie = '';
    const again = await browser.call<{ ask: string; options: never }>('/auth/api/signin', {});
    expect((await browser.call('/auth/api/signin/finish', { ask: again.body.ask, response: browser.passkeys.get(again.body.options, s.origin) })).status).toBe(200);
    expect((await browser.call('/')).status).toBe(200);

    // One store (0713): the account's passkey is her server device's, kept once, in the account, with its wrap of the
    // server device's vault key; the server device keeps no passkeys of its own.
    const serverDevice = s.web!.serverDevices.byPerson(cy.id)!;
    expect(existsSync(join(s.data, 'server-devices', serverDevice.id, 'passkeys.json'))).toBe(false);
    const inAccount = () => (JSON.parse(readFileSync(join(s.data, 'accounts.json'), 'utf8')) as { accounts: Record<string, { passkeys: { id: string; vault?: string }[] }> }).accounts['cy@example.org']!.passkeys;
    const first = browser.passkeys.credentials[0]!.id.toString('base64url');
    expect(inAccount().map((p) => p.id)).toEqual([first]);
    expect(inAccount()[0]!.vault).toMatch(/^wrap1:/);
    // One added on her server device's page is her account's, said by mail, and signs in to her place here.
    const c1 = await browser.call<{ ask: string; options: never }>('/auth/api/confirm', {});
    expect((await browser.call('/auth/api/confirm/finish', { ask: c1.body.ask, response: browser.passkeys.get(c1.body.options, s.origin) })).status).toBe(200);
    const add = await browser.call<{ ask: string; options: never }>('/auth/api/passkeys', {});
    // Made on another authenticator: this one's is the account's, which the page asks it not to make again.
    expect(() => browser.passkeys.create(add.body.options, s.origin)).toThrow(/already registered/);
    const phone = new SoftAuthenticator();
    expect((await browser.call('/auth/api/passkeys/finish', { ask: add.body.ask, response: phone.create(add.body.options, s.origin) })).status).toBe(200);
    browser.passkeys.credentials.push(...phone.credentials);
    const second = browser.passkeys.credentials[1]!.id.toString('base64url');
    expect(inAccount().map((p) => p.id).sort()).toEqual([first, second].sort());
    expect(mails.at(-1)!.subject).toBe('A passkey was made for your account on Test server');
    expect((await browser.call<{ passkeys: unknown[] }>('/auth/api/me')).body.passkeys).toHaveLength(2);
    browser.cookie = '';
    const bySecond = await browser.call<{ ask: string; options: never }>('/auth/api/signin', {});
    expect((await browser.call('/auth/api/signin/finish', { ask: bySecond.body.ask, response: browser.passkeys.get(bySecond.body.options, s.origin, 1) })).status).toBe(200);
    // The first removed on the page: from her account, one removal; it neither signs in here nor approves for her any more.
    expect((await browser.call(`/auth/api/passkeys/${first}`, undefined, { method: 'DELETE' })).status).toBe(200);
    expect(inAccount().map((p) => p.id)).toEqual([second]);
    const asked = await browser.call<{ challenge: string; options: never }>('/auth/api/account/passkey/use', {});
    expect((await browser.call('/auth/api/account/passkey/used', { challenge: asked.body.challenge, response: browser.passkeys.get(asked.body.options, s.origin, 0), browser: true })).status).toBe(403);
    const byFirst = await browser.call<{ ask: string; options: never }>('/auth/api/signin', {});
    expect((await browser.call('/auth/api/signin/finish', { ask: byFirst.body.ask, response: browser.passkeys.get(byFirst.body.options, s.origin, 0) })).status).toBe(403);
  }, 90_000);
});
