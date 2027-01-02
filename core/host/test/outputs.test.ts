// Run outputs shared between devices (0058): published as a signed commit of the
// device's own ref on the `code` shelf of its device data (0319), outside the
// branches; fetched, checked and taken by the others; cleared everywhere from
// anywhere. Two repositories, real git, no network.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import type { RunRecord } from '@kuraa-writer/run-kit';
import { commitSigner } from '../src/signing.js';
import { MAX_LIVE_BYTES, MAX_OUTPUTS_BYTES, MAX_SHARED_BYTES, OUTPUTS_SHELF, SharedOutputs, readRun, type SharedOutputsDeps } from '@kuraa-writer/code';
import type { Json } from '@kuraa-writer/host-kit';
import { DeviceData, type DeviceDataDeps } from '../src/deviceData.js';
import { DATA, dataRefspec, fetchedFrom, type LiveFrame } from '../src/peers/data.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { partScheduler } from '../src/scheduler.js';
import { SPEND } from '@kuraa-writer/feature-kit';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const PLOT = randomBytes(2048).toString('base64');
const DOC = 'reports/analysis.Rmd';
/** Where a device's outputs are, here. */
const OUTPUTS = `${DATA}${OUTPUTS_SHELF}/`;

function run(id: string, code: string, extra: Partial<RunRecord> = {}): RunRecord {
  return {
    id, path: DOC, chunk: { label: null, index: 0, codeHash: code }, engine: 'r', state: 'done',
    outputs: [{ type: 'text', text: `[1] ${code}\n` }],
    basis: { session: 's1', steps: [{ label: 'setup', index: 0, codeHash: 'h0', complete: true }] },
    madeFrom: { commit: 'c'.repeat(40), spaces: [{ id: 'a'.repeat(32), commit: 'd'.repeat(40) }], uncommitted: ['data.csv'] },
    by: { name: 'Ada', color: '#d33' }, queuedAt: '2026-11-20T10:00:00.000Z', finishedAt: '2026-11-20T10:00:01.000Z', ms: 900, ...extra,
  };
}

interface Device {
  dir: string;
  key: string;
  signing: { publicKey: Buffer; secretKey: Buffer };
  cache: { path: string; runs: RunRecord[] }[];
  changes: { path: string; added: RunRecord[]; removed: string[] }[];
  announced: number;
  /** What it sent as it happened (0062), and to whom: devices with `path` open, or (null) every one. */
  sent: { frame: LiveFrame; path: string | null }[];
  data: DeviceData;
  out: SharedOutputs;
  members: { key: string; name: string }[];
}

function device(name: string): Device {
  const dir = mkdtempSync(join(tmpdir(), `kuraa-outputs-${name}-`));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, '-c', 'user.name=T', '-c', 'user.email=t@example.org', 'commit', '-q', '--allow-empty', '-m', 'Initial');
  const d = { dir, key: randomBytes(32).toString('hex'), signing: crypto.keyPair(), cache: [], changes: [], announced: 0, members: [], sent: [] } as unknown as Device;
  return d;
}

/** Each device knows the others as members, signing with their keys; each one's outputs started. */
function connect(...devices: Device[]): Promise<void> {
  return connectWith({}, ...devices);
}

async function connectWith(opts: { data?: Partial<DeviceDataDeps>; out?: Partial<SharedOutputsDeps> }, ...devices: Device[]): Promise<void> {
  for (const d of devices) {
    d.members = devices.filter((o) => o !== d).map((o) => ({ key: o.key, name: o === devices[0] ? 'ada-laptop' : `device-${o.key.slice(0, 4)}` }));
    d.data = new DeviceData({
      git: repositoryAt(d.dir),
      myKey: d.key,
      signing: async () => d.signing,
      members: async () => d.members,
      signerOf: async (key) => devices.find((o) => o.key === key)?.signing.publicKey.toString('hex') ?? null,
      announce: () => d.announced++,
      live: (_shelf, frame, path) => d.sent.push({ frame, path }),
      // Each device a person's, Ada, who may change every document, unless a test says otherwise (0978).
      whose: async (key, paths) => (devices.some((o) => o.key === key) ? { person: `person-${key.slice(0, 8)}`, name: 'Ada', mayChange: [...paths] } : null),
      log: () => undefined,
      ...opts.data,
    });
    d.out = new SharedOutputs({
      shelf: d.data.shelf(OUTPUTS_SHELF, { maxBytes: MAX_OUTPUTS_BYTES }),
      kept: memoryKept(),
      cached: async () => d.cache,
      pending: () => [],
      forget: async (ids) => {
        const out: { path: string; ids: string[] }[] = [];
        for (const c of d.cache) {
          const gone = c.runs.filter((r) => ids.has(r.id)).map((r) => r.id);
          c.runs = c.runs.filter((r) => !ids.has(r.id));
          if (gone.length) out.push({ path: c.path, ids: gone });
        }
        return out;
      },
      changed: (path, added, removed) => d.changes.push({ path, added, removed }),
      log: () => undefined,
      serial: partScheduler(() => SPEND, () => undefined).serial(),
      publishMs: 60_000,
      ...opts.out,
    });
    await d.out.start();
  }
}

