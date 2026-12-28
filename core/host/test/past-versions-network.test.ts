// Past versions let go of and fetched back over the peer network (0756): a member's device lets go of a version once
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
import { audit, fetchBack, KEPT_OPENED_MS, letGoFile, letGoListFor, letGoRound, openedListFor, versionSourceFor } from '../src/peers/letGo.js';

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
  // Taken off the lists before anything is waited for, and closed together: a close that outlasts the hook's limit must
  // not remove the next try's folders (as sessions.test's did), nor hold up the other hosts' closing.
  const hs = hosts.splice(0);
  const ds = dirs.splice(0);
  await Promise.all(hs.map((h) => h.close().catch(() => undefined)));
  for (const d of ds) rmSync(d, { recursive: true, force: true });
});

/**
 * A log carried whole: the carrier holds every block its own device holds. Not as many blocks: a device clears the packs
 * between its last two snapshots (0073, *Decided* 11), a carrier only what is below the older, so one that fetched them
 * before they were cleared holds more, and as many may be a different many.
 */
function holdsAllOf(mine: { length: number; held: number[] } | null, carried: { length: number; held: number[] } | null): boolean {
  if (!mine || !carried || carried.length !== mine.length) return false;
  const there = new Set(carried.held);
  return mine.held.every((i) => there.has(i));
}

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

async function start(dir: string, who: Awaited<ReturnType<typeof createPerson>> | null, signing: { publicKey: Buffer; secretKey: Buffer }, net: { spacesSealedOnly?: boolean; packLogs?: boolean; unsealed?: boolean } = {}): Promise<RunningHost> {
  // PEER_LOG=1: what each device does, said by the last letters of its folder.
  const shown = process.env.PEER_LOG ? (m: string) => console.log(`[${dir.slice(-12)}] ${m}`) : undefined;
  const h = await startHost({ dir, timings: FAST, invites: {}, peers: { bootstrap: testnet.bootstrap as never, signing, person: who, ...net }, ...(shown ? { log: shown } : {}) });
  hosts.push(h);
  return h;
}

describe('past versions let go of, with a server as the whole copy (0756)', () => {
  it('lets a version go once the server proves it holds it, fetches it back from the server when read, and syncs on', async () => {
    const ada = await createPerson('Ada', join(tmp('person'), 'person.json'));
    const dirA = tmp('ada');
    git(dirA, 'init', '-q', '-b', 'main');
    git(dirA, 'config', 'user.name', 'Ada');
    git(dirA, 'config', 'user.email', 'ada@example.org');
    writeFileSync(join(dirA, 'notes.md'), '# Notes\n');
    git(dirA, 'add', '-A');
    git(dirA, 'commit', '-q', '-m', 'Initial');
    // Founded unsealed (0778): a server that reads, as the unsealed way has it.
    const a = await start(dirA, ada, crypto.keyPair(), { unsealed: true });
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
    // A round lets go of nothing while a ref of Ada's still has the chapter in its tree, or the server has not answered
    // (once on CI: none let go of, the server's HEAD already hers): rounds, as the host makes them now and then, until one
    // lets it go; one that does not says which refs still hold it.
    const holders = () => git(dirA, 'for-each-ref', '--format=%(refname) %(objecttype)').split('\n').filter((l) => l.endsWith(' commit')).map((l) => l.split(' ')[0]!).filter((r) => git(dirA, 'ls-tree', '-r', r).includes(version));
    let round = { versions: 0, bytes: 0 };
    await until(async () => (round = await letGoRound(a.host.git, copies!, { minBytes: 1000 })).versions > 0, 20_000, 'a round letting the chapter go').catch((e: Error) => {
      throw new Error(`${e.message}; refs holding it: ${holders().join(', ') || 'none'}`);
    });
    expect(round).toEqual({ versions: 1, bytes: chapter.length });
    expect(here(dirA, version)).toBe(false);
    const gitDir = await a.host.git.gitDir();
    expect(await letGoListFor(gitDir).get(version)).toMatchObject({ space: '', commit: made, path: 'chapter.md' });

    // Read as the history reads it: fetched back from the server first, checked against its id, kept.
    expect((await a.host.git.fileAt(made, 'chapter.md'))?.toString()).toBe(chapter);
    expect(here(dirA, version)).toBe(true);
    expect(existsSync(letGoFile(gitDir))).toBe(false);

    // Kept as opened (a cache) for 30 days; not opened again since, let go of again, and Ada works on: her device syncs
    // with the server by its own packs.
    expect((await letGoRound(a.host.git, copies!, { minBytes: 1000 })).versions).toBe(0);
    expect((await letGoRound(a.host.git, copies!, { minBytes: 1000, now: Date.now() + KEPT_OPENED_MS })).versions).toBe(1);
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'later.md', content: '# Later\n' }) })).status).toBe(201);
    await until(() => read(dirS, 'later.md') === '# Later\n', 30_000, 'Ada’s later file on the server');
    expect(here(dirA, version)).toBe(false);
    void s;
  });
});

