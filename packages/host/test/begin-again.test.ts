// A workspace never started (0712, step 5): pinned to a genesis with no start after it, it is judged no more and waits
// for its owner. The owner, as its genesis names them, begins it again from nothing: its genesis and a start after it, they
// its one admin, a new secret; nothing of who else was in it, nor permissions or spaces, carried over. Anyone else is
// told it waits, and changes nothing in it; or founds it again (0688), from nothing too.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { identityId, incept, type KeyEvent } from '../src/peers/kel.js';
import { makeOp, type PolicyOp } from '../src/peers/policyOps.js';
import { WAITING } from '../src/peers/policyMaking.js';
import { mayFoundAgain } from '../src/peers/foundAgain.js';
import { signRecord } from '../src/peers/records.js';
import { repositoryAt } from '../src/repositoryAt.js';

type Key = ReturnType<typeof crypto.keyPair>;
const BOX = 'cd'.repeat(32);
const relay = crypto.keyPair();

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function person(name: string) {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { name, ...key, id: identityId(icp), events: [icp] as KeyEvent[] };
}

/**
 * A device of `me`'s with a copy of a workspace Ada founded before 0712 and never started: her genesis, under it Bo
 * made an admin, a permission and a space, judged by the old rules alone. Pinned to the genesis, as such a device is.
 */
async function notStarted(me: 'ada' | 'bo') {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-begin-again-'));
  dirs.push(dir);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
  const ws = await id.found();
  const ada = person('Ada');
  const bo = person('Bo');
  const [adaKey, boKey] = [crypto.keyPair(), crypto.keyPair()];
  const mine = me === 'ada' ? { p: ada, key: adaKey } : { p: bo, key: boKey };
  await id.signsWith(mine.key);
  // Both their devices stated (0702), as they are on every device by now.
  await id.vouch(ada, adaKey, { box: BOX });
  await id.vouch(bo, boKey, { box: BOX });
  const genesis = makeOp(ws.id, { t: 'genesis', admins: [ada.id], legacy: false }, [], adaKey);
  const ops = [genesis];
  const add = (op: PolicyOp, key: Key) => ops.push(makeOp(ws.id, op, [ops[ops.length - 1]!.id], key));
  add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, adaKey);
  add({ t: 'perm', path: 'chapters/', write: [bo.id] }, adaKey);
  add({ t: 'space', id: 'ee'.repeat(16), audience: [ada.id, bo.id].sort() }, boKey);
  await id.takeRecords(ops.map((e) => signRecord({ kind: 'policy', workspace: ws.id, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, relay)));
  await id.setPin(genesis.id);
  return { id, ws, ada, bo, adaKey, boKey, genesis, me: mine };
}

