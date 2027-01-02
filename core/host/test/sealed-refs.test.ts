// Sealed refs, the write side (0868, step 2): each device's packs of a space a chain of commits signed by it, in a bare
// repository of their own, each part sealed by the space's epoch key; a whole pack first, thin packs on it, and a whole
// pack again once they come to as much, the previous whole pack kept on sealed-before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { copyPlaceOf, PART_MOST, placeOf, SealedRefs, SEALED_BEFORE, sealedHead, WHOLE_LEAST, type RefEnvelope } from '../src/peers/sealedRefs.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { makeEpochKey, openBlock, type EpochKey } from '../src/signer.js';
import { signCommitObject, splitSignature, sshSigner } from '../src/signing.js';
import type { Repository } from '../src/repository.js';
import type { PeerLink } from '../src/peers/link.js';
import { duplexPair } from 'node:stream';
import { CopyProgress } from '../src/peers/copyProgress.js';
import { letGoListFor, type FetchVersions } from '../src/peers/letGo.js';

const WS = 'ab'.repeat(16);
const SPACE = 'cd'.repeat(16);
const DEVICE = 'ef'.repeat(32);
const dirs: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-sealed-refs-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  keysOf.clear();
  notReading.clear();
  takenOut.clear();
  epochs.clear();
});
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@x' } }).trim();

/** Whose each device's key is here, and whether its person reads: what a taking device knows of the policy. */
const keysOf = new Map<string, string>();
const notReading = new Set<string>();
/** Devices taken out whose person reads on: their chains kept where they are, and taken by no carrier. */
const takenOut = new Set<string>();
/** The epochs every reader here holds (in these tests an epoch's name is its key). */
const epochs = new Set<EpochKey>();

function workspace(device = DEVICE, o: { carryMost?: number; wholeLeast?: { value: number }; room?: { value: number }; readsNothing?: boolean; git?: (r: Repository) => Repository; progress?: { value: CopyProgress | null }; pieces?: number[][]; copies?: { value: FetchVersions | null }; cannotTell?: { value: boolean }; baseWait?: { value: number }; mendWait?: { value: number } } = {}) {
  const dir = temp();
  git(dir, 'init', '-q', '-b', 'main');
  const commit = (file: string, content: string | Buffer) => {
    writeFileSync(join(dir, file), content);
    git(dir, 'add', file);
    git(dir, 'commit', '-q', '-m', file);
    return git(dir, 'rev-parse', 'HEAD');
  };
  const state = join(dir, '.git', 'kuraa');
  let signing = crypto.keyPair();
  keysOf.set(device, signing.publicKey.toString('hex'));
  // The device signed in again: a new signing key, the one before revoked (0433).
  const signInAgain = () => {
    signing = crypto.keyPair();
    keysOf.set(device, signing.publicKey.toString('hex'));
  };
  const epoch = makeEpochKey(WS, SPACE);
  epochs.add(epoch);
  const said: string[] = [];
  const again = { count: 0 };
  const asked = { count: 0 };
  // What it took in of others' chains, in order: each pack into its own history, as SealedPacks.takeIn takes it.
  const taken: { by: string; space: string; refs: Record<string, string> }[] = [];
  const made = () => new SealedRefs({
    stateDir: () => state,
    workspace: () => WS,
    git: () => (o.git ? o.git(repositoryAt(dir)) : repositoryAt(dir)),
    epoch: async () => ({ epoch, key: epoch }),
    signingKeyNow: async () => signing,
    myKey: () => device,
    log: (m) => void said.push(m),
    signingKeyOf: async (d) => keysOf.get(d) ?? null,
    reads: (d) => !notReading.has(d) && !takenOut.has(d),
    readOnce: async () => false,
    keeps: async (d) => (o.cannotTell?.value ? null : !notReading.has(d)),
    again: () => void (again.count += 1),
    inRoomTurn: (fetch) => fetch(o.room?.value ?? 1e9),
    moved: () => undefined,
    ...(o.carryMost !== undefined ? { carryMost: () => o.carryMost! } : {}),
    ...(o.wholeLeast !== undefined ? { wholeLeast: () => o.wholeLeast!.value } : {}),
    readsHere: () => !o.readsNothing,
    ...(o.progress ? { progress: () => o.progress!.value } : {}),
    ...(o.copies ? { wholeCopies: () => (o.copies!.value ? { get: o.copies!.value, prove: async () => new Map() } : null) } : {}),
    open: async (_space, name) => [...epochs].find((e) => (e as unknown as string) === name) ?? null,
    baseWait: () => o.baseWait?.value ?? 0,
    askAll: () => void (asked.count += 1),
    ...(o.mendWait ? { mendWait: () => o.mendWait!.value } : {}),
    takeIn: async (by, space, envelope, pack, how) => {
      // The pieces it came in, each as it came (1000 S3).
      const pieces: Buffer[] = [];
      for await (const c of pack.chunks()) pieces.push(Buffer.from(c));
      o.pieces?.push(pieces.map((p) => p.length));
      execFileSync('git', ['index-pack', '--stdin', '--fix-thin'], { cwd: dir, input: Buffer.concat(pieces) });
      if (!how?.objectsOnly) taken.push({ by, space, refs: envelope.refs });
    },
  });
  const refs = made();
  /** Its sealed refs as Kuraa started again on the folder reads them. */
  const reopened = made;
  return { dir, commit, refs, signing, signInAgain, epoch, said, device, taken, again, asked, reopened };
}

/**
 * A repository whose quarantines say what was taken into them (1000 S3): for each pack, the size of each piece it came
 * in, so that a pack held whole in memory shows as one piece of its whole size.
 */
const piecesTaken = (takes: number[][]) => (r: Repository): Repository => {
  const bound = (t: object, k: string | symbol, rec: unknown) => {
    const v = Reflect.get(t, k, rec) as unknown;
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
  };
  const counted = (repo: Repository, sizes: number[]): Repository => new Proxy(repo, {
    get: (t, k, rec) => k === 'takePack'
      ? (chunks: AsyncIterable<Uint8Array>, bounds?: unknown) => t.takePack((async function* () {
        for await (const c of chunks) {
          sizes.push(c.length);
          yield c;
        }
      })(), bounds as Parameters<Repository['takePack']>[1])
      : bound(t, k, rec),
  });
  return new Proxy(r, {
    get: (t, k, rec) => k === 'quarantine'
      ? async (o?: { alone?: boolean }) => {
        const held = await t.quarantine(o);
        const sizes: number[] = [];
        takes.push(sizes);
        return new Proxy(held, { get: (h, hk, hrec) => (hk === 'repo' ? counted(h.repo, sizes) : bound(h, hk, hrec)) });
      }
      : bound(t, k, rec),
  });
};

/** A link to `from`, as the taking device sees it: its sealed refs as said, and its sealed repository served on a stream. */
async function linkTo(from: ReturnType<typeof workspace>, o: { cutAt?: number; got?: { bytes: number }; gives?: (space: string) => boolean; says?: Record<string, string> } = {}): Promise<PeerLink> {
  return {
    key: from.device,
    sealed: o.says ?? (await from.refs.offered()),
    // Let in there (0901, 0961): a fetch waits for it.
    letInThere: true,
    closed: false,
    answering: async () => undefined,
    openGit: () => {
      const [asking, near] = duplexPair();
      const [far, serving] = duplexPair();
      asking.once('close', () => serving.destroy());
      near.on('data', (c: Buffer) => far.write(c));
      // What comes counted on its way, and the link broken once that much has passed (a poor link).
      let n = 0;
      far.on('data', (c: Buffer) => {
        if (o.got) o.got.bytes += c.length;
        const room = o.cutAt === undefined ? c.length : o.cutAt - n;
        n += c.length;
        if (room > 0) near.write(c.subarray(0, room));
        if (room < c.length) setImmediate(() => asking.destroy());
      });
      void from.refs.serve(serving, o.gives ?? (() => true));
      return asking;
    },
  } as unknown as PeerLink;
}

/** A sealed blob of a commit opened: its plain bytes. */
async function opened(sealed: Repository, commit: string, path: string, epoch: EpochKey): Promise<Buffer> {
  const oid = (await sealed.list(commit, { recursive: true })).find((e) => e.path === path)!.oid;
  const head = sealedHead(await sealed.read(oid))!;
  expect(head.epoch).toBe(epoch);
  const body = Buffer.from(head.body);
  expect(openBlock(epoch, placeOf(WS, SPACE, DEVICE, path), body, { nonce: head.nonce, tag: head.tag })).toBe(true);
  return body;
}

describe('sealed refs, written (0868, step 2)', () => {
  it('seal a space as a chain of commits signed by the device, a whole pack first, opened only by its epoch', async () => {
    const w = workspace();
    const first = w.commit('plan.md', 'the plan\n');
    const c1 = await w.refs.append(SPACE, { main: first });
    const sealed = await w.refs.sealed();
    expect(await sealed.resolve(w.refs.refOf(SPACE))).toBe(c1);
    // Signed by the device's signing key, as git signs (gpgsig), by the device's key, at time zero, with no parent.
    const raw = (await sealed.rawCommit(c1!))!;
    const parts = splitSignature(raw)!;
    expect(sshSigner(parts.payload, parts.armored)).toBe(w.signing.publicKey.toString('hex'));
    expect(raw.toString()).toContain(`author ${DEVICE} <sealed@kuraa> 0 +0000`);
    expect((await sealed.commit(c1!))!.parents).toEqual([]);
    expect(raw.toString()).toContain('Kuraa-Sealed: whole');
    // Nothing of the history in plain: the plan's words are in no object of the sealed repository.
    expect((await sealed.list(c1!, { recursive: true })).map((e) => e.path).sort()).toEqual(['envelope', 'pack/0001']);
    const envelope = JSON.parse((await opened(sealed, c1!, 'envelope', w.epoch)).toString()) as RefEnvelope;
    expect(envelope).toMatchObject({ v: 1, kind: 'whole', refs: { main: first }, builds: [], parts: 1 });
    // Its pack, opened and taken into an empty repository, holds the history.
    const pack = await opened(sealed, c1!, 'pack/0001', w.epoch);
    expect(pack.length).toBe(envelope.bytes);
    const other = temp();
    git(other, 'init', '-q', '--bare');
    execFileSync('git', ['index-pack', '--stdin'], { cwd: other, input: pack });
    expect(git(other, 'cat-file', '-p', `${first}:plan.md`)).toBe('the plan');
    // Opened by another place, or another epoch, it does not open.
    const head = sealedHead(await sealed.read((await sealed.list(c1!, { recursive: true })).find((e) => e.path === 'pack/0001')!.oid))!;
    expect(openBlock(w.epoch, placeOf(WS, SPACE, DEVICE, 'pack/0002'), Buffer.from(head.body), { nonce: head.nonce, tag: head.tag })).toBe(false);
    expect(openBlock(makeEpochKey(WS, SPACE), placeOf(WS, SPACE, DEVICE, 'pack/0001'), Buffer.from(head.body), { nonce: head.nonce, tag: head.tag })).toBe(false);
    w.refs.close();
  });

  it('write nothing where nothing moved, and a thin pack on the last where it did', async () => {
    const w = workspace();
    const first = w.commit('plan.md', 'the plan\n');
    const c1 = await w.refs.append(SPACE, { main: first });
    expect(await w.refs.append(SPACE, { main: first })).toBeNull();
    const second = w.commit('notes.md', 'a note\n');
    const c2 = await w.refs.append(SPACE, { main: second });
    const sealed = await w.refs.sealed();
    expect((await sealed.commit(c2!))!.parents).toEqual([c1]);
    const envelope = JSON.parse((await opened(sealed, c2!, 'envelope', w.epoch)).toString()) as RefEnvelope;
    expect(envelope).toMatchObject({ kind: 'pack', refs: { main: second }, builds: [first] });
    // Thin: the first commit is not in it, the second is.
    const pack = await opened(sealed, c2!, 'pack/0001', w.epoch);
    const other = temp();
    git(other, 'init', '-q', '--bare');
    git(other, 'fetch', '-q', w.dir, `${first}:refs/heads/before`);
    execFileSync('git', ['index-pack', '--stdin', '--fix-thin'], { cwd: other, input: pack });
    expect(git(other, 'cat-file', '-p', `${second}:notes.md`)).toBe('a note');
    w.refs.close();
  });

  it('replace the chain by a whole pack once the packs since come to as much, the previous whole pack kept on sealed-before', async () => {
    const w = workspace(DEVICE, { wholeLeast: { value: 0 } });
    const c1 = await w.refs.append(SPACE, { main: w.commit('plan.md', 'p\n') });
    const sealed = await w.refs.sealed();
    let last = c1!;
    let n = 0;
    // Each new file a pack of its own, as large as the first history: soon as much as the whole pack.
    while ((await sealed.commit(last))!.parents.length || last === c1) {
      last = (await w.refs.append(SPACE, { main: w.commit(`f${n}.md`, `${crypto.randomBytes(400).toString('hex')}\n`) }))!;
      n++;
      expect(n).toBeLessThan(10);
    }
    expect((await sealed.rawCommit(last))!.toString()).toContain('Kuraa-Sealed: whole');
    expect(await sealed.resolve(`${SEALED_BEFORE}${SPACE}/${DEVICE}`)).toBe(c1);
    // The next builds on it again.
    const next = await w.refs.append(SPACE, { main: w.commit('after.md', 'after\n') });
    expect((await sealed.commit(next!))!.parents).toEqual([last]);
    w.refs.close();
  });
});

