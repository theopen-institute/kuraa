// A copy that is to be a workspace of its own, made on a device that lets past versions of large files go (0756): they
// are fetched back first, for no device of the copy's would have them, and nothing is copied where they can't be (1071),
// unless asked again without them, for the files the refusal named (1074).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { createPerson } from '../src/peers/person.js';
import { letGoFile, letGoListFor, letGoRound, versionSourceFor } from '../src/peers/letGo.js';
import { startHub, type RunningHub } from './kuraa-host.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1);
const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, onlineMs: 300 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const has = (dir: string, oid: string) => {
  try {
    git(dir, 'cat-file', '-e', oid);
    return true;
  } catch {
    return false;
  }
};

let testnet: Testnet;
const dirs: string[] = [];
const running: RunningHub[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const h of running.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function hub(name: string): Promise<RunningHub> {
  const person = await createPerson(name, join(temp('kuraa-whole-person-'), 'person.json'));
  const h = await startHub({ root: temp('kuraa-whole-'), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person, signing: crypto.keyPair() } });
  running.push(h);
  return h;
}

async function asked(h: RunningHub, path: string, body?: object): Promise<{ status: number; body: { error?: string; lacking?: string[]; workspace?: { id: string; path: string }; link?: string } }> {
  const res = await fetch(h.url + path, { ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
  return { status: res.status, body: (await res.json()) as never };
}

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** Ada's workspace and Bo's copy of it, with a chapter whose first version is in the history alone, at both. */
async function written(): Promise<{ a: RunningHub; b: RunningHub; field: { id: string; path: string }; bos: { id: string; path: string }; version: string }> {
  const [a, b] = [await hub('Ada'), await hub('Bo')];
  const field = (await asked(a, '/hub/api/workspaces', { kind: 'new', name: 'Field' })).body.workspace!;
  const { link } = (await asked(a, `/w/${field.id}/api/peers/links`, { hours: 1, once: true })).body;
  const bos = (await asked(b, '/hub/api/workspaces', { kind: 'join', invitation: link })).body.workspace!;
  const host = a.hub.hostOf(field.id)!.host;
  const commit = (text: string, message: string) => {
    writeFileSync(join(field.path, 'chapter.md'), text);
    return host.serial((turn) => host.commitPaths(turn, ['chapter.md'], message));
  };
  await commit('The tide was out. '.repeat(200), 'First');
  const version = git(field.path, 'rev-parse', 'HEAD:chapter.md');
  await commit('Written over.\n', 'Second');
  await until(() => has(bos.path, version) && git(bos.path, 'rev-parse', 'HEAD') === git(field.path, 'rev-parse', 'HEAD'), 30_000, 'Bo’s computer holding the history');
  return { a, b, field, bos, version };
}

/** The chapter's first version let go of on `h`'s device, once the other has shown it holds it. */
async function letGo(h: RunningHub, at: { id: string; path: string }, version: string): Promise<void> {
  const { host } = h.hub.hostOf(at.id)!;
  await until(async () => {
    const copies = versionSourceFor(host.dir);
    return !!copies && (await letGoRound(host.git, copies, { minBytes: 1000, turn: host.serial })).versions === 1;
  }, 30_000, 'the first version let go of');
  expect(has(at.path, version)).toBe(false);
}

const beside = (at: { path: string }) => readdirSync(dirname(at.path)).sort();

describe('a workspace copied on a device that let past versions go', () => {
  it.each(['duplicate', 'fork'])('%s: the copy has them, fetched back first; with no device to fetch them from, refused, nothing copied', async (how) => {
    const { a, b, field, version } = await written();
    const { host } = a.hub.hostOf(field.id)!;
    await letGo(a, field, version);
    // What is sealed in it (0868) goes with a fork, which keeps its spaces, and not with a workspace of its own.
    writeFileSync(join(await host.git.gitDir(), 'kuraa', 'history', 'sealed-copies.json'), '{}');
    const made = await asked(a, `/hub/api/workspaces/${field.id}/${how}`, {});
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const copy = made.body.workspace!;
    expect(has(copy.path, version)).toBe(true);
    const copyGit = await a.hub.hostOf(copy.id)!.host.git.gitDir();
    expect(copyGit).not.toBe(await host.git.gitDir());
    expect([await host.git.gitDir(), copyGit].map((g) => existsSync(join(g, 'kuraa', 'history', 'sealed-copies.json')))).toEqual([true, how === 'fork']);
    expect([existsSync(letGoFile(copyGit)), await letGoListFor(copyGit).size()]).toEqual([false, 0]);

    // Let go of again, and Bo's computer gone.
    await letGo(a, field, version);
    await running.splice(running.indexOf(b), 1)[0]!.close();
    await until(() => versionSourceFor(host.dir) === null, 30_000, 'Bo’s computer gone');
    const before = beside(field);
    const refused = await asked(a, `/hub/api/workspaces/${field.id}/${how}`, {});
    expect([refused.status, refused.body.error, refused.body.lacking]).toEqual([409, 'This device doesn’t keep one past version of large files in Field, and a copy would lack it. Try again while a device that keeps the full history is online.', ['chapter.md']]);
    // Asked without another file's: this one's was not said to be lacking then, so it is refused still.
    expect((await asked(a, `/hub/api/workspaces/${field.id}/${how}`, { without: ['other.md'] })).status).toBe(409);
    expect(beside(field)).toEqual(before);
    expect(await letGoListFor(await host.git.gitDir()).size()).toBe(1);

    // Without it, as it may be nowhere any more: made, and the copy lists it as not here, as the original does.
    const without = await asked(a, `/hub/api/workspaces/${field.id}/${how}`, { without: refused.body.lacking });
    expect(without.status, JSON.stringify(without.body)).toBe(201);
    const less = without.body.workspace!;
    expect(readFileSync(join(less.path, 'chapter.md'), 'utf8')).toBe('Written over.\n');
    expect([has(less.path, version), await letGoListFor(await a.hub.hostOf(less.id)!.host.git.gitDir()).size()]).toEqual([false, 1]);
  }, 120_000);

  it('Open a folder… on a duplicate made by hand: its history copied whole, or refused and the folder left as it was', async () => {
    const { a, b, field, version } = await written();
    const { host } = a.hub.hostOf(field.id)!;
    await letGo(a, field, version);
    const byHand = (name: string) => {
      const to = join(dirname(field.path), name);
      cpSync(field.path, to, { recursive: true });
      // The history is beside the folder (0700), which only points to it.
      expect(statSync(join(to, '.git')).isFile()).toBe(true);
      return to;
    };
    const one = byHand('By hand');
    const opened = await asked(a, '/hub/api/workspaces/open', { path: one, init: false, as: 'own' });
    expect(opened.status, JSON.stringify(opened.body)).toBe(201);
    expect(git(one, 'rev-parse', '--absolute-git-dir')).not.toBe(git(field.path, 'rev-parse', '--absolute-git-dir'));
    expect(has(one, version)).toBe(true);

    await letGo(a, field, version);
    await running.splice(running.indexOf(b), 1)[0]!.close();
    await until(() => versionSourceFor(host.dir) === null, 30_000, 'Bo’s computer gone');
    const two = byHand('By hand too');
    const pointer = readFileSync(join(two, '.git'), 'utf8');
    expect((await asked(a, '/hub/api/workspaces/open', { path: two, init: false, as: 'own' })).status).toBe(409);
    expect(readFileSync(join(two, '.git'), 'utf8')).toBe(pointer);
    expect(existsSync(join(two, 'chapter.md'))).toBe(true);
    const all = await asked(a, '/hub/api/workspaces/open', { path: two, init: false, as: 'own', without: ['chapter.md'] });
    expect(all.status, JSON.stringify(all.body)).toBe(201);
    expect(has(two, version)).toBe(false);
  }, 120_000);

  it.each([['with the others online, them fetched first', true], ['with no one to fetch them from, made all the same', false]] as const)('a claim of ownership: %s', async (_, online) => {
    const { a, b, bos, version } = await written();
    await letGo(b, bos, version);
    const { host } = b.hub.hostOf(bos.id)!;
    if (!online) {
      await running.splice(running.indexOf(a), 1)[0]!.close();
      await until(() => versionSourceFor(host.dir) === null, 30_000, 'Ada’s computer gone');
    }
    const was = (await host.peers!.node.identity.workspace())!.id;
    await host.fork();
    expect((await host.peers!.node.identity.workspace())!.id).not.toBe(was);
    expect([has(bos.path, version), await letGoListFor(await host.git.gitDir()).size()]).toEqual(online ? [true, 0] : [false, 1]);
  }, 120_000);
});
