// A workspace added from a git repository by its address (docs/decisions/0788-a-workspace-from-a-repository.md): the
// address read as a person pastes it, the repository copied into a new folder of the hub's with its history, on the
// branch it would be taken from, and listed; an address that is one of your workspaces' backups told as such.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { startHub, type RunningHub } from './kuraa-host.js';
import { branchToTake, repositoryAddress, repositoryName } from '../src/fromRepository.js';
import { sameAddress } from '../src/sites.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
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

const temp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-${name}-`));
  dirs.push(d);
  return d;
};
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('an address, as pasted (0788)', () => {
  it('takes https, ssh, git’s own and file addresses; refuses anything else, saying what one looks like', () => {
    for (const a of ['https://github.com/ada/notes', ' https://gitlab.com/ada/notes.git ', 'git@github.com:ada/notes.git', 'ssh://git@example.org/ada/notes', 'file:///tmp/notes']) expect(repositoryAddress(a)).toBe(a.trim());
    for (const a of ['', 'notes', 'github.com/ada/notes', 'https://github.com', 'ftp://example.org/notes']) expect(() => repositoryAddress(a)).toThrow(/address of a git repository|not a git repository’s address/);
    // Security audit 2026-12-20, I-1 (0968): none that could be read two ways (git goes to evil.example).
    for (const a of ['https://evil.example?@github.com/x/y.git', 'https://evil.example#@github.com/x/y.git', 'https://evil.example\\@github.com/x/y.git', 'ssh://evil.example?@github.com/x/y.git']) {
      expect(() => repositoryAddress(a)).toThrow(/not a git repository’s address/);
    }
    expect(repositoryAddress('https://ada@github.com/ada/notes.git')).toBe('https://ada@github.com/ada/notes.git');
  });

  it('names the copy after the repository, and takes main, else master, else the only branch', () => {
    expect(repositoryName('https://github.com/ada/field-notes.git')).toBe('field-notes');
    expect(repositoryName('git@github.com:ada/Thesis')).toBe('Thesis');
    expect(repositoryName('https://github.com/ada/notes/')).toBe('notes');
    expect(branchToTake(['draft', 'main', 'master'])).toBe('main');
    expect(branchToTake(['master', 'draft'])).toBe('master');
    expect(branchToTake(['trunk'])).toBe('trunk');
    expect(branchToTake([])).toBeNull();
  });

  it('tells one repository by its address however it is written: https or ssh, with a sign-in or .git, any case', () => {
    const one = sameAddress('https://github.com/Ada/Notes');
    for (const a of ['https://x-access-token:abc@github.com/ada/notes.git', 'git@github.com:ada/notes.git', 'ssh://git@github.com/ada/notes', 'https://github.com/ada/notes/']) expect(sameAddress(a)).toBe(one);
    expect(sameAddress('https://github.com/ada/thesis')).not.toBe(one);
  });
});

describe('a workspace from a repository (0788)', () => {
  it('copies it into a new folder named after it, its history and branch with it, and lists it; refuses what it cannot copy', async () => {
    // A repository of Markdown, two commits, on master, with another branch beside it.
    const repo = join(temp('repo'), 'field-notes');
    execFileSync('git', ['init', '-q', '-b', 'master', repo]);
    writeFileSync(join(repo, 'plan.md'), '# Plan\n');
    git(repo, 'add', '-A');
    git(repo, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Plan');
    writeFileSync(join(repo, 'notes.md'), '# Notes\n');
    git(repo, 'add', '-A');
    git(repo, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Notes');
    git(repo, 'branch', 'draft');

    const root = temp('hub');
    const h = await startHub({ root, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never } });
    running.push(h);
    const call = (path: string, init: RequestInit = {}) => fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    const add = (url: string) => call('/hub/api/workspaces/repository', { method: 'POST', body: JSON.stringify({ url }) });

    const res = await add(`file://${repo}`);
    expect(res.status).toBe(201);
    const { workspace, yours } = (await res.json()) as { workspace: { id: string; name: string; path: string }; yours?: boolean };
    expect(yours).toBeUndefined();
    expect(workspace.name).toBe('field-notes');
    expect(workspace.path).toBe(join(root, workspace.id));
    expect(readFileSync(join(workspace.path, 'notes.md'), 'utf8')).toBe('# Notes\n');
    expect(git(workspace.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('master');
    // Its history under whatever Kuraa writes as it opens it.
    expect(git(workspace.path, 'log', '--format=%s').endsWith('Notes\nPlan')).toBe(true);
    expect(git(workspace.path, 'branch', '-r').split('\n').map((b) => b.trim()).sort()).toEqual(['origin/draft', 'origin/master']);
    const listed = (await (await call('/hub/api/workspaces')).json()) as { workspaces: { id: string }[] };
    expect(listed.workspaces.some((w) => w.id === workspace.id)).toBe(true);
    // Its files listed by its own host, as any workspace's.
    const tree = (await (await call(`/w/${workspace.id}/api/tree`)).json()) as { files: { path: string }[] };
    expect(tree.files.map((f) => f.path)).toEqual(expect.arrayContaining(['plan.md', 'notes.md']));

    // Not an address; a repository with nothing in it: said why, and nothing left in the hub's folder.
    const folders = () => readdirSync(root).filter((n) => !n.startsWith('.')).sort();
    const before = folders();
    const bad = await add('my notes');
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: string }).error).toMatch(/is not a git repository’s address/);
    const empty = join(temp('empty'), 'nothing');
    execFileSync('git', ['init', '-q', empty]);
    const none = await add(`file://${empty}`);
    expect(none.status).toBe(400);
    expect(((await none.json()) as { error: string }).error).toMatch(/nothing in it yet/);
    expect(folders()).toEqual(before);
    expect(existsSync(join(root, 'nothing'))).toBe(false);

    // Refused to one still there to be told: not said again from the list. One whose connection was cut meanwhile (1153):
    // said from it, with why, and kept for a start after this one.
    type Said = { gaveUp?: { why: string; added?: true }[] };
    const said = async () => ((await (await call('/hub/api/workspaces')).json()) as Said).gaveUp;
    expect(await said()).toBeUndefined();
    let asked!: () => void;
    const reached = new Promise<void>((r) => (asked = r));
    let answer!: () => void;
    const slow = createServer((_req, res) => {
      answer = () => void res.writeHead(404).end();
      asked();
    });
    await new Promise<void>((r) => slow.listen(0, '127.0.0.1', r));
    try {
      const cut = new AbortController();
      const waiting = call('/hub/api/workspaces/repository', { method: 'POST', body: JSON.stringify({ url: `http://127.0.0.1:${(slow.address() as AddressInfo).port}/ada/gone` }), signal: cut.signal }).catch(() => null);
      await reached;
      cut.abort();
      await waiting;
      // The hub has its connection closed before the repository answers.
      await new Promise((r) => setTimeout(r, 200));
      answer();
      await expect.poll(said, { timeout: 20_000 }).toEqual([{ id: expect.any(String), why: expect.stringMatching(/\S/), added: true }]);
    } finally {
      slow.closeAllConnections();
      slow.close();
    }
    expect(folders()).toEqual(before);
  });
});
