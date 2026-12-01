// Spaces (0066, 0069): what is written for fewer people is never committed for
// more, whatever fails on the way or comes from elsewhere. One device of a
// workspace, on a local DHT, its owner and one other person reading plans/.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pandocMarkdown } from '@kuraa/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa/session/testing';
import type { HostFeature } from '@kuraa/feature-kit/host';
import { marksFeature } from '@kuraa/feature-example';
import { createPerson, type Person } from '../src/peers/person.js';
import { startHost, type RunningHost } from '../src/index.js';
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
async function workspace(features: HostFeature[] = []): Promise<{ h: RunningHost; dir: string; ada: Person; bo: Person }> {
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
  const h = await startHost({ dir, features, timings: FAST, peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: ada } });
  hosts.push(h);
  await h.host.peers!.setPermissions('plans/', { read: [ada.id, bo.id] });
  return { h, dir, ada, bo };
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
    await h.host.serial(() => h.host.commitPaths(['plans/party.md'], 'Friday'));
    expect(git(dir, 'ls-tree', ref, 'plans/party.md')).toMatch(/^100755 blob /);
    // A link put in its place, to a file elsewhere on this computer: refused, and nothing of that file goes to the space.
    const elsewhere = temp('elsewhere');
    writeFileSync(join(elsewhere, 'secret.txt'), 'The key is under the mat.\n');
    rmSync(join(dir, 'plans/party.md'));
    symlinkSync(join(elsewhere, 'secret.txt'), join(dir, 'plans/party.md'));
    await expect(h.host.serial(() => h.host.commitPaths(['plans/party.md'], 'Linked'))).rejects.toThrow(/not a plain file/);
    expect(git(dir, 'show', `${ref}:plans/party.md`)).toBe('# Party\n\nOn Friday.');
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
});
