// A hub: many workspaces behind one address and token, added from the app.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFile, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { promisify } from 'node:util';
import { request, type IncomingHttpHeaders, type IncomingMessage } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { Transform } from 'prosemirror-transform';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless } from '@kuraa-writer/session-prosemirror/testing';
import { DeviceBudget } from '../src/budget.js';
import { EMPTY_TOKEN, Hub, OWNER_OFF, SettingsStore, slugOf, startHost, startHub, withFormats, type RunningHost, type RunningHub } from './kuraa-host.js';
import { isLoopback } from '../src/hub.js';
import { gateFor, hostAllowed } from '../src/origins.js';
import { sayWorkspace, workspaceSaid } from './workspaceSaid.js';

/** Git served to git (/git: a clone, a push over HTTP) is the git program's (0248): a host with none, as a phone (0260), serves none. */
const SERVES_GIT = process.env.KURAA_GIT !== 'libgit2-alone';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const running: (RunningHub | RunningHost)[] = [];
let testnet: Testnet;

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

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

async function hub(root = temp('kuraa-hub-'), token?: string): Promise<RunningHub> {
  const h = await startHub({ root, token, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
  running.push(h);
  return h;
}

const call = (h: RunningHub, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

async function until(cond: () => boolean | Promise<boolean>, ms = 10_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

describe('a hub', () => {
  it('names folders from workspace names', () => {
    expect(slugOf('Field notes, 2026')).toBe('field-notes-2026');
    expect(slugOf('Café Ålesund')).toBe('cafe-alesund');
    expect(slugOf('  ')).toBe('workspace');
    expect(slugOf('Nul')).toBe('nul-workspace');
  });

  it.skipIf(!SERVES_GIT)('makes a new workspace as a git folder, and serves it under /w/<id> like a host of its own', async () => {
    const h = await hub();
    expect((await fetch(`${h.url}/hub/api/workspaces`)).status).toBe(401);
    expect(await (await call(h, '/hub/api/workspaces')).json()).toEqual({ workspaces: [], canAdd: true, canInvite: true, canOpenFolder: true, canChangeSettings: false, folder: h.hub.root, trash: false });
    const made = await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field notes' }) });
    expect(made.status).toBe(201);
    const { workspace } = (await made.json()) as { workspace: { id: string; path: string; name: string } };
    expect(workspace).toMatchObject({ id: 'field-notes', name: 'Field notes', peers: false });
    expect(git(workspace.path, 'log', '--format=%s')).toBe('Initialise workspace');
    // A second of the same name gets its own folder.
    const again = (await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field notes' }) })).json()) as { workspace: { id: string } };
    expect(again.workspace.id).toBe('field-notes-2');

    // The workspace's API, through the hub: its name is the one given.
    expect(await (await call(h, '/w/field-notes/api/workspace')).json()).toMatchObject({ name: 'Field notes', branch: git(workspace.path, 'branch', '--show-current') });
    expect((await call(h, '/w/field-notes/api/files', { method: 'POST', body: JSON.stringify({ path: 'day-one.md', content: '---\ntitle: Day one\n---\n\nTide out.\n' }) })).status).toBe(201);
    expect(readFileSync(join(workspace.path, 'day-one.md'), 'utf8')).toContain('Tide out.');
    // A file read that may find nothing (0536): nothing there (204) where asked if-any; else refused, as before.
    expect(await (await call(h, '/w/field-notes/api/files?path=day-one.md&if-any=1')).text()).toContain('Tide out.');
    expect((await call(h, '/w/field-notes/api/files?path=.kuraa%2Freferences.json&if-any=1')).status).toBe(204);
    expect((await call(h, '/w/field-notes/api/files?path=.kuraa%2Freferences.json')).status).toBe(404);
    // A workspace not the hub's said so (0536), for the page to read the list again.
    const nowhere = await call(h, '/w/nowhere/api/workspace');
    expect([nowhere.status, ((await nowhere.json()) as { noWorkspace?: boolean }).noWorkspace]).toEqual([404, true]);
    expect((await call(h, '/api/workspace')).status).toBe(404);

    // Its rooms too: a live client through the hub's address.
    const { room } = (await (await call(h, '/w/field-notes/api/rooms?path=day-one.md')).json()) as { room: string };
    const c = connectHeadless({ url: `${h.url.replace(/^http/, 'ws')}/w/field-notes/collab`, room, token: h.token, user: { name: 'Ada', email: 'ada@example.org', color: '#d33' }, schema: pandocMarkdown.schema });
    try {
      await c.ready;
      const doc = c.read();
      let pos = -1;
      doc.descendants((n, p) => {
        if (pos < 0 && n.isTextblock && n.textContent.includes('Tide')) pos = p + 1;
        return pos < 0;
      });
      c.write(new Transform(doc).insert(pos, pandocMarkdown.schema.text('Live: ')).doc);
      await until(() => readFileSync(join(workspace.path, 'day-one.md'), 'utf8').includes('Live: Tide out.'), 15_000, 'the edit on disk');
    } finally {
      c.destroy();
    }
    // Git, too.
    const clone = temp('kuraa-hub-clone-');
    // Not execFileSync: the hub answers from this same process.
    await promisify(execFile)('git', ['clone', '-q', `${h.url.replace('://', `://kuraa:${h.token}@`)}/w/field-notes/git`, join(clone, 'c')]);
    expect(existsSync(join(clone, 'c', 'day-one.md'))).toBe(true);
  });

  it('closes while people are still connected to a workspace', async () => {
    const h = await hub();
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Open' }) });
    await call(h, '/w/open/api/files', { method: 'POST', body: JSON.stringify({ path: 'a.md', content: '# A\n' }) });
    const { room } = (await (await call(h, '/w/open/api/rooms?path=a.md')).json()) as { room: string };
    const c = connectHeadless({ url: `${h.url.replace(/^http/, 'ws')}/w/open/collab`, room, token: h.token, user: { name: 'Ada', email: '', color: '#d33' }, schema: pandocMarkdown.schema });
    await c.ready;
    running.splice(running.indexOf(h), 1);
    await Promise.race([h.close(), new Promise((_, reject) => setTimeout(() => reject(new Error('the hub did not close')), 5000))]);
    c.destroy();
  });

  it('lets go of a budget it shares with other hubs as it closes (0831 B1)', async () => {
    // Under a device's app one budget serves every person's hub (deviceEntry.ts), and outlives each.
    const budget = new DeviceBudget();
    let listening = 0;
    const listen = budget.onBudget.bind(budget);
    budget.onBudget = (fn) => {
      listening++;
      const stop = listen(fn);
      return () => {
        listening--;
        stop();
      };
    };
    const h = await startHub({ root: temp('kuraa-hub-'), budget, hosts: { timings: FAST } });
    expect(listening).toBeGreaterThan(0);
    await h.close();
    expect(listening).toBe(0);
  });

  it('keeps its list across restarts, and takes a workspace off it without touching its folder', async () => {
    const root = temp('kuraa-hub-');
    const first = await hub(root);
    await call(first, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
    await first.close();
    running.splice(running.indexOf(first), 1);
    const second = await hub(root, first.token);
    expect(((await (await call(second, '/hub/api/workspaces')).json()) as { workspaces: { id: string }[] }).workspaces.map((w) => w.id)).toEqual(['thesis']);
    expect((await call(second, '/w/thesis/api/tree')).status).toBe(200);
    expect((await call(second, '/hub/api/workspaces/thesis', { method: 'DELETE' })).status).toBe(200);
    expect((await call(second, '/w/thesis/api/tree')).status).toBe(404);
    expect(existsSync(join(root, 'thesis', '.git'))).toBe(true);
    // A workspace whose folder went away is listed, with why.
    await call(second, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Gone' }) });
    await second.close();
    running.splice(running.indexOf(second), 1);
    rmSync(join(root, 'gone'), { recursive: true, force: true });
    const third = await hub(root, first.token);
    // Listed as opening until it has been tried (0103).
    const listed = async (h: RunningHub) => {
      const all = async () => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string; error?: string; opening?: boolean }[] }).workspaces;
      await until(async () => (await all()).every((w) => !w.opening), 15_000, 'every workspace tried');
      return all();
    };
    const list = await listed(third);
    expect(list).toEqual([expect.objectContaining({ id: 'gone', error: expect.stringContaining('Its folder is gone') })]);
    expect((await call(third, '/w/gone/api/tree')).status).toBe(503);
    // Its folder named to the owner alone: to a request without the access code, and to whoever is not the hub's owner
    // (a server device's person, one reaching a hub open to the network), the kind of error, no folder of this computer.
    expect(list[0]!.error).toContain(join(root, 'gone'));
    const unasked = await fetch(`${third.url}/w/gone/api/tree`);
    expect(unasked.status).toBe(503);
    expect(((await unasked.json()) as { error: string }).error).toBe('Its folder is gone');
    await third.close();
    running.splice(running.indexOf(third), 1);
    const notOwner = await startHub({ root, token: first.token, owner: false, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
    running.push(notOwner);
    const theirs = await listed(notOwner);
    expect(theirs).toEqual([expect.objectContaining({ id: 'gone', error: 'Its folder is gone' })]);
    expect(JSON.stringify(theirs)).not.toContain(root);
    const passed = await call(notOwner, '/w/gone/api/tree');
    expect(passed.status).toBe(503);
    expect(((await passed.json()) as { error: string }).error).toBe('Its folder is gone');
  });

  it('gives every workspace the features of the components named by package (0196)', async () => {
    const dir = temp('kuraa-pkg-');
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Ada');
    git(dir, 'config', 'user.email', 'ada@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    const cloud = join(import.meta.dirname, 'fixtures', 'acme-cloud');
    const h = await startHub({ folder: { dir }, hosts: { timings: FAST, features: [], run: { components: [cloud] } } });
    running.push(h);
    const features = (await (await call(h, `/w/${slugOf(basename(dir))}/api/features`)).json()) as { features: { id: string }[] };
    expect(features.features.map((f) => f.id)).toEqual(['acme.cloud']);
  });

  it('of one folder: serves it as its only workspace, and lets no one add or remove workspaces', async () => {
    const dir = temp('kuraa-one-');
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Ada');
    git(dir, 'config', 'user.email', 'ada@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    const h = await startHub({ folder: { dir }, hosts: { timings: FAST } });
    running.push(h);
    const id = slugOf(basename(dir));
    // Invites are always on: every member has the same say (0038). Opening other folders is not (one folder).
    expect(await (await call(h, '/hub/api/workspaces')).json()).toEqual({
      workspaces: [{ id, name: basename(dir), path: dir, peers: false }], canAdd: false, canInvite: true, canOpenFolder: false, canChangeSettings: false, trash: false,
    });
    expect(((await (await call(h, `/w/${id}/api/tree`)).json()) as { files: { path: string }[] }).files.map((f) => f.path)).toContain('notes.md');
    expect((await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'More' }) })).status).toBe(403);
    expect((await call(h, `/hub/api/workspaces/${id}`, { method: 'DELETE' })).status).toBe(403);
    expect((await call(h, '/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path: dir }) })).status).toBe(403);
    // It keeps no list beside the folder.
    expect(existsSync(join(dir, '.kuraa-workspaces.json'))).toBe(false);
  });

  it('refuses an empty access code, which git with no password would give', () => {
    const root = temp('kuraa-hub-empty-token-');
    for (const token of ['', '  ']) expect(() => new Hub({ root, host: '0.0.0.0', token })).toThrow(EMPTY_TOKEN);
    expect(EMPTY_TOKEN).toContain('KURAA_TOKEN');
    expect(new Hub({ root }).token).toMatch(/^[\w-]{24}$/);
  });

  it('has the formats its program gives it, none of its own: Kuraa’s, with what their manifests acknowledge (0634)', async () => {
    const root = temp('kuraa-hub-formats-');
    const names = async (hub: Hub) => (await hub.components.acknowledgments()).map((a) => a.name);
    // Given none: no format's service, no format's manifest.
    expect(await names(new Hub({ root }))).toEqual([]);
    // Given Kuraa's, as its programs give them: office's service (LibreOffice) and format-pdf's manifest (PDF.js).
    expect(await names(new Hub({ root, hosts: withFormats({}) }))).toEqual(['LibreOffice', 'PDF.js']);
  });

  it('gives the owner’s features only listening on this computer alone, and says why not', async () => {
    expect(isLoopback('127.0.0.1')).toBe(true);
    expect(isLoopback('::1')).toBe(true);
    expect(isLoopback('localhost')).toBe(true);
    expect(isLoopback('0.0.0.0')).toBe(false);
    expect(isLoopback('192.168.1.4')).toBe(false);
    const root = temp('kuraa-hub-net-');
    const settings = new SettingsStore(join(temp('kuraa-hub-net-settings-'), 'settings.json'));
    // Not started: listening on the network is not needed to see what it would allow.
    const open = new Hub({ root, host: '0.0.0.0', settings });
    expect(open.owner).toBe(false);
    expect(open.listing()).toMatchObject({ canAdd: true, canInvite: true, canOpenFolder: false, canChangeSettings: false, ownerOff: OWNER_OFF });
    expect(OWNER_OFF).toContain('while this host is open to the network');
    for (const refused of [open.preferences.settingsView(), open.preferences.saveSettings({}), open.places.folders(null), open.places.openFolder(root, true)]) {
      await expect(refused).rejects.toMatchObject({ status: 403, message: OWNER_OFF });
    }
    const own = new Hub({ root, settings });
    expect(own.owner).toBe(true);
    expect(own.listing()).toMatchObject({ canOpenFolder: true, canChangeSettings: true });
    expect(own.listing().ownerOff).toBeUndefined();
  });

  it('keeps its owner’s identity with no workspace open: made, and paired (0386)', async () => {
    const was = process.env.KURAA_PERSON;
    process.env.KURAA_PERSON = join(temp('kuraa-hub-person-'), 'person.json');
    try {
      const h = await startHub({ root: temp('kuraa-hub-noworkspace-'), token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
      running.push(h);
      const api = (path: string, init: RequestInit = {}, token = 'tok') => fetch(`${h.url}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
      expect((await api('/api/person', {}, 'wrong')).status).toBe(401);
      expect(((await (await api('/api/person')).json()) as { person: { identity: unknown } }).person.identity).toBeNull();
      // Made here, as the welcome does.
      expect((await api('/api/person', { method: 'POST', body: JSON.stringify({ name: 'Ada' }) })).status).toBe(201);
      // Its words shown, asking the device holding your identity to vouch for this one (0454), and asked how it went.
      const offered = await api('/api/pair', { method: 'POST', body: JSON.stringify({ kind: 'device' }) });
      expect(offered.status).toBe(201);
      const { id } = (await offered.json()) as { id: string };
      expect(((await (await api(`/api/pair/${id}`)).json()) as { state: string }).state).toBe('waiting');
      await api(`/api/pair/${id}`, { method: 'DELETE' });
      // A workspace's other routes are still a workspace's.
      expect(await (await api('/api/files')).json()).toMatchObject({ hub: true });
    } finally {
      if (was === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = was;
    }
  });

  it('answers pages only at a name for this computer, and lets other origins read it or open rooms only if named', async () => {
    const dir = temp('kuraa-hub-gate-');
    git(dir, 'init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, '-c', 'user.name=A', '-c', 'user.email=a@a', 'commit', '-qm', 'Initial');
    const h = await startHub({ folder: { dir }, hosts: { timings: FAST }, allowOrigins: ['http://dev.example:5173/'] });
    running.push(h);
    const id = slugOf(basename(dir));
    const { port } = new URL(h.url);
    /** A request with the headers a browser would send (fetch cannot set Host). */
    const ask = (path: string, headers: Record<string, string>, method = 'GET') => new Promise<{ status: number; headers: IncomingHttpHeaders }>((done, fail) => {
      request({ host: '127.0.0.1', port, path, method, headers: { authorization: `Bearer ${h.token}`, ...headers } }, (res) => {
        res.resume();
        done({ status: res.statusCode!, headers: res.headers });
      }).on('error', fail).end();
    });
    // A name made to point here (DNS rebinding) is turned away, by the hub and by its workspaces.
    expect((await ask('/hub/api/workspaces', { host: `evil.example:${port}` })).status).toBe(421);
    expect((await ask(`/w/${id}/api/tree`, { host: `evil.example:${port}` })).status).toBe(421);
    for (const host of [`localhost:${port}`, `127.0.0.1:${port}`, 'localhost:5173']) expect((await ask(`/w/${id}/api/tree`, { host })).status).toBe(200);
    // Another origin reads nothing unless named: no CORS headers for it.
    const other = await ask(`/w/${id}/api/tree`, { host: `127.0.0.1:${port}`, origin: 'https://evil.example' }, 'OPTIONS');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
    const named = await ask(`/w/${id}/api/tree`, { host: `127.0.0.1:${port}`, origin: 'http://dev.example:5173' }, 'OPTIONS');
    expect(named.headers['access-control-allow-origin']).toBe('http://dev.example:5173');
    // A server account's grant for one act may be sent from it too (0702).
    expect(named.headers['access-control-allow-headers']).toContain('x-kuraa-account-grant');
    // Every method the routes take, PUT too (0613 L4: the hub's settings, the device's, a workspace's files).
    expect(named.headers['access-control-allow-methods']?.split(', ')).toEqual(expect.arrayContaining(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']));
    expect((await ask('/hub/api/workspaces', { host: `127.0.0.1:${port}`, origin: 'http://dev.example:5173' })).headers['access-control-allow-origin']).toBe('http://dev.example:5173');
    // Rooms: from its own origin, one named and the desktop app's files; not from another, nor at another name.
    const opens = (headers: Record<string, string>) => new Promise<boolean>((done) => {
      request({ host: '127.0.0.1', port, path: `/w/${id}/collab`, headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } })
        .on('upgrade', (_res, socket) => {
          socket.destroy();
          done(true);
        })
        .on('response', () => done(false))
        .on('error', () => done(false))
        .end();
    });
    expect(await opens({ host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}` })).toBe(true);
    expect(await opens({ host: `127.0.0.1:${port}`, origin: 'http://dev.example:5173' })).toBe(true);
    expect(await opens({ host: `127.0.0.1:${port}`, origin: 'file://' })).toBe(true);
    expect(await opens({ host: `127.0.0.1:${port}`, origin: 'https://evil.example' })).toBe(false);
    expect(await opens({ host: `evil.example:${port}`, origin: `http://evil.example:${port}` })).toBe(false);
  });

  it('answers a request whose address cannot be read, with or without the access code, and stays up', async () => {
    const dir = temp('kuraa-hub-bad-');
    git(dir, 'init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, '-c', 'user.name=A', '-c', 'user.email=a@a', 'commit', '-qm', 'Initial');
    const h = await startHub({ folder: { dir }, hosts: { timings: FAST } });
    running.push(h);
    const { port } = new URL(h.url);
    const errors: unknown[] = [];
    const caught = (e: unknown) => errors.push(e);
    process.on('unhandledRejection', caught);
    process.on('uncaughtException', caught);
    try {
      const ask = (path: string, upgrade = false) => new Promise<number>((done) => {
        const req = request({ host: '127.0.0.1', port, path, headers: upgrade ? { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', 'sec-websocket-version': '13' } : {} }, (res) => {
          res.resume();
          done(res.statusCode ?? 0);
        });
        // An upgrade refused: the connection is closed, no answer.
        req.on('error', () => done(0));
        req.on('upgrade', (_res, socket) => {
          socket.destroy();
          done(101);
        });
        req.end();
      });
      for (const path of ['//', '///', '//[', '//%']) {
        expect(await ask(path)).toBe(400);
        expect(await ask(path, true)).toBe(0);
        // The workspace's own host, handed it by the hub (0497): no port of its own to reach it past the hub.
        const [id] = [...(h.hub as unknown as { hosts: Map<string, unknown> }).hosts.keys()];
        expect(h.hub.hostOf(id!)!.host.address).toBeNull();
        expect(await ask(`/w/${id}${path}`)).toBe(400);
        expect(await ask(`/w/${id}${path}`, true)).toBe(0);
      }
      await new Promise((r) => setTimeout(r, 50));
      expect(errors).toEqual([]);
      expect((await fetch(`${h.url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${h.token}` } })).status).toBe(200);
    } finally {
      process.off('unhandledRejection', caught);
      process.off('uncaughtException', caught);
    }
  });

  it('on the network, answers at any name', () => {
    const asking = (host: string) => ({ headers: { host } }) as IncomingMessage;
    expect(hostAllowed(asking('kuraa.example.org'), gateFor('0.0.0.0'))).toBe(true);
    expect(hostAllowed(asking('kuraa.example.org'), gateFor('127.0.0.1'))).toBe(false);
    expect(hostAllowed(asking('[::1]:4321'), gateFor('::1'))).toBe(true);
  });

  it('a host started on its own says it is not a hub, so a client shows it as one workspace', async () => {
    const dir = temp('kuraa-host-');
    const h = await startHost({ dir, init: true, timings: FAST, staticDir: dir });
    running.push(h);
    const res = await fetch(`${h.url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${h.token}` } });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: expect.stringContaining('not a hub') });
  });

  it('of one folder: makes it a repository with init, and will not start on a folder it cannot open', async () => {
    const dir = temp('kuraa-one-new-');
    const h = await startHub({ folder: { dir, init: true }, hosts: { timings: FAST } });
    running.push(h);
    expect(existsSync(join(dir, '.git'))).toBe(true);
    await expect(startHub({ folder: { dir: join(dir, 'not-there') }, hosts: { timings: FAST } })).rejects.toThrow();
  });

  it('syncs a workspace once it is shared, and only then: one on this computer alone has nothing to sync with', async () => {
    const root = temp('kuraa-hub-');
    const syncing = async (h: RunningHub) => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { peers: boolean }[] }).workspaces.map((w) => w.peers);
    // Once its workspaces have opened: the hub answers before (0103), and says which are opening.
    const restart = async (h: RunningHub) => {
      await h.close();
      running.splice(running.indexOf(h), 1);
      const next = await hub(root, h.token);
      await next.hub.opened();
      return next;
    };
    let h = await hub(root);
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Diary' }) });
    expect(await syncing(h)).toEqual([false, false]);
    // Not shared, not syncing, after a restart too: nothing is announced for them.
    h = await restart(h);
    expect(await syncing(h)).toEqual([false, false]);
    // Made shared outside the hub (kuraa invite, say): it syncs from its next start on, and the other still does not.
    sayWorkspace(join(root, 'thesis'), { workspace: 'ab'.repeat(16) });
    sayWorkspace(join(root, 'thesis'), { secret: 'cd'.repeat(32) });
    h = await restart(h);
    expect(await syncing(h)).toEqual([true, false]);
  });

  it('back from the background while it was still saving: its devices kept, not let go of once the saving ends (0327)', async () => {
    const root = temp('kuraa-hub-');
    let h = await hub(root);
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
    sayWorkspace(join(root, 'thesis'), { workspace: 'ab'.repeat(16) });
    sayWorkspace(join(root, 'thesis'), { secret: 'cd'.repeat(32) });
    await h.close();
    running.splice(running.indexOf(h), 1);
    h = await hub(root, h.token);
    await h.hub.opened();
    const node = () => (h.hub as unknown as { hosts: Map<string, { host: RunningHost['host'] }> }).hosts.get('thesis')!.host.peers!.node as unknown as { away: { suspended: boolean } };
    // Away, and back before the saving is done (on a phone it takes a second or two).
    const away = h.hub.suspend();
    await h.hub.resume();
    await away;
    expect(node().away.suspended).toBe(false);
    // And away for good: let go of.
    await h.hub.suspend();
    expect(node().away.suspended).toBe(true);
  });

  it('listens no more while its app is away, and again at the same address once it is back, those connected staying (1083)', async () => {
    const h = await hub();
    const port = Number(new URL(h.url).port);
    const asked = () => fetch(`${h.url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${h.token}`, connection: 'close' } }).then((r) => r.status, () => 'refused');
    expect(await asked()).toBe(200);
    // Someone connected, as the page is.
    const there = connect(port, '127.0.0.1');
    await once(there, 'connect');
    let gone = false;
    there.once('close', () => (gone = true));
    // In the middle of asking something, the hub having begun to read it (it says to go on): a connection with nothing
    // asked on it yet is an idle one, which goes with the listening.
    const asks = JSON.stringify({ kind: 'new', name: 'Thesis' });
    there.write(`POST /hub/api/workspaces HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer ${h.token}\r\nContent-Type: application/json\r\nContent-Length: ${asks.length}\r\nExpect: 100-continue\r\n\r\n`);
    expect(String((await once(there, 'data'))[0])).toContain('100 Continue');
    await h.hub.suspend();
    await until(async () => (await asked()) === 'refused', 2000, 'no one listening');
    // A round in the background has no page to answer.
    await h.hub.round(200);
    expect(await asked()).toBe('refused');
    await h.hub.suspend();
    // Another at the address meanwhile: said, and nothing thrown.
    const other = createServer().listen(port, '127.0.0.1');
    await once(other, 'listening');
    const said: boolean[] = [];
    await h.hub.resume({ listens: (ok) => said.push(ok) });
    await until(() => said.length === 1, 5000, 'said that it could not');
    expect(said).toEqual([false]);
    await new Promise((r) => other.close(r));
    await h.hub.suspend();
    await h.hub.resume({ listens: (ok) => said.push(ok) });
    await until(() => said.length === 2, 5000, 'said that it listens');
    expect(said).toEqual([false, true]);
    expect(await asked()).toBe(200);
    // Away and back in one breath, over and over: listening at the end of it.
    for (let i = 0; i < 5; i++) void h.hub.suspend().then(() => undefined);
    await h.hub.resume();
    await until(async () => (await asked()) === 200, 5000, 'listening after it all');
    // The one connected before goes on where it was, and is answered.
    expect(gone).toBe(false);
    there.write(asks);
    expect(String((await once(there, 'data'))[0])).toContain('201 Created');
    there.destroy();
  }, 30_000);

  it('answers as soon as it listens, its workspaces opening meanwhile: what is asked of one waits for it (0103)', async () => {
    const root = temp('kuraa-hub-');
    let h = await hub(root);
    for (const name of ['Thesis', 'Diary']) await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) });
    await h.close();
    running.splice(running.indexOf(h), 1);
    h = await hub(root, h.token);
    // Asked at once: each is opening or open, and one asked of is answered once it has opened (never 503).
    const list = ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string; opening?: boolean; error?: string }[] }).workspaces;
    expect(list.map((w) => w.id)).toEqual(['thesis', 'diary']);
    expect(list.every((w) => !w.error)).toBe(true);
    const asked = await call(h, '/w/diary/api/workspace');
    expect(asked.status).toBe(200);
    await h.hub.opened();
    const after = ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { opening?: boolean }[] }).workspaces;
    expect(after.some((w) => w.opening)).toBe(false);
  });

  it('writes nothing to its list once it is closed, a save of it asked for just before being waited for', async () => {
    const h = await hub();
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
    const { registry, table } = h.hub as unknown as { registry: string; table: { save(): Promise<void> } };
    // As a workspace saying its name does, waited for by no one: enough of them to outlast the rest of the closing.
    let written = 0;
    for (let i = 0; i < 200; i++) void table.save().then(() => written++);
    await h.close();
    running.splice(running.indexOf(h), 1);
    expect(written).toBe(200);
    rmSync(registry);
    await new Promise((r) => setTimeout(r, 200));
    expect(existsSync(registry)).toBe(false);
  });

  it('opens first, as it starts again, the workspace whose file list a page asked for as its own', async () => {
    const root = temp('kuraa-hub-');
    let h = await hub(root);
    for (const name of ['Thesis', 'Diary', 'Letters']) await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) });
    // Asked without the access code (any web page can make the request): refused, and nothing noted.
    expect((await fetch(`${h.url}/w/diary/api/tree?shown=1`)).status).toBe(401);
    expect((await call(h, '/w/letters/api/tree?shown=1')).status).toBe(200);
    // Another's list asked for, not as the page's own (a dialog listing another workspace's files): not kept.
    expect((await call(h, '/w/thesis/api/tree')).status).toBe(200);
    const kept = join(dirname((h.hub as unknown as { registry: string }).registry), '.kuraa-shown-workspace');
    await until(() => existsSync(kept) && readFileSync(kept, 'utf8').trim() === 'letters', 5000, 'the shown workspace kept');
    // Asked without the code after it: Letters still the one kept.
    expect((await fetch(`${h.url}/w/thesis/api/tree?shown=1`)).status).toBe(401);
    await new Promise((r) => setTimeout(r, 300));
    expect(readFileSync(kept, 'utf8').trim()).toBe('letters');
    await h.close();
    running.splice(running.indexOf(h), 1);
    h = await hub(root, h.token);
    // Letters opened, the others still waiting for it; then all of them.
    await until(async () => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string; opening?: boolean }[] }).workspaces.some((w) => w.id === 'letters' && !w.opening), 10_000, 'letters open');
    await h.hub.opened();
    const order = [...(h.hub as unknown as { hosts: Map<string, unknown> }).hosts.keys()];
    expect(order[0]).toBe('letters');
    expect(order.slice(1).sort()).toEqual(['diary', 'thesis']);
  });

  it('closes with a room asked for while its workspace was opening: the WebSocket let go of, not passed through after', async () => {
    const root = temp('kuraa-hub-');
    let h = await hub(root);
    for (const name of ['Thesis', 'Diary']) await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) });
    await h.close();
    running.splice(running.indexOf(h), 1);
    h = await hub(root, h.token);
    const port = new URL(h.url).port;
    // A page asking for a room as the hub starts (a server device, started again as a browser signs in: 0174), the
    // workspace still opening; and the hub closed meanwhile.
    let socket: import('node:net').Socket | null = null;
    request({ host: '127.0.0.1', port, path: '/w/diary/collab', headers: { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}`, connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' } })
      .on('upgrade', (_res, s) => (socket = s))
      .on('error', () => undefined)
      .end();
    const list = ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string; opening?: boolean }[] }).workspaces;
    expect(list.find((w) => w.id === 'diary')?.opening).toBe(true);
    const closing = h.close().then(() => 'closed');
    running.splice(running.indexOf(h), 1);
    // It closes, whatever the page does: it held the hub's closing (and a server device's, and the request that stopped it) until
    // the page let go.
    const closed = await Promise.race([closing, new Promise((r) => setTimeout(() => r('waiting'), 5000))]);
    const passed = socket !== null;
    (socket as import('node:net').Socket | null)?.destroy();
    await closing;
    expect(closed).toBe('closed');
    expect(passed).toBe(false);
  });

  it('holds nothing of a request to a workspace still opening from someone without the token, nor more than a request may send (0613 L3)', async () => {
    const root = temp('kuraa-hub-');
    let h = await hub(root);
    for (const name of ['Thesis', 'Diary']) await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) });
    await h.close();
    running.splice(running.indexOf(h), 1);
    h = await hub(root, h.token);
    const port = new URL(h.url).port;
    /** A body said to be large, never sent whole: answered at once, not read first, nor held till the workspace opens. */
    const sent = (token: string, length: number) => new Promise<number | string>((done) => {
      const req = request({ host: '127.0.0.1', port, path: '/w/diary/api/files', method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'content-length': String(length) } }, (res) => {
        res.resume();
        done(res.statusCode ?? 0);
        req.destroy();
      });
      req.on('error', () => undefined);
      req.write('{"');
      setTimeout(() => done('still reading'), 2000);
    });
    const [stranger, large] = await Promise.all([sent('not-the-token', 1024), sent(h.token, 65 * 1024 * 1024)]);
    expect(stranger).toBe(401);
    expect(large).toBe(413);
    // One with the token, of a size a request may be, still waits for the workspace and is answered by it.
    expect((await call(h, '/w/diary/api/files', { method: 'POST', body: JSON.stringify({ path: 'late.md', content: '# Late\n' }) })).status).toBe(201);
  });

  it('says which workspaces a cloud storage service keeps, and moves one out, into its folder, where it opens again (0103)', async () => {
    const home = temp('kuraa-home-');
    const was = process.env.HOME;
    process.env.HOME = home;
    try {
      const kept = join(home, 'Dropbox', 'Notes');
      mkdirSync(kept, { recursive: true });
      git(kept, 'init', '-q', '-b', 'main');
      git(kept, 'config', 'user.name', 'Ada');
      git(kept, 'config', 'user.email', 'ada@example.org');
      writeFileSync(join(kept, 'a.md'), '---\ntitle: A\n---\n\nHello.\n');
      git(kept, 'add', '-A');
      git(kept, 'commit', '-q', '-m', 'Initial');
      const root = join(home, 'Kuraa Workspaces');
      const h = await hub(root);
      const added = (await (await call(h, '/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path: kept }) })).json()) as { workspace: { id: string; cloud?: string } };
      expect(added.workspace.cloud).toBe('Dropbox');
      const { id } = added.workspace;
      // One no service keeps is not moved.
      await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Here' }) });
      expect((await call(h, '/hub/api/workspaces/here/move', { method: 'POST' })).status).toBe(400);
      const moved = await call(h, `/hub/api/workspaces/${id}/move`, { method: 'POST' });
      expect(moved.status).toBe(200);
      const { workspace } = (await moved.json()) as { workspace: { path: string; cloud?: string; error?: string } };
      expect(workspace).toMatchObject({ path: join(root, 'Notes') });
      expect(workspace.cloud).toBeUndefined();
      expect(workspace.error).toBeUndefined();
      expect(existsSync(kept)).toBe(false);
      // Its own history, and what a Kuraa must know to change it (0208) said as it was first opened.
      expect(git(join(root, 'Notes'), 'log', '--format=%s').split('\n')).toEqual(['Say what a Kuraa must know to change this workspace: kuraa-fields', 'Initial']);
      // Served from where it is now, and kept so on the list.
      expect((await call(h, `/w/${id}/api/workspace`)).status).toBe(200);
      expect(JSON.parse(readFileSync(join(root, '.kuraa-workspaces.json'), 'utf8')).find((e: { id: string }) => e.id === id).dir).toBe(join(root, 'Notes'));
    } finally {
      process.env.HOME = was;
    }
  });

  it('names this device as its person says, in every workspace: those open at once, those opened after (0332)', async () => {
    const root = temp('kuraa-hub-');
    const settings = join(temp('kuraa-hub-device-settings-'), 'settings.json');
    const start = async (token?: string) => {
      const h = await startHub({ root, token, settings: new SettingsStore(settings), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
      running.push(h);
      await h.hub.opened();
      return h;
    };
    const restart = async (h: RunningHub) => {
      await h.close();
      running.splice(running.indexOf(h), 1);
      return start(h.token);
    };
    const shared = (dir: string, n: string) => {
      sayWorkspace(dir, { workspace: n.repeat(32) });
      sayWorkspace(dir, { secret: 'cd'.repeat(32) });
    };
    const device = async (h: RunningHub) => (await (await call(h, '/hub/api/device')).json()) as { name: string; chosen: boolean };
    let h = await start();
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Diary' }) });
    shared(join(root, 'thesis'), 'a');
    h = await restart(h);
    // Not yet named: what its workspaces call it, from the computer's name.
    expect(await device(h)).toMatchObject({ chosen: false });
    // Named: as written, its spaces tidied, and at once in the workspace that syncs.
    const named = await call(h, '/hub/api/device', { method: 'PUT', body: JSON.stringify({ name: '  Ada’s   Mac ' }) });
    expect(await named.json()).toEqual({ name: 'Ada’s Mac', chosen: true });
    expect(workspaceSaid(join(root, 'thesis'), 'deviceName')).toBe('Ada’s Mac');
    expect(((await (await call(h, '/w/thesis/api/peers')).json()) as { device: { name: string } }).device.name).toBe('Ada’s Mac');
    // The hub's settings saved from a page that loaded them before: the name stays.
    const view = (await (await call(h, '/hub/api/settings')).json()) as { settings: Record<string, unknown> };
    await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...view.settings, deviceName: null, saveSeconds: 30 }) });
    expect(await device(h)).toEqual({ name: 'Ada’s Mac', chosen: true, release: null });
    // A workspace shared later takes it as it opens; so does the next start.
    shared(join(root, 'diary'), 'b');
    h = await restart(h);
    await until(() => { try { return workspaceSaid(join(root, 'diary'), 'deviceName') === 'Ada’s Mac'; } catch { return false; } }, 10_000, 'the name in the diary');
    expect(await device(h)).toEqual({ name: 'Ada’s Mac', chosen: true, release: null });
    // Renamed from a workspace's Devices: the device's, in all of them.
    expect((await call(h, '/w/diary/api/peers/name', { method: 'POST', body: JSON.stringify({ name: 'Studio' }) })).status).toBeLessThan(300);
    expect(await device(h)).toEqual({ name: 'Studio', chosen: true, release: null });
    expect(workspaceSaid(join(root, 'thesis'), 'deviceName')).toBe('Studio');
    // A name must be something.
    expect((await call(h, '/hub/api/device', { method: 'PUT', body: JSON.stringify({ name: '   ' }) })).status).toBe(400);
  });

  it('keeps what this device saves (0389) at once, apart from the settings: a page’s settings saved after never undo it', async () => {
    const root = temp('kuraa-hub-');
    const settings = join(temp('kuraa-hub-saving-settings-'), 'settings.json');
    const h = await startHub({ root, settings: new SettingsStore(settings), hosts: { timings: FAST } });
    running.push(h);
    const saving = async () => (await (await call(h, '/hub/api/saving')).json()) as Record<string, string>;
    expect(await saving()).toEqual({ saveBattery: 'system', saveData: 'system' });
    const view = (await (await call(h, '/hub/api/settings')).json()) as { settings: Record<string, unknown> };
    const put = await call(h, '/hub/api/saving', { method: 'PUT', body: JSON.stringify({ saveData: 'always' }) });
    expect(await put.json()).toEqual({ saveBattery: 'system', saveData: 'always' });
    await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...view.settings, saveSeconds: 30 }) });
    expect(await saving()).toEqual({ saveBattery: 'system', saveData: 'always' });
    expect(JSON.parse(readFileSync(settings, 'utf8'))).toMatchObject({ saveData: 'always' });
    expect((await call(h, '/hub/api/saving', { method: 'PUT', body: JSON.stringify({ saveBattery: 'sometimes' }) })).status).toBe(400);
    // The hub's budget (step 3): the choices in it at once, the app's facts with them; its workspaces' hosts pace by it.
    expect(h.hub.budget.budget()).toEqual({ battery: 'spend', data: 'save', online: true });
    h.hub.budget.setFacts({ lowPower: true });
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
    expect(h.hub.hostOf('thesis')!.host.budget.budget()).toEqual({ battery: 'save', data: 'save', online: true });
    await call(h, '/hub/api/saving', { method: 'PUT', body: JSON.stringify({ saveBattery: 'never', saveData: 'system' }) });
    expect(h.hub.hostOf('thesis')!.host.budget.budget()).toEqual({ battery: 'spend', data: 'spend', online: true });
  });

  it('looks for updates on its own unless its owner turned that off (0964): kept at once, apart from the settings, the catalogue then read only when asked for', async () => {
    const root = temp('kuraa-hub-looks-');
    const kept = temp('kuraa-hub-looks-settings-');
    const settings = join(kept, 'settings.json');
    mkdirSync(join(kept, 'components'));
    const start = async () => {
      const h = await startHub({ root, settings: new SettingsStore(settings), componentsDir: join(kept, 'components'), hosts: { timings: FAST } });
      running.push(h);
      return h;
    };
    let h = await start();
    const looks = async () => (await (await call(h, '/hub/api/update-looks')).json()) as { on: boolean; components: boolean };
    const view = async () => (await (await call(h, '/hub/api/settings')).json()) as { settings: Record<string, unknown>; catalogue: { fetched: number | null } | null };
    // On unless changed, and the catalogue read as the hub starts (the tests' address is `off`: asked for, nothing fetched).
    expect(await looks()).toEqual({ on: true, components: true });
    expect(h.hub.device.looksForUpdates()).toBe(true);
    await until(async () => typeof (await view()).catalogue?.fetched === 'number', 10_000, 'the catalogue read on its own');
    const before = await view();
    const put = await call(h, '/hub/api/update-looks', { method: 'PUT', body: JSON.stringify({ on: false }) });
    expect(await put.json()).toEqual({ on: false, components: true });
    expect(h.hub.device.looksForUpdates()).toBe(false);
    expect(JSON.parse(readFileSync(settings, 'utf8'))).toMatchObject({ lookForUpdates: false });
    // The rest of the settings saved as the page had them: this one not undone.
    await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...before.settings, saveSeconds: 30 }) });
    expect((await looks()).on).toBe(false);
    expect((await call(h, '/hub/api/update-looks', { method: 'PUT', body: JSON.stringify({ on: 'no' }) })).status).toBe(400);
    // Off: the hub started again reads the catalogue kept here and asks for none, nor as Settings › Components opens…
    await h.close();
    h = await start();
    expect((await looks()).on).toBe(false);
    await h.hub.components.readCatalogue();
    expect((await (await call(h, '/hub/api/components/check', { method: 'POST', body: JSON.stringify({}) })).json() as { catalogue: { fetched: number | null } }).catalogue.fetched).toBeNull();
    // …until it is asked for.
    expect(typeof (await (await call(h, '/hub/api/components/check', { method: 'POST', body: JSON.stringify({ force: true }) })).json() as { catalogue: { fetched: number | null } }).catalogue.fetched).toBe('number');
    // A hub that keeps no settings of its own has none to show.
    expect((await call(await hub(), '/hub/api/update-looks')).status).toBe(404);
  });

  it('keeps past versions as its owner chooses, at once and apart from the settings that open workspaces again (0756)', async () => {
    const root = temp('kuraa-hub-past-');
    const settings = join(temp('kuraa-hub-past-settings-'), 'settings.json');
    const h = await startHub({ root, settings: new SettingsStore(settings), hosts: { timings: FAST } });
    running.push(h);
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
    const past = async () => (await (await call(h, '/hub/api/past-versions')).json()) as { fetched: boolean; workspaces: unknown[] };
    // Kept here by default, on every device (the owner, 2026-12-14); nothing let go of, and nothing said of whole copies.
    expect(await past()).toEqual({ fetched: false, workspaces: [{ id: 'thesis', name: 'Thesis', versions: 0, bytes: 0, opened: { versions: 0, bytes: 0 } }] });
    expect(h.hub.device.pastVersionsSetting.fetched).toBe(false);
    const view = (await (await call(h, '/hub/api/settings')).json()) as { settings: Record<string, unknown> };
    const put = await call(h, '/hub/api/past-versions', { method: 'PUT', body: JSON.stringify({ fetched: true }) });
    expect(((await put.json()) as { fetched: boolean }).fetched).toBe(true);
    expect(h.hub.device.pastVersionsSetting.fetched).toBe(true);
    // Its workspaces' hosts follow the hub's setting.
    expect(h.hub.hostOf('thesis')!.host.pastVersions.fetched).toBe(true);
    expect(JSON.parse(readFileSync(settings, 'utf8'))).toMatchObject({ pastVersions: 'fetched' });
    // The rest of the settings saved as the page had them: this one not undone.
    await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...view.settings, saveSeconds: 30 }) });
    expect((await past()).fetched).toBe(true);
    expect((await call(h, '/hub/api/past-versions', { method: 'PUT', body: JSON.stringify({ fetched: 'yes' }) })).status).toBe(400);
    // Those opened lately let go of at once (0769): a workspace open here, named; another refused.
    const cleared = await call(h, '/hub/api/past-versions/let-go-opened', { method: 'POST', body: JSON.stringify({ workspace: 'thesis' }) });
    expect(cleared.status).toBe(200);
    expect(((await cleared.json()) as { workspaces: { opened: unknown }[] }).workspaces[0]!.opened).toEqual({ versions: 0, bytes: 0 });
    expect((await call(h, '/hub/api/past-versions/let-go-opened', { method: 'POST', body: JSON.stringify({ workspace: 'nowhere' }) })).status).toBe(404);
    await call(h, '/hub/api/past-versions', { method: 'PUT', body: JSON.stringify({ fetched: false }) });
    expect(h.hub.device.pastVersionsSetting.fetched).toBe(false);
  });

  it('keeps each hub’s past versions setting its own, where one process holds the hubs of several people (0479, 0831 R7)', async () => {
    const start = async (name: string) => {
      const h = await startHub({ root: temp(`kuraa-hub-past-${name}-`), settings: new SettingsStore(join(temp(`kuraa-hub-past-${name}-settings-`), 'settings.json')), hosts: { timings: FAST } });
      running.push(h);
      await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
      return h;
    };
    const fetched = async (h: RunningHub) => ((await (await call(h, '/hub/api/past-versions')).json()) as { fetched: boolean }).fetched;
    const ada = await start('ada');
    await call(ada, '/hub/api/past-versions', { method: 'PUT', body: JSON.stringify({ fetched: true }) });
    // Another person's hub started in the same process, theirs kept as unset: Ada's workspaces still fetch when opened.
    const bea = await start('bea');
    expect([await fetched(ada), await fetched(bea)]).toEqual([true, false]);
    expect(ada.hub.hostOf('thesis')!.host.pastVersions.fetched).toBe(true);
    expect(bea.hub.hostOf('thesis')!.host.pastVersions.fetched).toBe(false);
    // Each one's change is theirs alone.
    await call(bea, '/hub/api/past-versions', { method: 'PUT', body: JSON.stringify({ fetched: true }) });
    await call(ada, '/hub/api/past-versions', { method: 'PUT', body: JSON.stringify({ fetched: false }) });
    expect([await fetched(ada), await fetched(bea)]).toEqual([false, true]);
    expect(ada.hub.hostOf('thesis')!.host.pastVersions.fetched).toBe(false);
    expect(bea.hub.hostOf('thesis')!.host.pastVersions.fetched).toBe(true);
  });

  it('saves what any person whose hub shares the device’s budget asks it to save, each one’s choices their own (0389, 0831)', async () => {
    // Under a device's app every person's hub shares one budget (deviceEntry.ts): none writes over another's choices.
    const budget = new DeviceBudget();
    const start = async (name: string) => {
      const h = await startHub({ root: temp(`kuraa-hub-save-${name}-`), budget, settings: new SettingsStore(join(temp(`kuraa-hub-save-${name}-settings-`), 'settings.json')), hosts: { timings: FAST } });
      running.push(h);
      return h;
    };
    const save = (h: RunningHub, choices: object) => call(h, '/hub/api/saving', { method: 'PUT', body: JSON.stringify(choices) });
    const ada = await start('ada');
    await save(ada, { saveBattery: 'always', saveData: 'never' });
    expect(budget.budget()).toMatchObject({ battery: 'save', data: 'spend' });
    // Bea's hub starting with her choices (as the system asks) keeps Ada's: the battery still saved.
    const bea = await start('bea');
    expect(budget.budget()).toMatchObject({ battery: 'save', data: 'spend' });
    // Bea asks to save data: saved, Ada's battery too; each still reads her own choices.
    await save(bea, { saveData: 'always' });
    expect(budget.budget()).toMatchObject({ battery: 'save', data: 'save' });
    expect(await (await call(ada, '/hub/api/saving')).json()).toEqual({ saveBattery: 'always', saveData: 'never' });
    expect(await (await call(bea, '/hub/api/saving')).json()).toEqual({ saveBattery: 'system', saveData: 'always' });
    // Ada's hub closing lets go of her choices: Bea's alone remain.
    await ada.close();
    running.splice(running.indexOf(ada), 1);
    expect(budget.budget()).toMatchObject({ battery: 'spend', data: 'save' });
  });

  it('joins a workspace from an invite link, as a device that syncs, called what it calls itself; a rename on either reaches the other', async () => {
    const source = temp('kuraa-hub-src-');
    git(source, 'init', '-q', '-b', 'main');
    git(source, 'config', 'user.name', 'Ada');
    git(source, 'config', 'user.email', 'ada@example.org');
    writeFileSync(join(source, 'notes.md'), '---\ntitle: Notes\n---\n\nHello.\n');
    // Its name, as whoever made it gave it (0061).
    mkdirSync(join(source, '.kuraa'));
    writeFileSync(join(source, '.kuraa', 'workspace.json'), '{"name":"Ada’s notes"}\n');
    git(source, 'add', '-A');
    git(source, 'commit', '-q', '-m', 'Initial');
    const a = await startHost({ dir: source, timings: FAST, peers: { bootstrap: testnet.bootstrap as never } });
    running.push(a);
    const link = await a.host.peers!.inviteLink({ hours: 1, once: true });
    const h = await hub();
    const bad = await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation: 'kuraa-invite:nonsense', name: 'X' }) });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: string }).error).toContain('damaged');
    // How it is going, asked by the id given, while it goes; nothing once it is over.
    const id = 'join-progress-1';
    const steps = new Set<string>();
    let done = false;
    const posted = call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation: link, progress: id }) }).finally(() => {
      done = true;
    });
    while (!done) {
      const s = await call(h, `/hub/api/joins/${id}`);
      if (s.status === 200) steps.add(((await s.json()) as { step: string }).step);
      await new Promise((r) => setTimeout(r, 10));
    }
    const res = await posted;
    expect(steps.size).toBeGreaterThan(0);
    for (const step of steps) expect(['waiting', 'looking', 'letting-in', 'copying', 'opening']).toContain(step);
    expect((await call(h, `/hub/api/joins/${id}`)).status).toBe(404);
    expect(res.status).toBe(201);
    const { workspace } = (await res.json()) as { workspace: { id: string; path: string; peers: boolean; name: string } };
    // Called what it calls itself: nobody joining names it.
    expect(workspace).toMatchObject({ id: 'shared-workspace', name: 'Ada’s notes', peers: true });
    // Its folder called by that name (0847), not by the id it was joined under, which stays.
    expect(basename(workspace.path)).toBe('ada-s-notes');
    expect(existsSync(join(dirname(workspace.path), 'shared-workspace'))).toBe(false);
    expect(await (await call(h, `/w/${workspace.id}/api/workspace`)).json()).toMatchObject({ name: 'Ada’s notes', named: true });
    expect(readFileSync(join(workspace.path, 'notes.md'), 'utf8')).toContain('Hello.');
    // It syncs: a file made through the hub reaches Ada's device.
    await call(h, `/w/${workspace.id}/api/files`, { method: 'POST', body: JSON.stringify({ path: 'reply.md', content: '# Reply\n' }) });
    await until(() => existsSync(join(source, 'reply.md')), 20_000, 'the reply on Ada’s device');

    // Renamed here, for everyone: a commit crediting who did it, which reaches Ada's device.
    const renamed = await call(h, `/w/${workspace.id}/api/workspace/name`, { method: 'PATCH', body: JSON.stringify({ name: '  Field   notes ', by: { name: 'Bo', email: 'bo@example.org' } }) });
    expect(await renamed.json()).toEqual({ name: 'Field notes' });
    // Its folder follows (0847): closed, moved and opened again, its history with it.
    const row = async () => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { path: string; opening?: boolean }[] }).workspaces[0]!;
    const folderCalled = (name: string) => until(async () => {
      const r = await row();
      return basename(r.path) === name && !r.opening;
    }, 20_000, `its folder called ${name}`);
    await folderCalled('field-notes');
    expect(existsSync(workspace.path)).toBe(false);
    expect(git((await row()).path, 'log', '-1', '--format=%s%n%b')).toMatch(/^Rename the workspace to “Field notes”[\s\S]*Co-authored-by: Bo <bo@example\.org>/);
    expect(((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { name: string }[] }).workspaces[0]!.name).toBe('Field notes');
    await until(() => a.host.sharedName === 'Field notes', 20_000, 'the new name on Ada’s device');
    // And renamed there: the hub's list follows.
    await a.host.rename('Shore survey');
    const listed = async () => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { name: string }[] }).workspaces[0]!.name;
    await until(async () => (await listed()) === 'Shore survey', 20_000, 'Ada’s rename in the hub’s list');
    // A rename from another device moves it too, and it syncs on from there.
    await folderCalled('shore-survey');
    await call(h, `/w/${workspace.id}/api/files`, { method: 'POST', body: JSON.stringify({ path: 'after.md', content: '# After\n' }) });
    await until(() => existsSync(join(source, 'after.md')), 20_000, 'a file made after the move on Ada’s device');
    // A name must be something, and not too long.
    expect((await call(h, `/w/${workspace.id}/api/workspace/name`, { method: 'PATCH', body: JSON.stringify({ name: '   ' }) })).status).toBe(400);
    expect((await call(h, `/w/${workspace.id}/api/workspace/name`, { method: 'PATCH', body: JSON.stringify({ name: 'x'.repeat(101) }) })).status).toBe(400);
  });

  it('calls a folder it named by its workspace’s name, as it opens and as it is renamed; leaves one the person chose (0847)', async () => {
    const root = temp('kuraa-hub-');
    const repo = (dir: string, name: string) => {
      mkdirSync(join(dir, '.kuraa'), { recursive: true });
      git(dir, 'init', '-q', '-b', 'main');
      writeFileSync(join(dir, '.kuraa', 'workspace.json'), `${JSON.stringify({ name })}\n`);
      writeFileSync(join(dir, 'notes.md'), '# Notes\n');
      git(dir, 'add', '-A');
      git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Initialise workspace');
    };
    // Joined before 0847: called by the id it was joined under. Beside it, one the person put there and opened as it was,
    // and one they renamed themselves, found again where they put it.
    repo(join(root, 'shared-workspace'), 'App Testing');
    repo(join(root, 'My Thesis'), 'Thesis');
    repo(join(root, 'kept-as-is'), 'Kept');
    const added = new Date().toISOString();
    writeFileSync(join(root, '.kuraa-workspaces.json'), JSON.stringify([
      { id: 'shared-workspace', name: 'App Testing', dir: join(root, 'shared-workspace'), added },
      { id: 'thesis', name: 'Thesis', dir: join(root, 'My Thesis'), added },
      { id: 'kept', name: 'Kept', dir: join(root, 'kept-as-is'), added, follows: false },
    ]));
    const h = await hub(root);
    await h.hub.opened();
    const rows = async () => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string; path: string; opening?: boolean; error?: string }[] }).workspaces;
    const pathOf = async (id: string) => (await rows()).find((w) => w.id === id)!;
    expect(await pathOf('shared-workspace')).toMatchObject({ path: join(root, 'app-testing') });
    expect((await pathOf('shared-workspace')).error).toBeUndefined();
    expect(existsSync(join(root, 'shared-workspace'))).toBe(false);
    expect(git(join(root, 'app-testing'), 'log', '--format=%s')).toContain('Initialise workspace');
    expect(JSON.parse(readFileSync(join(root, '.kuraa-workspaces.json'), 'utf8'))[0]).toMatchObject({ dir: join(root, 'app-testing'), follows: true });
    expect((await pathOf('thesis')).path).toBe(join(root, 'My Thesis'));
    expect((await pathOf('kept')).path).toBe(join(root, 'kept-as-is'));

    // Renamed: moved with it, by a number where another folder has the name, and not for a name its folder is called by already.
    mkdirSync(join(root, 'lab-notes'));
    const rename = async (name: string) => expect((await call(h, '/w/shared-workspace/api/workspace/name', { method: 'PATCH', body: JSON.stringify({ name }) })).status).toBe(200);
    const settled = (path: string) => until(async () => {
      const w = await pathOf('shared-workspace');
      return w.path === path && !w.opening;
    }, 20_000, `its folder at ${path}`);
    await rename('Lab notes');
    await settled(join(root, 'lab-notes-2'));
    expect(readFileSync(join(root, 'lab-notes-2', 'notes.md'), 'utf8')).toBe('# Notes\n');
    expect((await call(h, '/w/shared-workspace/api/workspace')).status).toBe(200);
    await rename('Lab Notes');
    await new Promise((r) => setTimeout(r, 500));
    expect((await pathOf('shared-workspace')).path).toBe(join(root, 'lab-notes-2'));
    // The others not renamed with their workspaces' names.
    expect((await call(h, '/w/thesis/api/workspace/name', { method: 'PATCH', body: JSON.stringify({ name: 'Dissertation' }) })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 500));
    expect((await pathOf('thesis')).path).toBe(join(root, 'My Thesis'));
  });

  it('names a new workspace in it, for whoever joins it later; a workspace made before is named when it is first shared', async () => {
    const h = await hub();
    const made = (await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field notes' }) })).json()) as { workspace: { path: string } };
    expect(readFileSync(join(made.workspace.path, '.kuraa', 'workspace.json'), 'utf8')).toBe('{"name":"Field notes"}\n');
    expect(git(made.workspace.path, 'ls-files')).toContain('.kuraa/workspace.json');
    expect((await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: ' ' }) })).status).toBe(400);

    // A workspace that names itself nowhere (made before 0061) goes by what this device calls it, until it is shared.
    const old = temp('kuraa-hub-old-');
    git(old, 'init', '-q', '-b', 'main');
    writeFileSync(join(old, 'notes.md'), '# Notes\n');
    git(old, 'add', '-A');
    git(old, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Initial');
    const opened = (await (await call(h, '/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path: old }) })).json()) as { workspace: { id: string } };
    expect(await (await call(h, `/w/${opened.workspace.id}/api/workspace`)).json()).toMatchObject({ name: basename(old), named: false });
    expect(existsSync(join(old, '.kuraa', 'workspace.json'))).toBe(false);
    // Its first invite link names it, so whoever joins sees that name.
    expect((await call(h, `/w/${opened.workspace.id}/api/peers/links`, { method: 'POST', body: JSON.stringify({ hours: 1 }) })).status).toBe(201);
    expect(git(old, 'log', '-1', '--format=%s')).toBe(`Name the workspace “${basename(old)}”`);
    expect(await (await call(h, `/w/${opened.workspace.id}/api/workspace`)).json()).toMatchObject({ name: basename(old), named: true });
  });
});

/** A workspace's host stood in for by the test's own, on the hub's list as `fake`: what the hub hands it, as it hands it (0497). */
async function behindHub(answer: (req: IncomingMessage, res: import('node:http').ServerResponse) => void): Promise<{ h: RunningHub; closed: Promise<void> }> {
  const h = await hub();
  let closedNow!: () => void;
  const closed = new Promise<void>((r) => (closedNow = r));
  const host = {
    answer: (req: IncomingMessage, res: import('node:http').ServerResponse) => {
      res.on('close', closedNow);
      answer(req, res);
    },
    take: (_req: IncomingMessage, socket: import('node:stream').Duplex) => void socket.destroy(),
  };
  (h.hub as unknown as { hosts: Map<string, unknown> }).hosts.set('fake', { token: h.token, close: async () => undefined, host });
  return { h, closed };
}

describe('the hub passing requests to a workspace', () => {
  it('hands a workspace’s host what is asked of it at its own path, as it was asked (0497)', async () => {
    let seen: { url?: string; method?: string; header?: unknown; body?: string } = {};
    const { h } = await behindHub((req, res) => {
      const parts: Buffer[] = [];
      req.on('data', (b: Buffer) => parts.push(b));
      req.on('end', () => {
        seen = { url: req.url, method: req.method, header: req.headers['x-said'], body: Buffer.concat(parts).toString() };
        res.writeHead(201, { 'content-type': 'text/plain' });
        res.end('taken');
      });
    });
    const res = await fetch(`${h.url}/w/fake/api/files?path=a.md`, { method: 'POST', headers: { authorization: `Bearer ${h.token}`, 'x-said': 'so' }, body: 'the body' });
    expect(res.status).toBe(201);
    expect(await res.text()).toBe('taken');
    expect(seen).toEqual({ url: '/api/files?path=a.md', method: 'POST', header: 'so', body: 'the body' });
  });

  it('passes on a client gone: what the workspace was answering stops with it', async () => {
    // A long answer (a clone's pack, a format service's long poll), begun and not ended.
    const { h, closed } = await behindHub((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.write('first part');
    });
    const req = request(`${h.url}/w/fake/slow`, { headers: { authorization: `Bearer ${h.token}` } }, (res) => res.once('data', () => req.destroy()));
    req.on('error', () => undefined);
    req.end();
    await Promise.race([closed, new Promise((_, reject) => setTimeout(() => reject(new Error('the workspace never heard the client had gone')), 3000))]);
  });

  it('passes on a client gone while it sends: the workspace stops reading', async () => {
    const { h, closed } = await behindHub((req) => void req.resume());
    const req = request(`${h.url}/w/fake/upload`, { method: 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-length': '1000000' } });
    req.on('error', () => undefined);
    req.write('a'.repeat(1000));
    setTimeout(() => req.destroy(), 200);
    await Promise.race([closed, new Promise((_, reject) => setTimeout(() => reject(new Error('the workspace never heard the client had gone')), 3000))]);
  });

  it('cuts off the client where the workspace’s answer is cut off, rather than leave it waiting for the rest', async () => {
    const { h } = await behindHub((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain', 'content-length': '1000' });
      res.write('only some', () => setTimeout(() => res.destroy(), 50));
    });
    const outcome = await new Promise<string>((resolveOutcome) => {
      const req = request(`${h.url}/w/fake/cut`, { headers: { authorization: `Bearer ${h.token}` } }, (res) => {
        res.on('data', () => undefined);
        res.on('end', () => resolveOutcome('ended'));
        res.on('aborted', () => resolveOutcome('cut off'));
        res.on('error', () => resolveOutcome('cut off'));
      });
      req.on('error', () => resolveOutcome('cut off'));
      req.end();
      setTimeout(() => resolveOutcome('left waiting'), 3000);
    });
    expect(outcome).toBe('cut off');
  });
});

describe('the hub opening its workspaces again', () => {
  it('has what is asked of a workspace wait while it is opened again, as at start: never told there is none (0103)', async () => {
    const h = await hub();
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
    // Its host slow to close (writing and committing its edits, say).
    const was = h.hub.hostOf('thesis')!;
    const close = was.close.bind(was);
    was.close = async (o) => {
      await new Promise((r) => setTimeout(r, 300));
      return close(o);
    };
    // Opened again (settings saved, a component added): asked meanwhile, again and again.
    const again = (h.hub as unknown as { reconfigure(): Promise<void> }).reconfigure();
    const asked: number[] = [];
    let done = false;
    void again.finally(() => (done = true));
    while (!done) asked.push((await call(h, '/w/thesis/api/workspace')).status);
    await again;
    asked.push((await call(h, '/w/thesis/api/workspace')).status);
    expect(asked.length).toBeGreaterThan(1);
    expect(asked.filter((s) => s !== 200)).toEqual([]);
    expect(h.hub.list()[0]).not.toHaveProperty('opening');
  });

  it('hands what is sent meanwhile to its new host whole, and ends the WebSockets handed to the old one as it closes (0497)', async () => {
    const h = await hub();
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }) });
    const ws = new WebSocket(`${h.url.replace(/^http/, 'ws')}/w/thesis/collab`);
    const ended = new Promise<void>((r) => ws.addEventListener('close', () => r()));
    await new Promise<void>((r, reject) => {
      ws.addEventListener('open', () => r());
      ws.addEventListener('error', () => reject(new Error('no WebSocket to the workspace')));
    });
    // Its host slow to close (writing and committing its edits, say).
    const was = h.hub.hostOf('thesis')!;
    const close = was.close.bind(was);
    was.close = async (o) => {
      await new Promise((r) => setTimeout(r, 300));
      return close(o);
    };
    const again = (h.hub as unknown as { reconfigure(): Promise<void> }).reconfigure();
    await until(() => !!h.hub.list()[0]!.opening, 5000, 'the workspace opening again');
    const made = call(h, '/w/thesis/api/files', { method: 'POST', body: JSON.stringify({ path: 'late.md', content: '# Late\n' }) });
    await Promise.race([ended, new Promise((_, reject) => setTimeout(() => reject(new Error('the old host’s WebSocket was never ended')), 5000))]);
    expect((await made).status).toBe(201);
    await again;
    expect(h.hub.hostOf('thesis')).not.toBe(was);
    expect(readFileSync(join(h.hub.hostOf('thesis')!.host.dir, 'late.md'), 'utf8')).toBe('# Late\n');
  });
});

describe('the owner’s routes', () => {
  it('refuse someone not the owner before reading what they send, and a component’s id that is not one', async () => {
    const root = temp('kuraa-hub-server-device-');
    const h = await startHub({ root, owner: false, hosts: { timings: FAST } });
    running.push(h);
    // A body said to be large, never sent whole: refused at once, not read first.
    for (const [method, path] of [['PUT', '/hub/api/settings'], ['POST', '/hub/api/components'], ['POST', '/hub/api/workspaces/open']] as const) {
      const status = await new Promise<number | string>((resolveStatus) => {
        const req = request(`${h.url}${path}`, { method, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json', 'content-length': String(60 * 1024 * 1024) } }, (res) => {
          res.resume();
          resolveStatus(res.statusCode ?? 0);
          req.destroy();
        });
        req.on('error', () => undefined);
        req.write('{"');
        setTimeout(() => resolveStatus('still reading'), 2000);
      });
      expect(status, path).toBe(403);
    }
    // A workspace's folder put away as it is taken off the list: the owner's alone, as deleting it is (0613 L1). Taken
    // off the list, its folder kept, is anyone's.
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) });
    expect((await call(h, '/hub/api/workspaces/notes?folder=away', { method: 'DELETE' })).status).toBe(403);
    expect(existsSync(join(root, 'notes'))).toBe(true);
    expect((await call(h, '/hub/api/workspaces/notes', { method: 'DELETE' })).status).toBe(200);
    expect(existsSync(join(root, 'notes'))).toBe(true);
    // An id whose escapes are not UTF-8: a bad request, not the hub's fault.
    const own = await hub();
    expect((await call(own, '/hub/api/components/%E0', { method: 'DELETE' })).status).toBe(400);
  });
});

describe('this computer’s folders', () => {
  it('are told the owner alone: a workspace listed or made for someone else names no folder', async () => {
    const serverDevice = await startHub({ root: temp('kuraa-hub-server-device-'), owner: false, hosts: { timings: FAST } });
    running.push(serverDevice);
    const made = (await (await call(serverDevice, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) })).json()) as { workspace: { name: string; path?: string } };
    expect(made.workspace.name).toBe('Notes');
    expect(made.workspace.path).toBeUndefined();
    const listed = (await (await call(serverDevice, '/hub/api/workspaces')).json()) as { workspaces: { path?: string }[] };
    expect(listed.workspaces).toHaveLength(1);
    expect(listed.workspaces[0]!.path).toBeUndefined();
    const own = await hub();
    await call(own, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) });
    expect(((await (await call(own, '/hub/api/workspaces')).json()) as { workspaces: { path?: string }[] }).workspaces[0]!.path).toMatch(/notes$/);
  });
});

describe('invite links from the app', () => {
  it('a hub’s workspace makes invite links, turning syncing on, and revokes them', async () => {
    const root = temp('kuraa-hub-');
    const h = await hub(root);
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Shared' }) });
    await call(h, '/w/shared/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n' }) });
    expect(await (await call(h, '/w/shared/api/peers')).json()).toEqual({ enabled: false, canInvite: true });
    const made = await call(h, '/w/shared/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: 24 }) });
    expect(made.status).toBe(201);
    const { link, id, once } = (await made.json()) as { link: string; id: string; once: boolean };
    expect(link).toMatch(/^kuraa-invite:/);
    expect(once).toBe(false);
    // Syncing is on now, and stays on.
    expect(await (await call(h, '/w/shared/api/peers')).json()).toMatchObject({ enabled: true, canInvite: true });
    expect(((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { peers: boolean }[] }).workspaces[0]!.peers).toBe(true);
    // The hub's list says nothing of it: the repository does (it is shared now).
    expect(JSON.parse(readFileSync(join(root, '.kuraa-workspaces.json'), 'utf8'))[0]).not.toHaveProperty('peers');
    expect(workspaceSaid(join(root, 'shared'), 'workspace')).toMatch(/^[0-9a-f]+$/);
    // Someone joins with it, on another hub.
    const other = await hub();
    const joined = await call(other, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation: link, name: 'From a friend' }) });
    expect(joined.status).toBe(201);
    const path = ((await joined.json()) as { workspace: { path: string } }).workspace.path;
    expect(readFileSync(join(path, 'plan.md'), 'utf8')).toBe('# Plan\n');
    // One for one person, with no expiry.
    const one = (await (await call(h, '/w/shared/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: null, once: true }) })).json()) as { once: boolean; expires: number };
    expect(one).toMatchObject({ once: true, expires: 0 });
    // Revoked: listed so, and refused from then on.
    expect((await call(h, `/w/shared/api/peers/links/${id}`, { method: 'DELETE' })).status).toBe(200);
    expect(((await (await call(h, '/w/shared/api/peers/links')).json()) as { links: { id: string; state: string }[] }).links[0]).toEqual(expect.objectContaining({ id, state: 'revoked' }));
    // By a stranger: the hub in already is let in where it is by any link for the workspace (0883), revoked or not.
    const stranger = await hub();
    const late = await call(stranger, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation: link, name: 'Too late' }) });
    expect(late.status).toBe(400);
    // Nothing half-made is left behind.
    expect(existsSync(join(stranger.hub.root, 'too-late'))).toBe(false);
  }, 240_000);

  it('a host started on its own (not a hub) makes no invite links unless told to', async () => {
    const dir = temp('kuraa-host-');
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'A');
    git(dir, 'config', 'user.email', 'a@example.org');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'Initial');
    const h = await startHost({ dir, timings: FAST });
    running.push(h);
    const api = (p: string, init: RequestInit = {}) => fetch(h.url + p, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    expect(await (await api('/api/peers')).json()).toEqual({ enabled: false, canInvite: false });
    const r = await api('/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: 24 }) });
    expect(r.status).toBe(403);
    expect(((await r.json()) as { error: string }).error).toContain('turned off on this host');
  });
});
