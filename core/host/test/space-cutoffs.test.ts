// Cutoffs for spaces the remover cannot read (0959; 0066's open item): Ada, the owner, takes Cy out; Bo, Cy and Dee
// read the space S, and Ada's device holds nothing of it; Eve does not read it. Ada's removal leaves S to its readers,
// Bo says its cutoff, and the gate counts Cy's work there up to it: none of it is refused before, and a new reader
// brings S whole.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { commitSigned, signCommitObject } from '../src/signing.js';
import { gate, type GateContext } from '../src/peers/gate.js';
import { commitUnder, withCutoff } from '../src/peers/cuts.js';
import { entrySigned, firstState, makeOp, policyMessage, readOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { cutoffHere, cutoffsToSay, openSpaces } from '../src/peers/spaceCutoffs.js';
import { evaluate, newSpace } from './policyOf.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { NotBrought, WaitingForPolicy } from '../src/merging.js';
import { startHost } from './kuraa-host.js';

const WS = 'ab'.repeat(16);
const person = (name: string) => ({ name, key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex') });
const [ada, bo, cy, dee, eve] = [person('Ada'), person('Bo'), person('Cy'), person('Dee'), person('Eve')];
const people = [ada, bo, cy, dee, eve];
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const personOf = (k: string) => people.find((p) => hex(p.key) === k)?.id ?? null;
const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? null;
const S = newSpace(WS, bo.id, [bo.id, cy.id, dee.id]);
const T = newSpace(WS, bo.id, [bo.id], '7a'.repeat(16));

/** A workspace's policy as its operations make it, each by whom it says. */
function history() {
  const entries: PolicyEntry[] = [];
  const ctx = () => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf });
  const policy = () => evaluate(entries, ctx());
  const add = (op: PolicyOp, by: typeof ada) => {
    const e = makeOp(WS, op, op.t === 'genesis' ? [] : policy().heads, by.key);
    entries.push(e);
    return e.id;
  };
  add({ t: 'genesis', state: firstState(ada.id) }, ada);
  for (const p of [bo, cy, dee, eve]) add({ t: 'grant', group: 'workspace', who: p.id, role: 'member' }, ada);
  add(S, bo);
  add(T, bo);
  return { add, policy, known: () => new Set(entries.map((e) => e.id)) };
}

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const run = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

/**
 * A repository with the workspace's own history (Ada's device holds only it) and S's, a history of its own: Bo's first
 * plans, Cy's change before the removal (`before`), and after it Cy's again (`after`, dated before it: backdated) and,
 * beside it, Bo's on top of `before` (`bos`).
 */
async function histories() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-space-cutoffs-'));
  dirs.push(dir);
  run(dir, 'init', '-q', '-b', 'main');
  run(dir, 'config', 'user.name', 'Test');
  run(dir, 'config', 'user.email', 'test@example.org');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  run(dir, 'add', '-A');
  run(dir, 'commit', '-q', '-m', 'Base');
  const base = run(dir, 'rev-parse', 'HEAD');
  const git = repositoryAt(dir);
  const commit = async (text: string, key: { publicKey: Buffer; secretKey: Buffer }) => {
    writeFileSync(join(dir, 'plans.md'), text);
    return commitSigned(git, ['plans.md'], 'Plans', key);
  };
  run(dir, 'checkout', '-q', '--orphan', 'space');
  run(dir, 'rm', '-rfq', '--cached', '.');
  const first = await commit('# Plans\n', bo.key);
  const before = await commit('# Plans\n\nCy’s, before.\n', cy.key);
  // Dated 2001, long before the removal.
  writeFileSync(join(dir, 'plans.md'), '# Plans\n\nCy’s, after, dated long before.\n');
  const head = await git.head();
  const after = (await git.commitFiles({
    base: head, changes: [{ path: 'plans.md' }], message: 'Plans\n', sign: (raw) => signCommitObject(raw, cy.key), ref: 'HEAD', expect: head, always: true,
    author: { name: 'Cy', email: 'cy@example.org', time: 978_307_200, zone: '+0000' },
  }))!.commit;
  run(dir, 'reset', '-q', '--hard', before);
  const bos = await commit('# Plans\n\nCy’s, before.\n\nBo’s, after.\n', bo.key);
  run(dir, 'checkout', '-q', '-f', 'main');
  return { dir, git, base, first, before, after, bos };
}

