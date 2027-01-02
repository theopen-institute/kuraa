// Spaces (0066, 0069): what is written for fewer people is never committed for
// more, whatever fails on the way or comes from elsewhere. One device of a
// workspace, on a local DHT, its owner and one other person reading plans/.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import type { HostFeature } from '@kuraa-writer/host-kit';
import { marksFeature } from '@kuraa-writer/feature-example';
import { subdocumentsFeature } from '@kuraa-writer/subdocuments';
import { standardManifests } from '@kuraa-writer/own-components';
import { createPerson, type Person } from '../src/peers/person.js';
import { startHost, type RunningHost } from './kuraa-host.js';
import { signCommitObject } from '../src/signing.js';
import type { Spaces } from '../src/spaces.js';

const NOTES = '---\ntitle: Field notes\n---\n\n# Day one\n\nThe tide was out.\n';
const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const ADA = { name: 'Ada', email: 'ada@example.org', color: '#d33' };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

let testnet: Testnet;
const dirs: string[] = [];
const hosts: RunningHost[] = [];
const clients: HeadlessClient[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const c of clients.splice(0)) c.destroy();
  for (const h of hosts.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const temp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-spaces-${name}-`));
  dirs.push(d);
  return d;
};

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** Ada's workspace, on her one device: plans/ read by her and Bo alone (a space of its own). */
async function workspace(features: HostFeature[] = [], timings: NonNullable<Parameters<typeof startHost>[0]['timings']> = FAST, manifests?: Parameters<typeof startHost>[0]['manifests']): Promise<{ h: RunningHost; dir: string; ada: Person; bo: Person; signing: { publicKey: Buffer; secretKey: Buffer }; again: (meanwhile: () => void) => Promise<RunningHost>; start: () => Promise<RunningHost> }> {
  const people = temp('people');
  const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
  const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
  const dir = temp('ws');
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dir, 'notes.md'), NOTES);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  const signing = crypto.keyPair();
  const start = async () => {
    const h = await startHost({ dir, features, timings, ...(manifests ? { manifests } : {}), peers: { bootstrap: testnet.bootstrap as never, signing, person: ada, unsealed: true } });
    hosts.push(h);
    return h;
  };
  const h = await start();
  await h.host.peers!.setPermissions('plans/', { read: [ada.id, bo.id] });
  /** The host closed, `meanwhile` done, and a host started again on the workspace. */
  const again = async (meanwhile: () => void) => {
    await h.close();
    meanwhile();
    return start();
  };
  return { h, dir, ada, bo, signing, again, start };
}

const api = (h: RunningHost, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
const make = async (h: RunningHost, path: string, content: string) =>
  expect((await api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
/** The one space's ref. */
const spaceRef = (dir: string) => git(dir, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
/** Someone in a document (a draft: 0097), as the app is. */
async function open(h: RunningHost, path: string, o: { draft?: boolean } = {}): Promise<HeadlessClient> {
  const { room } = (await (await api(h, `/api/rooms?path=${encodeURIComponent(path)}${o.draft ? '&draft=1' : ''}`)).json()) as { room: string };
  const c = connectHeadless({ url: h.url.replace(/^http/, 'ws') + '/collab', room, token: h.token, user: ADA, schema: pandocMarkdown.schema });
  clients.push(c);
  await c.ready;
  return c;
}
/**
 * A space's commit failing (the disk full, say) where `fails` says, once: the first such call waits for
 * `go()` (the test does something meanwhile), then throws. Whether it has been reached.
 */
function failOnce(h: RunningHost, fails: (changes: Parameters<Spaces['commit']>[2]) => boolean) {
  const spaces = h.host.spaces;
  const real = spaces.commit.bind(spaces);
  let go!: () => void;
  const held = new Promise<void>((r) => (go = r));
  const state = { reached: false, go };
  spaces.commit = async (...args: Parameters<Spaces['commit']>) => {
    if (state.reached || !fails(args[2])) return real(...args);
    state.reached = true;
    await held;
    throw new Error('ENOSPC: no space left on device, write');
  };
  return state;
}
/** The files a commit's tree has. */
const files = (dir: string, ref: string) => git(dir, 'ls-tree', '-r', '--name-only', ref).split('\n').filter(Boolean);

describe('a space’s files', () => {
  it('keep their mode, and one put in their place as a link is never followed (0037)', async () => {
    const { h, dir } = await workspace();
    await make(h, 'plans/party.md', '# Party\n');
    expect(h.host.spaceOf('plans/party.md')).not.toBeNull();
    const ref = spaceRef(dir);
    // Made a script: committed as one.
    chmodSync(join(dir, 'plans/party.md'), 0o755);
    writeFileSync(join(dir, 'plans/party.md'), '# Party\n\nOn Friday.\n');
    await h.host.serial((turn) => h.host.commitPaths(turn, ['plans/party.md'], 'Friday'));
    expect(git(dir, 'ls-tree', ref, 'plans/party.md')).toMatch(/^100755 blob /);
    // As git's core.fileMode says, as the workspace's own files are (0613 2B): where git is told to pay the bit no heed,
    // the mode the space has stays.
    git(dir, 'config', 'core.fileMode', 'false');
    chmodSync(join(dir, 'plans/party.md'), 0o644);
    writeFileSync(join(dir, 'plans/party.md'), '# Party\n\nOn Friday, at eight.\n');
    await h.host.serial((turn) => h.host.commitPaths(turn, ['plans/party.md'], 'Eight'));
    expect(git(dir, 'ls-tree', ref, 'plans/party.md')).toMatch(/^100755 blob /);
    expect(git(dir, 'show', `${ref}:plans/party.md`)).toBe('# Party\n\nOn Friday, at eight.');
    git(dir, 'config', 'core.fileMode', 'true');
    // A link put in its place, to a file elsewhere on this computer: never committed, as no link is (0613 M3, 2B), and
    // nothing of that file goes to the space.
    const elsewhere = temp('elsewhere');
    writeFileSync(join(elsewhere, 'secret.txt'), 'The key is under the mat.\n');
    rmSync(join(dir, 'plans/party.md'));
    symlinkSync(join(elsewhere, 'secret.txt'), join(dir, 'plans/party.md'));
    const before = git(dir, 'rev-parse', ref);
    expect(await h.host.serial((turn) => h.host.commitPaths(turn, ['plans/party.md'], 'Linked'))).toBeNull();
    expect(git(dir, 'rev-parse', ref)).toBe(before);
    expect(git(dir, 'show', `${ref}:plans/party.md`)).toBe('# Party\n\nOn Friday, at eight.');
    expect(files(dir, ref)).toEqual(['plans/party.md']);
  });

  it('made in a folder fewer read go into its space with what is kept beside them, also when that commit is tried again (0069, 0082)', async () => {
    const { h, dir, ada } = await workspace([marksFeature]);
    expect((await api(h, '/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on: true, by: ADA }) })).status).toBe(200);
    const failing = failOnce(h, () => true);
    // A new document in plans/: its file made at the first words, and its commit into the space fails.
    const c = await open(h, 'plans/party.md', { draft: true });
    c.write(pandocMarkdown.parse('The surprise is on Friday.\n').doc);
    await until(() => failing.reached, 15_000, 'the first commit into the space tried');
    // Marked meanwhile: Ada's own file beside it, written at the next try, new with the document.
    const marks = c.feature('marks', ada.id);
    let at = -1;
    c.read().descendants((n, pos) => {
      if (at < 0 && n.isText && n.text!.includes('surprise')) at = pos + n.text!.indexOf('surprise');
      return at < 0;
    });
    marks.update({ set: { m1: { from: marks.anchorAt(at, 1), to: marks.anchorAt(at + 8, -1), quote: 'surprise', by: 'Ada', color: '#d33' } } });
    failing.go();
    const own = `plans/party.md.marks/@${ada.id}.json`;
    await until(() => !!spaceRef(dir) && files(dir, spaceRef(dir)).includes(own), 20_000, 'the document and Ada’s marks in the space');
    expect(files(dir, spaceRef(dir))).toEqual(['plans/party.md', own]);
    // Nothing of it on the workspace's own branch, ever; plain git sees nothing out of place.
    expect(git(dir, 'log', '--format=%H', 'HEAD', '--', 'plans/')).toBe('');
    await until(() => git(dir, 'status', '--porcelain') === '', 10_000, 'nothing left uncommitted');
  });

  it('made in a folder fewer read and given a title or a field before their first commit are in their space alone (1163)', async () => {
    const { h, dir } = await workspace([], { ...FAST, idleCommitMs: 60_000, maxCommitMs: 120_000 });
    const change = async (path: string, body: object) => expect((await api(h, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: path, to: path, ...body }) })).status).toBe(200);
    const c = await open(h, 'plans/party.md', { draft: true });
    c.write(pandocMarkdown.parse('The surprise is on Friday.\n').doc);
    await until(() => existsSync(join(dir, 'plans/party.md')), 15_000, 'the document written');
    await change('plans/party.md', { title: 'The surprise' });
    expect(files(dir, spaceRef(dir))).toEqual(['plans/party.md']);
    expect(git(dir, 'show', `${spaceRef(dir)}:plans/party.md`)).toContain('title: The surprise');
    // And whatever else commits a file no commit has yet.
    writeFileSync(join(dir, 'plans/menu.md'), '# Menu\n');
    writeFileSync(join(dir, 'open.md'), '# Open\n');
    await h.host.serial((turn) => h.host.commitPaths(turn, ['plans/menu.md', 'open.md'], 'Menus'));
    expect(files(dir, spaceRef(dir))).toEqual(['plans/menu.md', 'plans/party.md']);
    expect(files(dir, 'HEAD')).toContain('open.md');
    expect(git(dir, 'log', '--format=%H', 'HEAD', '--', 'plans/')).toBe('');
  });

  it('put by another program in a folder within one fewer read, or moved into one, go to its readers alone though no commit had them before the move (1163)', async () => {
    // Nothing made outside the app is committed of itself while this runs.
    const { h, dir } = await workspace([], { ...FAST, outsideCommitMs: 120_000 });
    await make(h, 'plans/party.md', '# Party\n');
    await make(h, 'notes/open.md', '# Open\n');
    const move = async (from: string, to: string) => expect((await api(h, '/api/files', { method: 'PATCH', body: JSON.stringify({ from, to }) })).status).toBe(200);
    mkdirSync(join(dir, 'plans/food'));
    writeFileSync(join(dir, 'plans/food/cake.md'), '# Cake\n');
    await move('plans/food', 'food');
    writeFileSync(join(dir, 'notes/guests.md'), '# Guests\n');
    await move('notes/guests.md', 'plans/guests.md');
    expect(files(dir, spaceRef(dir))).toEqual(['food/cake.md', 'plans/guests.md', 'plans/party.md']);
    expect(git(dir, 'log', '--format=%H', 'HEAD', '--', 'plans/', 'food', 'notes/guests.md')).toBe('');
    expect(files(dir, 'HEAD')).toContain('notes/open.md');
  });

  it('renamed take what is kept beside them in the same commit, others’ own files too, which may move only so (1139)', async () => {
    const { h, dir, bo } = await workspace([marksFeature]);
    expect((await api(h, '/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on: true, by: ADA }) })).status).toBe(200);
    await make(h, 'plans/party.md', '# Party\n');
    const ref = spaceRef(dir);
    const bos = `plans/party.md.marks/@${bo.id}.json`;
    mkdirSync(join(dir, 'plans/party.md.marks'));
    writeFileSync(join(dir, bos), '{"m1": {"by": "Bo"}}\n');
    await h.host.serial((turn) => h.host.commitIntoSpace(turn, h.host.spaceOf('plans/party.md')!, [bos], 'Bo’s marks'));
    expect((await api(h, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'plans/party.md', to: 'plans/feast.md' }) })).status).toBe(200);
    expect(files(dir, ref).sort()).toEqual(['plans/feast.md', `plans/feast.md.marks/@${bo.id}.json`]);
    expect(git(dir, 'diff-tree', '-r', '--no-commit-id', '--name-only', ref).split('\n').sort()).toEqual(['plans/feast.md', `plans/feast.md.marks/@${bo.id}.json`, 'plans/party.md', bos].sort());
    expect(git(dir, 'log', '-1', '--format=%s', ref)).toBe('Rename plans/party.md to plans/feast.md');
  });

  it('beside a document renamed elsewhere without them follow it where they are this person’s; others’ stay, theirs to move (1139)', async () => {
    const { h, dir, ada, bo, signing } = await workspace([marksFeature]);
    expect((await api(h, '/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on: true, by: ADA }) })).status).toBe(200);
    mkdirSync(join(dir, 'notes.md.marks'));
    const marks = [ada, bo].map((p) => `notes.md.marks/@${p.id}.json`);
    for (const p of marks) writeFileSync(join(dir, p), '{"m1": {"by": "someone"}}\n');
    await h.host.serial((turn) => h.host.commitPaths(turn, marks, 'Marks'));
    // Renamed by another app on a device of Ada's: the document alone.
    const made = await h.host.git.commitFiles({ base: git(dir, 'rev-parse', 'HEAD'), changes: [{ path: 'notes.md', content: null }, { path: 'days.md', content: NOTES }], message: 'Rename\n', sign: (raw) => signCommitObject(raw, signing) });
    await h.host.serial((turn) => h.host.integrate(turn, made!.commit));
    expect(files(dir, 'HEAD').filter((p) => p.includes('.marks/')).sort()).toEqual([`days.md.marks/@${ada.id}.json`, `notes.md.marks/@${bo.id}.json`]);
  });

  it('renamed on another device while someone types in them here follow it, with what was typed: never two documents (1139)', async () => {
    const { h, dir, signing } = await workspace();
    await make(h, 'plans/party.md', 'The surprise is on Friday.\n');
    const ref = spaceRef(dir);
    const space = h.host.spaceOf('plans/party.md')!;
    const c = await open(h, 'plans/party.md');
    const text = readFileSync(join(dir, 'plans/party.md'), 'utf8');
    const made = await h.host.git.commitFiles({ base: git(dir, 'rev-parse', ref), changes: [{ path: 'plans/party.md', content: null }, { path: 'plans/feast.md', content: text }], message: 'Rename\n', sign: (raw) => signCommitObject(raw, signing) });
    // Typed as it comes in: after what the room held was committed, before its file goes.
    const real = h.host.spaces.changes.bind(h.host.spaces);
    h.host.spaces.changes = async (...args) => {
      h.host.spaces.changes = real;
      c.write(pandocMarkdown.parse('The surprise is on Friday.\n\nBring a cake.\n').doc);
      await new Promise((r) => setTimeout(r, 500));
      return real(...args);
    };
    await h.host.serial((turn) => h.host.bringSpace(turn, space, 'main', made!.commit));
    await until(() => git(dir, 'show', `${ref}:plans/feast.md`).includes('Bring a cake.'), 10_000, 'what was typed committed where the file went');
    expect(files(dir, ref)).toEqual(['plans/feast.md']);
    expect(git(dir, 'show', `${ref}:plans/feast.md`)).toContain('The surprise is on Friday.');
  });

  it('moved to fewer readers stay where they were when the move fails half-way, never in no history (0066)', async () => {
    const { h, dir, ada, bo } = await workspace();
    // The commit into the space fails: the file is still the workspace's, as it was.
    const failing = failOnce(h, (changes) => changes.some((ch) => ch.content !== null));
    failing.go();
    await expect(h.host.peers!.setAudience('notes.md', [ada.id, bo.id])).rejects.toThrow('ENOSPC');
    expect(files(dir, 'HEAD')).toContain('notes.md');
    expect(h.host.spaceOf('notes.md')).toBeNull();
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Tried again: moved.
    await h.host.peers!.setAudience('notes.md', [ada.id, bo.id]);
    expect(files(dir, 'HEAD')).not.toContain('notes.md');
    expect(h.host.spaceOf('notes.md')).not.toBeNull();
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('keep their text for their readers when a commit on the workspace’s own branch takes their path: never committed for everyone (0066)', async () => {
    const { h, dir } = await workspace();
    await make(h, 'plans/party.md', '# Party\n\nThe surprise is on Friday.\n');
    const ref = spaceRef(dir);
    // Ada writes in it: in the space, and in its room.
    const c = await open(h, 'plans/party.md');
    c.write(pandocMarkdown.parse('# Party\n\nThe surprise is on Friday. Bo brings cake.\n').doc);
    await until(() => git(dir, 'show', `${ref}:plans/party.md`).includes('cake'), 15_000, 'the cake in the space');
    c.write(pandocMarkdown.parse('# Party\n\nThe surprise is on Friday. Bo brings cake. Cy brings balloons.\n').doc);
    await until(() => h.host.liveRooms().some((r) => h.host.roomText(r.name)?.includes('balloons')), 10_000, 'the balloons in the room');
    // Someone who guessed its name commits a file at that path to the workspace's own branch, elsewhere.
    const elsewhere = temp('elsewhere');
    git(elsewhere, 'clone', '-q', dir, '.');
    git(elsewhere, 'checkout', '-q', 'main');
    execFileSync('mkdir', ['-p', join(elsewhere, 'plans')]);
    writeFileSync(join(elsewhere, 'plans/party.md'), '# Party\n\nWhat party?\n');
    git(elsewhere, 'add', '-A');
    git(elsewhere, '-c', 'user.name=Eve', '-c', 'user.email=eve@example.org', 'commit', '-q', '-m', 'A party');
    git(dir, 'fetch', '-q', elsewhere, 'main:refs/remotes/elsewhere/main');
    // (Who may change what is not what this is about: the gate set aside.)
    h.host.gate = null;
    await h.host.serial((turn) => h.host.integrate(turn, 'refs/remotes/elsewhere/main'));
    // The workspace's file, as committed; the space's kept in the space beside it, with everything written in it.
    expect(readFileSync(join(dir, 'plans/party.md'), 'utf8')).toBe('# Party\n\nWhat party?\n');
    const aside = files(dir, ref).find((p) => p.startsWith('plans/party.conflict-'));
    expect(aside).toMatch(/^plans\/party\.conflict-[0-9a-f]{7}\.md$/);
    expect(files(dir, ref)).toEqual([aside]);
    expect(git(dir, 'show', `${ref}:${aside}`)).toContain('Cy brings balloons');
    expect(readFileSync(join(dir, aside!), 'utf8')).toContain('Cy brings balloons');
    expect(h.host.spaceOf(aside!)).not.toBeNull();
    // Its room closed, its people sent to it.
    await until(() => c.messages.some((m) => m.type === 'gone' && m.to === aside), 10_000, 'Ada sent to the file kept for its readers');
    // Nothing written in the space ever on the workspace's own branch, nor in its file; plain git sees nothing out of place.
    await new Promise((r) => setTimeout(r, 1500));
    expect(git(dir, 'log', '-p', 'HEAD')).not.toMatch(/cake|balloons/);
    expect(readFileSync(join(dir, 'plans/party.md'), 'utf8')).toBe('# Party\n\nWhat party?\n');
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('moved to fewer readers on another device are theirs here whichever comes first, the space or the move on the workspace’s own branch (0066)', async () => {
    const { h, dir } = await workspace();
    await make(h, 'plans/party.md', '# Party\n');
    const ref = spaceRef(dir);
    const id = /^refs\/spaces\/([0-9a-f]+)\//.exec(ref)![1]!;
    // Another device moved notes.md to fewer readers: into the space, and out of the workspace's own branch.
    const index = join(temp('index'), 'index');
    const env = { ...process.env, GIT_INDEX_FILE: index };
    execFileSync('git', ['read-tree', ref], { cwd: dir, env });
    execFileSync('git', ['update-index', '--add', '--cacheinfo', `100644,${git(dir, 'rev-parse', 'HEAD:notes.md')},notes.md`], { cwd: dir, env });
    const tree = execFileSync('git', ['write-tree'], { cwd: dir, env, encoding: 'utf8' }).trim();
    git(dir, 'update-ref', 'refs/test/space', git(dir, 'commit-tree', tree, '-p', ref, '-m', 'Moved here'));
    const elsewhere = temp('elsewhere');
    git(elsewhere, 'clone', '-q', dir, '.');
    git(elsewhere, 'rm', '-q', 'notes.md');
    git(elsewhere, '-c', 'user.name=Bo', '-c', 'user.email=bo@example.org', 'commit', '-q', '-m', 'Moved to fewer readers');
    git(dir, 'fetch', '-q', elsewhere, 'main:refs/remotes/elsewhere/main');
    // (Who may change what is not what this is about: the gate set aside.)
    h.host.gate = null;
    // The space first (found by peers' tests fetching by packs, which are quick enough to bring it alone): notes.md is
    // still the workspace's then. Then the move on the branch: now it is the space's, its file where it was.
    await h.host.serial((turn) => h.host.bringSpace(turn, id, 'main', 'refs/test/space'));
    expect(h.host.spaceOf('notes.md')).toBeNull();
    await h.host.serial((turn) => h.host.integrate(turn, 'refs/remotes/elsewhere/main'));
    expect(h.host.spaceOf('notes.md')).toBe(id);
    expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toBe(NOTES);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('edited outside the app are committed into their space before another device’s work there is written over them (0037)', async () => {
    const { h, dir } = await workspace();
    await make(h, 'plans/party.md', '# Party\n\nThe surprise is on Friday.\n');
    const ref = spaceRef(dir);
    const id = /^refs\/spaces\/([0-9a-f]+)\//.exec(ref)![1]!;
    // Another device's work in the space: a paragraph added.
    const index = join(temp('index'), 'index');
    const env = { ...process.env, GIT_INDEX_FILE: index };
    const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, input: '# Party\n\nThe surprise is on Friday.\n\nBo brings cake.\n', encoding: 'utf8' }).trim();
    execFileSync('git', ['read-tree', ref], { cwd: dir, env });
    execFileSync('git', ['update-index', '--cacheinfo', `100644,${blob},plans/party.md`], { cwd: dir, env });
    const tree = execFileSync('git', ['write-tree'], { cwd: dir, env, encoding: 'utf8' }).trim();
    git(dir, 'update-ref', 'refs/test/theirs', git(dir, 'commit-tree', tree, '-p', ref, '-m', 'Cake'));
    // Meanwhile Ada changes the file in another program, with no room open (plain git does not see a space's file).
    writeFileSync(join(dir, 'plans/party.md'), '# Party\n\nThe surprise is on Saturday.\n');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // (Who may change what is not what this is about: the gate set aside.)
    h.host.gate = null;
    await h.host.serial((turn) => h.host.bringSpace(turn, id, 'main', 'refs/test/theirs'));
    // Both: hers committed into the space first, and merged with what came.
    const now = readFileSync(join(dir, 'plans/party.md'), 'utf8');
    expect(now).toContain('Saturday');
    expect(now).toContain('Bo brings cake');
    expect(git(dir, 'show', `${ref}:plans/party.md`)).toBe(now.trimEnd());
    expect(git(dir, 'log', '--format=%s', ref)).toMatch(/Saturday|Edit/);
  });

  it('opened in a room are never written or committed for more readers than it was opened for (0066)', async () => {
    const { h, dir } = await workspace();
    await make(h, 'plans/party.md', '# Party\n\nThe surprise is on Friday.\n');
    const ref = spaceRef(dir);
    const c = await open(h, 'plans/party.md');
    // Taken out of the space, as another device's commit there would (moved to everyone, say): the room still open.
    const empty = git(dir, 'mktree');
    git(dir, 'update-ref', ref, git(dir, 'commit-tree', empty, '-p', ref, '-m', 'Taken out'));
    await h.host.serial(() => h.host.spaces.refresh('main'));
    expect(h.host.spaceOf('plans/party.md')).toBeNull();
    // Written in: kept in the space it was opened for, beside the file; never on the workspace's own branch.
    c.write(pandocMarkdown.parse('# Party\n\nThe surprise is on Friday. Bo brings cake.\n').doc);
    await until(() => c.messages.some((m) => m.type === 'gone' && !!m.to), 15_000, 'the room closed, Ada sent on');
    const to = (c.messages.find((m) => m.type === 'gone') as { to: string }).to;
    expect(to).toMatch(/^plans\/party\.conflict-[0-9a-f]{7}\.md$/);
    expect(git(dir, 'show', `${ref}:${to}`)).toContain('Bo brings cake');
    expect(h.host.spaceOf(to)).not.toBeNull();
    await new Promise((r) => setTimeout(r, 1000));
    expect(git(dir, 'log', '-p', '--all', '--', 'plans/party.md')).not.toContain('cake');
    expect(existsSync(join(dir, 'plans/party.md')) ? readFileSync(join(dir, 'plans/party.md'), 'utf8') : '').not.toContain('cake');
  });

  it('deleted and put back by an undo go back into their space, never onto the workspace’s own branch (0397, 0613 H1)', async () => {
    const { h, dir } = await workspace();
    await make(h, 'plans/party.md', '# Party\n\nThe surprise is on Friday.\n');
    await make(h, 'plans/menu/cake.md', '# Cake\n');
    const ref = spaceRef(dir);
    const remove = async (path: string) => {
      const res = await api(h, `/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
      expect(res.status).toBe(200);
      return ((await res.json()) as { undo: string }).undo;
    };
    const restore = (undo: string) => api(h, '/api/files/restore', { method: 'POST', body: JSON.stringify({ undo }) });
    // A file of the space.
    const undo = await remove('plans/party.md');
    expect(files(dir, ref)).toEqual(['plans/menu/cake.md']);
    expect((await restore(undo)).status).toBe(200);
    expect(files(dir, ref)).toEqual(['plans/menu/cake.md', 'plans/party.md']);
    expect(h.host.spaceOf('plans/party.md')).not.toBeNull();
    // A folder of its files.
    const undoFolder = await remove('plans/menu');
    expect(files(dir, ref)).toEqual(['plans/party.md']);
    expect((await restore(undoFolder)).status).toBe(200);
    expect(files(dir, ref)).toEqual(['plans/menu/cake.md', 'plans/party.md']);
    // Nothing of them ever on the workspace's own branch; plain git sees nothing out of place.
    expect(git(dir, 'log', '--format=%H', 'HEAD', '--', 'plans/')).toBe('');
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  /** The space's `draft`, made from its `main` (`ref`) with these files changed (null: taken away). */
  function spaceDraft(dir: string, ref: string, changes: Record<string, string | null>): void {
    const id = /^refs\/spaces\/([0-9a-f]+)\//.exec(ref)![1]!;
    const env = { ...process.env, GIT_INDEX_FILE: join(temp('index'), 'index') };
    execFileSync('git', ['read-tree', ref], { cwd: dir, env });
    for (const [path, text] of Object.entries(changes)) {
      if (text === null) execFileSync('git', ['update-index', '--force-remove', path], { cwd: dir, env });
      else execFileSync('git', ['update-index', '--add', '--cacheinfo', `100644,${execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, input: text, encoding: 'utf8' }).trim()},${path}`], { cwd: dir, env });
    }
    const tree = execFileSync('git', ['write-tree'], { cwd: dir, env, encoding: 'utf8' }).trim();
    git(dir, 'update-ref', `refs/spaces/${id}/heads/draft`, git(dir, 'commit-tree', tree, '-p', ref, '-m', 'Draft'));
    git(dir, 'branch', 'draft');
  }

  it('follow a branch switched outside the app: never left for everyone, nor their old text committed onto the new branch (0066, 0613 H2)', async () => {
    const { h, dir } = await workspace();
    await make(h, 'plans/party.md', '# Party\n\nOn Friday.\n');
    const ref = spaceRef(dir);
    const draft = ref.replace(/\/main$/, '/draft');
    spaceDraft(dir, ref, { 'plans/party.md': '# Party\n\nOn Saturday.\n', 'plans/guests.md': '# Guests\n\nBo, Cy.\n' });
    // Changed in another program, and in no commit yet.
    writeFileSync(join(dir, 'plans/party.md'), '# Party\n\nOn Friday, at eight.\n');
    // Switched to draft outside the app: the space's draft in the folder, what was changed kept on main.
    git(dir, 'checkout', '-q', 'draft');
    await h.host.checkGit();
    expect(readFileSync(join(dir, 'plans/party.md'), 'utf8')).toBe('# Party\n\nOn Saturday.\n');
    expect(readFileSync(join(dir, 'plans/guests.md'), 'utf8')).toBe('# Guests\n\nBo, Cy.\n');
    expect(git(dir, 'show', `${ref}:plans/party.md`)).toBe('# Party\n\nOn Friday, at eight.');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // And back: main's, the guest list draft alone has taken away.
    git(dir, 'checkout', '-q', 'main');
    await h.host.checkGit();
    expect(readFileSync(join(dir, 'plans/party.md'), 'utf8')).toBe('# Party\n\nOn Friday, at eight.\n');
    expect(existsSync(join(dir, 'plans/guests.md'))).toBe(false);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // A while for the outside sweep: nothing of the space on the workspace's own branches, each branch's text its own.
    await new Promise((r) => setTimeout(r, 3000));
    expect(git(dir, 'log', '--format=%H', 'main', 'draft', '--', 'plans/')).toBe('');
    expect(git(dir, 'show', `${draft}:plans/party.md`)).toBe('# Party\n\nOn Saturday.');
    expect(git(dir, 'show', `${ref}:plans/party.md`)).toBe('# Party\n\nOn Friday, at eight.');
  });

  it('follow a branch switched while the app was not running (0613 H2)', async () => {
    const { h, dir, again } = await workspace();
    await make(h, 'plans/party.md', '# Party\n\nOn Friday.\n');
    const ref = spaceRef(dir);
    spaceDraft(dir, ref, { 'plans/party.md': '# Party\n\nOn Saturday.\n', 'plans/guests.md': '# Guests\n\nBo, Cy.\n' });
    // Switched while the app is not running.
    const next = await again(() => git(dir, 'checkout', '-q', 'draft'));
    expect(readFileSync(join(dir, 'plans/party.md'), 'utf8')).toBe('# Party\n\nOn Saturday.\n');
    expect(readFileSync(join(dir, 'plans/guests.md'), 'utf8')).toBe('# Guests\n\nBo, Cy.\n');
    expect(next.host.spaces.readFor()).toBe('draft');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    await new Promise((r) => setTimeout(r, 3000));
    expect(git(dir, 'show', `${ref}:plans/party.md`)).toBe('# Party\n\nOn Friday.');
    expect(git(dir, 'log', '--format=%H', 'main', 'draft', '--', 'plans/')).toBe('');
  });

  it('finish a switch of their files cut short at the next start: what it wrote is never taken for an edit made here (0832)', async () => {
    const { h, dir, again, start } = await workspace();
    await make(h, 'plans/party.md', '# Party\n\nOn Friday.\n');
    const ref = spaceRef(dir);
    spaceDraft(dir, ref, { 'plans/party.md': '# Party\n\nOn Saturday.\n', 'plans/guests.md': '# Guests\n\nBo, Cy.\n' });
    // Switched to draft, and stopped half-way through laying out its spaces' files: the party written, the guests not
    // yet, the spaces still said laid out for main, the switch's mark left.
    const cut = () => {
      git(dir, 'checkout', '-q', 'draft');
      writeFileSync(join(dir, 'plans/party.md'), '# Party\n\nOn Saturday.\n');
      writeFileSync(join(dir, '.git', 'kuraa', 'work', 'spaces-laying-out.json'), JSON.stringify({ between: ['main', 'draft'] }));
    };
    let next = await again(cut);
    expect(readFileSync(join(dir, 'plans/guests.md'), 'utf8')).toBe('# Guests\n\nBo, Cy.\n');
    expect(readFileSync(join(dir, 'plans/party.md'), 'utf8')).toBe('# Party\n\nOn Saturday.\n');
    expect(next.host.spaces.readFor()).toBe('draft');
    expect(existsSync(join(dir, '.git', 'kuraa', 'work', 'spaces-laying-out.json'))).toBe(false);
    // Draft's party never committed onto main's space as changed there.
    expect(git(dir, 'show', `${ref}:plans/party.md`)).toBe('# Party\n\nOn Friday.');
    expect(git(dir, 'log', '--format=%s', ref)).not.toMatch(/as changed here/);

    // Cut short again, and switched back to main before the next start: main's files, draft's guests taken away.
    await next.close();
    hosts.splice(hosts.indexOf(next), 1);
    git(dir, 'checkout', '-q', 'main');
    writeFileSync(join(dir, 'plans/party.md'), '# Party\n\nOn Friday.\n');
    writeFileSync(join(dir, '.git', 'kuraa', 'work', 'spaces-laying-out.json'), JSON.stringify({ between: ['draft', 'main'] }));
    // Now laid out for draft, as the exclude says, with the guest list still there.
    next = await start();
    expect(readFileSync(join(dir, 'plans/party.md'), 'utf8')).toBe('# Party\n\nOn Friday.\n');
    expect(existsSync(join(dir, 'plans/guests.md'))).toBe(false);
    expect(next.host.spaces.readFor()).toBe('main');
    expect(git(dir, 'show', `${ref.replace(/\/main$/, '/draft')}:plans/guests.md`)).toBe('# Guests\n\nBo, Cy.');
    expect(git(dir, 'show', `${ref.replace(/\/main$/, '/draft')}:plans/party.md`)).toBe('# Party\n\nOn Saturday.');
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('left in the folder from another branch are not taken for new files of everyone’s (0613 H2)', async () => {
    const { h, dir } = await workspace([], { ...FAST, outsideCommitMs: 200 });
    await make(h, 'plans/party.md', '# Party\n');
    spaceDraft(dir, spaceRef(dir), { 'plans/guests.md': '# Guests\n\nBo, Cy.\n' });
    // As a switch outside the app left it before (0613 H2): draft's guest list, on main.
    writeFileSync(join(dir, 'plans/guests.md'), '# Guests\n\nBo, Cy.\n');
    const tree = async () => ((await (await api(h, '/api/tree')).json()) as { files: { path: string; notSynced?: string }[] }).files;
    await until(async () => !!(await tree()).find((f) => f.path === 'plans/guests.md')?.notSynced, 15_000, 'the guest list said not synced');
    expect((await tree()).find((f) => f.path === 'plans/guests.md')!.notSynced).toMatch(/another branch/);
    expect(git(dir, 'log', '--format=%H', 'main', 'draft', '--', 'plans/')).toBe('');
  });

  it('written in a room on a branch switched from outside the app are committed into their space there (0613 M1)', async () => {
    // The room commits only when the branch is switched.
    const { h, dir } = await workspace([], { ...FAST, idleCommitMs: 60_000, maxCommitMs: 120_000 });
    await make(h, 'plans/party.md', '# Party\n\nOn Friday.\n');
    const ref = spaceRef(dir);
    // The space's draft has no party.
    spaceDraft(dir, ref, { 'plans/party.md': null });
    const c = await open(h, 'plans/party.md');
    c.write(pandocMarkdown.parse('# Party\n\nOn Friday. Bo brings cake.\n').doc);
    await until(() => h.host.liveRooms().some((r) => h.host.roomText(r.name)?.includes('cake')), 10_000, 'the cake in the room');
    git(dir, 'checkout', '-q', 'draft');
    await h.host.checkGit();
    await until(() => git(dir, 'show', `${ref}:plans/party.md`).includes('cake'), 15_000, 'the cake in the space on main');
    // Never on the workspace's own branches; nor in the folder, whose draft has no party.
    expect(git(dir, 'log', '--format=%H', 'main', 'draft', '--', 'plans/')).toBe('');
    expect(existsSync(join(dir, 'plans/party.md'))).toBe(false);
  });

  it('are known after each commit into their space as reading every space again would know them, without reading them again (0613 2H)', async () => {
    const { h, dir } = await workspace();
    const spaces = h.host.spaces;
    const exclude = () => readFileSync(join(dir, '.git', 'info', 'exclude'), 'utf8');
    /** What the spaces know now, the same as read again whole. */
    const asRead = async () => {
      const known = [...spaces.entries()].sort();
      const excluded = exclude();
      await h.host.serial(() => spaces.reread());
      expect([...spaces.entries()].sort()).toEqual(known);
      expect(exclude()).toBe(excluded);
      return known.map(([p]) => p);
    };
    await make(h, 'plans/party.md', '# Party\n');
    await make(h, 'plans/menu.md', '# Menu\n');
    expect(await asRead()).toEqual(['plans/menu.md', 'plans/party.md']);
    // From here, each commit brings the spaces up to date from what it changed: none read whole again.
    let readWhole = 0;
    const filesAt = spaces.filesAt.bind(spaces);
    spaces.filesAt = (...args: Parameters<Spaces['filesAt']>) => {
      readWhole++;
      return filesAt(...args);
    };
    writeFileSync(join(dir, 'plans/party.md'), '# Party\n\nOn Friday.\n');
    await h.host.serial((turn) => h.host.commitPaths(turn, ['plans/party.md'], 'Friday'));
    expect((await api(h, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'plans/menu.md', to: 'plans/food.md' }) })).status).toBe(200);
    expect((await api(h, `/api/files?path=${encodeURIComponent('plans/party.md')}`, { method: 'DELETE' })).status).toBe(200);
    await make(h, 'plans/drinks.md', '# Drinks\n');
    expect(readWhole).toBe(0);
    spaces.filesAt = filesAt;
    expect(await asRead()).toEqual(['plans/drinks.md', 'plans/food.md']);
    expect(exclude()).toContain('/plans/food.md\n');
    expect(exclude()).not.toContain('/plans/menu.md');
  });
});

