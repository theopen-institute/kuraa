// What Kuraa keeps in a workspace's git folder sorted (1066; carries/state-sorted.ts): a folder as a version before 0.39
// left it, sorted as it is first opened, and again with nothing to do; cut short on the way; found with one written by
// an older version since; and never under another Kuraa that has it open.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import stateSorted from '../src/carries/state-sorted.js';
import { joinedByLink, workspaceAt, workspaceIdAt } from '../src/base/workspaceFile.js';
import { inState, STATE_FOLDERS } from '../src/base/stateFolder.js';
import { bootedAt } from '../src/processLock.js';
import { makeCopyOurs } from '../src/copiedFolder.js';
import { Identity } from '../src/peers/identity.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { stateDirOf } from '../src/stateDir.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const WS = 'ab'.repeat(16);
const SECRET = 'cd'.repeat(32);
const GENESIS = 'ef'.repeat(32);

/** A workspace's folder as a version before 0.39 left it, made now under a temporary folder. */
function before(): { dir: string; state: string; git: (...args: string[]) => string } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-sorted-'));
  dirs.push(dir);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  const state = join(git('rev-parse', '--absolute-git-dir'), 'kuraa');
  const put = (name: string, text = name) => {
    mkdirSync(join(state, name, '..'), { recursive: true });
    writeFileSync(join(state, name), text);
  };
  put('records.json', '[]');
  put('records.json.damaged-12');
  put('hints.json', '{}');
  put('logs-before/one.json');
  put('device.json');
  put('joined-link', 'a-link');
  put('space-keys.json');
  put('pack-logs/x/1');
  put('sealed.git/HEAD');
  put('fetch-checking-0123.json');
  put('rooms/unsaved.bin');
  put('features/coding/book.json');
  put('outputs/a.json');
  put('text/a.json');
  put('run/scratch/x');
  put('allowed_signers');
  // Read by nothing any more, and one not known.
  for (const left of ['base/0/data', 'base-order.json', 'words.json', 'peer.json', 'bin/git-remote-kuraa', `pack-${'0a'.repeat(6)}.pack`]) put(left);
  put('mine.txt');
  git('config', 'kuraa.workspace', WS);
  git('config', 'kuraa.secret', SECRET);
  git('config', 'kuraa.genesis', GENESIS);
  git('config', 'kuraa.devicename', 'Ada’s iPhone; "the old one"');
  git('config', 'kuraa.folder', dir);
  git('config', 'kuraa.secretbefore', SECRET);
  git('config', '--add', 'kuraa.revokedlinks', 'l1');
  git('config', '--add', 'kuraa.revokedlinks', 'l2');
  git('config', 'gpg.ssh.allowedSignersFile', join(state, 'allowed_signers'));
  git('remote', 'add', 'laptop', `kuraa://${'12'.repeat(32)}`);
  return { dir, state, git };
}

const WHERE = {
  shared: ['hints.json', 'logs-before', 'records.json', 'records.json.damaged-12'],
  device: ['device.json', 'joined-link', 'space-keys.json', 'workspace.json'],
  history: ['allowed_signers', 'fetch-checking', 'pack-logs', 'sealed.git'],
  work: ['features', 'outputs', 'rooms'],
  cache: ['run', 'text'],
};
const found = (state: string) => Object.fromEntries(STATE_FOLDERS.map((f) => [f, readdirSync(join(state, f)).sort()]));

