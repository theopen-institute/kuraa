// A device's own data signed again once its key changes (0934): the others take a device's data only as signed by the
// key it signs with now, and a component whose files do not change publishes nothing again, so data published before a
// device's key changed was refused everywhere for good (Field Notes' code data, the trial, 2026-12-19). Real git, no
// network.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { DeviceData } from '../src/deviceData.js';
import { DATA, dataRefspec } from '../src/peers/data.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { commitSigner } from '../src/signing.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const SHELF = 'code';

interface Device { dir: string; key: string; signing: { publicKey: Buffer; secretKey: Buffer }; data: DeviceData; logged: string[] }

function device(name: string): Device {
  const dir = mkdtempSync(join(tmpdir(), `kuraa-resign-${name}-`));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  return { dir, key: randomBytes(32).toString('hex'), signing: crypto.keyPair(), data: null as unknown as DeviceData, logged: [] };
}

/** Syncing started on `d` (a DeviceData of its own, as each start makes), knowing the others by the keys they sign with now. */
function start(d: Device, all: Device[]): void {
  d.data = new DeviceData({
    git: repositoryAt(d.dir),
    myKey: d.key,
    signing: async () => d.signing,
    members: async () => all.filter((o) => o !== d).map((o) => ({ key: o.key, name: o.key.slice(0, 4) })),
    signerOf: async (key) => all.find((o) => o.key === key)?.signing.publicKey.toString('hex') ?? null,
    announce: () => undefined,
    log: (m) => d.logged.push(m),
  });
}

/** `to` fetches `from`'s data refs and takes what it may. */
async function take(to: Device, from: Device): Promise<string | null> {
  git(to.dir, 'fetch', '-q', '--prune', '--no-write-fetch-head', from.dir, dataRefspec('peer'));
  await to.data.adopt('peer', from.key);
  try {
    return git(to.dir, 'rev-parse', `${DATA}${SHELF}/${from.key}`);
  } catch {
    return null;
  }
}

describe('a device’s own data, once its key changes (0934)', () => {
  it('is signed again as syncing starts, its files as they were, so the others take it', async () => {
    const [a, b] = [device('a'), device('b')];
    const all = [a, b];
    start(a, all);
    start(b, all);
    b.data.shelf(SHELF, { maxBytes: 1024 * 1024 });
    const first =(await a.data.shelf(SHELF, { maxBytes: 1024 * 1024 }).publish([{ path: 'runs.json', content: Buffer.from('[1]') }]))!;
    expect(await take(b, a)).toBe(first);

    // A's key changes (its identity recovered); syncing starts again under it.
    a.signing = crypto.keyPair();
    start(a, all);
    const shelf = a.data.shelf(SHELF, { maxBytes: 1024 * 1024 });
    await a.data.settled();
    const now = git(a.dir, 'rev-parse', `${DATA}${SHELF}/${a.key}`);
    expect(now).not.toBe(first);
    expect(await commitSigner(repositoryAt(a.dir), now)).toBe(a.signing.publicKey.toString('hex'));
    expect(git(a.dir, 'rev-parse', `${now}^{tree}`)).toBe(git(a.dir, 'rev-parse', `${first}^{tree}`));
    expect(a.logged.some((m) => m.includes('signed again'))).toBe(true);

    // B, which knows A by its new key, takes it: the same files.
    start(b, all);
    b.data.shelf(SHELF, { maxBytes: 1024 * 1024 });
    expect(await take(b, a)).toBe(now);
    expect((await shelf.mine())!.files.map((f) => f.path)).toEqual(['runs.json']);

    // Started again under the same key: nothing signed again.
    start(a, all);
    a.data.shelf(SHELF, { maxBytes: 1024 * 1024 });
    await a.data.settled();
    expect(git(a.dir, 'rev-parse', `${DATA}${SHELF}/${a.key}`)).toBe(now);
  });
});
