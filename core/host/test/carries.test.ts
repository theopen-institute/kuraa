// The carries (0754): each run where it applies, asked first whether it is needed from the state, then carried, then asked
// again; what each came to said in the log and kept for the place's Health; carried twice, the second time nothing is
// needed and nothing changes. The holder's in an act on the identity, once an act. And each carry in the list, its old
// state set up, carried twice.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { carry, type AnyCarry, type Contexts } from '../src/carries/carry.js';
import { CARRIES } from '../src/carries/index.js';
import { carriedIn, carryDevice, carryHolder, carrySettings, carryWorkspace, forgetCarried } from '../src/carries/run.js';
import backupXwingNamed from '../src/carries/backup-xwing-named.js';
import checkpointFromBase from '../src/carries/checkpoint-from-base.js';
import checkpointsSigned from '../src/carries/checkpoints-signed.js';
import { checkpointId, nextCheckpoint } from '../src/peers/checkpoints.js';
import type { Host } from '../src/host.js';
import { Identity } from '../src/peers/identity.js';
import { Checkpointing } from '../src/peers/checkpointing.js';
import { movingOrder } from '../src/peers/policyOrder.js';
import { recordKey } from '../src/peers/records.js';
import { identityId, incept, type KeyEvent } from '../src/peers/kel.js';
import { backupXwingFile, backupXwingHere } from '../src/peers/backupXwing.js';
import { backupNamed } from '../src/peers/backupKey.js';
import { createPerson, identityAct, identityKey, personInfo, recoverySaved, whileIdentityHeld, type Person } from '../src/peers/person.js';
import { repositoryAt } from '../src/repositoryAt.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  forgetCarried();
});

function folder(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-carries-'));
  dirs.push(d);
  return d;
}

/** A log to read back. */
function logged() {
  const lines: string[] = [];
  return { lines, log: (m: string) => void lines.push(m) };
}

/** A carry of the form an older version left in a folder: `old.txt` renamed `new.txt`, its words kept. Counts its runs. */
function renames<S extends 'device' | 'workspace' | 'settings'>(scope: S, dirOf: (c: Contexts[S]) => string) {
  const ran = { needed: 0, carried: 0 };
  const c = carry<S>({
    id: `renamed-${scope}`,
    record: '0754',
    version: '0.30.0',
    scope,
    what: 'old.txt named new.txt',
    needed: async (x) => (ran.needed++, existsSync(join(dirOf(x), 'old.txt'))),
    carry: async (x) => {
      ran.carried++;
      const d = dirOf(x);
      if (!existsSync(join(d, 'old.txt'))) return;
      writeFileSync(join(d, 'new.txt'), readFileSync(join(d, 'old.txt')));
      rmSync(join(d, 'old.txt'));
    },
  });
  return { c: c as unknown as AnyCarry, ran };
}

const fakeHost = {} as Host;

