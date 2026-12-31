// The workspace's change feed (0204): every page of a workspace is told when its files change, with no
// document open (no room): made, renamed or deleted through the API, written on disk outside the app,
// brought by a push. Let in by the token as its first message, or as the upgrade's bearer token (a
// server's web side), never without; through a hub as through a host of its own; let go of when the host stops.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { startHost, startHub, type RunningHost, type RunningHub } from './kuraa-host.js';
import { giveWorkspaceId, withBackups } from './backupStore.js';

/** Git served to git (/git: a clone, a push over HTTP) is the git program's (0248): a host with none, as a phone (0260), serves none. */
const SERVES_GIT = process.env.KURAA_GIT !== 'libgit2-alone';

const FAST = { flushMs: 150, idleCommitMs: 600, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const running: (RunningHost | RunningHub)[] = [];
const pages: Page[] = [];

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

function makeRepo(): string {
  const dir = temp('kuraa-changes-');
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test Host');
  git(dir, 'config', 'user.email', 'host@example.org');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

interface Said { type: string; at?: string; paths?: string[] | null; says?: string[] }
interface Page { ws: WebSocket; said: Said[]; closed: Promise<number>; told(path: string): boolean; anything(): boolean }

/** A page following the feed at `base` (a host's address, or a hub's /w/<id>): its token sent first, or as a header. */
function follow(base: string, token: string | null, o: { header?: string } = {}): Page {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/changes`, o.header ? { headers: { authorization: `Bearer ${o.header}` } } : {});
  const said: Said[] = [];
  ws.on('open', () => {
    if (token !== null) ws.send(JSON.stringify({ token }));
  });
  ws.on('message', (data) => said.push(JSON.parse(String(data)) as Said));
  const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
  ws.on('error', () => undefined);
  const files = () => said.filter((m) => m.type === 'files');
  const page: Page = {
    ws,
    said,
    closed,
    told: (path) => files().some((m) => m.paths?.includes(path)),
    anything: () => files().some((m) => m.paths === null),
  };
  pages.push(page);
  return page;
}
const ready = (p: Page, what = 'the feed to let the page in') => until(() => p.said.some((m) => m.type === 'ready'), 10_000, what);

afterEach(async () => {
  for (const p of pages.splice(0)) p.ws.terminate();
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('the change feed', () => {
  let dir: string;
  let host: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(host.url + path, { ...init, headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' } });

  async function start(): Promise<void> {
    dir = makeRepo();
    host = await startHost({ dir, timings: FAST });
    running.push(host);
  }

  it('lets a page in only with the workspace’s token', async () => {
    await start();
    const wrong = follow(host.url, 'not the token');
    expect(await wrong.closed).toBe(4401);
    expect(wrong.said).toEqual([]);
    const right = follow(host.url, host.token);
    await ready(right);
    // As a server's web side passes it on (0170): the token in the upgrade's Authorization header, no message needed.
    const byHeader = follow(host.url, null, { header: host.token });
    await ready(byHeader);
    const wrongAgain = follow(host.url, 'nor this', { header: 'not the token' });
    expect(await wrongAgain.closed).toBe(4401);
  });

  it('tells a page with no document open of files made, renamed and deleted through the API', async () => {
    await start();
    const page = follow(host.url, host.token);
    await ready(page);
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: 'day-one.md', content: '# Day one\n' }) })).status).toBe(201);
    await until(() => page.told('day-one.md'), 10_000, 'the new file told');
    expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'day-one.md', to: 'days/day-one.md' }) })).status).toBe(200);
    await until(() => page.told('days/day-one.md'), 10_000, 'the renamed file told');
    expect((await api(`/api/files?path=${encodeURIComponent('notes.md')}`, { method: 'DELETE' })).status).toBe(200);
    await until(() => page.said.filter((m) => m.type === 'files').some((m) => m.paths?.includes('notes.md')), 10_000, 'the deleted file told');
    // A burst is said at once: a handful of messages, not one for each event.
    expect(page.said.filter((m) => m.type === 'files').length).toBeLessThan(10);
  });

  it('tells a page of files written on disk outside the app, made and changed', async () => {
    await start();
    const page = follow(host.url, host.token);
    await ready(page);
    // Watching starts with the host; a moment for the system's watching to settle (FSEvents).
    await new Promise((r) => setTimeout(r, 300));
    mkdirSync(join(dir, 'sources'));
    writeFileSync(join(dir, 'sources', 'smith-2020.pdf'), '%PDF-1.4 one');
    await until(() => page.told('sources/smith-2020.pdf'), 15_000, 'a file made outside the app told');
    page.said.length = 0;
    writeFileSync(join(dir, 'sources', 'smith-2020.pdf'), '%PDF-1.4 two');
    await until(() => page.told('sources/smith-2020.pdf'), 15_000, 'a file changed outside the app told');
  });

  it('tells a page with no document open what a feature’s person part tells (0298: a device synced, a notebook shown alone asks again)', async () => {
    await start();
    const page = follow(host.url, host.token);
    await ready(page);
    host.host.changes!.feature('devices', { type: 'changed', device: 'tablet' });
    await until(() => page.said.some((m) => m.type === 'feature' && (m as { feature?: unknown }).feature === 'devices'), 10_000, 'the feature’s message told');
  });

  it('says in letting a page in what else it says the changes of, and says each once for a burst, with no files (0622)', async () => {
    await start();
    const page = follow(host.url, host.token);
    await ready(page);
    expect(page.said.find((m) => m.type === 'ready')?.says).toEqual(['peers', 'backups', 'downloads', 'notifications']);
    const feed = host.host.changes!;
    for (let i = 0; i < 3; i++) feed.told('peers');
    feed.told('downloads');
    await until(() => page.said.some((m) => m.type === 'downloads'), 10_000, 'the downloads told');
    await new Promise((r) => setTimeout(r, 300));
    expect(page.said.filter((m) => m.type === 'peers')).toHaveLength(1);
    expect(page.said.some((m) => m.type === 'files' || m.type === 'backups')).toBe(false);
  });

  it('tells a page as your backups change: one added and synced, a save not yet in it (0622)', async () => {
    const bare = temp('kuraa-changes-backup-');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main'], { cwd: bare });
    dir = makeRepo();
    giveWorkspaceId(dir);
    // Pushed a minute after a save: the save said as not yet in it, before.
    host = await startHost({ dir, ...withBackups(), timings: { ...FAST, onlineMs: 60_000 } });
    running.push(host);
    const page = follow(host.url, host.token);
    await ready(page);
    const backups = () => page.said.filter((m) => m.type === 'backups').length;
    const list = async () => ((await (await api('/api/backups')).json()) as { backups: { lastSync: string | null; pending: number | null }[] }).backups;
    expect((await api('/api/backups', { method: 'POST', body: JSON.stringify({ target: bare }) })).status).toBe(201);
    await until(async () => (await list())[0]?.lastSync !== null, 10_000, 'the first push');
    await until(() => backups() > 0, 10_000, 'the backup told');
    const before = backups();
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: 'day-one.md', content: '# Day one\n' }) })).status).toBe(201);
    await until(() => backups() > before, 10_000, 'the save not yet in it told');
    expect((await list())[0]!.pending).toBe(1);
    // Stopped here, the save pushed as it stops, before its backup's folder is taken away.
    running.splice(running.indexOf(host), 1);
    await host.close();
  });

  it.skipIf(!SERVES_GIT)('tells a page that anything may have changed after a push', async () => {
    await start();
    const page = follow(host.url, host.token);
    await ready(page);
    const clone = temp('kuraa-changes-clone-');
    const remote = `${host.url.replace('://', `://kuraa:${host.token}@`)}/git`;
    const run = (...args: string[]) => promisify(execFile)('git', args, { cwd: clone });
    await run('clone', '-q', remote, 'c');
    const c = join(clone, 'c');
    writeFileSync(join(c, 'pushed.md'), '# Pushed\n');
    const inC = (...args: string[]) => promisify(execFile)('git', args, { cwd: c });
    await inC('-c', 'user.name=Pat', '-c', 'user.email=pat@example.org', 'add', '-A');
    await inC('-c', 'user.name=Pat', '-c', 'user.email=pat@example.org', 'commit', '-q', '-m', 'Pushed');
    await inC('push', '-q', 'origin', 'HEAD:main');
    await until(() => page.anything() || page.told('pushed.md'), 10_000, 'the push told');
  });

  it('lets its pages go when the host stops, and says nothing to a page gone', async () => {
    await start();
    const page = follow(host.url, host.token);
    await ready(page);
    running.splice(running.indexOf(host), 1);
    await Promise.race([host.close(), new Promise((_, reject) => setTimeout(() => reject(new Error('the host did not close')), 10_000))]);
    expect(await page.closed).toBeGreaterThan(0);
  });
});

describe('the change feed through a hub', () => {
  let testnet: Testnet;
  beforeAll(async () => {
    testnet = await createTestnet(3);
  });
  afterAll(async () => {
    await testnet.destroy();
  });

  it('is the workspace’s, under /w/<id>, as its rooms are', async () => {
    const h = await startHub({ root: temp('kuraa-changes-hub-'), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
    running.push(h);
    const call = (path: string, init: RequestInit = {}) => fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    expect((await call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field notes' }) })).status).toBe(201);
    const page = follow(`${h.url}/w/field-notes`, h.token);
    await ready(page);
    expect((await call('/w/field-notes/api/files', { method: 'POST', body: JSON.stringify({ path: 'day-one.md', content: '# Day one\n' }) })).status).toBe(201);
    await until(() => page.told('day-one.md'), 10_000, 'the new file told through the hub');
    // Another workspace's feed hears nothing of it.
    expect((await call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Other' }) })).status).toBe(201);
    const other = follow(`${h.url}/w/other`, h.token);
    await ready(other);
    expect((await call('/w/field-notes/api/files', { method: 'POST', body: JSON.stringify({ path: 'day-two.md', content: '# Day two\n' }) })).status).toBe(201);
    await until(() => page.told('day-two.md'), 10_000, 'the second file told');
    expect(other.told('day-two.md')).toBe(false);
  });

  it('tells a page as the workspace’s devices change: syncing turned on (0622)', async () => {
    const dir = makeRepo();
    const host = await startHost({ dir, timings: FAST, invites: { peers: { bootstrap: testnet.bootstrap as never } } });
    running.push(host);
    const page = follow(host.url, host.token);
    await ready(page);
    expect(page.said.some((m) => m.type === 'peers')).toBe(false);
    // Naming this device turns syncing on, for an invitation (peersForInvites).
    const named = await fetch(`${host.url}/api/peers/name`, { method: 'POST', headers: { authorization: `Bearer ${host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Study' }) });
    expect(named.status).toBe(200);
    await until(() => page.said.some((m) => m.type === 'peers'), 10_000, 'the devices told');
    expect(((await (await fetch(`${host.url}/api/peers`, { headers: { authorization: `Bearer ${host.token}` } })).json()) as { enabled: boolean }).enabled).toBe(true);
  });
});
