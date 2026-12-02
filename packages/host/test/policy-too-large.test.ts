// A history of permissions far larger than people make (0136): worked out without the memory it
// took, and past a limit not worked out at all, nor kept, where it would have held or stopped the
// program on every device it reached.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { signRecord } from '../src/peers/records.js';
import { identityId, incept } from '../src/peers/kel.js';
import { OPERATIONS_MOST, PolicyTooLarge, evaluate, makeOp, worked, type PolicyEntry } from '../src/peers/policy.js';
import { ProgramRepository } from '../src/repositoryProgram.js';

const WS = 'ab'.repeat(16);
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
type Key = ReturnType<typeof crypto.keyPair>;
const admit = (ws: string, i: number, parents: string[], key: Key) => makeOp(ws, { t: 'admit', link: i.toString(16).padStart(16, '0'), key: 'c0'.repeat(32) }, parents, key);
/** So many admits each made after the one before it; or in two lines side by side, each after the one before it on its own line. */
function many(ws: string, n: number, from: string, key: Key, shape: 'line' | 'sides'): PolicyEntry[] {
  const out: PolicyEntry[] = [];
  const tip = [from, from];
  for (let i = 0; i < n; i++) {
    const side = shape === 'sides' ? i % 2 : 0;
    const e = admit(ws, i, [tip[side]!], key);
    tip[side] = e.id;
    out.push(e);
  }
  return out;
}

describe('a policy of very many operations', () => {
  const ada = { key: crypto.keyPair(), id: 'a1'.repeat(32) };
  const bo = { key: crypto.keyPair(), id: 'b0'.repeat(32) };
  const personOf = (k: string) => [ada, bo].find((p) => hex(p.key) === k)?.id ?? null;
  const genesis = makeOp(WS, { t: 'genesis', admins: [ada.id], legacy: false }, [], ada.key);
  const grant = makeOp(WS, { t: 'grant', group: 'workspace', who: bo.id, role: 'member' }, [genesis.id], ada.key);
  const ctx = { workspace: WS, pin: genesis.id, personOf };

  it('each made after the last is worked out by going along them once, whatever their number', () => {
    const entries = [genesis, grant, ...many(WS, 4000, grant.id, bo.key, 'line')];
    const before = process.memoryUsage().heapUsed;
    const policy = evaluate(entries, ctx);
    expect(policy.judged).toHaveLength(4001);
    // Nothing put together afresh from some of them (which is what costs), and not a gigabyte kept (it was 1.1).
    expect(worked.last).toBe(0);
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(400e6);
    // The same as worked out whole, for one short enough to work out so.
    const short = [genesis, grant, ...many(WS, 60, grant.id, bo.key, 'line')];
    expect(evaluate(short, ctx).counted).toEqual(evaluate(short, { ...ctx, whole: true }).counted);
  });

  it('made side by side in their hundreds, or more than any workspace has, is not worked out: it says so', () => {
    // Two lines side by side: each is judged by its own past, put together afresh; the cube of their number.
    expect(() => evaluate([genesis, grant, ...many(WS, 800, grant.id, bo.key, 'sides')], ctx)).toThrow(PolicyTooLarge);
    expect(() => evaluate([genesis, grant, ...many(WS, OPERATIONS_MOST, grant.id, bo.key, 'line')], ctx)).toThrow(PolicyTooLarge);
    // As many side by side as people do make are worked out as ever.
    expect(evaluate([genesis, grant, ...many(WS, 60, grant.id, bo.key, 'sides')], ctx).judged).toHaveLength(61);
  });
});

describe('records that would make a policy too large to work out', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it('are not kept: the device goes on with the policy it had, says why, and does not work them out again when offered again', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-too-large-'));
    dirs.push(dir);
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const id = new Identity(ProgramRepository.at(dir), join(dir, '.git', 'kuraa'));
    // A workspace this device made, Ada its owner.
    const ws = await id.found();
    const key = crypto.keyPair();
    const recovery = crypto.keyPair();
    const icp = incept(key, recovery);
    const myKey = crypto.keyPair();
    await id.signsWith(myKey);
    await id.vouch({ name: 'Ada', ...key, id: identityId(icp), events: [icp] }, myKey);
    await id.ensureGenesis(identityId(icp), myKey, true);
    const had = await id.policy();
    const kept = (await id.records()).length;
    const head = had.heads[0]!;
    const device = crypto.keyPair();
    const record = (e: PolicyEntry) => signRecord({ kind: 'policy', workspace: ws.id, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, device);

    // Someone in the workspace makes hundreds of operations side by side, and a device passes them on.
    const flood = many(ws.id, 800, head, myKey, 'sides').map(record);
    expect(await id.takeRecords(flood)).toEqual([]);
    expect(id.tooLarge).toMatch(/too large to work out/);
    expect((await id.records()).length).toBe(kept);
    expect((await id.policy()).heads).toEqual(had.heads);
    // Offered again (every device passes on what it has): passed over at once.
    const t = Date.now();
    expect(await id.takeRecords(flood)).toEqual([]);
    expect(Date.now() - t).toBeLessThan(2000);
    // What people do make is taken as ever.
    const honest = admit(ws.id, 9999, [head], myKey);
    expect((await id.takeRecords([record(honest)])).map((r) => r.subject)).toEqual([honest.id]);
    expect((await id.policy()).heads).toEqual([honest.id]);
  });
});
