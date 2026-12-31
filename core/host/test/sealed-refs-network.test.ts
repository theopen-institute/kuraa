// Sealed refs between readers (0868, steps 4 and 7): a sealed space comes to its readers by each device's chain alone,
// opened and taken in as a pack log's packs were, and brought into the space; no pack log is
// written there.
import { describe, expect, it } from 'vitest';
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

/** The logs a device wrote of its own (pack-logs.json's `mine`): none now that what is sealed goes on chains. */
const ownLogs = (dir: string): Record<string, unknown> => {
  const file = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs.json');
  return existsSync(file) ? ((JSON.parse(readFileSync(file, 'utf8')) as { mine?: Record<string, unknown> }).mine ?? {}) : {};
};

/** Where a device keeps what is kept of its history. */
const stateOf = (dir: string) => join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history');

/** Every pack log a device keeps: its own, others' it reads, and those it carries. */
const logsHere = (dir: string): string[] => {
  const s = JSON.parse(readFileSync(join(stateOf(dir), 'pack-logs.json'), 'utf8')) as Record<'mine' | 'theirs' | 'carried', Record<string, unknown> | undefined>;
  return (['mine', 'theirs', 'carried'] as const).flatMap((k) => Object.keys(s[k] ?? {}));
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
    const refs = { net: { spacesSealedOnly: true } };
    const { a, b, dirA, dirB } = await pair(refs, refs);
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

  it('go on chains in a workspace sealed on pack logs, with nothing asked and nothing changed: work before by logs, after by chains, and the logs gone once those hold their work (step 7)', async () => {
    // As devices were until step 7: pack logs written, no chain.
    const logs = { net: { spacesSealedOnly: true, packLogs: true } };
    const { a, b, dirA, dirB } = await pair(logs, logs);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nOn Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const plan = (dir: string) => (existsSync(join(dir, 'plan.md')) ? readFileSync(join(dir, 'plan.md'), 'utf8') : '');
    await until(() => plan(dirB).includes('Friday'), 30_000, 'the plan on Bo’s device by pack logs');
    expect(Object.keys(ownLogs(dirA)).length).toBeGreaterThan(0);
    // (On Bo's device his own may be begun: what joins him to the workspace is not told to keep to logs.)
    expect(chainsOf(dirA)).toEqual([]);
    await a.close();
    await b.close();
    // Started again as they are now: each begins its chain of the space and of the workspace's history.
    const now = { net: { spacesSealedOnly: true } };
    const [a2, b2] = [await start(dirA, now), await start(dirB, now)];
    await until(() => chainsOf(dirA).length === 4 && chainsOf(dirB).length === 4, 45_000, 'both devices’ chains of both on both');
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nOn Friday. Bo brings cake.\n');
    await b2.host.serial((turn) => b2.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => plan(dirA).includes('Bo brings cake'), 30_000, 'Bo’s change on Ada’s device by his chain');
    // Each device's logs, its own and the other's, let go of by what it reads itself; their folder as it next starts.
    await until(() => [dirA, dirB].every((d) => logsHere(d).length === 0), 45_000, 'every pack log let go of');
    await a2.close();
    await b2.close();
    const [a3] = [await start(dirA, now), await start(dirB, now)];
    await until(() => [dirA, dirB].every((d) => !existsSync(join(stateOf(d), 'pack-logs'))), 20_000, 'the logs’ folder gone');
    // And work goes on, with nothing taken back from a log.
    writeFileSync(join(dirA, 'plan.md'), '# The plan\n\nOn Friday. Bo brings cake.\n');
    await a3.host.serial((turn) => a3.host.commitPaths(turn, ['plan.md'], 'Title'));
    await until(() => plan(dirB).includes('The plan'), 30_000, 'Ada’s change on Bo’s device');
    expect([dirA, dirB].flatMap(logsHere)).toEqual([]);
  }, 150_000);

  it('begin their chains, with nothing changed, where the latest key was sealed for no one (step 7)', async () => {
    const refs = { net: { spacesSealedOnly: true } };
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
      const file = join(state, 'device', 'space-keys.json');
      const held = JSON.parse(readFileSync(file, 'utf8')) as { records: unknown[] };
      writeFileSync(file, JSON.stringify({ records: [...held.records, lost] }));
      for (const f of ['sealed.git', 'sealed-refs.json', 'sealed-read.json']) rmSync(join(state, 'history', f), { recursive: true, force: true });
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

  it('give a device brought back from a backup its own later work, which only another that can’t read it has, before it writes there again (item 8)', async () => {
    const refs = { net: { spacesSealedOnly: true } };
    const { a, b, dirA, dirB } = await pair(refs, refs);
    const ada = (await a.host.peers!.node.me())!.id;
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const chain = a.host.peers!.node.sealedRefs.refOf(spaceRef.split('/')[2]!);
    const tip = (dir: string) => refOr(join(stateOf(dir), 'sealed.git'), chain);
    await until(() => !!tip(dirA) && tip(dirB) === tip(dirA), 30_000, 'Ada’s chain of her own space on Bo’s device');
    // Bo is told there are files for others alone, which no copy of his would have (1074); Ada, who reads all, is not.
    await until(async () => !!(await b.host.peers!.people()).othersFiles, 15_000, 'Bo told of files he can’t read');
    expect((await a.host.peers!.people()).othersFiles).toBeUndefined();
    await a.close();
    const backup = mkdtempSync(join(tmpdir(), 'kuraa-backup-'));
    cpSync(dirA, backup, { recursive: true });
    const write = async (h: Awaited<ReturnType<typeof start>>, line: string) => {
      writeFileSync(join(dirA, 'plan.md'), `${readFileSync(join(dirA, 'plan.md'), 'utf8')}\n${line}\n`);
      await h.host.serial((turn) => h.host.commitPaths(turn, ['plan.md'], line));
    };
    const a2 = await start(dirA, refs);
    const was = tip(dirA);
    await write(a2, 'Bo knows nothing.');
    await until(() => tip(dirA) !== was && tip(dirB) === tip(dirA), 30_000, 'what she wrote since on Bo’s device');
    await a2.close();
    // Her folder put back as it was.
    rmSync(dirA, { recursive: true, force: true });
    cpSync(backup, dirA, { recursive: true });
    rmSync(backup, { recursive: true, force: true });
    const a3 = await start(dirA, refs);
    await write(a3, 'Written once it was put back.');
    const plan = () => readFileSync(join(dirA, 'plan.md'), 'utf8');
    await until(() => plan().includes('Bo knows nothing.') && plan().includes('Written once it was put back.'), 45_000, 'what she had written since, in her folder with what she writes now');
    await until(() => git(dirA, 'show', `${spaceRef}:plan.md`).includes('Bo knows nothing.') && tip(dirB) === tip(dirA), 30_000, 'her chain begun again on Bo’s device too');
    expect(existsSync(join(dirB, 'plan.md'))).toBe(false);
  }, 150_000);

  it('mend a sealed copy damaged on one device from the other, with nothing asked', async () => {
    const refs = { net: { spacesSealedOnly: true } };
    const { a, b, dirA, dirB } = await pair(refs, refs);
    const everyone = (await a.host.peers!.node.identity.policy()).everyone!;
    const both = (dir: string) => new Set(chainsOf(dir).filter((c) => c.startsWith(`${everyone}/`)).map((c) => c.split('/')[1])).size === 2;
    await until(() => both(dirA) && both(dirB), 30_000, 'both devices’ chains on both');
    // Settled: the same on both, and begun on the one full copy. Each may have begun one, one of which then goes with its parts.
    const lines = (dir: string) => {
      const sealed = join(stateOf(dir), 'sealed.git');
      const tips = git(sealed, 'for-each-ref', '--format=%(refname) %(objectname)', `refs/sealed/${everyone}/`).split('\n');
      return { tips: tips.join('\n'), roots: new Set(tips.map((t) => git(sealed, 'rev-list', '--first-parent', t.split(' ')[1]!).split('\n').at(-1))).size };
    };
    await until(() => {
      const [x, y] = [lines(dirA), lines(dirB)];
      return x.tips === y.tips && x.roots === 1 && y.roots === 1;
    }, 30_000, 'both chains on one full copy, the same on both devices');
    const { sealedRefs } = b.host.peers!.node;
    // A part of Ada's chain cut short on Bo's device, as a disk's fault may leave it.
    const sealed = join(stateOf(dirB), 'sealed.git');
    const hers = a.host.peers!.node.sealedRefs.refOf(everyone);
    const part = git(sealed, 'rev-parse', `${hers}:pack/0001`);
    const file = join(sealed, 'objects', part.slice(0, 2), part.slice(2));
    chmodSync(file, 0o644);
    writeFileSync(file, readFileSync(file).subarray(0, 40));
    await b.host.checkHistoryNow({ full: true });
    // Taken out, so both chains, which begin on the one full copy, are held no more, until she gives it again.
    await until(async () => Object.keys(await sealedRefs.said()).length === 2, 30_000, 'both chains whole on Bo’s device again');
    expect(git(sealed, 'cat-file', '-t', part)).toBe('blob');
    expect(git(sealed, 'fsck', '--full', '--no-dangling', '--connectivity-only', hers)).toBe('');
  }, 90_000);
});
