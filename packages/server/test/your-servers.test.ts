// Your servers, end to end (0442, 0456): a server paired on one computer of Ada's by the words it shows, making her its
// owner, is known on her other computer from her settings' store; a workspace made there with the server ticked is
// held by it, with nothing typed on it; another is handed to it from People; removed, she leaves it, and it has no
// owner.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { personKeys, readInviteLink, startHub, type Person, type RunningHub } from '../../host/test/kuraa-host.js';
import { listServer, pairServer, peopleServer, startServer, type RunningServer } from '../src/index.js';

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

/** A computer of Ada's: a hub of its own, keeping her settings, with its own signing key. */
async function computer(ada: Person, name: string) {
  const home = tmp(name);
  const h: RunningHub = await startHub({
    defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, deviceName: name,
    hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 } },
    peers: { bootstrap: testnet.bootstrap as never, lan: false, person: ada, signing: crypto.keyPair(), computer: name },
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
  const s = await startServer({ data: tmp('data'), port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never, settings: { fixed: [], applied: {}, released: false } });
  running.push(s);
  return s;
}

type Shown = { key: string; name: string; newWorkspaces: boolean };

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
    expect((await laptop.call(`/hub/api/servers/${s.key}/add/${notes.body.workspace.id}`, { method: 'POST' })).status).toBe(200);
    await until(async () => (await listServer(s.data)).some((w) => w.name === 'Notes' && w.in), 90_000, 'the server to hold Notes');

    // Removed: she leaves it (no owner now, none made), and it is off the list; nothing more handed to it.
    expect((await laptop.call<{ left: boolean }>(`/hub/api/servers/${s.key}`, { method: 'DELETE' })).body).toEqual({ left: true });
    expect(await peopleServer(s.data)).toEqual({ owner: null, admins: [] });
    expect((await laptop.call<{ servers: Shown[] }>('/hub/api/servers')).body.servers).toEqual([]);
    expect((await laptop.call(`/hub/api/servers/${s.key}/add/${notes.body.workspace.id}`, { method: 'POST' })).status).toBe(404);
  }, 240_000);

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
});
