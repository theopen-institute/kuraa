// Who may change what, where work comes in: cutoffs, and merges made again (gate.ts, decision 0066 step 4).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { isShownType, TypeRegistry } from '@kuraa-writer/kernel';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import { commitSigned, signCommitObject } from '../src/signing.js';
import { MERGE_VERSION, mergeCommits, mergeTrailerValue, movedTrailer } from '../src/merging.js';
import { countsNow, gate, mayChange, mayChangeHere, policyWaits, type GateContext } from '../src/peers/gate.js';
import { Integrator } from '../src/integrate.js';
import { firstCopyRefused } from '../src/peers/join.js';
import { linkMessage } from '../src/peers/invite.js';
import { Bringing } from '../src/peers/bringing.js';
import { POLICY_WAIT_MS } from '../src/peers/policyWaiting.js';
import { PeerNode, STILL_ARRIVING } from '../src/peers/node.js';
import { personFile } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { startHost } from './kuraa-host.js';
import { makeOp, spaceIdFor, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { spaceRef } from '../src/base/spaceRefs.js';
import { evaluate } from './policyOf.js';
import { repositoryAt } from '../src/repositoryAt.js';
import type { Repository } from '../src/repository.js';

const WS = 'ab'.repeat(16);
const registry = new TypeRegistry();
for (const t of standardTypes) if (!isShownType(t)) registry.register(t);
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const run = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const person = () => ({ key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex') });
const ada = person();
const bo = person();
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

function repo(): { dir: string; git: Repository; base: string } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-gate-'));
  dirs.push(dir);
  run(dir, 'init', '-q', '-b', 'main');
  run(dir, 'config', 'user.name', 'Test');
  run(dir, 'config', 'user.email', 'test@example.org');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide was out.\n');
  writeFileSync(join(dir, 'free.md'), 'Anyone may.\n');
  run(dir, 'add', '-A');
  run(dir, 'commit', '-q', '-m', 'Base');
  return { dir, git: repositoryAt(dir), base: run(dir, 'rev-parse', 'HEAD') };
}

/** Commit a file's text, signed with a key. */
async function commit(r: { dir: string; git: Repository }, path: string, text: string, key: { publicKey: Buffer; secretKey: Buffer }): Promise<string> {
  writeFileSync(join(r.dir, path), text);
  return commitSigned(r.git, [path], `Change ${path}`, key);
}

/** A policy: Ada its admin, Bo a member, and the operations given after. */
function policy(...ops: PolicyOp[]) {
  const entries: PolicyEntry[] = [];
  const add = (op: PolicyOp, by: typeof ada) => entries.push(makeOp(WS, op, op.t === 'genesis' ? [] : evaluate(entries, ctx()).heads, by.key));
  const personOf = (k: string) => [ada, bo].find((p) => hex(p.key) === k)?.id ?? null;
  const ctx = () => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf });
  add({ t: 'genesis', state: firstState(ada.id) }, ada);
  add({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' }, ada);
  for (const op of ops) add(op, ada);
  return { policy: evaluate(entries, ctx()), known: new Set(entries.map((e) => e.id)), personOf, nameOf: (id: string) => (id === bo.id ? 'Bo' : 'Ada') };
}

describe('the gate, step 4', () => {
  it('judges a commit no one known signed as the device’s it came from: a server’s, or no one’s, refused; a person’s, theirs (0099)', async () => {
    const r = repo();
    // Unsigned (as plain git makes it), and one signed by a key that is no one's here.
    writeFileSync(join(r.dir, 'free.md'), 'Changed, unsigned.\n');
    run(r.dir, 'commit', '-q', '-am', 'Unsigned');
    const unsigned = run(r.dir, 'rev-parse', 'HEAD');
    const stranger = await commit(r, 'notes.md', '# Notes\n\nA stranger’s.\n', crypto.keyPair());
    const server = hex(crypto.keyPair());
    const p = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    const judged = (from: string | null | undefined, servers = new Set<string>([server])) => gate(r.git, r.base, stranger, { ...p, servers, from });
    // From a server: both refused, rules or none (free.md has no rule).
    expect((await judged(server)).refused.map((x) => x.path).sort()).toEqual(['free.md', 'notes.md']);
    // From a device that is no one in the workspace: likewise.
    expect((await judged(null)).refused.map((x) => x.path).sort()).toEqual(['free.md', 'notes.md']);
    // From Bo's device: as Bo's, so free.md is taken and notes.md (Ada's alone) kept out.
    expect((await judged(bo.id)).refused.map((x) => x.path)).toEqual(['notes.md']);
    // From Ada's: as Ada's, both taken.
    expect((await judged(ada.id)).refused).toEqual([]);
    // From no device (this device's own work): as before, no one's (refused only where a rule says).
    expect((await judged(undefined, new Set())).refused.map((x) => x.path)).toEqual(['notes.md']);
    void unsigned;
  });

  it('waits for policy a commit names, save what later work built on says no device holds, as before a fresh start (0898), or what it holds already (0935)', async () => {
    const r = repo();
    const p = policy();
    const heads = [...p.known].slice(-1);
    // Before the fresh start: Ada's commits name operations of the old policy, which no device holds since (0712).
    const gone = ['cd'.repeat(32), 'ef'.repeat(32)];
    const named = (ops: string[]) => (message: string) => `${message}\n\nKuraa-Policy: ${ops.join(' ')}`;
    const signed = async (path: string, text: string, line: (m: string) => string) => {
      writeFileSync(join(r.dir, path), text);
      return commitSigned(r.git, [path], line(`Change ${path}`), ada.key);
    };
    // Work arriving from another device: on none of this device's branches while it is judged (0935: what they hold
    // already is waited for no more), as fetched work is.
    const arriving = async <T>(fn: () => Promise<T>): Promise<T> => {
      const tip = run(r.dir, 'rev-parse', 'HEAD');
      run(r.dir, 'update-ref', 'refs/heads/main', r.base);
      try {
        return await fn();
      } finally {
        run(r.dir, 'update-ref', 'refs/heads/main', tip);
      }
    };
    await signed('notes.md', '# Notes\n\nBefore.\n', named([gone[0]!]));
    const before = await signed('free.md', 'Before too.\n', named([gone[1]!]));
    // A copy with nothing of it yet: only those two would do, and nothing has built on them yet: waited for, as ever.
    await arriving(async () => {
      expect(await policyWaits(r.git, null, before, p.known, p.policy)).toEqual([...gone].sort());
      expect((await gate(r.git, null, before, p)).waitFor).toEqual([...gone].sort());
    });
    // Held here already, on a branch of this device's (another branch's, merged into it long since): nothing waited for
    // (0935; Field Notes on the iPhone, 2026-12-19).
    expect(await policyWaits(r.git, null, before, p.known, p.policy)).toEqual([]);
    expect((await gate(r.git, null, before, p)).waitFor).toEqual([]);
    // Since the start: Ada's work on top of it, under the policy as this device holds it.
    const since = await signed('free.md', 'Since.\n', named(heads));
    await arriving(async () => {
      expect(await policyWaits(r.git, null, since, p.known, p.policy)).toEqual([]);
      const g = await gate(r.git, null, since, p);
      expect(g.waitFor).toEqual([]);
      // Judged all the same, by the policy as it stands: all Ada's to make.
      expect(g.refused).toEqual([]);
    });
    // Later work naming an operation not here yet (on its way, with the records): waited for, as ever; the old ones
    // still not, as the work before it built on them.
    const coming = 'aa'.repeat(32);
    const ahead = await signed('notes.md', '# Notes\n\nAhead.\n', named([...heads, coming]));
    await arriving(async () => {
      expect(await policyWaits(r.git, null, ahead, p.known, p.policy)).toEqual([coming]);
      expect(await policyWaits(r.git, since, ahead, p.known, p.policy)).toEqual([coming]);
    });
    // Built on only by work that names it: nothing vouches for the old ones then, and they are waited for with it.
    run(r.dir, 'reset', '-q', '--hard', before);
    const aside = await signed('free.md', 'Aside.\n', named([...heads, coming]));
    await arriving(async () => expect(await policyWaits(r.git, null, aside, p.known, p.policy)).toEqual([...gone, coming].sort()));
  });

  it('counts a key as someone’s only where the workspace has or had them: an identity no one let in is no one (0112)', async () => {
    const r = repo();
    // Sam: an identity of someone's own making, its key vouched for (personOf knows it), never let in.
    const sam = person();
    const samsCommit = await commit(r, 'free.md', 'Sam was here.\n', sam.key);
    const server = hex(crypto.keyPair());
    const p = policy();
    const personOf = (k: string) => (k === hex(sam.key) ? sam.id : p.personOf(k));
    // Even a revocation with a cutoff naming the commit, as its own identity could say, makes it no one's still.
    const cutKeys = new Map([[hex(sam.key), { person: sam.id, commits: [samsCommit], ops: null, why: 'revoked' as const }]]);
    const judged = (from: string | null) => gate(r.git, r.base, samsCommit, { ...p, personOf, cutKeys, servers: new Set([server]), from });
    // Brought by a server: no one known signed it, so refused, though no rule names free.md.
    expect((await judged(server)).refused.map((x) => [x.commit, x.path])).toEqual([[samsCommit, 'free.md']]);
    // By a device let in by a link whose person is not in yet: refused too.
    expect((await judged(sam.id)).refused.map((x) => x.path)).toEqual(['free.md']);
    // By Bo's device: as Bo's, who may change free.md.
    expect((await judged(bo.id)).refused).toEqual([]);
  });

  it('keeps each commit’s verdict, and gives the same from it as judging afresh; not across other records (0099)', async () => {
    const r = repo();
    const left = await commit(r, 'notes.md', '# Notes\n\nBo’s.\n', bo.key);
    const p = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    const cache = new Map<string, [string, { commit: string; by: string | null } | null][]>();
    const fresh = await gate(r.git, r.base, left, p);
    const first = await gate(r.git, r.base, left, { ...p, cache, cacheKey: 'v1' });
    expect(cache.size).toBe(1);
    // Kept: the verdict comes from the cache (a made-up one shows it is used), and the same as fresh.
    const second = await gate(r.git, r.base, left, { ...p, cache, cacheKey: 'v1' });
    expect(second.refused).toEqual(fresh.refused);
    expect(first.refused).toEqual(fresh.refused);
    cache.set([...cache.keys()][0]!, [['notes.md', null]]);
    expect((await gate(r.git, r.base, left, { ...p, cache, cacheKey: 'v1' })).refused).toEqual([]);
    // Other records (another key): judged afresh.
    expect((await gate(r.git, r.base, left, { ...p, cache, cacheKey: 'v2' })).refused).toEqual(fresh.refused);
  });

  it('refuses what someone taken out did past their cutoff, even where anyone may change it', async () => {
    const r = repo();
    const before = await commit(r, 'free.md', 'Bo’s first.\n', bo.key);
    const after = await commit(r, 'free.md', 'Bo’s second, after he was taken out.\n', bo.key);
    const ctx: GateContext = policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: [before] });
    const g = await gate(r.git, r.base, after, ctx);
    expect(g.keeps.get('free.md')).toBe(run(r.dir, 'rev-parse', `${r.base}:free.md`));
    expect(g.refused).toEqual([{ commit: after, path: 'free.md', by: 'Bo' }]);
    // Up to the cutoff, his work counts.
    expect((await gate(r.git, r.base, before, ctx)).keeps.size).toBe(0);
  });

  it('counts a revoked key’s commits as its person’s up to the cutoff, and no further', async () => {
    const r = repo();
    const lost = crypto.keyPair();
    const before = await commit(r, 'notes.md', '# Notes\n\nBo’s, from the laptop he later lost.\n', lost);
    const after = await commit(r, 'notes.md', '# Notes\n\nWhoever found the laptop.\n', lost);
    const ctx: GateContext = { ...policy({ t: 'perm', path: 'notes.md', write: [bo.id] }), cutKeys: new Map([[hex(lost), { person: bo.id, commits: [before], ops: null, why: 'revoked' as const }]]) };
    expect((await gate(r.git, r.base, before, ctx)).keeps.size).toBe(0);
    const g = await gate(r.git, r.base, after, ctx);
    expect([...g.keeps.keys()]).toEqual(['notes.md']);
  });

  it('judges what no one signed, from a device whose key is out, as that key’s: its person’s up to its cut, and no further (0970 mended)', async () => {
    const r = repo();
    const lost = crypto.keyPair();
    const unsigned = (text: string) => {
      writeFileSync(join(r.dir, 'notes.md'), text);
      run(r.dir, 'add', 'notes.md');
      run(r.dir, 'commit', '-q', '-m', 'Initialise workspace');
      return run(r.dir, 'rev-parse', 'HEAD');
    };
    const before = unsigned('# Notes\n\nBo’s, from the laptop he later lost, signed by no one.\n');
    const after = unsigned('# Notes\n\nWhoever found the laptop, signed by no one.\n');
    // A first history from the lost laptop (a carrier's copy of its packs, 0830): the device is no one's now.
    const ctx: GateContext = { ...policy({ t: 'perm', path: 'notes.md', write: [bo.id] }), cutKeys: new Map([[hex(lost), { person: bo.id, commits: [before], ops: null, why: 'revoked' as const }]]), from: null, fromKey: hex(lost) };
    expect((await gate(r.git, r.base, before, ctx)).keeps.size).toBe(0);
    expect([...(await gate(r.git, r.base, after, ctx)).keeps.keys()]).toEqual(['notes.md']);
    // Without its key, no one's: refused, as from any device that is no one in the workspace.
    expect([...(await gate(r.git, r.base, before, { ...ctx, fromKey: undefined })).keeps.keys()]).toEqual(['notes.md']);
  });

  // The reviews of 23 December: asked as the policy stands now, someone taken out reads nothing, so their own notes,
  // made while they were in, were refused by a device bringing them in for the first time after.
  it('takes the own notes of someone taken out since, made within what their cutoff keeps; not those made after', async () => {
    const r = repo();
    const own = `notes.md.annotations/@${bo.id}.jsonld`;
    mkdirSync(join(r.dir, 'notes.md.annotations'));
    const before = await commit(r, own, '{"said":"Bo’s, while he was in"}\n', bo.key);
    const after = await commit(r, own, '{"said":"Bo’s, after he was taken out"}\n', bo.key);
    const p = policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: [before] });
    expect(p.policy.role(bo.id)).toBeNull();
    expect(await gate(r.git, r.base, before, p)).toMatchObject({ refused: [], waitFor: [] });
    expect((await gate(r.git, r.base, after, p)).refused).toEqual([{ commit: after, path: own, by: 'Bo' }]);
    // Someone else's notes are no more his for it: Ada's, changed by him within his cutoff, refused as ever.
    const r2 = repo();
    const adas = `notes.md.annotations/@${ada.id}.jsonld`;
    mkdirSync(join(r2.dir, 'notes.md.annotations'));
    const others = await commit(r2, adas, '{"said":"Bo’s, in Ada’s"}\n', bo.key);
    expect((await gate(r2.git, r2.base, others, policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: [others] }))).refused).toEqual([{ commit: others, path: adas, by: 'Bo' }]);
  });

  it('waits for a cutoff’s commits not held here, and judges again once they come: never cut, nor counted, before (1000, A1)', async () => {
    // Bo makes `before`, which reaches X's device and Ada's; Ada's, merging it and going on, is at `h` as she takes Bo
    // out, her cutoff. This device holds the removal (records come first, with every hello) and brings X's work, which
    // holds `before`, not `h`: whether `before` counts depends on a commit not here yet.
    const r = repo();
    const before = await commit(r, 'free.md', 'Bo’s, before he was taken out.\n', bo.key);
    const adas = mkdtempSync(join(tmpdir(), 'kuraa-gate-ada-'));
    dirs.push(adas);
    run(adas, 'clone', '-q', r.dir, '.');
    const h = await commit({ dir: adas, git: repositoryAt(adas) }, 'notes.md', '# Notes\n\nAda’s, as she takes Bo out.\n', ada.key);
    expect(await r.git.has(h)).toBe(false);
    // And Bo's, after: in no history the cutoff names.
    run(r.dir, 'checkout', '-q', '-b', 'later');
    const after = await commit(r, 'free.md', 'Bo’s, after he was taken out.\n', bo.key);
    run(r.dir, 'checkout', '-q', 'main');
    const cache = new Map<string, [string, { commit: string; by: string | null } | null][]>();
    const p = policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: [h] });
    const asked: string[] = [];
    const waiting: GateContext = { ...p, cache, cacheKey: 'v1', waitForCommit: (c) => (asked.push(c), true) };
    // Not cut while `h` is not here (it was, and the refusal went into the merge, which every other device took as this
    // one's own change: Bo's rightful edit undone at the tip for everyone): waited for, as policy a commit names is.
    expect(await gate(r.git, r.base, before, waiting)).toMatchObject({ refused: [], waitFor: [`commit:${h}`] });
    expect(asked).toEqual([h]);
    // Nor counted: what he did after waits too, as nothing here tells it from what he did before.
    expect((await gate(r.git, r.base, after, waiting)).waitFor).toEqual([`commit:${h}`]);
    // Where a cutoff's commit held here keeps it, it counts at once, whatever else of the cutoff is not here.
    const alsoHeld = policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: [h, before].sort() });
    expect(await gate(r.git, r.base, before, { ...alsoHeld, waitForCommit: () => true })).toMatchObject({ refused: [], waitFor: [] });
    // A merge saying it kept Bo's change out, judged while `h` is not here: whether this device would keep it out too
    // (0099) waits on `h` as well, and is not taken on the merge's word.
    run(r.dir, 'checkout', '-q', '-b', 'side', r.base);
    const adaSide = await commit(r, 'notes.md', '# Notes\n\nAda’s other.\n', ada.key);
    run(r.dir, 'checkout', '-q', 'main');
    const kept = run(r.dir, 'commit-tree', `${adaSide}^{tree}`, '-p', adaSide, '-p', before, '-m', `Merge\n\nKept free.md as it was: not Bo to change\n\nKuraa-Merge: ${MERGE_VERSION}`);
    expect((await gate(r.git, before, kept, waiting)).waitFor).toEqual([`commit:${h}`]);
    // Waited on long enough (or where nothing waits, as a join's first copy): judged by what is here, cut, as before;
    // that verdict, resting on what is not here, is not kept.
    const givenUp: GateContext = { ...p, cache, cacheKey: 'v1', waitForCommit: () => false };
    expect((await gate(r.git, r.base, before, givenUp)).refused).toEqual([{ commit: before, path: 'free.md', by: 'Bo', unsure: true }]);
    expect((await gate(r.git, r.base, before, p)).refused.map((x) => x.commit)).toEqual([before]);
    expect([...cache.keys()].filter((k) => k.startsWith(before))).toEqual([]);
    // `h` comes (Ada's work, or anyone's that holds it): judged again, `before` counts and `after` is cut, waited for no more.
    run(r.dir, 'fetch', '-q', adas, 'main');
    expect(await r.git.has(h)).toBe(true);
    expect(await gate(r.git, r.base, before, waiting)).toMatchObject({ refused: [], waitFor: [] });
    expect(await gate(r.git, r.base, after, waiting)).toMatchObject({ refused: [{ commit: after, path: 'free.md', by: 'Bo' }], waitFor: [] });
    expect((await gate(r.git, before, kept, waiting)).waitFor).toEqual([]);
    // The other order, `h` here before Bo's work is judged: counted at once, nothing waited for.
    expect(await gate(r.git, r.base, before, p)).toMatchObject({ refused: [], waitFor: [] });
  });

  // The last review of 23 December: a key's cut was asked in place of its person's, so a revocation of his key said after
  // he was taken out, naming more, counted what his removal does not.
  it('judges what someone taken out made under their removal and their key’s cut both: a later cut of the key keeps no more', async () => {
    const r = repo();
    const before = await commit(r, 'free.md', 'Bo’s, before he was taken out.\n', bo.key);
    const after = await commit(r, 'free.md', 'Bo’s, after.\n', bo.key);
    const p = policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: [before] });
    const cutKeys = new Map([[hex(bo.key), { person: bo.id, commits: [after], ops: null, why: 'revoked' as const }]]);
    expect((await gate(r.git, r.base, after, { ...p, cutKeys })).refused).toEqual([{ commit: after, path: 'free.md', by: 'Bo' }]);
    expect((await gate(r.git, r.base, before, { ...p, cutKeys })).refused).toEqual([]);
  });

  // And a merge saying it kept his own notes out was believed, as the merge's question was not the commit's.
  it('does not believe a merge that says it kept out the own notes of someone taken out since, made within their cutoff', async () => {
    const r = repo();
    const own = `notes.md.annotations/@${bo.id}.jsonld`;
    run(r.dir, 'checkout', '-q', '-b', 'bos', r.base);
    mkdirSync(join(r.dir, 'notes.md.annotations'));
    const bos = await commit(r, own, '{"said":"Bo’s"}\n', bo.key);
    run(r.dir, 'checkout', '-q', '-f', '-B', 'main', r.base);
    rmSync(join(r.dir, 'notes.md.annotations'), { recursive: true, force: true });
    const adas = await commit(r, 'free.md', 'Ada’s.\n', ada.key);
    const merge = run(r.dir, 'commit-tree', `${adas}^{tree}`, '-p', adas, '-p', bos, '-m', `Merge\n\nKept ${own} as it was: not Bo to change\n\nKuraa-Merge: ${MERGE_VERSION}`);
    const p = policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: [bos] });
    const g = await gate(r.git, bos, merge, { ...p, from: ada.id });
    expect(g.refused.map((x) => [x.path, x.commit])).toEqual([[own, merge]]);
  });

  // For a day it waited with no limit (1013, the review's 12): one tip no device connected here would ever bring (the
  // remover's, of a space this device does not read) then held back everything brought with it, for good (the reviews
  // of 23 December). An hour, as before, and as for policy a commit names.
  it('waits an hour of asking for a cutoff’s commit not here as work is brought in, then judges by what is here, said once', async () => {
    // Bo's change from before he was taken out, and a removal whose cutoff names a commit this device does not hold.
    const r = repo();
    const before = await commit(r, 'free.md', 'Bo’s, before he was taken out.\n', bo.key);
    const absent = 'ee'.repeat(20);
    const p = policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: [absent] });
    const said: string[] = [];
    // As a device brings work in (Bringing.gate), with only what that reads: the policy held, and this repository.
    const sync = Object.assign(Object.create(Bringing.prototype) as object, {
      host: { git: r.git, log: (line: string) => said.push(line) }, node: { ws: { id: WS, forkedFrom: null } }, bringing: null, gateCache: null, verdicts: new Map(), unheld: new Map(),
      policyWaiting: { givenUp: new Set() }, waited: new Map(), gateContext: async () => p,
    }) as unknown as Bringing;
    const now = vi.spyOn(Date, 'now');
    try {
      const began = Date.now();
      now.mockReturnValue(began);
      expect(await sync.gate(r.base, before)).toMatchObject({ refused: [], waitFor: [`commit:${absent}`] });
      // Asleep for two hours: five minutes of it count as waited, no more.
      let at = began + 2 * POLICY_WAIT_MS;
      now.mockReturnValue(at);
      expect(await sync.gate(r.base, before)).toMatchObject({ refused: [], waitFor: [`commit:${absent}`] });
      // Asking every minute: waiting still just short of the hour, given up at it.
      for (let asked = 0; asked < 54; asked++) {
        now.mockReturnValue((at += 60_000));
        expect((await sync.gate(r.base, before)).waitFor).toEqual([`commit:${absent}`]);
      }
      now.mockReturnValue((at += 60_000));
      expect(await sync.gate(r.base, before)).toMatchObject({ refused: [{ commit: before, path: 'free.md', by: 'Bo' }], waitFor: [] });
      expect((await sync.gate(r.base, before)).waitFor).toEqual([]);
      expect(said.filter((l) => l.includes('waited an hour'))).toHaveLength(1);
    } finally {
      now.mockRestore();
    }
  });

  it('says a refusal made after a wait was given up as resting on what is not here, and judges it again once that comes (1058)', async () => {
    const r = repo();
    // Bo's change to a file he and Ada alone may change, signed, while this device has not his join yet: the records
    // say whose the key is, the policy not.
    const early = await commit(r, 'notes.md', '# Notes\n\nBo’s, before his join came here.\n', bo.key);
    const p = policy({ t: 'perm', path: 'notes.md', write: [ada.id, bo.id].sort() });
    // The same without his join: the genesis and the rule alone.
    const first = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], ada.key);
    const rule0 = makeOp(WS, { t: 'perm', path: 'notes.md', write: [ada.id, bo.id].sort() }, [first.id], ada.key);
    const notYet = { ...p, policy: evaluate([first, rule0], { workspace: WS, pin: first.id, personOf: p.personOf }), known: new Set([first.id, rule0.id]) };
    expect(notYet.policy.role(bo.id)).toBeNull();
    // Waited for no longer (no waitForPerson: as after the ten minutes): refused, and said as resting on what is not here.
    expect((await gate(r.git, r.base, early, notYet)).refused).toEqual([{ commit: early, path: 'notes.md', by: null, unsure: true }]);
    expect(await countsNow(r.git, early, 'notes.md', notYet)).toBe('unsure');
    // His join comes: it counts.
    expect(await countsNow(r.git, early, 'notes.md', p)).toBe('counts');

    // And a change made under a rule this device has not: an admin let Bo change notes.md, which only Ada might.
    const before = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    const after = policy({ t: 'perm', path: 'notes.md', write: [ada.id] }, { t: 'perm', path: 'notes.md', write: [ada.id, bo.id].sort() });
    const rule = [...after.known].find((id) => !before.known.has(id))!;
    writeFileSync(join(r.dir, 'notes.md'), '# Notes\n\nBo’s line.\n\nAnd another.\n');
    const under = await commitSigned(r.git, ['notes.md'], `Change notes.md\n\nKuraa-Workspace: ${WS}\nKuraa-Policy: ${after.policy.heads.join(' ')}\n`, bo.key);
    expect(after.policy.heads).toEqual([rule]);
    // Given up on after the hour (known, though not held): judged by the rules here, refused, and said so.
    const givenUp = { ...before, known: new Set([...before.known, rule]), held: before.known, workspace: WS };
    expect((await gate(r.git, early, under, givenUp)).refused).toEqual([{ commit: under, path: 'notes.md', by: 'Bo', unsure: true }]);
    expect(await countsNow(r.git, under, 'notes.md', { ...before, held: before.known, workspace: WS })).toBe('unsure');
    expect(await countsNow(r.git, under, 'notes.md', { ...after, held: after.known, workspace: WS })).toBe('counts');
  });

  it('puts back what someone removed made before their cutoff, refused after the hour, once the cutoff’s commit comes (1039)', async () => {
    // Bo's work before he was taken out: one change, then another on top, which the removal names as what still counts.
    const all = repo();
    const first = await commit(all, 'free.md', 'Bo’s, before he was taken out.\n', bo.key);
    const head = await commit(all, 'notes.md', '# Notes\n\nThe tide was out.\n\nBo’s last line.\n', bo.key);
    const p = policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff: [head] });
    // A device that holds the first of them only: the cutoff's commit has not come.
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-gate-'));
    dirs.push(dir);
    run(dir, 'init', '-q', '-b', 'main');
    run(dir, 'fetch', '-q', all.dir, first);
    run(dir, 'reset', '-q', '--hard', all.base);
    const git = repositoryAt(dir);
    const typeFor = (path: string, h: string) => registry.resolve(path, h);
    const show = (c: string, path: string) => run(dir, 'show', `${c}:${path}`);
    // Waited for no longer (as after the hour: no waitForCommit), it is refused by what is here, and the merge says so.
    const g = await gate(git, all.base, first, p);
    expect(g.refused).toEqual([{ commit: first, path: 'free.md', by: 'Bo', unsure: true }]);
    expect(await countsNow(git, first, 'free.md', p)).toBe('unsure');
    const merged = await mergeCommits(git, all.base, first, { typeFor, keeps: g.keeps, refused: g.refused });
    expect(run(dir, 'log', '-1', '--format=%B', merged.commit)).toContain(`Kuraa-Unsure: ${first} free.md`);
    expect(show(merged.commit, 'free.md')).toBe('Anyone may.');
    // The cutoff's commit comes, and is brought in: Bo's first change counts now, and is still out.
    run(dir, 'fetch', '-q', all.dir, head);
    const late = await gate(git, merged.commit, head, p);
    const tip = (await mergeCommits(git, merged.commit, head, { typeFor, keeps: late.keeps, refused: late.refused })).commit;
    expect(show(tip, 'free.md')).toBe('Anyone may.');
    expect(await countsNow(git, first, 'free.md', p)).toBe('counts');
    run(dir, 'update-ref', 'refs/heads/main', tip);
    // As a device looks again after work came in (Bringing.restoreCounted), with the host's own way to put it back
    // (Integrator.restoreRefused), signing as Ada's device; what it would bring into the branch, taken here.
    let brought: string | null = null;
    const said: string[] = [];
    const integrator = new Integrator(
      { git, log: (m: string) => said.push(m), bringBranch: async (_turn: unknown, _branch: string, c: string) => void (brought = c) } as never,
      { mergeTypes: () => registry, signRaw: (raw: Buffer) => signCommitObject(raw, ada.key), trailersHere: async () => [`Kuraa-Workspace: ${WS}`] } as never,
    );
    const sync = Object.assign(Object.create(Bringing.prototype) as object, {
      host: { git, log: (m: string) => said.push(m), restoreRefused: (turn: never, branch: string, merge: string, changes: { commit: string; path: string }[]) => integrator.restoreRefused(turn, branch, merge, changes) },
      node: { ws: { id: WS, forkedFrom: null }, myKey: hex(ada.key), policy: async () => ({ policy: p.policy, me: ada.id }) }, bringing: null, unsure: new Map(), gateContext: async () => p,
    }) as unknown as { restoreCounted(turn: unknown, branch: string): Promise<void> };
    await sync.restoreCounted(null, 'main');
    expect(brought).not.toBeNull();
    expect(run(dir, 'log', '-1', '--format=%B', brought!)).toContain(`Kuraa-Restored: ${first} free.md`);
    // Judged as Ada's change by every device, and merged with what came since: Bo's change is back, his last line kept.
    const ctx: GateContext = { ...p, workspace: WS };
    expect(await gate(git, tip, brought!, ctx)).toMatchObject({ refused: [], waitFor: [] });
    const end = (await mergeCommits(git, tip, brought!, { typeFor })).commit;
    expect(show(end, 'free.md')).toBe('Bo’s, before he was taken out.');
    expect(show(end, 'notes.md')).toContain('Bo’s last line.');
    // A device with none of it takes the whole as it is.
    expect(await gate(git, all.base, end, ctx)).toMatchObject({ refused: [], waitFor: [] });
    // No one's change, whoever made it (so what no one left may change can be put back): one signed by Bo's key, out
    // and past its cutoff, is taken where it holds the file as the plain merge does; one that holds anything else
    // there is judged as its signer's, and refused. A device that cannot make the merge again takes no such word.
    const remade: GateContext = { ...ctx, remake: async (x, y) => run(dir, 'rev-parse', `${(await mergeCommits(git, x, y, { typeFor })).commit}^{tree}`), mergeTrailer: String(MERGE_VERSION) };
    const by = (tree: string) => git.writeCommit({ tree, parents: [merged.commit], message: `Put back free.md\n\nKuraa-Restored: ${first} free.md\nKuraa-Workspace: ${WS}\n`, sign: (raw) => signCommitObject(raw, bo.key) });
    const honest = await by((await git.treeAt(brought!))!);
    expect((await gate(git, tip, honest, remade)).refused).toEqual([]);
    expect((await gate(git, tip, honest, ctx)).refused.map((x) => x.path)).toEqual(['free.md']);
    const [other] = await git.writeBlobs(['Not what Bo wrote.\n']);
    const forged = await by(await git.writeTree((await git.treeAt(merged.commit))!, new Map([['free.md', { mode: '100644', oid: other! }]])));
    expect((await gate(git, tip, forged, remade)).refused.map((x) => x.path)).toEqual(['free.md']);
    // Put back once: with that in the branch, nothing more is made; nor by a device that reads the history afresh.
    run(dir, 'update-ref', 'refs/heads/main', end);
    brought = null;
    await sync.restoreCounted(null, 'main');
    (sync as unknown as { unsure: Map<string, unknown> }).unsure.clear();
    await sync.restoreCounted(null, 'main');
    expect(brought).toBeNull();
  });

  it('puts back in a space too what a reader removed made before their cutoff, refused after the hour (1039)', async () => {
    // A space Ada and Bo read; Bo's work in it before he was taken out, the second commit what the removal names.
    const all = repo();
    const space = spaceIdFor(WS, ada.id, '5e'.repeat(16));
    const first = await commit(all, 'free.md', 'Bo’s, before he was taken out.\n', bo.key);
    const head = await commit(all, 'notes.md', '# Notes\n\nThe tide was out.\n\nBo’s last line.\n', bo.key);
    const p = { ...policy({ t: 'space', id: space, audience: [ada.id, bo.id].sort(), nonce: '5e'.repeat(16) }, { t: 'revoke', group: 'workspace', who: bo.id, cutoff: [head] }), space };
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-gate-'));
    dirs.push(dir);
    run(dir, 'init', '-q', '-b', 'main');
    run(dir, 'fetch', '-q', all.dir, first);
    const git = repositoryAt(dir);
    const typeFor = (path: string, h: string) => registry.resolve(path, h);
    const show = (c: string, path: string) => run(dir, 'show', `${c}:${path}`);
    // As in the workspace's own history: counted while the cutoff's commit is here, refused by what is here without it.
    expect((await gate(all.git, all.base, first, p)).refused).toEqual([]);
    const g = await gate(git, all.base, first, p);
    expect(g.refused).toEqual([{ commit: first, path: 'free.md', by: 'Bo', unsure: true }]);
    const merged = await mergeCommits(git, all.base, first, { typeFor, keeps: g.keeps, refused: g.refused });
    run(dir, 'fetch', '-q', all.dir, head);
    const late = await gate(git, merged.commit, head, p);
    const tip = (await mergeCommits(git, merged.commit, head, { typeFor, keeps: late.keeps, refused: late.refused })).commit;
    expect(show(tip, 'free.md')).toBe('Anyone may.');
    run(dir, 'update-ref', spaceRef(space, 'main'), tip);
    // The device looks again at the space's history, and brings what it puts back into the space.
    let brought: { space: string; branch: string; commit: string } | null = null;
    const integrator = new Integrator(
      { git, log: () => undefined, bringSpace: async (_turn: unknown, id: string, branch: string, c: string) => void (brought = { space: id, branch, commit: c }) } as never,
      { mergeTypes: () => registry, signRaw: (raw: Buffer) => signCommitObject(raw, ada.key), trailersHere: async () => [`Kuraa-Workspace: ${WS}`] } as never,
    );
    const sync = Object.assign(Object.create(Bringing.prototype) as object, {
      host: { git, log: () => undefined, restoreRefused: (turn: never, branch: string, merge: string, changes: { commit: string; path: string }[], in_: string | null) => integrator.restoreRefused(turn, branch, merge, changes, in_) },
      node: { ws: { id: WS, forkedFrom: null }, myKey: hex(ada.key) }, bringing: null, unsure: new Map(), gateContext: async () => p,
    }) as unknown as { restoreCounted(turn: unknown, branch: string, space: string | null): Promise<void> };
    // Nothing of it in the workspace's own history, which has no such branch here.
    await sync.restoreCounted(null, 'main', null);
    expect(brought).toBeNull();
    await sync.restoreCounted(null, 'main', space);
    expect(brought).toMatchObject({ space, branch: 'main' });
    const ctx: GateContext = { ...p, workspace: WS, remake: async (x, y) => run(dir, 'rev-parse', `${(await mergeCommits(git, x, y, { typeFor })).commit}^{tree}`), mergeTrailer: String(MERGE_VERSION) };
    expect(await gate(git, tip, brought!.commit, ctx)).toMatchObject({ refused: [], waitFor: [] });
    const end = (await mergeCommits(git, tip, brought!.commit, { typeFor })).commit;
    expect(show(end, 'free.md')).toBe('Bo’s, before he was taken out.');
    expect(show(end, 'notes.md')).toContain('Bo’s last line.');
  });

  it('makes no removal’s cutoff on a copy of the workspace still arriving, which would cut all the person did (1013, the review’s 13)', async () => {
    const r = repo();
    const node = (o: { copying?: boolean; joining?: boolean }) => new PeerNode({ dir: r.dir, git: r.git, stateDir: join(r.dir, '.git', 'kuraa'), branch: async () => 'main', keys: new PersonKeys(personFile()), log: () => undefined, ...o });
    // Holding the workspace: the commits it has, as before.
    expect(await node({}).cutoffFor(null)).toEqual({ cutoff: [r.base], inSpaces: [] });
    // Copying or joining it still (or waiting for its history: holdsWorkspace): refused, saying so.
    await expect(node({ copying: true }).cutoffFor(null)).rejects.toThrow(STILL_ARRIVING);
    await expect(node({ joining: true }).cutoffFor(null)).rejects.toThrow(STILL_ARRIVING);
  });

  it('says of a first copy whose verdict rests on a cutoff’s commit it lacks that it may count yet, never that no one who may made it (1000, A1)', async () => {
    // Bo's change, in the copy a device offers someone joining; and a removal naming a commit that device does not hold.
    const r = repo();
    const bos = await commit(r, 'free.md', 'Bo’s.\n', bo.key);
    const offered = async (cutoff: string[], inSpaces: string[]) => {
      // The base is signed by no one: a device of Ada's offers the copy.
      const p = policy({ t: 'revoke', group: 'workspace', who: bo.id, cutoff, inSpaces });
      const identity = { records: async () => [], policy: async () => p.policy, people: async () => [{ key: ada.id, keys: [hex(ada.key)], name: 'Ada' }, { key: bo.id, keys: [hex(bo.key)], name: 'Bo' }], whoIs: async () => ada.id, everServers: async () => new Set(), cutKeys: async () => new Map() };
      return firstCopyRefused(r.git, { identity, ws: { id: WS, forkedFrom: null } } as unknown as Parameters<typeof firstCopyRefused>[1], bos, 'ada', {} as Parameters<typeof firstCopyRefused>[4], { server: false });
    };
    const absent = 'ee'.repeat(20);
    expect(await offered([absent], [])).toMatch(/^free\.md as someone since taken out left it.*try again/);
    // All the workspace's own the removal names is here: settled either way, whatever it names of spaces.
    expect(await offered([r.base], [absent])).toBe('free.md as a change no one who may made');
    expect(await offered([bos], [absent])).toBeNull();
  });

  it('takes a member’s first copy that is behind what the link’s maker had, judged whole; a server’s is not taken (1060)', async () => {
    // The copy a device offers: the base alone. The link's maker had a commit after it, which the copy does not hold.
    const r = repo();
    const issuer = crypto.keyPair();
    const tip = 'ee'.repeat(20);
    const said = { workspace: { id: WS, forkedFrom: null }, id: 'ab'.repeat(8), expires: 0, once: true, issuer: { key: hex(issuer) }, topic: 'cd'.repeat(32), tip };
    const link = { ...said, signature: crypto.sign(linkMessage(WS, said.id, 0, true, hex(issuer), said.topic, tip), issuer.secretKey).toString('hex') } as unknown as Parameters<typeof firstCopyRefused>[4];
    const offered = (rules: PolicyOp[], server: boolean) => {
      const p = policy(...rules);
      const identity = { records: async () => [], policy: async () => p.policy, people: async () => [{ key: ada.id, keys: [hex(ada.key)], name: 'Ada' }, { key: bo.id, keys: [hex(bo.key)], name: 'Bo' }], whoIs: async () => bo.id, everServers: async () => new Set(), cutKeys: async () => new Map() };
      return firstCopyRefused(r.git, { identity, ws: { id: WS, forkedFrom: null } } as unknown as Parameters<typeof firstCopyRefused>[1], r.base, 'bo', link, { server });
    };
    // Bo's device, behind: its copy is his, and taken where he may have made it.
    expect(await offered([], false)).toBeNull();
    // Not where it holds a file he may not change, as he left it: judged whole, that is his.
    expect(await offered([{ t: 'perm', path: 'notes.md', write: [ada.id] }], false)).toBe('notes.md as a change no one who may made');
    // A server's, from before what the link's maker had: not taken, as before.
    expect(await offered([], true)).toMatch(/does not hold what the link/);
  });

  it('takes a merge that kept out what someone wrote while taken out, once they are back; not one that keeps out anything else of theirs (1148)', async () => {
    const r = repo();
    const own = `notes.md.annotations/@${bo.id}.jsonld`;
    mkdirSync(join(r.dir, 'notes.md.annotations'));
    const adas = await commit(r, 'free.md', 'Ada’s.\n', ada.key);
    // Bo's comment, naming the policy his device held as he made it; and a merge that says it kept it out, signed by no one.
    const comment = async (on: string, text: string, under: string) => {
      run(r.dir, 'checkout', '-q', '-f', '-B', 'bos', on);
      mkdirSync(join(r.dir, 'notes.md.annotations'), { recursive: true });
      writeFileSync(join(r.dir, own), text);
      return commitSigned(r.git, [own], `A comment\n\nKuraa-Policy: ${under}`, bo.key);
    };
    const keptOut = (c: string) => run(r.dir, 'commit-tree', `${adas}^{tree}`, '-p', adas, '-p', c, '-m', `Merge\n\nKept ${own} as it was: not Bo to change\n\nKuraa-Merge: ${MERGE_VERSION}`);
    const refused = async (c: string, p: ReturnType<typeof policy>) => (await gate(r.git, r.base, keptOut(c), { ...p, from: ada.id })).refused.map((x) => x.path);
    const out = (cutoff: string[]): PolicyOp => ({ t: 'revoke', group: 'workspace', who: bo.id, cutoff });
    const back: PolicyOp = { t: 'grant', group: 'workspace', who: bo.id, role: 'member' };
    const returned = policy(out([r.base]), back);
    const [, asMember, , asReturned] = returned.policy.applied as [string, string, string, string];
    // Made not having heard he was out: kept out rightly then, and so still once he is back.
    const away = await comment(r.base, '{"said":"away"}\n', asMember);
    expect(await refused(away, policy(out([r.base])))).toEqual([]);
    expect(await refused(away, returned)).toEqual([]);
    // Taken out again and back again: each removal is judged by itself, whatever the other kept.
    expect(await refused(away, policy(out([r.base]), back, out([away]), back))).toEqual([]);
    // Made once back: no one's to keep out, whatever a merge says.
    expect(await refused(await comment(r.base, '{"said":"back"}\n', asReturned), returned)).toEqual([own]);
    // Made before, and kept by the removal: likewise.
    expect(await refused(away, policy(out([away]), back))).toEqual([own]);
    // And where he was never out.
    expect(await refused(away, policy())).toEqual([own]);
  });

  it('makes merges again: one holding a change of its own is judged as that change; an honest one, or one that kept a side, is not', async () => {
    const r = repo();
    const ctx: GateContext = { ...policy({ t: 'perm', path: 'notes.md', write: [ada.id] }), remake: async (a, b) => run(r.dir, 'rev-parse', `${(await mergeCommits(r.git, a, b, { typeFor: (p, h) => registry.resolve(p, h) })).commit}^{tree}`), mergeTrailer: String(MERGE_VERSION) };
    const left = await commit(r, 'free.md', 'Ada’s.\n', ada.key);
    run(r.dir, 'checkout', '-q', '-b', 'side', r.base);
    const right = await commit(r, 'free.md', 'Anyone may.\n\nBo’s line.\n', bo.key);
    // An honest merge, as any device makes it: nothing of its own.
    const honest = (await mergeCommits(r.git, left, right, { typeFor: (p, h) => registry.resolve(p, h) })).commit;
    expect((await gate(r.git, r.base, honest, ctx)).keeps.size).toBe(0);
    // The same merge, with notes.md changed in it too (unsigned: no one's): that change is refused.
    const tree = run(r.dir, 'rev-parse', `${honest}^{tree}`);
    run(r.dir, 'read-tree', tree);
    writeFileSync(join(r.dir, 'notes.md'), '# Notes\n\nSlipped in by a merge.\n');
    run(r.dir, 'add', 'notes.md');
    const forged = run(r.dir, 'commit-tree', run(r.dir, 'write-tree'), '-p', left, '-p', right, '-m', `Merge\n\nKuraa-Merge: ${MERGE_VERSION}`);
    const g = await gate(r.git, r.base, forged, ctx);
    expect([...g.keeps.keys()]).toEqual(['notes.md']);
    // Saying it kept notes.md does not help, where neither side had that text.
    run(r.dir, 'read-tree', tree);
    writeFileSync(join(r.dir, 'notes.md'), '# Notes\n\nSlipped in again.\n');
    run(r.dir, 'add', 'notes.md');
    const claimed = run(r.dir, 'commit-tree', run(r.dir, 'write-tree'), '-p', left, '-p', right, '-m', `Merge\n\nKept notes.md as it was: not Bo to change\n\nKuraa-Merge: ${MERGE_VERSION}`);
    expect([...(await gate(r.git, r.base, claimed, ctx)).keeps.keys()]).toEqual(['notes.md']);
    // A merge made by another git or other types (its trailer's hash differs) is not made again here, where it
    // could come out otherwise: what it changes of its own is what differs from both sides.
    let remade = 0;
    const other: GateContext = { ...ctx, remake: async (a, b) => { remade++; return ctx.remake!(a, b); }, mergeTrailer: mergeTrailerValue('merge@5 git@9.9 pandoc@3') };
    const elsewhere = run(r.dir, 'commit-tree', tree, '-p', left, '-p', right, '-m', `Merge\n\nKuraa-Merge: ${mergeTrailerValue('merge@5 git@1.0 pandoc@3')}`);
    expect((await gate(r.git, r.base, elsewhere, other)).keeps.size).toBe(0);
    expect(remade).toBe(0);
  });

  it('honours a merge’s word that it kept a file only where this device would keep that change out too; a server’s merges are made again whatever version they name (0099)', async () => {
    const r = repo();
    const server = crypto.keyPair();
    const remake = async (a: string, b: string) => run(r.dir, 'rev-parse', `${(await mergeCommits(r.git, a, b, { typeFor: (p, h) => registry.resolve(p, h) })).commit}^{tree}`);
    const ctx: GateContext = { ...policy(), servers: new Set([hex(server)]), remake, mergeTrailer: String(MERGE_VERSION) };
    // Ada changes notes.md; Bo, who may, changes free.md, on another side.
    const left = await commit(r, 'notes.md', '# Notes\n\nAda’s.\n', ada.key);
    run(r.dir, 'checkout', '-q', '-b', 'side', r.base);
    const right = await commit(r, 'free.md', 'Bo’s, as he may.\n', bo.key);
    // A merge taking Ada's side whole (Bo's change dropped), saying it kept free.md: Bo may change it, so the word
    // is not taken, and dropping his change is the merge's own change.
    const signedMerge = async (message: string, key: { publicKey: Buffer; secretKey: Buffer }) => {
      run(r.dir, 'checkout', '-q', 'main');
      run(r.dir, 'read-tree', `${left}^{tree}`);
      const tree = run(r.dir, 'write-tree');
      const raw = run(r.dir, 'commit-tree', tree, '-p', left, '-p', right, '-m', message);
      return raw;
      void key;
    };
    const claimed = await signedMerge(`Merge\n\nKept free.md as it was: not Bo to change\n\nKuraa-Merge: ${MERGE_VERSION}`, ada.key);
    // Unsigned, from a server's device: refused.
    expect([...(await gate(r.git, r.base, claimed, { ...ctx, from: hex(server) })).keeps.keys()]).toEqual(['free.md']);
    // Naming another version of merging does not help a server's merge: it is made again here all the same.
    const elsewhere = await signedMerge(`Merge\n\nKuraa-Merge: ${mergeTrailerValue('merge@5 git@1.0 pandoc@3')}`, ada.key);
    expect([...(await gate(r.git, r.base, elsewhere, { ...ctx, from: hex(server) })).keeps.keys()]).toEqual(['free.md']);
    // A person's merge from another version is not made again (0025): dropping Bo's change to free.md is Ada's own
    // change (0112), which she may make, as anyone may change free.md.
    expect((await gate(r.git, r.base, elsewhere, { ...ctx, from: ada.id })).keeps.size).toBe(0);
    // Where only Bo may change free.md, Ada's merge saying it kept his change out is not believed (this device would
    // take his change): dropping it is her change, which she may not make.
    const bosOnly: GateContext = { ...policy({ t: 'perm', path: 'free.md', write: [bo.id] }), servers: new Set(), remake, mergeTrailer: String(MERGE_VERSION) };
    expect([...(await gate(r.git, r.base, claimed, { ...bosOnly, from: ada.id })).keeps.keys()]).toEqual(['free.md']);
  });

  it('takes no merge’s dropping of someone’s change unseen: of more than two parents, or by another version of merging (0112)', async () => {
    const r = repo();
    const remake = async (a: string, b: string) => run(r.dir, 'rev-parse', `${(await mergeCommits(r.git, a, b, { typeFor: (p, h) => registry.resolve(p, h) })).commit}^{tree}`);
    // Only Ada changes notes.md. She does; Bo changes free.md on another side, as he may.
    const ctx: GateContext = { ...policy({ t: 'perm', path: 'notes.md', write: [ada.id] }), servers: new Set(), remake, mergeTrailer: String(MERGE_VERSION) };
    const adas = await commit(r, 'notes.md', '# Notes\n\nAda’s, as only she may.\n', ada.key);
    run(r.dir, 'checkout', '-q', '-b', 'side', r.base);
    const bos = await commit(r, 'free.md', 'Bo’s, as he may.\n', bo.key);
    run(r.dir, 'checkout', '-q', 'main');
    // A merge of three, Ada's, the base and Bo's, holding Bo's side's files: notes.md as it was before Ada changed it,
    // which no parent but hers differs from. Brought by Bo: undoing her change is his, and refused.
    const octopus = run(r.dir, 'commit-tree', `${bos}^{tree}`, '-p', adas, '-p', r.base, '-p', bos, '-m', `Merge\n\nKuraa-Merge: ${MERGE_VERSION}`);
    expect([...(await gate(r.git, adas, octopus, { ...ctx, from: bo.id })).keeps.keys()]).toEqual(['notes.md']);
    // A merge of two naming another version of merging (not made again here), taking Bo's side whole: the same.
    const elsewhere = run(r.dir, 'commit-tree', `${bos}^{tree}`, '-p', adas, '-p', bos, '-m', `Merge\n\nKuraa-Merge: ${mergeTrailerValue('merge@5 git@1.0 pandoc@3')}`);
    expect([...(await gate(r.git, adas, elsewhere, { ...ctx, from: bo.id })).keeps.keys()]).toEqual(['notes.md']);
    // The honest merge, from any version, holds both changes: nothing of its own.
    const honest = (await mergeCommits(r.git, adas, bos, { typeFor: (p, h) => registry.resolve(p, h) })).commit;
    expect((await gate(r.git, adas, honest, { ...ctx, from: bo.id })).keeps.size).toBe(0);
  });

  it('keeps out the same changes whichever side of a merge a device is on, so both make the same merge (0025)', async () => {
    const r = repo();
    const ctx: GateContext = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    // Ada, on her device, changes what anyone may; Bo, on his, what only Ada may.
    const left = await commit(r, 'free.md', 'Ada’s.\n', ada.key);
    run(r.dir, 'checkout', '-q', '-b', 'side', r.base);
    const right = await commit(r, 'notes.md', '# Notes\n\nBo’s tide.\n', bo.key);
    run(r.dir, 'checkout', '-q', 'main');
    const h = await startHost({ dir: r.dir });
    try {
      h.host.gate = (x, y) => gate(h.host.git, x, y, ctx);
      // Ada's device merges Bo's work into hers; Bo's, hers into his.
      const onAdas = await h.host.merge(left, right);
      const onBos = await h.host.merge(right, left);
      expect(onBos.commit).toBe(onAdas.commit);
      expect(run(r.dir, 'show', `${onAdas.commit}:notes.md`)).toBe('# Notes\n\nThe tide was out.');
      expect(run(r.dir, 'show', `${onAdas.commit}:free.md`)).toBe('Ada’s.');
      expect(run(r.dir, 'log', '-1', '--format=%B', onAdas.commit)).toContain(`Kuraa-Refused: ${right} notes.md`);
    } finally {
      await h.close();
    }
  });

  // A restriction says what its maker held (1055): what is in that history stands as it was there.
  it('keeps on every device a change taken before its maker was restricted, a device that was off then too', async () => {
    const r = repo();
    const before: GateContext = policy();
    // Bo changes the notes while he may. Ada's device takes the change; then Ada keeps the notes to herself, her device
    // saying what it held.
    const bos = await commit(r, 'notes.md', '# Notes\n\nBo’s tide.\n', bo.key);
    expect((await gate(r.git, r.base, bos, before)).refused).toEqual([]);
    const after: GateContext = policy({ t: 'perm', path: 'notes.md', write: [ada.id], cutoff: [bos], inSpaces: [] });
    // What Bo changes after it, not knowing, is refused, as before.
    const late = await commit(r, 'notes.md', '# Notes\n\nBo’s tide, and more.\n', bo.key);
    expect((await gate(r.git, bos, late, after)).refused.map((x) => [x.path, x.commit])).toEqual([['notes.md', late]]);
    run(r.dir, 'checkout', '-q', '-b', 'off', r.base);
    const h = await startHost({ dir: r.dir });
    try {
      // A device that was off all the while hears of both at once: Bo's change, taken before, is taken there too.
      h.host.gate = (x, y) => gate(h.host.git, x, y, after);
      expect((await gate(r.git, r.base, bos, after)).refused).toEqual([]);
      const onTheOne = await h.host.merge(r.base, bos);
      expect(run(r.dir, 'show', `${onTheOne.commit}:notes.md`)).toBe('# Notes\n\nBo’s tide.');
      // And what came after it is kept out there as everywhere.
      const withLate = await h.host.merge(onTheOne.commit, late);
      expect(run(r.dir, 'show', `${withLate.commit}:notes.md`)).toBe('# Notes\n\nBo’s tide.');
    } finally {
      await h.close();
    }
  });

  it('a change refused before a later restriction stays refused though that restriction’s maker held the merge that kept it out', async () => {
    const r = repo();
    const first: GateContext = policy({ t: 'perm', path: 'notes.md', write: [ada.id], cutoff: [r.base], inSpaces: [] });
    // Bo, kept from the notes, changes them all the same; Ada's device keeps the change out as it merges.
    const bos = await commit(r, 'notes.md', '# Notes\n\nBo’s tide.\n', bo.key);
    expect((await gate(r.git, r.base, bos, first)).refused.map((x) => x.path)).toEqual(['notes.md']);
    const h = await startHost({ dir: r.dir });
    try {
      h.host.gate = (x, y) => gate(h.host.git, x, y, first);
      const kept = await h.host.merge(r.base, bos);
      expect(run(r.dir, 'show', `${kept.commit}:notes.md`)).toBe('# Notes\n\nThe tide was out.');
      // A second restriction, of another file, whose maker held that merge: Bo's change is in its history, and the
      // merge that kept it out is too. A device that was off takes the history as it stands there.
      const second: GateContext = policy({ t: 'perm', path: 'notes.md', write: [ada.id], cutoff: [r.base], inSpaces: [] }, { t: 'perm', path: 'other.md', write: [ada.id], cutoff: [kept.commit], inSpaces: [] });
      h.host.gate = (x, y) => gate(h.host.git, x, y, second);
      const off = await h.host.merge(r.base, kept.commit);
      expect(run(r.dir, 'show', `${off.commit}:notes.md`)).toBe('# Notes\n\nThe tide was out.');
    } finally {
      await h.close();
    }
  });

  it('reads no line of a group admin’s, and keeps someone’s own file theirs within a workspace admin’s (1055)', async () => {
    const r = repo();
    // Bo, an admin of a group and not of the workspace, takes Ada out of it, his device saying what it held: the
    // operation counts and its commits are not read, as he could name a history of his own making.
    const made = 'c'.repeat(40);
    const entries: PolicyEntry[] = [];
    const personOf = (k: string) => [ada, bo].find((p) => hex(p.key) === k)?.id ?? null;
    const ctx = () => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf });
    const add = (op: PolicyOp, by: typeof ada) => entries.push(makeOp(WS, op, op.t === 'genesis' ? [] : evaluate(entries, ctx()).heads, by.key));
    add({ t: 'genesis', state: firstState(ada.id) }, ada);
    add({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' }, ada);
    add({ t: 'grant', group: 'editors', who: bo.id, role: 'admin' }, ada);
    add({ t: 'grant', group: 'editors', who: ada.id, role: 'member' }, ada);
    add({ t: 'revoke', group: 'editors', who: ada.id, cutoff: [made], inSpaces: [] }, bo);
    const groups = evaluate(entries, ctx());
    expect(groups.role(ada.id, 'editors')).toBeNull();
    expect(groups.stands.commits).toEqual([]);
    // Ada writes a file that is Bo's own; her device then restricts another file, holding that commit. It is refused
    // all the same: whose a person's own file is, is not the admins' to say.
    const own = `notes.md.files/@${bo.id}.jsonld`;
    mkdirSync(join(r.dir, 'notes.md.files'));
    const adas = await commit(r, own, '{}\n', ada.key);
    const plain = (await gate(r.git, r.base, adas, policy())).refused.map((x) => x.path);
    const within = policy({ t: 'perm', path: 'other.md', write: [ada.id], cutoff: [adas], inSpaces: [] });
    expect(within.policy.stands.commits).toEqual([adas]);
    expect((await gate(r.git, r.base, adas, within)).refused.map((x) => x.path)).toEqual(plain);
    expect(plain).toEqual([own]);
    // And a beginning carries what stands: the state it says, read again, has the same commits.
    const state = within.policy.state!('e'.repeat(64));
    expect(state.stands).toEqual([adas]);
    const begun = makeOp(WS, { t: 'genesis', state }, [], ada.key);
    expect(evaluate([begun], { workspace: WS, pin: begun.id, personOf }).stands.commits).toEqual([adas]);
  });

  it('waits for a commit a restriction’s maker held that is not here, where it would refuse', async () => {
    const r = repo();
    const absent = 'ab'.repeat(20);
    const bos = await commit(r, 'notes.md', '# Notes\n\nBo’s tide.\n', bo.key);
    const after: GateContext = { ...policy({ t: 'perm', path: 'notes.md', write: [ada.id], cutoff: [absent], inSpaces: [] }), waitForCommit: () => true };
    const g = await gate(r.git, r.base, bos, after);
    expect(g.refused).toEqual([]);
    expect(g.waitFor).toEqual([`commit:${absent}`]);
    // Waited for no longer: refused by what is here.
    expect((await gate(r.git, r.base, bos, { ...after, waitForCommit: () => false })).refused.map((x) => x.path)).toEqual(['notes.md']);
  });

  it('keeps a refused change out though it comes merged with an allowed change to the same file, whichever parent is first (0136)', async () => {
    const r = repo();
    const ctx: GateContext = { ...policy({ t: 'perm', path: 'notes.md', write: [ada.id] }), remake: async (a, b) => run(r.dir, 'rev-parse', `${(await mergeCommits(r.git, a, b, { typeFor: (p, h) => registry.resolve(p, h) })).commit}^{tree}`), mergeTrailer: String(MERGE_VERSION) };
    // Ada changes her file; Bo, who may not, changes it too, from the same start.
    const adas = await commit(r, 'notes.md', '# Field notes\n\nThe tide was out.\n', ada.key);
    run(r.dir, 'checkout', '-q', '-b', 'side', r.base);
    const bos = await commit(r, 'notes.md', '# Notes\n\nThe tide was out.\n\nBo’s line.\n', bo.key);
    expect((await gate(r.git, r.base, bos, ctx)).refused.map((x) => x.path)).toEqual(['notes.md']);
    // The plain merge of the two, as any device makes it, with the parents in either order: Bo's change is in it.
    const tree = run(r.dir, 'rev-parse', `${(await mergeCommits(r.git, adas, bos, { typeFor: (p, h) => registry.resolve(p, h) })).commit}^{tree}`);
    expect(run(r.dir, 'show', `${tree}:notes.md`)).toContain('Bo’s line.');
    for (const parents of [[adas, bos], [bos, adas]]) {
      const merge = run(r.dir, 'commit-tree', tree, '-p', parents[0]!, '-p', parents[1]!, '-m', `Merge\n\nKuraa-Merge: ${MERGE_VERSION}`);
      // On a device that has neither commit, and on one that has Ada's.
      for (const ours of [r.base, adas]) {
        const g = await gate(r.git, ours, merge, ctx);
        expect(g.refused.map((x) => [x.path, x.commit]), `${parents[0] === adas ? 'Ada first' : 'Bo first'}, from ${ours === r.base ? 'the start' : 'Ada’s'}`).toEqual([['notes.md', bos]]);
      }
    }
    // A change by Ada made on top of Bo's takes it up, as before; a merge that left Bo's change out has none to refuse.
    const over = await commit(r, 'notes.md', '# Notes\n\nThe tide was out.\n\nBo’s line, which Ada kept.\n', ada.key);
    expect((await gate(r.git, r.base, over, ctx)).refused).toEqual([]);
    const without = run(r.dir, 'commit-tree', run(r.dir, 'rev-parse', `${adas}^{tree}`), '-p', adas, '-p', bos, '-m', `Merge\n\nKept notes.md as it was: not Bo to change\n\nKuraa-Merge: ${MERGE_VERSION}\nKuraa-Refused: ${bos} notes.md`);
    expect([...(await gate(r.git, r.base, without, ctx)).keeps.keys()]).toEqual([]);
  });

  it('keeps an allowed change though a refused one was made on top of it, on every device, its maker’s too (1039)', async () => {
    const r = repo();
    const p = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    // Ada changes her file; Bo, who may not, changes it on top of hers.
    const adas = await commit(r, 'notes.md', '# Field notes\n\nThe tide was out.\n', ada.key);
    const bos = await commit(r, 'notes.md', '# Field notes\n\nThe tide was out.\n\nBo’s line.\n', bo.key);
    // A third device, with work of its own from the start, which has neither.
    run(r.dir, 'checkout', '-q', '-b', 'third', r.base);
    const thirds = await commit(r, 'free.md', 'The third device’s.\n', ada.key);
    const h = await startHost({ dir: r.dir });
    try {
      const ctx: GateContext = { ...p, remake: (a, b) => h.host.remakeMergeTree(a, b), mergeTrailer: mergeTrailerValue(h.host.mergeSignature) };
      h.host.gate = (x, y) => gate(h.host.git, x, y, ctx);
      // The gate says where Ada's change is, to bring in first.
      expect(await gate(r.git, thirds, bos, ctx)).toMatchObject({ refused: [{ commit: bos, path: 'notes.md', by: 'Bo' }], beneath: [adas] });
      // The third device brings Bo's work in: Ada's change beneath it is there, Bo's is not.
      const onThird = await h.host.merge(thirds, bos);
      expect(run(r.dir, 'show', `${onThird.commit}:notes.md`)).toBe('# Field notes\n\nThe tide was out.');
      expect(run(r.dir, 'show', `${onThird.commit}:free.md`)).toBe('The third device’s.');
      expect(run(r.dir, 'log', '-1', '--format=%B', onThird.commit)).toContain(`Kuraa-Refused: ${bos} notes.md`);
      // Bo's device, bringing the third's in, makes the same merge (0025).
      expect((await h.host.merge(bos, thirds)).commit).toBe(onThird.commit);
      // Ada's own device, at her change, moves onto it and keeps her change; one at the start takes it whole.
      for (const ours of [adas, r.base]) {
        expect(await gate(r.git, ours, onThird.commit, ctx)).toMatchObject({ refused: [], waitFor: [] });
        expect((await h.host.merge(ours, onThird.commit)).commit).toBe(onThird.commit);
      }
      // With no allowed change beneath it among the commits coming, as before: nothing to bring in first.
      expect((await gate(r.git, adas, bos, ctx)).beneath).toBeUndefined();
      // The one merge a device not updated makes, or a changed app: the file kept as the third device had it, Ada's
      // change dropped with Bo's. Its word that it kept the file out is not taken: no one who may change the file made
      // that merge, and on Ada's device, and on one at the start, her change stays.
      const g = await gate(r.git, thirds, bos, ctx);
      const old = await mergeCommits(r.git, thirds, bos, { typeFor: (path, head) => registry.resolve(path, head), keeps: g.keeps, refused: g.refused, signature: h.host.mergeSignature });
      expect(run(r.dir, 'show', `${old.commit}:notes.md`)).toBe('# Notes\n\nThe tide was out.');
      expect((await gate(r.git, adas, old.commit, ctx)).refused.map((x) => [x.path, x.commit])).toEqual([['notes.md', old.commit]]);
      expect(run(r.dir, 'show', `${(await h.host.merge(adas, old.commit)).commit}:notes.md`)).toBe('# Field notes\n\nThe tide was out.');
    } finally {
      await h.close();
    }
  });

  it('keeps an allowed change though the refused one on top of it is a merge’s own (1039)', async () => {
    const r = repo();
    const p = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    // Ada changes her file. Bo's device merges that with work of its own, and its merge changes her file besides.
    const adas = await commit(r, 'notes.md', '# Field notes\n\nThe tide was out.\n', ada.key);
    run(r.dir, 'checkout', '-q', '-b', 'bos', r.base);
    const side = await commit(r, 'free.md', 'Bo’s.\n', bo.key);
    run(r.dir, 'checkout', '-q', '-b', 'third', r.base);
    writeFileSync(join(r.dir, 'third.md'), 'The third device’s.\n');
    const thirds = await commitSigned(r.git, ['third.md'], 'Add third.md', ada.key);
    const h = await startHost({ dir: r.dir });
    try {
      const ctx: GateContext = { ...p, remake: (a, b) => h.host.remakeMergeTree(a, b), mergeTrailer: mergeTrailerValue(h.host.mergeSignature) };
      h.host.gate = (x, y) => gate(h.host.git, x, y, ctx);
      const plain = (await mergeCommits(r.git, adas, side, { typeFor: (path, head) => registry.resolve(path, head), signature: h.host.mergeSignature })).commit;
      const [blob] = await r.git.writeBlobs(['# Field notes\n\nThe tide was out.\n\nBo’s line.\n']);
      const tree = await r.git.writeTree((await r.git.treeAt(plain))!, new Map([['notes.md', { mode: '100644', oid: blob! }]]));
      const merge = await r.git.writeCommit({ tree, parents: [adas, side], message: `Merge\n\nKuraa-Merge: ${mergeTrailerValue(h.host.mergeSignature)}\n`, sign: (raw) => signCommitObject(raw, bo.key) });
      // Refused as Bo's change, and the gate says the side that holds Ada's, to bring in first.
      expect(await gate(r.git, thirds, merge, ctx)).toMatchObject({ refused: [{ commit: merge, path: 'notes.md', by: 'Bo' }], beneath: [adas] });
      const onThird = await h.host.merge(thirds, merge);
      expect(run(r.dir, 'show', `${onThird.commit}:notes.md`)).toBe('# Field notes\n\nThe tide was out.');
      expect(run(r.dir, 'show', `${onThird.commit}:free.md`)).toBe('Bo’s.');
      // Ada's own device, and one at the start, take that as it is.
      for (const ours of [adas, r.base]) expect((await h.host.merge(ours, onThird.commit)).commit).toBe(onThird.commit);
    } finally {
      await h.close();
    }
  });

  it('takes a merge that kept a file as it was where both sides’ changes to it were kept out', async () => {
    const r = repo();
    const ctx: GateContext = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    // Bo changes what only Ada may, on two devices apart.
    const left = await commit(r, 'notes.md', '# Notes\n\nBo’s tide, on the laptop.\n', bo.key);
    run(r.dir, 'checkout', '-q', '-b', 'side', r.base);
    const right = await commit(r, 'notes.md', '# Notes\n\nBo’s tide, on the desktop.\n', bo.key);
    run(r.dir, 'checkout', '-q', 'main');
    const h = await startHost({ dir: r.dir });
    try {
      h.host.gate = (x, y) => gate(h.host.git, x, y, ctx);
      const merged = await h.host.merge(left, right);
      expect(run(r.dir, 'show', `${merged.commit}:notes.md`)).toBe('# Notes\n\nThe tide was out.');
      // Another device judging that merge refuses Bo's two changes, but not the merge itself.
      const remakeCtx: GateContext = { ...ctx, remake: (a, b) => h.host.remakeMergeTree(a, b), mergeTrailer: mergeTrailerValue(h.host.mergeSignature) };
      for (const c of [ctx, remakeCtx]) {
        const g = await gate(r.git, r.base, merged.commit, c);
        expect(g.refused.map((x) => x.commit)).not.toContain(merged.commit);
      }
    } finally {
      await h.close();
    }
  });

  it('keeps a refused change out of where the other side moved the file, and a device making the merge again takes it (0222)', async () => {
    const r = repo();
    const ctx: GateContext = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    // Ada moves her file (the same content under a new name); Bo, who may not change it, changes it where it was.
    renameSync(join(r.dir, 'notes.md'), join(r.dir, 'field.md'));
    const left = await commitSigned(r.git, ['notes.md', 'field.md'], 'Rename notes.md to field.md', ada.key);
    run(r.dir, 'checkout', '-q', '-f', '-b', 'side', r.base);
    const right = await commit(r, 'notes.md', '# Notes\n\nBo’s tide.\n', bo.key);
    run(r.dir, 'checkout', '-q', '-f', 'main');
    const h = await startHost({ dir: r.dir });
    try {
      h.host.gate = (x, y) => gate(h.host.git, x, y, ctx);
      const onAdas = await h.host.merge(left, right);
      expect((await h.host.merge(right, left)).commit).toBe(onAdas.commit);
      // Bo's change is in neither place: the file is where Ada moved it, as she has it.
      expect(run(r.dir, 'ls-tree', '--name-only', onAdas.commit).split('\n')).toEqual(['field.md', 'free.md']);
      expect(run(r.dir, 'show', `${onAdas.commit}:field.md`)).toBe('# Notes\n\nThe tide was out.');
      expect(run(r.dir, 'log', '-1', '--format=%B', onAdas.commit)).toContain('Kept field.md as it was: not Bo to change');
      // Another device making the merge again (plainly: Bo's change moved with the file) takes its word for field.md.
      const remakeCtx: GateContext = { ...ctx, remake: (a, b) => h.host.remakeMergeTree(a, b), mergeTrailer: mergeTrailerValue(h.host.mergeSignature) };
      expect(run(r.dir, 'show', `${await h.host.remakeMergeTree(left, right)}:field.md`)).toContain('Bo’s tide.');
      expect((await gate(r.git, r.base, onAdas.commit, remakeCtx)).refused.map((x) => x.commit)).not.toContain(onAdas.commit);
    } finally {
      await h.close();
    }
  });

  it('refuses a change kept out where a merge made otherwise carried it to where the other side moved the file (0222)', async () => {
    const r = repo();
    const server = crypto.keyPair();
    const typeFor = (p: string, h: string) => registry.resolve(p, h);
    const remake = async (a: string, b: string) => run(r.dir, 'rev-parse', `${(await mergeCommits(r.git, a, b, { typeFor })).commit}^{tree}`);
    const ctx: GateContext = { ...policy({ t: 'perm', path: 'notes.md', write: [ada.id] }), servers: new Set([hex(server)]), remake, mergeTrailer: String(MERGE_VERSION) };
    // Bo, who may not change notes.md, changes it where it was.
    run(r.dir, 'checkout', '-q', '-b', 'side', r.base);
    const bos = await commit(r, 'notes.md', '# Notes\n\nBo’s tide.\n', bo.key);
    // Ada moves it: the same content under a new name; or, as the host records a move, with a new title too.
    const moves: [string, string][] = [];
    for (const [text, message] of [['# Notes\n\nThe tide was out.\n', 'Rename notes.md to field.md'], ['# Field notes\n\nThe tide was out.\n', `Rename notes.md to field.md\n\n${movedTrailer('notes.md', 'field.md')}`]]) {
      run(r.dir, 'checkout', '-q', '-f', '-B', 'main', r.base);
      rmSync(join(r.dir, 'notes.md'));
      writeFileSync(join(r.dir, 'field.md'), text!);
      moves.push([await commitSigned(r.git, ['notes.md', 'field.md'], message!, ada.key), text!]);
    }
    for (const [adas, moved] of moves) {
      // Merged plainly (as version 7's git did, or a program of its own), Bo's change goes where Ada moved the file.
      const tree = await remake(adas, bos);
      expect(run(r.dir, 'show', `${tree}:field.md`)).toContain('Bo’s tide.');
      const kept = run(r.dir, 'rev-parse', `${adas}:field.md`);
      const elsewhere = `Merge\n\nKuraa-Merge: ${mergeTrailerValue('merge@7 git@2.39.5')}`;
      const merges = [
        // Naming this version: made again here, it is the same.
        { name: 'this version', merge: run(r.dir, 'commit-tree', tree, '-p', adas, '-p', bos, '-m', `Merge\n\nKuraa-Merge: ${MERGE_VERSION}`), from: undefined },
        // Naming another, from Ada's device: not made again, and what it holds at field.md would be her own change.
        { name: 'version 7', merge: run(r.dir, 'commit-tree', tree, '-p', bos, '-p', adas, '-m', elsewhere), from: ada.id },
        // A server's: made again here whatever it names.
        { name: 'a server’s', merge: run(r.dir, 'commit-tree', tree, '-p', adas, '-p', bos, '-m', elsewhere), from: hex(server) },
      ];
      for (const { name, merge, from } of merges) {
        // On a device that has neither side, and on Ada's: Bo's change refused where it went, the file kept as Ada has it.
        for (const ours of [r.base, adas]) {
          const g = await gate(r.git, ours, merge, { ...ctx, from });
          expect(g.refused.map((x) => [x.path, x.commit, x.by]), `${name}, from ${ours === r.base ? 'the start' : 'Ada’s'}`).toEqual([['field.md', bos, 'Bo']]);
          expect([...g.keeps]).toEqual([['field.md', kept]]);
          // The merge this device makes of it holds field.md as Ada moved it, and says why.
          const out = await mergeCommits(r.git, ours, merge, { typeFor, keeps: g.keeps, refused: g.refused });
          expect(run(r.dir, 'show', `${out.commit}:field.md`)).toBe(moved.trimEnd());
          expect(run(r.dir, 'ls-tree', '--name-only', out.commit).split('\n')).toEqual(['field.md', 'free.md']);
          expect(run(r.dir, 'log', '-1', '--format=%B', out.commit)).toContain('Kept field.md as it was: not Bo to change');
        }
      }
      // A merge that kept Bo's change out, as merging does now, has nothing refused: field.md is as Ada moved it.
      const honest = await mergeCommits(r.git, adas, bos, { typeFor, keeps: new Map([['notes.md', null]]), refused: [{ commit: bos, path: 'notes.md', by: 'Bo' }] });
      expect(run(r.dir, 'rev-parse', `${honest.commit}:field.md`)).toBe(kept);
      for (const ours of [r.base, adas]) expect((await gate(r.git, ours, honest.commit, ctx)).keeps.size).toBe(0);
    }
  });

  it('moves no one’s own files with a document whose move is refused: they stay beside it (1039, the gate’s 4)', async () => {
    const r = repo();
    const ctx: GateContext = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    const own = `notes.md.annotations/@${ada.id}.jsonld`;
    const moved = `field.md.annotations/@${ada.id}.jsonld`;
    mkdirSync(join(r.dir, 'notes.md.annotations'));
    const adas = await commit(r, own, '{"said":"Ada’s"}\n', ada.key);
    // Bo, who may not change the document, moves it, and Ada's notes beside it with it.
    renameSync(join(r.dir, 'notes.md'), join(r.dir, 'field.md'));
    renameSync(join(r.dir, 'notes.md.annotations'), join(r.dir, 'field.md.annotations'));
    const bos = await commitSigned(r.git, ['notes.md', 'field.md', own, moved], 'Rename notes.md to field.md', bo.key);
    const out = await gate(r.git, adas, bos, ctx);
    // The document stays (a copy under the new name, which he may make, comes beside it), and her notes stay with it.
    expect(out.refused.map((x) => x.path).sort()).toEqual([moved, 'notes.md', own].sort());
    // By Ada, who may, the same move is taken whole.
    run(r.dir, 'checkout', '-q', '-f', '-b', 'side', adas);
    renameSync(join(r.dir, 'notes.md'), join(r.dir, 'field.md'));
    renameSync(join(r.dir, 'notes.md.annotations'), join(r.dir, 'field.md.annotations'));
    const hers = await commitSigned(r.git, ['notes.md', 'field.md', own, moved], 'Rename notes.md to field.md', ada.key);
    expect((await gate(r.git, adas, hers, ctx)).refused).toEqual([]);
    // And by Bo where he may change the document: Ada's notes go with it, as ever (0082).
    expect((await gate(r.git, adas, bos, policy())).refused).toEqual([]);
  });

  it('judges a merge that differs from a side on someone’s own file, where there are no rules: kept as its owner made it (0975, PA-3)', async () => {
    const r = repo();
    const own = `notes.md.annotations/@${bo.id}.jsonld`;
    // No write rules: the quick path (judging nothing but own files and what no one brings in).
    const p = policy();
    // Bo changes his own file, beside notes.md.
    run(r.dir, 'checkout', '-q', '-b', 'bos', r.base);
    mkdirSync(join(r.dir, 'notes.md.annotations'));
    const bos = await commit(r, own, '{"said":"Bo’s"}\n', bo.key);
    // Ada, on the base, changes something else; then a merge with her side first that keeps her tree: Bo's file is gone.
    run(r.dir, 'checkout', '-q', '-f', '-B', 'main', r.base);
    rmSync(join(r.dir, 'notes.md.annotations'), { recursive: true, force: true });
    const adas = await commit(r, 'free.md', 'Ada’s.\n', ada.key);
    const merge = run(r.dir, 'commit-tree', `${adas}^{tree}`, '-p', adas, '-p', bos, '-m', 'Merge');
    // On Bo's device, from Ada's: Bo's change is not hers to undo.
    const g = await gate(r.git, bos, merge, { ...p, from: ada.id });
    expect(g.refused.map((x) => [x.path, x.commit])).toEqual([[own, merge]]);
    expect([...g.keeps]).toEqual([[own, run(r.dir, 'rev-parse', `${bos}:${own}`)]]);
    // A merge that holds both sides' changes undoes nothing: taken, as before.
    const both = await mergeCommits(r.git, adas, bos, { typeFor: (q, h) => registry.resolve(q, h) });
    expect((await gate(r.git, bos, both.commit, { ...p, from: ada.id })).refused).toEqual([]);
  });

  it('takes a change to .kuraa/format.json from the workspace’s admins alone, rules or none (0975, M-1)', async () => {
    const r = repo();
    mkdirSync(join(r.dir, '.kuraa'));
    // A name no Kuraa will ever know: taken, it would pause saving on every device, for good.
    const never = '{"requires":["kuraa-fields","zz-never"]}\n';
    const bos = await commit(r, '.kuraa/format.json', never, bo.key);
    for (const p of [policy(), policy({ t: 'perm', path: '', write: [ada.id, bo.id] })]) {
      // Bo, a member who may change everything else: refused, the file kept as this device has it (none).
      const g = await gate(r.git, r.base, bos, { ...p, from: bo.id });
      expect(g.refused.map((x) => [x.path, x.by])).toEqual([['.kuraa/format.json', 'Bo']]);
      expect([...g.keeps]).toEqual([['.kuraa/format.json', null]]);
    }
    // Ada, the workspace's admin: taken.
    run(r.dir, 'reset', '-q', '--hard', r.base);
    mkdirSync(join(r.dir, '.kuraa'), { recursive: true });
    const adas = await commit(r, '.kuraa/format.json', never, ada.key);
    expect((await gate(r.git, r.base, adas, { ...policy(), from: ada.id })).refused).toEqual([]);
  });

  it('takes a member’s merge of two admins’ changes to .kuraa/format.json, which holds both: the merge’s own is nothing (0975, M-1)', async () => {
    const r = repo();
    const remake = async (a: string, b: string) => run(r.dir, 'rev-parse', `${(await mergeCommits(r.git, a, b, { typeFor: (p, h) => registry.resolve(p, h) })).commit}^{tree}`);
    const ctx: GateContext = { ...policy(), servers: new Set(), remake, mergeTrailer: String(MERGE_VERSION) };
    mkdirSync(join(r.dir, '.kuraa'));
    // Ada requires one name on one device, another on another; Bo's device, holding both, merges them.
    const one = await commit(r, '.kuraa/format.json', '{"requires":["kuraa-fields"]}\n', ada.key);
    run(r.dir, 'checkout', '-q', '-f', '-B', 'main', r.base);
    mkdirSync(join(r.dir, '.kuraa'), { recursive: true });
    const other = await commit(r, '.kuraa/format.json', '{"requires":["sets:typed-columns"]}\n', ada.key);
    const merged = await mergeCommits(r.git, one, other, { typeFor: (p, h) => registry.resolve(p, h) });
    expect(run(r.dir, 'show', `${merged.commit}:.kuraa/format.json`)).toContain('sets:typed-columns');
    expect(run(r.dir, 'show', `${merged.commit}:.kuraa/format.json`)).toContain('kuraa-fields');
    const signed = run(r.dir, 'commit-tree', `${merged.commit}^{tree}`, '-p', one, '-p', other, '-m', `Merge\n\nKuraa-Merge: ${MERGE_VERSION}`);
    // From Bo's device, unsigned as a merge is: nothing of its own, so nothing refused, on a device holding either side.
    for (const ours of [r.base, one, other]) expect((await gate(r.git, ours, signed, { ...ctx, from: bo.id })).refused, ours).toEqual([]);
  });

  it('counts a commit as its signer’s only in the workspace it was made in (0975, PA-5)', async () => {
    const r = repo();
    // notes.md is Bo's alone to change; Ada, in another workspace with him too, brings in his commits from there.
    const p = policy({ t: 'perm', path: 'notes.md', write: [bo.id] });
    const heads = [...p.known].slice(-1);
    const elsewhere = 'cd'.repeat(16);
    const theirOps = ['ef'.repeat(32)];
    const bos = async (lines: string[], base = r.base) => {
      run(r.dir, 'checkout', '-q', '-f', '-B', 'main', base);
      writeFileSync(join(r.dir, 'notes.md'), `# Notes\n\nBo’s, ${lines.join(', ') || 'no lines'}.\n`);
      return commitSigned(r.git, ['notes.md'], `Change notes.md${lines.length ? `\n\n${lines.join('\n')}` : ''}`, bo.key);
    };
    // As the other workspace's operations are, once nothing waits for them (the device said it holds none, or later
    // work built on them): known, so not waited for, but not held.
    const ctx: GateContext = { ...p, known: new Set([...p.known, ...theirOps]), held: p.known, workspace: WS, from: ada.id };
    const refused = async (commit: string, ours: string | null = r.base) => (await gate(r.git, ours, commit, ctx)).refused.map((x) => [x.path, x.by]);
    // Made in the other workspace, saying so: as Ada's, who may not change notes.md.
    expect(await refused(await bos([`Kuraa-Policy: ${theirOps[0]}`, `Kuraa-Workspace: ${elsewhere}`]))).toEqual([['notes.md', 'Ada']]);
    // Saying this one and the other: the same.
    expect(await refused(await bos([`Kuraa-Workspace: ${WS}`, `Kuraa-Workspace: ${elsewhere}`]))).toEqual([['notes.md', 'Ada']]);
    // Made before commits named their workspace, naming the other's policy: the same.
    const before = await bos([`Kuraa-Policy: ${theirOps[0]}`]);
    expect(await refused(before)).toEqual([['notes.md', 'Ada']]);
    // Ada's work built on it, naming this workspace's policy (0898 waits for nothing it built on): Bo's still not his.
    run(r.dir, 'checkout', '-q', '-f', '-B', 'main', before);
    writeFileSync(join(r.dir, 'free.md'), 'Ada’s, on top.\n');
    const onTop = await commitSigned(r.git, ['free.md'], `Change free.md\n\nKuraa-Policy: ${heads.join(' ')}\nKuraa-Workspace: ${WS}`, ada.key);
    // As fetched work is: on none of this device's branches while it is judged (0935).
    run(r.dir, 'update-ref', 'refs/heads/main', r.base);
    const g = await gate(r.git, r.base, onTop, { ...ctx, known: p.known });
    expect(g.waitFor).toEqual([]);
    expect(g.refused.map((x) => [x.path, x.commit, x.by])).toEqual([['notes.md', before, 'Ada']]);
    // Made here: his, saying so; or, from before, naming this workspace's policy, or none.
    for (const lines of [[`Kuraa-Policy: ${heads.join(' ')}`, `Kuraa-Workspace: ${WS}`], [`Kuraa-Policy: ${heads.join(' ')}`], []]) {
      expect(await refused(await bos(lines)), lines.join(', ')).toEqual([]);
    }
    // Saying this workspace, and naming an operation this device waited for and gave up on (known, not held): his
    // still, whoever brings it, a server too (1039, the gate's 3).
    const gaveUp = await bos([`Kuraa-Policy: ${heads.join(' ')} ${theirOps[0]}`, `Kuraa-Workspace: ${WS}`]);
    expect(await refused(gaveUp)).toEqual([]);
    expect((await gate(r.git, r.base, gaveUp, { ...ctx, from: null })).refused).toEqual([]);
    expect((await gate(r.git, r.base, gaveUp, { ...ctx, from: bo.id })).refused).toEqual([]);
    // A history judged whole (a first one, its sender's to answer for, 0970): from before, naming operations no device
    // holds (those before a fresh start, 0712) is his, as before; saying another workspace is not.
    expect(await refused(before, null)).toEqual([]);
    expect(await refused(await bos([`Kuraa-Workspace: ${elsewhere}`]), null)).toEqual([['notes.md', 'Ada']]);
    // Not asked (no workspace given): as before, his wherever made.
    expect((await gate(r.git, r.base, await bos([`Kuraa-Workspace: ${elsewhere}`]), { ...ctx, workspace: undefined })).refused).toEqual([]);
  });

  it('counts a commit made in the workspace this one was forked from as its signer’s, and waits for no policy of there (1069)', async () => {
    const r = repo();
    const origin = 'cd'.repeat(16);
    // A fork of `origin`, by Ada: notes.md is Bo's alone to change in it, as it was there.
    const entries: PolicyEntry[] = [];
    const personOf = (k: string) => [ada, bo].find((p) => hex(p.key) === k)?.id ?? null;
    const read = () => evaluate(entries, { workspace: WS, pin: entries[0]?.id ?? null, personOf });
    const add = (op: PolicyOp) => entries.push(makeOp(WS, op, op.t === 'genesis' ? [] : read().heads, ada.key));
    add({ t: 'genesis', state: { ...firstState(ada.id), forks: [{ workspace: origin, by: ada.id, at: Date.now() }] } });
    add({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' });
    add({ t: 'perm', path: 'notes.md', write: [bo.id] });
    const p = { policy: read(), known: new Set(entries.map((e) => e.id)), personOf, nameOf: (id: string) => (id === bo.id ? 'Bo' : 'Ada') };
    const bos = (lines: string[]) => {
      run(r.dir, 'checkout', '-q', '-f', '-B', 'main', r.base);
      writeFileSync(join(r.dir, 'notes.md'), `# Notes\n\nBo’s, ${lines.join(', ')}.\n`);
      return commitSigned(r.git, ['notes.md'], `Change notes.md\n\n${lines.join('\n')}`, bo.key);
    };
    // Written there just before the fork and brought by Ada: his, and the operation it names is not asked for here.
    const there = await bos([`Kuraa-Policy: ${'ef'.repeat(32)}`, `Kuraa-Workspace: ${origin}`]);
    run(r.dir, 'update-ref', 'refs/heads/main', r.base);
    const g = await gate(r.git, r.base, there, { ...p, servers: new Set(), held: p.known, workspace: WS, from: ada.id });
    expect(g.waitFor).toEqual([]);
    expect(g.refused).toEqual([]);
    // One made in any other workspace is still the one's who brings it.
    const other = await bos([`Kuraa-Workspace: ${'ef'.repeat(16)}`]);
    run(r.dir, 'update-ref', 'refs/heads/main', r.base);
    expect((await gate(r.git, r.base, other, { ...p, servers: new Set(), held: p.known, workspace: WS, from: ada.id })).refused.map((x) => [x.path, x.by])).toEqual([['notes.md', 'Ada']]);
  });
});

