// A workspace from before 0915 on a device (carries/genesis-from-start.ts): its records hold a genesis of the old form
// and a fresh start from it (0712), and the device kept the genesis as its pin (0746). The carry moves the pin to the
// start every device followed, by the rule they followed it by; the start is the genesis now, and the policy is judged
// from its state. A start no device follows leaves the pin where it is, the old genesis read as its owner alone; the
// owner's word counts in it, and anyone may claim it (0753), the claim's genesis carrying what the policy says.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import type { Host } from '../src/host.js';
import type { AnyCarry } from '../src/carries/carry.js';
import { carrySettings, carryWorkspace, forgetCarried } from '../src/carries/run.js';
import { CARRIES } from '../src/carries/index.js';
import genesisFromStart, { followedStart } from '../src/carries/genesis-from-start.js';
import { Identity } from '../src/peers/identity.js';
import { Checkpointing } from '../src/peers/checkpointing.js';
import { movingOrder } from '../src/peers/policyOrder.js';
import { identityId, incept, type KeyEvent } from '../src/peers/kel.js';
import { boundGrantMessage, firstState, linkProofMessage, makeOp, type SignedEntry, type SignedOp } from '../src/peers/policyOps.js';
import { foundedState, genesisOf } from '../src/peers/founding.js';
import { signRecord } from '../src/peers/records.js';
import { repositoryAt } from '../src/repositoryAt.js';

type Key = ReturnType<typeof crypto.keyPair>;
const BOX = 'cd'.repeat(32);
const relay = crypto.keyPair();

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  forgetCarried();
});

function person(name: string) {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { name, ...key, id: identityId(icp), events: [icp] as KeyEvent[] };
}