describe('a private file (0687)', () => {
  it('is made into a space of its own its maker alone reads, never on the workspace’s own branch', async () => {
    const { h, dir, ada } = await workspace();
    const res = await api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'diary.md', content: '# Diary\n', private: true }) });
    expect(res.status).toBe(201);
    const space = h.host.spaceOf('diary.md');
    expect(space).not.toBeNull();
    const { policy } = await h.host.peers!.node.policy();
    expect(policy.spaces.get(space!)?.audience).toEqual([ada.id]);
    // Not even its name on the workspace's own branch, at any point.
    expect(git(dir, 'log', '--format=%H', 'main', '--', 'diary.md')).toBe('');
    expect(git(dir, 'show', `${h.host.spaces.refOf(space!)}:diary.md`)).toBe('# Diary');
    // Its maker's list has it, said to be theirs alone.
    const tree = (await (await api(h, '/api/tree')).json()) as { files: { path: string; readers?: string }[] };
    expect(tree.files.find((f) => f.path === 'diary.md')?.readers).toBe('Only you');
  });

  it('split, makes a document its maker alone reads too (1112)', async () => {
    const { h, dir } = await workspace([subdocumentsFeature], FAST, standardManifests);
    const by = { name: 'Ada', email: 'ada@example.org', color: '#336699' };
    expect((await api(h, '/api/features/subdocuments', { method: 'PATCH', body: JSON.stringify({ on: true, by }) })).status).toBe(200);
    expect((await api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'diary.md', content: '---\ntitle: Diary\n---\n\nMonday.\n\nTuesday.\n', private: true }) })).status).toBe(201);
    const split = await api(h, '/api/features/subdocuments/split', { method: 'POST', body: JSON.stringify({ path: 'diary.md', title: 'Tuesday', text: '---\ntitle: Tuesday\n---\n\nTuesday.\n' }) });
    expect(await split.json()).toMatchObject({ path: 'tuesday.md' });
    expect(h.host.spaceOf('tuesday.md')).toBe(h.host.spaceOf('diary.md'));
    expect(git(dir, 'log', '--format=%H', 'main', '--', 'tuesday.md')).toBe('');
  });

  it('is what a file made in a private folder is, the folder’s own name kept off the workspace’s branch too (1111)', async () => {
    const { h, dir, ada } = await workspace();
    expect((await api(h, '/api/folders', { method: 'POST', body: JSON.stringify({ path: 'journal', private: true }) })).status).toBe(201);
    await make(h, 'journal/monday.md', '# Monday\n');
    const space = h.host.spaceOf('journal/monday.md');
    expect(space).not.toBeNull();
    expect(h.host.spaceOf('journal/.gitkeep')).toBe(space);
    expect((await h.host.peers!.node.policy()).policy.spaces.get(space!)?.audience).toEqual([ada.id]);
    expect(git(dir, 'log', '--format=%H', 'main', '--', 'journal')).toBe('');
    // A name whose reading was set for a folder there before: refused, that folder's space left as it is.
    const again = await api(h, '/api/folders', { method: 'POST', body: JSON.stringify({ path: 'plans', private: true }) });
    expect(again.status).toBe(409);
    expect((await h.host.peers!.permissions('plans/')).own?.read).toHaveLength(2);
    // A copy of what is in it is read by her alone too, wherever it is made; and none goes where others read.
    const copy = (folder: string) => api(h, '/api/files/copy', { method: 'POST', body: JSON.stringify({ paths: ['journal/monday.md'], folder }) });
    expect((await copy('')).status).toBe(201);
    expect(h.host.spaceOf('monday.md')).toBe(space);
    expect(git(dir, 'log', '--format=%H', 'main', '--', 'monday.md')).toBe('');
    expect((await copy('plans')).status).toBe(409);
  });

  it('its edits kept as the host stopped, the file then deleted while no host ran, go into its space, never onto the workspace’s own branch (0823)', async () => {
    const { h, dir, again } = await workspace([], { ...FAST, flushMs: 3_600_000, idleCommitMs: 3_600_000, maxCommitMs: 3_600_000 });
    expect((await api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'diary.md', content: '# Diary\n\nMonday.\n', private: true }) })).status).toBe(201);
    const space = h.host.spaceOf('diary.md')!;
    expect(space).not.toBeNull();
    const c = await open(h, 'diary.md');
    const journal = (h.host as unknown as { desk: { roomCache: { journal: { file(key: string): string } } } }).desk.roomCache.journal.file('main:diary.md');
    c.write(pandocMarkdown.parse('# Diary\n\nMonday. A secret kept.\n').doc);
    await until(() => existsSync(journal) && readFileSync(journal).includes('A secret kept'), 5_000, 'on the disk as it came');
    // What a host killed now leaves: its journal, with the edit. Then the file deleted while no host ran, its deletion
    // in its space already (as another device of its maker's commits it): no space has its path any more.
    const kept = readFileSync(journal);
    c.destroy();
    const ref = h.host.spaces.refOf(space!)!;
    const next = await again(() => {
      mkdirSync(dirname(journal), { recursive: true });
      writeFileSync(journal, kept);
      rmSync(join(dir, 'diary.md'));
      git(dir, 'update-ref', ref, git(dir, 'commit-tree', git(dir, 'mktree'), '-p', ref, '-m', 'Delete diary.md'));
    });
    expect(next.host.spaceOf('diary.md')).toBeNull();
    await until(() => git(dir, 'ls-tree', '--name-only', ref).includes('diary.unsaved.md'), 15_000, 'the edits kept beside, in its space');
    expect(git(dir, 'show', `${ref}:diary.unsaved.md`)).toContain('A secret kept');
    expect(next.host.spaceOf('diary.unsaved.md')).toBe(space);
    // Never on the workspace's own branch, whatever the watcher commits meanwhile.
    await new Promise((r) => setTimeout(r, 2000));
    expect(git(dir, 'log', '--format=%H', 'main', '--', 'diary.unsaved.md')).toBe('');
    expect(git(dir, 'log', '-p', 'main')).not.toContain('A secret kept');
  });

  it('read by others than the owner, is left out of the owner’s list and listed in their permissions', async () => {
    const { h, dir, ada, bo } = await workspace();
    // Ada, the owner, gives notes.md to the two of them, then to Bo alone (a space is made holding its maker; the owner
    // changes any): she still holds it (0110), but her list leaves it out.
    await h.host.peers!.setAudience('notes.md', [ada.id, bo.id]);
    await h.host.peers!.setAudience('notes.md', [bo.id]);
    const tree = (await (await api(h, '/api/tree')).json()) as { files: { path: string; unlisted?: true }[] };
    expect(tree.files.find((f) => f.path === 'notes.md')?.unlisted).toBe(true);
    expect(existsSync(join(dir, 'notes.md'))).toBe(true);
    const rules = await h.host.peers!.rules();
    // Bo, who never joined here, by the start of his key; then the owner, as who reads it.
    expect(rules.notListed?.map((f) => f.path)).toEqual(['notes.md']);
    expect(rules.notListed?.[0]?.readers).toMatch(/^\S+ and you$/);
  });
});