describe('past versions let go of in a sealed workspace, its server a carrier (0756, step 8)', () => {
  it('lets a version of a space go once the server proves it holds the blocks of Ada’s log that hold it, and reads it from them', async () => {
    // By pack logs, as devices wrote them until 0868's step 7.
    const byLogs = { packLogs: true };
    const ada = await createPerson('Ada', join(tmp('person'), 'person.json'));
    const dirA = tmp('ada');
    git(dirA, 'init', '-q', '-b', 'main');
    git(dirA, 'config', 'user.name', 'Ada');
    git(dirA, 'config', 'user.email', 'ada@example.org');
    writeFileSync(join(dirA, 'notes.md'), '# Notes\n');
    git(dirA, 'add', '-A');
    git(dirA, 'commit', '-q', '-m', 'Initial');
    const a = await start(dirA, ada, crypto.keyPair(), byLogs);
    const serverKey = crypto.keyPair();
    const dirS = join(tmp('srv'), 'notes');
    await joinWorkspace({ dir: dirS, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), name: 'srv', person: null, signing: serverKey, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 });
    const s = await start(dirS, null, serverKey, byLogs);
    const sk = serverKey.publicKey.toString('hex');
    await until(async () => (await a.host.peers!.people()).servers.some((x) => x.key === sk), 20_000, 'the server in Ada’s policy');
    await a.host.peers!.seal();

    // A photo for Ada alone: a space of its own, which her device seals in a log of its own and the server carries.
    const me = (await a.host.peers!.node.me())!.id;
    writeFileSync(join(dirA, 'photo.bin'), 'to come');
    await a.host.serial((turn) => a.host.commitPaths(turn, ['photo.bin'], 'Photo to come'));
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'photo.bin', audience: [me] }) })).status).toBe(200);
    const spaceRef = () => git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    await until(() => /^refs\/spaces\/[0-9a-f]{32}\/heads\/main$/.test(spaceRef()), 20_000, 'the photo’s space');
    const space = /^refs\/spaces\/([0-9a-f]{32})\//.exec(spaceRef())![1]!;
    // Two takes of 1.5 MiB that do not pack smaller: the first now only in the history.
    const take = (n: number) => Buffer.from(Array.from({ length: 1536 * 1024 }, (_, i) => ((i * 2654435761 + n * 40503) >>> 24) ^ ((i >> 3) & 0xff) ^ n));
    const first = take(1);
    writeFileSync(join(dirA, 'photo.bin'), first);
    await a.host.serial((turn) => a.host.commitPaths(turn, ['photo.bin'], 'First take'));
    const made = git(dirA, 'rev-parse', `refs/spaces/${space}/heads/main`);
    const version = git(dirA, 'rev-parse', `${made}:photo.bin`);
    writeFileSync(join(dirA, 'photo.bin'), take(2));
    await a.host.serial((turn) => a.host.commitPaths(turn, ['photo.bin'], 'Second take'));
    type Logs = { mine: Record<string, { binding: { core: string }; refs: Record<string, string>; large?: Record<string, unknown> }> };
    const logs = (): Logs => {
      const file = join(git(dirA, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs.json');
      return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Logs) : { mine: {} };
    };
    await until(() => logs().mine[space]?.refs.main === git(dirA, 'rev-parse', `refs/spaces/${space}/heads/main`), 30_000, 'both takes in Ada’s log');
    expect(logs().mine[space]!.large?.[version]).toBeDefined();
    const core = logs().mine[space]!.binding.core;
    await until(async () => {
      return holdsAllOf(await a.host.peers!.node.sealedPacks.held(core), await s.host.peers!.node.sealedPacks.carriedHeld(core));
    }, 30_000, 'Ada’s log carried whole by the server');
    expect(here(dirS, version)).toBe(false);

    // A round: the server, no whole copy, proves the blocks that hold the first take; Ada's device lets it go.
    const copies = versionSourceFor(dirA);
    expect(copies).not.toBeNull();
    expect(await letGoRound(a.host.git, copies!)).toEqual({ versions: 1, bytes: first.length });
    expect(here(dirA, version)).toBe(false);
    const item = await letGoListFor(await a.host.git.gitDir()).get(version);
    expect(item).toMatchObject({ space, commit: made, path: 'photo.bin', sealed: { log: core } });

    // Her device keeps none of her log's blocks the server proves it holds: cleared here, carried there.
    // (What it held before: not every block of the log where the log has taken a second snapshot by now, which lets
    // go of the blocks between the two; counted by the log's length, the blocks never came "back" one run in four.)
    const had = (await a.host.peers!.node.sealedPacks.held(core))!.held;
    expect(await copies!.lend!()).toBeGreaterThan(2);
    const kept = (await a.host.peers!.node.sealedPacks.held(core))!;
    expect(kept.held).toEqual([]);
    expect((await s.host.peers!.node.sealedPacks.carriedHeld(core))!.held.length).toBe(kept.length);

    // The blocks lent asked again now and then, by challenges kept as they were cleared: the server holds them.
    expect(await copies!.auditLent!()).toEqual({ asked: 2, wrong: 0, unanswered: 0 });

    // Read as the history reads it: from the blocks of her log the server holds, opened here, checked against its id.
    expect((await a.host.git.fileAt(made, 'photo.bin'))?.equals(first)).toBe(true);
    expect(here(dirA, version)).toBe(true);

    // She keeps past versions again: what was let go of comes back, and her log's blocks with it.
    expect(await fetchBack(a.host.git, copies!)).toEqual({ back: 0, lacking: 0 });
    expect(existsSync(letGoFile(await a.host.git.gitDir()))).toBe(false);
    expect(await copies!.lend!()).toBeGreaterThan(2);
    // Each block back here once it has come. A round fetches them back in order and stops at the first that does not come
    // (fetchLentBack), the rest left for the next round: as the host lends now and then, rounds until all are here (two of
    // seven, once, and on CI none more in 60 s, as nothing asked for them again).
    await until(async () => {
      await copies!.lend!();
      return (await a.host.peers!.node.sealedPacks.held(core))!.held.length >= had.length;
    }, 30_000, 'her log’s blocks back');
  }, 150_000);
});