// 1000 R1: what the host asks before it commits is what the gate will ask of the commit.
describe('may this person change this path, asked here (1000 R1)', () => {
  it('is the gate’s own mayChange where a policy counts, with the space and what lies beside; anything where none does', () => {
    const p = policy({ t: 'perm', path: 'notes.md', write: [ada.id] }, { t: 'perm', path: 'chapters/', write: [ada.id] }).policy;
    const own = (who: { id: string }) => `notes.md.annotations/@${who.id}.jsonld`;
    // [who, path, space, beside, may]
    const cases: [string | null, string, string | null, boolean | undefined, boolean][] = [
      [ada.id, 'notes.md', null, undefined, true],
      [bo.id, 'notes.md', null, undefined, false],
      [bo.id, 'free.md', null, undefined, true],
      [bo.id, 'chapters/one.md', null, undefined, false],
      [bo.id, 'chapters/', null, undefined, false],
      [bo.id, '', null, undefined, true],
      [null, 'notes.md', null, undefined, false],
      // The format file, its admins' alone (0975).
      [bo.id, '.kuraa/format.json', null, undefined, false],
      [ada.id, '.kuraa/format.json', null, undefined, true],
      // A person's own file beside a document that is there: theirs alone, whatever the rules say (0082).
      [bo.id, own(bo), null, true, true],
      [ada.id, own(bo), null, true, false],
      // Beside no document: judged by the rules, as any other file.
      [ada.id, own(bo), null, false, true],
    ];
    for (const [who, path, space, beside, may] of cases) {
      expect(mayChangeHere(p, who, path, space, beside), `${who === bo.id ? 'Bo' : who ? 'Ada' : 'no one'}, ${path}`).toBe(may);
      expect(mayChangeHere(p, who, path, space, beside)).toBe(mayChange(p, who, path, space, beside));
    }
    // No policy (a workspace not shared): anyone, anything.
    const none = evaluate([], { workspace: WS, pin: null, personOf: () => null });
    expect(none.founded).toBe(false);
    for (const [who, path, space, beside] of cases) expect(mayChangeHere(none, who, path, space, beside)).toBe(true);
  });

  it('agrees with the gate on a commit made as it allows and one it refuses', async () => {
    const r = repo();
    const p = policy({ t: 'perm', path: 'notes.md', write: [ada.id] });
    for (const [path, may] of [['notes.md', false], ['free.md', true]] as const) {
      run(r.dir, 'reset', '-q', '--hard', r.base);
      expect(mayChangeHere(p.policy, bo.id, path)).toBe(may);
      const bos = await commit(r, path, 'Bo’s.\n', bo.key);
      const g = await gate(r.git, r.base, bos, { ...p, from: bo.id });
      expect(g.refused.map((x) => x.path)).toEqual(may ? [] : [path]);
    }
  });
});
