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
import { commitUnder } from '../src/peers/cuts.js';
import { firstState, makeOp, readOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { cutoffsToSay, openSpaces } from '../src/peers/spaceCutoffs.js';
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
  const tmp = join(dir, '.git', 'tmp');
  const commit = async (text: string, key: { publicKey: Buffer; secretKey: Buffer }) => {
    writeFileSync(join(dir, 'plans.md'), text);
    return commitSigned(git, ['plans.md'], 'Plans', key, tmp);
  };
  run(dir, 'checkout', '-q', '--orphan', 'space');
  run(dir, 'rm', '-rfq', '--cached', '.');
  const first = await commit('# Plans\n', bo.key);
  const before = await commit('# Plans\n\nCy’s, before.\n', cy.key);
  // Dated 2001, long before the removal.
  writeFileSync(join(dir, 'plans.md'), '# Plans\n\nCy’s, after, dated long before.\n');
  const head = await git.head();
  const after = (await git.commitFiles({
    base: head, changes: [{ path: 'plans.md' }], message: 'Plans\n', sign: (raw) => signCommitObject(raw, cy.key), ref: 'HEAD', expect: head, always: true, tmpDir: tmp,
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