describe('a file not yours to read, as a link names it (0960)', () => {
  it('is said so: held but its audience leaves you out, or not here, under a folder whose readers leave you out', async () => {
    const { h, ada, bo } = await workspace();
    await h.host.peers!.setAudience('notes.md', [ada.id, bo.id]);
    await h.host.peers!.setAudience('notes.md', [bo.id]);
    expect((await h.host.peers!.access('notes.md')).notYours).toBe(true);
    // Bo's folder (the two of theirs, then his alone, as an audience is first made holding its maker): nothing of it
    // here, its name matched by its hash.
    await h.host.peers!.setPermissions('bos/', { read: [ada.id, bo.id] });
    await h.host.peers!.setPermissions('bos/', { read: [bo.id] });
    expect((await h.host.peers!.access('bos/letter.md')).notYours).toBe(true);
    // Yours: a folder you read, and the workspace's own files; a file simply not there is not said to be someone else's.
    await make(h, 'plans/party.md', '# Party\n');
    expect((await h.host.peers!.access('plans/party.md')).notYours).toBeUndefined();
    expect((await h.host.peers!.access('plans/gone.md')).notYours).toBeUndefined();
    expect((await h.host.peers!.access('gone.md')).notYours).toBeUndefined();
  });
});

describe('what is made for a private file (0938, step 1b)', () => {
  it('its name is not in an order everyone reads, and the order is not written for it', async () => {
    const { h, dir } = await workspace();
    await make(h, 'a.md', '# A\n');
    await make(h, 'b.md', '# B\n');
    expect((await api(h, '/api/order', { method: 'POST', body: JSON.stringify({ names: ['b.md', 'a.md', 'notes.md'] }) })).status).toBe(200);
    const before = git(dir, 'rev-parse', 'HEAD');
    expect((await api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'diary.md', content: '# Diary\n', private: true }) })).status).toBe(201);
    const ref = git(dir, 'for-each-ref', '--format=%(refname)', 'refs/spaces/').split('\n').find((r) => files(dir, r).includes('diary.md'))!;
    expect(ref).toBeTruthy();
    // Placed at the top of the arranged folder (0306): an order naming it would be the workspace's, so none is written.
    await new Promise((r) => setTimeout(r, 300));
    expect(git(dir, 'show', 'HEAD:.kuraa-order')).not.toContain('diary.md');
    expect(git(dir, 'log', '--format=%B', `${before}..HEAD`)).not.toContain('diary.md');
    // Arranged by its maker, it is left out of the order everyone reads, the others as they were put.
    expect((await api(h, '/api/order', { method: 'POST', body: JSON.stringify({ names: ['diary.md', 'a.md', 'b.md', 'notes.md'] }) })).status).toBe(200);
    expect(git(dir, 'show', 'HEAD:.kuraa-order').split('\n').filter((l) => l && !l.startsWith('#'))).toEqual(['a.md', 'b.md', 'notes.md']);
  });

  it('moved, its links in the workspace’s own documents follow, and the workspace’s own commit names neither path (0960)', async () => {
    const { h, dir } = await workspace();
    await make(h, 'plans/party.md', '# Party\n');
    const ref = spaceRef(dir);
    writeFileSync(join(dir, 'notes.md'), `${NOTES}\nSee [the party](plans/party.md).\n`);
    await h.host.serial((turn) => h.host.commitPaths(turn, ['notes.md'], 'Link the party'));
    const before = git(dir, 'rev-parse', 'HEAD');
    expect((await api(h, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'plans/party.md', to: 'plans/feast.md' }) })).status).toBe(200);
    // The link is written again, on the workspace's own branch, as its writer could read the file (the owner's choice).
    expect(git(dir, 'show', 'HEAD:notes.md')).toContain('[the party](plans/feast.md)');
    // Its commit says only that links followed: no message nor trailer naming either path.
    const said = git(dir, 'log', '--format=%B', `${before}..HEAD`);
    expect(said).toContain('Links follow a moved file');
    expect(said).not.toContain('party.md');
    expect(said).not.toContain('feast.md');
    expect(said).not.toContain('Kuraa-Moved');
    // The space's own commit says the move in full.
    expect(git(dir, 'log', '--format=%B', ref)).toContain('Rename plans/party.md to plans/feast.md');
    expect(git(dir, 'log', '--format=%B', ref)).toContain('Kuraa-Moved: "plans/party.md" "plans/feast.md"');
  });

  it('its own files, made beside it, go into its space', async () => {
    const { h, dir } = await workspace();
    expect((await api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'diary.md', content: '# Diary\n', private: true }) })).status).toBe(201);
    const ref = git(dir, 'for-each-ref', '--format=%(refname)', 'refs/spaces/').split('\n').find((r) => files(dir, r).includes('diary.md'))!;
    await make(h, 'diary.md.files/notes.md', 'Only mine.\n');
    expect(files(dir, ref)).toContain('diary.md.files/notes.md');
    expect(git(dir, 'log', '--format=%H', 'HEAD', '--', 'diary.md.files/')).toBe('');
    // Which history a new one of its own files is in: the document's, for whatever commits it (a notebook's drawings).
    const space = ref.split('/')[2];
    expect((await h.host.spaces.historyOf('diary.md.files/drawing.svg', 'main')).space).toBe(space);
    // A file of the workspace's own document's stays the workspace's.
    expect((await h.host.spaces.historyOf('notes.md.files/drawing.svg', 'main')).space).toBeNull();
  });
});