describe('sealed refs, whole packs no oftener than a floor (0868, item 7; the trial, 2026-12-18)', () => {
  it('keep a small history’s chain thin past its whole pack’s size, until the packs since come to the least', async () => {
    const least = { value: WHOLE_LEAST };
    const w = workspace(DEVICE, { wholeLeast: least });
    const c1 = await w.refs.append(SPACE, { main: w.commit('plan.md', 'p\n') });
    const sealed = await w.refs.sealed();
    // Packs many times the first history's size, and still no whole pack: each builds on its last.
    let last = c1!;
    for (let n = 0; n < 4; n++) {
      const next = (await w.refs.append(SPACE, { main: w.commit(`f${n}.md`, `${crypto.randomBytes(4000).toString('hex')}\n`) }))!;
      expect((await sealed.commit(next))!.parents).toEqual([last]);
      last = next;
    }
    // The floor lowered to what the packs since come to: the next is whole.
    let since = 0;
    for (let at = last; at !== c1; at = (await sealed.commit(at))!.parents[0]!) for (const e of await sealed.list(`${at}:pack`, { sizes: true })) since += e.size ?? 0;
    expect(since).toBeGreaterThan(0);
    least.value = since;
    const next = await w.refs.append(SPACE, { main: w.commit('after.md', 'after\n') });
    expect((await sealed.commit(next!))!.parents).toEqual([]);
    w.refs.close();
  });
});

describe('sealed refs, offered and taken (0868, step 3)', () => {
  const OTHER = '12'.repeat(32);

  it('fetch another device’s chain as it says it, and take it as it grows and is made whole', async () => {
    const a = workspace(DEVICE, { wholeLeast: { value: 0 } });
    const b = workspace(OTHER);
    await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    expect(await b.refs.said()).toEqual(await a.refs.said());
    // Heard again as it is: nothing fetched.
    await b.refs.heard(await linkTo(a));
    // Grown: taken as a fast-forward.
    await a.refs.append(SPACE, { main: a.commit('notes.md', 'n\n') });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    expect(await b.refs.said()).toEqual(await a.refs.said());
    // Made whole (no parent): taken in place of the chain, the one move that is not a fast-forward.
    const sealedA = await a.refs.sealed();
    let tip = (await a.refs.said())[`${SPACE}/${DEVICE}`]!;
    for (let n = 0; (await sealedA.commit(tip))!.parents.length; n++) {
      tip = (await a.refs.append(SPACE, { main: a.commit(`f${n}.md`, `${crypto.randomBytes(400).toString('hex')}\n`) }))!;
      expect(n).toBeLessThan(10);
    }
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    expect((await b.refs.said())[`${SPACE}/${DEVICE}`]).toBe(tip);
    a.refs.close();
    b.refs.close();
  });

  it('take a chain made whole since what is held, its whole pack under its tip: offered only with packs on it (the Issues review, 2026-12-18)', async () => {
    const a = workspace(DEVICE, { wholeLeast: { value: 0 } });
    const b = workspace(OTHER);
    await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    await a.refs.append(SPACE, { main: a.commit('notes.md', 'n\n') });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    // Made whole while b was away, and a pack written on it before b fetches again.
    const sealedA = await a.refs.sealed();
    let tip = (await a.refs.said())[`${SPACE}/${DEVICE}`]!;
    for (let n = 0; (await sealedA.commit(tip))!.parents.length; n++) {
      tip = (await a.refs.append(SPACE, { main: a.commit(`f${n}.md`, `${crypto.randomBytes(400).toString('hex')}\n`) }))!;
      expect(n).toBeLessThan(10);
    }
    const on = await a.refs.append(SPACE, { main: a.commit('after.md', 'after\n') });
    expect((await sealedA.commit(on!))!.parents).toEqual([tip]);
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    expect((await b.refs.said())[`${SPACE}/${DEVICE}`]).toBe(on);
    expect(b.said.filter((m) => m.includes('not taken'))).toEqual([]);
    a.refs.close();
    b.refs.close();
  });

  it('refuse a fork of a chain once, saying its numbers and its first commit, and fetch that tip no more (0868, item 8)', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    const stateFile = join(a.dir, '.git', 'kuraa', 'history', 'sealed-refs.json');
    const c1 = await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    const atC1 = readFileSync(stateFile);
    await a.refs.append(SPACE, { main: a.commit('notes.md', 'n\n') });
    await a.refs.append(SPACE, { main: a.commit('more.md', 'm\n') });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    // a's chain set back to its first commit, its state with it, and written on again: a line beside the one b holds,
    // on the same whole pack, numbered past it.
    const sealedA = await a.refs.sealed();
    await sealedA.setRef(a.refs.refOf(SPACE), c1!, { mayFail: true });
    writeFileSync(stateFile, atC1);
    // Read again, as a device started again reads it.
    (a.refs as unknown as { state: unknown }).state = undefined;
    for (const f of ['x.md', 'y.md', 'z.md']) await a.refs.append(SPACE, { main: a.commit(f, `${f}\n`) });
    const forked = (await a.refs.said())[`${SPACE}/${DEVICE}`]!;
    expect(await sealedA.isAncestor(c1!, forked)).toBe(true);
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(0);
    const refusals = () => b.said.filter((m) => m.includes('not taken'));
    expect(refusals()).toHaveLength(1);
    expect(refusals()[0]).toContain(`nor made whole since (4, on ${c1!.slice(0, 8)}… whole at 1)`);
    // Said again as it is: neither fetched nor said again.
    await b.refs.heard(await linkTo(a));
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(0);
    expect(refusals()).toHaveLength(1);
    a.refs.close();
    b.refs.close();
  });

  it('ask nothing of a device that has not let this one in, and fetch once it does (0961: the App Testing server, 2026-12-19)', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    const link = await linkTo(a);
    let opened = 0;
    const openGit = link.openGit.bind(link);
    let letIn!: () => void;
    const lets = new Promise<void>((r) => (letIn = r));
    Object.assign(link, { letInThere: false, openGit: (...a: Parameters<PeerLink['openGit']>) => (opened++, openGit(...a)), theyLetInHere: () => lets });
    // Said its refs twice while it has not let this device in: no stream opened, said once.
    await b.refs.heard(link);
    await b.refs.heard(link);
    expect(opened).toBe(0);
    expect(b.said.filter((m) => m.includes('has not let this device in'))).toHaveLength(1);
    expect(await b.refs.said()).toEqual({});
    // Let in: what it said is fetched.
    (link as { letInThere: boolean }).letInThere = true;
    letIn();
    await vi.waitFor(async () => expect(await b.refs.said()).toEqual(await a.refs.said()));
    expect(opened).toBe(1);
    expect(b.said.join('\n')).not.toContain('closed the stream without answering');
    a.refs.close();
    b.refs.close();
  });

  it('say a chain waits for its key while its epoch does not open here, and no more once it does (0961)', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    const first = a.commit('plan.md', 'p\n');
    await a.refs.append(SPACE, { main: first });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    expect(b.refs.waitsForKey(SPACE)).toBe(false);
    expect(b.refs.keyAwaitedSince()).toBeNull();
    // Here, all of it, but sealed for no key of this device's yet: nothing taken, and it says why.
    epochs.delete(a.epoch);
    await b.refs.read();
    expect(b.taken).toEqual([]);
    expect(b.refs.waitsForKey(SPACE)).toBe(true);
    const since = b.refs.keyAwaitedSince();
    expect(since).toBeGreaterThan(0);
    // Read again, still waiting: since the first time.
    await b.refs.read();
    expect(b.refs.keyAwaitedSince()).toBe(since);
    expect(b.refs.waitsForKey('ee'.repeat(16))).toBe(false);
    // Its key come: read, and waiting no more.
    epochs.add(a.epoch);
    await b.refs.read();
    expect(b.taken.map((t) => t.refs.main)).toEqual([first]);
    expect(b.refs.waitsForKey(SPACE)).toBe(false);
    expect(b.refs.keyAwaitedSince()).toBeNull();
    a.refs.close();
    b.refs.close();
  });

  it('fetch again what a device says while a fetch from it is still going, once that one ends', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    const link = await linkTo(a);
    // The device moves on and says so as the first fetch from it ends: that word must not be lost to it.
    const fetchFrom = b.refs.fetchFrom.bind(b.refs);
    let once = false;
    b.refs.fetchFrom = async (l: PeerLink) => {
      const n = await fetchFrom(l);
      if (!once) {
        once = true;
        await a.refs.append(SPACE, { main: a.commit('notes.md', 'n\n') });
        (link as { sealed: unknown }).sealed = await a.refs.said();
        await b.refs.heard(link);
      }
      return n;
    };
    await b.refs.heard(link);
    expect(await b.refs.said()).toEqual(await a.refs.said());
    a.refs.close();
    b.refs.close();
  });

  // 1000 A16: the fetch went on with the link it began with, and ended with it: what the device said on the link that
  // replaced it meanwhile was not fetched until it said it again.
  it('fetch what a device says on a link that replaced the one a fetch from it began with, once that one ends', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    const first = await linkTo(a);
    const fetchFrom = b.refs.fetchFrom.bind(b.refs);
    let once = false;
    b.refs.fetchFrom = async (l: PeerLink) => {
      const n = await fetchFrom(l);
      if (!once) {
        once = true;
        // The device moves on, and reconnects as the first fetch from it ends: its old link closed, a new one says so.
        await a.refs.append(SPACE, { main: a.commit('notes.md', 'n\n') });
        (first as { closed: boolean }).closed = true;
        await b.refs.heard(await linkTo(a));
      }
      return n;
    };
    await b.refs.heard(first);
    expect(await b.refs.said()).toEqual(await a.refs.said());
    a.refs.close();
    b.refs.close();
  });

  it('take nothing of a device whose person does not read the space, nor commits not signed by its key now', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    notReading.add(DEVICE);
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(0);
    expect(b.said.join('\n')).toContain('does not read the space');
    notReading.clear();
    // Its key now another (rotated, or the chain signed by someone else): refused.
    keysOf.set(DEVICE, crypto.keyPair().publicKey.toString('hex'));
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(0);
    expect(b.said.join('\n')).toContain('not signed by its key now');
    expect(await b.refs.said()).toEqual({});
    a.refs.close();
    b.refs.close();
  });

  it('take the chain of a device that signed in again with a new key: begun again at once on the base it was on, all since signed by that key (0433, 1004)', async () => {
    const w = workspace();
    const other = workspace('12'.repeat(32));
    const base = await w.refs.append(SPACE, { main: w.commit('plan.md', 'the plan\n') });
    const before = await w.refs.append(SPACE, { main: w.commit('two.md', 'more\n') });
    expect(await other.refs.fetchFrom(await linkTo(w))).toBe(1);
    w.signInAgain();
    // Nothing of the space moved since: its chain is made again all the same, as nobody takes the one before now.
    const refs = { main: git(w.dir, 'rev-parse', 'HEAD') };
    const again = await w.refs.append(SPACE, refs);
    expect(again).not.toBe(before);
    expect((await (await w.refs.sealed()).commit(again!))!.parents).toEqual([base]);
    expect(await other.refs.fetchFrom(await linkTo(w))).toBe(1);
    // Then as ever: nothing where nothing moved, and a thin pack on it where it did.
    expect(await w.refs.append(SPACE, refs)).toBeNull();
    const next = await w.refs.append(SPACE, { main: w.commit('three.md', 'and more\n') });
    expect((await (await w.refs.sealed()).commit(next!))!.parents).toEqual([again]);
    expect(await other.refs.fetchFrom(await linkTo(w))).toBe(1);
    expect(other.said.filter((m) => m.includes('not taken'))).toEqual([]);
    w.refs.close();
    other.refs.close();
  });

  it('take up a fetch broken off at the blob it broke at, the chain taken only once all of it is here', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    const fresh = workspace('34'.repeat(32));
    await a.refs.append(SPACE, { main: a.commit('photo.bin', crypto.randomBytes(300_000)) });
    // Broken in its pack's part: nothing taken, but what came whole (its commit, trees and envelope) kept.
    expect(await b.refs.fetchFrom(await linkTo(a, { cutAt: 100_000 }))).toBe(0);
    expect(b.said.join('\n')).toContain('sealed refs not fetched');
    expect(await b.refs.said()).toEqual({});
    const tip = (await a.refs.said())[`${SPACE}/${DEVICE}`]!;
    const envelope = (await (await a.refs.sealed()).list(tip, { recursive: true })).find((e) => e.path === 'envelope')!.oid;
    expect(await (await b.refs.sealed()).has(envelope)).toBe(true);
    // Taken up: the envelope not asked for again, the chain taken.
    const again = { bytes: 0 };
    expect(await b.refs.fetchFrom(await linkTo(a, { got: again }))).toBe(1);
    const whole = { bytes: 0 };
    expect(await fresh.refs.fetchFrom(await linkTo(a, { got: whole }))).toBe(1);
    expect(again.bytes).toBeLessThan(whole.bytes);
    expect(await b.refs.said()).toEqual(await a.refs.said());
    for (const w of [a, b, fresh]) w.refs.close();
  });

  it('fetch and take past another chain’s commit left here without its trees, which no device serves any more (1043: the App Testing server, 2026-12-26)', async () => {
    const a = workspace(DEVICE, { wholeLeast: { value: 0 } });
    const b = workspace(OTHER);
    const s = workspace('34'.repeat(32));
    // Bo's chain names a commit of Ada's as a parent, as he took her work in.
    const fromA = a.commit('plan.md', 'p\n');
    await a.refs.append(SPACE, { main: fromA });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    git(b.dir, 'reset', '-q', '--hard', fromA);
    await b.refs.append(SPACE, { main: b.commit('notes.md', 'n\n') });
    const a2 = (await a.refs.append(SPACE, { main: a.commit('more.md', 'm\n') }))!;
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    git(b.dir, 'merge', '-q', '--no-edit', git(a.dir, 'rev-parse', 'HEAD'));
    const merged = git(b.dir, 'rev-parse', 'HEAD');
    const b2 = (await b.refs.append(SPACE, { main: merged }))!;
    const sealedA = await a.refs.sealed();
    expect((await (await b.refs.sealed()).commit(b2))!.parents).toContain(a2);
    // The server has that commit of Ada's and its first tree, and not the trees under it: a fetch broken off there, as
    // a release before kept a commit as it came.
    const sealedS = await s.refs.sealed();
    const top = (await sealedA.treeAt(a2))!;
    await sealedS.writeObject('commit', (await sealedA.rawCommit(a2))!);
    await sealedS.writeObject('tree', (await sealedA.readMany([top])).get(top)!.data);
    // Ada's chain is made whole since, and Bo holds it so: he serves that commit of hers no more.
    let tip = a2;
    for (let n = 0; (await sealedA.commit(tip))!.parents.length; n++) {
      tip = (await a.refs.append(SPACE, { main: a.commit(`f${n}.md`, `${crypto.randomBytes(400).toString('hex')}\n`) }))!;
      expect(n).toBeLessThan(10);
    }
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    // The server takes both chains from Bo all the same, and serves them on, that commit left out.
    expect(await s.refs.fetchFrom(await linkTo(b))).toBe(2);
    expect(s.said.filter((m) => m.includes('not fetched') || m.includes('not taken'))).toEqual([]);
    expect(await s.refs.said()).toEqual(await b.refs.said());
    const fresh = workspace('56'.repeat(32));
    expect(await fresh.refs.fetchFrom(await linkTo(s))).toBe(2);
    expect(fresh.said.filter((m) => m.includes('not fetched') || m.includes('not taken'))).toEqual([]);
    await fresh.refs.read();
    expect(git(fresh.dir, 'cat-file', '-t', merged)).toBe('commit');
    for (const w of [a, b, s, fresh]) w.refs.close();
  });

  it('keep no commit before its trees, wherever a fetch breaks off (1043)', async () => {
    const a = workspace();
    await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    await a.refs.append(SPACE, { main: a.commit('notes.md', 'n\n') });
    const kinds = (w: ReturnType<typeof workspace>) => {
      const sealed = join(w.dir, '.git', 'kuraa', 'history', 'sealed.git');
      const all = git(sealed, 'cat-file', '--batch-all-objects', '--batch-check').split('\n').filter(Boolean).map((l) => l.split(' '));
      for (const [oid, type] of all) if (type === 'commit') expect(() => git(sealed, 'ls-tree', '-r', oid!)).not.toThrow();
      return all.map(([, type]) => type!);
    };
    // Broken off at each place in what comes first, two commits and their trees: while the second commit comes, the
    // first's trees are here and it not yet; nowhere a commit whose trees are not.
    let treesAlone = 0;
    for (let cutAt = 100; cutAt <= 3000; cutAt += 50) {
      const b = workspace(OTHER);
      await b.refs.fetchFrom(await linkTo(a, { cutAt }));
      const here = kinds(b);
      if (here.includes('tree') && !here.includes('commit')) treesAlone++;
      b.refs.close();
    }
    expect(treesAlone).toBeGreaterThan(0);
    a.refs.close();
  });

  it('go on with a large part from where its link went, over links that each pass less than the part', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    const photo = crypto.randomBytes(300_000);
    await a.refs.append(SPACE, { main: a.commit('photo.bin', photo) });
    // Each link passes 120 kB and goes (a phone open for seconds): no one of them could bring the file's part whole.
    let tries = 0;
    let taken = 0;
    while (!taken && tries < 8) {
      tries++;
      taken = await b.refs.fetchFrom(await linkTo(a, { cutAt: 120_000 }));
    }
    expect(taken).toBe(1);
    expect(tries).toBeLessThanOrEqual(5);
    // The part is whole as it was sealed: named by what it holds, as every blob taken is.
    const tip = (await a.refs.said())[`${SPACE}/${DEVICE}`]!;
    const large = (await (await a.refs.sealed()).list(tip, { recursive: true })).filter((e) => e.path.startsWith('large/'));
    expect(large.length).toBeGreaterThan(0);
    expect(await (await b.refs.sealed()).missing(large.map((e) => e.oid))).toEqual([]);
    for (const w of [a, b]) w.refs.close();
  });

  it('count a first copy as it comes, by the sizes its trees say, large files too; taken up, from what is here already (0927)', async () => {
    const a = workspace();
    const counting = { value: new CopyProgress() as CopyProgress | null };
    const b = workspace(OTHER, { progress: counting });
    a.commit('notes.md', 'Notes.\n');
    await a.refs.append(SPACE, { main: a.commit('photo.bin', crypto.randomBytes(300_000)) });
    // What there is: every blob of the chain's commit, its envelope, pack parts and the large file's parts.
    const tip = (await a.refs.said())[`${SPACE}/${DEVICE}`]!;
    const blobs = (await (await a.refs.sealed()).list(tip, { recursive: true, sizes: true })).filter((e) => e.type === 'blob');
    expect(blobs.some((e) => e.path.startsWith('large/'))).toBe(true);
    const all = blobs.reduce((n, e) => n + e.size!, 0);
    // Broken off: some of it here, not all.
    expect(await b.refs.fetchFrom(await linkTo(a, { cutAt: 150_000 }))).toBe(0);
    const broken = counting.value!.count()!;
    expect(broken.of).toBe(all);
    expect(broken.came).toBeGreaterThan(0);
    expect(broken.came).toBeLessThan(all);
    // Taken up after a restart, counted anew: what is here counted as come at once, then the rest.
    counting.value = new CopyProgress();
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    expect(counting.value.count()).toMatchObject({ came: all, of: all });
    // Nothing counted where no copy waits.
    const c = workspace('34'.repeat(32), { progress: { value: null } });
    expect(await c.refs.fetchFrom(await linkTo(a))).toBe(1);
    for (const w of [a, b, c]) w.refs.close();
  });

  it('fetch nothing past the room this device has, said as that, and fetch once there is room again, as it is asked at each fetch (the trial, 2026-12-18)', async () => {
    const a = workspace();
    const room = { value: 0 };
    const b = workspace(OTHER, { room });
    await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(0);
    expect(b.said.join('\n')).toContain('more than this device has room for');
    expect(b.said.join('\n')).not.toContain('named its commits wrongly');
    room.value = 1e9;
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    a.refs.close();
    b.refs.close();
  });

  it('take no more of one device’s chains than it carries for one device', async () => {
    const a = workspace();
    const b = workspace(OTHER, { carryMost: 1000 });
    await a.refs.append(SPACE, { main: a.commit('photo.bin', crypto.randomBytes(5000)) });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(0);
    expect(b.said.join('\n')).toContain('over what this device carries for one device');
    expect(await b.refs.said()).toEqual({});
    a.refs.close();
    b.refs.close();
  });

  it('keep what is held over a chain moved back, to its own older whole pack too, whoever passes it on: nothing taken, nothing said', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    const c1 = await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    const c2 = await a.refs.append(SPACE, { main: a.commit('notes.md', 'n\n') });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    // Passed on moved back to its first commit: a whole pack, signed rightly by its device, but older than what is held.
    // Said behind, as a device the later push has not reached yet says it (the trial, 2026-12-18): passed over quietly.
    const sealedA = await a.refs.sealed();
    await sealedA.setRef(a.refs.refOf(SPACE), c1!, { mayFail: true });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(0);
    expect(b.said.filter((m) => m.includes('not taken'))).toEqual([]);
    expect((await b.refs.said())[`${SPACE}/${DEVICE}`]).toBe(c2);
    a.refs.close();
    b.refs.close();
  });
});

