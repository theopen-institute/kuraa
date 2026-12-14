// Past versions let go of and fetched back over the peer network (0745): a member's device lets go of a version once
// the workspace's server, its whole copy, has proved it holds it; a read of it fetches it back from the server; and
// the device keeps syncing by its own packs. On a local DHT, as servers-network.test.ts.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { createPerson } from '../src/peers/person.js';
import { joinWorkspace, startHost, type RunningHost } from './kuraa-host.js';
import { letGoFile, letGoListFor, letGoRound, versionSourceFor } from '../src/letGo.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

let testnet: Testnet;
const dirs: string[] = [];
const hosts: RunningHost[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const h of hosts.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-past-${name}-`));
  dirs.push(d);
  return d;
};

const api = (h: RunningHost, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

const read = (dir: string, path: string) => {
  try {
    return readFileSync(join(dir, path), 'utf8');
  } catch {
    return null;
  }
};

const here = (dir: string, oid: string) => {
  try {
    git(dir, 'cat-file', '-e', oid);
    return true;
  } catch {
    return false;
  }
};

async function start(dir: string, who: Awaited<ReturnType<typeof createPerson>> | null, signing: { publicKey: Buffer; secretKey: Buffer }): Promise<RunningHost> {
  const h = await startHost({ dir, timings: FAST, invites: {}, peers: { bootstrap: testnet.bootstrap as never, signing, person: who } });
  hosts.push(h);
  return h;
}

describe('past versions let go of, with a server as the whole copy (0745)', () => {
  it('lets a version go once the server proves it holds it, fetches it back from the server when read, and syncs on', async () => {
    const ada = await createPerson('Ada', join(tmp('person'), 'person.json'));
    const dirA = tmp('ada');
    git(dirA, 'init', '-q', '-b', 'main');
    git(dirA, 'config', 'user.name', 'Ada');
    git(dirA, 'config', 'user.email', 'ada@example.org');
    writeFileSync(join(dirA, 'notes.md'), '# Notes\n');
    git(dirA, 'add', '-A');
    git(dirA, 'commit', '-q', '-m', 'Initial');
    const a = await start(dirA, ada, crypto.keyPair());
    const serverKey = crypto.keyPair();
    const dirS = join(tmp('srv'), 'notes');
    await joinWorkspace({ dir: dirS, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), name: 'srv', person: null, signing: serverKey, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 });
    const s = await start(dirS, null, serverKey);
    const sk = serverKey.publicKey.toString('hex');
    await until(async () => (await a.host.peers!.people()).servers.some((x) => x.key === sk), 20_000, 'the server in Ada’s policy');

    // A long chapter made and taken away again: its one version now only in the history.
    const chapter = `# Chapter\n\n${'The tide was out, and the boats lay on their sides. '.repeat(60)}\n`;
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'chapter.md', content: chapter }) })).status).toBe(201);
    const made = git(dirA, 'log', '-1', '--format=%H', '--', 'chapter.md');
    const version = git(dirA, 'rev-parse', `${made}:chapter.md`);
    expect((await api(a, '/api/files?path=chapter.md', { method: 'DELETE' })).ok).toBe(true);
    await until(() => !existsSync(join(dirA, 'chapter.md')) && git(dirA, 'status', '--porcelain') === '', 20_000, 'the chapter gone, committed');
    // The server has it all.
    await until(() => here(dirS, version) && git(dirS, 'rev-parse', 'HEAD') === git(dirA, 'rev-parse', 'HEAD'), 30_000, 'the server holding Ada’s history');

    // A round of letting go, through the server as the whole copy: asked by a challenge, proved, let go of.
    const copies = versionSourceFor(dirA);
    expect(copies).not.toBeNull();
    expect(await letGoRound(a.host.git, copies!, { minBytes: 1000 })).toEqual({ versions: 1, bytes: chapter.length });
    expect(here(dirA, version)).toBe(false);
    const gitDir = await a.host.git.gitDir();
    expect(await letGoListFor(gitDir).get(version)).toMatchObject({ space: '', commit: made, path: 'chapter.md' });

    // Read as the history reads it: fetched back from the server first, checked against its id, kept.
    expect((await a.host.git.fileAt(made, 'chapter.md'))?.toString()).toBe(chapter);
    expect(here(dirA, version)).toBe(true);
    expect(existsSync(letGoFile(gitDir))).toBe(false);

    // Let go of again, and Ada works on: her device syncs with the server by its own packs.
    expect((await letGoRound(a.host.git, copies!, { minBytes: 1000 })).versions).toBe(1);
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'later.md', content: '# Later\n' }) })).status).toBe(201);
    await until(() => read(dirS, 'later.md') === '# Later\n', 30_000, 'Ada’s later file on the server');
    expect(here(dirA, version)).toBe(false);
    void s;
  });
});