/** Ada's workspace, begun on her computer, and Bo's computer in it (no server): each of full history (0073 step 6). */
async function adaAndBo(logs: { packLogs?: boolean } = {}) {
  const ada = await createPerson('Ada', join(tmp('person'), 'person.json'));
  const dirA = tmp('ada');
  git(dirA, 'init', '-q', '-b', 'main');
  git(dirA, 'config', 'user.name', 'Ada');
  git(dirA, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dirA, 'notes.md'), '# Notes\n');
  git(dirA, 'add', '-A');
  git(dirA, 'commit', '-q', '-m', 'Initial');
  const a = await start(dirA, ada, crypto.keyPair(), logs);
  const bo = await createPerson('Bo', join(tmp('person'), 'person.json'));
  const boKey = crypto.keyPair();
  const dirB = join(tmp('bo'), 'notes');
  await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'bee', person: bo, signing: boKey, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 });
  const b = await start(dirB, bo, boKey, logs);
  await until(async () => (await a.host.peers!.people()).people.length === 2, 20_000, 'Bo in, on Ada’s device');
  return { a, b, dirA, dirB };
}

describe('a member’s computer of full history as the whole copy (0756, 0073 step 6)', () => {
  it('with no server, lets a version go once Bo’s computer proves it holds it, and fetches it back from his', async () => {
    const { a, b, dirA, dirB } = await adaAndBo();
    // Each says it keeps the whole history (`keep`): Ada's Health knows of her device and of Bo's (*Whole copies* 9).
    type Whole = { wholeCopies: { devices: number; relying: number; known: { here: boolean; server: boolean; said: number | null }[] } | null };
    const whole = async () => ((await (await api(a, '/api/health')).json()) as Whole).wholeCopies;
    await until(async () => (await whole())?.known.length === 2, 20_000, 'Bo’s computer saying it keeps the whole history');
    expect(await whole()).toMatchObject({ devices: 2, relying: 0, known: [{ here: true, server: false, said: null }, { here: false, server: false, said: expect.any(Number) }] });
    const chapter = `# Chapter\n\n${'The tide was out, and the boats lay on their sides. '.repeat(60)}\n`;
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'chapter.md', content: chapter }) })).status).toBe(201);
    const made = git(dirA, 'log', '-1', '--format=%H', '--', 'chapter.md');
    const version = git(dirA, 'rev-parse', `${made}:chapter.md`);
    expect((await api(a, '/api/files?path=chapter.md', { method: 'DELETE' })).ok).toBe(true);
    await until(() => !existsSync(join(dirA, 'chapter.md')) && git(dirA, 'status', '--porcelain') === '', 20_000, 'the chapter gone, committed');
    await until(() => here(dirB, version) && git(dirB, 'rev-parse', 'HEAD') === git(dirA, 'rev-parse', 'HEAD'), 30_000, 'Bo’s computer holding Ada’s history');

    const copies = versionSourceFor(dirA);
    expect(copies).not.toBeNull();
    expect(await letGoRound(a.host.git, copies!, { minBytes: 1000 })).toEqual({ versions: 1, bytes: chapter.length });
    expect(here(dirA, version)).toBe(false);
    // Ada's device says it let a version go (`letGo`, 0773): her Health counts it at once, Bo's device once she says it
    // (his Health is the owner's and admins', so asked of his device).
    expect((await whole())?.relying).toBe(1);
    await until(async () => (await b.host.peers!.node.wholeCopies()).relying === 1, 20_000, 'Ada’s device saying it let a version go');
    expect((await a.host.git.fileAt(made, 'chapter.md'))?.toString()).toBe(chapter);
    expect(here(dirA, version)).toBe(true);
  }, 120_000);

  it('in a sealed workspace with no server, lets a version of Ada’s own space go once Bo’s computer, which carries her log, proves its blocks', async () => {
    const { a, b, dirA } = await adaAndBo({ packLogs: true });
    await a.host.peers!.seal();
    await until(async () => !!(await b.host.peers!.people()).sealed, 20_000, 'the workspace sealed, on Bo’s device');
    const me = (await a.host.peers!.node.me())!.id;
    writeFileSync(join(dirA, 'photo.bin'), 'to come');
    await a.host.serial((turn) => a.host.commitPaths(turn, ['photo.bin'], 'Photo to come'));
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'photo.bin', audience: [me] }) })).status).toBe(200);
    const spaceRef = () => git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    await until(() => /^refs\/spaces\/[0-9a-f]{32}\/heads\/main$/.test(spaceRef()), 20_000, 'the photo’s space');
    const space = /^refs\/spaces\/([0-9a-f]{32})\//.exec(spaceRef())![1]!;
    const take = (n: number) => Buffer.from(Array.from({ length: 1536 * 1024 }, (_, i) => ((i * 2654435761 + n * 40503) >>> 24) ^ ((i >> 3) & 0xff) ^ n));
    const first = take(1);
    writeFileSync(join(dirA, 'photo.bin'), first);
    await a.host.serial((turn) => a.host.commitPaths(turn, ['photo.bin'], 'First take'));
    const made = git(dirA, 'rev-parse', `refs/spaces/${space}/heads/main`);
    const version = git(dirA, 'rev-parse', `${made}:photo.bin`);
    writeFileSync(join(dirA, 'photo.bin'), take(2));
    await a.host.serial((turn) => a.host.commitPaths(turn, ['photo.bin'], 'Second take'));
    type Logs = { mine: Record<string, { binding: { core: string }; refs: Record<string, string> }> };
    const logs = (): Logs => {
      const file = join(git(dirA, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs.json');
      return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Logs) : { mine: {} };
    };
    await until(() => logs().mine[space]?.refs.main === git(dirA, 'rev-parse', `refs/spaces/${space}/heads/main`), 30_000, 'both takes in Ada’s log');
    const core = logs().mine[space]!.binding.core;
    await until(async () => {
      return holdsAllOf(await a.host.peers!.node.sealedPacks.held(core), await b.host.peers!.node.sealedPacks.carriedHeld(core));
    }, 60_000, 'Ada’s log carried whole by Bo’s computer');

    const copies = versionSourceFor(dirA);
    expect(copies).not.toBeNull();
    expect(await letGoRound(a.host.git, copies!)).toEqual({ versions: 1, bytes: first.length });
    expect(await letGoListFor(await a.host.git.gitDir()).get(version)).toMatchObject({ space, sealed: { log: core } });
    expect(await copies!.lend!()).toBeGreaterThan(2);
    expect((await a.host.peers!.node.sealedPacks.held(core))!.held).toEqual([]);
    expect((await a.host.git.fileAt(made, 'photo.bin'))?.equals(first)).toBe(true);
  }, 150_000);
});