describe('sealed refs, a chain said behind what is held (0868, item 8; the trial, 2026-12-18)', () => {
  it('pass over its own chain said behind this one’s, saying nothing: every push leaves the others behind', async () => {
    const a = workspace();
    const c1 = (await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') }))!;
    const c2 = (await a.refs.append(SPACE, { main: a.commit('notes.md', 'n\n') }))!;
    expect(await a.refs.take(SPACE, DEVICE, c1)).toBe(false);
    expect(await (await a.refs.sealed()).resolve(a.refs.refOf(SPACE))).toBe(c2);
    expect(a.said.filter((m) => m.includes('not taken'))).toEqual([]);
    a.refs.close();
  });

  it('pass over another device’s chain said behind what is held, from before its whole pack too, saying nothing: its number runs on across whole packs', async () => {
    const a = workspace(DEVICE, { wholeLeast: { value: 0 } });
    const b = workspace('56'.repeat(32));
    const c1 = (await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') }))!;
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    // Pushes until a whole pack replaces the chain: c1 is then on no chain held, only in the past of one.
    const sealed = await a.refs.sealed();
    let last = c1;
    let n = 0;
    while ((await sealed.commit(last))!.parents.length || last === c1) {
      last = (await a.refs.append(SPACE, { main: a.commit(`f${n}.md`, `${crypto.randomBytes(400).toString('hex')}\n`) }))!;
      n++;
      expect(n).toBeLessThan(10);
    }
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    const held = await (await b.refs.sealed()).resolve(a.refs.refOf(SPACE));
    expect(held).toBe(last);
    // A third device, behind, says a's chain at c1 (the phone, waking): b keeps what it holds, and says nothing.
    expect(await b.refs.take(SPACE, DEVICE, c1)).toBe(false);
    expect(await (await b.refs.sealed()).resolve(a.refs.refOf(SPACE))).toBe(last);
    expect(b.said.filter((m) => m.includes('not taken'))).toEqual([]);
    a.refs.close();
    b.refs.close();
  });
});

describe('sealed refs of a device brought back from a backup (0868, item 8)', () => {
  const SERVER = '56'.repeat(32);

  /** The device as it was after its first pack, its later packs on the server alone: its chain and state set back, its history without them. */
  async function broughtBack(later: string[]) {
    const a = workspace();
    const server = workspace(SERVER, { readsNothing: true });
    const c1 = (await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') }))!;
    const backup = temp();
    cpSync(a.dir, backup, { recursive: true });
    for (const f of later) await a.refs.append(SPACE, { main: a.commit(f, `${f}\n`) });
    const lost = git(a.dir, 'rev-parse', 'HEAD');
    expect(await server.refs.fetchFrom(await linkTo(a))).toBe(1);
    a.refs.close();
    rmSync(a.dir, { recursive: true, force: true });
    cpSync(backup, a.dir, { recursive: true });
    const back = a.reopened();
    expect(() => git(a.dir, 'cat-file', '-e', lost)).toThrow();
    return { a, back, server, c1, lost };
  }

  const refAt = async (w: { refs: SealedRefs }) => (await w.refs.said())[`${SPACE}/${DEVICE}`]!;

  it('read back what it had written since, where only a server has it, before its chain is written again', async () => {
    const { a, back, server, lost } = await broughtBack(['notes.md', 'more.md']);
    expect(await back.fetchFrom(await linkTo(server))).toBe(1);
    // Asked to write at once, before it is read: nothing yet, as a chain begun again would take the place of the server's.
    await back.read();
    expect(git(a.dir, 'cat-file', '-t', lost)).toBe('commit');
    expect(a.taken.at(-1)).toMatchObject({ by: a.signing.publicKey.toString('hex'), refs: { main: lost } });
    // Then its chain goes on, taken by the server as newer.
    const next = (await back.append(SPACE, { main: a.commit('after.md', 'a\n') }))!;
    expect(await server.refs.fetchFrom(await linkTo({ ...a, refs: back }))).toBe(1);
    expect(await refAt(server)).toBe(next);
    back.close();
    server.refs.close();
  });

  it('write nothing over the chain a server gave it until that is read', async () => {
    const { a, back, server, lost } = await broughtBack(['notes.md']);
    const link = await linkTo(server);
    const fetched = back.fetchFrom(link);
    const wrote = back.append(SPACE, { main: a.commit('after.md', 'a\n') });
    await Promise.all([fetched, wrote]);
    await back.read();
    expect(git(a.dir, 'cat-file', '-t', lost)).toBe('commit');
    back.close();
    server.refs.close();
  });

  it.each([['fewer', ['x.md']], ['more', ['x.md', 'y.md', 'z.md', 'w.md']]])('having written on beside it already, %s packs than the server has: that read back too, and its chain begun again past both, which the server takes', async (_, since) => {
    const { a, back, server, c1, lost } = await broughtBack(['notes.md', 'more.md']);
    for (const f of since) await back.append(SPACE, { main: a.commit(f, `${f}\n`) });
    const beside = await refAt({ refs: back });
    expect(await (await back.sealed()).isAncestor(c1, beside)).toBe(true);
    // The server takes nothing of it: a line beside the one it holds.
    expect(await server.refs.fetchFrom(await linkTo({ ...a, refs: back }))).toBe(0);
    // Hearing the server's, it reads what it had written there.
    expect(await back.fetchFrom(await linkTo(server))).toBe(1);
    await back.read();
    expect(git(a.dir, 'cat-file', '-t', lost)).toBe('commit');
    expect(a.said.some((m) => m.includes('further on another device'))).toBe(true);
    // Its next, though nothing of its own moved, holds what it wrote since; the server takes it.
    const next = (await back.append(SPACE, { main: git(a.dir, 'rev-parse', 'HEAD') }))!;
    expect(next).not.toBe(beside);
    expect(await server.refs.fetchFrom(await linkTo({ ...a, refs: back }))).toBe(1);
    expect(await refAt(server)).toBe(next);
    // And it is quiet after: the server's is its own now.
    expect(await back.append(SPACE, { main: git(a.dir, 'rev-parse', 'HEAD') })).toBeNull();
    back.close();
    server.refs.close();
  });
});

describe('sealed refs, read (0868, step 4)', () => {
  const OTHER = '56'.repeat(32);

  it('read another device’s chain of a space it reads: each pack opened and taken in, in order, from where it was left', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    const first = a.commit('plan.md', 'p\n');
    await a.refs.append(SPACE, { main: first });
    const second = a.commit('notes.md', 'n\n');
    await a.refs.append(SPACE, { main: second });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect(b.taken).toEqual([
      { by: a.signing.publicKey.toString('hex'), space: SPACE, refs: { main: first } },
      { by: a.signing.publicKey.toString('hex'), space: SPACE, refs: { main: second } },
    ]);
    expect(git(b.dir, 'cat-file', '-p', `${second}:notes.md`)).toBe('n');
    expect(b.refs.chainRead(a.signing.publicKey.toString('hex'), SPACE)).toBe(true);
    // Grown: only its new pack read.
    const third = a.commit('more.md', 'm\n');
    await a.refs.append(SPACE, { main: third });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect(b.taken.map((t) => t.refs.main)).toEqual([first, second, third]);
    // Its own chain it does not read: its work is in its history.
    expect(a.taken).toEqual([]);
    a.refs.close();
    b.refs.close();
  });

  it('name the chains whose work it took in as parents, its pack building on them; a device holding its chain alone reads theirs too', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    const c = workspace('bc'.repeat(32));
    const fromA = a.commit('plan.md', 'p\n');
    await a.refs.append(SPACE, { main: fromA });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    // Bo works on Ada's: his chain begins whole.
    git(b.dir, 'reset', '-q', '--hard', fromA);
    const b1 = await b.refs.append(SPACE, { main: b.commit('notes.md', 'n\n') });
    // Ada goes on; Bo takes it in and merges it.
    const a2 = await a.refs.append(SPACE, { main: a.commit('more.md', `${crypto.randomBytes(2000).toString('hex')}\n`) });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    git(b.dir, 'merge', '-q', '--no-edit', git(a.dir, 'rev-parse', 'HEAD'));
    const merged = git(b.dir, 'rev-parse', 'HEAD');
    const b2 = await b.refs.append(SPACE, { main: merged });
    // His commit names his last and Ada's chain's commit he took it from; its pack builds on both, so holds little.
    const sealedB = await b.refs.sealed();
    expect((await sealedB.commit(b2!))!.parents).toEqual([b1, a2]);
    const pack = (await sealedB.list(b2!, { recursive: true, sizes: true })).find((e) => e.path === 'pack/0001')!;
    expect(pack.size!).toBeLessThan(2000);
    // Cy meets Bo alone, who holds no ref of Ada's chain (let go of): Bo's chain, with Ada's commits in its ancestry,
    // taken; and read, Ada's first where Bo's builds on them.
    await sealedB.deleteRef(`refs/sealed/${SPACE}/${DEVICE}`);
    expect(await c.refs.fetchFrom(await linkTo(b))).toBe(1);
    await c.refs.read();
    const [byA, byB] = [a.signing.publicKey.toString('hex'), b.signing.publicKey.toString('hex')];
    expect(c.taken.map((t) => t.by)).toEqual([byB, byA, byA, byB]);
    expect(git(c.dir, 'cat-file', '-t', merged)).toBe('commit');
    for (const w of [a, b, c]) w.refs.close();
  });

  it('read nothing of a space its person does not read, nor what its epoch does not open here yet', async () => {
    const a = workspace();
    const b = workspace(OTHER, { readsNothing: true });
    await a.refs.append(SPACE, { main: a.commit('plan.md', 'p\n') });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect(b.taken).toEqual([]);
    const c = workspace('78'.repeat(32));
    epochs.delete(a.epoch);
    expect(await c.refs.fetchFrom(await linkTo(a))).toBe(1);
    await c.refs.read();
    expect(c.taken).toEqual([]);
    // Its epoch opened since: read.
    epochs.add(a.epoch);
    await c.refs.read();
    expect(c.taken).toHaveLength(1);
    for (const w of [a, b, c]) w.refs.close();
  });
});

describe('sealed refs of a workspace sealed in part (0868, step 7; 0938)', () => {
  it('serve a device the chains of the spaces it holds alone: of another, no ref, commit nor size', async () => {
    const a = workspace();
    const b = workspace('56'.repeat(32));
    const other = '12'.repeat(16);
    const plan = a.commit('plan.md', 'p\n');
    await a.refs.append(SPACE, { main: plan });
    const hidden = (await a.refs.append(other, { main: a.commit('diary.md', 'd\n') }))!;
    // Even where it was said the other's ref, and says it has its commit.
    expect(await b.refs.fetchFrom(await linkTo(a, { gives: (space) => space === SPACE }))).toBe(1);
    expect(Object.keys(await b.refs.said())).toEqual([`${SPACE}/${DEVICE}`]);
    expect(await (await b.refs.sealed()).has(hidden)).toBe(false);
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    expect(Object.keys(await b.refs.said()).sort()).toEqual([`${SPACE}/${DEVICE}`, `${other}/${DEVICE}`].sort());
    a.refs.close();
    b.refs.close();
  });
});

describe('sealed refs of a device that let past versions go (0868, step 7; 0756)', () => {
  const OTHER = '56'.repeat(32);
  /** Two takes of a photo, the first let go of: its id and bytes, the tip, and the first taken out of the history. */
  const takes = async (w: ReturnType<typeof workspace>) => {
    const first = randomBytes(100 * 1024);
    const made = w.commit('photo.bin', first);
    const oid = git(w.dir, 'rev-parse', `${made}:photo.bin`);
    const tip = w.commit('photo.bin', randomBytes(100 * 1024));
    const letGo = async () => {
      const repo = repositoryAt(w.dir);
      await letGoListFor(await repo.gitDir()).add(new Map([[oid, { type: 'blob' as const, size: first.length, space: SPACE, commit: made, path: 'photo.bin' }]]));
      expect(await repo.dropVersions([oid])).toBe(1);
    };
    return { first, oid, tip, letGo };
  };
  /** Whether an object is in a history itself: `has` counts a version let go of as had. */
  const has = async (dir: string, oid: string) => !(await repositoryAt(dir).missing([oid])).length;

  it('begin a chain once each is had from another device, sealed without being written into its history again; another reads all of it', async () => {
    const copies: { value: FetchVersions | null } = { value: null };
    const a = workspace(DEVICE, { copies });
    const b = workspace(OTHER);
    const { first, oid, tip, letGo } = await takes(a);
    await letGo();
    // No whole copy to be had: nothing written, said in Health, and waiting.
    expect(await a.refs.append(SPACE, { main: tip })).toBeNull();
    expect([a.refs.lacks, (await a.refs.refused()).length]).toEqual([true, 1]);
    // One that gives other bytes for it: no better.
    copies.value = async () => new Map([[oid, randomBytes(64)]]);
    expect(await a.refs.append(SPACE, { main: tip })).toBeNull();
    copies.value = async (wanted) => new Map(wanted.map((w) => [w.oid, first]));
    expect(await a.refs.append(SPACE, { main: tip })).not.toBeNull();
    expect([a.refs.lacks, (await a.refs.refused()).length]).toEqual([false, 0]);
    expect(await has(a.dir, oid)).toBe(false);
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect((await repositoryAt(b.dir).read(oid)).equals(first)).toBe(true);
    expect(await has(b.dir, tip)).toBe(true);
    a.refs.close();
    b.refs.close();
  });

  it('take in another’s whole pack that holds one, by the copy it brings: asked of no one, and left let go of', async () => {
    const asked: string[] = [];
    const a = workspace();
    const b = workspace(OTHER, { copies: { value: async (wanted) => (asked.push(...wanted.map((w) => w.oid)), new Map()) } });
    const { first, oid, tip } = await takes(a);
    await a.refs.append(SPACE, { main: tip });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect(await has(b.dir, oid)).toBe(true);
    // Its past version let go of there; then a's chain made whole again.
    const repo = repositoryAt(b.dir);
    await letGoListFor(await repo.gitDir()).add(new Map([[oid, { type: 'blob' as const, size: first.length, space: SPACE, commit: tip, path: 'photo.bin' }]]));
    await repo.dropVersions([oid]);
    expect(await has(b.dir, oid)).toBe(false);
    a.signInAgain();
    await a.refs.append(SPACE, { main: tip });
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect(b.taken).toHaveLength(2);
    expect(await b.refs.refused()).toEqual([]);
    expect([asked, await has(b.dir, oid)]).toEqual([[], false]);
    // Had back from there, asked of no one either.
    expect((await b.refs.versionHere(oid))?.equals(first)).toBe(true);
    expect(await b.refs.versionHere(tip)).toBeNull();
    a.refs.close();
    b.refs.close();
  });

  it('find one in the base another’s chain begins on, though nothing in that base was new here', async () => {
    const CY = '78'.repeat(32);
    const [a, b, c] = [workspace(), workspace(OTHER), workspace(CY)];
    const { first, oid, tip } = await takes(a);
    await a.refs.append(SPACE, { main: tip });
    expect(await c.refs.fetchFrom(await linkTo(a))).toBe(1);
    await c.refs.read();
    git(c.dir, 'checkout', '-q', '-B', 'main', tip);
    await c.refs.append(SPACE, { main: c.commit('cy.md', 'c\n') });
    // Bo has the history another way, the first take let go of, and meets Cy's chain alone, begun on Ada's base.
    git(b.dir, 'fetch', '-q', a.dir, tip);
    const repo = repositoryAt(b.dir);
    await letGoListFor(await repo.gitDir()).add(new Map([[oid, { type: 'blob' as const, size: first.length, space: SPACE, commit: tip, path: 'photo.bin' }]]));
    expect(await repo.dropVersions([oid])).toBe(1);
    await (await c.refs.sealed()).deleteRef(a.refs.refOf(SPACE));
    expect(await b.refs.versionHere(oid)).toBeNull();
    expect(await b.refs.fetchFrom(await linkTo(c))).toBe(1);
    await b.refs.read();
    expect(await has(b.dir, oid)).toBe(false);
    expect((await b.refs.versionHere(oid))?.equals(first)).toBe(true);
    for (const w of [a, b, c]) w.refs.close();
  });

  it('make a base again by the copies already sealed here, asking no one', async () => {
    const asked: string[] = [];
    const wholeLeast = { value: WHOLE_LEAST };
    const a = workspace(DEVICE, { wholeLeast, copies: { value: async (wanted) => (asked.push(...wanted.map((w) => w.oid)), new Map()) } });
    const { oid, tip, letGo } = await takes(a);
    await a.refs.append(SPACE, { main: tip });
    const before = await a.refs.append(SPACE, { main: a.commit('long.md', `${randomBytes(4000).toString('hex')}\n`) });
    await letGo();
    wholeLeast.value = 0;
    const whole = await a.refs.append(SPACE, { main: git(a.dir, 'rev-parse', 'HEAD') });
    expect(whole).not.toBeNull();
    expect(whole).not.toBe(before);
    expect(asked).toEqual([]);
    const said = JSON.parse((await opened(await a.refs.sealed(), whole!, 'envelope', a.epoch)).toString('utf8')) as RefEnvelope;
    expect(said.kind).toBe('whole');
    expect(Object.keys(said.large ?? {})).toContain(oid);
    a.refs.close();
  });
});

describe('sealed refs held by a server (0868, step 4; 0849)', () => {
  const SERVER = '9a'.repeat(32);

  it('say a member’s latest work held once the other holds its chain’s last commit with it, or a later one', async () => {
    const a = workspace();
    const server = workspace(SERVER, { readsNothing: true });
    const first = a.commit('plan.md', 'p\n');
    await a.refs.append(SPACE, { main: first });
    // Held nowhere yet: not held.
    expect(await a.refs.holds(SPACE, 'main', first, undefined)).toBe(false);
    expect(await server.refs.fetchFrom(await linkTo(a))).toBe(1);
    const held = (await server.refs.chainsOf(SPACE))[DEVICE];
    expect(held).toBe((await a.refs.said())[`${SPACE}/${DEVICE}`]);
    expect(await a.refs.holds(SPACE, 'main', first, held)).toBe(true);
    // A commit not on the chain yet (on its way): not held, wherever the server is.
    const second = a.commit('notes.md', 'n\n');
    expect(await a.refs.holds(SPACE, 'main', second, held)).toBe(false);
    // On the chain, but the server holds the commit before: not held; once it has the new one, held.
    await a.refs.append(SPACE, { main: second });
    expect(await a.refs.holds(SPACE, 'main', second, held)).toBe(false);
    expect(await server.refs.fetchFrom(await linkTo(a))).toBe(1);
    expect(await a.refs.holds(SPACE, 'main', second, (await server.refs.chainsOf(SPACE))[DEVICE])).toBe(true);
    // An older commit is held by the newer chain commit too.
    expect(await a.refs.holds(SPACE, 'main', first, (await server.refs.chainsOf(SPACE))[DEVICE])).toBe(true);
    a.refs.close();
    server.refs.close();
  });
});

describe('sealed refs, binary files on their own (0868, step 5)', () => {
  const OTHER = '56'.repeat(32);
  const envelopeOf = async (w: ReturnType<typeof workspace>, commit: string) =>
    JSON.parse((await opened(await w.refs.sealed(), commit, 'envelope', w.epoch)).toString()) as RefEnvelope;
  const packOf = async (w: ReturnType<typeof workspace>, commit: string) => {
    const sealed = await w.refs.sealed();
    const paths = (await sealed.list(commit, { recursive: true })).map((e) => e.path).filter((p) => p.startsWith('pack/')).sort();
    return Buffer.concat(await Promise.all(paths.map((p) => opened(sealed, commit, p, w.epoch))));
  };

  it('leave binary files of 64 KiB or more out of the pack, each sealed in parts of its own, read back by another device', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    // A picture in two parts (9 MiB), a long text, a small binary file, and two the attributes say otherwise of.
    const picture = randomBytes(9 * 1024 * 1024);
    writeFileSync(join(a.dir, '.gitattributes'), '*.csv binary\n*.dat text\n');
    git(a.dir, 'add', '.gitattributes');
    a.commit('long.md', 'words\n'.repeat(20_000));
    a.commit('small.bin', randomBytes(1024));
    a.commit('table.csv', 'a,b\n'.repeat(20_000));
    a.commit('data.dat', Buffer.concat([Buffer.alloc(10), Buffer.from('x'.repeat(70_000))]));
    const first = a.commit('picture.png', picture);
    const c1 = (await a.refs.append(SPACE, { main: first }))!;
    const id = (path: string, at = first) => git(a.dir, 'rev-parse', `${at}:${path}`);
    const envelope = await envelopeOf(a, c1);
    expect(Object.keys(envelope.large ?? {}).sort()).toEqual([id('picture.png'), id('table.csv')].sort());
    const sealed = await a.refs.sealed();
    const name = envelope.large![id('picture.png')]!;
    const paths = (await sealed.list(c1, { recursive: true })).map((e) => e.path);
    expect(paths.filter((p) => p.startsWith('large/')).sort()).toEqual(
      [`large/${name.slice(0, 2)}/${name}/0001`, `large/${name.slice(0, 2)}/${name}/0002`, `large/${envelope.large![id('table.csv')]!.slice(0, 2)}/${envelope.large![id('table.csv')]}/0001`].sort(),
    );
    // Each part sealed by the epoch, bound to its copy's place, no device's.
    const part = sealedHead(await sealed.read((await sealed.list(c1, { recursive: true })).find((e) => e.path === `large/${name.slice(0, 2)}/${name}/0002`)!.oid))!;
    const body = Buffer.from(part.body);
    expect(openBlock(a.epoch, copyPlaceOf(WS, SPACE, name, '0002'), body, { nonce: part.nonce, tag: part.tag })).toBe(true);
    expect(body.equals(picture.subarray(8 * 1024 * 1024))).toBe(true);
    // The pack holds all but those two.
    const bare = temp();
    git(bare, 'init', '-q', '--bare');
    execFileSync('git', ['index-pack', '--stdin'], { cwd: bare, input: await packOf(a, c1) });
    const objects = execFileSync('git', ['cat-file', '--batch-all-objects', '--batch-check=%(objectname)'], { cwd: bare, encoding: 'utf8' }).split('\n');
    expect(objects).toContain(id('long.md'));
    expect(objects).toContain(id('small.bin'));
    expect(objects).toContain(id('data.dat'));
    expect(objects).not.toContain(id('picture.png'));
    expect(objects).not.toContain(id('table.csv'));
    // The picture changed a little: its new version alone sealed on its own, its pack a change of nothing left out.
    picture[100] = picture[100]! ^ 1;
    const second = a.commit('picture.png', picture);
    const c2 = (await a.refs.append(SPACE, { main: second }))!;
    expect(Object.keys((await envelopeOf(a, c2)).large ?? {})).toEqual([id('picture.png', second)]);
    // Another device reads both: each version of the picture opened, checked and in its history before the pack.
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect(b.taken.map((t) => t.refs.main)).toEqual([first, second]);
    expect(git(b.dir, 'cat-file', '-s', `${first}:picture.png`)).toBe(String(picture.length));
    expect(git(b.dir, 'rev-parse', `${second}:picture.png`)).toBe(id('picture.png', second));
    expect(git(b.dir, 'cat-file', '-p', `${second}:table.csv`).startsWith('a,b')).toBe(true);
    a.refs.close();
    b.refs.close();
  }, 60_000);

  it('write a whole pack holding a version under the size of a binary file left out by itself, and read it (2026-12-18; 1000 S3)', async () => {
    const a = workspace();
    const b = workspace(OTHER);
    // A picture over the size, then a version of it under: git would store the small one as a change of the large one,
    // which the pack leaves out; built without it (1000 S3), the pack holds the small one by itself.
    const picture = randomBytes(100 * 1024);
    const first = a.commit('picture.png', picture);
    const second = a.commit('picture.png', picture.subarray(0, 40 * 1024));
    const c1 = await a.refs.append(SPACE, { main: second });
    expect(c1).not.toBeNull();
    const envelope = await envelopeOf(a, c1!);
    expect(envelope.kind).toBe('whole');
    expect(Object.keys(envelope.large ?? {})).toEqual([git(a.dir, 'rev-parse', `${first}:picture.png`)]);
    // The pack is indexed alone.
    const alone = temp();
    git(alone, 'init', '-q', '--bare');
    execFileSync('git', ['index-pack', '--stdin'], { cwd: alone, input: await packOf(a, c1!), stdio: 'pipe' });
    expect(await a.refs.refused()).toEqual([]);
    // Another device reads it: the large version from its copy, the small one from the pack, as a change of it.
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect(b.taken.map((t) => t.refs.main)).toEqual([second]);
    expect(await b.refs.refused()).toEqual([]);
    expect(git(b.dir, 'cat-file', '-s', `${second}:picture.png`)).toBe(String(40 * 1024));
    expect(git(b.dir, 'cat-file', '-s', `${first}:picture.png`)).toBe(String(picture.length));
    a.refs.close();
    b.refs.close();
  }, 60_000);

  it('build the pack without its binary files, taken in apart once only, to check that it stands alone (1000 S3)', async () => {
    const takes: number[][] = [];
    const a = workspace(DEVICE, { git: piecesTaken(takes) });
    a.commit('notes.md', 'n\n');
    const picture = randomBytes(9 * 1024 * 1024);
    const first = a.commit('picture.png', picture);
    const c1 = (await a.refs.append(SPACE, { main: first }))!;
    const envelope = await envelopeOf(a, c1);
    expect(envelope.kind).toBe('whole');
    expect(Object.keys(envelope.large ?? {})).toEqual([git(a.dir, 'rev-parse', `${first}:picture.png`)]);
    // Its whole pack checked once by itself, and the picture never in what was taken in: not built into the pack to be
    // taken out again.
    expect(takes).toHaveLength(1);
    expect(takes[0]!.reduce((n, x) => n + x, 0)).toBe(envelope.bytes);
    expect(envelope.bytes).toBeLessThan(64 * 1024);
    a.refs.close();
  }, 60_000);

  it('take a pack of parts into a quarantine from its file, and another device takes it in a part at a time, neither holding it whole (1000 S3)', async () => {
    const takesA: number[][] = [];
    const takesB: number[][] = [];
    const taken: number[][] = [];
    const a = workspace(DEVICE, { git: piecesTaken(takesA) });
    const b = workspace(OTHER, { git: piecesTaken(takesB), pieces: taken });
    // A file git takes for text (no zero byte, nor a carriage return to change), of 9 MiB that do not shrink: in the
    // pack, which is then two parts.
    const first = a.commit('data.dat', Buffer.from(randomBytes(9 * 1024 * 1024).map((x) => (x === 0 || x === 13 ? 1 : x))));
    const c1 = (await a.refs.append(SPACE, { main: first }))!;
    const envelope = await envelopeOf(a, c1);
    expect(envelope).toMatchObject({ kind: 'whole', parts: 2 });
    expect(envelope.bytes).toBeGreaterThan(PART_MOST);
    // Checked that it stands alone from the file, in pieces.
    expect(takesA).toHaveLength(1);
    expect(Math.max(...takesA[0]!)).toBeLessThanOrEqual(PART_MOST);
    expect(takesA[0]!.reduce((n, x) => n + x, 0)).toBe(envelope.bytes);
    // Read by another device: checked and taken in a part at a time.
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect(b.taken.map((t) => t.refs.main)).toEqual([first]);
    expect(taken).toHaveLength(1);
    expect(taken[0]!.length).toBe(2);
    expect(Math.max(...taken[0]!)).toBeLessThanOrEqual(PART_MOST);
    expect(taken[0]!.reduce((n, x) => n + x, 0)).toBe(envelope.bytes);
    expect(takesB.flat().length).toBeGreaterThan(1);
    expect(Math.max(...takesB.flat())).toBeLessThanOrEqual(PART_MOST);
    expect(git(b.dir, 'cat-file', '-s', `${first}:data.dat`)).toBe(String(9 * 1024 * 1024));
    expect(git(b.dir, 'rev-parse', `${first}:data.dat`)).toBe(git(a.dir, 'rev-parse', `${first}:data.dat`));
    a.refs.close();
    b.refs.close();
  }, 60_000);

  it('name the copies already sealed again in a whole pack, not sealing them again', async () => {
    const wholeLeast = { value: WHOLE_LEAST };
    const a = workspace(DEVICE, { wholeLeast });
    const first = a.commit('picture.png', randomBytes(100 * 1024));
    const c1 = (await a.refs.append(SPACE, { main: first }))!;
    const sealed = await a.refs.sealed();
    const tree = await sealed.objectAt(c1, 'large');
    // Its state lost: its chain begins again on its base, which has the picture; the next base names the copy by the same
    // tree.
    rmSync(join(a.dir, '.git', 'kuraa', 'history', 'sealed-refs.json'));
    (a.refs as unknown as { state: unknown }).state = null;
    const again = (await a.refs.append(SPACE, { main: a.commit('long.md', `${randomBytes(4000).toString('hex')}\n`) }))!;
    expect((await sealed.commit(again))!.parents).toEqual([c1]);
    expect(await sealed.objectAt(again, 'large')).toBeNull();
    wholeLeast.value = 0;
    const second = a.commit('notes.md', 'n\n');
    const c2 = (await a.refs.append(SPACE, { main: second }))!;
    expect((await sealed.commit(c2))!.parents).toEqual([]);
    expect(await sealed.objectAt(c2, 'large')).toBe(tree);
    expect(Object.keys((await envelopeOf(a, c2)).large ?? {})).toEqual([git(a.dir, 'rev-parse', `${first}:picture.png`)]);
    a.refs.close();
  });
});

