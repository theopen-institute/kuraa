// What the review of the host found (docs/decisions/0136-what-a-review-of-the-whole-application-found.md),
// each as it was before it was fixed: work from elsewhere that stopped at a file changed on the disk,
// a conflict that set the other side's file aside, keystrokes lost to a rename, and what a request
// or a name could do that it should not.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFile, execFileSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { startHost, type RunningHost, type HostTimings } from './kuraa-host.js';

/** Git served to git (/git: a clone, a push over HTTP) is the git program's (0248): a host with none, as a phone (0260), serves none. */
const SERVES_GIT = process.env.KURAA_GIT !== 'libgit2-alone';

const NOTES = `---
title: Field notes
---

# Day one

The tide was already on the turn when we arrived.

## Day two

Light rain all morning.
`;

const ALICE = { name: 'Alice Ng', email: 'alice@example.org', color: '#d33' };
const FAST: Partial<HostTimings> = { flushMs: 150, idleCommitMs: 600, maxCommitMs: 5000, dropMs: 400, gitPollMs: 100 };
const schema = pandocMarkdown.schema;

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();
/** Git commands that talk to the in-process host must not block its event loop. */
const gitAsync = async (cwd: string, ...args: string[]) => (await promisify(execFile)('git', args, { cwd })).stdout.trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-review-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test Host');
  git(dir, 'config', 'user.email', 'host@example.org');
  writeFileSync(join(dir, 'notes.md'), NOTES);
  writeFileSync(join(dir, 'other.md'), '# Other\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await sleep(25);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

function insertAt(doc: PMNode, anchor: string, text: string): PMNode {
  let pos = -1;
  doc.descendants((node, p) => {
    if (pos < 0 && node.isTextblock && node.textContent.includes(anchor)) pos = p + 1 + node.textContent.indexOf(anchor);
    return pos < 0;
  });
  if (pos < 0) throw new Error(`anchor not found: ${anchor}`);
  return new Transform(doc).insert(pos, schema.text(text)).doc;
}

describe('what the review of the host found', () => {
  let dir: string;
  let running: RunningHost;
  const clients: HeadlessClient[] = [];
  const dirs: string[] = [];
  const logged: string[] = [];

  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const connect = async (path: string, user = ALICE) => {
    const res = await api(`/api/rooms?path=${encodeURIComponent(path)}`);
    if (res.status !== 200) throw new Error(`room ${path}: ${res.status}`);
    const { room } = (await res.json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user, schema });
    clients.push(c);
    await c.ready;
    return c;
  };
  const file = (name = 'notes.md') => readFileSync(join(dir, name), 'utf8');
  /** The host's record of a room (private): to save it now, or to see that an edit reached it. */
  const record = (path = 'notes.md') => (running.host as unknown as { desk: { records: Map<string, Parameters<RunningHost['host']['commitRoom']>[0]> } }).desk.records.get(`main:${path}`)!;
  const start = async (timings: Partial<HostTimings> = FAST) => {
    running = await startHost({ dir, timings, run: { engines: [] }, log: (m) => logged.push(m) });
  };

  beforeEach(() => {
    dir = makeRepo();
    logged.length = 0;
  });

  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    await running?.close().catch(() => undefined);
    for (const d of [dir, ...dirs.splice(0)]) rmSync(d, { recursive: true, force: true });
  });

  it('a name with [ ] * or ? in it names that file alone: no other is staged or committed with it', async () => {
    writeFileSync(join(dir, 'notes[1].md'), '# One\n');
    writeFileSync(join(dir, 'notes1.md'), '# Other one\n');
    writeFileSync(join(dir, 'a*.md'), '# Star\n');
    writeFileSync(join(dir, 'ab.md'), '# Ab\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Names');
    await start();
    writeFileSync(join(dir, 'notes[1].md'), '# One, changed\n');
    writeFileSync(join(dir, 'notes1.md'), '# Other one, changed outside and not yet anyone’s to commit\n');
    writeFileSync(join(dir, 'a*.md'), '# Star, changed\n');
    writeFileSync(join(dir, 'ab.md'), '# Ab, changed\n');
    await running.host.serial((turn) => running.host.commitPaths(turn, ['notes[1].md', 'a*.md'], 'Change two'));
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual(['a*.md', 'notes[1].md']);
    // The others: still changed, and not staged either.
    expect(git(dir, 'diff', '--name-only').split('\n').sort()).toEqual(['ab.md', 'notes1.md']);
    expect(git(dir, 'diff', '--cached', '--name-only')).toBe('');
    // Gone: taken out by name too.
    rmSync(join(dir, 'notes[1].md'));
    await running.host.serial((turn) => running.host.commitPaths(turn, ['notes[1].md'], 'Delete one'));
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD')).toBe('notes[1].md');
    expect(git(dir, 'ls-files', 'notes1.md')).toBe('notes1.md');
    // Its history is its own.
    const history = (await (await api(`/api/history?path=${encodeURIComponent('a*.md')}`)).json()) as { commits: { subject: string }[] };
    expect(history.commits.map((c) => c.subject)).toEqual(['Change two', 'Names']);
  });

  it('a room nobody is in is let go of once its edits are committed, however long that took; and files gone are forgotten', async () => {
    await start();
    const c = await connect('notes.md');
    c.write(insertAt(c.read(), 'Light rain', 'No more than '));
    await until(() => file().includes('No more than Light rain'), 5000, 'the edit to be written');
    // Another program holds git: the commit fails, on leaving the file and on letting go of its room.
    writeFileSync(join(dir, '.git', 'index.lock'), '');
    c.destroy();
    await until(() => logged.some((m) => /saving notes\.md failed/.test(m)), 10_000, 'the commit to fail');
    await sleep(900);
    expect(running.host.openRooms().map((r) => r.path)).toEqual(['notes.md']);
    rmSync(join(dir, '.git', 'index.lock'));
    await until(() => git(dir, 'status', '--porcelain') === '', 20_000, 'the edit to be committed');
    expect(git(dir, 'show', 'HEAD:notes.md')).toContain('No more than Light rain');
    // Committed: no longer kept, outside the count of rooms kept warm.
    await until(() => running.host.openRooms().length === 0, 8000, 'the room to be let go of');

    // What the file list remembers of a file goes with the file.
    const remembered = (running.host as unknown as { factsCache: Map<string, unknown> }).factsCache;
    writeFileSync(join(dir, 'passing.md'), '# Passing\n');
    await api('/api/tree');
    expect(remembered.has('passing.md')).toBe(true);
    rmSync(join(dir, 'passing.md'));
    await api('/api/tree');
    expect([...remembered.keys()].sort()).toEqual(['.kuraa/format.json', 'notes.md', 'other.md']);
  });

  it('lists the files whatever the size of one of them: a very large one is listed, not read for its title', async () => {
    // Larger than a string can be (about 512 MB): reading it for its title threw, and the list answered 500.
    writeFileSync(join(dir, 'huge.md'), '');
    truncateSync(join(dir, 'huge.md'), 600 * 1024 * 1024);
    // Large for a document, small for a computer: listed too, its title and conflicts not looked for.
    writeFileSync(join(dir, 'large.md'), `---\ntitle: Large\n---\n\n${'A line of some length, said again and again.\n\n'.repeat(250_000)}`);
    await start();
    const res = await api('/api/tree');
    expect(res.status).toBe(200);
    const { files } = (await res.json()) as { files: { path: string; type: string | null; title?: string | null }[] };
    expect(files.map((f) => f.path)).toEqual(['.kuraa/format.json', 'huge.md', 'large.md', 'notes.md', 'other.md']);
    expect(files.find((f) => f.path === 'huge.md')).toEqual({ path: 'huge.md', type: 'pandoc-markdown', title: null });
    expect(files.find((f) => f.path === 'large.md')).toEqual({ path: 'large.md', type: 'pandoc-markdown', title: null });
    expect(files.find((f) => f.path === 'notes.md')).toMatchObject({ title: 'Field notes' });
  }, 60_000);

  it('a new file or folder whose commit fails is not left behind, and can be made again', async () => {
    await start();
    const post = (path: string, body: object) => api(path, { method: 'POST', body: JSON.stringify(body) });
    // Another program holds git: nothing can be committed.
    writeFileSync(join(dir, '.git', 'index.lock'), '');
    expect((await post('/api/files', { path: 'drafts/new.md', content: '# New\n' })).status).toBe(500);
    expect((await post('/api/folders', { path: 'figures/maps' })).status).toBe(500);
    await expect(running.host.createFiles([{ path: 'in/one.md', text: '# One\n' }, { path: 'in/two.md', text: '# Two\n' }], { message: 'Import two' })).rejects.toThrow(/index\.lock/);
    rmSync(join(dir, '.git', 'index.lock'));
    // Nothing of them is there: no file nobody committed, no folder made for it, nothing staged.
    expect(readdirSync(dir).sort()).toEqual(['.git', '.kuraa', 'notes.md', 'other.md']);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // And each can be made now.
    expect((await post('/api/files', { path: 'drafts/new.md', content: '# New\n' })).status).toBe(201);
    expect((await post('/api/folders', { path: 'figures/maps' })).status).toBe(201);
    await running.host.createFiles([{ path: 'in/one.md', text: '# One\n' }, { path: 'in/two.md', text: '# Two\n' }], { message: 'Import two' });
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(git(dir, 'ls-files').split('\n')).toEqual(['.kuraa/format.json', 'drafts/new.md', 'figures/maps/.gitkeep', 'in/one.md', 'in/two.md', 'notes.md', 'other.md']);
    expect(file('drafts/new.md')).toBe('# New\n');
    // A file made twice at once is made once.
    const both = await Promise.all([post('/api/files', { path: 'twice.md', content: 'a\n' }), post('/api/files', { path: 'twice.md', content: 'b\n' })]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it.skipIf(!SERVES_GIT)('takes the token as a password only from git, and a body only when it says it is JSON', async () => {
    await start();
    const basic = `Basic ${Buffer.from(`kuraa:${running.token}`).toString('base64')}`;
    const bearer = `Bearer ${running.token}`;
    const ask = (path: string, headers: Record<string, string>, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers });
    // What a browser keeps and sends by itself (a name and password) opens git's routes, which git's clients need, and no other.
    expect((await ask('/git/info/refs?service=git-upload-pack', { authorization: basic })).status).toBe(200);
    expect((await ask('/api/workspace', { authorization: basic })).status).toBe(401);
    expect((await ask('/api/files', { authorization: basic, 'content-type': 'application/json' }, { method: 'POST', body: JSON.stringify({ path: 'by-password.md' }) })).status).toBe(401);
    expect((await ask('/api/workspace', { authorization: bearer })).status).toBe(200);
    expect((await ask('/git/info/refs?service=git-upload-pack', { authorization: bearer })).status).toBe(200);
    // A body a page can send from anywhere without asking first (a form's, as text) is not read as JSON.
    const body = JSON.stringify({ path: 'as-text.md', content: 'x' });
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'application/jsonp']) {
      const res = await ask('/api/files', { authorization: bearer, 'content-type': type }, { method: 'POST', body });
      expect([type, res.status]).toEqual([type, 415]);
    }
    expect(existsSync(join(dir, 'as-text.md'))).toBe(false);
    expect(existsSync(join(dir, 'by-password.md'))).toBe(false);
    expect((await ask('/api/files', { authorization: bearer, 'content-type': 'application/json; charset=utf-8' }, { method: 'POST', body })).status).toBe(201);
    // A request with nothing in it need not say what it is.
    expect((await ask('/api/versions', { authorization: bearer }, { method: 'POST' })).status).toBe(200);
  });

  it.skipIf(!SERVES_GIT)('git over HTTP: a backend or a client that leaves early stops nothing and leaves nothing running; a push is told of at once', async () => {
    // Enough that git cannot hand it all to the system before the client reads it.
    writeFileSync(join(dir, 'large.bin'), randomBytes(40 * 1024 * 1024));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Something large');
    git(dir, 'repack', '-a', '-d', '-q');
    const pack = readdirSync(join(dir, '.git', 'objects', 'pack')).find((f) => f.endsWith('.pack'))!;
    await start();
    const uncaught: unknown[] = [];
    const caught = (e: unknown) => uncaught.push(e);
    process.on('uncaughtException', caught);
    try {
      const bearer = { authorization: `Bearer ${running.token}` };
      // A backend that answers and leaves before it has read what it was sent: its answer, and no error nobody caught.
      const early = await fetch(`${running.url}/git/no/such/place/git-receive-pack`, { method: 'POST', headers: { ...bearer, 'content-type': 'application/x-git-receive-pack-request' }, body: Buffer.alloc(8 * 1024 * 1024) }).then((r) => r.status, () => 0);
      expect(early === 0 || early >= 400).toBe(true);
      await sleep(300);
      expect(uncaught).toEqual([]);
      expect((await api('/api/workspace')).status).toBe(200);

      // A client that goes away in the middle of a download: the backend is stopped, not left writing to nobody.
      const started: ChildProcess[] = [];
      const serve = running.host.git.serveHttp.bind(running.host.git);
      running.host.git.serveHttp = async (...a: Parameters<typeof serve>) => {
        const child = await serve(...a);
        started.push(child as unknown as ChildProcess);
        return child;
      };
      await new Promise<void>((done, fail) => {
        const req = request(`${running.url}/git/objects/pack/${pack}`, { headers: bearer }, (res) => {
          expect(res.statusCode).toBe(200);
          res.once('data', () => {
            req.destroy();
            done();
          });
        });
        req.on('error', (e) => (started.length ? undefined : fail(e)));
        req.end();
      });
      expect(started).toHaveLength(1);
      await until(() => started[0]!.exitCode !== null || started[0]!.signalCode !== null, 8000, 'the backend to be stopped');
      running.host.git.serveHttp = serve;
      expect(uncaught).toEqual([]);

      // A push: the other devices and the online copies hear of its commits at once.
      const clone = mkdtempSync(join(tmpdir(), 'kuraa-review-clone-'));
      dirs.push(clone);
      const remote = running.url.replace('://', `://kuraa:${running.token}@`) + '/git';
      await gitAsync(tmpdir(), 'clone', '-q', remote, clone);
      writeFileSync(join(clone, 'pushed.md'), '# Pushed\n');
      await gitAsync(clone, 'add', '-A');
      await gitAsync(clone, '-c', 'user.name=Bo', '-c', 'user.email=bo@example.org', 'commit', '-q', '-m', 'Pushed');
      // What the repository's settings name to run on files checked out is not run for a push (1156).
      const ran = join(clone, '..', `${clone.split('/').pop()}-ran`);
      await gitAsync(dir, 'config', 'filter.theirs.smudge', `touch '${ran}'; cat`);
      await gitAsync(dir, 'config', 'filter.theirs.required', 'true');
      writeFileSync(join(dir, '.git/info/attributes'), '*.md filter=theirs\n');
      let told = 0;
      running.host.onRefsChanged(() => told++);
      await gitAsync(clone, 'push', '-q', 'origin', 'main');
      expect(file('pushed.md')).toBe('# Pushed\n');
      expect(existsSync(ran)).toBe(false);
      await until(() => told > 0, 3000, 'the push to be told of');
    } finally {
      process.off('uncaughtException', caught);
    }
  }, 60_000);

  it('renaming a file keeps what is typed while its room closes', async () => {
    await start();
    const host = running.host;
    const c = await connect('notes.md');
    c.write(insertAt(c.read(), 'Light rain', 'No more than '));
    // An edit that reaches the host while the room's last commit is being made (several git commands long).
    const commitNow = host.commitNow.bind(host);
    let late = 0;
    host.commitNow = async (turn, rec, message) => {
      if (rec.path === 'notes.md' && !late++) {
        c.write(insertAt(c.read(), 'The tide', 'By then '));
        await until(() => !!host.roomText(rec.room)?.includes('By then The tide'), 5000, 'the late edit to reach the host');
      }
      return commitNow(turn, rec, message);
    };
    const res = await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'renamed.md' }) });
    expect(res.status).toBe(200);
    expect(late).toBeGreaterThan(0);
    expect(file('renamed.md')).toContain('No more than Light rain');
    expect(file('renamed.md')).toContain('By then The tide');
    expect(git(dir, 'show', 'HEAD:renamed.md')).toContain('By then The tide');
    expect(existsSync(join(dir, 'notes.md'))).toBe(false);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(c.messages.some((m) => m.type === 'gone' && m.to === 'renamed.md')).toBe(true);
  });

  it('renaming a file someone goes on typing in ends: they are moved on, and what the host had of theirs is kept', async () => {
    await start();
    const host = running.host;
    const c = await connect('other.md');
    // Typing that never stops: something more arrives during every commit of the room.
    const commitNow = host.commitNow.bind(host);
    const arrived: string[] = [];
    host.commitNow = async (turn, rec, message) => {
      if (rec.path === 'other.md' && arrived.length < 40 && !c.messages.some((m) => m.type === 'gone')) {
        const word = `word${arrived.length} `;
        c.write(insertAt(c.read(), 'Other', word));
        const end = Date.now() + 2000;
        while (Date.now() < end && !host.roomText(rec.room)?.includes(word)) await sleep(10);
        if (host.roomText(rec.room)?.includes(word)) arrived.push(word);
      }
      return commitNow(turn, rec, message);
    };
    const res = await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'other.md', to: 'moved.md' }) });
    expect(res.status).toBe(200);
    expect(arrived.length).toBeGreaterThan(1);
    expect(arrived.length).toBeLessThan(40);
    for (const word of arrived) expect(file('moved.md')).toContain(word);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(existsSync(join(dir, 'other.md'))).toBe(false);
  });

  it('answers a rename of what another has just renamed as a file not there, not as a fault (1161)', async () => {
    await start();
    const rename = (to: string) => api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'other.md', to }) });
    const statuses = (await Promise.all([rename('one.md'), rename('two.md')])).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 404]);
    expect([existsSync(join(dir, 'one.md')), existsSync(join(dir, 'two.md'))].filter(Boolean)).toHaveLength(1);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  /** Work from elsewhere: a clone of the workspace as committed, changed there, and fetched here (as a device's or an online copy's is). */
  const elsewhere = (change: (clone: string) => void, message = 'From elsewhere'): string => {
    const clone = mkdtempSync(join(tmpdir(), 'kuraa-review-else-'));
    dirs.push(clone);
    git(clone, 'clone', '-q', dir, '.');
    git(clone, 'config', 'user.name', 'Bo');
    git(clone, 'config', 'user.email', 'bo@example.org');
    change(clone);
    git(clone, 'add', '-A');
    git(clone, 'commit', '-q', '-m', message);
    git(dir, 'fetch', '-q', clone, '+HEAD:refs/remotes/elsewhere/main');
    return 'refs/remotes/elsewhere/main';
  };
  const bring = (ref: string) => running.host.serial((turn) => running.host.bringBranch(turn, 'main', ref));

  it('work from elsewhere comes in though a file it changes was changed on the disk, in no room and no commit', async () => {
    await start();
    const ref = elsewhere((clone) => {
      writeFileSync(join(clone, 'notes.md'), NOTES.replace('Light rain all morning.', 'Light rain all morning, then sun.'));
      writeFileSync(join(clone, 'other.md'), '# Other\n\nA paragraph from elsewhere.\n');
      writeFileSync(join(clone, 'new.md'), '# New\n\nMade elsewhere.\n');
      writeFileSync(join(clone, 'untouched-here.md'), '# Only elsewhere\n');
    });
    // In another program, nobody having the files open here: one changed, one made (under a name that is coming).
    writeFileSync(join(dir, 'notes.md'), NOTES.replace('The tide was', 'By then the tide was'));
    writeFileSync(join(dir, 'new.md'), '# New\n\nMade here, in another program.\n');
    // And one nothing that comes touches: left alone, as it is.
    writeFileSync(join(dir, 'aside.txt'), 'Nobody’s yet.\n');
    await bring(ref);
    // Neither side's change is lost, and nothing written over.
    expect(file()).toContain('By then the tide was');
    expect(file()).toContain('Light rain all morning, then sun.');
    expect(file('other.md')).toContain('A paragraph from elsewhere.');
    expect(file('new.md')).toContain('Made here, in another program.');
    expect(file('new.md')).toContain('Made elsewhere.');
    expect(existsSync(join(dir, 'untouched-here.md'))).toBe(true);
    expect(git(dir, 'merge-base', '--is-ancestor', ref, 'HEAD')).toBe('');
    expect(git(dir, 'status', '--porcelain')).toBe('?? aside.txt');
    // And the next comes in too.
    const next = elsewhere((clone) => writeFileSync(join(clone, 'other.md'), '# Other\n\nA paragraph from elsewhere, and more.\n'), 'More');
    await bring(next);
    expect(file('other.md')).toContain('and more.');
  });

  it('work from elsewhere comes in though an open file was changed on the disk a moment before, its room not yet told', async () => {
    await start();
    const c = await connect('notes.md');
    const ref = elsewhere((clone) => writeFileSync(join(clone, 'notes.md'), NOTES.replace('Light rain all morning.', 'Light rain all morning, then sun.')));
    writeFileSync(join(dir, 'notes.md'), NOTES.replace('The tide was', 'By then the tide was'));
    await bring(ref);
    expect(file()).toContain('By then the tide was');
    expect(file()).toContain('Light rain all morning, then sun.');
    await until(() => c.read().textContent.includes('By then the tide was') && c.read().textContent.includes('then sun.'), 5000, 'the room to hold both');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(readdirSync(dir).filter((f) => f.includes('.outside-'))).toEqual([]);
  });

  it('a letter typed just as a change from elsewhere comes to the passage being typed in stays (1125)', async () => {
    await start();
    const host = running.host;
    const c = await connect('notes.md');
    const ref = elsewhere((clone) => writeFileSync(join(clone, 'notes.md'), NOTES.replace('Light rain all morning.', 'Heavy rain all morning, and wind.')));
    const merge = host.merge.bind(host);
    host.merge = async (x, y, space) => {
      c.write(insertAt(c.read(), 'Light rain', 'No more than '));
      await until(() => !!host.roomText(record().room)?.includes('No more than Light rain'), 5000, 'the edit to reach the host');
      return merge(x, y, space);
    };
    // Typed on while the host looks up whose change it is: the text was read before, and is made into the room after.
    const outside = (host as unknown as { outside: { committedBy: (path: string, text: string) => Promise<unknown> } }).outside;
    const committedBy = outside.committedBy.bind(outside);
    let typed = false;
    outside.committedBy = async (path, text) => {
      if (!typed) {
        typed = true;
        c.write(insertAt(c.read(), 'No more than', 'It was '));
        await until(() => !!host.roomText(record().room)?.includes('It was No more than'), 5000, 'typed on');
      }
      return committedBy(path, text);
    };
    await bring(ref);
    expect(typed).toBe(true);
    await until(() => git(dir, 'status', '--porcelain') === '' && git(dir, 'show', 'HEAD:notes.md').includes('No more than'), 15_000, 'the room to be committed');
    for (const text of [file(), pandocMarkdown.serialize(c.read())]) {
      expect(text).toContain('It was No more than Light rain all morning.');
      expect(text).toContain('Heavy rain all morning, and wind.');
    }
  });

  it('a change from elsewhere to the passage being typed in keeps both versions in the document, and sets no file aside', async () => {
    await start();
    const host = running.host;
    const c = await connect('notes.md');
    const ref = elsewhere((clone) => writeFileSync(join(clone, 'notes.md'), NOTES.replace('# Day one', '# Day one, early').replace('Light rain all morning.', 'Heavy rain all morning, and wind.')));
    // Typed while the merge is being made: after the rooms were committed for it, before its result is taken into them.
    const merge = host.merge.bind(host);
    host.merge = async (x, y, space) => {
      c.write(insertAt(c.read(), 'Light rain', 'No more than '));
      await until(() => !!host.roomText(record().room)?.includes('No more than Light rain'), 5000, 'the edit to reach the host');
      return merge(x, y, space);
    };
    await bring(ref);
    await until(() => git(dir, 'status', '--porcelain') === '' && git(dir, 'show', 'HEAD:notes.md').includes('No more than'), 15_000, 'the room to be committed');
    // Both sides' words are in the file and in the room, and what did not meet is simply taken.
    for (const text of [file(), git(dir, 'show', 'HEAD:notes.md'), pandocMarkdown.serialize(c.read())]) {
      expect(text).toContain('No more than Light rain all morning.');
      expect(text).toContain('Heavy rain all morning, and wind.');
      expect(text).toContain('# Day one, early');
    }
    expect(pandocMarkdown.conflicts!(file())).toBe(1);
    expect(readdirSync(dir).filter((f) => f.includes('.outside-'))).toEqual([]);
    expect(c.messages.some((m) => m.type === 'conflict')).toBe(false);
  });

  it('a file written from its room and not committed when the host stopped is committed when it next starts', async () => {
    await start({ ...FAST, idleCommitMs: 60_000, maxCommitMs: 60_000 });
    const c = await connect('notes.md');
    c.write(insertAt(c.read(), 'Light rain', 'No more than '));
    await until(() => file().includes('No more than Light rain'), 5000, 'the edit to be written');
    // Stopped before its commit (killed, or the commit failing as it stops: another program holding git).
    writeFileSync(join(dir, '.git', 'index.lock'), '');
    c.destroy();
    clients.length = 0;
    await until(() => logged.some((m) => /saving notes\.md failed/.test(m)), 10_000, 'the commit on leaving the file to fail');
    await running.close();
    rmSync(join(dir, '.git', 'index.lock'), { force: true });
    await sleep(300);
    expect(git(dir, 'status', '--porcelain')).toBe('M notes.md');
    // A file changed in another program meanwhile is not the host's to commit at start.
    writeFileSync(join(dir, 'other.md'), '# Other\n\nIn another program.\n');
    await start();
    await until(() => git(dir, 'status', '--porcelain') === 'M other.md', 10_000, 'the file to be committed');
    expect(git(dir, 'show', 'HEAD:notes.md')).toContain('No more than Light rain');
    expect(git(dir, 'log', '-1', '--format=%B')).toContain('Kuraa-Kind: autosave');
  });

  it('a commit made outside the app is told of with no file open, and one of the host’s own once (0613 M2)', async () => {
    await start();
    let told = 0;
    running.host.onRefsChanged(() => told++);
    writeFileSync(join(dir, 'other.md'), '# Other\n\nCommitted in a terminal.\n');
    await gitAsync(dir, 'commit', '-q', '-am', 'Outside the app');
    await until(() => told > 0, 10_000, 'the commit made outside the app to be told of');
    expect(logged.some((m) => /moved outside the app/.test(m))).toBe(true);
    // One the host makes: told as made, and not again when it sees its branch moved.
    const before = told;
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: 'new.md', content: '# New\n' }) })).status).toBe(201);
    await until(() => told > before, 5000, 'the host’s commit to be told of');
    const once = told;
    await sleep(800);
    expect(told).toBe(once);
  });

  it('a commit’s index is brought up to date as its files are staged, once, before its branch moves: nothing after can fail it (0613 L6, 2B)', async () => {
    await start();
    const host = running.host;
    let told = 0;
    host.onRefsChanged(() => told++);
    // Staged once, by the commit itself: the index is never staged again after the branch moved.
    const repo = host.git as { stage: (paths: string[]) => Promise<void> };
    const stage = repo.stage.bind(repo);
    let calls = 0;
    repo.stage = async (paths) => {
      calls++;
      return stage(paths);
    };
    writeFileSync(join(dir, 'other.md'), '# Other\n\nChanged.\n');
    const commit = await host.serial((turn) => host.commitPaths(turn, ['other.md'], 'Change other.md'));
    expect(commit).toBe(git(dir, 'rev-parse', 'HEAD'));
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Change other.md');
    expect(calls).toBe(0);
    expect(git(dir, 'status', '--porcelain', '--', 'other.md')).toBe('');
    expect(told).toBeGreaterThan(0);
    // Another program holding git's index.lock as a commit starts: nothing committed, nothing moved.
    writeFileSync(join(dir, '.git', 'index.lock'), '');
    writeFileSync(join(dir, 'other.md'), '# Other\n\nChanged again.\n');
    await expect(host.serial((turn) => host.commitPaths(turn, ['other.md'], 'Change other.md again'))).rejects.toThrow(/index\.lock/);
    rmSync(join(dir, '.git', 'index.lock'));
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(commit);
  });

  it('nobody’s name or message adds a trailer of the host’s to a commit', async () => {
    await start();
    const refused = `Kuraa-Refused: ${'a'.repeat(40)} notes.md`;
    const kinds = async () => ((await (await api('/api/history?path=notes.md')).json()) as { commits: { kind: string; subject: string }[] }).commits;
    const lines = () => git(dir, 'log', '-1', '--format=%B').split(/\r\n?|\n|\u2028|\u2029/);
    // A name, as the page gives it when it connects.
    const mallory = await connect('notes.md', { name: `Mallory\n\n${refused}\rKuraa-Policy: ${'b'.repeat(64)}\u2028Kuraa-Kind: autosave`, email: 'mallory@example.org\nKuraa-Kind: autosave', color: '#000' });
    mallory.write(insertAt(mallory.read(), 'Light rain', 'No more than '));
    await until(() => git(dir, 'log', '-1', '--format=%s').startsWith('Edit Field notes'), 15_000, 'the edit to be committed');
    expect(lines().filter((l) => /^kuraa-/i.test(l))).toEqual(['Kuraa-Kind: autosave']);
    expect(lines().filter((l) => /^co-authored-by:/i.test(l))).toHaveLength(1);
    expect(git(dir, 'log', '-1', '--format=%s')).toContain('Mallory');
    expect(await running.host.notKept('notes.md')).toEqual([]);
    // A named version's message: its own words, on as many lines as it likes, but no trailer of them: only the host's
    // naming its document (0922).
    mallory.write(insertAt(mallory.read(), 'The tide', 'By then '));
    const res = await api('/api/versions', { method: 'POST', body: JSON.stringify({ path: 'notes.md', message: `Draft two\n\nSent to Bo.\nKuraa-Kind: autosave\r\n${refused}\nkuraa-kind : autosave` }) });
    expect(res.status).toBe(200);
    expect(lines().slice(0, 3)).toEqual(['Draft two', '', 'Sent to Bo.']);
    expect(lines().filter((l) => /^kuraa-/i.test(l))).toEqual(['Kuraa-Version-Of: notes.md']);
    expect((await kinds())[0]).toMatchObject({ kind: 'commit', subject: 'Draft two' });
    expect(await running.host.notKept('notes.md')).toEqual([]);
  });
});
