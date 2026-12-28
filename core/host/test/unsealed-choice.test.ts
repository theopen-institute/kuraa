// A workspace unsealed by its owner's choice (0914, step 1): said by its genesis as it is founded (`sealed: false`),
// judged as one not sealed, kept so when it is founded again, and sealed by its owner's word alone.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { firstState, makeOp, policyOp, stateText, type GenesisState, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { foundedState } from '../src/peers/founding.js';
import { genesisStateOf } from './genesisStateOf.js';
import { evaluate } from './policyOf.js';

const WS = 'cd'.repeat(16);
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

/** A workspace founded by its owner with `state` in its genesis; `then`, operations after it, by the owner's device or another's. */
function founded(state: (owner: string) => GenesisState, then: { op: PolicyOp; byOwner: boolean }[] = []) {
  const key = crypto.keyPair();
  const other = crypto.keyPair();
  const owner = crypto.keyPair().publicKey.toString('hex');
  const genesis = makeOp(WS, { t: 'genesis', state: state(owner) }, [], key);
  const entries: PolicyEntry[] = [genesis];
  for (const t of then) entries.push(makeOp(WS, t.op, [entries.at(-1)!.id], t.byOwner ? key : other));
  return evaluate(entries, { workspace: WS, pin: genesis.id, personOf: (k) => (k === hex(key) ? owner : k === hex(other) ? 'ab'.repeat(32) : null) });
}

const unsealed = (o: string): GenesisState => ({ ...firstState(o), sealed: false });

describe('unsealed, the owner’s choice (0914)', () => {
  it('is said by the start, apart from a start that says nothing', () => {
    expect(founded(unsealed)).toMatchObject({ sealed: false, unsealed: true });
    expect(founded((o) => firstState(o))).toMatchObject({ sealed: false, unsealed: false });
    expect(founded((o) => ({ ...firstState(o), sealed: true }))).toMatchObject({ sealed: true, unsealed: false });
    expect(stateText(unsealed('ef'.repeat(32)))).toContain('"sealed":false');
    expect(policyOp.safeParse({ t: 'genesis', state: unsealed('ef'.repeat(32)) }).success).toBe(true);
    // Sealing's own are a sealed workspace's.
    expect(policyOp.safeParse({ t: 'genesis', state: { ...unsealed('ef'.repeat(32)), ownerReads: true } }).success).toBe(false);
  });

  it('is sealed by the owner’s word alone, and then stays sealed', () => {
    const op: PolicyOp = { t: 'sealed' };
    expect(founded(unsealed, [{ op, byOwner: false }])).toMatchObject({ sealed: false, unsealed: true });
    const sealed = founded(unsealed, [{ op, byOwner: true }]);
    expect(sealed).toMatchObject({ sealed: true, unsealed: false });
    expect(genesisStateOf(sealed).sealed).toBe(true);
  });

  it('is carried by a genesis founded again', () => {
    const p = founded(unsealed);
    expect(genesisStateOf(p).sealed).toBe(false);
    expect(foundedState(p, 'ab'.repeat(32), null).sealed).toBe(false);
    // One whose start says nothing says nothing again: its owner's device seals it (0778).
    const before = founded((o) => firstState(o));
    expect(genesisStateOf(before).sealed).toBeUndefined();
    expect(foundedState(before, 'ab'.repeat(32), null).sealed).toBeUndefined();
  });
});