describe('sealed refs, whole packs standing on their own (0868, step 6)', () => {
  const OTHER = '56'.repeat(32);
  /**
   * A history whose packs leave out what `first` holds (as a fault would): each pack thin on it. `blind`: its device's
   * own check sees its history too, so finds no hole, as a check by more than the pack would.
   */
  const holed = (on: { first?: string }, o: { blind?: boolean } = {}) => (r: Repository): Repository =>
    new Proxy(r, {
      get(t, k, rec) {
        if (k === 'writePack' && on.first) return (want: string[], _have: string[], file: string) => t.writePack(want, [on.first!], file);
        if (k === 'quarantine' && o.blind) return () => t.quarantine();
        const v = Reflect.get(t, k, rec) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      },
    });

  it('write no whole pack that does not hold the whole history, said for Health, and write one once it does', async () => {
    const on: { first?: string } = {};
    const a = workspace(DEVICE, { git: holed(on) });
    on.first = a.commit('plan.md', 'p\n');
    const second = a.commit('notes.md', 'n\n');
    expect(await a.refs.append(SPACE, { main: second })).toBeNull();
    expect(await (await a.refs.sealed()).resolve(a.refs.refOf(SPACE))).toBeNull();
    const refused = await a.refs.refused();
    expect(refused).toMatchObject([{ space: SPACE, device: DEVICE }]);
    expect(refused[0]!.why).toMatch(/not here|cannot be read by itself/);
    // Mended: written, and no longer said.
    delete on.first;
    expect(await a.refs.append(SPACE, { main: second })).not.toBeNull();
    expect(await a.refs.refused()).toEqual([]);
    a.refs.close();
  });

  it('refuse another device’s whole pack that does not hold the whole history, by the pack alone, and read that chain no further', async () => {
    const on: { first?: string } = {};
    const a = workspace(DEVICE, { git: holed(on, { blind: true }) });
    const b = workspace(OTHER);
    on.first = a.commit('plan.md', 'p\n');
    const second = a.commit('notes.md', 'n\n');
    expect(await a.refs.append(SPACE, { main: second })).not.toBeNull();
    expect(await b.refs.fetchFrom(await linkTo(a))).toBe(1);
    await b.refs.read();
    expect(b.taken).toEqual([]);
    expect(await b.refs.refused()).toMatchObject([{ space: SPACE, device: DEVICE }]);
    expect(b.said.some((m) => m.includes('does not hold the whole history'))).toBe(true);
    a.refs.close();
    b.refs.close();
  });
});