describe('a carry run where it applies (0754)', () => {
  it('in a workspace as it opens: carried once, said in the log and its Health; twice, nothing needed, nothing changed', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'old.txt'), 'words');
    const { c, ran } = renames('workspace', (x) => x.dir);
    const { lines, log } = logged();
    const ctx = { id: 'w', dir, host: fakeHost, log, server: false };
    const first = await carryWorkspace(ctx, [c]);
    expect(first).toMatchObject([{ id: 'renamed-workspace', record: '0754', carried: true }]);
    expect(readFileSync(join(dir, 'new.txt'), 'utf8')).toBe('words');
    expect(existsSync(join(dir, 'old.txt'))).toBe(false);
    expect(lines).toEqual(['carried (0754, renamed-workspace): old.txt named new.txt']);
    expect(carriedIn(dir)).toMatchObject([{ id: 'renamed-workspace', carried: true, what: 'old.txt named new.txt' }]);
    const at = statSync(join(dir, 'new.txt')).mtimeMs;
    // Again, as at the next opening: asked, not needed, not carried, nothing said.
    expect(await carryWorkspace(ctx, [c])).toEqual([]);
    expect(ran).toEqual({ needed: 3, carried: 1 });
    expect(statSync(join(dir, 'new.txt')).mtimeMs).toBe(at);
    expect(lines).toHaveLength(1);
    // What it carried kept for Health since the start.
    expect(carriedIn(dir)).toHaveLength(1);
  });

  it('a workspace that comes later (moved, copied, restored) carried as the first was, from its state alone', async () => {
    const { c } = renames('workspace', (x) => x.dir);
    const [a, b] = [folder(), folder()];
    writeFileSync(join(a, 'old.txt'), 'a');
    await carryWorkspace({ id: 'a', dir: a, host: fakeHost, log: () => undefined, server: false }, [c]);
    // B brought here afterwards, as an older version left it.
    writeFileSync(join(b, 'old.txt'), 'b');
    expect(await carryWorkspace({ id: 'b', dir: b, host: fakeHost, log: () => undefined, server: false }, [c])).toMatchObject([{ carried: true }]);
    expect(readFileSync(join(b, 'new.txt'), 'utf8')).toBe('b');
    // A restored from a backup, old again: carried again.
    rmSync(join(a, 'new.txt'));
    writeFileSync(join(a, 'old.txt'), 'a');
    expect(await carryWorkspace({ id: 'a', dir: a, host: fakeHost, log: () => undefined, server: false }, [c])).toMatchObject([{ carried: true }]);
  });

  it('only the carries of the scope asked: on the device, in your settings, each its own', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'old.txt'), 'x');
    const device = renames('device', (x) => x.person);
    const settings = renames('settings', (x) => x.dir);
    const list = [device.c, settings.c];
    expect(await carrySettings({ dir, host: fakeHost, log: () => undefined, server: false }, list)).toMatchObject([{ id: 'renamed-settings' }]);
    expect(device.ran).toEqual({ needed: 0, carried: 0 });
    writeFileSync(join(dir, 'old.txt'), 'x');
    expect(await carryDevice({ person: dir, root: dir, log: () => undefined, server: false }, list)).toMatchObject([{ id: 'renamed-device' }]);
    expect(settings.ran.carried).toBe(1);
    // And twice: nothing.
    expect(await carryDevice({ person: dir, root: dir, log: () => undefined, server: false }, list)).toEqual([]);
  });

  it('one that throws, or is still needed after, said as not carried, with why, in the log and Health; the next go on', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'old.txt'), 'x');
    const throws = carry({ id: 'throws', record: '0754', version: '0.30.0', scope: 'workspace', what: 'a thing', needed: async () => true, carry: async () => { throw new Error('the disk is full'); } });
    const stays = carry({ id: 'stays', record: '0754', version: '0.30.0', scope: 'workspace', what: 'another', needed: async () => true, carry: async () => undefined });
    const unsure = carry({ id: 'unsure', record: '0754', version: '0.30.0', scope: 'workspace', what: 'a third', needed: async () => { throw new Error('unreadable'); }, carry: async () => undefined });
    const { c } = renames('workspace', (x) => x.dir);
    const { lines, log } = logged();
    const out = await carryWorkspace({ id: 'w', dir, host: fakeHost, log, server: false }, [throws, stays, unsure, c] as AnyCarry[]);
    expect(out.map((o) => [o.id, o.carried, o.why])).toEqual([
      ['throws', false, 'the disk is full'],
      ['stays', false, 'still needed after carrying'],
      ['unsure', false, 'could not tell whether it was needed: unreadable'],
      ['renamed-workspace', true, undefined],
    ]);
    expect(lines[0]).toBe('not carried (0754, throws): a thing: the disk is full');
    expect(carriedIn(dir).filter((o) => !o.carried)).toHaveLength(3);
  });

  it('one that builds on an earlier one that could not carry is not run, and said to wait for it; on one not needed, it runs (1000 R8)', async () => {
    const dir = folder();
    const throws = carry({ id: 'first', record: '0754', version: '0.30.0', scope: 'workspace', what: 'a thing', needed: async () => true, carry: async () => { throw new Error('the disk is full'); } });
    const quiet = carry({ id: 'quiet', record: '0754', version: '0.30.0', scope: 'workspace', what: 'nothing here', needed: async () => false, carry: async () => undefined });
    let ran = 0;
    const builds = (id: string, on: string) => carry({ id, record: '0754', version: '0.30.0', scope: 'workspace', after: [on], what: 'on it', needed: async () => ran === 0, carry: async () => void ran++ });
    const { lines, log } = logged();
    const out = await carryWorkspace({ id: 'w', dir, host: fakeHost, log, server: false }, [throws, quiet, builds('second', 'first'), builds('third', 'quiet')] as AnyCarry[]);
    expect(out.map((o) => [o.id, o.carried, o.why])).toEqual([
      ['first', false, 'the disk is full'],
      ['second', false, 'waits for first, not carried'],
      ['third', true, undefined],
    ]);
    expect(lines[1]).toBe('not carried (0754, second): on it: waits for first, not carried');
  });

  it('one run at a time in a place: asked again meanwhile, it runs once more after, seeing what the first did', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'old.txt'), 'x');
    const { c, ran } = renames('settings', (x) => x.dir);
    const ctx = { dir, host: fakeHost, log: () => undefined, server: false };
    const [a, b] = await Promise.all([carrySettings(ctx, [c]), carrySettings(ctx, [c])]);
    // Both waited for the same runs: the first carried, the second found nothing needed.
    expect(a).toEqual(b);
    expect(a).toMatchObject([{ carried: true }]);
    expect(ran.carried).toBe(1);
  });
});

