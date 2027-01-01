// Your servers, end to end (0442, 0456): a server paired on one computer of Ada's by the words it shows, making her its
// owner, is known on her other computer from her settings' store; a workspace made there with the server ticked is
// held by it, with nothing typed on it; another is handed to it from People; removed, she leaves it, and it has no
// owner.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { personKeys, readInviteLink, startHub, type Person, type RunningHub } from '../../host/test/kuraa-host.js';
import { listServer, pairServer, peopleServer, startServer, type RunningServer } from '../src/index.js';
import { readXwingStatement } from '@kuraa-writer/host';
import { sentWithPrf, SoftAuthenticator } from './softAuthenticator.js';
import { carriable, spaceKeyRecordKey } from '../../host/src/peers/spaceKeys.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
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
  const d = mkdtempSync(join(tmpdir(), `kuraa-your-servers-${name}-`));
  dirs.push(d);
  return d;
};

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** Your settings' workspace, as the hub keeps it (youStore.ts): its source, and joining another's. */
interface Keeper { host: unknown; source(): Promise<unknown>; join(src: unknown): Promise<void> }

/** A computer of Ada's: a hub of its own, keeping her settings, with its own signing key. Her settings unsealed, unless `sealed` (0830). */
async function computer(ada: Person, name: string, o: { sealed?: boolean; personFile?: string } = {}) {
  const home = tmp(name);
  const h: RunningHub = await startHub({
    defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, deviceName: name,
    hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 } },
    // With a person file of its own, its device key the one it signs your settings with, as the app's is; else one of its own.
    peers: { bootstrap: testnet.bootstrap as never, lan: false, person: ada, ...(o.personFile ? {} : { signing: crypto.keyPair() }), computer: name, ...(o.sealed ? {} : { unsealed: true }) },
    ...(o.personFile ? { personFile: o.personFile } : {}),
    log: process.env.PEER_LOG ? (m) => console.log(`[${name}] ${m}`) : () => undefined,
  });
  running.push(h);
  const call = async <T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> => {
    const r = await fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    return { status: r.status, body: (await r.json()) as T };
  };
  const you = (h.hub as unknown as { you: Keeper }).you;
  await until(() => !!you.host, 20_000, `${name} to keep Ada's settings`);
  return { h, call, you, home };
}

async function server(): Promise<RunningServer> {
  const s = await startServer({ data: tmp('data'), port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never, settings: { fixed: [], applied: {}, released: false }, ...(process.env.PEER_LOG ? { log: (m: string) => console.log(`[server] ${m}`) } : {}) });
  running.push(s);
  return s;
}

type Shown = { key: string; name: string; newWorkspaces: boolean };

const freePort = () => new Promise<number>((done) => {
  const srv = createServer();
  srv.listen(0, '127.0.0.1', () => {
    const { port } = srv.address() as { port: number };
    srv.close(() => done(port));
  });
});

/** A server with its web side (0170): server devices, and the sign-in page's routes, behind a proxy as a test is. */
async function serverWithWeb(): Promise<RunningServer & { origin: string }> {
  const staticDir = tmp('static');
  mkdirSync(join(staticDir, 'assets'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>Kuraa</title>');
  writeFileSync(join(staticDir, 'auth.html'), '<!doctype html><title>Sign in</title>');
  const s = await startServer({
    data: tmp('data'), port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never, settings: { fixed: [], applied: {}, released: false },
    web: { domain: 'localhost', behindProxy: true, port: await freePort(), staticDir, name: 'Field server', serverDeviceTimings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 } },
  });
  running.push(s);
  return Object.assign(s, { origin: s.web!.origin });
}

/** A browser on the server's page: its cookie, a passkey authenticator of its own, from an address of its own. */
function browserAt(origin: string) {
  let cookie = '';
  const passkeys = new SoftAuthenticator();
  const call = async <T = Record<string, unknown>>(path: string, body?: unknown): Promise<{ status: number; body: T }> => {
    const headers: Record<string, string> = { accept: 'application/json', 'x-forwarded-for': '10.0.9.9', origin };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (cookie) headers.cookie = cookie;
    const r = await fetch(origin + path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(sentWithPrf(body)) });
    const set = r.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!;
    return { status: r.status, body: (await r.json()) as T };
  };
  return { call, passkeys };
}

