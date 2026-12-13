// A server's owner and admins (0451): an identity's word for a request, signed over one connection's handshake hash,
// counts on that connection alone; a log older than the server's (a key a recovery replaced) is refused.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { incept, move, resolve, rotate } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { IdentityKeyNeeded, vouchFor, type Person } from '../src/peers/person.js';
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

  it('from a device of yours not keeping the identity: its own key signs, counted while the log keeps its vouch (0473 W1)', async () => {
    const [k0, r1, r2, dev] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const icp = incept(k0, r1);
    const ada: Person = { name: 'Ada', publicKey: k0.publicKey, secretKey: k0.secretKey, id: resolve([icp])!.id, events: [icp] } as Person;
    const devHex = dev.publicKey.toString('hex');
    const vouched = vouchFor(ada, devHex, 'Laptop');
    // The device: the identity's public half and its vouch, no secret of the identity's.
    const laptop = { name: 'Ada', events: [icp], secretKey: null, device: { secretKey: dev.secretKey, vouched } };
    const h = hash();
    const as = identityProof(h, laptop);
    expect(as.device).toEqual(expect.objectContaining({ key: devHex, personKey: k0.publicKey.toString('hex') }));
    const checked = checkIdentity(JSON.parse(JSON.stringify(as)), h)!;
    expect(checked).toEqual(expect.objectContaining({ id: ada.id, name: 'Ada', key: devHex, device: { personKey: k0.publicKey.toString('hex') } }));
    expect(withKnownLog(checked, [icp])).not.toBeNull();
    // Another connection, or the identity's own word read as a device's: nothing.
    expect(checkIdentity(as, hash())).toBeNull();
    expect(checkIdentity({ ...identityProof(h, { name: 'Ada', events: [icp], secretKey: k0.secretKey }), device: as.device }, h)).toBeNull();
    // A vouch for another key, or by a key not the identity's: nothing.
    expect(checkIdentity({ ...as, device: { ...as.device!, key: crypto.keyPair().publicKey.toString('hex') } }, h)).toBeNull();
    const stranger = vouchFor({ ...ada, publicKey: crypto.keyPair().publicKey, secretKey: crypto.keyPair().secretKey }, devHex, 'Laptop');
    expect(checkIdentity(identityProof(h, { ...laptop, device: { secretKey: dev.secretKey, vouched: { ...stranger, personKey: crypto.keyPair().publicKey.toString('hex') } } }), h)).toBeNull();
    // No device vouched for, or one held by a server (a server device): the identity's key is needed.
    expect(() => identityProof(h, { ...laptop, device: null })).toThrow(IdentityKeyNeeded);
    expect(() => identityProof(h, { ...laptop, device: { secretKey: dev.secretKey, vouched: { ...vouched, held: true } } })).toThrow(IdentityKeyNeeded);

    // Moved to another holder keeping the device: still counted.
    const k1 = crypto.keyPair();
    const mov = await move([icp], edSigner(k0), edSigner(k1), [devHex]);
    expect(withKnownLog(checked, [icp, mov])).not.toBeNull();
    // A recovery leaving it out (it was lost): refused, the server knowing the later log.
    const rot = rotate([icp, mov], r1, r2, []);
    expect(withKnownLog(checked, [icp, mov, rot])).toBeNull();
    expect(checkIdentity(identityProof(h, { ...laptop, events: [icp, mov, rot] }), h)).toBeNull();
  });
});
