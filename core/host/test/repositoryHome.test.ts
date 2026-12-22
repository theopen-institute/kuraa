// A workspace's history beside its folder, not in it (docs/decisions/0700-a-workspaces-history-beside-its-folder.md):
// a new workspace keeps its git folder in this account's .kuraa/repositories, the folder a pointer to it; an open tells a
// folder moved by hand (followed), a duplicate (asked, given a history of its own) and a copy whose history is not here
// (plain files) apart; a workspace put away takes its history back in with it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import type { Platform } from '@kuraa-writer/platform-kit';
import { startHub, type RunningHub } from './kuraa-host.js';
import { mineAlone, removeWithHistory, repositoryState } from '../src/repositoryHome.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1);
let testnet: Testnet;
const dirs: string[] = [];
const running: RunningHub[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});

afterAll(async () => {
  for (const h of running.splice(0)) await h.close().catch(() => undefined);
  await testnet.destroy();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(): string {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'kuraa-history-')));
  dirs.push(d);
  return d;
}

const call = (h: RunningHub, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
const open = (h: RunningHub, path: string, o: { init?: boolean; as?: string } = {}) =>
  call(h, '/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path, ...o }) });
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const setting = (dir: string, key: string): string | null => {
  try {
    return git(dir, 'config', '--get', key);
  } catch {
    return null;
  }
};
const pointer = (dir: string) => readFileSync(join(dir, '.git'), 'utf8').replace(/^gitdir:\s*/, '').trim();

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

describe('a workspace’s git folder beside its folder (0700)', () => {
  it('keeps a new one’s history beside it, follows a move, separates a duplicate, and takes it back in when put away', async () => {
    const base = temp();
    const root = join(base, 'Workspaces');
    const data = join(base, 'data');
    const start = async () => {
      const h = await startHub({ root, registry: join(data, 'workspaces.json'), repositories: join(base, '.kuraa', 'repositories'), token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
      running.push(h);
      return h;
    };
    let h = await start();

    // A new workspace: its folder holds a pointer, its git folder is in .kuraa/repositories, recording the folder.
    const made = (await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Novel' }) })).json()) as { workspace: { id: string; path: string } };
    const id = made.workspace.id;
    const dir = made.workspace.path;
    expect(lstatSync(join(dir, '.git')).isFile()).toBe(true);
    const history = pointer(dir);
    expect(history.startsWith(join(base, '.kuraa', 'repositories', 'novel-'))).toBe(true);
    expect(existsSync(join(history, 'HEAD'))).toBe(true);
    expect(setting(dir, 'kuraa.folder')).toBe(dir);
    // It works as any: an edit saved and committed, git in the folder seeing it.
    await call(h, `/w/${id}/api/files`, { method: 'POST', body: JSON.stringify({ path: 'chapter.md', content: '# One\n' }) });
    await until(() => git(dir, 'log', '--format=%s').split('\n').length >= 2, 15_000, 'the edit committed');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // A folder zipped carries none of it.
    expect(readdirSync(dir).sort()).toEqual(['.git', '.kuraa', 'chapter.md']);
    // A branch switched outside the app is heard in the history beside the folder, as it was in the folder's .git.
    const host = (h.hub as unknown as { hosts: Map<string, { host: { checkGit(): Promise<void> } }> }).hosts.get(id)!.host;
    let checked = 0;
    const checkGit = host.checkGit.bind(host);
    host.checkGit = () => {
      checked++;
      return checkGit();
    };
    await new Promise((r) => setTimeout(r, 500));
    checked = 0;
    git(dir, 'checkout', '-q', '-b', 'drafts');
    await until(() => checked > 0, 10_000, 'the switch heard');
    git(dir, 'checkout', '-q', '-');

    // Moved by hand while Kuraa was closed: listed as gone, then found again by opening it where it went.
    await h.close();
    running.splice(running.indexOf(h), 1);
    const moved = join(base, 'Elsewhere', 'Novel');
    execFileSync('mkdir', ['-p', join(base, 'Elsewhere')]);
    renameSync(dir, moved);
    h = await start();
    const followed = await open(h, moved);
    expect(followed.status).toBe(201);
    expect(((await followed.json()) as { workspace: { id: string; path: string } }).workspace).toMatchObject({ id, path: moved });
    expect(setting(moved, 'kuraa.folder')).toBe(moved);
    expect(((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string }[] }).workspaces.map((w) => w.id)).toEqual([id]);

    // A duplicate: the same history under two folders. Asked about, then given a history of its own; the original untouched.
    const twin = join(base, 'Novel copy');
    cpSync(moved, twin, { recursive: true });
    const asked = await open(h, twin);
    expect(asked.status).toBe(409);
    expect(((await asked.json()) as { copied: unknown }).copied).toMatchObject({ kind: 'duplicate', of: moved, path: twin });
    expect((await open(h, twin, { as: 'own' })).status).toBe(201);
    expect(pointer(twin)).not.toBe(pointer(moved));
    expect(setting(twin, 'kuraa.folder')).toBe(twin);
    expect(setting(moved, 'kuraa.folder')).toBe(moved);
    expect(git(twin, 'log', '--format=%s')).toBe(git(moved, 'log', '--format=%s'));

    // A copy whose history is not on this computer: its files, made a workspace only once asked, with a history of its own.
    const sent = join(base, 'From someone');
    cpSync(moved, sent, { recursive: true });
    writeFileSync(join(sent, '.git'), 'gitdir: /nowhere/at/all/repositories/novel-000000.git\n');
    const plain = await open(h, sent);
    expect(plain.status).toBe(409);
    expect(await plain.json()).toHaveProperty('notRepository');
    expect((await open(h, sent, { init: true })).status).toBe(201);
    expect(pointer(sent).startsWith(join(base, '.kuraa', 'repositories'))).toBe(true);
    expect(git(sent, 'log', '--format=%s')).toBe('Initialise workspace');

    // Put away: its history goes back into its folder first, so what is kept is the whole workspace.
    const went = (await (await call(h, `/hub/api/workspaces/${id}/delete`, { method: 'POST' })).json()) as { went: { kept?: string } };
    expect(went.went.kept).toBeTruthy();
    expect(lstatSync(join(went.went.kept!, '.git')).isDirectory()).toBe(true);
    expect(existsSync(history)).toBe(false);
    expect(git(went.went.kept!, 'log', '--format=%s').split('\n').length).toBeGreaterThanOrEqual(2);
  }, 90_000);

  it('leaves an older workspace’s git folder in it (0700, since 0.31), and a repository someone keeps, as they are: both work', async () => {
    const base = temp();
    const root = join(base, 'Workspaces');
    const repositories = join(base, '.kuraa', 'repositories');
    const start = async (apart: boolean) => {
      const h = await startHub({ root, registry: join(base, 'data', 'workspaces.json'), repositories, ...(apart ? {} : { historyApart: false }), token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
      running.push(h);
      return h;
    };
    // Made as before 0700: its git folder in its folder.
    let h = await start(false);
    const made = (await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Older' }) })).json()) as { workspace: { id: string; path: string } };
    const { id, path: dir } = made.workspace;
    expect(lstatSync(join(dir, '.git')).isDirectory()).toBe(true);
    // And a coder's repository, opened with Open a folder…: a first commit of its own.
    const code = join(base, 'Code');
    execFileSync('mkdir', ['-p', code]);
    git(code, 'init', '-q');
    writeFileSync(join(code, 'notes.md'), '# Notes\n');
    git(code, 'add', '.');
    git(code, '-c', 'user.name=A Coder', '-c', 'user.email=coder@example.invalid', 'commit', '-q', '-m', 'Start');
    const opened = await open(h, code);
    expect(opened.status).toBe(201);
    const codeId = ((await opened.json()) as { workspace: { id: string } }).workspace.id;
    await h.close();
    running.splice(running.indexOf(h), 1);

    // Opened again where the hub keeps them beside: each as it was, and open.
    h = await start(true);
    expect((await call(h, `/w/${id}/api/tree`)).status).toBe(200);
    expect((await call(h, `/w/${codeId}/api/tree`)).status).toBe(200);
    expect(lstatSync(join(dir, '.git')).isDirectory()).toBe(true);
    await call(h, `/w/${id}/api/files`, { method: 'POST', body: JSON.stringify({ path: 'later.md', content: '# Later\n' }) });
    await until(() => git(dir, 'status', '--porcelain') === '' && existsSync(join(dir, 'later.md')), 15_000, 'the edit committed');
    expect(lstatSync(join(code, '.git')).isDirectory()).toBe(true);
  }, 90_000);

  it('removes a folder with its history only where no other folder points to it (0832)', async () => {
    const base = temp();
    const made = (name: string) => {
      const folder = join(base, 'Workspaces', name);
      const history = join(base, 'repositories', `${name}.git`);
      mkdirSync(folder, { recursive: true });
      git(folder, 'init', '-q');
      mkdirSync(dirname(history), { recursive: true });
      renameSync(join(folder, '.git'), history);
      writeFileSync(join(folder, '.git'), `gitdir: ${history}\n`);
      git(folder, 'config', 'kuraa.folder', folder);
      return { folder, history };
    };
    // A copy made in Finder beside it, never opened in Kuraa: its pointer the same.
    const one = made('Field notes');
    cpSync(one.folder, join(base, 'Workspaces', 'Field notes copy'), { recursive: true });
    await removeWithHistory(one.folder, { others: [] });
    expect(existsSync(one.folder)).toBe(false);
    expect(existsSync(one.history)).toBe(true);
    // One another workspace listed here points to, wherever it is.
    const two = made('Letters');
    const elsewhere = join(temp(), 'Letters again');
    cpSync(two.folder, elsewhere, { recursive: true });
    await removeWithHistory(two.folder, { others: [elsewhere] });
    expect(existsSync(two.history)).toBe(true);
    // A list that could not be read: kept.
    const three = made('Drafts');
    await removeWithHistory(three.folder, { others: null });
    expect(existsSync(three.history)).toBe(true);
    // None other: it goes with its folder.
    const four = made('Essays');
    await removeWithHistory(four.folder, { others: [elsewhere] });
    expect(existsSync(four.folder)).toBe(false);
    expect(existsSync(four.history)).toBe(false);
  });

  it('finds a history again where the Kuraa home it was kept in moved, as an iPhone app’s container does at each update (0716)', async () => {
    const base = temp();
    const was = process.env.KURAA_PERSON;
    const before = join(base, 'Old-container', 'Kuraa');
    const folder = join(before, 'Workspaces', 'Field notes');
    const history = join(before, 'people', '0123456789abcdef', 'repositories', 'Field notes-ecb4d6.git');
    mkdirSync(folder, { recursive: true });
    git(folder, 'init', '-q');
    mkdirSync(dirname(history), { recursive: true });
    renameSync(join(folder, '.git'), history);
    writeFileSync(join(folder, '.git'), `gitdir: ${history}\n`);
    git(folder, 'config', 'kuraa.folder', folder);
    // The app updated: its container, and everything in it, at a new path.
    const after = join(base, 'New-container', 'Kuraa');
    mkdirSync(dirname(after), { recursive: true });
    renameSync(before, after);
    const now = join(after, 'Workspaces', 'Field notes');
    const found = join(after, 'people', '0123456789abcdef', 'repositories', 'Field notes-ecb4d6.git');
    // A phone's Kuraa home is not ~/.kuraa: its hub says where it keeps its histories now.
    process.env.KURAA_PERSON = join(base, 'elsewhere', 'person.json');
    try {
      expect((await repositoryState(now)).kind).toBe('nowhere');
      expect(await repositoryState(now, join(after, 'people', 'fedcba9876543210', 'repositories'))).toMatchObject({ kind: 'moved', from: folder, gitDir: found });
      expect(pointer(now)).toBe(found);
      // Moved again, found as well under this Kuraa home, where a computer's is.
      const third = join(base, 'Third', 'Kuraa');
      mkdirSync(dirname(third), { recursive: true });
      renameSync(after, third);
      process.env.KURAA_PERSON = join(third, 'person.json');
      const again = join(third, 'Workspaces', 'Field notes');
      expect(await repositoryState(again)).toMatchObject({ kind: 'moved', from: folder, gitDir: join(third, 'people', '0123456789abcdef', 'repositories', 'Field notes-ecb4d6.git') });
      // One whose history is gone indeed still says so.
      rmSync(join(third, 'people'), { recursive: true });
      expect((await repositoryState(again)).kind).toBe('nowhere');
    } finally {
      if (was === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = was;
    }
  });

  it('refuses a folder another computer works in, synced here by a cloud storage service, and says so where that computer took it; never one of this computer’s own (1000 B8)', async () => {
    const base = temp();
    const was = process.env.HOME;
    process.env.HOME = base;
    try {
      // Two computers of one person, their home folders called the same: each its own folder of theirs, named at random.
      const mine = join(base, '.kuraa', 'people', '0123456789abcdef', 'repositories');
      const theirs = join(base, '.kuraa', 'people', 'fedcba9876543210', 'repositories');
      const h = await startHub({ root: join(base, 'Dropbox', 'Workspaces'), registry: join(base, 'data', 'workspaces.json'), repositories: mine, token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
      running.push(h);
      const made = (await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Novel' }) })).json()) as { workspace: { id: string; path: string } };
      const { id, path: dir } = made.workspace;
      const history = pointer(dir);
      expect(dirname(history)).toBe(mine);

      // Another computer's workspace, brought here by the service: refused, asked to be made one or not, and left as it is.
      const synced = join(base, 'Dropbox', 'Essays');
      mkdirSync(synced);
      writeFileSync(join(synced, 'a.md'), '# A\n');
      const pointing = `gitdir: ${join(theirs, 'essays-3f9a2c.git')}\n`;
      writeFileSync(join(synced, '.git'), pointing);
      for (const init of [false, true]) {
        const refused = await open(h, synced, { init });
        expect(refused.status).toBe(409);
        const said = (await refused.json()) as { error: string; notRepository?: unknown };
        expect(said.notRepository).toBeUndefined();
        expect(said.error).toMatch(/another computer, and Dropbox syncs it here.*share it from that computer through Kuraa/);
        expect(readFileSync(join(synced, '.git'), 'utf8')).toBe(pointing);
      }
      // Taken out of the service's folder, as a copy sent is: its files, made a workspace once asked.
      const out = join(base, 'Essays');
      renameSync(synced, out);
      expect(await (await open(h, out)).json()).toHaveProperty('notRepository');
      expect((await open(h, out, { init: true })).status).toBe(201);

      // One of this computer's, in the service's folder: moved, it is followed; restored after its history went, its files.
      const again = join(base, 'Dropbox', 'Letters');
      mkdirSync(again);
      writeFileSync(join(again, 'b.md'), '# B\n');
      writeFileSync(join(again, '.git'), `gitdir: ${join(mine, 'letters-aaaaaa.git')}\n`);
      expect(await (await open(h, again)).json()).toHaveProperty('notRepository');
      expect((await open(h, again, { init: true })).status).toBe(201);
      const moved = join(base, 'Dropbox', 'Novel, moved');
      await h.hub.close();
      running.splice(running.indexOf(h), 1);
      renameSync(dir, moved);
      const later = await startHub({ root: join(base, 'Dropbox', 'Workspaces'), registry: join(base, 'data', 'workspaces.json'), repositories: mine, token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
      running.push(later);
      expect((await open(later, moved)).status).toBe(201);
      expect((await call(later, `/w/${id}/api/tree`)).status).toBe(200);
      await later.close();
      running.splice(running.indexOf(later), 1);

      // The other computer (an older Kuraa) took it: its pointer brought here by the service. Said, the history here kept.
      writeFileSync(join(moved, '.git'), `gitdir: ${join(theirs, 'novel-bbbbbb.git')}\n`);
      const last = await startHub({ root: join(base, 'Dropbox', 'Workspaces'), registry: join(base, 'data', 'workspaces.json'), repositories: mine, token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
      running.push(last);
      const error = async () => ((await (await call(last, '/hub/api/workspaces')).json()) as { workspaces: { id: string; error?: string }[] }).workspaces.find((w) => w.id === id)?.error;
      await until(async () => !!(await error()), 15_000, 'why it is not open');
      expect(await error()).toMatch(/^Its folder was opened on another computer, synced there by Dropbox/);
      expect(existsSync(join(history, 'HEAD'))).toBe(true);
    } finally {
      process.env.HOME = was;
    }
  }, 90_000);

  it('takes back a folder another computer took, once asked: its pointer alone written, what changed in it taken in as changes made outside; refused where its history is not here, whole, and its own (1000 B8)', async () => {
    const base = temp();
    const was = process.env.HOME;
    process.env.HOME = base;
    try {
      const mine = join(base, '.kuraa', 'people', '0123456789abcdef', 'repositories');
      const theirs = `gitdir: ${join(base, '.kuraa', 'people', 'fedcba9876543210', 'repositories', 'novel-bbbbbb.git')}\n`;
      const registry = join(base, 'data', 'workspaces.json');
      const said: string[] = [];
      const start = async () => {
        const h = await startHub({ root: join(base, 'Dropbox', 'Workspaces'), registry, repositories: mine, token: 'tok', log: (m) => void said.push(m), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
        running.push(h);
        return h;
      };
      const stop = async (h: RunningHub) => {
        await h.close();
        running.splice(running.indexOf(h), 1);
      };
      const add = async (h: RunningHub, name: string) => ((await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) })).json()) as { workspace: { id: string; path: string } }).workspace;
      type Row = { id: string; error?: string; takeBack?: true; opening?: boolean };
      const row = async (h: RunningHub, id: string) => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: Row[] }).workspaces.find((w) => w.id === id)!;
      const tried = async (h: RunningHub, id: string) => {
        await until(async () => !(await row(h, id)).opening, 15_000, `${id} tried`);
        return row(h, id);
      };
      const takeBack = (h: RunningHub, id: string) => call(h, `/hub/api/workspaces/${id}/take-back`, { method: 'POST' });

      let h = await start();
      const novel = await add(h, 'Novel');
      const essay = await add(h, 'Essay');
      const history = pointer(novel.path);
      await until(() => (JSON.parse(readFileSync(registry, 'utf8')) as { repository?: string }[]).every((e) => e.repository), 10_000, 'their places noted');
      // One no other computer took, and open: nothing to take back, and nothing changed.
      expect((await takeBack(h, novel.id)).status).toBe(200);
      expect(pointer(novel.path)).toBe(history);
      await stop(h);
      const names = Array.from({ length: 6 }, (_, i) => `chapter-${i}.md`);
      for (const n of names) writeFileSync(join(novel.path, n), `# ${n}\n`);
      git(novel.path, 'add', '-A');
      git(novel.path, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-qm', 'Chapters');
      const whole = git(novel.path, 'rev-parse', 'HEAD');

      // Another computer took it, and worked in it: a file written, another changed, most of the chapters gone.
      writeFileSync(join(novel.path, '.git'), theirs);
      writeFileSync(join(novel.path, 'theirs.md'), '# Theirs\n');
      writeFileSync(join(novel.path, names[0]!), '# Changed there\n');
      for (const n of names.slice(1)) rmSync(join(novel.path, n));

      // Never by itself: said at the start, offered, the folder left as it is.
      h = await start();
      expect(await tried(h, novel.id)).toMatchObject({ takeBack: true, error: expect.stringMatching(/^Its folder was opened on another computer/) as string });
      expect((await tried(h, essay.id)).takeBack).toBeUndefined();
      expect(readFileSync(join(novel.path, '.git'), 'utf8')).toBe(theirs);

      const back = await takeBack(h, novel.id);
      expect(back.status).toBe(200);
      expect(((await back.json()) as { workspace: Row }).workspace.error).toBeUndefined();
      expect((await row(h, novel.id)).takeBack).toBeUndefined();
      expect(pointer(novel.path)).toBe(history);
      // Its files as the other left them, taken in as changes made outside the app: those gone held, not deleted (0821).
      await until(() => git(novel.path, 'ls-tree', '--name-only', 'HEAD').includes('theirs.md'), 30_000, 'the other computer’s file taken in');
      await until(() => said.some((m) => /5 files deleted outside the app: held/.test(m)), 30_000, 'those gone held');
      expect(readFileSync(join(novel.path, names[0]!), 'utf8')).toBe('# Changed there\n');
      expect(git(novel.path, 'ls-tree', '--name-only', 'HEAD').split('\n')).toEqual(expect.arrayContaining(names));
      expect(git(novel.path, 'merge-base', '--is-ancestor', whole, 'HEAD')).toBe('');
      await stop(h);

      const taken = async (id: string, dir: string, why: RegExp) => {
        writeFileSync(join(dir, '.git'), theirs);
        const now = await start();
        expect((await tried(now, id)).takeBack).toBeUndefined();
        const refused = await takeBack(now, id);
        expect(refused.status).toBe(409);
        expect(((await refused.json()) as { error: string }).error).toMatch(why);
        expect(readFileSync(join(dir, '.git'), 'utf8')).toBe(theirs);
        await stop(now);
      };
      // The history noted is another folder's.
      git(novel.path, 'config', 'kuraa.folder', essay.path);
      await taken(novel.id, novel.path, /is not this folder’s/);
      execFileSync('git', ['--git-dir', history, 'config', 'kuraa.folder', novel.path]);
      // A file of it not here: not whole.
      const blob = execFileSync('git', ['--git-dir', history, 'rev-parse', `${whole}:${names[1]!}`], { encoding: 'utf8' }).trim();
      const object = join(history, 'objects', blob.slice(0, 2), blob.slice(2));
      renameSync(object, `${object}.away`);
      await taken(novel.id, novel.path, /is not whole/);
      renameSync(`${object}.away`, object);
      // Not here at all.
      renameSync(history, `${history}.away`);
      await taken(novel.id, novel.path, /history is not on this computer/);
    } finally {
      process.env.HOME = was;
    }
  }, 120_000);

  it('asks where a gone folder went: found by its bookmark, or where the person says, and its history put away once it is taken off', async () => {
    const base = temp();
    const root = join(base, 'Workspaces');
    const registry = join(base, 'data', 'workspaces.json');
    // The system's bookmarks, as a Mac's follow a folder moved on its disk: here, told by the test where it went.
    const marked = new Map<string, string>();
    const bookmarks = {
      make: async (path: string) => {
        const token = `bookmark-${marked.size}`;
        marked.set(token, path);
        return token;
      },
      resolve: async (token: string) => (marked.has(token) ? { path: marked.get(token)!, stale: false } : null),
    };
    const platform = { get: (n: string) => (n === 'bookmarks' ? bookmarks : null), has: (n: string) => n === 'bookmarks', offered: () => ['bookmarks'] } as unknown as Platform;
    const start = async (o: { platform?: Platform } = {}) => {
      const h = await startHub({ root, registry, repositories: join(base, '.kuraa', 'repositories'), token: 'tok', ...o, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
      running.push(h);
      return h;
    };
    const listed = () => JSON.parse(readFileSync(registry, 'utf8')) as { id: string; dir: string; repository?: string; bookmark?: string }[];
    const stop = async (h: RunningHub) => {
      await h.close();
      running.splice(running.indexOf(h), 1);
    };
    const add = async (h: RunningHub, name: string) => ((await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) })).json()) as { workspace: { id: string; path: string } }).workspace;
    const listing = async (h: RunningHub) => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string; path: string; error?: string; gone?: true; opening?: boolean }[] }).workspaces;

    let h = await start({ platform });
    const novel = await add(h, 'Novel');
    const essay = await add(h, 'Essay');
    // Its entry notes where its history is, and a bookmark of its folder.
    await until(() => listed().every((e) => e.repository && e.bookmark), 10_000, 'their places noted');
    expect(listed().find((e) => e.id === novel.id)!.repository).toBe(realpathSync(pointer(novel.path)));
    await stop(h);

    // Moved on its disk while Kuraa was closed: found again by its bookmark, nothing asked.
    const renamed = join(root, 'Novel, second draft');
    renameSync(novel.path, renamed);
    marked.set(listed().find((e) => e.id === novel.id)!.bookmark!, renamed);
    // Moved where no bookmark follows (another disk, here a computer without bookmarks): asked after.
    const elsewhere = join(base, 'Elsewhere');
    execFileSync('mkdir', ['-p', elsewhere]);
    renameSync(essay.path, join(elsewhere, 'Essay'));
    h = await start({ platform });
    await until(async () => (await listing(h)).every((w) => !w.opening && (w.id === essay.id ? w.error : true)), 10_000, 'both tried');
    const now = await listing(h);
    expect(now.find((w) => w.id === novel.id)).toMatchObject({ path: renamed });
    expect(now.find((w) => w.id === novel.id)!.error).toBeUndefined();
    expect(now.find((w) => w.id === essay.id)).toMatchObject({ gone: true });
    expect(setting(renamed, 'kuraa.folder')).toBe(renamed);

    // Find it…: a folder that is not it refused; its own followed, and open.
    const found = (path: string) => call(h, `/hub/api/workspaces/${essay.id}/found`, { method: 'POST', body: JSON.stringify({ path }) });
    expect((await found(renamed)).status).toBe(409);
    expect((await found(base)).status).toBe(409);
    const followed = await found(join(elsewhere, 'Essay'));
    expect(followed.status).toBe(200);
    expect(((await followed.json()) as { workspace: { path: string; error?: string } }).workspace).toMatchObject({ path: join(elsewhere, 'Essay') });
    expect((await call(h, `/w/${essay.id}/api/tree`)).status).toBe(200);
    expect(setting(join(elsewhere, 'Essay'), 'kuraa.folder')).toBe(join(elsewhere, 'Essay'));
    await stop(h);

    // Deleted by hand: taken off the list, its history beside it is put away too (kept, with no Trash here), not left behind.
    const history = pointer(renamed);
    rmSync(renamed, { recursive: true, force: true });
    h = await start();
    await until(async () => !!(await listing(h)).find((w) => w.id === novel.id)?.gone, 10_000, 'the novel listed as gone');
    expect((await call(h, `/hub/api/workspaces/${novel.id}`, { method: 'DELETE' })).status).toBe(200);
    expect(existsSync(history)).toBe(false);
    expect(readdirSync(join(base, 'data', 'Deleted workspaces')).some((n) => n.startsWith('novel-'))).toBe(true);
  }, 90_000);
});

describe('the folder a history goes to on another disk (0705)', () => {
  it('is never a link, and is made this account’s alone (security audit of 2026-12-20, F-4)', async () => {
    const top = temp();
    // Made where it is not there, for this account alone.
    const made = join(top, '.kuraa', 'me');
    expect(await mineAlone(made)).toBe(true);
    if (process.platform !== 'win32') expect(statSync(made).mode & 0o777).toBe(0o700);
    // A link someone put there, to a folder they can read: refused, nothing made through it.
    const theirs = join(top, 'theirs');
    mkdirSync(theirs);
    symlinkSync(theirs, join(top, '.kuraa', 'linked'));
    expect(await mineAlone(join(top, '.kuraa', 'linked'))).toBe(false);
    expect(readdirSync(theirs)).toEqual([]);
    // One of this account's that others may open: made its alone. (Another account's is refused too: not made here,
    // as a test cannot make a folder another account owns.)
    if (process.platform !== 'win32') {
      const open = join(top, '.kuraa', 'open');
      mkdirSync(open);
      chmodSync(open, 0o777);
      expect(await mineAlone(open)).toBe(true);
      expect(statSync(open).mode & 0o777).toBe(0o700);
    }
  });
});
