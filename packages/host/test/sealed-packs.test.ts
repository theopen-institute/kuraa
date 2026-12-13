// Sealed pack logs between readers (0073, step 3a): each reader's device seals the moves of a space it reads in a pack
// log of its own, which the other readers' devices carry on the link and take in, beside plain git, on refs of their own:
// the same commits plain git brings. Nothing of the space is on the disk of the log's store as it was written.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { api, git, pair, until } from './peers-setup.js';
import type { RunningHost } from './kuraa-host.js';

/** A ref's commit, or '' where there is none. */
const refOr = (dir: string, ref: string) => {
  try {
    return git(dir, 'rev-parse', '--verify', '-q', ref);
  } catch {
    return '';
  }
};

/** Whether any file under a folder holds these bytes. */
function holds(dir: string, needle: Buffer): boolean {
  return readdirSync(dir).some((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? holds(p, needle) : readFileSync(p).includes(needle);
  });
}

const signerOf = async (h: RunningHost) => (await h.host.peers!.node.signingKeyNow()).publicKey.toString('hex');

describe('sealed pack logs (0073, step 3a)', () => {
  it('carry a space’s moves between its readers, sealed, the same commits as plain git brings', async () => {
    const { a, b, dirA, dirB } = await pair();
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    // Ada writes a plan and gives it to herself and Bo alone: a space of its own.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(spaceRef)![1]!;
    const sealedRef = (signer: string) => `refs/kuraa/sealed-spaces/${signer}/${space}/heads/main`;
    const [adaSigner, boSigner] = await Promise.all([signerOf(a), signerOf(b)]);

    // Ada's moves, sealed in her device's log, taken in on Bo's: the commit her space is at.
    await until(() => !!refOr(dirA, spaceRef) && refOr(dirB, sealedRef(adaSigner)) === refOr(dirA, spaceRef), 30_000, 'Ada’s sealed pack taken in on Bo’s device');
    // Plain git brought the same.
    await until(() => refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 30_000, 'the space on Bo’s device by plain git');

    // Bo changes it: his device seals it in a log of its own, which Ada's takes in, thin, on the commits it builds on.
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday. Bo brings cake.\n');
    await b.host.serial(() => b.host.commitPaths(['plan.md'], 'Cake'));
    await until(() => refOr(dirA, sealedRef(boSigner)) === refOr(dirB, spaceRef), 30_000, 'Bo’s sealed pack taken in on Ada’s device');
    expect(git(dirA, 'show', `${sealedRef(boSigner)}:plan.md`)).toContain('Bo brings cake');

    // Sealed where it is kept: no commit of the space, nor its branch's name, in the logs' store as written.
    const store = join(git(dirA, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'pack-logs');
    expect(holds(store, Buffer.from(refOr(dirA, spaceRef)))).toBe(false);
    expect(holds(store, Buffer.from('"refs"'))).toBe(false);
  }, 120_000);
});

describe('spaces brought in from sealed packs (0073, step 3b)', () => {
  it('bring a space to its readers by sealed packs alone, each change both ways, and one merge where both changed', async () => {
    // Plain git fetches branches alone here: a space comes by sealed packs or not at all.
    const sealedOnly = { net: { spacesSealedOnly: true } };
    const { a, b, dirA, dirB } = await pair(sealedOnly, sealedOnly);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    expect(spaceRef).toMatch(/^refs\/spaces\/[0-9a-f]{32}\/heads\/main$/);
    const plan = (dir: string) => (existsSync(join(dir, 'plan.md')) ? readFileSync(join(dir, 'plan.md'), 'utf8') : '');

    // Ada's plan in Bo's own space, and in his folder, from her sealed packs: plain git fetched none of it.
    await until(() => !!refOr(dirA, spaceRef) && refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 30_000, 'the space on Bo’s device by sealed packs');
    await until(() => plan(dirB).includes('Friday'), 15_000, 'the plan in Bo’s folder');
    expect(git(dirB, 'for-each-ref', 'refs/kuraa/peer-spaces/')).toBe('');

    // Bo's change, back in Ada's space and folder by his.
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday.\n\nBo brings cake.\n');
    await b.host.serial(() => b.host.commitPaths(['plan.md'], 'Cake'));
    await until(() => refOr(dirA, spaceRef) === refOr(dirB, spaceRef), 30_000, 'Bo’s change in Ada’s space');
    await until(() => plan(dirA).includes('Bo brings cake'), 15_000, 'Bo’s change in Ada’s folder');

    // Both change it at once: one of the two merges, the other takes the merge, and both end on the same commit.
    writeFileSync(join(dirA, 'plan.md'), '# The plan\n\nThe surprise party is on Friday.\n\nBo brings cake.\n');
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday.\n\nBo brings cake.\n\nAda brings candles.\n');
    await Promise.all([a.host.serial(() => a.host.commitPaths(['plan.md'], 'Title')), b.host.serial(() => b.host.commitPaths(['plan.md'], 'Candles'))]);
    await until(() => refOr(dirA, spaceRef) === refOr(dirB, spaceRef) && git(dirA, 'show', `${spaceRef}:plan.md`).includes('# The plan') && git(dirA, 'show', `${spaceRef}:plan.md`).includes('candles'), 45_000, 'both changes merged, the same on both devices');
    await until(() => plan(dirA).includes('candles') && plan(dirB).includes('# The plan'), 15_000, 'the merge in both folders');
    expect(git(dirB, 'for-each-ref', 'refs/kuraa/peer-spaces/')).toBe('');
  }, 150_000);
});

/** A device's pack-logs.json: its own logs by space, and others' by their key. */
type Snap = { at: number; blocks: number };
type Logs = { mine: Record<string, { binding: { core: string }; refs: Record<string, string>; snapshots?: Snap[] }>; theirs: Record<string, { binding: { space: string }; taken: number; snapshots?: Snap[] }> };
const logsOf = (dir: string): Logs => {
  const file = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'pack-logs.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Logs) : { mine: {}, theirs: {} };
};

describe('snapshots (0073, step 3c)', () => {
  it('make a whole space’s pack from time to time, keep the last two and the packs after, and start a reader new to it there', async () => {
    const sealedOnly = { net: { spacesSealedOnly: true } };
    const { a, b, dirA, dirB } = await pair(sealedOnly, sealedOnly);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    // Ada's plan, read by her alone for now: a space of its own, in a log of her device's.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(spaceRef)![1]!;
    const mine = () => logsOf(dirA).mine[space];
    await until(() => !!refOr(dirA, spaceRef) && mine()?.refs.main === refOr(dirA, spaceRef), 30_000, 'Ada’s first pack');
    // Her log's first pack is a snapshot: the whole space.
    expect(mine()!.snapshots).toEqual([expect.objectContaining({ at: 0 })]);

    // She changes it until her log has a second snapshot, and then twice more: packs after it.
    let line = 0;
    const change = async () => {
      line++;
      writeFileSync(join(dirA, 'plan.md'), `${readFileSync(join(dirA, 'plan.md'), 'utf8')}\nGuest ${line} brings a dish of their own, number ${line}.\n`);
      await a.host.serial(() => a.host.commitPaths(['plan.md'], `Guest ${line}`));
      await until(() => mine()?.refs.main === refOr(dirA, spaceRef), 30_000, `Ada’s pack of guest ${line}`);
    };
    while ((mine()!.snapshots ?? []).length < 2 && line < 40) await change();
    const [older, newer] = mine()!.snapshots!;
    expect(newer!.at).toBeGreaterThan(older!.at + 1 + older!.blocks);
    await change();
    await change();

    // Her device keeps the two snapshots and the packs after the newer, not the packs between.
    const core = mine()!.binding.core;
    const kept = (await a.host.peers!.node.sealedPacks.held(core))!;
    const between = (i: number) => i >= older!.at + 1 + older!.blocks && i < newer!.at;
    expect(kept.held.filter(between)).toEqual([]);
    for (let i = newer!.at; i < kept.length; i++) expect(kept.held).toContain(i);
    for (let i = older!.at; i <= older!.at + older!.blocks; i++) expect(kept.held).toContain(i);

    // She gives it to Bo too: his device starts at her latest snapshot and brings the whole space in from it.
    const latest = mine()!.snapshots!.at(-1)!.at;
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    await until(() => refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 45_000, 'the space on Bo’s device from Ada’s snapshot');
    expect(git(dirB, 'rev-list', '--count', spaceRef)).toBe(git(dirA, 'rev-list', '--count', spaceRef));
    // He started at a snapshot of hers, that one or a later (the audience's change may have moved the space again).
    const start = logsOf(dirB).theirs[core]!.snapshots![0]!.at;
    expect(start).toBeGreaterThanOrEqual(latest);
    expect(mine()!.snapshots!.map((s) => s.at)).toContain(start);
    // Nothing of her log before that snapshot was fetched to his.
    const his = (await b.host.peers!.node.sealedPacks.held(core))!;
    expect(his.held.filter((i) => i < start)).toEqual([]);
  }, 180_000);
});
