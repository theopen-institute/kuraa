// A file just given to fewer people (0066, 1000 A17): its space comes to a reader's device before the workspace's own
// history gives the file up. What is written there meanwhile is for the space's readers alone. Real devices syncing on a
// local DHT; the workspace's own history held back on one of them, as where its fetch fails or comes later.
import { describe, expect, it, onTestFinished } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { marksFeature } from '@kuraa-writer/feature-example';
import type { RunningHost } from './kuraa-host.js';
import { BO, SLOW, connect, dirs, file, git, insertAt, inviteFrom, joinWorkspace, pair, personFor, start, testnet, until } from './peers-setup.js';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The one space's ref; '' while there is none. */
const spaceRef = (dir: string) => git(dir, 'for-each-ref', '--format=%(refname)', 'refs/spaces/').split('\n')[0]!;
const inSpace = (dir: string, path = 'notes.md') => {
  const ref = spaceRef(dir);
  if (!ref) return null;
  try {
    return git(dir, 'show', `${ref}:${path}`);
  } catch {
    return null;
  }
};
/** Everything the one space's files hold: a file someone changed apart from the move is kept beside itself in the space. */
const allInSpace = (dir: string) => {
  const ref = spaceRef(dir);
  return ref ? git(dir, 'ls-tree', '-r', '--name-only', ref).split('\n').filter(Boolean).map((p) => git(dir, 'show', `${ref}:${p}`)).join('\n') : '';
};
const inOwn = (dir: string, path = 'notes.md') => {
  try {
    return git(dir, 'show', `HEAD:${path}`);
  } catch {
    return null;
  }
};
/** Everything the workspace's own history ever held, on every branch of it here. */
const ownEver = (dir: string) => git(dir, 'log', '-p', '-m', '--format=%s', '--branches');

/** A device that brings in none of the workspace's own history until let: its spaces come all the same. */
function holdOwn(h: RunningHost): { release: () => Promise<void> } {
  const host = h.host as unknown as { bringBranch: (...a: unknown[]) => Promise<unknown> };
  const real = host.bringBranch.bind(h.host);
  host.bringBranch = () => Promise.reject(new Error('held back by the test'));
  return {
    release: async () => {
      host.bringBranch = real;
      await h.host.syncNow();
    },
  };
}

/** Ada's and Bo's devices, and the file given to the two of them on Ada's, its space on Bo's and the removal not yet. */
async function justLimited(o: { before?: (d: Awaited<ReturnType<typeof pair>>) => Promise<void> } = {}) {
  const d = await pair();
  await o.before?.(d);
  const [ada, bo] = [await personFor(d.dirA), await personFor(d.dirB)];
  const own = holdOwn(d.b);
  await d.a.host.peers!.setAudience('notes.md', [ada.id, bo.id]);
  await until(() => inSpace(d.dirB) !== null, 20_000, 'the space on Bo’s device');
  // Taken in whole: its ref moves a moment before the host reads it. (A host that takes the file for everyone's never says so.)
  await until(() => d.b.host.spaceOf('notes.md') !== null, 3000).catch(() => undefined);
  expect(inOwn(d.dirB)).not.toBeNull();
  return { ...d, ada, bo, own };
}

/** Someone types in a document. */
const type = (c: HeadlessClient, anchor: string, text: string) => c.write(insertAt(c.read(), anchor, text));

