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
import { createPerson } from '../src/peers/person.js';
import { startHost, type RunningHost } from '../src/index.js';

const NOTES = '---\ntitle: Field notes\n---\n\n# Day one\n\nThe tide was out.\n';
const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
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

const temp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-spaces-${name}-`));
  dirs.push(d);
  return d;
};

/** Ada's workspace, on her one device: plans/ read by her and Bo alone (a space of its own). */
async function workspace(): Promise<{ h: RunningHost; dir: string }> {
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
  const h = await startHost({ dir, timings: FAST, peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: ada } });
  hosts.push(h);
  await h.host.peers!.setPermissions('plans/', { read: [ada.id, bo.id] });
  return { h, dir };
}

const api = (h: RunningHost, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
const make = async (h: RunningHost, path: string, content: string) =>
  expect((await api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path, content }) })).status).toBe(201);
/** The one space's ref. */
const spaceRef = (dir: string) => git(dir, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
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
});