describe('a removal that leaves a space to its readers (0959)', () => {
  it('says which, waits for a reader’s cutoff, and counts every reader’s together', () => {
    const h = history();
    const removal = h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: ['aa'.repeat(20)], open: [S.id] }, ada);
    let p = h.policy();
    expect(p.applied).toContain(removal);
    expect(p.out.people.get(cy.id)).toMatchObject({ commits: ['aa'.repeat(20)], waiting: [S.id] });
    expect(p.cutoffsOwed).toEqual([{ of: removal, space: S.id }]);
    // Who says what: Bo reads S and holds it; Eve does not read it; Cy is out; Dee holds none of it.
    const held = new Map([[S.id, ['bb'.repeat(20)]], [T.id, ['cc'.repeat(20)]]]);
    expect(cutoffsToSay(p, bo.id, held)).toEqual([{ of: removal, space: S.id, heads: ['bb'.repeat(20)] }]);
    expect(cutoffsToSay(p, eve.id, held)).toEqual([]);
    expect(cutoffsToSay(p, cy.id, held)).toEqual([]);
    expect(cutoffsToSay(p, dee.id, new Map())).toEqual([]);
    // Refused: by someone who does not read S; for a space the removal did not leave open; for no removal; by Cy.
    const refused = (op: PolicyOp, by: typeof ada) => {
      const id = h.add(op, by);
      return h.policy().clashes.find((c) => c.lost === id)?.refused;
    };
    expect(refused({ t: 'cutoff', of: removal, space: S.id, heads: ['dd'.repeat(20)] }, eve)).toBe('notTheirs');
    expect(refused({ t: 'cutoff', of: removal, space: T.id, heads: ['dd'.repeat(20)] }, bo)).toBe('other');
    expect(refused({ t: 'cutoff', of: 'ee'.repeat(32), space: S.id, heads: ['dd'.repeat(20)] }, bo)).toBe('other');
    expect(refused({ t: 'cutoff', of: removal, space: S.id, heads: ['dd'.repeat(20)] }, cy)).toBe('notIn');
    expect(h.policy().out.people.get(cy.id)!.waiting).toEqual([S.id]);
    // Bo's counts: S no longer waits; Dee's, made at the same time, counts with it.
    h.add({ t: 'cutoff', of: removal, space: S.id, heads: ['bb'.repeat(20)] }, bo);
    h.add({ t: 'cutoff', of: removal, space: S.id, heads: ['ff'.repeat(20)] }, dee);
    p = h.policy();
    const cut = p.out.people.get(cy.id)!;
    expect(cut.waiting).toBeUndefined();
    expect(cut.spaces?.get(S.id)).toEqual(['bb'.repeat(20), 'ff'.repeat(20)]);
    expect(cut.commits).toEqual(['aa'.repeat(20)]);
    expect(p.cutoffsOwed).toEqual([]);
    expect(cutoffsToSay(p, bo.id, held)).toEqual([]);
  });

  it('is said by the remover for the spaces the person reads that it holds nothing of; one from before leaves none', () => {
    const h = history();
    const p = h.policy();
    expect(openSpaces(p, cy.id, new Map())).toEqual([S.id]);
    expect(openSpaces(p, bo.id, new Map())).toEqual([S.id, T.id].sort());
    expect(openSpaces(p, cy.id, new Map([[S.id, ['bb'.repeat(20)]]]))).toEqual([]);
    expect(openSpaces(p, null, new Map())).toEqual([]);
    h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: ['aa'.repeat(20)] }, ada);
    expect(h.policy().out.people.get(cy.id)).toMatchObject({ commits: ['aa'.repeat(20)] });
    expect(h.policy().out.people.get(cy.id)!.waiting).toBeUndefined();
    expect(h.policy().cutoffsOwed).toEqual([]);
  });

  it('travels in its shape: `open` sorted and some, a cutoff with heads', () => {
    expect(readOp({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [], open: [S.id] })).not.toBeNull();
    expect(readOp({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [], open: [] })).toBeNull();
    expect(readOp({ t: 'drop', key: hex(cy.key), cutoff: [], open: [T.id, S.id].sort().reverse() })).toBeNull();
    expect(readOp({ t: 'cutoff', of: 'ee'.repeat(32), space: S.id, heads: ['bb'.repeat(20)] })).not.toBeNull();
    expect(readOp({ t: 'cutoff', of: 'ee'.repeat(32), space: S.id, heads: [] })).toBeNull();
  });

  it('keeps a dropped key’s work in a space it left open waiting, then counted by its readers’ cutoff', async () => {
    const r = await histories();
    const h = history();
    const removal = h.add({ t: 'drop', key: hex(cy.key), cutoff: [r.base], open: [S.id] }, ada);
    const cut = h.policy().out.keys.get(hex(cy.key))!;
    expect(cut.waiting).toEqual([S.id]);
    expect(await commitUnder(r.git, r.before, cut, S.id)).toBe('waits');
    expect(await commitUnder(r.git, r.before, cut, null)).toBe('cut');
    h.add({ t: 'cutoff', of: removal, space: S.id, heads: [r.before] }, bo);
    const said = h.policy().out.keys.get(hex(cy.key))!;
    expect(await commitUnder(r.git, r.before, said, S.id)).toBe('counts');
    expect(await commitUnder(r.git, r.after, said, S.id)).toBe('cut');
  });
});

