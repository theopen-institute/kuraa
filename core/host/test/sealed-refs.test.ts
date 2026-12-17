// Sealed refs, the write side (0868, step 2): each device's packs of a space a chain of commits signed by it, in a bare
// repository of their own, each part sealed by the space's epoch key; a whole pack first, thin packs on it, and a whole
// pack again once they come to as much, the previous whole pack kept on sealed-before.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { placeOf, SealedRefs, SEALED_BEFORE, sealedHead, type RefEnvelope } from '../src/peers/sealedRefs.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { makeEpochKey, openBlock, type EpochKey } from '../src/signer.js';
import { splitSignature, sshSigner } from '../src/signing.js';
import type { Repository } from '../src/repository.js';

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
});
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@x' } }).trim();

function workspace() {
  const dir = temp();
  git(dir, 'init', '-q', '-b', 'main');
  const commit = (file: string, content: string | Buffer) => {
    writeFileSync(join(dir, file), content);
    git(dir, 'add', file);
    git(dir, 'commit', '-q', '-m', file);
    return git(dir, 'rev-parse', 'HEAD');
  };
  const state = join(dir, '.git', 'kuraa');
  const signing = crypto.keyPair();
  const epoch = makeEpochKey(WS, SPACE);
  const refs = new SealedRefs({
    stateDir: () => state,
    workspace: () => WS,
    git: () => repositoryAt(dir),
    epoch: async () => ({ epoch, key: epoch }),
    signingKeyNow: async () => signing,
    myKey: () => DEVICE,
    log: () => undefined,
  });
  return { dir, commit, refs, signing, epoch };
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
    const w = workspace();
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
