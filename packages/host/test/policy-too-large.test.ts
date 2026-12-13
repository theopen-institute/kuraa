// A history of permissions far larger than people make (0136; 0702, H6): each one's share judged, worked out without the memory it
// took, and past a limit not worked out at all, nor kept, where it would have held or stopped the
// program on every device it reached. Judged in one order (0616), each by all before it: in one pass,
// however the operations were made, side by side or one after another.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { signRecord } from '../src/peers/records.js';
import { identityId, incept } from '../src/peers/kel.js';
import { makeOp, type PolicyEntry } from '../src/peers/policyOps.js';
import { OPERATIONS_KEPT_MOST, PolicyTooLarge, SHARE_MOST } from '../src/peers/judging.js';
import { evaluate, startAfter } from './policyOf.js';
import { repositoryAt } from '../src/repositoryAt.js';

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
  // Its genesis, and its start (0712) the policy is judged from, as one.
  const made = makeOp(WS, { t: 'genesis', admins: [ada.id], legacy: false }, [], ada.key);
  const genesis = startAfter(WS, made, ada.key);
  const grant = makeOp(WS, { t: 'grant', group: 'workspace', who: bo.id, role: 'member' }, [genesis.id], ada.key);
  const ctx = { workspace: WS, pin: genesis.id, personOf };

  it('is worked out by going along them once, whatever their number, made one after another or side by side', () => {
    // Made by the owner, whose operations are all judged (0702, H6).
    const entries = [made, genesis, grant, ...many(WS, 4000, grant.id, ada.key, 'line')];
    const before = process.memoryUsage().heapUsed;
    const policy = evaluate(entries, ctx);
    expect(policy.judged).toHaveLength(4001);
    // Not a gigabyte kept (it was 1.1).
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(400e6);
    // Side by side, each is judged by all before it in the order too (0616: before, by its own past, put together
    // afresh, the cube of their number, so that hundreds were too many to work out).
    expect(evaluate([made, genesis, grant, ...many(WS, 800, grant.id, bo.key, 'sides')], ctx).judged).toHaveLength(801);
  });

  it('more than any workspace has is not worked out: it says so', () => {
    expect(() => evaluate([made, genesis, grant, ...many(WS, OPERATIONS_KEPT_MOST, grant.id, bo.key, 'line')], ctx)).toThrow(PolicyTooLarge);
  });

  it('judges no more than one person’s share of theirs, and still the owner’s after them, so whoever floods it can be removed (0702, H6)', () => {
    const flood = many(WS, SHARE_MOST + 500, grant.id, bo.key, 'line');
    const removed = makeOp(WS, { t: 'revoke', group: 'workspace', who: bo.id }, [flood.at(-1)!.id], ada.key);
    const policy = evaluate([made, genesis, grant, ...flood, removed], ctx);
    // Bo's first share judged, the rest passed over; the owner's removal after them all, judged and applied.
    expect(policy.judged).toHaveLength(1 + SHARE_MOST + 1);
    expect(policy.judged).toContain(removed.id);
    expect(policy.role(bo.id)).toBeNull();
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
    const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
    // A workspace this device made, Ada its owner.
    const ws = await id.found();
    const key = crypto.keyPair();
    const recovery = crypto.keyPair();
    const icp = incept(key, recovery);
    const myKey = crypto.keyPair();
    await id.signsWith(myKey);
    await id.vouch({ name: 'Ada', ...key, id: identityId(icp), events: [icp] }, myKey, { box: 'cd'.repeat(32) });
    await id.ensureGenesis(identityId(icp), myKey, true);
    const had = await id.policy();
    const kept = (await id.records()).length;
    const head = had.heads[0]!;
    const device = crypto.keyPair();
    const record = (e: PolicyEntry) => signRecord({ kind: 'policy', workspace: ws.id, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, device);

    // Someone in the workspace makes more operations than any workspace has, and a device passes them on.
    const flood = many(ws.id, OPERATIONS_KEPT_MOST + 1, head, myKey, 'sides').map(record);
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
