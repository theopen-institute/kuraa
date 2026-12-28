// Sealed refs between readers (0868, step 4): in a workspace that chose them, a space comes to its readers by each
// device's chain alone, opened and taken in as a pack log's packs were, and brought into the space; no pack log is
// written there.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NodeHistory } from '../src/peers/nodeHistory.js';
import { makeEpoch } from '../src/peers/spaceKeys.js';
import { api, git, pair, signingKeyFor, start, until } from './peers-setup.js';

/** A ref's commit, or '' where there is none. */
const refOr = (dir: string, ref: string) => {
  try {
    return git(dir, 'rev-parse', '--verify', '-q', ref);
  } catch {
    return '';
  }
};

/** The logs a device wrote of its own (pack-logs.json's `mine`): none where its workspace chose sealed refs. */
const ownLogs = (dir: string): Record<string, unknown> => {
  const file = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs.json');
  return existsSync(file) ? ((JSON.parse(readFileSync(file, 'utf8')) as { mine?: Record<string, unknown> }).mine ?? {}) : {};
};

/** The chains a device holds in its sealed repository (`<space>/<device>`). */
const chainsOf = (dir: string): string[] => {
  const sealed = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'sealed.git');
  if (!existsSync(sealed)) return [];
  const out = git(sealed, 'for-each-ref', '--format=%(refname)', 'refs/sealed/');
  return out ? out.split('\n').map((r) => r.slice('refs/sealed/'.length)) : [];
};

