// Which of the workspace's secrets counts (0517): the one the base's order last marks, not the latest by a clock.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { rekeyOf, signRecord, type MemberRecord } from '../src/peers/records.js';
import { currentSecret, secretAnewSince } from '../src/peers/policyOrder.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { Identity } from '../src/peers/identity.js';

const WS = 'ws-secret-order';
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const [ada, cy, bo] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
const now = Date.now();

/** A secret made by `key` at `at`, and its mark. */
function made(key: { publicKey: Buffer; secretKey: Buffer }, value: string, at: number, policyHeads?: string[]): { secret: MemberRecord; mark: MemberRecord } {
  const secret = signRecord({ kind: 'secret', workspace: WS, subject: value, at }, key);
  return { secret, mark: signRecord({ kind: 'rekey', workspace: WS, subject: rekeyOf(secret), at, ...(policyHeads ? { policyHeads } : {}) }, key) };
}

const none = new Set<string>();

describe('the secret that counts (0517)', () => {
  // Cy's clock runs an hour ahead; Ada makes hers after, dated earlier.
  const ahead = made(cy, 'c1'.repeat(32), now + 3600_000);
  const later = made(ada, 'a2'.repeat(32), now);

  it('is the one the last mark in the order names, however their makers’ clocks dated them', () => {
    const records = [ahead.secret, later.secret, ahead.mark, later.mark];
    expect(currentSecret(records, WS, none, [ahead.mark, later.mark])?.subject).toBe(later.secret.subject);
    expect(currentSecret(records, WS, none, [later.mark, ahead.mark])?.subject).toBe(ahead.secret.subject);
  });

  it('with no order (no base yet, a device joining): the latest by its maker’s clock, as before', () => {
    expect(currentSecret([ahead.secret, later.secret], WS, none, null)?.subject).toBe(ahead.secret.subject);
    expect(currentSecret([], WS, none, null)).toBeNull();
  });

  it('passes over a mark whose maker is out, and a secret its maker is out of', () => {
    const records = [ahead.secret, later.secret];
    expect(currentSecret(records, WS, new Set([hex(ada)]), [ahead.mark, later.mark])?.subject).toBe(ahead.secret.subject);
    // Both makers out: none of theirs.
    expect(currentSecret(records, WS, new Set([hex(ada), hex(cy)]), [ahead.mark, later.mark])).toBeNull();
  });

  it('keeps the one before while the last mark’s secret has not come, and takes it once it has', () => {
    const order = [ahead.mark, later.mark];
    expect(currentSecret([ahead.secret], WS, none, order)?.subject).toBe(ahead.secret.subject);
    expect(currentSecret([ahead.secret, later.secret], WS, none, order)?.subject).toBe(later.secret.subject);
  });

  it('takes a mark only for its own maker’s secret', () => {
    const theirs = signRecord({ kind: 'rekey', workspace: WS, subject: rekeyOf(ahead.secret), at: now + 1 }, bo);
    const records = [ahead.secret, later.secret];
    expect(currentSecret(records, WS, none, [ahead.mark, later.mark, theirs])?.subject).toBe(later.secret.subject);
  });

  it('a workspace from before marks: the latest by the clock, until a secret is made with its mark', () => {
    const old = [made(ada, 'a0'.repeat(32), now - 10_000).secret, made(cy, 'c0'.repeat(32), now + 3600_000).secret];
    expect(currentSecret(old, WS, none, [])?.subject).toBe('c0'.repeat(32));
    const fresh = made(ada, 'a3'.repeat(32), now);
    expect(currentSecret([...old, fresh.secret], WS, none, [fresh.mark])?.subject).toBe('a3'.repeat(32));
  });

  it('a mark made under a later policy counts over one after it in the order that saw less (0903): a secret made before someone was taken out never beats one made after', () => {
    const op = (id: string) => signRecord({ kind: 'policy', workspace: WS, subject: id, at: now }, ada);
    const before = op('aa'.repeat(32));
    const removal = op('bb'.repeat(32));
    // Cy's, made before the removal (its heads say so), reaching the owner's device after Ada's, made after it.
    const after = made(ada, 'a4'.repeat(32), now, [removal.subject]);
    const stale = made(cy, 'c4'.repeat(32), now + 7200_000, [before.subject]);
    expect(currentSecret([after.secret, stale.secret], WS, none, [before, removal, after.mark, stale.mark])?.subject).toBe(after.secret.subject);
    // Both under the same policy: the last in the order, as before.
    const same = made(cy, 'c5'.repeat(32), now, [removal.subject]);
    expect(currentSecret([after.secret, same.secret], WS, none, [before, removal, after.mark, same.mark])?.subject).toBe(same.secret.subject);
    // A mark from before 0903, saying nothing: as under the earliest policy.
    const old = made(cy, 'c6'.repeat(32), now + 7200_000);
    expect(currentSecret([after.secret, old.secret], WS, none, [before, removal, after.mark, old.mark])?.subject).toBe(after.secret.subject);
  });

  it('says a secret was made anew after a revocation where a mark of a device still in follows it in the order', () => {
    const revocation = signRecord({ kind: 'revoke-key', workspace: WS, subject: 'ff'.repeat(32), at: now }, bo);
    const records = [ahead.secret, later.secret];
    expect(secretAnewSince(records, WS, none, [ahead.mark, revocation, later.mark], revocation)).toBe(true);
    // Only one dated ahead, before it in the order: not anew, whatever its date.
    expect(secretAnewSince(records, WS, none, [ahead.mark, revocation], revocation)).toBe(false);
    // After it, by a device now out: not.
    expect(secretAnewSince(records, WS, new Set([hex(ada)]), [ahead.mark, revocation, later.mark], revocation)).toBe(false);
    // With no order: by the clock, as before.
    expect(secretAnewSince(records, WS, none, null, revocation)).toBe(true);
    expect(secretAnewSince([later.secret], WS, none, null, { at: now + 1 })).toBe(false);
  });
});

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('a secret made anew (0517)', () => {
  it('is made with its mark, which names its record and not the secret', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-secret-'));
    dirs.push(dir);
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
    await id.found();
    const value = await id.newSecret();
    const records = await id.records();
    const secret = records.find((r) => r.kind === 'secret' && r.subject === value)!;
    const mark = records.find((r) => r.kind === 'rekey')!;
    expect(mark.subject).toBe(rekeyOf(secret));
    expect(mark.by).toBe(secret.by);
    expect(JSON.stringify(mark)).not.toContain(value);
    expect((await id.workspace())!.secret).toBe(value);
  });
});