describe('past versions held only in another reader’s log (0756)', () => {
  it('lets a version Ada made before Bo read her space go from his device once the server proves the blocks of her log that hold it, follows it into her next snapshot, and reads it back', async () => {
    // Spaces passed on in sealed logs alone: Bo's device has the photo's from Ada's log, and its first pack builds on
    // hers (0757), so what she made before is held in her log alone.
    const sealedOnly = { spacesSealedOnly: true, packLogs: true };
    const ada = await createPerson('Ada', join(tmp('person'), 'person.json'));
    const dirA = tmp('ada');
    git(dirA, 'init', '-q', '-b', 'main');
    git(dirA, 'config', 'user.name', 'Ada');
    git(dirA, 'config', 'user.email', 'ada@example.org');
    writeFileSync(join(dirA, 'notes.md'), '# Notes\n');
    git(dirA, 'add', '-A');
    git(dirA, 'commit', '-q', '-m', 'Initial');
    const a = await start(dirA, ada, crypto.keyPair(), sealedOnly);
    const serverKey = crypto.keyPair();
    const dirS = join(tmp('srv'), 'notes');
    await joinWorkspace({ dir: dirS, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' }), name: 'srv', person: null, signing: serverKey, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 });
    const s = await start(dirS, null, serverKey, sealedOnly);
    const sk = serverKey.publicKey.toString('hex');
    await until(async () => (await a.host.peers!.people()).servers.some((x) => x.key === sk), 20_000, 'the server in Ada’s policy');
    await a.host.peers!.seal();
    // Bo in, then away while Ada works.
    const bo = await createPerson('Bo', join(tmp('person'), 'person.json'));
    const boKey = crypto.keyPair();
    const dirB = join(tmp('bo'), 'notes');
    await joinWorkspace({ dir: dirB, invitation: await a.host.peers!.inviteLink({ hours: 24, once: true }), name: 'bee', person: bo, signing: boKey, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 });
    let b = await start(dirB, bo, boKey, sealedOnly);
    await until(async () => (await a.host.peers!.people()).people.length === 2, 20_000, 'Bo in, on Ada’s device');
    await until(async () => (await b.host.peers!.node.identity.policy()).sealed, 30_000, 'the workspace sealed on Bo’s device');
    const adaId = (await a.host.peers!.node.me())!.id;
    const boId = (await b.host.peers!.node.me())!.id;
    await b.close();

    // A photo for the two of them, in takes that do not pack smaller: its first of 2.5 MiB, Ada's log's first snapshot;
    // three more, the third a snapshot again, which Bo reads from.
    const take = (n: number, kib = 1600) => Buffer.from(Array.from({ length: kib * 1024 }, (_, i) => ((i * 2654435761 + n * 40503) >>> 24) ^ ((i >> 3) & 0xff) ^ n));
    writeFileSync(join(dirA, 'photo.bin'), take(0, 2560));
    await a.host.serial((turn) => a.host.commitPaths(turn, ['photo.bin'], 'Cover'));
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'photo.bin', audience: [adaId, boId] }) })).status).toBe(200);
    const spaceRef = () => git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    await until(() => /^refs\/spaces\/[0-9a-f]{32}\/heads\/main$/.test(spaceRef()), 20_000, 'the photo’s space');
    const space = /^refs\/spaces\/([0-9a-f]{32})\//.exec(spaceRef())![1]!;
    const tip = (dir: string) => git(dir, 'for-each-ref', '--format=%(objectname)', `refs/spaces/${space}/heads/main`);
    type Log = { binding: { core: string }; refs: Record<string, string>; snapshots?: { at: number }[] };
    type Logs = { mine: Record<string, Log>; theirs: Record<string, { taken: number }> };
    const logsOf = (dir: string): Logs => {
      const file = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs.json');
      return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Logs) : { mine: {}, theirs: {} };
    };
    const adaWrites = async (content: Buffer | string, what: string) => {
      const before = tip(dirA);
      writeFileSync(join(dirA, 'photo.bin'), content);
      await a.host.serial((turn) => a.host.commitPaths(turn, ['photo.bin'], what));
      await until(() => tip(dirA) !== before && logsOf(dirA).mine[space]?.refs.main === tip(dirA), 30_000, `${what} in Ada’s log`);
    };
    await until(() => !!logsOf(dirA).mine[space]?.snapshots?.length, 30_000, 'Ada’s first snapshot of the space');
    await adaWrites(take(1), 'Take 1');
    const made = tip(dirA);
    const version = git(dirA, 'rev-parse', `${made}:photo.bin`);
    await adaWrites(take(2), 'Take 2');
    await adaWrites(take(3), 'Take 3');
    const adaLog = () => logsOf(dirA).mine[space]!;
    const adaCore = adaLog().binding.core;
    expect(adaLog().snapshots).toHaveLength(2);
    const first = adaLog().snapshots!.at(-1)!.at;
    const carriedWhole = () => until(async () => {
      const hers = await a.host.peers!.node.sealedPacks.held(adaCore);
      const carried = await s.host.peers!.node.sealedPacks.carriedHeld(adaCore);
      return !!hers && !!carried && carried.length === hers.length;
    }, 30_000, 'Ada’s log carried by the server');
    await carriedWhole();

    // Bo back: the space from her latest snapshot, his own log building on it, holding none of her takes.
    b = await start(dirB, bo, boKey, sealedOnly);
    await until(() => !!tip(dirB) && tip(dirB) === tip(dirA), 45_000, 'the space on Bo’s device from Ada’s log');
    await until(() => logsOf(dirB).mine[space]?.refs.main === tip(dirB), 30_000, 'Bo’s first pack of the space');

    // His round: the first take, held in her snapshot, proved by the server, let go of on his device.
    const copies = versionSourceFor(dirB);
    expect(copies).not.toBeNull();
    await letGoRound(b.host.git, copies!);
    expect(here(dirB, version)).toBe(false);
    const list = letGoListFor(await b.host.git.gitDir());
    expect(await list.get(version)).toMatchObject({ space, commit: made, path: 'photo.bin', sealed: { log: adaCore, at: first } });

    // His device keeps none of the blocks of her log the server proves it holds, as of its own.
    expect(await copies!.lend!()).toBeGreaterThan(0);
    expect((await b.host.peers!.node.sealedPacks.held(adaCore))!.held).toEqual([]);
    expect(await copies!.auditLent!()).toMatchObject({ wrong: 0, unanswered: 0 });

    // Her log takes another snapshot (a large take, then a small change): the take is followed to where the new one
    // holds it, before the older place goes; the server answers for it there, and it is read back from there.
    await adaWrites(take(4, 8192), 'Take 4');
    await adaWrites('Done.\n', 'Done');
    await until(() => adaLog().snapshots!.at(-1)!.at > first, 30_000, 'a new snapshot of Ada’s log');
    const next = adaLog().snapshots!.at(-1)!.at;
    await until(async () => (await list.get(version))?.sealed?.at === next, 45_000, 'the take followed into Ada’s new snapshot');
    // And the space on Bo's device where hers is (Done): followed as her snapshot is read, before its branch is set. Until
    // then Take 4 is on a branch here, kept by his round below, and his snapshot, holding it, cannot leave out what it
    // carries in its stead (the cover, packed as a change of another).
    await until(() => tip(dirB) === tip(dirA), 45_000, 'Ada’s last change on Bo’s device');
    expect((await list.get(version))!.challenges).toHaveLength(4);
    await carriedWhole();
    expect(await audit(b.host.git, copies!)).toBe(true);
    expect((await b.host.git.fileAt(made, 'photo.bin'))?.equals(take(1))).toBe(true);

    // Let go of again (0769: those opened let go of at once), held in her newest snapshot.
    await openedListFor(await b.host.git.gitDir()).clear();
    await letGoRound(b.host.git, copies!);
    expect(here(dirB, version)).toBe(false);
    expect(await list.get(version)).toMatchObject({ sealed: { log: adaCore, at: next } });

    // Bo's own log comes to a snapshot (a take as large as what his first pack built on, then a small change): it
    // leaves the take out, naming where her snapshot holds it, which leaves nothing out (0769); the packs before it
    // are cleared, and the take is still read back from her log.
    const boWrites = async (content: Buffer | string, what: string) => {
      const before = tip(dirB);
      writeFileSync(join(dirB, 'photo.bin'), content);
      await b.host.serial((turn) => b.host.commitPaths(turn, ['photo.bin'], what));
      await until(() => tip(dirB) !== before && logsOf(dirB).mine[space]?.refs.main === tip(dirB), 45_000, `${what} in Bo’s log`);
    };
    type BoLog = Log & { base?: number; snapshots?: { at: number; leaves?: true }[] };
    const boLog = () => logsOf(dirB).mine[space] as BoLog;
    const boCore = boLog().binding.core;
    expect(boLog().snapshots ?? []).toEqual([]);
    await boWrites(take(5, Math.ceil((boLog().base ?? 0) / 1024) + 64), 'Bo’s take');
    await boWrites('Bo’s.\n', 'Bo’s note');
    await until(() => !!boLog().snapshots?.length, 45_000, 'a snapshot of Bo’s log');
    expect(boLog().snapshots!.at(-1)).toMatchObject({ leaves: true });
    expect(await list.get(version)).toMatchObject({ sealed: { log: adaCore, at: next } });
    // Hers holds the take: she takes his snapshot, and lists nothing as let go of.
    type Theirs = { theirs: Record<string, { snapshots?: { leaves?: true }[] }> };
    await until(() => !!(logsOf(dirA) as unknown as Theirs).theirs[boCore]?.snapshots?.at(-1)?.leaves, 45_000, 'Bo’s snapshot taken on Ada’s device');
    expect(existsSync(letGoFile(await a.host.git.gitDir()))).toBe(false);
    expect((await b.host.git.fileAt(made, 'photo.bin'))?.equals(take(1))).toBe(true);
  }, 420_000);
});