const record = (ws: string, e: SignedEntry) => signRecord({ kind: 'policy', workspace: ws, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, relay);

/**
 * A device of `me`'s with a copy of a workspace Ada founded before 0712: her genesis of the old form, under it Bo made
 * an admin, a permission and a space, judged by the old rules then. Pinned to the genesis, as such a device was.
 */
async function fromBefore(me: 'ada' | 'bo') {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-from-before-'));
  dirs.push(dir);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
  const ws = await id.found();
  const ada = person('Ada');
  const bo = person('Bo');
  const [adaKey, boKey] = [crypto.keyPair(), crypto.keyPair()];
  const mine = me === 'ada' ? { p: ada, key: adaKey } : { p: bo, key: boKey };
  await id.signsWith(mine.key);
  await id.vouch(ada, adaKey, { box: BOX });
  await id.vouch(bo, boKey, { box: BOX });
  const genesis = makeOp(ws.id, { t: 'genesis', admins: [ada.id], legacy: false }, [], adaKey);
  const ops: SignedEntry[] = [genesis];
  const add = (op: SignedOp, key: Key) => {
    const e = makeOp(ws.id, op, [ops[ops.length - 1]!.id], key);
    ops.push(e);
    return e;
  };
  add({ t: 'grant', group: 'workspace', who: bo.id, role: 'admin' }, adaKey);
  add({ t: 'perm', path: 'chapters/', write: [bo.id] }, adaKey);
  add({ t: 'space', id: 'ee'.repeat(16), audience: [ada.id, bo.id].sort() }, boKey);
  await id.takeRecords(ops.map((e) => record(ws.id, e)));
  await id.setPin(genesis.id);
  const told: string[] = [];
  const ctx = { id: 'w', dir, log: (m: string) => void told.push(m), server: false, host: { git: { gitDir: async () => join(dir, '.git') }, peers: { node: { identity: id, membersChanged: async () => void told.push('members changed') } } } as unknown as Host };
  const carry = () => carryWorkspace(ctx, [genesisFromStart as AnyCarry]);
  return { dir, id, ws, ada, bo, adaKey, boKey, genesis, add, me: mine, carry, told };
}

const started = (owner: string, more: Partial<ReturnType<typeof firstState>> = {}) => ({ ...firstState(owner), ...more });

describe('a workspace from before 0915, carried', () => {
  it('moves the pin to the fresh start its devices followed, the genesis now: judged from its state, nothing before it', async () => {
    const { id, ws, ada, bo, adaKey, boKey, genesis, add, carry, told } = await fromBefore('bo');
    // Ada's device, of the release that brought starts (0712), started it: Bo an admin, the permission kept.
    const state = started(ada.id, { groups: [['workspace', [[ada.id, 'admin'], [bo.id, 'admin']].sort((a, b) => (a[0]! < b[0]! ? -1 : 1)) as [string, 'admin' | 'member'][]]], perms: [['chapters/', { write: [bo.id] }]] });
    const start = add({ t: 'start', from: genesis.id, state }, adaKey);
    await id.takeRecords([record(ws.id, start)]);
    expect(await id.pin()).toBe(genesis.id);
    expect(await carry()).toMatchObject([{ id: 'genesis-from-start', carried: true }]);
    expect(await id.pin()).toBe(start.id);
    expect(told.some((m) => m.includes('pinned to the fresh start'))).toBe(true);
    expect(told).toContain('members changed');
    const p = await id.policy();
    expect(p.geneses).toEqual([start.id]);
    expect(p.owner).toBe(ada.id);
    expect(p.role(bo.id)).toBe('admin');
    expect(p.perms.has('chapters/')).toBe(true);
    // The space made before the start, not in its state: not judged.
    expect(p.spaces.size).toBe(0);
    // Carried once: not needed again.
    expect(await carry()).toEqual([]);
    // Bo's word counts in it now, as the start says he is an admin.
    const cy = person('Cy');
    await id.makePolicy({ t: 'grant', group: 'workspace', who: cy.id, role: 'member' }, boKey);
    expect((await id.policy()).role(cy.id)).toBe('member');
  });

  it('follows only the owner’s start, by 0712’s rule: another’s leaves the pin, and the old genesis is read as its owner alone', async () => {
    const { id, ws, ada, bo, boKey, genesis, add, carry, told } = await fromBefore('bo');
    const start = add({ t: 'start', from: genesis.id, state: started(bo.id) }, boKey);
    await id.takeRecords([record(ws.id, start)]);
    expect(followedStart(await id.records(), ws.id, genesis.id)).toBeNull();
    // Nothing to carry: the pin stays, and the log says why each start is not followed.
    expect(await carry()).toEqual([]);
    expect(await id.pin()).toBe(genesis.id);
    expect(told.some((m) => m.includes('not followed') && m.includes('not signed by the owner'))).toBe(true);
    expect(told.some((m) => m.includes('no fresh start of this workspace is one to follow'))).toBe(true);
    // Read from the old genesis: Ada its owner, and what followed it judged by today's rules (Bo's place, the permission).
    const p = await id.policy();
    expect(p.founded).toBe(true);
    expect(p.owner).toBe(ada.id);
    expect(p.role(bo.id)).toBe('admin');
    expect(p.perms.has('chapters/')).toBe(true);
  });

  it('is claimed by anyone with a copy (0753): the claim’s genesis carries what the policy said, foreseen as it is made', async () => {
    const { id, ws, ada, bo, boKey } = await fromBefore('bo');
    const old = await id.policy();
    const state = foundedState(old, bo.id, ada.id);
    expect(state.owner).toBe(bo.id);
    expect(state.perms).toEqual([['chapters/', { write: [bo.id] }]]);
    // Named by Bo's statement for the key (0918), as Members foresees it.
    const signer = boKey.publicKey.toString('hex');
    const foreseen = genesisOf(ws.id, state, signer, await id.makerStatement(signer));
    const fresh = await id.forkUnder(bo.id, boKey, state);
    expect(fresh).toBe(foreseen);
    expect(await id.pin()).toBe(fresh);
    const p = await id.policy();
    expect(p.owner).toBe(bo.id);
    expect([...p.groups.get('workspace')!]).toEqual([[bo.id, 'admin']]);
    expect(p.perms.has('chapters/')).toBe(true);
    expect((await id.workspace())!.secret).not.toBe(ws.secret);
    // One record begins it: the genesis, carrying its state.
    const begun = (await id.records()).filter((r) => r.kind === 'policy');
    expect(begun).toHaveLength(1);
    expect(begun[0]!.op).toEqual({ t: 'genesis', state });
  });
});

// Your settings' store is a workspace of its own, judged as one (0830), and was carried apart from workspaces: 0.34.0
// moved the pin of workspaces alone, so a computer of yours read its settings from the old genesis, its owner alone, and
// turned away the server it had handed them to ("the link was used, or revoked"), and settings-sealed, reading them as
// never sealed, sealed them again. The settings' own carries move the pin and carry the base, before settings-sealed.
describe('your settings from before 0915, carried', () => {
  it('the pin moved to the start: the server you handed them to counted again, nothing sealed twice, the base carried; twice, nothing', async () => {
    const { dir, id, ws, ada, adaKey, genesis, add } = await fromBefore('ada');
    const hex = (k: Key) => k.publicKey.toString('hex');
    const sign = (m: Buffer, k: Key) => crypto.sign(m, k.secretKey).toString('hex');
    // As 0.33 left it: Ada's start (her settings' one person), her word sealing them, and a server let in by her link,
    // its grant bound to the start, which 0.33 read as the pin.
    const start = add({ t: 'start', from: genesis.id, state: started(ada.id) }, adaKey);
    const sealed = add({ t: 'sealed' }, adaKey);
    const S = crypto.keyPair();
    const [link, linkKey] = ['0123456789abcdef', crypto.keyPair()];
    const admit = add({ t: 'admit', link, key: hex(S) }, adaKey);
    const joined = add({
      t: 'join', group: 'workspace', role: 'server', link, once: true, granter: hex(adaKey),
      grant: sign(boundGrantMessage(ws.id, start.id, link, 'workspace', 'server', true, 1, hex(adaKey), hex(linkKey), 'all'), adaKey),
      expires: 1, issuer: hex(adaKey), linkKey: hex(linkKey), linkProof: sign(linkProofMessage(ws.id, link, hex(S)), linkKey), reads: 'all',
    }, S);
    await id.takeRecords([start, sealed, admit, joined].map((e) => record(ws.id, e)));
    // And the base's order written down, all of it settled, beside the base's store (0903).
    const state = join(dir, '.git', 'kuraa');
    mkdirSync(join(state, 'base'), { recursive: true });
    writeFileSync(join(state, 'base', 'db'), 'x');
    const order = movingOrder(await id.records(), ws.id);
    writeFileSync(join(state, 'base-order.json'), JSON.stringify({ base: 'b'.repeat(64), settled: order.length, records: order }));
    // Read from the old genesis, as 0.34.0 left it: no server, and not sealed (settings-sealed would seal them again).
    expect((await id.policy()).servers.has(hex(S))).toBe(false);
    expect(await id.maySeal(adaKey)).toBe(true);

    const told: string[] = [];
    const log = (m: string) => void told.push(m);
    const self = (await id.deviceKey()).publicKey.toString('hex');
    const checkpointing = new Checkpointing({ identity: id, stateDir: state, self: () => self, signing: async () => adaKey, mayWrite: () => true, told: async () => undefined, log });
    const peers = { maySeal: () => id.maySeal(adaKey), seal: () => id.seal(adaKey), node: { identity: id, checkpointing, membersChanged: async () => void told.push('members changed') } };
    const ctx = { dir, log, server: false, host: { git: { gitDir: async () => join(dir, '.git') }, peers } as unknown as Host };
    const sealsBefore = (await id.records()).filter((r) => r.kind === 'policy' && r.op?.t === 'sealed').length;

    expect(await carrySettings(ctx, CARRIES)).toMatchObject([
      { id: 'settings-genesis-from-start', carried: true },
      { id: 'settings-checkpoint-from-base', carried: true },
    ]);
    expect(await id.pin()).toBe(start.id);
    const p = await id.policy();
    expect(p.owner).toBe(ada.id);
    expect(p.sealed).toBe(true);
    expect(p.servers.has(hex(S))).toBe(true);
    expect((await id.records()).filter((r) => r.kind === 'policy' && r.op?.t === 'sealed')).toHaveLength(sealsBefore);
    expect(existsSync(join(state, 'base'))).toBe(false);
    expect(existsSync(join(state, 'base-order.json'))).toBe(false);
    expect((await id.settled()).chain).toHaveLength(1);
    expect(told).toContain('members changed');
    // Twice: nothing needed, nothing made.
    const records = (await id.records()).length;
    expect(await carrySettings(ctx, CARRIES)).toEqual([]);
    expect((await id.records()).length).toBe(records);
    checkpointing.close();
  });
});