describe('the gate, in a space the remover cannot read (0959)', () => {
  const ctxOf = (h: ReturnType<typeof history>, o: Partial<GateContext> = {}): GateContext => ({ policy: h.policy(), known: h.known(), personOf, nameOf, space: S.id, ...o });

  it('refused, before, all Cy did there, so a new reader could not bring the space at all', async () => {
    const r = await histories();
    const h = history();
    // As a removal was made before 0959: Ada's cutoff, her own history's tips, says all of S.
    h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [r.base] }, ada);
    // Dee brings S for the first time as Cy's device left it (space-moves.ts, bringSpace: any refusal, and it is not
    // brought), Cy's the last change to plans.md.
    const g = await gate(r.git, null, r.before, ctxOf(h));
    expect(g.refused).toEqual([{ commit: r.before, path: 'plans.md', by: 'Cy' }]);
    // Where Bo changed it after, his change takes Cy's up: brought.
    expect((await gate(r.git, null, r.bos, ctxOf(h))).refused).toEqual([]);
  });

  it('waits for a reader’s cutoff; then counts what Cy did before it, refuses what after, however dated, and a new reader brings it whole', async () => {
    const r = await histories();
    const h = history();
    const removal = h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [r.base], open: [S.id] }, ada);
    // No reader has said yet: Bo's fetch of Cy's later work, and Dee's first bring, wait, while they may.
    const waiting = { waitForCutoff: () => true };
    expect((await gate(r.git, r.first, r.after, ctxOf(h, waiting))).waitFor).toEqual([`cutoff:${cy.id}/${S.id}`]);
    expect((await gate(r.git, null, r.bos, ctxOf(h, waiting))).waitFor).toEqual([`cutoff:${cy.id}/${S.id}`]);
    // Waited long enough: refused, as before.
    expect((await gate(r.git, null, r.before, ctxOf(h, { waitForCutoff: () => false }))).refused.map((x) => x.commit)).toEqual([r.before]);
    // Bo's device holds S at `before` as it takes the removal in, and says so.
    h.add({ t: 'cutoff', of: removal, space: S.id, heads: [r.before] }, bo);
    // Bo's later fetch: Cy's later work refused, dated before the removal or not.
    expect(run(r.dir, 'show', '-s', '--format=%ad', '--date=format:%Y', r.after)).toBe('2001');
    const later = await gate(r.git, r.before, r.after, ctxOf(h, waiting));
    expect(later.waitFor).toEqual([]);
    expect(later.refused).toEqual([{ commit: r.after, path: 'plans.md', by: 'Cy' }]);
    // Bo's from a device that had not taken Cy's earlier work in: kept.
    expect(await gate(r.git, r.first, r.before, ctxOf(h, waiting))).toMatchObject({ refused: [], waitFor: [] });
    // Dee, new, brings S whole: as Bo holds it, and as Cy's device left it before the removal.
    expect(await gate(r.git, null, r.bos, ctxOf(h, waiting))).toMatchObject({ refused: [], waitFor: [] });
    expect(await gate(r.git, null, r.before, ctxOf(h, waiting))).toMatchObject({ refused: [], waitFor: [] });
    // The workspace's own history is not S: a cutoff of S counts nowhere else.
    expect(await commitUnder(r.git, r.before, h.policy().out.people.get(cy.id)!, null)).toBe('cut');
  });
});