describe('your servers (0442)', () => {
  it('paired on one computer, its owner, known on the other; takes a workspace made there with it ticked, and one handed from People; removed, left', async () => {
    const ada = await (await personKeys()).createPerson('Ada', join(tmp('person'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    await desktop.you.join(await laptop.you.source());
    const s = await server();

    // Paired on the laptop, by the words the server shows.
    const offer = await pairServer(s.data);
    const paired = await laptop.call<{ server: Shown }>('/hub/api/servers/pair', { method: 'POST', body: JSON.stringify({ code: offer.code }) });
    expect(paired.status).toBe(201);
    expect(paired.body.server).toMatchObject({ key: s.key, newWorkspaces: true, role: 'owner' });
    expect(await offer.until).toBe('paired');
    expect(await peopleServer(s.data)).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [] });
    // Sealed in the store: no line in the file.
    expect(readFileSync(join(laptop.home, 'you', 'settings.json'), 'utf8')).toContain(`server:${s.key}`);
    expect(readFileSync(join(laptop.home, 'you', 'settings.json'), 'utf8')).not.toContain('kuraa-server:');

    // Known on the desktop, from the store.
    await until(async () => (await desktop.call<{ servers: Shown[] }>('/hub/api/servers')).body.servers?.length === 1, 60_000, 'the desktop to know the server');

    // Her identity recovered (0473 M9): each server told, and marked to have its people looked at, on both computers,
    // until she looks.
    type Marked = Shown & { recovered: boolean };
    expect((await laptop.call<{ servers: Marked[] }>('/hub/api/servers')).body.servers[0]?.recovered).toBe(false);
    expect(await (laptop.h.hub as unknown as { servers: { tellAll(): Promise<unknown> } }).servers.tellAll()).toEqual({ told: [paired.body.server.name], missed: [] });
    expect((await laptop.call<{ servers: Marked[] }>('/hub/api/servers')).body.servers[0]).toMatchObject({ role: 'owner', recovered: true });
    await until(async () => (await desktop.call<{ servers: Marked[] }>('/hub/api/servers')).body.servers[0]?.recovered === true, 60_000, 'the desktop to hear it');
    expect((await desktop.call(`/hub/api/servers/${s.key}/people`)).status).toBe(200);
    expect((await desktop.call<{ servers: Marked[] }>('/hub/api/servers')).body.servers[0]?.recovered).toBe(false);

    // Made on the desktop with the server ticked: the server holds it, with nothing typed on it.
    const made = await desktop.call<{ workspace: { id: string }; servers?: { key: string; name: string; error?: string }[] }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant', servers: [s.key] }) });
    expect(made.status).toBe(201);
    expect(made.body.servers).toEqual([{ key: s.key, name: paired.body.server.name }]);
    await until(async () => (await listServer(s.data)).some((w) => w.name === 'Grant' && w.in), 90_000, 'the server to hold Grant');

    // New workspaces off: said so on both computers.
    expect((await desktop.call<{ server: Shown }>(`/hub/api/servers/${s.key}`, { method: 'PATCH', body: JSON.stringify({ newWorkspaces: false }) })).body.server.newWorkspaces).toBe(false);
    await until(async () => (await laptop.call<{ servers: Shown[] }>('/hub/api/servers')).body.servers[0]?.newWorkspaces === false, 60_000, 'the laptop to hear it');

    // Made without it, then handed to it from People.
    const notes = await laptop.call<{ workspace: { id: string }; servers?: unknown }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) });
    expect(notes.body.servers).toBeUndefined();
    // Listed for it (0718), to tick: hers, not held yet, hers to add it to.
    type ForServer = { id: string; name: string; holds: boolean; may: boolean };
    const forServer = async () => (await laptop.call<{ workspaces: ForServer[] }>(`/hub/api/servers/${s.key}/workspaces`)).body.workspaces;
    expect((await forServer()).find((w) => w.id === notes.body.workspace.id)).toEqual({ id: notes.body.workspace.id, name: 'Notes', holds: false, may: true });
    expect((await laptop.call(`/hub/api/servers/${s.key}/add/${notes.body.workspace.id}`, { method: 'POST' })).status).toBe(200);
    await until(async () => (await listServer(s.data)).some((w) => w.name === 'Notes' && w.in), 90_000, 'the server to hold Notes');
    // Held, said so, once the laptop hears it joined.
    await until(async () => (await forServer()).find((w) => w.id === notes.body.workspace.id)?.holds === true, 60_000, 'the laptop to see it holds Notes');
    expect((await forServer()).find((w) => w.id === notes.body.workspace.id)).toMatchObject({ holds: true, may: false });

    // Removed: she leaves it (no owner now, none made), and it is off the list; nothing more handed to it.
    expect((await laptop.call<{ left: boolean }>(`/hub/api/servers/${s.key}`, { method: 'DELETE' })).body).toEqual({ left: true });
    expect(await peopleServer(s.data)).toEqual({ owner: null, admins: [] });
    expect((await laptop.call<{ servers: Shown[] }>('/hub/api/servers')).body.servers).toEqual([]);
    expect((await laptop.call(`/hub/api/servers/${s.key}/add/${notes.body.workspace.id}`, { method: 'POST' })).status).toBe(404);
  }, 240_000);

  it('made one of your devices (0702): vouched for as a device, a one-time link makes a passkey that signs a browser in', async () => {
    const ada = await (await personKeys()).createPerson('Ada', join(tmp('person'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const s = await serverWithWeb();
    const offer = await pairServer(s.data);
    expect((await laptop.call('/hub/api/servers/pair', { method: 'POST', body: JSON.stringify({ code: offer.code }) })).status).toBe(201);
    // The pairing's wait for it settled, so nothing asks the server once it is closed.
    expect(await offer.until).toBe('paired');

    // Made one of her devices, from Your servers: a one-time link to its page.
    const made = await laptop.call<{ link: string; expires: number }>(`/hub/api/servers/${s.key}/device`, { method: 'POST' });
    expect([made.status, (made.body as { error?: string }).error]).toEqual([201, undefined]);
    expect(made.body.link.startsWith(`${s.origin}/auth/device#`)).toBe(true);
    const token = made.body.link.split('#')[1]!;
    // Its server device's key vouched for as a device of hers, unmarked: not a key a server holds (0174), but hers as her phone's is.
    const serverDevices = s.web!.serverDevices;
    const serverDevice = serverDevices.byPerson(ada.id)!;
    expect(serverDevice).toMatchObject({ kind: 'vouched', name: 'Ada' });
    const vouched = await serverDevices.vouched(serverDevice.id);
    expect(vouched).toMatchObject({ id: ada.id, name: 'Ada' });
    expect(vouched!.held).toBeUndefined();
    // Its X-Wing key named by her identity in the same act (0779), kept for it to say in each workspace.
    const deviceDir = join(s.data, 'server-devices', serverDevice.id);
    const xwingPublic = (JSON.parse(readFileSync(join(deviceDir, 'xwing.json'), 'utf8')) as { publicKey: string }).publicKey;
    const named = readXwingStatement(JSON.parse(readFileSync(join(deviceDir, 'xwing-named.json'), 'utf8')));
    expect(named).toMatchObject({ key: await serverDevices.deviceKey(ada.id), person: ada.id, personKey: ada.publicKey.toString('hex'), xwing: xwingPublic });

    // The link, opened in a browser: a passkey made there, which signs it in to her server device.
    const b = browserAt(s.origin);
    const asked = await b.call<{ ask: string; options: never; name: string }>('/auth/api/device', { token });
    expect(asked.status).toBe(200);
    expect(asked.body.name).toBe('Ada');
    const finished = await b.call('/auth/api/device/finish', { ask: asked.body.ask, response: b.passkeys.create(asked.body.options, s.origin) });
    expect(finished.status).toBe(200);
    expect((await b.call<{ name: string; kind: string }>('/auth/api/me')).body).toMatchObject({ name: 'Ada', kind: 'vouched' });
    // Once: the link is spent.
    expect((await browserAt(s.origin).call('/auth/api/device', { token })).status).toBe(404);
    // Made again (another browser): the same server device, its word given anew, another link.
    const again = await laptop.call<{ link: string }>(`/hub/api/servers/${s.key}/device`, { method: 'POST' });
    expect(again.status).toBe(201);
    expect(again.body.link).not.toBe(made.body.link);
    expect(serverDevices.list().filter((e) => e.person === ada.id)).toHaveLength(1);
  }, 120_000);

  it('its owner and admins (0451): the owner by `server pair`, an admin by the owner’s words; the admin’s new workspace held; the role handed on; an admin leaving', async () => {
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada'), 'person.json'));
    const bob = await keys.createPerson('Bob', join(tmp('bob'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const studio = await computer(bob, 'Studio');
    const s = await server();
    type WithRole = Shown & { role: 'owner' | 'admin' | null };
    type People = { owner: { id: string; name: string } | null; admins: { id: string; name: string }[]; you: string | null; me: string };
    type Status = { name: string; reached: boolean; role: string | null; why?: string };

    // Ada the owner, by the words `server pair` shows (no owner yet), typed in Pair a server….
    const offer = await pairServer(s.data);
    const paired = await laptop.call<{ server: WithRole }>('/hub/api/servers/pair', { method: 'POST', body: JSON.stringify({ code: offer.code }) });
    expect(paired.status).toBe(201);
    expect(await offer.until).toBe('paired');
    expect(paired.body.server).toMatchObject({ key: s.key, role: 'owner', newWorkspaces: true });
    const people = await laptop.call<People>(`/hub/api/servers/${s.key}/people`);
    expect(people.body).toEqual({ owner: { id: ada.id, name: 'Ada' }, admins: [], you: 'owner', me: ada.id });
    // Reached (0520), as You's dot asks.
    expect((await laptop.call<Status>(`/hub/api/servers/${s.key}/status`)).body).toEqual({ name: paired.body.server.name, reached: true, role: 'owner' });
    // Asked again within the minute (0528): as it said them, at once, marked so; asked afresh where the page asks.
    expect((await laptop.call<People>(`/hub/api/servers/${s.key}/people`)).body).toEqual({ ...people.body, earlier: true });
    expect((await laptop.call<People>(`/hub/api/servers/${s.key}/people?fresh=1`)).body).toEqual(people.body);

    // Her words make Bob an admin; his workspace made with the server ticked is held by it.
    const words = await laptop.call<{ code: string }>(`/hub/api/servers/${s.key}/admin-words`, { method: 'POST' });
    expect(words.status).toBe(201);
    const bobs = await studio.call<{ server: WithRole }>('/hub/api/servers/pair', { method: 'POST', body: JSON.stringify({ code: words.body.code }) });
    expect(bobs.body.server).toMatchObject({ key: s.key, role: 'admin' });
    // An admin is shown the people, but may not change them.
    expect((await studio.call<People>(`/hub/api/servers/${s.key}/people`)).body.admins).toEqual([{ id: bob.id, name: 'Bob' }]);
    expect((await studio.call(`/hub/api/servers/${s.key}/admin-words`, { method: 'POST' })).status).toBe(400);
    const made = await studio.call<{ servers?: { key: string; error?: string }[] }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Sketches', servers: [s.key] }) });
    expect(made.body.servers).toEqual([{ key: s.key, name: bobs.body.server.name }]);
    await until(async () => (await listServer(s.data)).some((w) => w.name === 'Sketches' && w.in), 90_000, 'the server to hold Sketches');

    // Its settings and how it stands (0638): seen by both, changed by Ada alone; Sketches let go of at her word.
    type Settings = { settings: { name: string | null; pending: string[]; changes: { by: { id: string } }[] } };
    expect((await studio.call<Settings>(`/hub/api/servers/${s.key}/settings`)).body.settings).toMatchObject({ name: null, pending: [] });
    const refused = await studio.call<{ error: string }>(`/hub/api/servers/${s.key}/settings`, { method: 'PATCH', body: JSON.stringify({ change: { name: 'Bob’s' } }) });
    expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/only the server’s owner/) } });
    const named = await laptop.call<Settings>(`/hub/api/servers/${s.key}/settings`, { method: 'PATCH', body: JSON.stringify({ change: { name: 'Lab' } }) });
    expect(named.status).toBe(200);
    expect(named.body.settings).toMatchObject({ name: 'Lab', pending: ['name'], changes: [{ by: { id: ada.id } }] });
    type About = { about: { workspaces: { id: string; name: string; in: boolean }[] } };
    const about = await studio.call<About>(`/hub/api/servers/${s.key}/about`);
    const sketches = about.body.about.workspaces.find((w) => w.name === 'Sketches');
    expect(sketches).toMatchObject({ in: true });
    expect((await studio.call(`/hub/api/servers/${s.key}/leave/${sketches!.id}`, { method: 'POST' })).status).toBe(400);
    expect((await laptop.call(`/hub/api/servers/${s.key}/leave/${sketches!.id}`, { method: 'POST' })).status).toBe(200);
    expect((await listServer(s.data)).some((w) => w.name === 'Sketches')).toBe(false);

    // The role handed to Bob: Ada shown as an admin now, on her side too.
    expect((await laptop.call(`/hub/api/servers/${s.key}/people/${bob.id}/owner`, { method: 'POST' })).status).toBe(200);
    expect((await laptop.call<{ servers: WithRole[] }>('/hub/api/servers')).body.servers[0]?.role).toBe('admin');
    expect(await peopleServer(s.data)).toEqual({ owner: { id: bob.id, name: 'Bob' }, admins: [{ id: ada.id, name: 'Ada' }] });

    // Ada removes the server from her list: she leaves its admins.
    expect((await laptop.call(`/hub/api/servers/${s.key}`, { method: 'DELETE' })).body).toEqual({ left: true });
    expect(await peopleServer(s.data)).toEqual({ owner: { id: bob.id, name: 'Bob' }, admins: [] });

    // Stopped: Bob's dot says it is not reached (0520), his role kept as last heard (an admin: he has not asked since).
    // Not said reached from his last request a minute before, as the server took it.
    (studio.h.hub as unknown as { servers: { heard: Map<string, unknown> } }).servers.heard.clear();
    await s.close();
    const gone = await studio.call<Status>(`/hub/api/servers/${s.key}/status`);
    expect(gone.status).toBe(200);
    expect(gone.body).toMatchObject({ reached: false, role: 'admin', why: expect.stringMatching(/not reached/) });
  }, 240_000);

  // By an entry with no key records in it (1088): sealed, what opens its history comes from the server with the rest.
  it.each([false, true])('copies one of your workspaces from its server where the computer of yours that holds it is off (0789), sealed: %s', async (sealed) => {
    const file = join(tmp('person'), 'person.json');
    const ada = await (await personKeys()).createPerson('Ada', file);
    const own = (name: string) => {
      const mine = join(tmp(`person-${name}`), 'person.json');
      cpSync(dirname(file), dirname(mine), { recursive: true });
      return mine;
    };
    const laptop = await computer(ada, 'Laptop', sealed ? { sealed: true, personFile: own('laptop') } : {});
    const desktop = await computer(ada, 'Desktop', sealed ? { sealed: true, personFile: own('desktop') } : {});
    await desktop.you.join(await laptop.you.source());
    const s = await server();
    const offer = await pairServer(s.data);
    expect((await laptop.call('/hub/api/servers/pair', { method: 'POST', body: JSON.stringify({ code: offer.code }) })).status).toBe(201);
    expect(await offer.until).toBe('paired');

    // Made on the laptop with the server ticked; held by the server.
    const made = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant', servers: [s.key], ...(sealed ? { sealed: true } : {}) }) });
    expect(made.status).toBe(201);
    type Held = { dir: string; branchName(): Promise<string | null>; git: { fileAt(rev: string, path: string): Promise<Buffer | null>; commitAt(rev: string): Promise<string | null> }; peers?: { node: Carrying } };
    type Carrying = { ws: { id: string }; myKey: string; identity: { policy(): Promise<{ everyone: string; sealed?: unknown }> }; sealedRefs: { said(): Promise<Record<string, string>> }; sealedHolds(space: string, branch: string, commit: string, theirs: string | undefined): Promise<boolean>; spaceKeys: { records(space: string): Promise<Parameters<typeof spaceKeyRecordKey>[0][]> } };
    const onLaptop = (laptop.h.hub as unknown as { hosts: Map<string, { host: Held }> }).hosts.get(made.body.workspace.id)!.host;
    // By its id: a server reads nothing of a sealed one, its name neither.
    const there = () => [...(s.hub.hub as unknown as { hosts: Map<string, { host: Held }> }).hosts.values()].map((h) => h.host).find((h) => h.peers?.node.ws.id === onLaptop.peers!.node.ws.id);
    await until(() => !!there(), 90_000, 'the server to hold Grant');
    // Its entry in Ada's list names the server, once the laptop has heard it joined: written then, not asked for (1088).
    type ForServer = { id: string; holds: boolean };
    await until(async () => (await laptop.call<{ workspaces: ForServer[] }>(`/hub/api/servers/${s.key}/workspaces`)).body.workspaces.find((w) => w.id === made.body.workspace.id)?.holds === true, 60_000, 'the laptop to hear the server joined');
    type Yours = { yours: { source(id: string): Promise<{ entry: { servers?: { key: string }[]; workspace: { records: { kind: string }[] } } } | null> } };
    let entry: NonNullable<Awaited<ReturnType<Yours['yours']['source']>>>['entry'] | undefined;
    const listed = () => (desktop.h.hub as unknown as Yours).yours.source(onLaptop.peers!.node.ws.id);
    await until(async () => (entry = (await listed())?.entry)?.servers?.length === 1, 60_000, 'the entry to name the server');
    const kinds = new Set(entry!.workspace.records.map((r) => r.kind));
    expect([...kinds].filter((k) => ['xwing', 'backup-xwing', 'person-key', 'person-key-for', 'secret-for'].includes(k))).toEqual([]);
    expect([...kinds]).toEqual(expect.arrayContaining(['policy', 'vouch']));
    // Something written in it, committed on the laptop, and so synced with the server.
    writeFileSync(join(onLaptop.dir, 'chapter.md'), 'Written on the laptop.\n');
    await until(async () => !!(await onLaptop.git.fileAt('HEAD', 'chapter.md')), 30_000, 'the laptop to commit the chapter');
    const onServer = there()!.dir;
    const node = onLaptop.peers!.node;
    expect(!!(await node.identity.policy()).sealed).toBe(sealed);
    const carried = async () => {
      const server = there()!.peers!.node;
      const { everyone } = await node.identity.policy();
      if (!(await node.sealedHolds(everyone, (await onLaptop.branchName())!, (await onLaptop.git.commitAt('HEAD'))!, (await server.sealedRefs.said())[`${everyone}/${node.myKey}`]))) return false;
      const keys = new Set((await server.spaceKeys.records(everyone)).map(spaceKeyRecordKey));
      return (await node.spaceKeys.records(everyone)).filter(carriable).every((r) => keys.has(spaceKeyRecordKey(r)));
    };
    const serverHas = () => {
      try {
        return execFileSync('git', ['log', '--all', '--name-only', '--format='], { cwd: onServer, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).includes('chapter.md');
      } catch {
        return false;
      }
    };
    await until(sealed ? carried : serverHas, 60_000, 'the server to take the chapter');

    // Offered on the desktop, from the laptop alone: the server is not a computer of hers.
    type Offered = { id: string; name: string; on: string[] };
    let offered: Offered[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: Offered[] }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length === 1;
    }, 60_000, 'the desktop to be offered Grant');
    expect(offered[0]).toMatchObject({ name: 'Grant' });
    expect(offered[0]!.on).toHaveLength(1);

    // The laptop off, long enough to be taken for off (0782).
    await laptop.h.close();
    running.splice(running.indexOf(laptop.h), 1);
    await new Promise((r) => setTimeout(r, 61_000));

    // Copied from the server: no backup, the history in it, syncing.
    const copied = await desktop.call<{ workspace: { id: string; name: string; peers: boolean }; backup?: string; waiting?: boolean }>(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' });
    expect(copied.status, JSON.stringify(copied.body)).toBe(201);
    expect(copied.body).toMatchObject({ workspace: { name: 'Grant', peers: true } });
    expect(copied.body.backup).toBeUndefined();
    expect(copied.body.waiting).toBe(sealed ? true : undefined);
    const onDesktop = (desktop.h.hub as unknown as { hosts: Map<string, { host: { dir: string } }> }).hosts.get(copied.body.workspace.id)!.host;
    await until(() => {
      try {
        return readFileSync(join(onDesktop.dir, 'chapter.md'), 'utf8').includes('Written on the laptop.');
      } catch {
        return false;
      }
    }, 60_000, 'the laptop’s chapter on the desktop');
  }, 300_000);

  it('takes back only its own link where a hand-off fails, not one an admin made meanwhile', async () => {
    const ada = await (await personKeys()).createPerson('Ada', join(tmp('person'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const notes = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) });
    const id = notes.body.workspace.id;
    type Links = { links(): Promise<{ id: string; state: string }[]>; inviteLink(o: { hours: number; once: boolean }): Promise<string> };
    const hub = laptop.h.hub as unknown as { hosts: Map<string, { host: { peersForInvites(): Promise<Links> } }>; servers: { give(): Promise<void> } };
    const peers = await hub.hosts.get(id)!.host.peersForInvites();
    // The server not reached; meanwhile Ada invites someone from People.
    let theirs = '';
    hub.servers.give = async () => {
      theirs = (await readInviteLink(await peers.inviteLink({ hours: 24, once: true }))).id;
      throw new Error('The server was not reached');
    };
    expect((await laptop.call(`/hub/api/servers/${'5'.repeat(64)}/add/${id}`, { method: 'POST' })).status).not.toBe(200);
    const links = await peers.links();
    expect(links).toHaveLength(2);
    expect(links.find((l) => l.id === theirs)?.state).toBe('active');
    expect(links.find((l) => l.id !== theirs)?.state).toBe('revoked');
  }, 120_000);

  it('carries Ada’s settings sealed once paired, reading none of them, and gives them back to her recovery key alone, every computer of hers lost (0830)', async () => {
    const keys = await personKeys();
    const file = join(tmp('person'), 'person.json');
    const ada = await keys.createPerson('Ada', file);
    const line = (await keys.recoveryLine(file))!;
    const laptop = await computer(ada, 'Laptop', { sealed: true, personFile: file });
    type Store = { people(): Promise<{ servers: { key: string }[]; sealed?: unknown }>; node: { ws: { id: string } } };
    const storeOf = (k: Keeper) => (k.host as { host: { peers: Store } }).host.peers;
    // Her settings sealed from their start, as every workspace is; one of them hers alone to know.
    await until(async () => !!(await storeOf(laptop.you).people()).sealed, 20_000, 'Ada’s settings sealed');
    expect((await laptop.call('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change: { color: '#a83279' } }) })).status).toBe(200);
    const s = await server();

    // Paired: her settings handed to it at once, carried as its server.
    const offer = await pairServer(s.data);
    expect((await laptop.call('/hub/api/servers/pair', { method: 'POST', body: JSON.stringify({ code: offer.code }) })).status).toBe(201);
    expect(await offer.until).toBe('paired');
    await until(async () => (await storeOf(laptop.you).people()).servers.some((x) => x.key === s.key), 60_000, 'the server carrying Ada’s settings');
    // Kept there as hers once joined.
    const keptNow = () => {
      try {
        return JSON.parse(readFileSync(join(s.data, 'settings-kept.json'), 'utf8')) as Record<string, { workspace: string }>;
      } catch {
        return null;
      }
    };
    await until(() => !!keptNow()?.[ada.id], 30_000, 'the server to keep them as Ada’s');
    const kept = keptNow()!;
    expect(kept[ada.id]?.workspace).toBe(storeOf(laptop.you).node.ws.id);
    // Listed as whose settings they are, not as a workspace of no name (1150): to its shell, and to its owner's app.
    expect((await listServer(s.data)).map((w) => w.settingsOf)).toEqual(['Ada']);
    const listed = await laptop.call<{ about: { workspaces: { settingsOf?: string }[] } }>(`/hub/api/servers/${s.key}/about`);
    expect(listed.body.about.workspaces.map((w) => w.settingsOf)).toEqual(['Ada']);
    // The laptop's chain of her settings, with her change in it, and its keys, carried by the server
    // before the laptop is lost: what a recovery has to come back to.
    type Packs = { node: { ws: { id: string }; identity: { policy(): Promise<{ everyone: string }> }; myKey: string; sealedRefs: { said(): Promise<Record<string, string>> }; sealedHolds(space: string, branch: string, commit: string, theirs: string | undefined): Promise<boolean>; spaceKeys: { records(space: string): Promise<Parameters<typeof spaceKeyRecordKey>[0][]> } } };
    const onLaptop = storeOf(laptop.you) as unknown as Packs;
    const onServer = () => [...(s.hub.hub as unknown as { hosts: Map<string, { host: { peers?: Packs } }> }).hosts.values()].map((h) => h.host.peers).find((p) => p?.node.ws.id === onLaptop.node.ws.id);
    const everyone = (await onLaptop.node.identity.policy()).everyone;
    const inStore = (...args: string[]) => execFileSync('git', args, { cwd: join(laptop.home, 'you'), encoding: 'utf8' }).trim();
    await until(async () => {
      const server = onServer();
      if (!server) return false;
      const theirs = (await server.node.sealedRefs.said())[`${everyone}/${onLaptop.node.myKey}`];
      if (!(await onLaptop.node.sealedHolds(everyone, inStore('rev-parse', '--abbrev-ref', 'HEAD'), inStore('rev-parse', 'HEAD'), theirs))) return false;
      const keys = new Set((await server.node.spaceKeys.records(everyone)).map(spaceKeyRecordKey));
      return (await onLaptop.node.spaceKeys.records(everyone)).filter(carriable).every((r) => keys.has(spaceKeyRecordKey(r)));
    }, 60_000, 'the laptop’s chain of her settings, with her change and its keys, carried by the server');

    // Every computer of hers lost: a new one, with her recovery key alone.
    await laptop.h.close();
    const base = tmp('new');
    const heard: string[] = [];
    const fresh = await startHub({
      defaultRoot: join(base, 'workspaces'), registry: join(base, 'workspaces.json'), you: { dir: join(base, 'you') }, deviceName: 'New', personFile: join(base, 'kuraa', 'person.json'),
      hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 } },
      peers: { bootstrap: testnet.bootstrap as never, lan: false },
      // Kept, to say with a failure below what the new computer did about your settings' key (CI of 28 December).
      log: (m) => {
        heard.push(m);
        if (process.env.PEER_LOG) console.log(`[New] ${m}`);
      },
    });
    running.push(fresh);
    const call = async <T>(path: string, body?: unknown): Promise<{ status: number; body: T }> => {
      const r = await fetch(fresh.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${fresh.token}`, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: r.status, body: (await r.json()) as T };
    };
    const found = await call<{ id: string; settings: boolean; workspaces: unknown[] }>('/hub/api/recover/find', { line });
    expect([found.status, found.body]).toEqual([200, expect.objectContaining({ id: ada.id, settings: true, workspaces: [] })]);
    expect((await call('/hub/api/recover', { line, keep: [] })).status).toBe(200);
    // Her settings' store taken from the server: the same store, copied as any computer of hers copies it.
    const freshYou = (fresh.hub as unknown as { you: Keeper }).you;
    await until(() => {
      try {
        return storeOf(freshYou).node.ws.id === kept[ada.id]!.workspace;
      } catch {
        return false;
      }
    }, 60_000, 'Ada’s settings’ store copied from the server');
    // What is in it opened here with her recovery key (0830, step 4), the laptop that wrote it cut by the recovery: taken
    // from the server as far as it carried it, what the laptop wrote while it was hers.
    await until(async () => (await call<{ settings?: { color?: string } }>('/hub/api/you')).body.settings?.color === '#a83279', 90_000, 'Ada’s settings back on the new computer').catch((e: Error) => {
      // What stands in the store's folder, uncommitted, and whether it still waits for its history (CI of 28 December:
      // "1 conflict prevents checkout" as the laptop's history came, on Linux only).
      const git = (...a: string[]) => { try { return execFileSync('git', a, { cwd: join(base, 'you'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (err) { return `(${(err as Error).message.split('\n')[0]})`; } };
      const there = { status: git('status', '--porcelain', '--untracked-files=all', '--ignored'), head: git('rev-parse', '--short', 'HEAD'), refs: git('for-each-ref', '--format=%(refname) %(objectname:short)'), awaited: git('rev-parse', '--absolute-git-dir').startsWith('(') ? '?' : String(readdirSync(join(git('rev-parse', '--absolute-git-dir'), 'kuraa')).includes('history-awaited')) };
      throw new Error(`${e.message}; in its store: ${JSON.stringify(there)}; it said: ${heard.filter((m) => /settings|backup key/.test(m)).slice(0, 6).join(' | ') || 'nothing of them'}`);
    });
  }, 240_000);

  it('takes a server out of Ada’s settings as she removes it, and one off her list as she asks; each deletes its copy at once (0963)', async () => {
    const keys = await personKeys();
    const file = join(tmp('person'), 'person.json');
    const ada = await keys.createPerson('Ada', file);
    const laptop = await computer(ada, 'Laptop', { sealed: true, personFile: file });
    type Store = { people(): Promise<{ servers: { key: string }[]; sealed?: unknown }> };
    const store = (laptop.you.host as { host: { peers: Store } }).host.peers;
    const carries = async (key: string) => (await store.people()).servers.some((x) => x.key === key);
    const keptFor = (s: RunningServer) => {
      try {
        return (JSON.parse(readFileSync(join(s.data, 'settings-kept.json'), 'utf8')) as Record<string, unknown>)[ada.id] ?? null;
      } catch {
        return null;
      }
    };
    await until(async () => !!(await store.people()).sealed, 20_000, 'Ada’s settings sealed');
    const removed = await server();
    const old = await server();
    for (const s of [removed, old]) {
      const offer = await pairServer(s.data);
      expect((await laptop.call('/hub/api/servers/pair', { method: 'POST', body: JSON.stringify({ code: offer.code }) })).status).toBe(201);
      await until(async () => (await carries(s.key)) && !!keptFor(s), 60_000, 'a server carrying Ada’s settings');
      expect(await listServer(s.data)).toHaveLength(1);
    }
    type Listed = { servers: { key: string }[]; carrying?: { key: string; name: string }[] };
    expect((await laptop.call<Listed>('/hub/api/servers')).body.carrying).toBeUndefined();

    // Removed from her servers: taken out of her settings with it, and its copy gone as soon as it hears.
    expect((await laptop.call<{ left: boolean }>(`/hub/api/servers/${removed.key}`, { method: 'DELETE' })).body).toEqual({ left: true });
    expect(await carries(removed.key)).toBe(false);
    await until(async () => {
      await removed.sweep();
      return (await listServer(removed.data)).length === 0;
    }, 60_000, 'the removed server to delete its copy of Ada’s settings');
    expect(keptFor(removed)).toBeNull();

    // One off her list that still carries them, as one removed before 0963 does: listed apart, and taken out as she asks.
    const servers = (laptop.h.hub as unknown as { servers: { o: { store(): { changeServers(c: Record<string, null>): Promise<void> } } } }).servers;
    await servers.o.store().changeServers({ [old.key]: null });
    const listed = (await laptop.call<Listed>('/hub/api/servers')).body;
    expect(listed.servers).toEqual([]);
    expect(listed.carrying?.map((c) => c.key)).toEqual([old.key]);
    expect((await laptop.call(`/hub/api/servers/${removed.key}/carries`, { method: 'DELETE' })).status).toBe(404);
    expect((await laptop.call(`/hub/api/servers/${old.key}/carries`, { method: 'DELETE' })).status).toBe(200);
    expect(await carries(old.key)).toBe(false);
    expect((await laptop.call<Listed>('/hub/api/servers')).body.carrying).toBeUndefined();
    await until(async () => {
      await old.sweep();
      return (await listServer(old.data)).length === 0;
    }, 60_000, 'the server off her list to delete its copy of Ada’s settings');
    expect(keptFor(old)).toBeNull();
  }, 240_000);
});
