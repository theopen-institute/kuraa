// Sealed refs as a workspace's choice (0868, *Tried first*): said by its genesis as it is founded, and only in a sealed
// workspace; carried when it is founded again; and synced in only with devices that know the way.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { firstState, makeOp, policyOp, stateText, type GenesisState, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { foundedState } from '../src/peers/founding.js';
import { genesisStateOf } from './genesisStateOf.js';
import { minProtocolFor, PROTOCOL, protocolsMeet, SEALED_PROTOCOL, SEALED_REFS_PROTOCOL } from '../src/peers/link.js';
import { evaluate } from './policyOf.js';

const WS = 'cd'.repeat(16);
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

/**
 * A workspace founded by its owner with `state` in its genesis: its policy; `then`, operations after it, each by the
 * owner's device or another's (whose person is not the owner).
 */
function founded(state: (owner: string) => GenesisState, then: { op: PolicyOp; byOwner: boolean }[] = []) {
  const key = crypto.keyPair();
  const other = crypto.keyPair();
  const owner = crypto.keyPair().publicKey.toString('hex');
  const genesis = makeOp(WS, { t: 'genesis', state: state(owner) }, [], key);
  const entries: PolicyEntry[] = [genesis];
  for (const t of then) entries.push(makeOp(WS, t.op, [entries.at(-1)!.id], t.byOwner ? key : other));
  return evaluate(entries, { workspace: WS, pin: genesis.id, personOf: (k) => (k === hex(key) ? owner : k === hex(other) ? 'ab'.repeat(32) : null) });
}

describe('sealed refs, the workspace’s choice (0868)', () => {
  it('is said by the start a sealed workspace is founded with', () => {
    expect(founded((o) => ({ ...firstState(o), sealed: true, sealedRefs: true })).sealedRefs).toBe(true);
    expect(founded((o) => ({ ...firstState(o), sealed: true })).sealedRefs).toBe(false);
  });

  it('is signed as part of the genesis, and only in a sealed workspace', () => {
    const o = 'ef'.repeat(32);
    const on = { ...firstState(o), sealed: true as const, sealedRefs: true as const };
    expect(stateText(on)).toContain('"sealedRefs":true');
    expect(stateText({ ...firstState(o), sealed: true })).not.toContain('sealedRefs');
    const genesis = (state: object) => policyOp.safeParse({ t: 'genesis', state }).success;
    expect(genesis(on)).toBe(true);
    expect(genesis({ ...firstState(o), sealedRefs: true })).toBe(false);
  });

  it('is switched to by the owner’s word alone, in a sealed workspace, once (Tried first 6)', () => {
    const sealed = (o: string) => ({ ...firstState(o), sealed: true as const });
    const op: PolicyOp = { t: 'sealed-refs' };
    expect(founded(sealed, [{ op, byOwner: true }]).sealedRefs).toBe(true);
    expect(founded(sealed, [{ op, byOwner: false }]).sealedRefs).toBe(false);
    expect(founded((o) => firstState(o), [{ op, byOwner: true }]).sealedRefs).toBe(false);
    // Switched, carried on as a genesis that chose it.
    expect(genesisStateOf(founded(sealed, [{ op, byOwner: true }])).sealedRefs).toBe(true);
  });

  it('is carried by a genesis founded again', () => {
    const p = founded((o) => ({ ...firstState(o), sealed: true, sealedRefs: true }));
    expect(genesisStateOf(p).sealedRefs).toBe(true);
    expect(foundedState(p, 'ab'.repeat(32), null).sealedRefs).toBe(true);
    const plain = founded((o) => ({ ...firstState(o), sealed: true }));
    expect(foundedState(plain, 'ab'.repeat(32), null).sealedRefs).toBeUndefined();
  });

  it('turns away a device that does not know the way, in such a workspace alone', () => {
    expect(PROTOCOL).toBeGreaterThanOrEqual(SEALED_REFS_PROTOCOL);
    const sealedOnly = { protocol: SEALED_REFS_PROTOCOL - 1, min: SEALED_PROTOCOL };
    expect(protocolsMeet({ protocol: PROTOCOL, min: minProtocolFor(true, true) }, sealedOnly)).toBe(false);
    expect(minProtocolFor(true, true)).toBeGreaterThanOrEqual(SEALED_REFS_PROTOCOL);
    expect(minProtocolFor(true, true)).toBeGreaterThanOrEqual(minProtocolFor(true));
    expect(minProtocolFor(false, true)).toBe(minProtocolFor(false));
  });
});