describe('a file just given to fewer people', () => {
  it('edited in a room where its space has come and the removal has not: the edit goes to the space, never to everyone', async () => {
    let c!: HeadlessClient;
    const { b, dirA, dirB, own } = await justLimited({ before: async (d) => void (c = await connect(d.b, BO)) });
    type(c, 'We counted', 'Bo brings cake. ');
    await until(() => (inSpace(dirB) ?? '').includes('cake') || ownEver(dirB).includes('cake'), 20_000, 'the edit committed');
    expect(ownEver(dirB)).not.toContain('cake');
    expect(inSpace(dirB)).toContain('Bo brings cake');
    // The removal comes: the file stays here, as the space has it, with no copy beside it.
    await own.release();
    await until(() => inOwn(dirB) === null, 20_000, 'the removal on Bo’s device');
    await wait(1500);
    expect(file(dirB)).toContain('Bo brings cake');
    expect(b.host.spaceOf('notes.md')).not.toBeNull();
    expect(git(dirB, 'ls-tree', '-r', '--name-only', spaceRef(dirB))).toBe('notes.md');
    expect(git(dirB, 'status', '--porcelain')).toBe('');
    await until(() => (inSpace(dirA) ?? '').includes('cake'), 20_000, 'the edit on Ada’s device');
    expect(file(dirA)).toContain('Bo brings cake');
    expect(ownEver(dirA)).not.toContain('cake');
    expect(ownEver(dirB)).not.toContain('cake');
  }, 90_000 * SLOW);

  it('what is kept beside it, written before by a reader and changed after: the change goes to the space (0082)', async () => {
    const d = await pair({ features: [marksFeature] }, { features: [marksFeature] });
    const [ada, bo] = [await personFor(d.dirA), await personFor(d.dirB)];
    const on = await fetch(`${d.b.url}/api/features/marks`, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: `Bearer ${d.b.token}` }, body: JSON.stringify({ on: true, by: BO }) });
    expect(on.status).toBe(200);
    const c = await connect(d.b, BO);
    const marks = c.feature('marks', bo.id);
    const mark = (id: string, quote: string) => {
      let at = -1;
      c.read().descendants((n, pos) => {
        if (at < 0 && n.isText && n.text!.includes(quote)) at = pos + n.text!.indexOf(quote);
        return at < 0;
      });
      marks.update({ set: { [id]: { from: marks.anchorAt(at, 1), to: marks.anchorAt(at + quote.length, -1), quote, by: 'Bo', color: '#33d' } } });
    };
    const path = `notes.md.marks/@${bo.id}.json`;
    mark('m1', 'crabs');
    await until(() => (inOwn(d.dirA, path) ?? '').includes('crabs'), 30_000, 'Bo’s first mark on Ada’s device');
    const own = holdOwn(d.b);
    await d.a.host.peers!.setAudience('notes.md', [ada.id, bo.id]);
    await until(() => d.b.host.spaceOf('notes.md') !== null, 20_000, 'the space on Bo’s device').catch(() => undefined);
    mark('m2', 'rained');
    await until(() => (inSpace(d.dirB, path) ?? '').includes('rained') || ownEver(d.dirB).includes('"rained"'), 20_000, 'the second mark committed');
    expect(ownEver(d.dirB)).not.toContain('"rained"');
    expect(inSpace(d.dirB, path)).toContain('crabs');
    await own.release();
    await until(() => inOwn(d.dirB) === null, 20_000, 'the removal on Bo’s device');
    await until(() => (inSpace(d.dirA, path) ?? '').includes('rained'), 20_000, 'the mark on Ada’s device');
    for (const dir of [d.dirA, d.dirB]) expect(ownEver(dir)).not.toContain('"rained"');
  }, 120_000 * SLOW);

  it('changed outside the app there: the change goes to the space, never to everyone', async () => {
    const { b, dirA, dirB, own } = await justLimited();
    writeFileSync(join(dirB, 'notes.md'), file(dirB).replace('It rained.', 'It rained cake.'));
    await until(() => (inSpace(dirB) ?? '').includes('cake') || ownEver(dirB).includes('cake'), 20_000, 'the change committed');
    expect(ownEver(dirB)).not.toContain('cake');
    expect(inSpace(dirB)).toContain('It rained cake.');
    // Nor would plain git, asked to take everything.
    git(dirB, 'add', '-A');
    expect(git(dirB, 'diff', '--cached')).not.toContain('It rained cake');
    await own.release();
    await until(() => inOwn(dirB) === null, 20_000, 'the removal on Bo’s device');
    await wait(1000);
    expect(file(dirB)).toContain('It rained cake.');
    expect(b.host.spaceOf('notes.md')).not.toBeNull();
    expect(git(dirB, 'status', '--porcelain')).toBe('');
    await until(() => file(dirA).includes('cake'), 20_000, 'the change on Ada’s device');
    expect(ownEver(dirA)).not.toContain('cake');
  }, 90_000 * SLOW);

  it('live, nothing written there after reaches someone who may not read it', async () => {
    let [bo, cy] = [null as unknown as HeadlessClient, null as unknown as HeadlessClient];
    let c!: RunningHost;
    let dirC = '';
    const { dirB, own } = await justLimited({ before: async (d) => {
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
      dirs.push(parent);
      dirC = join(parent, 'notes');
      await joinWorkspace({ dir: dirC, invitation: await inviteFrom(d.a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
      git(dirC, 'config', 'user.name', 'Cy');
      git(dirC, 'config', 'user.email', 'cy@example.org');
      c = await start(dirC);
      // Cy first, so that Cy's device leads the session Bo's is in.
      cy = await connect(c, { name: 'Cy', email: 'cy@example.org', color: '#3d3' });
      await until(async () => (await d.b.host.peers!.status()).devices.filter((x) => x.online).length >= 2, 30_000, 'Bo’s device and Cy’s connected');
      // Known on Bo's before Bo opens it, or Bo's device starts a session of its own: as the two meet, one gives way, and
      // whoever had it open there is to connect again.
      await until(() => d.b.host.peerRooms!.devicesWith('notes.md').length > 0, 30_000, 'Bo’s device to know Cy’s has the document open');
      bo = await connect(d.b, BO);
      await until(() => !!c.host.liveRooms()[0]?.session && c.host.liveRooms()[0]!.session === d.b.host.liveRooms()[0]?.session, 20_000, 'one session');
      type(bo, 'It rained', 'Hello all. ');
      await until(() => JSON.stringify(cy.read().toJSON()).includes('Hello all'), 10_000, 'live between them');
    } });
    // Its space here: what Bo types now is for its readers.
    type(bo, 'We counted', 'Bo brings cake. ');
    const cys = () => JSON.stringify(cy.read().toJSON());
    await until(() => cys().includes('cake') || allInSpace(dirB).includes('cake') || ownEver(dirB).includes('cake'), 60_000, 'the edit committed, or at Cy’s');
    expect(cys()).not.toContain('cake');
    expect(ownEver(dirB)).not.toContain('cake');
    // Cy's device may commit what was typed before for everyone, apart from the removal, so the file stays everyone's: Bo's
    // words are then in the space's copy beside it.
    expect(allInSpace(dirB)).toContain('Bo brings cake');
    await own.release();
    await until(() => inOwn(dirB) === null || (inOwn(dirB) ?? '').includes('Hello all'), 20_000, 'the own history on Bo’s device');
    await wait(1500);
    expect(ownEver(dirC)).not.toContain('cake');
    expect(existsSync(join(dirC, 'notes.md')) ? file(dirC) : '').not.toContain('cake');
    expect(ownEver(dirB)).not.toContain('cake');
  }, 180_000 * SLOW);

  it('edited there before its space came, and not yet synced: nothing of that is lost', async () => {
    const d = await pair();
    const [ada, bo] = [await personFor(d.dirA), await personFor(d.dirB)];
    const own = holdOwn(d.b);
    // Ada's device takes nothing of Bo's either, meanwhile: made apart.
    const adas = holdOwn(d.a);
    writeFileSync(join(d.dirB, 'notes.md'), file(d.dirB).replace('It rained.', 'It rained all day.'));
    await until(() => (inOwn(d.dirB) ?? '').includes('all day'), 20_000, 'Bo’s edit committed, for everyone as the file was');
    writeFileSync(join(d.dirA, 'notes.md'), file(d.dirA).replace('The tide was out.', 'The tide was in.'));
    await until(() => (inOwn(d.dirA) ?? '').includes('was in'), 20_000, 'Ada’s edit committed');
    await d.a.host.peers!.setAudience('notes.md', [ada.id, bo.id]);
    await until(() => (inSpace(d.dirB) ?? '').includes('all day'), 20_000, 'Bo’s edit in the space with Ada’s');
    expect(file(d.dirB)).toContain('The tide was in.');
    expect(file(d.dirB)).toContain('It rained all day.');
    // Written after: the space's.
    writeFileSync(join(d.dirB, 'notes.md'), file(d.dirB).replace('We counted', 'With cake, we counted'));
    await until(() => (inSpace(d.dirB) ?? '').includes('cake'), 20_000, 'the later edit in the space');
    await adas.release();
    await own.release();
    await wait(3000);
    for (const dir of [d.dirA, d.dirB]) expect(ownEver(dir)).not.toContain('cake');
    // Wherever the two histories leave the file, everything written is in the space, in one of its files.
    for (const words of ['The tide was in.', 'all day', 'With cake']) expect(allInSpace(d.dirB)).toContain(words);
  }, 120_000 * SLOW);

  it('given back to everyone before the removal came: everyone’s at once, and what was written for the few stays theirs', async () => {
    const { a, b, dirA, dirB, own } = await justLimited();
    // Bo's device hears nothing of the space either while Ada gives the file back.
    const host = b.host as unknown as { bringSpace: (...x: unknown[]) => Promise<unknown> };
    const real = host.bringSpace.bind(b.host);
    host.bringSpace = () => Promise.reject(new Error('held back by the test'));
    writeFileSync(join(dirB, 'notes.md'), file(dirB).replace('It rained.', 'It rained cake.'));
    await until(() => (inSpace(dirB) ?? '').includes('cake'), 20_000, 'the change in the space');
    const adaSpace = a.host as unknown as { bringSpace: (...x: unknown[]) => Promise<unknown> };
    const adaReal = adaSpace.bringSpace.bind(a.host);
    adaSpace.bringSpace = () => Promise.reject(new Error('held back by the test'));
    await a.host.peers!.setAudience('notes.md', null);
    await until(() => inOwn(dirA) !== null, 10_000, 'given back on Ada’s device');
    await own.release();
    await until(() => b.host.spaceOf('notes.md') === null, 20_000, 'the file everyone’s on Bo’s device');
    const atOnce = file(dirB).includes('cake');
    await wait(1000);
    // Failed twice on CI (0.39.5's candidate), never here in 140 runs: what the device has then, said with it, on the
    // failure's first line, all a flaky test's warning gives (dev/scripts/flaky-tests.mjs).
    const has = () => JSON.stringify({ atOnce, own: inOwn(dirB)?.includes('cake'), space: b.host.spaceOf('notes.md'), status: git(dirB, 'status', '--porcelain'), history: git(dirB, 'log', '--all', '--name-status', '--format=%h %p %D: %s') });
    expect(file(dirB), file(dirB).includes('cake') ? has() : '').not.toContain('cake');
    expect(file(dirB).trimEnd()).toBe(inOwn(dirB));
    const ref = spaceRef(dirB);
    const aside = git(dirB, 'ls-tree', '-r', '--name-only', ref).split('\n').find((p) => p.startsWith('notes.conflict-'));
    expect(aside).toBeTruthy();
    expect(git(dirB, 'show', `${ref}:${aside}`)).toContain('It rained cake.');
    host.bringSpace = real;
    adaSpace.bringSpace = adaReal;
    await b.host.syncNow();
    await a.host.syncNow();
    await wait(2000);
    // Everyone's still, on both, and written by all.
    for (const [h, dir] of [[a, dirA], [b, dirB]] as const) {
      expect(h.host.spaceOf('notes.md')).toBeNull();
      expect(existsSync(join(dir, 'notes.md'))).toBe(true);
      expect(ownEver(dir)).not.toContain('cake');
    }
    writeFileSync(join(dirB, 'notes.md'), file(dirB).replace('It rained.', 'It rained for everyone.'));
    await until(() => (inOwn(dirA) ?? '').includes('for everyone'), 20_000, 'an edit for everyone on Ada’s device');
  }, 120_000 * SLOW);

  it('given back to everyone, its space’s part of that come first: the file stays, everyone’s', async () => {
    const { a, b, dirA, dirB, own } = await justLimited();
    await a.host.peers!.setAudience('notes.md', null);
    await until(() => inSpace(dirB) === null, 20_000, 'taken out of the space on Bo’s device');
    await wait(1500);
    // Its removal and its return not here yet: the file as everyone has it, not taken for deleted.
    expect(b.host.spaceOf('notes.md')).toBeNull();
    expect(file(dirB).trimEnd()).toBe(inOwn(dirB));
    await own.release();
    await wait(2000);
    for (const dir of [dirA, dirB]) expect(file(dir).trimEnd()).toBe(inOwn(dir));
    expect(inOwn(dirB)).toContain('It rained.');
  }, 90_000 * SLOW);

  it('its removal never coming: still the space’s after a restart, others’ edits taken in, and the move can be finished', async () => {
    const { a, b, dirB } = await justLimited();
    await a.close();
    // Someone else's edit to everyone's file, made before they had the removal.
    const elsewhere = mkdtempSync(join(tmpdir(), 'kuraa-elsewhere-'));
    dirs.push(elsewhere);
    git(elsewhere, 'clone', '-q', dirB, '.');
    writeFileSync(join(elsewhere, 'notes.md'), readFileSync(join(elsewhere, 'notes.md'), 'utf8').replace('The tide was out.', 'The tide was in.'));
    git(elsewhere, '-c', 'user.name=Cy', '-c', 'user.email=cy@example.org', 'commit', '-q', '-a', '-m', 'In');
    git(dirB, 'fetch', '-q', elsewhere, 'main:refs/remotes/elsewhere/main');
    writeFileSync(join(dirB, 'notes.md'), file(dirB).replace('It rained.', 'It rained cake.'));
    await until(() => (inSpace(dirB) ?? '').includes('cake'), 20_000, 'the change in the space');
    b.host.gate = null;
    await b.host.serial((turn) => b.host.integrate(turn, 'refs/remotes/elsewhere/main'));
    await until(() => (inSpace(dirB) ?? '').includes('The tide was in.'), 10_000, 'Cy’s edit in the space');
    expect(file(dirB)).toContain('It rained cake.');
    expect(file(dirB)).toContain('The tide was in.');
    await b.close();
    // Held back in the next host too, from its start: the removal may be fetched already, and not brought in.
    const proto = Object.getPrototypeOf(b.host) as { bringBranch: unknown };
    const real = proto.bringBranch;
    proto.bringBranch = () => Promise.reject(new Error('held back by the test'));
    onTestFinished(() => void (proto.bringBranch = real));
    const again = await start(dirB);
    expect(again.host.spaceOf('notes.md')).not.toBeNull();
    writeFileSync(join(dirB, 'notes.md'), file(dirB).replace('We counted', 'With balloons, we counted'));
    await until(() => (inSpace(dirB) ?? '').includes('balloons'), 20_000, 'an edit after the restart in the space');
    // Said again by someone who may: the move finished.
    const id = again.host.spaceOf('notes.md')!;
    await again.host.moveToSpace('notes.md', id);
    expect(inOwn(dirB)).toBeNull();
    expect(file(dirB)).toContain('balloons');
    expect(ownEver(dirB)).not.toMatch(/cake|balloons/);
    expect(git(dirB, 'status', '--porcelain')).toBe('');
  }, 120_000 * SLOW);

  it('everyone’s history stopped part way as it moves on: the space’s file is put back, and nothing of it undone', async () => {
    const { b, dirB, own } = await justLimited();
    writeFileSync(join(dirB, 'notes.md'), file(dirB).replace('It rained.', 'It rained cake.'));
    await until(() => (inSpace(dirB) ?? '').includes('cake'), 20_000, 'the change in the space');
    // A step between the space's file taken out of git's way and git moving on fails, until let.
    const integrator = (b.host as unknown as { integrator: { ignoredInTheWay: (...a: unknown[]) => Promise<string[]> } }).integrator;
    const real = integrator.ignoredInTheWay.bind(integrator);
    let stopped = 0;
    let meanwhile = '';
    integrator.ignoredInTheWay = () => {
      stopped++;
      meanwhile = file(dirB);
      return Promise.reject(new Error('stopped by the test'));
    };
    await own.release().catch(() => undefined);
    await until(() => stopped > 0, 20_000, 'the removal stopped part way');
    // Out of git's way at that moment, as everyone has it; then back.
    expect(meanwhile).not.toContain('cake');
    await until(() => file(dirB).includes('cake'), 5000, 'the space’s file put back');
    await b.host.serial((turn) => b.host.commitAll(turn));
    expect(inSpace(dirB)).toContain('It rained cake.');
    integrator.ignoredInTheWay = real;
    await b.host.syncNow();
    await until(() => inOwn(dirB) === null, 20_000, 'the removal on Bo’s device');
    expect(file(dirB)).toContain('It rained cake.');
    expect(inSpace(dirB)).toContain('It rained cake.');
    expect(ownEver(dirB)).not.toContain('cake');
  }, 90_000 * SLOW);

  it('saved by another program just as its space comes: that is kept, the space’s', async () => {
    let saved = 0;
    const { dirB } = await justLimited({
      before: async ({ b, dirB: dir }) => {
        // As the host works out which version the two histories last had in common.
        const moves = (b.host as unknown as { spaceMoves: { metAt: (...x: unknown[]) => Promise<unknown> } }).spaceMoves;
        const real = moves.metAt.bind(moves);
        moves.metAt = (...x) => {
          if (!saved++) writeFileSync(join(dir, 'notes.md'), file(dir).replace('It rained.', 'It rained cake.'));
          return real(...x);
        };
      },
    });
    await until(() => saved > 0, 10_000, 'the file saved meanwhile');
    await until(() => (inSpace(dirB) ?? '').includes('cake'), 20_000, 'the change in the space');
    expect(file(dirB)).toContain('It rained cake.');
    expect(ownEver(dirB)).not.toContain('cake');
  }, 90_000 * SLOW);

  it('its removal first, then its space: the space’s, as before', async () => {
    const d = await pair();
    const [ada, bo] = [await personFor(d.dirA), await personFor(d.dirB)];
    const host = d.b.host as unknown as { bringSpace: (...x: unknown[]) => Promise<unknown> };
    const real = host.bringSpace.bind(d.b.host);
    host.bringSpace = () => Promise.reject(new Error('held back by the test'));
    await d.a.host.peers!.setAudience('notes.md', [ada.id, bo.id]);
    await until(() => inOwn(d.dirB) === null, 20_000, 'the removal on Bo’s device');
    host.bringSpace = real;
    await d.b.host.syncNow();
    await until(() => file(d.dirB).includes('It rained.'), 20_000, 'the file from its space');
    expect(d.b.host.spaceOf('notes.md')).not.toBeNull();
    expect(git(d.dirB, 'status', '--porcelain')).toBe('');
  }, 90_000 * SLOW);
});

describe('a path in both by collision', () => {
  it('stays everyone’s, its edits too: a space’s file made at it by one who only says it was moved is not one moved', async () => {
    const d = await pair();
    const [ada, bo] = [await personFor(d.dirA), await personFor(d.dirB)];
    await d.a.host.peers!.setPermissions('plans/', { read: [ada.id, bo.id] });
    await d.a.host.serial(async (turn) => {
      const space = (await d.a.host.peers!.spaceForNew('plans/x.md'))!;
      writeFileSync(join(d.dirA, 'x.md'), 'x\n');
      await d.a.host.commitIntoSpace(turn, space, ['x.md'], 'x');
    });
    const ref = spaceRef(d.dirA);
    const id = /^refs\/spaces\/([0-9a-f]+)\//.exec(ref)![1]!;
    // notes.md, the same bytes as everyone's, put in the space by a commit that only says what a move's does.
    await d.a.host.spaces.commit(id, 'main', [{ path: 'notes.md', content: readFileSync(join(d.dirA, 'notes.md')) }], 'Move notes.md here', (raw) => (d.a.host as unknown as { commits: { signRaw(r: Buffer): Promise<Buffer> } }).commits.signRaw(raw));
    d.a.host.refsChanged();
    await until(() => inSpace(d.dirB) !== null, 20_000, 'the space on Bo’s device');
    expect(d.b.host.spaceOf('notes.md')).toBeNull();
    writeFileSync(join(d.dirB, 'notes.md'), file(d.dirB).replace('It rained.', 'It rained for everyone.'));
    await until(() => (inOwn(d.dirB) ?? '').includes('for everyone'), 20_000, 'the edit everyone’s');
    expect(inSpace(d.dirB)).not.toContain('for everyone');
  }, 90_000 * SLOW);
});