describe('sealed refs, collected by what is kept (0956)', () => {
  const BO = '12'.repeat(32);
  const CY = 'bc'.repeat(32);
  const SERVER = '9a'.repeat(32);
  const NEW = '78'.repeat(32);
  type W = ReturnType<typeof workspace>;
  const tipOf = async (w: W, device: string) => (await w.refs.said())[`${SPACE}/${device}`]!;
  /** Appended until its chain is made whole again: its tip, a whole pack. */
  const untilWhole = async (w: W, name: string) => {
    const sealed = await w.refs.sealed();
    for (let n = 0; ; n++) {
      // Each larger than the last: soon as much as the history.
      const tip = (await w.refs.append(SPACE, { main: w.commit(`${name}${n}.md`, `${crypto.randomBytes(400 * 2 ** n).toString('hex')}\n`) }))!;
      if (!(await sealed.commit(tip))!.parents.length) return tip;
      expect(n).toBeLessThan(12);
    }
  };
  /** Another's chains fetched and read, its work merged: the next pack names its chain's commit as a parent (item 3). */
  const mergeFrom = async (w: W, from: W) => {
    await w.refs.fetchFrom(await linkTo(from));
    await w.refs.read();
    git(w.dir, 'merge', '-q', '--no-edit', '--allow-unrelated-histories', git(from.dir, 'rev-parse', 'HEAD'));
  };
  /** A chain's own line, by first parents, from its tip to its whole pack. */
  const lineOf = async (sealed: Repository, tip: string) => {
    const out: string[] = [];
    for (let at: string | undefined = tip; at; at = (await sealed.commit(at))?.parents[0]) out.push(at);
    return out;
  };
  /** Whether a sealed commit is here whole: itself, its trees and every part. */
  const whole = async (sealed: Repository, commit: string) =>
    (await sealed.has(commit)) && !(await sealed.missing((await sealed.list(commit, { recursive: true })).map((e) => e.oid))).length;
  const sealedDir = (w: W) => join(w.dir, '.git', 'kuraa', 'history', 'sealed.git');

  it('keep each chain from its tip to its whole pack, the previous whole packs, and nothing an idle chain named before; served and read again', async () => {
    const ada = workspace(DEVICE, { wholeLeast: { value: 0 } });
    const bo = workspace(BO, { wholeLeast: { value: 0 } });
    const cy = workspace(CY);
    // A server takes every chain as it grows.
    const server = workspace(SERVER, { readsNothing: true });
    const carry = async (from: W) => void (await server.refs.fetchFrom(await linkTo(from)));
    await ada.refs.append(SPACE, { main: ada.commit('plan.md', 'p\n') });
    await carry(ada);
    await mergeFrom(bo, ada);
    await bo.refs.append(SPACE, { main: bo.commit('notes.md', 'n\n') });
    // Cy writes twice, naming Ada's chain as it was, and goes quiet: in git's collection, that kept Ada's old packs.
    await mergeFrom(cy, ada);
    await cy.refs.append(SPACE, { main: cy.commit('cy.md', 'c\n') });
    ada.commit('ada.md', 'a\n');
    while (!(await (await ada.refs.sealed()).commit(await tipOf(ada, DEVICE)))!.parents.length) await ada.refs.append(SPACE, { main: ada.commit('ada.md', `${crypto.randomBytes(8).toString('hex')}\n`) });
    await carry(ada);
    await mergeFrom(cy, ada);
    const cyLast = (await cy.refs.append(SPACE, { main: git(cy.dir, 'rev-parse', 'HEAD') }))!;
    const named = (await (await cy.refs.sealed()).commit(cyLast))!.parents[1]!;
    expect(named).toBe(await tipOf(ada, DEVICE));
    await carry(cy);
    await mergeFrom(ada, cy);
    // Ada and Bo take in each other's work, each made whole twice, each pack after naming the other's chain.
    for (let round = 0; round < 2; round++) {
      await mergeFrom(ada, bo);
      await ada.refs.append(SPACE, { main: git(ada.dir, 'rev-parse', 'HEAD') });
      await carry(ada);
      await untilWhole(ada, `a${round}-`);
      await mergeFrom(bo, ada);
      await bo.refs.append(SPACE, { main: git(bo.dir, 'rev-parse', 'HEAD') });
      await carry(bo);
      await untilWhole(bo, `b${round}-`);
      await carry(bo);
    }
    await mergeFrom(ada, bo);
    const adaLast = (await ada.refs.append(SPACE, { main: git(ada.dir, 'rev-parse', 'HEAD') }))!;
    // Bo's base, the later: Ada's chain moves to it.
    expect((await (await ada.refs.sealed()).commit(adaLast))!.parents).toEqual((await lineOf(await bo.refs.sealed(), await tipOf(bo, BO))).slice(-1));
    await mergeFrom(bo, ada);
    await bo.refs.append(SPACE, { main: git(bo.dir, 'rev-parse', 'HEAD') });
    await mergeFrom(bo, cy);
    await carry(bo);

    // Every commit the server holds, and those with no parent: whole packs.
    const commitsIn = (dir: string) => git(dir, 'cat-file', '--batch-all-objects', '--batch-check=%(objecttype) %(objectname)')
      .split('\n').filter((l) => l.startsWith('commit ')).map((l) => l.slice(7));
    const rootsIn = (dir: string) => commitsIn(dir).filter((c) => !/^parent /m.test(git(dir, 'cat-file', 'commit', c)));
    const sealed = await server.refs.sealed();
    const [commitsBefore, rootsBefore] = [commitsIn(sealedDir(server)), rootsIn(sealedDir(server))];
    expect(await sealed.has(named)).toBe(true);
    const chains = [await tipOf(server, DEVICE), await tipOf(server, BO), await tipOf(server, CY)];
    expect(chains).toEqual([await tipOf(bo, DEVICE), await tipOf(bo, BO), cyLast]);
    const lines = new Set((await Promise.all(chains.map((tip) => lineOf(sealed, tip)))).flat());
    // The previous whole packs are their own devices' alone: never served.
    expect(await sealed.refs('refs/sealed-before/')).toEqual([]);

    const done = (await server.refs.collect({ graceMs: 0 }))!;
    // Each chain's line kept whole, nothing else: Cy's chain names a commit of Ada's from before her whole packs, which
    // went, and so did her older whole packs.
    expect(done.commits).toBe(lines.size);
    for (const c of lines) expect(await whole(sealed, c)).toBe(true);
    expect(new Set(commitsIn(sealedDir(server)))).toEqual(lines);
    expect(await sealed.has(named)).toBe(false);
    expect(done.dropped).toBeGreaterThan(0);
    expect(commitsBefore.length).toBeGreaterThan(lines.size);
    expect(rootsIn(sealedDir(server)).length).toBeLessThan(rootsBefore.length);
    // On Ada's own device, her previous whole pack kept beside her chain, and the one before it gone.
    const sealedA = await ada.refs.sealed();
    const adaBefore = (await sealedA.resolve(`refs/sealed-before/${SPACE}/${DEVICE}`))!;
    expect(await sealedA.has(named)).toBe(true);
    await ada.refs.collect({ graceMs: 0 });
    expect(await whole(sealedA, adaBefore)).toBe(true);
    for (const c of await lineOf(sealedA, adaLast)) expect(await whole(sealedA, c)).toBe(true);
    expect(await sealedA.has(named)).toBe(false);
    // All of it packed, in one pack: no loose object left.
    expect(git(sealedDir(server), 'count-objects', '-v')).toMatch(/^count: 0$[\s\S]*^packs: 1$/m);
    // Collected again, nothing more goes.
    expect((await server.refs.collect({ graceMs: 0 }))!.dropped).toBe(0);

    // A new device takes every chain from the server, and reads each: the work of all three in its history.
    const fresh = workspace(NEW);
    expect(await fresh.refs.fetchFrom(await linkTo(server))).toBe(3);
    await fresh.refs.read();
    for (const w of [ada, bo, cy]) expect(git(fresh.dir, 'cat-file', '-t', git(w.dir, 'rev-parse', 'HEAD'))).toBe('commit');
    expect(fresh.said.filter((m) => /not (taken|read|fetched)/.test(m))).toEqual([]);

    // Ada goes on; the server takes it, collects, and serves it to Bo, who was never collected.
    const adaNext = (await ada.refs.append(SPACE, { main: ada.commit('later.md', 'l\n') }))!;
    expect(await server.refs.fetchFrom(await linkTo(ada))).toBe(1);
    await server.refs.collect({ graceMs: 0 });
    expect(await bo.refs.fetchFrom(await linkTo(server))).toBe(1);
    expect(await tipOf(bo, DEVICE)).toBe(adaNext);
    // And the new device, collected too, takes it as well.
    await fresh.refs.collect({ graceMs: 0 });
    expect(await fresh.refs.fetchFrom(await linkTo(server))).toBe(1);
    await fresh.refs.read();
    expect(git(fresh.dir, 'cat-file', '-p', `${git(ada.dir, 'rev-parse', 'HEAD')}:later.md`)).toBe('l');
    for (const w of [ada, bo, cy, server, fresh]) w.refs.close();
  });

  it('keep the commits of a chain let go of that a chain kept names, with their own line, until its next whole pack', async () => {
    const ada = workspace();
    const bo = workspace(BO);
    const cy = workspace(CY);
    const fromA = ada.commit('plan.md', 'p\n');
    await ada.refs.append(SPACE, { main: fromA });
    await bo.refs.fetchFrom(await linkTo(ada));
    await bo.refs.read();
    git(bo.dir, 'reset', '-q', '--hard', fromA);
    await bo.refs.append(SPACE, { main: bo.commit('notes.md', 'n\n') });
    const a2 = (await ada.refs.append(SPACE, { main: ada.commit('more.md', `${crypto.randomBytes(2000).toString('hex')}\n`) }))!;
    await mergeFrom(bo, ada);
    const b2 = (await bo.refs.append(SPACE, { main: git(bo.dir, 'rev-parse', 'HEAD') }))!;
    const sealedB = await bo.refs.sealed();
    expect((await sealedB.commit(b2))!.parents[1]).toBe(a2);
    // Ada's chain let go of on Bo's device: what Bo's chain names of it is kept, whole, as Bo's pack builds on it.
    await sealedB.deleteRef(`refs/sealed/${SPACE}/${DEVICE}`);
    await bo.refs.collect({ graceMs: 0 });
    for (const c of await lineOf(sealedB, a2)) expect(await whole(sealedB, c)).toBe(true);
    // A device meeting Bo alone reads Ada's work through his chain.
    expect(await cy.refs.fetchFrom(await linkTo(bo))).toBe(1);
    await cy.refs.read();
    expect(git(cy.dir, 'cat-file', '-t', git(bo.dir, 'rev-parse', 'HEAD'))).toBe('commit');
    for (const w of [ada, bo, cy]) w.refs.close();
  });
});