function person(name: string): Person & { key: ReturnType<typeof crypto.keyPair> } {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { name, publicKey: key.publicKey, secretKey: key.secretKey, id: identityId(icp), events: [icp] as KeyEvent[], key };
}

describe("the holder's carries (0754)", () => {
  it('run in an act on the identity, while its key is held, once an act; twice, nothing needed', async () => {
    const ada = person('Ada');
    const said: string[] = [];
    let state = 'old';
    const c = carry({
      id: 'holder-says', record: '0754', version: '0.30.0', scope: 'holder', what: 'your identity says it anew',
      needed: async () => state === 'old',
      // What only the identity signs, signed with its key in hand for the act, nothing asked.
      carry: async ({ person: p }) => {
        const k = await identityKey(p);
        said.push(k.publicKey.toString('hex'));
        state = 'new';
      },
    });
    const runs: number[] = [];
    const stop = whileIdentityHeld(async (p) => runs.push((await carryHolder({ person: p, log: () => undefined, server: false }, [c])).length));
    try {
      // Outside an act: nothing.
      await identityKey(ada);
      expect(runs).toEqual([]);
      await identityAct('say your name', async () => {
        await identityKey(ada);
        await identityKey(ada);
      });
      expect(runs).toEqual([1]);
      expect(said).toEqual([ada.publicKey.toString('hex')]);
      // The next act: asked again, nothing needed.
      await identityAct('say your name', () => identityKey(ada));
      expect(runs).toEqual([1, 0]);
      expect(said).toHaveLength(1);
    } finally {
      stop();
    }
  });
});

