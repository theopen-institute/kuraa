// The signer inside the host answers the shared vectors as libsodium does (0743, step 2), as the app's signer is checked
// to (apps/signer/tests/vectors.rs): what one signs, the other signs alike; what one opens, the other opens.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { InHostSigner, type Role } from '../src/signerCore.js';
import { actOf, actPermits, actWords } from '../src/signerActs.js';

interface Vectors {
  keys: Record<'ada' | 'device' | 'box', { secretKey: string; publicKey: string }>;
  signs: { role: Role; key: 'ada' | 'device'; message: string; signature: string | null }[];
  opens: { sealed: string; plain: string | null }[];
  acts: { act: unknown; words: string; checks: { message: string; permits: boolean }[] }[];
  space: {
    workspace: string;
    space: string;
    later: { key: string; id: string; lockbox: string };
    earlier: { key: string; id: string; ad: string; sealedBack: string };
    block: { place: string; body: string; nonce: string; tag: string; plain: string };
  };
}

const v = JSON.parse(readFileSync(new URL('../../../fixtures/signer/vectors.json', import.meta.url), 'utf8')) as Vectors;
const b = (h: string) => Buffer.from(h, 'hex');

function held(): InHostSigner {
  const s = new InHostSigner();
  for (const k of ['ada', 'device'] as const) expect(s.adopt('sign', b(v.keys[k].secretKey))).toBe(v.keys[k].publicKey);
  expect(s.adopt('box', b(v.keys.box.secretKey), b(v.keys.box.publicKey))).toBe(v.keys.box.publicKey);
  return s;
}

describe('the signers’ shared vectors (0743, step 2)', () => {
  it('signs as libsodium does, and refuses what its role does not sign', () => {
    const s = held();
    for (const ask of v.signs) {
      const signing = () => s.sign(ask.role, v.keys[ask.key].publicKey, b(ask.message)).toString('hex');
      if (ask.signature) expect(signing()).toBe(ask.signature);
      else expect(signing).toThrow(/Not signed/);
    }
  });

  it('opens what was sealed to its box key, and nothing else', () => {
    const s = held();
    for (const o of v.opens) expect(s.open(v.keys.box.publicKey, b(o.sealed))?.toString('hex') ?? null).toBe(o.plain);
  });

  it('holds a key only with its own public half', () => {
    const s = new InHostSigner();
    expect(() => s.adopt('box', b(v.keys.box.secretKey), Buffer.alloc(32, 7))).toThrow(/halves/);
    const wrong = b(v.keys.ada.secretKey);
    wrong[40]! ^= 1;
    expect(() => s.adopt('sign', wrong)).toThrow(/halves/);
  });

  it('opens a space epoch by epoch, from its lockbox, and a block in place', () => {
    const s = held();
    const { workspace: w, space, later, earlier, block } = v.space;
    expect(s.lockboxOpen(v.keys.box.publicKey, b(later.lockbox), w, 'elsewhere', later.id)).toBe(false);
    expect(s.lockboxOpen(v.keys.box.publicKey, b(later.lockbox), w, space, later.id)).toBe(true);
    expect(s.epochOpenBack(later.id, b(earlier.sealedBack), Buffer.from('other'), w, space, earlier.id)).toBe(false);
    expect(s.epochOpenBack(later.id, b(earlier.sealedBack), b(earlier.ad), w, space, earlier.id)).toBe(true);
    const body = b(block.body);
    expect(s.blockOpen(earlier.id, b(block.place), body, { nonce: b(block.nonce), tag: b(block.tag) })).toBe(true);
    expect(body.toString('hex')).toBe(block.plain);
  });

  it('reads the identity’s acts as the app’s signer does (step 5)', () => {
    const own = (k: string) => k === v.keys.device.publicKey;
    for (const a of v.acts) {
      const act = actOf(a.act)!;
      expect(actWords(act)).toBe(a.words);
      expect(a.checks.map((c) => actPermits(act, Buffer.from(c.message, 'hex'), own))).toEqual(a.checks.map((c) => c.permits));
    }
    expect(actOf({ t: 'steal' })).toBeNull();
    expect(actOf({ t: 'add', name: 'x', key: 'not a key' })).toBeNull();
  });
});