describe('one full copy of a space, shared by its chains (0868)', () => {
  const BO = '12'.repeat(32);
  const CY = 'bc'.repeat(32);
  const SERVER = '9a'.repeat(32);
  const NEW = '78'.repeat(32);
  type W = ReturnType<typeof workspace>;
  const ADAS = `${SPACE}/${DEVICE}`;
  const head = (w: W) => git(w.dir, 'rev-parse', 'HEAD');
  const append = async (w: W) => w.refs.append(SPACE, { main: head(w) });
  const tipOf = async (w: W, device: string) => (await w.refs.said())[`${SPACE}/${device}`]!;
  const fetchAll = async (w: W, ...from: W[]) => {
    for (const f of from) await w.refs.fetchFrom(await linkTo(f));
    if (w.device !== SERVER) await w.refs.read();
  };
  const takeOver = (w: W, from: W) => git(w.dir, 'reset', '-q', '--hard', head(from));
  const merge = (w: W, from: W) => git(w.dir, 'merge', '-q', '--no-edit', '--allow-unrelated-histories', head(from));
  /** The commit a chain's line comes down to: its base. */
  const rootOf = async (w: W, device: string) => {
    const sealed = await w.refs.sealed();
    let at = await tipOf(w, device);
    for (let c = await sealed.commit(at); c!.parents.length; c = await sealed.commit(at)) at = c!.parents[0]!;
    return at;
  };
  const says = async (w: W, commit: string) => (await (await w.refs.sealed()).rawCommit(commit))!.toString('latin1').split('\n\n').at(-1)!;
  /** The commits with no parent a sealed repository holds, and the sealed copies of binary files. */
  const holds = async (w: W) => {
    await w.refs.collect({ graceMs: 0 });
    const dir = join(w.dir, '.git', 'kuraa', 'history', 'sealed.git');
    const commits = git(dir, 'cat-file', '--batch-all-objects', '--batch-check=%(objecttype) %(objectname)').split('\n').filter((l) => l.startsWith('commit ')).map((l) => l.slice(7));
    const copies = new Set(commits.flatMap((c) => git(dir, 'ls-tree', '-r', '-d', '--name-only', c).split('\n').filter((p) => /^large\/..\/.{32}$/.test(p))));
    return { roots: commits.filter((c) => !/^parent /m.test(git(dir, 'cat-file', 'commit', c))), copies: copies.size };
  };
  const close = (...of: W[]) => {
    for (const w of of) w.refs.close();
  };
  const long = (n = 4000) => `${randomBytes(n).toString('hex')}\n`;

  it('begin on another’s base, holding only what it has not: held once with its pictures by who carries both, read whole from there', async () => {
    const [ada, bo, server, cy] = [workspace(), workspace(BO), workspace(SERVER, { readsNothing: true }), workspace(CY)];
    ada.commit('picture.png', randomBytes(100 * 1024));
    ada.commit('plan.md', long());
    const base = (await append(ada))!;
    expect(await says(ada, base)).toMatch(/^Kuraa-Sealed: whole\nKuraa-Sealed-Seq: 1\nKuraa-Sealed-Base: 1\n/);
    await fetchAll(bo, ada);
    takeOver(bo, ada);
    bo.commit('notes.md', 'n\n');
    const bos = (await append(bo))!;
    const sealedB = await bo.refs.sealed();
    expect((await sealedB.commit(bos))!.parents).toEqual([base]);
    expect((await sealedB.list(bos, { recursive: true, sizes: true })).reduce((n, e) => n + (e.size ?? 0), 0)).toBeLessThan(2000);
    // Bo alone met: his chain taken with the base under it, though no ref of Ada's is there.
    await (await bo.refs.sealed()).deleteRef(`refs/sealed/${ADAS}`);
    await fetchAll(server, bo);
    expect(await server.refs.said()).toEqual({ [`${SPACE}/${BO}`]: bos });
    await fetchAll(server, ada);
    expect(await holds(server)).toEqual({ roots: [base], copies: 1 });
    await fetchAll(cy, server);
    expect(git(cy.dir, 'ls-tree', '--name-only', head(bo))).toBe('notes.md\npicture.png\nplan.md');
    expect(git(cy.dir, 'fsck', '--full', '--no-dangling', head(bo))).toBe('');
    // Bo's branches are his own chain's to say, never the base's as his.
    expect(cy.taken.filter((t) => t.by === bo.signing.publicKey.toString('hex')).map((t) => t.refs)).toEqual([{ main: head(bo) }]);
    expect([...server.said, ...cy.said].filter((m) => /not (taken|read|fetched)/.test(m))).toEqual([]);
    close(ada, bo, server, cy);
  });

  it('settle on one of two made apart, each device moving its own chain, the other base and its copies gone', async () => {
    const [ada, bo, server] = [workspace(), workspace(BO), workspace(SERVER, { readsNothing: true })];
    ada.commit('picture.png', randomBytes(100 * 1024));
    // The same history on both, as devices of a workspace just sealed: each begins before it hears the other.
    git(bo.dir, 'fetch', '-q', ada.dir, 'main');
    git(bo.dir, 'reset', '-q', '--hard', 'FETCH_HEAD');
    const [a1, b1] = [(await append(ada))!, (await append(bo))!];
    await fetchAll(server, ada, bo);
    expect(await holds(server)).toMatchObject({ copies: 2 });
    await fetchAll(ada, bo);
    await fetchAll(bo, ada);
    const [won, lost] = a1 < b1 ? [ada, bo] : [bo, ada];
    const best = a1 < b1 ? a1 : b1;
    expect([lost.again.count > 0, won.again.count]).toEqual([true, 0]);
    // The one on the better base stays; the other moves, though nothing it holds moved; and neither again.
    expect(await append(won)).toBeNull();
    const moved = (await append(lost))!;
    expect((await (await lost.refs.sealed()).commit(moved))!.parents).toEqual([best]);
    expect(await append(lost)).toBeNull();
    await fetchAll(server, ada, bo);
    expect(await holds(server)).toEqual({ roots: [best], copies: 1 });
    await fetchAll(won, lost);
    expect(await append(won)).toBeNull();
    // Its own base it was on is kept on its own device alone, till it next moves.
    expect((await holds(lost)).roots.sort()).toEqual([a1, b1].sort());
    close(ada, bo, server);
  });

  it('make the next as all the chains’ packs come to as much, one for all; a device away keeps the last alive until it is back', async () => {
    const wholeLeast = { value: 20_000 };
    const [ada, bo, cy, server] = [workspace(DEVICE, { wholeLeast }), workspace(BO, { wholeLeast }), workspace(CY, { wholeLeast }), workspace(SERVER, { readsNothing: true })];
    ada.commit('plan.md', 'p\n');
    const first = (await append(ada))!;
    for (const w of [bo, cy]) {
      await fetchAll(w, ada);
      takeOver(w, ada);
      w.commit(`${w.device.slice(0, 2)}.md`, long(8000));
      await append(w);
      await fetchAll(server, w);
    }
    // Neither's packs alone come to it; together, as Ada holds them, with hers they do.
    await fetchAll(ada, bo, cy);
    merge(ada, bo);
    ada.commit('more.md', long(8000));
    expect((await (await ada.refs.sealed()).commit((await append(ada))!))!.parents[0]).toBe(first);
    ada.commit('again.md', 'a\n');
    const next = (await append(ada))!;
    expect(await says(ada, next)).toMatch(/\nKuraa-Sealed-Base: 2\n/);
    // It holds what Bo wrote, merged; what Cy did, not merged there yet, it does not say it holds.
    expect(await says(ada, next)).toContain(`Kuraa-Sealed-Holds: ${BO} `);
    expect(await says(ada, next)).not.toContain(CY);
    await fetchAll(server, ada);
    await fetchAll(bo, server);
    takeOver(bo, ada);
    await append(bo);
    await fetchAll(server, bo);
    expect(await rootOf(server, BO)).toBe(next);
    // Cy is away: the base under Cy's chain is kept, and all of it is there for a new device.
    expect((await holds(server)).roots.sort()).toEqual([first, next].sort());
    const fresh = workspace(NEW);
    await fetchAll(fresh, server);
    for (const w of [ada, bo, cy]) expect(git(fresh.dir, 'fsck', '--full', '--no-dangling', head(w))).toBe('');
    // Back, Cy moves, bringing what the base has not.
    await fetchAll(cy, server);
    const cys = (await append(cy))!;
    expect((await (await cy.refs.sealed()).commit(cys))!.parents).toEqual([next]);
    await fetchAll(server, cy);
    expect((await holds(server)).roots).toEqual([next]);
    const last = workspace('66'.repeat(32));
    await fetchAll(last, server);
    for (const w of [ada, bo, cy]) expect(git(last.dir, 'fsck', '--full', '--no-dangling', head(w))).toBe('');
    close(ada, bo, cy, server, fresh, last);
  });

  it('read what comes just as a round of reading ends, asked for then', async () => {
    const [ada, bo, cy] = [workspace(), workspace(BO), workspace(CY)];
    ada.commit('plan.md', 'p\n');
    await append(ada);
    await fetchAll(bo, ada);
    takeOver(bo, ada);
    bo.commit('bo.md', 'b\n');
    await append(bo);
    await cy.refs.fetchFrom(await linkTo(ada));
    // Bo's chain taken as Cy's reading looks, after its last round, whether anything is to be written.
    const inside = cy.refs as unknown as { basesMoved(): Promise<boolean> };
    const looks = inside.basesMoved.bind(cy.refs);
    let during: Promise<void> | null = null;
    inside.basesMoved = async () => {
      if (!during) {
        await cy.refs.fetchFrom(await linkTo(bo));
        during = cy.refs.read();
      }
      return looks();
    };
    await cy.refs.read();
    await during;
    expect(during).not.toBeNull();
    expect(git(cy.dir, 'cat-file', '-t', head(bo))).toBe('commit');
    close(ada, bo, cy);
  });

  it('wait a moment before the next is made, writing packs meanwhile, and make none where another came first', async () => {
    const wholeLeast = { value: 0 };
    const [ada, bo] = [workspace(DEVICE, { wholeLeast, baseWait: { value: 60_000 } }), workspace(BO, { wholeLeast })];
    ada.commit('plan.md', 'p\n');
    const first = (await append(ada))!;
    await fetchAll(bo, ada);
    takeOver(bo, ada);
    ada.commit('long.md', long());
    await append(ada);
    ada.commit('on.md', 'o\n');
    await append(ada);
    expect(await rootOf(ada, DEVICE)).toBe(first);
    await fetchAll(bo, ada);
    takeOver(bo, ada);
    await append(bo);
    expect(await rootOf(bo, BO)).toBe(first);
    // The packs on it being as much, Ada's among them, Bo's next is the base, though nothing moved.
    const made = (await append(bo))!;
    expect(await rootOf(bo, BO)).toBe(made);
    expect(await append(bo)).toBeNull();
    await fetchAll(ada, bo);
    expect((await (await ada.refs.sealed()).commit((await append(ada))!))!.parents).toEqual([made]);
    close(ada, bo);
  });

  it('begin on none with a hole, nor take a chain on what is no base; the base of one who left still stands, on the word of who began on it', async () => {
    const ada = workspace();
    ada.commit('plan.md', 'p\n');
    const first = (await append(ada))!;
    ada.commit('more.md', 'm\n');
    const thin = (await append(ada))!;
    const bo = workspace(BO);
    await fetchAll(bo, ada);
    takeOver(bo, ada);
    const bos = (await append(bo))!;
    // Ada out, her key no one's here: a new device given Bo's chain alone reads the base she made under it.
    keysOf.delete(DEVICE);
    notReading.add(DEVICE);
    const cy = workspace(CY);
    await bo.refs.letGoOfUnread();
    await fetchAll(cy, bo);
    expect(await cy.refs.said()).toEqual({ [`${SPACE}/${BO}`]: bos });
    expect(git(cy.dir, 'fsck', '--full', '--no-dangling', head(bo))).toBe('');
    cy.commit('c.md', 'c\n');
    expect((await (await cy.refs.sealed()).commit((await append(cy))!))!.parents).toEqual([first]);
    // A chain said to begin on a pack that is no base: refused, by who carries it too.
    const sealed = await bo.refs.sealed();
    const tree = await sealed.treeAt(bos);
    const who = `${BO} <sealed@kuraa> 0 +0000`;
    const forged = await sealed.writeRawCommit(signCommitObject(Buffer.from(`tree ${tree}\nparent ${thin}\nauthor ${who}\ncommitter ${who}\n\nKuraa-Sealed: based\nKuraa-Sealed-Seq: 9\n`), bo.signing));
    await sealed.setRef(`refs/sealed/${SPACE}/${BO}`, forged);
    const server = workspace(SERVER, { readsNothing: true });
    await fetchAll(server, bo);
    expect(await server.refs.said()).toEqual({});
    expect(server.said.some((m) => /not taken: /.test(m))).toBe(true);
    close(ada, bo, cy, server);
  });

  it('let go of a chain whose signer reads the space no more once a base holds all of it, never before; said and served no more at once (step 7, part 4)', async () => {
    const wholeLeast = { value: WHOLE_LEAST };
    const cannotTell = { value: false };
    const [ada, bo, server] = [workspace(), workspace(BO, { wholeLeast, cannotTell }), workspace(SERVER, { readsNothing: true })];
    ada.commit('plan.md', 'p\n');
    await append(ada);
    await fetchAll(bo, ada);
    takeOver(bo, ada);
    bo.commit('notes.md', long());
    await append(bo);
    ada.commit('last.md', 'l\n');
    // With a shelf of her device's, which no one else's branches hold: once she is out it counts for nothing.
    const shelf = git(ada.dir, 'commit-tree', '-m', 'shelf', `${head(ada)}^{tree}`);
    const adas = (await ada.refs.append(SPACE, { main: head(ada) }, { [`kuraa.presence/${DEVICE}`]: shelf }))!;
    for (const w of [bo, server]) await fetchAll(w, ada);
    await fetchAll(server, bo);
    // Whether she reads it not to be told: nothing changes.
    notReading.add(DEVICE);
    cannotTell.value = true;
    await bo.refs.letGoOfUnread();
    expect(await bo.refs.offered()).toHaveProperty(ADAS);
    cannotTell.value = false;
    for (const w of [bo, server]) {
      await w.refs.letGoOfUnread();
      expect(await w.refs.offered()).not.toHaveProperty(ADAS);
      expect((await w.refs.said())[ADAS]).toBe(adas);
    }
    const cy = workspace(CY);
    await fetchAll(cy, server);
    expect(Object.keys(await cy.refs.said())).toEqual([`${SPACE}/${BO}`]);
    // Let back in: said again, nothing sent twice; and out again.
    notReading.delete(DEVICE);
    await bo.refs.letGoOfUnread();
    expect(await bo.refs.offered()).toHaveProperty(ADAS);
    notReading.add(DEVICE);
    // Bo makes a base without her last work, read but not merged: her chain stays, the only copy but hers.
    wholeLeast.value = 0;
    bo.commit('b.md', 'b\n');
    expect(await says(bo, (await append(bo))!)).not.toContain('Holds');
    await fetchAll(server, bo);
    for (const w of [bo, server]) {
      await w.refs.letGoOfUnread();
      expect((await w.refs.said())[ADAS]).toBe(adas);
    }
    // Merged, and in the next: gone from both, by a server on the base's word, and collected. Hers read by a Kuraa that
    // did not keep its number: the number its commit says (the trial on a copy, 2026-12-28).
    merge(bo, ada);
    delete (await (bo.refs as unknown as { loadRead(): Promise<Record<string, { seq?: number }>> }).loadRead())[ADAS]!.seq;
    const last = await rootOf(bo, BO);
    for (let n = 0; (await rootOf(bo, BO)) === last; n++) {
      expect(n).toBeLessThan(6);
      bo.commit(`c${n}.md`, long());
      await append(bo);
    }
    expect(await says(bo, await rootOf(bo, BO))).toContain(`Kuraa-Sealed-Holds: ${DEVICE} 2\n`);
    await fetchAll(server, bo);
    for (const w of [bo, server]) {
      await w.refs.letGoOfUnread();
      expect(Object.keys(await w.refs.said())).toEqual([`${SPACE}/${BO}`]);
    }
    await holds(server);
    expect(await (await server.refs.sealed()).has(adas)).toBe(false);
    // A device that still says it is not asked for it.
    let asked = 0;
    const older = await linkTo(ada, { says: { [ADAS]: adas } });
    const openGit = older.openGit.bind(older);
    older.openGit = (...a: Parameters<typeof openGit>) => (asked++, openGit(...a));
    await bo.refs.heard(older);
    expect(asked).toBe(0);
    close(ada, bo, server, cy);
  });

  it.each([['taken out, its person reading on', takenOut], ['of someone who reads no more', notReading]])('make a base that stands in for the chain of a device %s, so that whoever was off then reads on through a server (1162)', async (_how, out) => {
    const [mac, tablet, phone, server] = [workspace(BO), workspace(), workspace(CY), workspace(SERVER, { readsNothing: true })];
    mac.commit('plan.md', 'p\n');
    await append(mac);
    for (const w of [tablet, phone]) {
      await fetchAll(w, mac);
      takeOver(w, mac);
    }
    // The tablet's work in the Mac's, whose packs build on the tablet's; then the tablet's chain begun again, so the one named before is kept no more.
    tablet.commit('t1.md', 't\n');
    await append(tablet);
    await fetchAll(mac, tablet);
    takeOver(mac, tablet);
    mac.commit('m1.md', 'm\n');
    await append(mac);
    tablet.signInAgain();
    tablet.commit('t2.md', 't\n');
    await append(tablet);
    await fetchAll(mac, tablet);
    merge(mac, tablet);
    await append(mac);
    const root = await rootOf(mac, BO);
    out.add(DEVICE);
    await mac.refs.letGoOfUnread();
    const has = (w: W) => spawnSync('git', ['cat-file', '-e', head(mac)], { cwd: w.dir }).status === 0;
    await fetchAll(server, mac);
    await fetchAll(phone, server);
    expect(has(phone)).toBe(false);
    // Nothing moved since, and little was written: made all the same, holding the tablet's work, and once.
    await append(mac);
    const base = await rootOf(mac, BO);
    expect(base).not.toBe(root);
    expect(await says(mac, base)).toContain(`Kuraa-Sealed-Holds: ${DEVICE} `);
    mac.commit('m2.md', 'm\n');
    await append(mac);
    expect(await rootOf(mac, BO)).toBe(base);
    await fetchAll(server, mac);
    await fetchAll(phone, server);
    expect(has(phone)).toBe(true);
    close(mac, tablet, phone, server);
  });

  it('go on by packs where the next cannot be made, tried again later', async () => {
    const wholeLeast = { value: WHOLE_LEAST };
    const bo = workspace(BO, { wholeLeast });
    bo.commit('plan.md', long());
    const first = (await append(bo))!;
    bo.commit('last.md', long());
    await append(bo);
    // A file missing here, its history to be mended (0826).
    const lost = git(bo.dir, 'rev-parse', 'HEAD:last.md');
    const kept = execFileSync('git', ['cat-file', 'blob', lost], { cwd: bo.dir });
    bo.commit('on.md', 'o\n');
    rmSync(join(bo.dir, '.git', 'objects', lost.slice(0, 2), lost.slice(2)));
    wholeLeast.value = 0;
    await append(bo);
    expect(await rootOf(bo, BO)).toBe(first);
    expect(bo.said.some((m) => /not made yet|does not hold the whole history/.test(m))).toBe(true);
    execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: bo.dir, input: kept });
    expect(await append(bo)).toBeNull();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * 3600_000);
    try {
      const next = (await append(bo))!;
      expect((await (await bo.refs.sealed()).commit(next))!.parents).toEqual([]);
      expect(await bo.refs.refused()).toEqual([]);
    } finally {
      vi.restoreAllMocks();
    }
    close(bo);
  });

  // —— Damage looked for, and mended ——

  const sealedDir = (w: W) => join(w.dir, '.git', 'kuraa', 'history', 'sealed.git');
  /** Objects of a device's sealed repository damaged where they lie, loose or in a pack: a byte in the middle of each another. */
  const spoil = (w: W, ...oids: string[]) => {
    const dir = sealedDir(w);
    const flip = (file: string, at: number) => {
      const bytes = readFileSync(file);
      bytes[at]! ^= 0xff;
      chmodSync(file, 0o644);
      writeFileSync(file, bytes);
    };
    const packs = join(dir, 'objects', 'pack');
    // Each found before any is damaged: a damaged pack is not listed.
    const inPacks = readdirSync(packs).filter((f) => f.endsWith('.idx')).flatMap((idx) =>
      git(dir, 'verify-pack', '-v', join(packs, idx)).split('\n').map((l) => ({ pack: join(packs, idx.replace(/idx$/, 'pack')), at: l.split(/\s+/) })));
    for (const at of oids.map((oid) => {
      const loose = join(dir, 'objects', oid.slice(0, 2), oid.slice(2));
      if (existsSync(loose)) return { file: loose, byte: Math.floor(readFileSync(loose).length / 2) };
      const { pack, at: [, , , size, offset] } = inPacks.find((l) => l.at[0] === oid)!;
      return { file: pack, byte: Number(offset) + Math.floor(Number(size) / 2) };
    })) flip(at.file, at.byte);
  };
  /** Opened again, as Kuraa next starts: nothing it read before kept in memory. */
  const reopened = async (w: W) => (await w.refs.sealed()).letGo!();
  const partOf = (w: W, commit: string) => git(sealedDir(w), 'rev-parse', `${commit}:pack/0001`);
  const lacking = (w: W, name: string) => (JSON.parse(readFileSync(join(w.dir, '.git', 'kuraa', 'history', 'sealed-damaged.json'), 'utf8')) as Record<string, { lacks: string[] }>)[name]?.lacks;

  it.each([['as they came', false], ['packed', true]])('find a damaged object, %s, take out it alone, and have it from another device; said and served no more until then', async (_how, packed) => {
    const [ada, server] = [workspace(), workspace(SERVER, { readsNothing: true })];
    ada.commit('photo.bin', randomBytes(100_000));
    const base = (await append(ada))!;
    ada.commit('notes.md', long());
    const tip = (await append(ada))!;
    await fetchAll(server, ada);
    if (packed) await holds(server);
    const sealed = await server.refs.sealed();
    const all = (await sealed.objectIds()).sort();
    const photo = git(sealedDir(server), 'ls-tree', '-r', base).split('\n').find((l) => l.includes('large/'))!.split(/\s/)[2]!;
    const tree = git(sealedDir(server), 'rev-parse', `${base}:pack`);
    // Each kind a chain needs: a pack's part, a picture's, a tree, a commit in the middle, and the last commit.
    for (const hurt of [[partOf(server, base)], [photo], [tree], [base], [tip], [partOf(server, tip), photo, base]]) {
      spoil(server, ...hurt);
      await reopened(server);
      const asked = server.asked.count;
      await server.refs.check({ full: true });
      expect((await sealed.objectIds()).sort()).toEqual(all.filter((id) => !hurt.includes(id)));
      expect(lacking(server, ADAS)!.length).toBeGreaterThan(0);
      expect(await server.refs.said()).toEqual({});
      expect(server.asked.count).toBe(asked + 1);
      const cy = workspace(CY);
      await fetchAll(cy, server);
      expect(await cy.refs.said()).toEqual({});
      // Ada's chain, where it was, brings what is missing.
      await server.refs.heard(await linkTo(ada));
      expect(await server.refs.said()).toEqual({ [ADAS]: tip });
      expect(lacking(server, ADAS)).toBeUndefined();
      await fetchAll(cy, server);
      expect(git(cy.dir, 'fsck', '--full', '--no-dangling', head(ada))).toBe('');
      expect((await sealed.objectIds()).sort()).toEqual(all);
      close(cy);
    }
    // Nothing wrong: nothing said, nothing asked.
    const asked = server.asked.count;
    await server.refs.check({ full: true });
    expect(server.asked.count).toBe(asked);
    close(ada, server);
  }, 60_000);

  it('find an object gone by looking alone, and ask a device that has not got it once only for what it says', async () => {
    const [ada, bo, server] = [workspace(), workspace(BO), workspace(SERVER, { readsNothing: true })];
    ada.commit('plan.md', long());
    const tip = (await append(ada))!;
    for (const w of [bo, server]) await fetchAll(w, ada);
    const part = partOf(ada, tip);
    for (const w of [bo, server]) rmSync(join(sealedDir(w), 'objects', part.slice(0, 2), part.slice(2)));
    await server.refs.check({ full: false });
    expect(lacking(server, ADAS)).toEqual([part]);
    // Bo, not looked over yet, says her chain still, and cannot give the part.
    let opened = 0;
    const link = await linkTo(bo, { says: { [ADAS]: tip } });
    const openGit = link.openGit.bind(link);
    link.openGit = (...a: Parameters<typeof openGit>) => (opened++, openGit(...a));
    await server.refs.heard(link);
    await server.refs.heard(link);
    expect(opened).toBe(1);
    expect(await server.refs.said()).toEqual({});
    await server.refs.heard(await linkTo(ada));
    expect(await server.refs.said()).toEqual({ [ADAS]: tip });
    // Kept as Kuraa next starts: the one it is said of is not said until mended.
    rmSync(join(sealedDir(server), 'objects', part.slice(0, 2), part.slice(2)));
    await server.refs.check({ full: false });
    close(ada, bo, server);
  });

  it('begin this device’s chain again from its own history where no device has what it lacks for a while, its last commit lost too; the others take it', async () => {
    for (const lost of ['the base’s part', 'the last commit', 'the last’s part'] as const) {
      const mendWait = { value: 60_000 };
      const [ada, server] = [workspace(DEVICE, { mendWait }), workspace(SERVER, { readsNothing: true })];
      ada.commit('plan.md', long());
      const base = (await append(ada))!;
      ada.commit('notes.md', long());
      const tip = (await append(ada))!;
      await fetchAll(server, ada);
      spoil(ada, lost === 'the last commit' ? tip : partOf(ada, lost === 'the base’s part' ? base : tip));
      await reopened(ada);
      await ada.refs.check({ full: true });
      expect(await ada.refs.said()).toEqual({});
      expect(await append(ada)).toBeNull();
      expect(await ada.refs.unmended()).toEqual([]);
      mendWait.value = 0;
      expect(await ada.refs.unmended()).toHaveLength(1);
      const next = (await append(ada))!;
      expect(await ada.refs.said()).toEqual({ [ADAS]: next });
      expect(await ada.refs.unmended()).toEqual([]);
      // On the base where that is sound, and still known by a chain on it; else a full copy of its own.
      expect(await rootOf(ada, DEVICE)).toBe(lost === 'the last’s part' ? base : next);
      // Newer than what was lost, so a device that holds that takes it; and it goes on from there.
      await fetchAll(server, ada);
      expect(await server.refs.said()).toEqual({ [ADAS]: next });
      ada.commit('more.md', 'm\n');
      const more = (await append(ada))!;
      expect((await (await ada.refs.sealed()).commit(more))!.parents[0]).toBe(next);
      await fetchAll(server, ada);
      const cy = workspace(CY);
      await fetchAll(cy, server);
      expect(git(cy.dir, 'fsck', '--full', '--no-dangling', head(ada))).toBe('');
      close(ada, server, cy);
    }
  });

  it('make a base once in place of another’s damaged chain no device mends, where all of it was read here; say one not read for Health', async () => {
    const mendWait = { value: 60_000 };
    const [ada, bo] = [workspace(), workspace(BO, { mendWait })];
    ada.commit('plan.md', long());
    const base = (await append(ada))!;
    await fetchAll(bo, ada);
    takeOver(bo, ada);
    ada.commit('notes.md', long());
    const thin = (await append(ada))!;
    await fetchAll(bo, ada);
    merge(bo, ada);
    await append(bo);
    // Ada's device is away for good: her thin pack is on Bo's alone, and his builds on it.
    spoil(bo, partOf(bo, thin));
    await reopened(bo);
    await bo.refs.check({ full: true });
    expect(await append(bo)).toBeNull();
    expect(await rootOf(bo, BO)).toBe(base);
    mendWait.value = 0;
    const made = (await append(bo))!;
    expect(await says(bo, made)).toContain(`Kuraa-Sealed-Holds: ${DEVICE} 2\n`);
    expect(await bo.refs.unmended()).toEqual([]);
    expect(await append(bo)).toBeNull();
    const cy = workspace(CY);
    await fetchAll(cy, bo);
    expect(git(cy.dir, 'fsck', '--full', '--no-dangling', head(bo))).toBe('');
    // One whose last pack was never read here: no base would hold it, so none is made for it; said until she is back.
    ada.commit('last.md', long());
    const last = (await append(ada))!;
    await bo.refs.heard(await linkTo(ada));
    const before = await tipOf(bo, BO);
    await bo.refs.fetchFrom(await linkTo(ada));
    if ((await bo.refs.said())[ADAS]) {
      const unread = workspace(NEW, { mendWait });
      epochs.clear();
      await unread.refs.fetchFrom(await linkTo(ada));
      spoil(unread, partOf(unread, last));
      await reopened(unread);
      await unread.refs.check({ full: true });
      expect(await unread.refs.unmended()).toEqual([{ space: SPACE, device: DEVICE, at: expect.any(Number) as number }]);
      close(unread);
    }
    expect(await tipOf(bo, BO)).toBe(before);
    close(ada, bo, cy);
  });

  it.each(['a commit in the middle', 'a tree'] as const)('take nothing away while what a chain needs cannot be told, %s of it gone; and again once it is mended (1089)', async (gone) => {
    const [ada, server] = [workspace(), workspace(SERVER, { readsNothing: true })];
    ada.commit('plan.md', long());
    const base = (await append(ada))!;
    ada.commit('notes.md', long());
    const middle = (await append(ada))!;
    ada.commit('more.md', long());
    const tip = (await append(ada))!;
    await fetchAll(server, ada);
    const sealed = await server.refs.sealed();
    const all = (await sealed.objectIds()).sort();
    const hurt = gone === 'a tree' ? git(sealedDir(server), 'rev-parse', `${base}:pack`) : middle;
    spoil(server, hurt);
    await reopened(server);
    await server.refs.check({ full: true });
    const left = all.filter((id) => id !== hurt);
    expect((await sealed.objectIds()).sort()).toEqual(left);
    // The whole pack beneath is here still, and may be the last copy: a collection takes none of it.
    expect(await server.refs.collect({ graceMs: 0 })).toBeNull();
    expect((await sealed.objectIds()).sort()).toEqual(left);
    // Mended, it is collected as before.
    await server.refs.heard(await linkTo(ada));
    expect(await server.refs.said()).toEqual({ [ADAS]: tip });
    expect(await server.refs.collect({ graceMs: 0 })).not.toBeNull();
    expect((await sealed.objectIds()).sort()).toEqual(all);
    close(ada, server);
  });

  it('let go of no chain on the word of a damaged base', async () => {
    const wholeLeast = { value: WHOLE_LEAST };
    const [ada, bo, server] = [workspace(), workspace(BO, { wholeLeast }), workspace(SERVER, { readsNothing: true })];
    ada.commit('plan.md', 'p\n');
    await append(ada);
    await fetchAll(bo, ada);
    takeOver(bo, ada);
    await append(bo);
    wholeLeast.value = 0;
    bo.commit('b.md', long());
    await append(bo);
    const made = (await append(bo)) ?? (await tipOf(bo, BO));
    expect(await says(bo, await rootOf(bo, BO))).toContain(`Kuraa-Sealed-Holds: ${DEVICE}`);
    await fetchAll(server, ada, bo);
    const part = partOf(server, await rootOf(server, BO));
    spoil(server, part);
    await reopened(server);
    await server.refs.check({ full: true });
    notReading.add(DEVICE);
    await server.refs.letGoOfUnread();
    expect(git(sealedDir(server), 'for-each-ref', '--format=%(refname)')).toContain(`refs/sealed/${ADAS}`);
    // Mended: her chain goes on its word.
    await server.refs.heard(await linkTo(bo));
    expect(await tipOf(server, BO)).toBe(made);
    await server.refs.letGoOfUnread();
    expect(git(sealedDir(server), 'for-each-ref', '--format=%(refname)')).not.toContain(`refs/sealed/${ADAS}`);
    close(ada, bo, server);
  });
});