describe('each carry in the list', () => {
  it('names its own file, a scope, the version it came in', () => {
    const ids = CARRIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CARRIES) {
      expect(c.record).toMatch(/^\d{4}$/);
      expect(c.version).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  it('builds only on carries of its own scope listed before it (1000 R8): one dropped goes from the `after` of those that name it', () => {
    for (const [i, c] of CARRIES.entries()) {
      for (const id of c.after ?? []) expect(CARRIES.slice(0, i).some((e) => e.id === id && e.scope === c.scope), `${c.id} after ${id}`).toBe(true);
    }
  });

  // 0778, 0914: a workspace made sealed is so from its start; one made unsealed is sealed by its owner's word alone.
  it('a workspace made sealed is sealed in its start; one made unsealed by its owner’s choice, by their word alone (0778, 0914)', async () => {
    const made = async (o: { unsealed?: boolean }) => {
      const dir = folder();
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
      const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
      await id.found();
      const ada = person('Ada');
      const adaKey = crypto.keyPair();
      await id.signsWith(adaKey);
      await id.vouch(ada, adaKey, { box: 'cd'.repeat(32) });
      await id.ensureGenesis(ada.id, adaKey, true, o);
      return { id, adaKey };
    };
    const fresh = await made({});
    expect((await fresh.id.policy()).sealed).toBe(true);
    expect(await fresh.id.maySeal(fresh.adaKey)).toBe(false);
    const chosen = await made({ unsealed: true });
    expect(await chosen.id.policy()).toMatchObject({ sealed: false, unsealed: true });
    expect(await chosen.id.maySeal(chosen.adaKey)).toBe(false);
    await chosen.id.seal(chosen.adaKey);
    expect(await chosen.id.policy()).toMatchObject({ sealed: true, unsealed: false });
  });

  it('backup-xwing-named: an identity from before its backup key’s X-Wing half, the recovery key here, named with nothing asked; twice, nothing done; not where the key is not here (0862)', async () => {
    const dir = folder();
    const file = join(dir, 'person.json');
    const made = await createPerson('Ada', file);
    // As an identity made before 0806 step 4: no half named.
    rmSync(backupXwingFile(file));
    expect((await personInfo([], undefined, file)).identity?.backupXwing).toBe('asked');
    const ctx = { person: dir, root: dir, log: () => undefined, server: false };
    expect(await carryDevice(ctx, [backupXwingNamed as AnyCarry])).toMatchObject([{ id: 'backup-xwing-named', carried: true }]);
    expect(await backupXwingHere(made.id, backupNamed(made.events), file)).not.toBeNull();
    expect((await personInfo([], undefined, file)).identity?.backupXwing).toBeUndefined();
    expect(await carryDevice(ctx, [backupXwingNamed as AnyCarry])).toEqual([]);
    // Saved elsewhere, the key gone from here: nothing to name it with, so Settings › You asks for it as before.
    rmSync(backupXwingFile(file));
    await recoverySaved(file);
    expect(await carryDevice(ctx, [backupXwingNamed as AnyCarry])).toEqual([]);
    expect((await personInfo([], undefined, file)).identity?.backupXwing).toBe('asked');
    // Nor on a server's own hub.
    expect(await carryDevice({ ...ctx, server: true }, [backupXwingNamed as AnyCarry])).toEqual([]);
  });

  it('checkpoint-from-base: what the base had settled placed in the first checkpoint, in its order, and the base taken away; twice, nothing done (0903)', async () => {
    const dir = folder();
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const state = join(dir, '.git', 'kuraa');
    const id = new Identity(repositoryAt(dir), state);
    const ws = (await id.found()).id;
    const ada = person('Ada');
    const adaKey = crypto.keyPair();
    await id.signsWith(adaKey);
    await id.vouch(ada, adaKey, { box: 'cd'.repeat(32) });
    await id.ensureGenesis(ada.id, adaKey, true);
    await id.adminOp({ t: 'grant', group: 'workspace', who: person('Bo').id, role: 'member' }, adaKey);
    const self = (await id.deviceKey()).publicKey.toString('hex');
    const { lines, log } = logged();
    const checkpointing = new Checkpointing({ identity: id, stateDir: state, self: () => self, signing: async () => adaKey, mayWrite: () => true, told: async () => undefined, log });
    const ctx = { id: 'w', dir, log, server: false, host: { git: { gitDir: async () => join(dir, '.git') }, peers: { node: { checkpointing } } } as unknown as Host };
    // As before 0903 left it: the base's store, and its order written down, all of it settled but the last operation.
    const order = movingOrder(await id.records(), ws);
    expect(order[order.length - 1]!.op?.t).toBe('grant');
    mkdirSync(join(state, 'base'), { recursive: true });
    writeFileSync(join(state, 'base', 'db'), 'x');
    writeFileSync(join(state, 'base-order.json'), JSON.stringify({ base: 'b'.repeat(64), settled: order.length - 1, records: order }));
    const settledOps = order.slice(0, -1).filter((r) => r.kind === 'policy').map(recordKey);
    expect(settledOps).toHaveLength(1);
    // Nothing written over the base's order while it is there (checkpointing.ts).
    expect(await checkpointing.writeNow()).toBeNull();
    expect(await carryWorkspace(ctx, [checkpointFromBase as AnyCarry])).toMatchObject([{ id: 'checkpoint-from-base', carried: true }]);
    expect(existsSync(join(state, 'base'))).toBe(false);
    expect(existsSync(join(state, 'base-order.json'))).toBe(false);
    const read = await id.settled();
    expect(read.chain).toHaveLength(1);
    expect(read.chain[0]!.placed).toEqual(settledOps);
    expect(read.placed.map(recordKey)).toEqual(settledOps);
    expect(lines.some((l) => l.includes('carried into the first checkpoint'))).toBe(true);
    // Again: not needed, nothing made.
    const records = (await id.records()).length;
    expect(await carryWorkspace(ctx, [checkpointFromBase as AnyCarry])).toEqual([]);
    expect((await id.records()).length).toBe(records);
    // And the writer goes on from it: the last record placed in the next checkpoint.
    expect(await checkpointing.writeNow()).toMatchObject({ previous: read.chain[0]!.id });
    expect((await id.settled()).tail).toEqual([]);
    checkpointing.close();
  });

  it('checkpoint-from-base: where the policy names no owner yet, the base and its order kept for a later try (1000 A2)', async () => {
    const dir = folder();
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const state = join(dir, '.git', 'kuraa');
    const id = new Identity(repositoryAt(dir), state);
    const ws = (await id.found()).id;
    const ada = person('Ada');
    const adaKey = crypto.keyPair();
    await id.signsWith(adaKey);
    await id.vouch(ada, adaKey, { box: 'cd'.repeat(32) });
    const self = (await id.deviceKey()).publicKey.toString('hex');
    const { log } = logged();
    const checkpointing = new Checkpointing({ identity: id, stateDir: state, self: () => self, signing: async () => adaKey, mayWrite: () => true, told: async () => undefined, log });
    const ctx = { id: 'w', dir, log, server: false, host: { git: { gitDir: async () => join(dir, '.git') }, peers: { node: { checkpointing } } } as unknown as Host };
    const write = async () => {
      const order = movingOrder(await id.records(), ws);
      writeFileSync(join(state, 'base-order.json'), JSON.stringify({ base: 'b'.repeat(64), settled: order.length, records: order }));
    };
    await write();
    expect((await id.policy()).owner).toBeFalsy();
    expect(await carryWorkspace(ctx, [checkpointFromBase as AnyCarry])).toMatchObject([{ carried: false, why: 'still needed after carrying' }]);
    expect(existsSync(join(state, 'base-order.json'))).toBe(true);
    // The records that name them come: carried.
    await id.ensureGenesis(ada.id, adaKey, true);
    await write();
    expect(await carryWorkspace(ctx, [checkpointFromBase as AnyCarry])).toMatchObject([{ carried: true }]);
    expect((await id.settled()).chain).toHaveLength(1);
    expect(existsSync(join(state, 'base-order.json'))).toBe(false);
    checkpointing.close();
  });

  it('checkpoint-from-base: closed meanwhile, the base and its order kept and the carry still needed; carried once open; elsewhere than on the owner’s device, taken away (1000 A2)', async () => {
    const dir = folder();
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const state = join(dir, '.git', 'kuraa');
    const id = new Identity(repositoryAt(dir), state);
    const ws = (await id.found()).id;
    const ada = person('Ada');
    const adaKey = crypto.keyPair();
    await id.signsWith(adaKey);
    await id.vouch(ada, adaKey, { box: 'cd'.repeat(32) });
    await id.ensureGenesis(ada.id, adaKey, true);
    const self = (await id.deviceKey()).publicKey.toString('hex');
    const { log } = logged();
    const checkpointingOf = (signs: () => string) => new Checkpointing({ identity: id, stateDir: state, self: signs, signing: async () => adaKey, mayWrite: () => true, told: async () => undefined, log });
    const ctxOf = (checkpointing: Checkpointing | null) => ({ id: 'w', dir, log, server: false, host: { git: { gitDir: async () => join(dir, '.git') }, peers: checkpointing && { node: { checkpointing } } } as unknown as Host });
    const order = movingOrder(await id.records(), ws);
    const oldState = () => {
      mkdirSync(join(state, 'base'), { recursive: true });
      writeFileSync(join(state, 'base', 'db'), 'x');
      writeFileSync(join(state, 'base-order.json'), JSON.stringify({ base: 'b'.repeat(64), settled: order.length, records: order }));
    };
    oldState();
    // Closed as the carry runs (the app quit, Settings saved): whether to write cannot be told; nothing taken away.
    const closed = checkpointingOf(() => self);
    closed.close();
    expect(await carryWorkspace(ctxOf(closed), [checkpointFromBase as AnyCarry])).toMatchObject([{ id: 'checkpoint-from-base', carried: false, why: 'still needed after carrying' }]);
    // Not syncing (no peer layer): the same.
    expect(await carryWorkspace(ctxOf(null), [checkpointFromBase as AnyCarry])).toMatchObject([{ carried: false }]);
    expect(existsSync(join(state, 'base'))).toBe(true);
    expect(existsSync(join(state, 'base-order.json'))).toBe(true);
    expect((await id.settled()).chain).toHaveLength(0);
    // Open again: carried, the base's order in the first checkpoint, then taken away.
    const open = checkpointingOf(() => self);
    expect(await carryWorkspace(ctxOf(open), [checkpointFromBase as AnyCarry])).toMatchObject([{ id: 'checkpoint-from-base', carried: true }]);
    expect((await id.settled()).chain).toHaveLength(1);
    expect(existsSync(join(state, 'base-order.json'))).toBe(false);
    open.close();
    // Surely nothing to write: a checkpoint on record already, or not the owner's device. Taken away.
    oldState();
    const other = checkpointingOf(() => crypto.keyPair().publicKey.toString('hex'));
    expect(await carryWorkspace(ctxOf(other), [checkpointFromBase as AnyCarry])).toMatchObject([{ carried: true }]);
    expect(existsSync(join(state, 'base'))).toBe(false);
    expect(existsSync(join(state, 'base-order.json'))).toBe(false);
    other.close();
  });

  it('checkpoints-signed: the chain’s checkpoints from before said again by the owner’s device, signed by its signing key; twice, nothing done; a later `signs` then ends none (0940)', async () => {
    const dir = folder();
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const state = join(dir, '.git', 'kuraa');
    const id = new Identity(repositoryAt(dir), state);
    await id.found();
    const ada = person('Ada');
    const adaKey = crypto.keyPair();
    await id.signsWith(adaKey);
    await id.vouch(ada, adaKey, { box: 'cd'.repeat(32) });
    await id.ensureGenesis(ada.id, adaKey, true);
    const self = (await id.deviceKey()).publicKey.toString('hex');
    const { lines, log } = logged();
    const checkpointing = new Checkpointing({ identity: id, stateDir: state, self: () => self, signing: async () => adaKey, mayWrite: () => true, told: async () => undefined, log });
    const ctx = { id: 'w', dir, log, server: false, host: { git: { gitDir: async () => join(dir, '.git') }, peers: { node: { checkpointing } } } as unknown as Host };
    // As before 0940 wrote them: two checkpoints naming no signing key.
    for (const who of ['Bo', 'Cy']) {
      if (who === 'Cy') await id.adminOp({ t: 'grant', group: 'workspace', who: person(who).id, role: 'member' }, adaKey);
      const said = nextCheckpoint(await id.settled())!;
      await id.decide('checkpoint', checkpointId(said.previous, said.placed), { placed: said.placed, ...(said.previous ? { previous: said.previous } : {}) });
    }
    const chain = (await id.settled()).chain.map((c) => c.id);
    expect(chain).toHaveLength(2);
    expect(await carryWorkspace(ctx, [checkpointsSigned as AnyCarry])).toMatchObject([{ id: 'checkpoints-signed', carried: true }]);
    const signed = (await id.records()).filter((r) => r.kind === 'checkpoint' && r.signer === adaKey.publicKey.toString('hex')).map((r) => r.subject);
    expect(signed.sort()).toEqual([...chain].sort());
    expect((await id.settled()).chain.map((c) => c.id)).toEqual(chain);
    expect(lines.some((l) => l.includes('said again'))).toBe(true);
    // Again: not needed, nothing made.
    const records = (await id.records()).length;
    expect(await carryWorkspace(ctx, [checkpointsSigned as AnyCarry])).toEqual([]);
    expect((await id.records()).length).toBe(records);
    // The device says it signs with another key, one no one stated: the chain holds.
    await id.signsWith(crypto.keyPair());
    expect((await id.settled()).chain.map((c) => c.id)).toEqual(chain);
    checkpointing.close();
  });
});