describe('a workspace never started (0712, step 5)', () => {
  it('waits for its owner: nothing under its genesis judged, its owner its one admin', async () => {
    const { id, ada, bo } = await notStarted('bo');
    const p = await id.policy();
    expect(p.waiting).toBe(true);
    expect(p.owner).toBe(ada.id);
    expect(p.role(ada.id)).toBe('admin');
    expect(p.role(bo.id)).toBeNull();
    expect(p.perms.size).toBe(0);
    expect(p.spaces.size).toBe(0);
  });

  it('is begun again from nothing by its owner: a start of its own, a new secret, no one else in it', async () => {
    const { id, ws, ada, bo, adaKey, boKey } = await notStarted('ada');
    expect(await id.mayBeginAgain(ada.id, adaKey)).toBe(true);
    expect(await id.mayFoundAlone(ada.id, adaKey)).toBe(true);
    // Not as anyone else, nor with a key not theirs.
    expect(await id.mayBeginAgain(bo.id, boKey)).toBe(false);
    expect(await id.mayBeginAgain(ada.id, boKey)).toBe(false);
    // Nor founded again by its owner: they begin it again instead.
    expect(mayFoundAgain(await id.policy(), ada.id)).toMatch(/begin it again/);
    const fresh = await id.foundAgain(ada.id, adaKey, null);
    const now = (await id.workspace())!;
    expect(now.id).toBe(ws.id);
    expect(now.secret).not.toBe(ws.secret);
    const p = await id.policy();
    expect(p.waiting).toBe(false);
    expect(p.owner).toBe(ada.id);
    expect([...p.groups.get('workspace')!]).toEqual([[ada.id, 'admin']]);
    expect(p.perms.size).toBe(0);
    expect(p.spaces.size).toBe(0);
    // Pinned to its start, which goes on from its genesis made again.
    const pin = await id.pin();
    const start = (await id.records()).find((r) => r.kind === 'policy' && r.subject === pin);
    expect(start?.op).toMatchObject({ t: 'start', from: fresh });
    // Once only; and its owner's word counts in it now.
    expect(await id.mayFoundAlone(ada.id, adaKey)).toBe(false);
    await id.makePolicy({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' }, adaKey);
    expect((await id.policy()).role(bo.id)).toBe('member');
  });

  it('tells anyone else it waits: they change nothing in it, make no link, and may found it again from nothing (0688)', async () => {
    const { id, ada, bo, boKey } = await notStarted('bo');
    expect(await id.mayBeginAgain(bo.id, boKey)).toBe(false);
    expect(await id.mayFoundAlone(bo.id, boKey)).toBe(false);
    await expect(id.foundAgain(bo.id, boKey, null)).rejects.toThrow();
    await expect(id.makePolicy({ t: 'grant', group: 'workspace', who: identityId(incept(crypto.keyPair(), crypto.keyPair())), role: 'member' }, boKey)).rejects.toThrow(WAITING);
    await expect(id.createLink(1, false, { relays: [], tcp: [] }, { key: boKey })).rejects.toThrow(WAITING);
    expect(mayFoundAgain(await id.policy(), bo.id)).toBeNull();
    await id.foundAgain(bo.id, boKey, ada.id);
    const p = await id.policy();
    expect(p.waiting).toBe(false);
    expect(p.owner).toBe(bo.id);
    expect([...p.groups.get('workspace')!]).toEqual([[bo.id, 'admin']]);
    expect(p.perms.size).toBe(0);
    expect(p.spaces.size).toBe(0);
  });

  // 0750: your settings, waiting, their one person you: started in place, the same genesis and secret, so every device
  // of yours that has them follows the start from the records, and none has to be let in again.
  it('is started late in place by its owner: the same genesis and secret, after all on record, once', async () => {
    const { id, ws, ada, bo, adaKey, boKey, genesis } = await notStarted('ada');
    // Not by anyone else, nor with a key not theirs.
    expect(await id.startLate(bo.id, boKey)).toBeNull();
    expect(await id.startLate(ada.id, boKey)).toBeNull();
    const made = await id.startLate(ada.id, adaKey);
    expect(made).toBeTruthy();
    // Followed here as it would be anywhere: where the policy begins, as the records say (0746).
    expect(await id.pin()).toBe(made);
    expect(await id.followStart(() => undefined)).toBe(true);
    const now = (await id.workspace())!;
    expect(now.secret).toBe(ws.secret);
    const records = await id.records();
    const start = records.find((r) => r.kind === 'policy' && r.subject === made);
    expect(start?.op).toMatchObject({ t: 'start', from: genesis.id, state: { owner: ada.id, groups: [['workspace', [[ada.id, 'admin']]]] } });
    // After the last of the old operations (Bo's space), so none of them is judged after it.
    const last = records.filter((r) => r.kind === 'policy' && r.op?.t === 'space')[0]!;
    expect(start?.parents).toEqual([last.subject]);
    const p = await id.policy();
    expect(p.waiting).toBe(false);
    expect(p.role(ada.id)).toBe('admin');
    expect(p.perms.size).toBe(0);
    // Once: started, nothing to start again.
    expect(await id.startLate(ada.id, adaKey)).toBeNull();
  });

  it('a start by its owner on record is followed, not begun apart from', async () => {
    const { id, ada, adaKey, genesis, ws } = await notStarted('bo');
    // Ada's device, of the release that brought starts, started it: this device follows (Identity.followStart).
    const start = makeOp(ws.id, { t: 'start', from: genesis.id, state: { owner: ada.id, groups: [['workspace', [[ada.id, 'admin']]]], perms: [], spaces: [], servers: [], dropped: [], cutoffs: [], takenOut: [], publications: [], unpublished: [] } }, [genesis.id], adaKey);
    await id.takeRecords([signRecord({ kind: 'policy', workspace: ws.id, subject: start.id, op: start.op, parents: start.parents, signer: start.signer, proof: start.proof }, relay)]);
    expect(await id.mayBeginAgain(ada.id, adaKey)).toBe(false);
    // 0746: begun from at once, as the records say, before followStart is asked (it says only that it moved).
    expect(await id.pin()).toBe(start.id);
    expect(await id.followStart(() => undefined)).toBe(true);
    expect(await id.pin()).toBe(start.id);
    expect((await id.policy()).waiting).toBe(false);
    // Followed, it stays: looked at again, nothing moves.
    expect(await id.followStart(() => undefined)).toBe(false);
    expect(await id.pin()).toBe(start.id);
  });

  // 0737: 0712's first steps made a start by whoever owned the workspace then, and pinned it; today's rules follow
  // only its genesis's owner's. The device pinned to it, and its base not, disagreed on who was in (0735).
  it('a start pinned here that is not one to follow: back to its genesis, waiting, to be founded again', async () => {
    const { id, bo, boKey, genesis, ws } = await notStarted('bo');
    const start = makeOp(ws.id, { t: 'start', from: genesis.id, state: { owner: bo.id, groups: [['workspace', [[bo.id, 'admin']]]], perms: [], spaces: [], servers: [], dropped: [], cutoffs: [], takenOut: [], publications: [], unpublished: [] } }, [genesis.id], boKey);
    await id.takeRecords([signRecord({ kind: 'policy', workspace: ws.id, subject: start.id, op: start.op, parents: start.parents, signer: start.signer, proof: start.proof }, relay)]);
    await id.setPin(start.id);
    // 0746: never pinned to it, even kept so: where the policy begins is the records' to say, as the base has it; what
    // is kept is its genesis, so nothing moves, and the start not followed is said, once.
    expect(await id.pin()).toBe(genesis.id);
    expect((await id.policy()).waiting).toBe(true);
    const said: string[] = [];
    expect(await id.followStart((m) => said.push(m))).toBe(false);
    expect(await id.pin()).toBe(genesis.id);
    expect(said.filter((m) => m.includes('not followed') && m.includes('not signed by the owner'))).toHaveLength(1);
    // Whose start it was, for Settings to say (0747): Bo's, naming him its owner.
    expect(await id.startNotFollowed()).toBe(bo.id);
    await id.followStart((m) => said.push(m));
    expect(said).toHaveLength(1);
    const p = await id.policy();
    expect(p.waiting).toBe(true);
    expect(mayFoundAgain(p, bo.id)).toBeNull();
    // Founded again by Bo: a genesis of his own and its start, followed, and kept.
    await id.foundAgain(bo.id, boKey, p.owner!);
    const founded = await id.pin();
    expect((await id.policy()).owner).toBe(bo.id);
    expect(await id.followStart(() => undefined)).toBe(false);
    expect(await id.pin()).toBe(founded);
  });
});
