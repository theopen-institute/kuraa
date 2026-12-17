// Sealed refs as a workspace's choice (0868, *Tried first*): said by its start as it is founded, and only in a sealed
// workspace; carried when it is founded again; and synced in only with devices that know the way.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { makeOp, policyOp, startStateText, type PolicyEntry, type StartState } from '../src/peers/policyOps.js';
import { firstState, foundedState, startStateOf } from '../src/peers/start.js';
import { minProtocolFor, PROTOCOL, protocolsMeet, SEALED_PROTOCOL, SEALED_REFS_PROTOCOL } from '../src/peers/link.js';
import { evaluate } from './policyOf.js';

const WS = 'cd'.repeat(16);
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

/** A workspace founded by its owner with `state` as its start: its policy. */
function founded(state: (owner: string) => StartState) {
  const key = crypto.keyPair();
  const owner = crypto.keyPair().publicKey.toString('hex');
  const genesis = makeOp(WS, { t: 'genesis', admins: [owner], legacy: false }, [], key);
  const start = makeOp(WS, { t: 'start', from: genesis.id, state: state(owner) }, [genesis.id], key);
  const entries: PolicyEntry[] = [genesis, start];
  return evaluate(entries, { workspace: WS, pin: start.id, personOf: (k) => (k === hex(key) ? owner : null) });
}

describe('sealed refs, the workspace’s choice (0868)', () => {
  it('is said by the start a sealed workspace is founded with', () => {
    expect(founded((o) => ({ ...firstState(o), sealed: true, sealedRefs: true })).sealedRefs).toBe(true);
    expect(founded((o) => ({ ...firstState(o), sealed: true })).sealedRefs).toBe(false);
  });

  it('is signed as part of the start, and only in a sealed workspace', () => {
    const o = 'ef'.repeat(32);
    const on = { ...firstState(o), sealed: true as const, sealedRefs: true as const };
    expect(startStateText(on)).toContain('"sealedRefs":true');
    expect(startStateText({ ...firstState(o), sealed: true })).not.toContain('sealedRefs');
    const start = (state: object) => policyOp.safeParse({ t: 'start', from: 'aa'.repeat(32), state }).success;
    expect(start(on)).toBe(true);
    expect(start({ ...firstState(o), sealedRefs: true })).toBe(false);
  });

  it('is carried by a fresh start and by a workspace founded again, never switched', () => {
    const p = founded((o) => ({ ...firstState(o), sealed: true, sealedRefs: true }));
    expect(startStateOf(p).sealedRefs).toBe(true);
    expect(foundedState(p, 'ab'.repeat(32), null).sealedRefs).toBe(true);
    const plain = founded((o) => ({ ...firstState(o), sealed: true }));
    expect(foundedState(plain, 'ab'.repeat(32), null).sealedRefs).toBeUndefined();
  });

  it('turns away a device that does not know the way, in such a workspace alone', () => {
    expect(PROTOCOL).toBeGreaterThanOrEqual(SEALED_REFS_PROTOCOL);
    const sealedOnly = { protocol: SEALED_REFS_PROTOCOL - 1, min: SEALED_PROTOCOL };
    expect(protocolsMeet({ protocol: PROTOCOL, min: minProtocolFor(true) }, sealedOnly)).toBe(true);
    expect(protocolsMeet({ protocol: PROTOCOL, min: minProtocolFor(true, true) }, sealedOnly)).toBe(false);
    expect(minProtocolFor(false, true)).toBe(minProtocolFor(false));
  });
});