/** What a feature keeps on its device (WorkspaceContext.kept), in memory. */
function memoryKept(): SharedOutputsDeps['kept'] {
  const kept = new Map<string, string>();
  return (name) => ({
    read: async () => kept.get(name) ?? null,
    write: async (text) => void kept.set(name, text),
    json: async () => (kept.has(name) ? (JSON.parse(kept.get(name)!) as Json) : null),
    setJson: async (value) => void kept.set(name, JSON.stringify(value)),
    remove: async () => void kept.delete(name),
  });
}

/** `to` takes the outputs it fetched from `remote` (key `from`), as peers does, once its outputs have read them. */
async function adopt(to: Device, remote: string, from: string): Promise<void> {
  await to.data.adopt(remote, from);
  await to.out.settled();
}

/** Whether `to` lacks `from`'s outputs at `oid`. */
const lacks = (to: Device, from: Device, oid: string) => to.data.lacks({ [`${OUTPUTS_SHELF}/${from.key}`]: oid });

/** What `from` sent as it happened, taken by `to` (as over the link: the link says who sent it), and forgotten. */
async function deliver(from: Device, to: Device): Promise<void> {
  for (const { frame } of from.sent.splice(0)) await to.out.receive(from.key, frame);
}

/** `to` fetches `from`'s outputs refs, as peers do (node.ts), under the remote name `as`. */
function fetchInto(to: Device, from: Device, as = 'peer'): void {
  git(to.dir, 'fetch', '-q', '--prune', '--no-write-fetch-head', from.dir, dataRefspec(as));
}

