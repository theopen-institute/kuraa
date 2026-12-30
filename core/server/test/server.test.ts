// @kuraa-writer/server (decision 0099): a server run from its folder, with its own key; a workspace brought
// onto it by its owner's link for a server, through the running server; listed, and taken in.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { connect, createServer } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { joinWorkspace, personKeys, startHost, type RunningHost } from '../../host/test/kuraa-host.js';
import { PROTOCOL } from '../../host/src/peers/link.js';
import { setKuraaVersion } from '../../host/src/peers/versions.js';
import { joinServer, listServer, readAddress, retireServerKey, serverKey, startAfresh, startServer, statusServer, type RunningServer } from '../src/index.js';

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
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-server-${name}-`));
  dirs.push(d);
  return d;
};

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** Ada's workspace, shared, on her host. */
async function owner(): Promise<RunningHost> {
  const dir = tmp('ada');
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Initial');
  // Her file given, so that her device states itself as hers, with the box key kept beside it (0702).
  const personFile = join(tmp('person'), 'person.json');
  const ada = await (await personKeys()).createPerson('Ada', personFile);
  const h = await startHost({ dir, keys: new (await personKeys()).PersonKeys(personFile), invites: {}, timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 }, peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: ada, unsealed: true } });
  running.push(h);
  await h.host.peersForInvites();
  return h;
}

async function server(data = tmp('data'), log?: (m: string) => void): Promise<RunningServer> {
  // Any free ports: tests run side by side, and beside a server this computer may run on 5872.
  const s = await startServer({ data, port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never, ...(log ? { log } : {}) });
  running.push(s);
  return s;
}

describe('a server, run from its folder (0099)', () => {
  it('keeps a key of its own there, one for all its workspaces, and says where it is reached', async () => {
    const data = tmp('data');
    const s = await server(data);
    expect(s.key).toBe((await serverKey(data)).publicKey.toString('hex'));
    const a = await readAddress(data);
    expect(a).toMatchObject({ url: s.hub.url, token: s.hub.token, key: s.key, pid: process.pid });
    // Readable only by whoever runs it.
    expect(statSync(join(data, 'server.json')).mode & 0o077).toBe(0);
    expect(statSync(join(data, 'signing.json')).mode & 0o077).toBe(0);
    await s.close();
    running.splice(running.indexOf(s), 1);
    expect(existsSync(join(data, 'server.json'))).toBe(false);
    await expect(listServer(data)).rejects.toThrow('No server is running');
    // The same key the next time.
    const again = await server(data);
    expect(again.key).toBe(s.key);
  });

  it('brings a workspace on by its owner’s link for a server, holds it, and is taken in', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    const w = await joinServer(link, data);
    expect(readFileSync(join(w.path, 'notes.md'), 'utf8')).toBe('# Notes\n');
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'the server taken in');
    expect((await a.host.peers!.people()).servers).toMatchObject([{ key: s.key }]);
    // A person's link is refused, and leaves nothing behind.
    const personLink = await a.host.peers!.inviteLink({ hours: 24, once: true });
    await expect(joinServer(personLink, data)).rejects.toThrow('A server needs an invite link for a server');
    expect((await listServer(data)).length).toBe(1);
  });

  it('is called in the workspace by its own name, not the computer’s, and by a new one once it starts with it (0856)', async () => {
    const a = await owner();
    const data = tmp('data');
    const named = (name: string) => startServer({ data, name, port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never });
    const s = await named('kuraa.example.org');
    running.push(s);
    await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    const nameThere = async () => (await a.host.peers!.people()).servers[0]?.name;
    await until(async () => (await nameThere()) === 'kuraa.example.org', 20_000, 'the server called by its name');
    // Renamed (from its settings, or --name), its device there is called so as the workspace opens again.
    await s.close();
    running.splice(running.indexOf(s), 1);
    running.push(await named('writing.example.org'));
    await until(async () => (await nameThere()) === 'writing.example.org', 30_000, 'the server called by its new name');
  });

  it('says how it stands: since when it runs, how it updates, each workspace’s members, latest work and size (0112)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await statusServer(data)).workspaces.some((x) => x.id === w.id && x.in && x.online === 1), 20_000, 'the server in, its owner online');
    const st = await statusServer(data);
    expect(st).toMatchObject({ key: s.key, pid: process.pid, version: null, updates: 'off' });
    expect(Date.now() - st.started).toBeLessThan(120_000);
    expect(st.workspaces).toMatchObject([{ id: w.id, in: true, online: 1, devices: 1 }]);
    expect(st.workspaces[0]!.bytes).toBeGreaterThan(0);
    // Work brought in from a member, said when.
    writeFileSync(join(a.host.dir, 'more.md'), '# More\n');
    await a.host.serial((turn) => a.host.commitPaths(turn, ['more.md'], 'More'));
    await until(async () => !!(await statusServer(data)).workspaces[0]!.lastBrought, 20_000, 'work brought in, on record');
    // And to its members (0121): how it stands, as it says, on its device in their status.
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.health && d.health.freeBytes !== null && d.health.lowOnSpace === false), 20_000, 'its health, said to its owner');
  });

  it('says it updates itself where it was started so (--auto-update), and is no longer listed where a release would leave it behind (0293)', async () => {
    setKuraaVersion('0.99.1');
    try {
      const a = await owner();
      const data = tmp('data');
      const started = (updates: 'on' | 'off') => startServer({ data, port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never, version: '0.99.1', updates });
      const s = await started('off');
      running.push(s);
      await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
      const node = a.host.peers!.node;
      const beyond = { protocol: PROTOCOL + 1, min: PROTOCOL + 1 };
      // Not updating itself: a release that would no longer sync with it lists it.
      await until(async () => (await node.serversLeftBehind(beyond)).length === 1, 20_000, 'the server heard, not updating itself');
      await s.close();
      running.splice(running.indexOf(s), 1);
      // Started again as its service starts it with --auto-update: said in its hello, and listed no more.
      running.push(await started('on'));
      await until(async () => (await node.serversLeftBehind(beyond)).length === 0, 30_000, 'the server heard updating itself');
    } finally {
      setKuraaVersion(null);
    }
  });

  it('gives up its key for a new one: blocked by itself in every workspace, then started afresh, holding nothing (0112)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'the server taken in');
    // Not before it has given up its key, while it runs (unless forced).
    await s.close();
    running.splice(running.indexOf(s), 1);
    await expect(startAfresh(data)).rejects.toThrow('has not given up its key');
    const again = await server(data);
    // In again, and its owner's device connected to it once more: `in` is the workspace's rules as the server keeps
    // them, true at once on a restart, before any member has found it; a key given up with no member online to hear it
    // is noted unheard, and the second step then refuses (startAfresh's 'No member was online to hear').
    // Online both ways: the server's word that it gave up its key is taken only on a link its owner's device has let
    // it in on (records on one not let in yet are dropped), and the server, out at once, closes before it could be asked again.
    await until(async () => (await statusServer(data)).workspaces.some((x) => x.id === w.id && x.in && x.online === 1), 20_000, 'the server in again after its restart, its owner online');
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.server && d.online), 20_000, 'the server let in again on its owner’s device');
    // Running: its own key blocked in the workspace, as its owner's device hears.
    const done = await retireServerKey(data);
    expect(done).toMatchObject([{ id: w.id, dropped: true, heardBy: 1 }]);
    await until(async () => !(await a.host.peers!.people()).servers.length, 20_000, 'the server out on its owner’s device');
    expect((await a.host.peers!.people()).removals[0]).toMatchObject({ kind: 'server' });
    // Stopped: the old key put aside, every copy gone; the next start, a new key.
    await again.close();
    running.splice(running.indexOf(again), 1);
    // Its server devices as a server with people signed in keeps them, to be gone with the key (0453, L5).
    mkdirSync(join(data, 'server-devices', 'someone'), { recursive: true });
    expect(await startAfresh(data)).toEqual([w.name]);
    expect(readdirSync(join(data, 'keys-retired'))).toHaveLength(1);
    expect(existsSync(w.path)).toBe(false);
    expect(existsSync(join(data, 'server-devices'))).toBe(false);
    const fresh = await server(data);
    expect(fresh.key).not.toBe(s.key);
    expect(await listServer(data)).toEqual([]);
  });

  it('deletes its copy of a workspace once its owner takes it out, as it holds every space (0112)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'the server taken in');
    await a.host.peers!.removeServer(s.key);
    // Listed as out, once it hears; then let go of (looked at each minute; here, at once).
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.out === 'removed'), 20_000, 'the server hearing it is out');
    // Kept a week first (0121: a removal undone, or made by mistake, finds its copy there); then, still out, deleted.
    await s.sweep();
    expect(existsSync(w.path)).toBe(true);
    // When it found itself out, in its own record (0831 R6), kept across its restarts: not in the hub's list.
    const removals = () => JSON.parse(readFileSync(join(data, 'workspaces', '.kuraa-server-removed.json'), 'utf8')) as Record<string, unknown>;
    expect(Object.keys(removals())).toEqual([w.id]);
    expect(readFileSync(join(data, 'workspaces', '.kuraa-workspaces.json'), 'utf8')).not.toContain('removedAt');
    await s.sweep(Date.now() + 6 * 24 * 3600_000);
    expect(existsSync(w.path)).toBe(true);
    await s.sweep(Date.now() + 8 * 24 * 3600_000);
    expect(await listServer(data)).toEqual([]);
    expect(existsSync(w.path)).toBe(false);
    expect(removals()).toEqual({});
  });

  /** A server in Ada's workspace, then taken out by her, and hearing it: its device there out (0933). */
  async function takenOut(): Promise<{ a: RunningHost; s: RunningServer; data: string; w: { id: string }; first: string[]; link: () => Promise<string> }> {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const link = () => a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    const w = await joinServer(await link(), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'the server taken in');
    const first = (await a.host.peers!.people()).servers[0]!.devices;
    await a.host.peers!.removeServer(s.key);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.out === 'removed'), 20_000, 'the server hearing it is out');
    return { a, s, data, w, first, link };
  }

  it('is let back in by a new link once its owner took it out, its copy still kept: as a new device (0933)', async () => {
    const { a, s, data, first, link } = await takenOut();
    // The week not out: invited back, it joins again, as a device the members' firewalls do not turn away.
    const back = await joinServer(await link(), data);
    await until(async () => (await listServer(data)).some((x) => x.id === back.id && x.in), 20_000, 'the server in again');
    // Its old copy put away once the new one is in, kept a while: it may hold work no other device has (1065).
    await until(async () => (await listServer(data)).map((x) => x.id).join() === back.id, 20_000, 'the old copy off its list');
    const kept = join(data, 'workspaces', 'Deleted workspaces');
    const held = () => (existsSync(kept) ? readdirSync(kept).filter((f) => existsSync(join(kept, f, '.git', 'kuraa'))) : []);
    await until(() => held().length === 1, 20_000, 'the old copy kept');
    // Left where it is by a sweep, and as the server starts again; gone once kept thirty days.
    await s.sweep();
    await s.close();
    const again = await server(data);
    expect(held()).toHaveLength(1);
    await again.sweep(Date.now() + 32 * 24 * 3600_000);
    expect(held()).toEqual([]);
    await until(async () => (await listServer(data)).some((x) => x.id === back.id && x.in), 20_000, 'the server in still');
    expect((await a.host.peers!.people()).servers[0]!.devices.some((d) => !first.includes(d))).toBe(true);
  }, 150_000 * SLOW);

  it('holds a workspace and a fork of it side by side, each its own (1069)', async () => {
    const a = await owner();
    const data = tmp('data');
    await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'the server in Ada’s');
    // Bo, in Ada's workspace too, forks it on his computer, and asks the same server to hold the fork.
    const bo = await (await personKeys()).createPerson('Bo', join(tmp('person'), 'person.json'));
    const signing = crypto.keyPair();
    const dir = join(tmp('bo'), 'notes');
    await joinWorkspace({ dir, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'bo', person: bo, signing, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const b = await startHost({ dir, invites: {}, timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 }, peers: { bootstrap: testnet.bootstrap as never, signing, person: bo } });
    running.push(b);
    await until(async () => (await a.host.peers!.people()).people.some((p) => p.id === bo.id), 20_000, 'Bo in Ada’s');
    await b.host.fork();
    const fork = await joinServer(await b.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    expect(fork.id).not.toBe(w.id);
    await until(async () => {
      const held = await listServer(data);
      return [w.id, fork.id].every((id) => held.some((x) => x.id === id && x.in));
    }, 20_000, 'the server in both');
    // Each with its own people: Ada's server in hers still, Bo's in his.
    const servers = async (h: RunningHost) => (await h.host.peers!.people()).servers.length;
    await until(async () => (await servers(a)) === 1 && (await servers(b)) === 1, 20_000, 'the server in each');
    expect((await b.host.peers!.people()).people.map((p) => p.id)).toEqual([bo.id]);
  }, 150_000 * SLOW);

  it('is let back in by a new link once its owner took it out, its copy let go of: as a new device (0933)', async () => {
    const { a, s, data, first, link } = await takenOut();
    await s.sweep();
    await s.sweep(Date.now() + 8 * 24 * 3600_000);
    expect(await listServer(data)).toEqual([]);
    const back = await joinServer(await link(), data);
    await until(async () => (await listServer(data)).some((x) => x.id === back.id && x.in), 20_000, 'the server in again');
    expect((await a.host.peers!.people()).servers[0]!.devices.some((d) => !first.includes(d))).toBe(true);
  }, 150_000 * SLOW);

  it('stays the owner’s to block once removed: its key then never let back, its copy gone when the week is out (0121)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'the server taken in');
    await a.host.peers!.removeServer(s.key);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.out === 'removed'), 20_000, 'the server hearing it is out');
    await s.sweep();
    // Listed among the removed servers, and blocked from there: dropped for good, no longer listed.
    expect((await a.host.peers!.people()).formerServers).toMatchObject([{ key: s.key }]);
    await a.host.peers!.removeServer(s.key, { forGood: true });
    const { policy } = await a.host.peers!.node.policy();
    expect(policy.out.keys.has(s.key)).toBe(true);
    expect((await a.host.peers!.people()).formerServers).toEqual([]);
    // The server, no longer connected, does not hear it; its copy goes as a removed one's does.
    await s.sweep(Date.now() + 8 * 24 * 3600_000);
    expect(existsSync(w.path)).toBe(false);
  });

  it('gives its metrics to a monitor with its access code, by workspace ID, never by name (0121)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await statusServer(data)).workspaces.some((x) => x.id === w.id && x.in && x.online === 1), 20_000, 'the server in, its owner online');
    const url = `${s.hub.url}/hub/api/server/metrics`;
    expect((await fetch(url)).status).toBe(401);
    const res = await fetch(url, { headers: { authorization: `Bearer ${s.hub.token}` } });
    expect(res.headers.get('content-type')).toMatch(/^text\/plain/);
    const text = await res.text();
    expect(text).toContain(`kuraa_server_workspace_in{workspace="${w.id}"} 1`);
    expect(text).toContain(`kuraa_server_members_online{workspace="${w.id}"} 1`);
    expect(text).toMatch(/^kuraa_server_disk_free_bytes \d+$/m);
    expect(text).not.toContain(w.name);
  });

  it('starts afresh only where a member heard its key was given up (0121)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'the server taken in');
    // Its owner's device gone: no member to hear the drop.
    await a.close();
    running.splice(running.indexOf(a), 1);
    expect(await retireServerKey(data)).toMatchObject([{ id: w.id, dropped: true, heardBy: 0 }]);
    await s.close();
    running.splice(running.indexOf(s), 1);
    await expect(startAfresh(data)).rejects.toThrow('No member was online');
    // Nothing was deleted, and the key is where it was.
    expect(existsSync(w.path)).toBe(true);
    expect(existsSync(join(data, 'keys-retired'))).toBe(false);
  });

  it('takes members’ connections on its port from the first workspace it joins, not only after a restart (its own process)', async () => {
    const a = await owner();
    const data = tmp('data');
    // A free port: the test's own, and this computer may run a server on 5872.
    const port = await new Promise<number>((done) => {
      const probe = createServer().listen(0, '127.0.0.1', () => {
        const p = (probe.address() as { port: number }).port;
        probe.close(() => done(p));
      });
    });
    const bootstrap = (testnet.bootstrap as { host: string; port: number }[]).map((b) => `${b.host}:${b.port}`);
    const child = spawn(join(import.meta.dirname, '../../../node_modules/.bin/tsx'), ['apps/kuraa/src/main.ts', '--data', data, '--port', '0', '--peer-port', String(port), '--dht-port', '0', ...bootstrap.flatMap((b) => ['--bootstrap', b])], {
      cwd: join(import.meta.dirname, '../../..'), stdio: 'ignore',
    });
    running.push({ close: () => new Promise<void>((done) => { child.once('exit', () => done()); child.kill('SIGTERM'); }) });
    await until(() => existsSync(join(data, 'server.json')), 20_000, 'the server started');
    await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    const listening = () => new Promise<boolean>((done) => {
      const sock = connect(port, '127.0.0.1');
      sock.once('connect', () => { sock.destroy(); done(true); });
      sock.once('error', () => done(false));
    });
    await until(listening, 20_000, `the server listening on ${port}`);
  });

  it('waits for a server that is starting (just restarted), rather than saying none is running', async () => {
    const data = tmp('data');
    const asked = listServer(data);
    await new Promise((r) => setTimeout(r, 1500));
    await server(data);
    expect(await asked).toEqual([]);
  });

  it('runs one to a folder: a second is refused while the first runs; a lock left by a process gone is taken over', async () => {
    const data = tmp('data');
    const first = await server(data);
    await expect(startServer({ data, port: 0, peerPort: 0, dhtPort: 0, bootstrap: testnet.bootstrap as never })).rejects.toThrow('Another server is running');
    await first.close();
    running.splice(running.indexOf(first), 1);
    // A server stopped hard: its lock names a process that has gone.
    writeFileSync(join(data, 'server.lock'), '999999\n');
    await server(data);
  });

  it('takes up a join cut short after its copy, takes away one cut short before, sets aside a folder it cannot tell, and lets go of git’s locks (0832)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'in');
    await s.close();
    running.splice(running.indexOf(s), 1);
    // As if stopped hard: the list without it (the join had not got to listing it), a half-made folder beside it marked
    // as a join under way, a folder no join marked, and a lock git left in it.
    const root = join(data, 'workspaces');
    writeFileSync(join(root, '.kuraa-workspaces.json'), '[]');
    mkdirSync(join(root, 'shared-workspace-9', '.git'), { recursive: true });
    writeFileSync(join(root, '.joining-shared-workspace-9'), '');
    mkdirSync(join(root, 'stray', 'notes'), { recursive: true });
    writeFileSync(join(root, 'stray', 'notes', 'kept.md'), 'Not to be lost\n');
    writeFileSync(join(w.path, '.git', 'index.lock'), '');
    await server(data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'taken up, and in');
    expect(existsSync(join(root, 'shared-workspace-9'))).toBe(false);
    expect(existsSync(join(root, '.joining-shared-workspace-9'))).toBe(false);
    expect(existsSync(join(root, 'stray'))).toBe(false);
    const aside = readdirSync(join(root, '.set-aside'));
    expect(aside).toEqual([expect.stringMatching(/^stray-/)]);
    expect((await statusServer(data))!.setAside).toEqual([join(root, '.set-aside', aside[0]!)]);
    expect(readFileSync(join(root, '.set-aside', aside[0]!, 'notes', 'kept.md'), 'utf8')).toBe('Not to be lost\n');
    expect(existsSync(join(w.path, '.git', 'index.lock'))).toBe(false);
  });

  it('makes its list again where it is gone, taking up a copy with no branch, as a sealed one has none (0832)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'in');
    await s.close();
    running.splice(running.indexOf(s), 1);
    // The join's mark taken away once it was listed.
    expect(readdirSync(join(data, 'workspaces')).filter((n) => n.startsWith('.joining-'))).toEqual([]);
    // The data folder copied back by a tool that left out the names beginning with a dot: no list. And the copy's
    // branch gone, as a server's copy of a sealed workspace holds none (0757).
    rmSync(join(data, 'workspaces', '.kuraa-workspaces.json'));
    const branch = git(w.path, 'symbolic-ref', 'HEAD');
    git(w.path, 'update-ref', '-d', branch);
    await server(data);
    expect((await listServer(data)).map((x) => x.id)).toEqual([w.id]);
    expect(existsSync(join(w.path, '.git', 'kuraa', 'device', 'joined-link'))).toBe(true);
    expect(existsSync(join(data, 'workspaces', '.set-aside'))).toBe(false);
  });

  it('says in its log each workspace as it opens, each member device as it connects and goes, and how it stands (0506)', async () => {
    const a = await owner();
    const data = tmp('data');
    const said: string[] = [];
    await server(data, (m) => said.push(m));
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(() => said.some((m) => m.startsWith(`[${w.id}] open: `)), 20_000, 'its opening said');
    const device = a.host.peers!.node.myKey.slice(0, 8);
    await until(() => said.some((m) => m.includes(`(${device}…) connected`)), 20_000, 'the member’s device said connected');
    await a.close();
    running.splice(running.indexOf(a), 1);
    await until(() => said.some((m) => m.includes(`(${device}…) gone`)), 20_000, 'the member’s device said gone');
  });

  it('says how it stands in a line (0506)', async () => {
    const s = await server();
    expect(await s.summary()).toMatch(/^running for \d+ min: 0 workspaces; members' devices online 0 of 0; work last brought in not since it started/);
  });

  it('holds a workspace once: joined again, by a new link, it is the one held, the same device', async () => {
    const a = await owner();
    const data = tmp('data');
    await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'in');
    const again = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    expect(again.id).toBe(w.id);
    expect((await listServer(data)).length).toBe(1);
    // One device of the server, as the owner sees it.
    const devices = (await a.host.peers!.people()).servers[0]!.devices;
    expect(devices.length).toBe(1);
  });

  it('sets aside a copy of a workspace it holds already, not taking it up beside it (0783, 0832)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'in');
    await s.close();
    running.splice(running.indexOf(s), 1);
    // A copy of the same workspace the list does not name, its link noted, no join marking it: set aside, not removed.
    execFileSync('cp', ['-R', w.path, join(data, 'workspaces', 'shared-workspace-9')]);
    await server(data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'in again');
    expect(existsSync(join(data, 'workspaces', 'shared-workspace-9'))).toBe(false);
    expect(readdirSync(join(data, 'workspaces', '.set-aside'))).toEqual([expect.stringMatching(/^shared-workspace-9-/)]);
    expect((await listServer(data)).map((x) => x.id)).toEqual([w.id]);
  });

  it('keeps a second copy of a workspace that could not open, beside the one in it, saying why it is not in (0783, 0832)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'in');
    await s.close();
    running.splice(running.indexOf(s), 1);
    // A second copy listed, which cannot open (its records' folder a file, its repository and what workspace it is kept), listed
    // first, as the older.
    const second = join(data, 'workspaces', 'shared-workspace-9');
    execFileSync('cp', ['-R', w.path, second]);
    rmSync(join(second, '.git', 'kuraa', 'shared'), { recursive: true, force: true });
    writeFileSync(join(second, '.git', 'kuraa', 'shared'), '');
    const list = join(data, 'workspaces', '.kuraa-workspaces.json');
    const entries = JSON.parse(readFileSync(list, 'utf8')) as { id: string; dir: string }[];
    writeFileSync(list, JSON.stringify([{ ...entries[0], id: 'shared-workspace-9', dir: second }, ...entries]));
    const t = await server(data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'in again');
    const stands = (await statusServer(data)).workspaces.find((x) => x.id === 'shared-workspace-9');
    expect(stands?.in).toBe(false);
    expect(stands?.error ?? (stands?.opening ? 'opening' : undefined)).toBeTruthy();
    await until(async () => !(await statusServer(data)).workspaces.find((x) => x.id === 'shared-workspace-9')?.opening, 20_000, 'opened, or not');
    // Not let go of by the sweep (0832): what it holds was never read, so not known to be in the copy that is in.
    await t.sweep();
    expect((await listServer(data)).map((x) => x.id).sort()).toEqual([w.id, 'shared-workspace-9'].sort());
    expect((await statusServer(data)).workspaces.find((x) => x.id === 'shared-workspace-9')?.error).toBeTruthy();
    expect(existsSync(second)).toBe(true);
  });

  it('lets go of a second copy of a workspace, not in it, beside the one that is, its folder kept thirty days (0783, 1089)', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'in');
    await s.close();
    running.splice(running.indexOf(s), 1);
    // A second copy listed that opens and is not in the workspace: none of its records here.
    const second = join(data, 'workspaces', 'shared-workspace-9');
    execFileSync('cp', ['-R', w.path, second]);
    rmSync(join(second, '.git', 'kuraa', 'shared'), { recursive: true, force: true });
    writeFileSync(join(second, 'only-here.md'), '# Only here\n');
    const list = join(data, 'workspaces', '.kuraa-workspaces.json');
    const entries = JSON.parse(readFileSync(list, 'utf8')) as { id: string; dir: string }[];
    writeFileSync(list, JSON.stringify([...entries, { ...entries[0], id: 'shared-workspace-9', dir: second }]));
    const t = await server(data);
    await until(async () => (await listServer(data)).some((x) => x.id === w.id && x.in), 20_000, 'in again');
    await until(async () => {
      await t.sweep();
      return (await listServer(data)).length === 1;
    }, 20_000, 'the second let go of');
    expect((await listServer(data)).map((x) => x.id)).toEqual([w.id]);
    expect(existsSync(second)).toBe(false);
    const kept = join(data, 'workspaces', 'Deleted workspaces');
    const names = readdirSync(kept);
    expect(names).toEqual([expect.stringMatching(/^shared-workspace-9 \(deleted \d{4}-\d{2}-\d{2}\)$/)]);
    expect(readFileSync(join(kept, names[0]!, 'only-here.md'), 'utf8')).toBe('# Only here\n');
  });

  it('joins with a workspace listed whose folder is gone: that one listed with why, the join not held up by it (0151)', async () => {
    const [a, b] = [await owner(), await owner()];
    const data = tmp('data');
    const s = await server(data);
    const gone = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    await s.close();
    running.splice(running.indexOf(s), 1);
    rmSync(gone.path, { recursive: true, force: true });
    await server(data);
    const w = await joinServer(await b.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    expect(readFileSync(join(w.path, 'notes.md'), 'utf8')).toBe('# Notes\n');
    const list = await listServer(data);
    // Once in CI (0.32.2's candidate) its folder was there again as the server opened it ("Not a git repository"), though
    // nothing here was seen to make it again in 3 s after it was taken away: what it held then, said should it come again.
    const there = () => (existsSync(gone.path) ? `its folder there again, holding: ${readdirSync(gone.path, { recursive: true }).join(', ') || 'nothing'}` : 'its folder gone');
    expect(list.find((x) => x.id === gone.id)?.error, there()).toContain('Its folder is gone');
    expect(list.some((x) => x.id === w.id)).toBe(true);
    // And the git it runs, in how it stands.
    expect((await statusServer(data)).git).toMatch(/^(libgit2, |the git program \d+\.\d+)/);
  });

  it('makes no workspace of its own', async () => {
    const data = tmp('data');
    const s = await server(data);
    const res = await fetch(`${s.hub.url}/hub/api/workspaces`, { method: 'POST', headers: { authorization: `Bearer ${s.hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'new', name: 'Mine' }) });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toMatch(/can’t make workspaces/);
  });

  it('is headless: no app, nothing of what it holds over HTTP but its list, no rooms; its workspaces’ hosts not reachable with its code', async () => {
    const a = await owner();
    const data = tmp('data');
    const s = await server(data);
    const w = await joinServer(await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), data);
    const get = (path: string, token: string | null = s.hub.token) => fetch(s.hub.url + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
    // Its list, with its code; nothing without it.
    expect((await get('/hub/api/server')).status).toBe(200);
    expect((await get('/hub/api/server', null)).status).toBe(401);
    // No app, no workspace's API (files, people), no hub's listing, settings or folders: not even with its code.
    for (const path of ['/', '/index.html', `/w/${w.id}/`, `/w/${w.id}/api/peers`, `/w/${w.id}/api/files?path=notes.md`, '/hub/api/workspaces', '/hub/api/settings', '/hub/api/folders']) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(await res.text(), path).toMatch(/serves no app/);
    }
    // No rooms: a WebSocket to a workspace is closed at once.
    const closed = await new Promise<boolean>((done) => {
      const ws = new WebSocket(`${s.hub.url.replace(/^http/, 'ws')}/w/${w.id}/collab?token=${s.hub.token}`);
      ws.onopen = () => done(false);
      ws.onerror = () => done(true);
      ws.onclose = () => done(true);
    });
    expect(closed).toBe(true);
    // Its workspace's own host takes not the server's access code, and listens on no port of its own (0497): nothing
    // reaches it past the hub.
    const inner = s.hub.hub.hostOf(w.id)!;
    expect(inner.token).not.toBe(s.hub.token);
    expect(inner.host.address).toBeNull();
  });
});