describe('spaces brought in from sealed refs (0868, step 4)', () => {
  it('bring a space to its readers by chains alone, each change both ways, and one merge where both changed; no pack log written', async () => {
    // Plain git fetches branches alone here: a space comes by sealed work or not at all.
    const refs = { net: { spacesSealedOnly: true, sealedRefs: true } };
    const { a, b, dirA, dirB } = await pair(refs, refs);
    expect((await a.host.peers!.node.identity.policy()).sealedRefs).toBe(true);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    expect(spaceRef).toMatch(/^refs\/spaces\/[0-9a-f]{32}\/heads\/main$/);
    const plan = (dir: string) => (existsSync(join(dir, 'plan.md')) ? readFileSync(join(dir, 'plan.md'), 'utf8') : '');

    // Ada's plan in Bo's own space, and in his folder, from her chain: plain git fetched none of it.
    await until(() => !!refOr(dirA, spaceRef) && refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 30_000, 'the space on Bo’s device by sealed refs');
    await until(() => plan(dirB).includes('Friday'), 15_000, 'the plan in Bo’s folder');
    expect(git(dirB, 'for-each-ref', 'refs/kuraa/peer-spaces/')).toBe('');

    // Bo's change, back in Ada's space and folder by his.
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday.\n\nBo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => refOr(dirA, spaceRef) === refOr(dirB, spaceRef), 30_000, 'Bo’s change in Ada’s space');
    await until(() => plan(dirA).includes('Bo brings cake'), 15_000, 'Bo’s change in Ada’s folder');

    // Both change it at once: one of the two merges, the other takes the merge, and both end on the same commit.
    writeFileSync(join(dirA, 'plan.md'), '# The plan\n\nThe surprise party is on Friday.\n\nBo brings cake.\n');
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday.\n\nBo brings cake.\n\nAda brings candles.\n');
    await Promise.all([a.host.serial((turn) => a.host.commitPaths(turn, ['plan.md'], 'Title')), b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Candles'))]);
    await until(() => refOr(dirA, spaceRef) === refOr(dirB, spaceRef) && git(dirA, 'show', `${spaceRef}:plan.md`).includes('# The plan') && git(dirA, 'show', `${spaceRef}:plan.md`).includes('candles'), 45_000, 'both changes merged, the same on both devices');
    await until(() => plan(dirA).includes('candles') && plan(dirB).includes('# The plan'), 15_000, 'the merge in both folders');
    expect(git(dirB, 'for-each-ref', 'refs/kuraa/peer-spaces/')).toBe('');

    // Carried by chains alone: each device's chains on both, and no pack log of its own on either.
    expect(chainsOf(dirA).sort()).toEqual(chainsOf(dirB).sort());
    expect(new Set(chainsOf(dirA).map((c) => c.split('/')[1])).size).toBe(2);
    expect(ownLogs(dirA)).toEqual({});
    expect(ownLogs(dirB)).toEqual({});
  }, 150_000);

  it('switch an existing sealed workspace by its owner’s word: work before it by logs, after it by chains, no log written again', async () => {
    const logs = { net: { spacesSealedOnly: true } };
    const { a, b, dirA, dirB } = await pair(logs, logs);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nOn Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const plan = (dir: string) => (existsSync(join(dir, 'plan.md')) ? readFileSync(join(dir, 'plan.md'), 'utf8') : '');
    // Before: by pack logs.
    await until(() => plan(dirB).includes('Friday'), 30_000, 'the plan on Bo’s device by pack logs');
    expect(Object.keys(ownLogs(dirA)).length).toBeGreaterThan(0);
    // Bo may not switch it; Ada, its owner, does.
    expect((await api(b, '/api/workspace/sealed-refs', { method: 'POST' })).status).toBe(403);
    expect((await api(a, '/api/workspace/sealed-refs', { method: 'POST' })).status).toBe(200);
    await until(async () => (await b.host.peers!.node.identity.policy()).sealedRefs, 30_000, 'the switch on Bo’s device');
    // Each device begins its chain; its log is not written again.
    await until(() => new Set(chainsOf(dirA).map((c) => c.split('/')[1])).size === 2, 30_000, 'both devices’ chains on Ada’s');
    const before = JSON.stringify(ownLogs(dirB));
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nOn Friday. Bo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => plan(dirA).includes('Bo brings cake'), 30_000, 'Bo’s change on Ada’s device by his chain');
    expect(JSON.stringify(ownLogs(dirB))).toBe(before);
  }, 150_000);

  it('begin their chains, with nothing changed, where the latest key was sealed for no one (step 7)', async () => {
    const refs = { net: { spacesSealedOnly: true, sealedRefs: true } };
    const { a, b, dirA, dirB } = await pair(refs, refs);
    const node = a.host.peers!.node;
    const everyone = (await node.identity.policy()).everyone!;
    const both = (dir: string) => new Set(chainsOf(dir).filter((c) => c.startsWith(`${everyone}/`)).map((c) => c.split('/')[1])).size === 2;
    await until(() => both(dirA) && both(dirB), 30_000, 'both devices’ chains on both');
    const { spaceKeys } = (node as unknown as { history: NodeHistory }).history;
    const latest = (await spaceKeys.prepare(everyone))!;
    // As a device made one from 0871 until then: following the latest, its key lost, and no lockbox of it anywhere. Held
    // by both, and neither with a chain yet, as the owner's Mac was found (2026-12-28).
    const lost = makeEpoch((await node.identity.workspace())!.id, everyone, signingKeyFor(dirA), [{ id: latest.epoch, key: latest.key }]).epoch;
    await a.close();
    await b.close();
    for (const dir of [dirA, dirB]) {
      const state = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa');
      const file = join(state, 'space-keys.json');
      const held = JSON.parse(readFileSync(file, 'utf8')) as { records: unknown[] };
      writeFileSync(file, JSON.stringify({ records: [...held.records, lost] }));
      for (const f of ['sealed.git', 'sealed-refs.json', 'sealed-read.json']) rmSync(join(state, f), { recursive: true, force: true });
      expect(chainsOf(dir)).toEqual([]);
    }
    const [a2, b2] = [await start(dirA, refs), await start(dirB, refs)];
    await until(() => both(dirA) && both(dirB), 30_000, 'both chains begun again, with nothing changed');
    for (const h of [a2, b2]) expect((await h.host.peers!.status()).keyAwaitedSince).toBeNull();
    // And a change goes by them.
    writeFileSync(join(dirB, 'notes.md'), `${readFileSync(join(dirB, 'notes.md'), 'utf8')}\nBo was here.\n`);
    await b2.host.serial((turn) => b2.host.commitPaths(turn, ['notes.md'], 'Bo'));
    await until(() => readFileSync(join(dirA, 'notes.md'), 'utf8').includes('Bo was here'), 30_000, 'Bo’s change on Ada’s device');
  }, 150_000);
});