describe('shared run outputs', () => {
  it('publish a device’s cache as a signed commit with no parent, outside the branches, one blob per plot', async () => {
    const [a, b] = [device('a'), device('b')];
    await connect(a, b);
    const image = { type: 'image' as const, mime: 'image/png', data: PLOT, width: 400, height: 300 };
    a.cache = [{ path: DOC, runs: [run('r1', 'x', { outputs: [image] }), run('r2', 'y', { outputs: [{ type: 'text', text: 'y' }, image] })] }];
    const oid = await a.out.publishNow();
    expect(oid).toMatch(/^[0-9a-f]{40}$/);
    expect(git(a.dir, 'rev-parse', `${OUTPUTS}${a.key}`)).toBe(oid);
    // No parent, signed by this device's key, and not a branch.
    expect(git(a.dir, 'rev-list', '--count', oid!)).toBe('1');
    expect(await commitSigner(repositoryAt(a.dir), oid!)).toBe(a.signing.publicKey.toString('hex'));
    expect(git(a.dir, 'branch', '-a', '--format=%(refname)')).toBe('refs/heads/main');
    // Two runs, one plot, as its bytes.
    const sha = createHash('sha256').update(Buffer.from(PLOT, 'base64')).digest('hex');
    const docDir = createHash('sha1').update(DOC).digest('hex');
    expect(git(a.dir, 'ls-tree', '-r', '--name-only', oid!).split('\n').sort()).toEqual([`images/${sha}`, `runs/${docDir}/r1.json`, `runs/${docDir}/r2.json`]);
    expect(execFileSync('git', ['cat-file', 'blob', `${oid}:images/${sha}`], { cwd: a.dir }).toString('base64')).toBe(PLOT);
    expect(a.announced).toBe(1);
    // Nothing changed: nothing published.
    expect(await a.out.publishNow()).toBeNull();
    // A new run replaces the commit; the plot already written is named, not written again.
    a.cache[0]!.runs.push(run('r3', 'z'));
    const next = await a.out.publishNow();
    expect(next).not.toBe(oid);
    expect(git(a.dir, 'rev-list', '--count', next!)).toBe('1');
    expect(git(a.dir, 'rev-parse', `${next}:images/${sha}`)).toBe(git(a.dir, 'rev-parse', `${oid}:images/${sha}`));
    // Each signed as it was made: no commit left beside it unsigned (0613 2B), but the branch's own.
    const loose = readdirSync(join(a.dir, '.git', 'objects')).filter((d) => /^[0-9a-f]{2}$/.test(d)).flatMap((d) => readdirSync(join(a.dir, '.git', 'objects', d)).map((f) => d + f));
    const commits = loose.filter((o) => git(a.dir, 'cat-file', '-t', o) === 'commit');
    expect(commits.sort()).toEqual([git(a.dir, 'rev-parse', 'main'), oid!, next!].sort());
  });

  it('let another device fetch and take them, shown with the device they ran on and their plots, and tell who has the document open', async () => {
    const [a, b] = [device('a'), device('b')];
    await connect(a, b);
    a.cache = [{ path: DOC, runs: [run('r1', 'x', { outputs: [{ type: 'text', text: 'hi' }, { type: 'image', mime: 'image/png', data: PLOT, width: 4, height: 3 }] })] }];
    const oid = (await a.out.publishNow())!;
    expect(await lacks(b, a, oid)).toBe(true);
    fetchInto(b, a);
    expect(await lacks(b, a, oid)).toBe(false); // fetched: the commit is here
    await adopt(b, 'peer', a.key);
    expect(git(b.dir, 'rev-parse', `${OUTPUTS}${a.key}`)).toBe(oid);
    const runs = await b.out.runs(DOC);
    expect(runs).toEqual([{ ...a.cache[0]!.runs[0], device: 'ada-laptop' }]);
    expect(b.changes).toEqual([{ path: DOC, added: runs, removed: [] }]);
    expect(await b.out.runs('other.Rmd')).toEqual([]);
    // Taking the same again changes nothing.
    await adopt(b, 'peer', a.key);
    expect(b.changes).toHaveLength(1);
  });

  it('pass on a device’s outputs through another, keeping only the newest, and only if signed by that device', async () => {
    const [a, b, c] = [device('a'), device('b'), device('c')];
    await connect(a, b, c);
    a.cache = [{ path: DOC, runs: [run('r1', 'x')] }];
    const first = (await a.out.publishNow())!;
    fetchInto(b, a, 'ada');
    await adopt(b, 'ada', a.key);
    // C hears of A's outputs from B: signed by A, so taken.
    fetchInto(c, b, 'bee');
    await adopt(c, 'bee', b.key);
    expect((await c.out.runs(DOC)).map((r) => r.id)).toEqual(['r1']);

    // A publishes again, a second later; C takes it from A directly, then B passes on the older one: kept out.
    await new Promise((r) => setTimeout(r, 1100));
    a.cache[0]!.runs = [run('r2', 'x2')];
    const second = (await a.out.publishNow())!;
    fetchInto(c, a, 'ada');
    await adopt(c, 'ada', a.key);
    fetchInto(c, b, 'bee');
    await adopt(c, 'bee', b.key);
    expect(git(c.dir, 'rev-parse', `${OUTPUTS}${a.key}`)).toBe(second);
    expect((await c.out.runs(DOC)).map((r) => r.id)).toEqual(['r2']);
    expect(first).not.toBe(second);

    // B makes outputs of its own, and passes them on as if they were A's: not signed by A, not taken.
    b.cache = [{ path: DOC, runs: [run('forged', 'x')] }];
    const bees = (await b.out.publishNow())!;
    git(b.dir, 'update-ref', `${fetchedFrom('ada')}${OUTPUTS_SHELF}/${a.key}`, bees);
    git(c.dir, 'fetch', '-q', '--no-write-fetch-head', b.dir, `+${fetchedFrom('ada')}*:${fetchedFrom('bee')}*`);
    await adopt(c, 'bee', b.key);
    expect(git(c.dir, 'rev-parse', `${OUTPUTS}${a.key}`)).toBe(second);
    expect((await c.out.runs(DOC)).map((r) => r.id)).toEqual(['r2']);
  });

  it('clear another device’s output everywhere: hidden here at once, and forgotten by the device that made it', async () => {
    const [a, b] = [device('a'), device('b')];
    await connect(a, b);
    a.cache = [{ path: DOC, runs: [run('r1', 'x'), run('r2', 'y', { chunk: { label: null, index: 1, codeHash: 'y' } })] }];
    await a.out.publishNow();
    fetchInto(b, a);
    await adopt(b, 'peer', a.key);
    // Cleared on B: gone from what B shows, and said in B's outputs.
    expect(await b.out.hide(DOC, { label: null, index: 0, codeHash: 'x' })).toEqual(['r1']);
    expect((await b.out.runs(DOC)).map((r) => r.id)).toEqual(['r2']);
    expect(await b.out.hidden()).toEqual(new Set(['r1']));
    const bees = (await b.out.publishNow())!;
    expect(JSON.parse(git(b.dir, 'cat-file', 'blob', `${bees}:hidden.json`))).toEqual({ ids: ['r1'] });
    // A takes B's outputs, and forgets the run B's person cleared: whoever has the document open there is told.
    fetchInto(a, b);
    await adopt(a, 'peer', b.key);
    expect(a.cache[0]!.runs.map((r) => r.id)).toEqual(['r2']);
    expect(a.changes).toContainEqual({ path: DOC, added: [], removed: ['r1'] });
    // Clearing a whole document hides every run of it another device made.
    expect(await b.out.hide(DOC)).toEqual(['r2']);
    expect(await b.out.runs(DOC)).toEqual([]);
  });

  it('drop the outputs of a device no longer in the workspace', async () => {
    const [a, b] = [device('a'), device('b')];
    await connect(a, b);
    a.cache = [{ path: DOC, runs: [run('r1', 'x')] }];
    await a.out.publishNow();
    fetchInto(b, a);
    await adopt(b, 'peer', a.key);
    b.members = [];
    await adopt(b, 'peer', a.key);
    expect(git(b.dir, 'for-each-ref', DATA)).toBe('');
    expect(await b.out.runs(DOC)).toEqual([]);
    expect(b.changes.at(-1)).toEqual({ path: DOC, added: [], removed: ['r1'] });
  });

  it('take what a run was made from only in its own shape (0081)', () => {
    const r = run('r1', 'x');
    expect(readRun(r, new Map())?.madeFrom).toEqual(r.madeFrom);
    expect(readRun({ ...r, madeFrom: { ...r.madeFrom, commit: 'HEAD~1' } }, new Map())).toMatchObject({ id: 'r1' });
    expect(readRun({ ...r, madeFrom: { ...r.madeFrom, commit: 'HEAD~1' } }, new Map())?.madeFrom).toBeUndefined();
  });

  it('publish the newest runs first, up to a limit', async () => {
    const [a] = [device('a')];
    await connect(a);
    const big = Buffer.alloc(Math.floor(MAX_SHARED_BYTES * 0.6)).toString('base64').slice(0, Math.floor(MAX_SHARED_BYTES * 0.6));
    a.cache = [{
      path: DOC, runs: [
        run('old', 'x', { outputs: [{ type: 'text', text: big }], finishedAt: '2026-11-01T00:00:00.000Z' }),
        run('new', 'y', { outputs: [{ type: 'text', text: big }], finishedAt: '2026-11-02T00:00:00.000Z' }),
        run('small', 'z', { finishedAt: '2026-10-01T00:00:00.000Z' }),
      ],
    }];
    const oid = (await a.out.publishNow())!;
    expect(git(a.dir, 'ls-tree', '-r', '--name-only', oid).split('\n').map((p) => p.split('/').pop()).sort()).toEqual(['new.json', 'small.json']);
  });
});