describe('what Kuraa keeps in a workspace’s git folder (1066)', () => {
  it('is sorted as it is first opened, the workspace’s id and secret out of git’s config; what nothing reads goes, what is not known stays; twice, nothing done', async () => {
    const { dir, state, git } = before();
    const repo = repositoryAt(dir);
    // Read as it is, before anything opens it.
    expect(await workspaceAt(repo)).toEqual({ id: WS, secret: SECRET });
    expect(await joinedByLink(repo)).toBe(true);
    const said: string[] = [];
    expect(await stateDirOf(repo, (m) => said.push(m))).toBe(state);
    expect(said).toEqual([expect.stringMatching(/^carried \(1066, state-sorted\)/)]);
    expect(found(state)).toEqual(WHERE);
    expect(readdirSync(state).sort()).toEqual(['cache', 'device', 'history', 'mine.txt', 'shared', 'work']);
    expect(readFileSync(inState(state, 'rooms', 'unsaved.bin'), 'utf8')).toBe('rooms/unsaved.bin');
    expect(readFileSync(inState(state, 'fetch-checking', '0123.json'), 'utf8')).toBe('fetch-checking-0123.json');
    // What the workspace is: all of it, for this user alone, and none of it in the config, whose other lines stay.
    const file = inState(state, 'workspace.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ workspace: WS, secret: SECRET, genesis: GENESIS, deviceName: 'Ada’s iPhone; "the old one"', revokedLinks: ['l1', 'l2'] });
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(git('config', '--get-regexp', '^kuraa\\.').split('\n')).toEqual([`kuraa.folder ${dir}`]);
    expect(git('config', 'gpg.ssh.allowedSignersFile')).toBe(inState(state, 'allowed_signers'));
    const id = new Identity(repo, state);
    expect(await id.workspace()).toEqual({ id: WS, secret: SECRET, forkedFrom: null });
    expect(await id.pin()).toBe(GENESIS);
    expect((await id.revokedLinks()).sort()).toEqual(['l1', 'l2']);
    expect(await workspaceIdAt(repo)).toBe(WS);
    expect(await joinedByLink(repo)).toBe(true);
    // Again: nothing to do, and nothing done.
    expect(await stateSorted.needed({ git: repo, log: () => undefined })).toBe(false);
    await stateSorted.carry({ git: repo, log: () => undefined });
    expect(found(state)).toEqual(WHERE);
    expect(await id.workspace()).toEqual({ id: WS, secret: SECRET, forkedFrom: null });
  });

  it('stopped on the way, is gone on with; what was written in the new place since stays, and an older version’s beside it', async () => {
    const { dir, state, git } = before();
    const repo = repositoryAt(dir);
    await stateDirOf(repo);
    // As a stop left it: a file not moved yet, a folder half moved, and the settings still in the config, an old secret among them.
    writeFileSync(join(state, 'links.json'), '[]');
    mkdirSync(join(state, 'rooms'));
    writeFileSync(join(state, 'rooms', 'other.bin'), 'other');
    writeFileSync(join(state, 'records.json'), 'older');
    git('config', 'kuraa.secret', 'ff'.repeat(32));
    await stateDirOf(repo);
    expect(readdirSync(inState(state, 'rooms')).sort()).toEqual(['other.bin', 'unsaved.bin']);
    expect(existsSync(inState(state, 'links.json'))).toBe(true);
    expect(readFileSync(inState(state, 'records.json'), 'utf8')).toBe('[]');
    const beside = readdirSync(join(state, 'shared')).find((n) => n.startsWith('records.json.from-before-'))!;
    expect(readFileSync(join(state, 'shared', beside), 'utf8')).toBe('older');
    expect(await workspaceAt(repo)).toEqual({ id: WS, secret: SECRET });
    expect(await stateSorted.needed({ git: repo, log: () => undefined })).toBe(false);
  });

  it('two at once come to the same', async () => {
    const { dir, state } = before();
    await Promise.all([stateDirOf(repositoryAt(dir)), stateDirOf(repositoryAt(dir))]);
    expect(found(state)).toEqual(WHERE);
    expect(await workspaceAt(repositoryAt(dir))).toEqual({ id: WS, secret: SECRET });
  });

  it('is left as it is where another Kuraa has the workspace open, and nothing is made in a repository that is no workspace', async () => {
    const { dir, state } = before();
    writeFileSync(join(state, 'host.lock'), `${process.ppid} ${bootedAt()}\n`);
    await expect(stateDirOf(repositoryAt(dir))).rejects.toThrow(/open in an older Kuraa on this computer \(process \d+\)/);
    expect(readdirSync(state)).toContain('records.json');
    expect(await workspaceIdAt(repositoryAt(dir))).toBe(WS);
    const plain = mkdtempSync(join(tmpdir(), 'kuraa-plain-'));
    dirs.push(plain);
    execFileSync('git', ['init', '-q'], { cwd: plain });
    await stateDirOf(repositoryAt(plain));
    expect(existsSync(join(plain, '.git', 'kuraa'))).toBe(false);
    expect(await workspaceIdAt(repositoryAt(plain))).toBeNull();
  }, 20_000);

  it('a copy made this computer’s keeps nothing of the device’s but the keys its history opens with; a new file there is let go of with no list to add it to', async () => {
    const anew = before();
    await stateDirOf(repositoryAt(anew.dir));
    writeFileSync(join(anew.state, 'device', 'of-a-later-version.json'), '{}');
    await makeCopyOurs(anew.dir, 'device');
    expect(readdirSync(join(anew.state, 'device')).sort()).toEqual(['space-keys.json', 'workspace.json']);
    expect(await workspaceAt(repositoryAt(anew.dir))).toEqual({ id: WS, secret: SECRET });
    expect(JSON.parse(readFileSync(inState(anew.state, 'workspace.json'), 'utf8'))).not.toHaveProperty('deviceName');
    expect(existsSync(inState(anew.state, 'records.json'))).toBe(true);

    const own = before();
    await makeCopyOurs(own.dir, 'own');
    expect(readdirSync(join(own.state, 'device'))).toEqual(['space-keys.json']);
    expect(existsSync(join(own.state, 'shared'))).toBe(false);
    expect(existsSync(inState(own.state, 'allowed_signers'))).toBe(true);
    expect(existsSync(inState(own.state, 'rooms', 'unsaved.bin'))).toBe(true);
    expect(await workspaceAt(repositoryAt(own.dir))).toEqual({ id: null, secret: null });
    expect(own.git('remote')).toBe('');
  });
});