describe('a new reader bringing the space (space-moves.ts, bringSpace; 0959)', () => {
  it('could not bring it at all where Cy made the last change; waits for a reader’s cutoff now, and then brings it whole', async () => {
    const r = await histories();
    const running = await startHost({ dir: r.dir });
    try {
      let h = history();
      running.host.gate = (x, y, space) => gate(running.host.git, x, y, { policy: h.policy(), known: h.known(), personOf, nameOf, space: space ?? null, waitForCutoff: () => true });
      // Not the branch checked out: only judged, and its ref set.
      const bring = () => running.host.serial((turn) => running.host.bringSpace(turn, S.id, 'drafts', r.before));
      // As a removal was made before: not brought.
      h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [r.base] }, ada);
      await expect(bring()).rejects.toThrow(NotBrought);
      // Now: waits for a reader of S to say its cutoff, then brought.
      h = history();
      const removal = h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [r.base], open: [S.id] }, ada);
      await expect(bring()).rejects.toThrow(WaitingForPolicy);
      h.add({ t: 'cutoff', of: removal, space: S.id, heads: [r.before] }, bo);
      await bring();
      expect(run(r.dir, 'rev-parse', `refs/spaces/${S.id}/heads/drafts`)).toBe(r.before);
    } finally {
      await running.close();
    }
  });
});

