// A server's owner and admins (0451): an identity's word for a request, signed over one connection's handshake hash,
// counts on that connection alone; a log older than the server's (a key a recovery replaced) is refused.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { incept, rotate } from '../src/peers/kel.js';
import { checkIdentity, identityProof, withKnownLog } from '../src/peers/serverAdd.js';

const hash = () => crypto.randomBytes(32);

describe('an identity’s word to a server (0451)', () => {
  it('counts on the connection it was signed over alone, signed by the identity’s key now', () => {
    const [k0, r1] = [crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, r1);
    const who = { name: 'Ada', events: [icp], secretKey: k0.secretKey };
    const h = hash();
    const as = identityProof(h, who);
    const checked = checkIdentity(JSON.parse(JSON.stringify(as)), h);
    expect(checked).toEqual(expect.objectContaining({ name: 'Ada', key: k0.publicKey.toString('hex') }));
    // Another connection: nothing.
    expect(checkIdentity(as, hash())).toBeNull();
    // Another name than it signed: nothing.
    expect(checkIdentity({ ...as, name: 'Bob' }, h)).toBeNull();
    // Signed by a key not its own: nothing.
    expect(checkIdentity(identityProof(h, { ...who, secretKey: crypto.keyPair().secretKey }), h)).toBeNull();
    expect(checkIdentity(as, null)).toBeNull();
  });

  it('is refused with a log older than the one the server kept: a key a recovery replaced', () => {
    const [k0, r1, r2] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, r1);
    const rot = rotate([icp], r1, r2, []);
    const h = hash();
    // A computer that never heard of the recovery: signs with k0, its log ending at the inception.
    const old = checkIdentity(identityProof(h, { name: 'Ada', events: [icp], secretKey: k0.secretKey }), h)!;
    expect(old).not.toBeNull();
    expect(withKnownLog(old, undefined)).not.toBeNull();
    expect(withKnownLog(old, [icp])).not.toBeNull();
    expect(withKnownLog(old, [icp, rot])).toBeNull();
    // The recovered computer, with the key now: taken, and its log is the longer one.
    const now = checkIdentity(identityProof(h, { name: 'Ada', events: [icp, rot], secretKey: r1.secretKey }), h)!;
    expect(now).not.toBeNull();
    expect(withKnownLog(now, [icp])!.events).toHaveLength(2);
  });
});
