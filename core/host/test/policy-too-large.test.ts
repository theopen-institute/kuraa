// A history of permissions far larger than people make (0136; 1020): worked out in one pass, however the operations
// were made, side by side or one after another, with no share of it counted for anyone; and a device that holds more
// than a workspace makes between two beginnings of its log takes only the owner's and the admins' (HELD_MOST).
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { HELD_MOST, signRecord } from '../src/peers/records.js';
import { identityId, incept } from '../src/peers/kel.js';
import { makeOp, type PolicyEntry, firstState } from '../src/peers/policyOps.js';
import { evaluate } from './policyOf.js';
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
  const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], ada.key);
  const grant = makeOp(WS, { t: 'grant', group: 'workspace', who: bo.id, role: 'member' }, [genesis.id], ada.key);
  const ctx = { workspace: WS, pin: genesis.id, personOf };

  it('is worked out by going along them once, whatever their number, made one after another or side by side', () => {
    const entries = [genesis, grant, ...many(WS, 4000, grant.id, ada.key, 'line')];
    const before = process.memoryUsage().heapUsed;
    const policy = evaluate(entries, ctx);
    expect(policy.judged).toHaveLength(4001);
    // Not a gigabyte kept (it was 1.1).
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(400e6);
    // Side by side, each is judged by all before it in the order too (0616: before, by its own past, put together
    // afresh, the cube of their number, so that hundreds were too many to work out).
    expect(evaluate([genesis, grant, ...many(WS, 800, grant.id, bo.key, 'sides')], ctx).judged).toHaveLength(801);
  });

  it('judges all of anyone’s, however many (no share is counted), and the owner’s after them, so whoever floods it can be removed', () => {
    const flood = many(WS, 6000, grant.id, bo.key, 'line');
    const removed = makeOp(WS, { t: 'revoke', group: 'workspace', who: bo.id }, [flood.at(-1)!.id], ada.key);
    const policy = evaluate([genesis, grant, ...flood, removed], ctx);
    expect(policy.judged).toHaveLength(1 + 6000 + 1);
    expect(policy.role(bo.id)).toBeNull();
  });
});

describe('a device that holds more operations than a workspace makes between two beginnings of its log', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it('takes no more of others’, says why, and still takes the owner’s', async () => {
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

    // Someone floods the workspace with operations, signed by a key that is no one's, and a device passes them on.
    const flood = many(ws.id, HELD_MOST + 50, head, crypto.keyPair(), 'sides').map(record);
    const held = (await id.records()).filter((r) => r.kind === 'policy').length;
    expect(await id.takeRecords(flood)).toHaveLength(HELD_MOST - held);
    expect(id.tooLarge).toMatch(/takes only the owner's and the admins'/);
    expect((await id.records()).length).toBe(kept + HELD_MOST - held);
    // The policy stands as it stood: none of theirs counts, nor is a head.
    expect((await id.policy()).heads).toEqual(had.heads);
    // Offered again (every device passes on what it has): no more of them taken.
    expect(await id.takeRecords(flood)).toEqual([]);
    // The owner's is taken as ever.
    const honest = admit(ws.id, 9999, [head], myKey);
    expect((await id.takeRecords([record(honest)])).map((r) => r.subject)).toEqual([honest.id]);
    expect((await id.policy()).heads).toEqual([honest.id]);
  }, 120_000);
});