describe('whose clearing counts, and who a run is by (0978)', () => {
  it('count another device’s clearing only where its person may change the document, and show a run as by its device’s person, not as it says', async () => {
    const [a, b, c] = [device('a'), device('b'), device('c')];
    // A's person is Ada, B's may only read the document, C's may change it.
    const people = new Map([[a.key, 'Ada'], [b.key, 'Bea'], [c.key, 'Cy']]);
    await connectWith({ data: { whose: async (key, paths) => (people.has(key) ? { person: `person-${key.slice(0, 8)}`, name: people.get(key)!, mayChange: key === b.key ? [] : [...paths] } : null) } }, a, b, c);
    const by = { name: 'Mallory', color: '#123456' };
    a.cache = [{ path: DOC, runs: [run('r1', 'x', { by }), run('r2', 'y', { by, chunk: { label: null, index: 1, codeHash: 'y' } })] }];
    await a.out.publishNow();
    fetchInto(b, a);
    await adopt(b, 'peer', a.key);
    fetchInto(c, a);
    await adopt(c, 'peer', a.key);
    // A's runs say they are Mallory's: shown as by A's person, in the colour they came with.
    expect((await b.out.runs(DOC)).map((r) => [r.id, r.by])).toEqual([['r1', { name: 'Ada', color: '#123456' }], ['r2', { name: 'Ada', color: '#123456' }]]);
    expect(b.changes.at(-1)!.added.map((r) => r.by.name)).toEqual(['Ada', 'Ada']);

    // One A ran for C (1159): by C's person, on A's word; for a device no one here knows, by A's.
    a.cache.push({ path: 'other.Rmd', runs: [run('r3', 'z', { path: 'other.Rmd', by, askedFrom: c.key }), run('r4', 'z', { path: 'other.Rmd', by, askedFrom: 'f'.repeat(64) })] });
    await a.out.publishNow();
    fetchInto(b, a);
    await adopt(b, 'peer', a.key);
    expect((await b.out.runs('other.Rmd')).map((r) => [r.id, r.by.name])).toEqual([['r3', 'Cy'], ['r4', 'Ada']]);

    // B clears r1: hidden on B, but its clearing counts nowhere else, as it happens or once published.
    expect(await b.out.hide(DOC, { label: null, index: 0, codeHash: 'x' })).toEqual(['r1']);
    expect((await b.out.runs(DOC)).map((r) => r.id)).toEqual(['r2']);
    await deliver(b, a);
    await b.out.publishNow();
    fetchInto(a, b, 'bee');
    await adopt(a, 'bee', b.key);
    fetchInto(c, b, 'bee');
    await adopt(c, 'bee', b.key);
    expect(a.cache[0]!.runs.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect((await c.out.runs(DOC)).map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(await c.out.hidden()).toEqual(new Set());

    // C clears r2: its person may change the document, so A forgets it, and B stops showing it.
    expect(await c.out.hide(DOC, { label: null, index: 1, codeHash: 'y' })).toEqual(['r2']);
    await c.out.publishNow();
    fetchInto(a, c, 'cy');
    await adopt(a, 'cy', c.key);
    expect(a.cache[0]!.runs.map((r) => r.id)).toEqual(['r1']);
    fetchInto(b, c, 'cy');
    await adopt(b, 'cy', c.key);
    expect(await b.out.runs(DOC)).toEqual([]);
  });
});

describe('run outputs as they happen (0062)', () => {
  const image = { type: 'image' as const, mime: 'image/png', data: PLOT, width: 4, height: 3 };

  it('send a run as it goes, its plots as bytes, to the devices with its document open; shown there at once, with the device it runs on', async () => {
    const [a, b] = [device('a'), device('b')];
    await connect(a, b);
    const queued = run('r1', 'x', { state: 'queued', outputs: [], finishedAt: null, ms: null });
    a.out.ran(queued);
    a.out.ran({ ...queued, state: 'running' });
    expect(a.sent.map((s) => [s.path, (s.frame.meta.run as RunRecord).state])).toEqual([[DOC, 'queued'], [DOC, 'running']]);
    await deliver(a, b);
    // Under way there: said, and listed among the document's runs waiting, never among its outputs.
    expect(b.changes.map((c) => c.added.map((r) => [r.id, r.state, r.device]))).toEqual([[['r1', 'queued', 'ada-laptop']], [['r1', 'running', 'ada-laptop']]]);
    expect((await b.out.pending(DOC)).map((r) => [r.id, r.device])).toEqual([['r1', 'ada-laptop']]);
    expect(await b.out.runs(DOC)).toEqual([]);

    const done = run('r1', 'x', { outputs: [{ type: 'text', text: 'hi' }, image, image] });
    a.out.ran(done);
    const { frame } = a.sent[0]!;
    expect(frame.data).toHaveLength(1); // one plot, shown twice, sent once
    expect(Buffer.from(frame.data[0]!).toString('base64')).toBe(PLOT);
    expect(JSON.stringify(frame.meta)).not.toContain(PLOT);
    await deliver(a, b);
    expect(await b.out.pending(DOC)).toEqual([]);
    expect(await b.out.runs(DOC)).toEqual([{ ...done, device: 'ada-laptop' }]);
    expect(b.changes.at(-1)).toEqual({ path: DOC, added: [{ ...done, device: 'ada-laptop' }], removed: [] });
  });

  it('keep what came as it happened until a commit of that device holds it, then show it once', async () => {
    const [a, b] = [device('a'), device('b')];
    await connect(a, b);
    const r1 = run('r1', 'x', { outputs: [image], finishedAt: new Date().toISOString() });
    a.out.ran(r1);
    await deliver(a, b);
    expect(b.changes).toHaveLength(1);
    // The commit holds it: nothing new to say, and shown once.
    a.cache = [{ path: DOC, runs: [r1] }];
    await a.out.publishNow();
    fetchInto(b, a);
    await adopt(b, 'peer', a.key);
    expect(b.changes).toHaveLength(1);
    expect(await b.out.runs(DOC)).toEqual([{ ...r1, device: 'ada-laptop' }]);
    // A run that finished just after the commit was made, and came as it happened, stays until the next.
    const r2 = run('r2', 'y', { chunk: { label: null, index: 1, codeHash: 'y' }, finishedAt: new Date(Date.now() + 5000).toISOString() });
    a.out.ran(r2);
    await deliver(a, b);
    expect((await b.out.runs(DOC)).map((r) => r.id).sort()).toEqual(['r1', 'r2']);
  });

  it('let go of a run that came as it happened once a later commit shows it gone there', async () => {
    const [a, b] = [device('a'), device('b')];
    await connect(a, b);
    a.out.ran(run('old', 'x', { finishedAt: '2026-11-01T00:00:00.000Z' }));
    await deliver(a, b);
    a.cache = [{ path: DOC, runs: [run('other', 'y')] }];
    await a.out.publishNow();
    fetchInto(b, a);
    await adopt(b, 'peer', a.key);
    expect((await b.out.runs(DOC)).map((r) => r.id)).toEqual(['other']);
    expect(b.changes.at(-1)).toMatchObject({ removed: ['old'] });
  });

  it('clear at once on the devices connected: a device’s own runs (gone), and another’s (hidden, and forgotten by the one that made it)', async () => {
    const [a, b] = [device('a'), device('b')];
    await connect(a, b);
    a.cache = [{ path: DOC, runs: [run('r1', 'x'), run('r2', 'y', { chunk: { label: null, index: 1, codeHash: 'y' } })] }];
    await a.out.publishNow();
    fetchInto(b, a);
    await adopt(b, 'peer', a.key);
    // A's person clears r1 there: B stops showing it at once, though A's commit still holds it.
    a.out.cleared(['r1']);
    expect(a.sent.at(-1)!.path).toBeNull();
    await deliver(a, b);
    expect((await b.out.runs(DOC)).map((r) => r.id)).toEqual(['r2']);
    expect(b.changes.at(-1)).toEqual({ path: DOC, added: [], removed: ['r1'] });
    // B's person clears r2: A forgets it at once.
    expect(await b.out.hide(DOC, { label: null, index: 1, codeHash: 'y' })).toEqual(['r2']);
    expect(b.sent.at(-1)).toEqual({ frame: { meta: { op: 'hide', ids: ['r2'] }, data: [] }, path: null });
    await deliver(b, a);
    expect(a.cache[0]!.runs.map((r) => r.id)).toEqual(['r1']);
    expect(a.changes).toContainEqual({ path: DOC, added: [], removed: ['r2'] });
  });

  it('stop showing a device’s runs under way once it goes, or once cancelled', async () => {
    const [a, b] = [device('a'), device('b')];
    await connect(a, b);
    a.out.ran(run('r1', 'x', { state: 'running', outputs: [], finishedAt: null }));
    a.out.ran(run('r2', 'y', { state: 'queued', outputs: [], finishedAt: null }));
    await deliver(a, b);
    a.out.ran(run('r2', 'y', { state: 'cancelled', outputs: [], finishedAt: null }));
    await deliver(a, b);
    expect(b.changes.at(-1)).toEqual({ path: DOC, added: [], removed: ['r2'] });
    b.out.disconnected(a.key);
    expect(b.changes.at(-1)).toEqual({ path: DOC, added: [], removed: ['r1'] });
    expect(await b.out.pending(DOC)).toEqual([]);
  });

  it('still show a run asked of two devices under one id, once the first stops it or goes (1000 A11)', async () => {
    const [b, a, c] = [device('b'), device('a'), device('c')];
    await connect(b, a, c);
    const running = (id: string) => run(id, 'x', { state: 'running', outputs: [], finishedAt: null });
    for (const d of [a, c]) for (const id of ['r1', 'r2']) d.out.ran(running(id));
    await deliver(a, b);
    await deliver(c, b);
    const said = b.changes.length;
    a.out.ran({ ...running('r1'), state: 'cancelled' });
    await deliver(a, b);
    b.out.disconnected(a.key);
    expect(b.changes).toHaveLength(said);
    // The last to have it: gone with it.
    b.out.disconnected(c.key);
    expect(b.changes.at(-1)).toEqual({ path: DOC, added: [], removed: ['r1', 'r2'] });
  });

  it('take runs only from a member, about its own, well formed; and send by git alone a run too large', async () => {
    const [a, b, stranger] = [device('a'), device('b'), device('s')];
    await connect(a, b);
    // From a device not in the workspace: not taken.
    await b.out.receive(stranger.key, { meta: { op: 'run', run: run('x1', 'x') }, data: [] });
    // A plot it does not carry, or a state no run has: not taken.
    await b.out.receive(a.key, { meta: { op: 'run', run: { ...run('x2', 'x'), outputs: [{ ...image, data: '', blob: 'f'.repeat(64) }] } }, data: [] });
    await b.out.receive(a.key, { meta: { op: 'run', run: { ...run('x3', 'x'), state: 'exploded' } }, data: [] });
    expect(await b.out.runs(DOC)).toEqual([]);
    expect(b.changes).toEqual([]);
    // Too large to send as it happened: left to git.
    a.out.ran(run('big', 'x', { outputs: [{ type: 'text', text: 'x'.repeat(MAX_LIVE_BYTES) }] }));
    expect(a.sent).toEqual([]);
  });

  // The audit of 2026-12: a run as it happened was bounded by its sender alone, and a device's kept so only by their
  // number: 500 frames of 16 MiB from one member, some 8 GB, were all kept.
  it('keep no more of a device’s than it could publish, and no run larger than one is sent', async () => {
    const [a, b, c] = [device('a'), device('b'), device('c')];
    await connect(a, b, c);
    // Larger than a device of this kuraa sends one: not taken.
    await b.out.receive(a.key, { meta: { op: 'run', run: run('huge', 'x', { outputs: [{ type: 'text', text: 'x'.repeat(MAX_LIVE_BYTES) }] }) }, data: [] });
    expect(await b.out.runs(DOC)).toEqual([]);
    // Many just under it, each newer: no more than a commit of its holds is kept, the newest.
    const text = 'x'.repeat(MAX_LIVE_BYTES - 4096);
    const at = (i: number) => new Date(Date.UTC(2026, 10, 20, 10, 0, i)).toISOString();
    for (let i = 0; i < 20; i++) await b.out.receive(a.key, { meta: { op: 'run', run: run(`r${i}`, `c${i}`, { outputs: [{ type: 'text', text }], finishedAt: at(i) }) }, data: [] });
    const kept = (await b.out.runs(DOC)).map((r) => r.id);
    expect(kept.length * MAX_LIVE_BYTES).toBeLessThanOrEqual(MAX_SHARED_BYTES + MAX_LIVE_BYTES);
    expect(kept.length).toBeGreaterThan(1);
    expect(kept).toContain('r19');
    expect(kept).not.toContain('r0');
    // Runs under way: none past those bytes either, and none keeps outputs (they come once it finishes).
    const long = 'p'.repeat(1024 * 1024);
    for (let i = 0; i < 100; i++) await c.out.receive(a.key, { meta: { op: 'run', run: run(`q${i}`, `c${i}`, { path: `${long}${i}`, state: 'running', finishedAt: null }) }, data: [] });
    const under = (await Promise.all(Array.from({ length: 100 }, (_, i) => c.out.pending(`${long}${i}`)))).flat();
    expect(under.length).toBeGreaterThan(0);
    expect(under.length).toBeLessThan(64);
    expect(under.every((r) => r.outputs.length === 0)).toBe(true);
  });

  // The audit of 2026-12: each run of a commit was read up to 32 MiB, any number of them, in one go, at each adopt and
  // every start: a commit of a few compressible ones made every device read gigabytes.
  it('take no outputs commit holding more than a device publishes, reading none of it, and not fetch it again', async () => {
    const [a, b] = [device('a'), device('b')];
    // Its signing key not said: taken from the device itself, as for one that has not said it (adopt).
    await connectWith({ data: { signerOf: async () => null } }, a, b);
    const docDir = createHash('sha1').update(DOC).digest('hex');
    const index = join(a.dir, '.git', 'outputs-index');
    const env = { ...process.env, GIT_INDEX_FILE: index };
    for (let i = 0; i < 3; i++) {
      const json = JSON.stringify(run(`big${i}`, `c${i}`, { outputs: [{ type: 'text', text: 'x'.repeat(25 * 1024 * 1024) }] }));
      const oid = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: a.dir, input: json, encoding: 'utf8', env }).trim();
      execFileSync('git', ['update-index', '--add', '--cacheinfo', `100644,${oid},runs/${docDir}/big${i}.json`], { cwd: a.dir, env });
    }
    const tree = execFileSync('git', ['write-tree'], { cwd: a.dir, encoding: 'utf8', env }).trim();
    const oid = execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.org', 'commit-tree', tree, '-m', 'Outputs'], { cwd: a.dir, encoding: 'utf8' }).trim();
    git(a.dir, 'update-ref', `${OUTPUTS}${a.key}`, oid);
    fetchInto(b, a);
    await adopt(b, 'peer', a.key);
    expect(await b.out.runs(DOC)).toEqual([]);
    expect(await lacks(b, a, oid)).toBe(false);
  });

  it('publish soon after a first change, and then no sooner than a gap after the last', async () => {
    const [a] = [device('a')];
    // A gap long enough that noticing the first publish (a git process every 20 ms, slow on a busy runner) seldom
    // takes it all; the check that the second waits holds only while the gap can't have passed.
    const GAP = 1500;
    await connectWith({ out: { publishMs: 20, gapMs: GAP } }, a);
    a.cache = [{ path: DOC, runs: [run('r1', 'x')] }];
    const asked = Date.now();
    a.out.publish();
    // Waited for, not timed: on a busy computer (all the tests at once) a publish takes longer than on an idle one.
    const ref = () => (execFileSync('git', ['rev-parse', '-q', '--verify', `${OUTPUTS}${a.key}`], { cwd: a.dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null);
    const settle = async (test: () => boolean) => {
      for (const end = Date.now() + 5000 + GAP; Date.now() < end && !test();) await new Promise((r) => setTimeout(r, 20));
    };
    await settle(() => { try { return !!ref(); } catch { return false; } });
    const first = git(a.dir, 'rev-parse', `${OUTPUTS}${a.key}`);
    a.cache[0]!.runs.push(run('r2', 'y', { chunk: { label: null, index: 1, codeHash: 'y' } }));
    a.out.publish();
    // Not sooner than the gap after the last publish, which began no sooner than it was asked for.
    await new Promise((r) => setTimeout(r, 30));
    const now = git(a.dir, 'rev-parse', `${OUTPUTS}${a.key}`);
    if (Date.now() < asked + GAP) expect(now).toBe(first);
    await settle(() => git(a.dir, 'rev-parse', `${OUTPUTS}${a.key}`) !== first);
    expect(git(a.dir, 'rev-parse', `${OUTPUTS}${a.key}`)).not.toBe(first);
    a.out.close();
  });
});