describe('a removal by someone who holds spaces another device does not (1000 A1, protocol 34)', () => {
  /**
   * Eve's device: the workspace's history, with Cy's change before the removal and one after; and S, with Cy's before and
   * after (Eve's stands for any device: which spaces it reads is no matter to the gate). Ada's: the workspace's as she
   * takes Cy out (`tip`), S up to Cy's before, and T, which no one else here holds (`plans`).
   */
  async function devices() {
    const r = await histories();
    const write = async (dir: string, path: string, text: string, key: { publicKey: Buffer; secretKey: Buffer }) => {
      writeFileSync(join(dir, path), text);
      return commitSigned(repositoryAt(dir), [path], path, key);
    };
    const before = await write(r.dir, 'notes.md', '# Notes\n\nCy’s, before.\n', cy.key);
    const tip = await write(r.dir, 'more.md', 'Ada’s, as she takes Cy out.\n', ada.key);
    const adas = mkdtempSync(join(tmpdir(), 'kuraa-space-cutoffs-ada-'));
    dirs.push(adas);
    run(adas, 'clone', '-q', '-b', 'main', r.dir, '.');
    run(adas, 'config', 'user.name', 'Test');
    run(adas, 'config', 'user.email', 'test@example.org');
    run(adas, 'fetch', '-q', r.dir, `${r.before}:refs/spaces/${S.id}/heads/main`);
    run(adas, 'checkout', '-q', '--orphan', 'space');
    run(adas, 'rm', '-rfq', '--cached', '.');
    const plans = await write(adas, 'private.md', 'Bo’s and Ada’s.\n', bo.key);
    run(adas, 'update-ref', `refs/spaces/${T.id}/heads/main`, plans);
    run(adas, 'checkout', '-q', '-f', 'main');
    run(adas, 'branch', '-q', '-D', 'space');
    const after = await write(r.dir, 'notes.md', '# Notes\n\nCy’s, after.\n', cy.key);
    expect(await r.git.has(plans)).toBe(false);
    return { ...r, adas: repositoryAt(adas), inS: { before: r.before, after: r.after }, before, tip, after, plans };
  }
  const judged = (h: ReturnType<typeof history>, space: string | null): GateContext => ({ policy: h.policy(), known: h.known(), personOf, nameOf, space, waitForCommit: () => true, waitForCutoff: () => true });

  it('judges the workspace’s own history by its own commits alone: a tip of a space this device does not read is never waited for', async () => {
    const d = await devices();
    const h = history();
    h.add({ t: 'revoke', group: 'workspace', who: cy.id, ...(await cutoffHere(d.adas, h.policy(), cy.id)) }, ada);
    // Everything of the workspace's own that Ada had is here: Cy's later change is refused at once, not after an hour.
    expect(await gate(d.git, d.tip, d.after, judged(h, null))).toMatchObject({ waitFor: [], refused: [{ commit: d.after, path: 'notes.md', by: 'Cy' }] });
    expect(await gate(d.git, d.base, d.tip, judged(h, null))).toMatchObject({ waitFor: [], refused: [] });
  });

  it('waits still for a commit of the workspace’s own that is not here, and judges a space by the spaces’ commits, not the workspace’s', async () => {
    const d = await devices();
    const { cutoff, inSpaces } = await cutoffHere(d.adas, history().policy(), cy.id);
    expect(cutoff).toEqual([d.tip]);
    expect(inSpaces).toEqual([d.inS.before, d.plans].sort());
    // A commit of the workspace's own Ada had, not here: Cy's change may be in its history.
    const absent = 'ee'.repeat(20);
    let h = history();
    h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [absent], inSpaces: [d.inS.before] }, ada);
    expect((await gate(d.git, d.tip, d.after, judged(h, null))).waitFor).toEqual([`commit:${absent}`]);
    // S's own are all here: what Cy did there after is refused at once, what they did before counts.
    expect(await gate(d.git, d.inS.before, d.inS.after, judged(h, S.id))).toMatchObject({ waitFor: [], refused: [{ commit: d.inS.after, by: 'Cy' }] });
    expect(await gate(d.git, d.first, d.inS.before, judged(h, S.id))).toMatchObject({ waitFor: [], refused: [] });
    // And a commit named among the spaces' counts nowhere in the workspace's own, nor the other way.
    h = history();
    h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [d.inS.before], inSpaces: [d.before] }, ada);
    const cut = h.policy().out.people.get(cy.id)!;
    expect(await commitUnder(d.git, d.before, cut, null)).toBe('cut');
    expect(await commitUnder(d.git, d.inS.before, cut, S.id)).toBe('cut');
    // Which space a tip is of is not said: in S, one of T's not here is waited for, as before.
    h = history();
    h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [d.tip], inSpaces: [d.inS.before, d.plans].sort() }, ada);
    expect((await gate(d.git, d.inS.before, d.inS.after, judged(h, S.id))).waitFor).toEqual([`commit:${d.plans}`]);
  });

  it('reads one made before, its commits in one list, as it did: of the workspace’s own history and the spaces’ alike', async () => {
    const d = await devices();
    const h = history();
    const before: PolicyOp = { t: 'revoke', group: 'workspace', who: cy.id, cutoff: [d.tip, d.inS.before, d.plans].sort() };
    h.add(before, ada);
    const cut = h.policy().out.people.get(cy.id)!;
    expect(cut).toEqual({ person: cy.id, commits: before.cutoff, ops: null, why: 'takenOut' });
    expect((await gate(d.git, d.tip, d.after, judged(h, null))).waitFor).toEqual([`commit:${d.plans}`]);
    expect((await gate(d.git, d.inS.before, d.inS.after, judged(h, S.id))).waitFor).toEqual([`commit:${d.plans}`]);
    expect(await commitUnder(d.git, d.before, cut, null)).toBe('counts');
    expect(await commitUnder(d.git, d.inS.before, cut, S.id)).toBe('counts');
    // Signed as it was: with no word of the spaces', which one made now always says, held or not.
    expect(makeOp(WS, before, ['ab'.repeat(32)], ada.key).id).not.toBe(makeOp(WS, { ...before, inSpaces: [] }, ['ab'.repeat(32)], ada.key).id);
    expect(policyMessage(WS, before, ['ab'.repeat(32)], hex(ada.key)).toString()).toBe(['kuraa-policy', WS, 'revoke', 'workspace', cy.id, before.cutoff!.join(','), 'ab'.repeat(32), hex(ada.key)].join('\0'));
  });

  it('counts with every other cutoff of the same person or key, one made before among them', () => {
    const [a, b, c, e] = ['aa', 'bb', 'cc', 'ee'].map((x) => x.repeat(20)) as [string, string, string, string];
    // Said in one list, then apart; and the other way.
    expect(withCutoff(withCutoff(undefined, [a]), [b], [c])).toEqual({ commits: [a, b], inSpaces: [a, c] });
    expect(withCutoff(withCutoff(undefined, [b], [c]), [a])).toEqual({ commits: [a, b], inSpaces: [a, c] });
    expect(withCutoff(withCutoff(undefined, [a], []), [b], [e])).toEqual({ commits: [a, b], inSpaces: [e] });
    expect(withCutoff(withCutoff(undefined, [a]), [b])).toEqual({ commits: [a, b] });
    // Out, back, and out again: both removals' together, each history's apart.
    const h = history();
    h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [a], inSpaces: [c] }, ada);
    h.add({ t: 'grant', group: 'workspace', who: cy.id, role: 'member' }, ada);
    h.add({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [b], inSpaces: [e] }, ada);
    expect(h.policy().out.people.get(cy.id)).toMatchObject({ commits: [a, b], inSpaces: [c, e] });
    // A key blocked, likewise.
    h.add({ t: 'drop', key: hex(bo.key), cutoff: [a], inSpaces: [c] }, ada);
    expect(h.policy().out.keys.get(hex(bo.key))).toMatchObject({ commits: [a], inSpaces: [c] });
  });

  it('travels in its shape: the spaces’ sorted, said only beside a cutoff', () => {
    const [a, b] = ['aa'.repeat(20), 'bb'.repeat(20)];
    expect(readOp({ t: 'revoke', group: 'workspace', who: cy.id, cutoff: [], inSpaces: [] })).not.toBeNull();
    expect(readOp({ t: 'drop', key: hex(cy.key), cutoff: [a], inSpaces: [a, b] })).not.toBeNull();
    expect(readOp({ t: 'revoke', group: 'workspace', who: cy.id, inSpaces: [a] })).toBeNull();
    expect(readOp({ t: 'drop', key: hex(cy.key), cutoff: [], inSpaces: [b, a] })).toBeNull();
    // Part of what is signed: taken away, or added to one from before, it is not the operation its maker signed.
    const made = makeOp(WS, { t: 'revoke', group: 'workspace', who: cy.id, cutoff: [a], inSpaces: [b] }, ['ab'.repeat(32)], ada.key);
    expect(entrySigned(WS, made)).toBe(true);
    expect(entrySigned(WS, { ...made, op: { t: 'revoke', group: 'workspace', who: cy.id, cutoff: [a] } })).toBe(false);
    const before = makeOp(WS, { t: 'revoke', group: 'workspace', who: cy.id, cutoff: [a] }, ['ab'.repeat(32)], ada.key);
    expect(entrySigned(WS, { ...before, op: { t: 'revoke', group: 'workspace', who: cy.id, cutoff: [a], inSpaces: [] } })).toBe(false);
  });
});
