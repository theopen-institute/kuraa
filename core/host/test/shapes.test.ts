// What the shape checks of what devices send each other accept and refuse (0163): policy operations
// (readOp), identity events (readEvent), records (readRecord), branches and device data (readHeads,
// readData). Written against the hand-written checks before they became zod schemas, so the two
// accept and refuse the same. Inputs are as JSON carries them. Where a check is followed by a
// signature, each case is signed as it is, so only the shape decides.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { identityId, incept, readEvent, rotate, type KeyEvent } from '../src/peers/kel.js';
import { makeOp, readOp } from '../src/peers/policyOps.js';
import { readRecord, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { readHeads, readData } from '../src/peers/link.js';
import { readAwareness, writeAwareness } from '../src/peers/rooms.js';

const H = (c: string) => c.repeat(64 / c.length);
const SIG = 'ab'.repeat(64);
const OID = 'c'.repeat(40);
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('readOp', () => {
  const join = { t: 'join', group: 'workspace', role: 'member', link: '0123456789abcdef', once: true, granter: H('a'), grant: SIG, expires: 0, issuer: H('e') };
  const accepted: [string, Record<string, unknown>][] = [
    ['a genesis', { t: 'genesis', state: { owner: H('a'), groups: [['workspace', [[H('a'), 'admin']]]], perms: [], spaces: [], servers: [], dropped: [], cutoffs: [], takenOut: [], publications: [], unpublished: [] } }],
    ['a genesis of the old form (0915)', { t: 'genesis', admins: [H('a')], legacy: false }],
    ['a genesis of the old form naming no one', { t: 'genesis', admins: [], legacy: false }],
    ['a grant', { t: 'grant', group: 'workspace', who: H('b'), role: 'member' }],
    ['a grant of a group into a group', { t: 'grant', group: 'editors', who: 'group:team', role: 'admin' }],
    ['a revoke', { t: 'revoke', group: 'editors', who: H('b') }],
    ['a revoke with a cutoff', { t: 'revoke', group: 'editors', who: H('b'), cutoff: [OID, 'd'.repeat(64)] }],
    ['a revoke with an empty cutoff', { t: 'revoke', group: 'workspace', who: H('b'), cutoff: [] }],
    ['a join', join],
    ['a join that expires', { ...join, expires: Number.MAX_SAFE_INTEGER }],
    ['a join by a link of its own key', { ...join, linkKey: H('f'), linkProof: SIG }],
    ['a server’s join', { ...join, role: 'server', reads: 'all' }],
    ['a server’s join saying nothing of what it reads', { ...join, role: 'server' }],
    ['a rule', { t: 'rule', path: 'dir/', by: [H('a'), 'admins', 'group:x'] }],
    ['a rule on everything naming no one', { t: 'rule', path: '', by: [] }],
    ['a rule on a file', { t: 'rule', path: 'a/b/c.md', by: [H('a')] }],
    ['a space', { t: 'space', id: '0'.repeat(32), audience: [H('a')] }],
    ['a space with a nonce', { t: 'space', id: '0'.repeat(32), audience: ['admins'], nonce: '1'.repeat(32) }],
    ['a permission', { t: 'perm', path: `h:${H('d')}`, write: ['admins'], read: [H('a')], space: '2'.repeat(32) }],
    ['a permission on who writes', { t: 'perm', path: 'a.md', write: [H('a')] }],
    ['a permission taken away', { t: 'perm', path: 'x/' }],
    ['an owner', { t: 'owner', who: H('a') }],
    ['a drop', { t: 'drop', key: H('a') }],
    ['a drop with a cutoff', { t: 'drop', key: H('a'), cutoff: [OID] }],
    ['an unlink', { t: 'unlink', link: 'fedcba9876543210', group: 'workspace' }],
    ['an admit', { t: 'admit', link: 'fedcba9876543210', key: H('a') }],
  ];
  it.each(accepted)('accepts %s, as it is', (_, op) => {
    expect(readOp(json(op))).toEqual(op);
    // What it does not know of, it leaves out.
    expect(readOp(json({ ...op, extra: 1 }))).toEqual(op);
  });

  const refused: [string, unknown][] = [
    ['nothing', null], ['a number', 5], ['a string', 'genesis'], ['a list', []], ['no kind', { admins: [] }],
    ['a kind not known', { t: 'nope' }], ['a seal', { t: 'seal', geneses: [H('a')] }], ['a witness', { t: 'witness', who: H('a'), on: true }],
    ['a verifier', { t: 'verifier', key: H('a'), url: 'https://v.example.org' }],
    ['a genesis with no state', { t: 'genesis' }],
    ['a genesis whose state names no owner', { t: 'genesis', state: { groups: [], perms: [], spaces: [], servers: [], dropped: [], cutoffs: [], takenOut: [], publications: [], unpublished: [] } }],
    ['a genesis unsorted', { t: 'genesis', admins: [H('b'), H('a')], legacy: false }],
    ['a genesis naming one twice', { t: 'genesis', admins: [H('a'), H('a')], legacy: false }],
    ['a genesis naming a group', { t: 'genesis', admins: ['group:x'], legacy: false }],
    ['a legacy genesis', { t: 'genesis', admins: [H('a')], legacy: true }],
    ['a genesis not saying legacy', { t: 'genesis', admins: [H('a')] }],
    ['a genesis with admins not a list', { t: 'genesis', admins: H('a'), legacy: false }],
    ['a genesis naming too many', { t: 'genesis', admins: Array.from({ length: 1001 }, (_, i) => i.toString(16).padStart(64, '0')), legacy: false }],
    ['a grant to a group badly named', { t: 'grant', group: 'Editors', who: H('b'), role: 'member' }],
    ['a grant to a group named too long', { t: 'grant', group: 'a'.repeat(41), who: H('b'), role: 'member' }],
    ['a grant to the admins', { t: 'grant', group: 'workspace', who: 'admins', role: 'member' }],
    ['a grant by email', { t: 'grant', group: 'workspace', who: 'email:bo@uni.edu', role: 'member' }],
    ['a grant as owner', { t: 'grant', group: 'workspace', who: H('b'), role: 'owner' }],
    ['a grant with no role', { t: 'grant', group: 'workspace', who: H('b') }],
    ['a revoke with a short cutoff', { t: 'revoke', group: 'workspace', who: H('b'), cutoff: ['c'.repeat(39)] }],
    ['a revoke with a cutoff unsorted', { t: 'revoke', group: 'workspace', who: H('b'), cutoff: ['d'.repeat(40), OID] }],
    ['a revoke with a cutoff not a list', { t: 'revoke', group: 'workspace', who: H('b'), cutoff: OID }],
    ['a join by a short link', { ...join, link: '0123456789abcde' }],
    ['a join saying once in words', { ...join, once: 'yes' }],
    ['a join by a granter badly written', { ...join, granter: 'zz' }],
    ['a join with a short grant', { ...join, grant: SIG.slice(1) }],
    ['a join with no issuer', { ...join, issuer: undefined }],
    ['a join with no expiry', { ...join, expires: undefined }],
    ['a join with an expiry before 1970', { ...join, expires: -1 }],
    ['a join with an expiry in parts', { ...join, expires: 1.5 }],
    ['a join with an expiry past the safe', { ...join, expires: 2 ** 53 }],
    ['a join with an expiry in words', { ...join, expires: '0' }],
    ['a join with a link key and no proof', { ...join, linkKey: H('f') }],
    ['a join with a proof and no link key', { ...join, linkProof: SIG }],
    ['a join with a link key badly written', { ...join, linkKey: 'f', linkProof: SIG }],
    ['a person’s join saying what it reads', { ...join, reads: 'all' }],
    ['a server’s join reading some', { ...join, role: 'server', reads: 'some' }],
    ['a server’s join to a group', { ...join, role: 'server', group: 'editors' }],
    ['a join as owner', { ...join, role: 'owner' }],
    ['of rules no longer taken (0712)', { t: 'rules', v: 13 }],
    ['a rule on a path from the root', { t: 'rule', path: '/a', by: [] }],
    ['a rule on a path up', { t: 'rule', path: 'a/../b', by: [] }],
    ['a rule on a path with a part empty', { t: 'rule', path: 'a//b', by: [] }],
    ['a rule on a path with a backslash', { t: 'rule', path: 'a\\b', by: [] }],
    ['a rule on a path with a nul', { t: 'rule', path: 'a\0b', by: [] }],
    ['a rule on a path too long', { t: 'rule', path: 'a'.repeat(501), by: [] }],
    ['a rule naming by email', { t: 'rule', path: '', by: ['email:bo@uni.edu'] }],
    ['a rule unsorted', { t: 'rule', path: '', by: ['admins', H('a')] }],
    ['a rule naming whom not as a list', { t: 'rule', path: '', by: 'admins' }],
    ['a space with a short ID', { t: 'space', id: '0'.repeat(31), audience: [H('a')] }],
    ['a space read by no one', { t: 'space', id: '0'.repeat(32), audience: [] }],
    ['a space with a nonce badly written', { t: 'space', id: '0'.repeat(32), audience: [H('a')], nonce: 'x' }],
    ['a permission on a path up', { t: 'perm', path: 'a/../b', write: ['admins'] }],
    ['a permission writable by no one', { t: 'perm', path: 'a.md', write: [] }],
    ['a permission read by no one', { t: 'perm', path: 'a/', read: [] }],
    ['a folder’s space with no readers', { t: 'perm', path: 'a/', write: ['admins'], space: '2'.repeat(32) }],
    ['a folder’s space badly written', { t: 'perm', path: 'a/', read: ['admins'], space: '2' }],
    ['an owner that is a group', { t: 'owner', who: 'group:x' }],
    ['a drop of a key badly written', { t: 'drop', key: 'a' }],
    ['a drop with a cutoff badly written', { t: 'drop', key: H('a'), cutoff: ['x'] }],
    ['an unlink of a link badly written', { t: 'unlink', link: 'x', group: 'workspace' }],
    ['an unlink in a group badly named', { t: 'unlink', link: 'fedcba9876543210', group: '-x' }],
    ['an admit of a key badly written', { t: 'admit', link: 'fedcba9876543210', key: 'A'.repeat(64) }],
  ];
  it.each(refused)('refuses %s', (_, op) => {
    expect(readOp(json(op))).toBeNull();
  });
});

/** What an identity's key signs of an event (kel.ts, body), so a case changed after making it can be signed again. */
const eventBody = (e: Record<string, unknown>) => (e.t === 'icp'
  ? ['kuraa-identity', e.v, e.t, e.key, e.next, e.at]
  : ['kuraa-identity', e.v, e.t, e.id, e.seq, e.prior, e.key, e.next, Array.isArray(e.keep) ? e.keep.join(',') : e.keep, e.at]).join('\0');
const signedAs = (e: Record<string, unknown>, key: { secretKey: Buffer }) => ({ ...e, sig: crypto.sign(Buffer.from(eventBody(e)), key.secretKey).toString('hex') });

describe('readEvent', () => {
  const [k0, k1, k2] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const icp = incept(k0, k1, 1_000);
  const rot = rotate([icp], k1, k2, [H('a'), H('b')], 2_000);
  const icpAs = (change: Record<string, unknown>) => signedAs({ ...icp, ...change }, k0);
  const rotAs = (change: Record<string, unknown>) => signedAs({ ...rot, ...change }, k1);

  const accepted: [string, KeyEvent][] = [
    ['an inception', icp],
    ['an inception made at 0 (from a key kept before identities had logs)', incept(k0, k1, 0)],
    ['a rotation', rot],
    ['a rotation keeping nothing', rotate([icp], k1, k2, [], 3_000)],
  ];
  it.each(accepted)('accepts %s, as it is', (_, e) => {
    expect(readEvent(json(e))).toEqual(e);
    expect(readEvent(json({ ...e, extra: 1 }))).toEqual(e);
  });

  const refused: [string, unknown][] = [
    ['nothing', null], ['a list', []], ['a number', 1],
    ['an inception of another version', icpAs({ v: 2 })],
    ['an inception of a key badly written', icpAs({ key: 'a' })],
    ['an inception committing to a digest badly written', icpAs({ next: 'b' })],
    ['an inception made before 1970', icpAs({ at: -1 })],
    ['an inception made in parts of a millisecond', icpAs({ at: 1.5 })],
    ['an inception made past the safe', icpAs({ at: 2 ** 53 })],
    ['an inception made in words', icpAs({ at: '1000' })],
    ['an inception with a signature badly written', { ...icp, sig: 'ab' }],
    ['an inception signed by another key', signedAs({ ...icp }, k1)],
    ['an event of a kind not known', icpAs({ t: 'trot' })],
    ['a rotation of an identity badly written', rotAs({ id: 'x' })],
    ['a rotation at place 0', rotAs({ seq: 0 })],
    ['a rotation at a place in parts', rotAs({ seq: 1.5 })],
    ['a rotation after an event badly written', rotAs({ prior: 'p' })],
    ['a rotation keeping keys unsorted', rotAs({ keep: [H('b'), H('a')] })],
    ['a rotation keeping a key twice', rotAs({ keep: [H('a'), H('a')] })],
    ['a rotation keeping a key badly written', rotAs({ keep: ['A'.repeat(64)] })],
    ['a rotation keeping too many', rotAs({ keep: Array.from({ length: 1001 }, (_, i) => i.toString(16).padStart(64, '0')) })],
    ['a rotation keeping what is not a list', rotAs({ keep: H('a') })],
    ['a rotation keeping nothing said', rotAs({ keep: undefined })],
  ];
  it.each(refused)('refuses %s', (_, e) => {
    expect(readEvent(json(e))).toBeNull();
  });
});

describe('readRecord', () => {
  const WS = 'ws1';
  const device = crypto.keyPair();
  const signing = crypto.keyPair();
  const [pk, rk] = [crypto.keyPair(), crypto.keyPair()];
  const icp = incept(pk, rk, 5);
  const person = identityId(icp);
  const vm = vouchMessage(hex(signing), person, 'Ada');
  const genesis = makeOp(WS, { t: 'genesis', admins: [person], legacy: false }, [], signing);
  type Body = Parameters<typeof signRecord>[0];
  const bodies: Record<string, Body> = {
    'revoke-link': { kind: 'revoke-link', workspace: WS, subject: '0123456789abcdef', name: 'used' },
    signs: { kind: 'signs', workspace: WS, subject: hex(signing), proof: sign(signsMessage(hex(device)), signing, 'device'), name: 'laptop' },
    vouch: { kind: 'vouch', workspace: WS, subject: hex(signing), person, personKey: hex(pk), name: 'Ada', proof: sign(vm, pk, 'identity'), keyProof: sign(vm, signing, 'device') },
    'revoke-key': { kind: 'revoke-key', workspace: WS, subject: hex(signing), person, personKey: hex(pk), proof: sign(revokeKeyMessage(hex(signing)), pk, 'identity'), heads: [OID], policyHeads: [genesis.id] },
    link: { kind: 'link', workspace: WS, subject: '0123456789abcdef', topic: H('7'), expires: 99 },
    secret: { kind: 'secret', workspace: WS, subject: H('5') },
    rekey: { kind: 'rekey', workspace: WS, subject: H('6') },
    'key-event': { kind: 'key-event', workspace: WS, subject: person, event: icp },
    policy: { kind: 'policy', workspace: WS, subject: genesis.id, op: genesis.op, parents: genesis.parents, signer: genesis.signer, proof: genesis.proof },
    ack: { kind: 'ack', workspace: WS, subject: H('d'), policyHeads: [genesis.id] },
  };
  /** A record as `device` signs it; one whose fields cannot be signed as they are (a list that is not one), signed without them. */
  const made = (b: Body | Record<string, unknown>) => {
    try {
      return json(signRecord({ at: 1_000, ...b } as Body, device));
    } catch {
      const { heads, policyHeads, ...rest } = b as Record<string, unknown>;
      return { ...json(signRecord({ at: 1_000, ...rest } as Body, device)), heads, policyHeads };
    }
  };

  it.each(Object.entries(bodies))('accepts a record of kind %s, as it is', (_, b) => {
    const r = made(b);
    expect(readRecord(r)).toEqual(r);
    expect(readRecord({ ...r, extra: 1 })).toEqual(r);
  });

  it('accepts a link that says no expiry, as one that never expires; a name and proof on any kind; a time in parts', () => {
    const { expires: _e, ...forever } = bodies.link!;
    void _e;
    expect(readRecord(made(forever))).toEqual({ ...made(forever), expires: 0 });
    const secret = made({ ...bodies.secret!, name: 'x', proof: SIG, person: H('1'), keyProof: SIG });
    expect(readRecord(secret)).toEqual(secret);
    const late = made({ ...bodies.secret!, at: 1.5 });
    expect(readRecord(late)).toEqual(late);
  });

  const refused: [string, Record<string, unknown>][] = [
    ['of another version', { ...bodies.secret!, v: 2 }],
    ['of a kind no longer taken (attest)', { ...bodies.secret!, kind: 'attest' }],
    ['of a kind no longer taken (add, 0712)', { ...bodies.secret!, kind: 'add', name: 'desk' }],
    ['of no kind', { ...bodies.secret!, kind: undefined }],
    ['of a workspace not a string', { ...bodies.secret!, workspace: 5 }],
    ['about a subject not a string', { ...bodies.secret!, subject: 5 }],
    ['about a subject badly written', { ...bodies.secret!, subject: 'x' }],
    ['about a link by a device’s key', { ...bodies.link!, subject: H('d') }],
    ['about a device by a link', { ...bodies.signs!, subject: '0123456789abcdef' }],
    ['made at a time in words', { ...bodies.secret!, at: '1000' }],
    ['with a name not a string', { ...bodies.secret!, name: 5 }],
    ['with a proof badly written', { ...bodies.secret!, proof: 'ab' }],
    ['of a person badly written', { ...bodies.secret!, person: 'p' }],
    ['with a key’s proof badly written', { ...bodies.secret!, keyProof: 'ab' }],
    ['naming an identity’s key on a record not a person’s', { ...bodies.secret!, personKey: hex(pk) }],
    ['a person’s, not naming the key that signed it', { ...bodies.vouch!, personKey: undefined }],
    ['a person’s, naming a key badly written', { ...bodies.vouch!, personKey: 'k' }],
    ['carrying an event, not of its kind', { ...bodies.secret!, event: icp }],
    ['of an event, not carrying one', { ...bodies['key-event']!, event: undefined }],
    ['of an event not one', { ...bodies['key-event']!, event: { ...icp, sig: SIG } }],
    ['of an event of another identity', { ...bodies['key-event']!, subject: H('9') }],
    ['carrying an operation, not of its kind', { ...bodies.secret!, op: genesis.op, parents: [], signer: genesis.signer }],
    ['of an operation not one', { ...bodies.policy!, op: { t: 'seal', geneses: [H('a')] } }],
    ['of an operation with parents not a list', { ...bodies.policy!, parents: 'x' }],
    ['of an operation with parents not strings', { ...bodies.policy!, parents: [5] }],
    ['of an operation with no signer', { ...bodies.policy!, signer: undefined }],
    ['of an operation with no proof', { ...bodies.policy!, proof: undefined }],
    ['naming parents, not of an operation', { ...bodies.secret!, parents: [] }],
    ['naming a signer, not of an operation', { ...bodies.secret!, signer: H('a') }],
    ['carrying an attestation', { ...bodies.secret!, attestation: {} }],
    ['carrying heads, not a revocation', { ...bodies.secret!, heads: [OID] }],
    ['a revocation with heads badly written', { ...bodies['revoke-key']!, heads: ['x'] }],
    ['a revocation with too many heads', { ...bodies['revoke-key']!, heads: Array.from({ length: 1001 }, () => OID) }],
    ['a revocation with heads not a list', { ...bodies['revoke-key']!, heads: OID }],
    ['an acknowledgement saying no operations', { ...bodies.ack!, policyHeads: undefined }],
    ['carrying operations held, not a revocation or acknowledgement', { ...bodies.secret!, policyHeads: [genesis.id] }],
    ['an acknowledgement with operations badly written', { ...bodies.ack!, policyHeads: [OID] }],
    ['carrying a topic, not a link', { ...bodies.secret!, topic: H('7') }],
    ['carrying an expiry, not a link', { ...bodies.secret!, expires: 1 }],
    ['a link with no topic', { ...bodies.link!, topic: undefined }],
    ['a link with a topic badly written', { ...bodies.link!, topic: 't' }],
    ['a link that expires before 1970', { ...bodies.link!, expires: -1 }],
    ['a link that expires in parts', { ...bodies.link!, expires: 1.5 }],
    ['a key’s word that it is the device’s, with no proof', { ...bodies.signs!, proof: undefined }],
    ['a revocation not naming its person', { ...bodies['revoke-key']!, person: undefined }],
    ['a vouch with no name', { ...bodies.vouch!, name: undefined }],
    ['a vouch with no key’s proof', { ...bodies.vouch!, keyProof: undefined }],
  ];
  it.each(refused)('refuses one %s', (_, b) => {
    expect(readRecord(made(b))).toBeNull();
  });

  it('refuses what is not a record, or one changed after it was signed', () => {
    for (const v of [null, 5, 'record', [], {}]) expect(readRecord(v)).toBeNull();
    const r = made(bodies.secret!) as MemberRecord;
    expect(readRecord({ ...r, at: 2_000 })).toBeNull();
    expect(readRecord({ ...r, by: 'b' })).toBeNull();
    expect(readRecord({ ...r, sig: 'ab' })).toBeNull();
  });
});

describe('readHeads and readData', () => {
  const accepted: Record<string, string>[] = [{}, { main: OID }, { 'feature/x': 'd'.repeat(64), 'ünï-côde': OID, 'a.b': OID }];
  it.each(accepted)('accept branches %j', (h) => {
    expect(readHeads(json(h))).toEqual(h);
  });
  const badNames = ['', 'a..b', '-a', '/a', 'a/', 'a.lock', 'a//b', 'a@{b', 'a b', 'a~', 'a^', 'a:', 'a?', 'a*', 'a[', 'a\\b', 'a\x7f', 'a\tb', 'a'.repeat(1001)];
  it.each(badNames)('refuse a branch named %j', (name) => {
    expect(readHeads({ [name]: OID })).toBeNull();
  });
  it('refuse what is not branches', () => {
    for (const v of [null, 5, 'main', [OID], { main: 'c'.repeat(39) }, { main: 'C'.repeat(40) }, { main: 5 }]) expect(readHeads(v)).toBeNull();
    expect(readHeads(Object.fromEntries(Array.from({ length: 10_001 }, (_, i) => [`b${i}`, OID])))).toBeNull();
    expect(Object.keys(readHeads(Object.fromEntries(Array.from({ length: 10_000 }, (_, i) => [`b${i}`, OID]))) ?? {})).toHaveLength(10_000);
  });
  it('data: shelf/device key → commit', () => {
    expect(readData({})).toEqual({});
    expect(readData({ [`code/${H('a')}`]: OID })).toEqual({ [`code/${H('a')}`]: OID });
    expect(readData({ [`acme.notes/${H('a')}`]: OID })).toEqual({ [`acme.notes/${H('a')}`]: OID });
    for (const v of [null, 5, [OID], { [H('a')]: OID }, { [`code/${H('a').slice(1)}`]: OID }, { [`code/${H('A')}`]: OID }, { [`Code/${H('a')}`]: OID }, { [`../${H('a')}`]: OID }, { [`code/x/${H('a')}`]: OID }, { main: OID }, { [`code/${H('a')}`]: 'x' }, { [`code/${H('a')}`]: 5 }]) expect(readData(v)).toBeNull();
    expect(readData(Object.fromEntries(Array.from({ length: 10_001 }, (_, i) => [`code/${i.toString(16).padStart(64, '0')}`, OID])))).toBeNull();
  });
});

describe('awareness updates (y-protocols, lib0’s encoding)', () => {
  const entries = [{ id: 1, clock: 0, state: 'null' }, { id: 2 ** 32 - 1, clock: 2 ** 40, state: JSON.stringify({ user: { name: 'Ünïcode 名前' } }) }];
  it('read back as written, and as y-protocols writes them', () => {
    expect(readAwareness(writeAwareness(entries))).toEqual(entries);
    expect(readAwareness(writeAwareness([]))).toEqual([]);
    // One client, id 300, clock 2, state "{}": as y-protocols' encodeAwarenessUpdate writes it.
    expect(readAwareness(new Uint8Array([1, 0xac, 0x02, 2, 2, 0x7b, 0x7d]))).toEqual([{ id: 300, clock: 2, state: '{}' }]);
    expect(writeAwareness([{ id: 300, clock: 2, state: '{}' }])).toEqual(new Uint8Array([1, 0xac, 0x02, 2, 2, 0x7b, 0x7d]));
  });
  it('refuse one cut short, or saying more than it holds, even inside more bytes', () => {
    const whole = writeAwareness(entries);
    for (let n = 1; n < whole.length; n++) expect(readAwareness(whole.subarray(0, n))).toBeNull();
    const inside = new Uint8Array([1, 1, 1, 5, 0x7b, 0x7d, 0x20, 0x20, 0x20]);
    expect(readAwareness(inside.subarray(0, 6))).toBeNull();
    expect(readAwareness(new Uint8Array([1, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x7f]))).toBeNull();
  });
  it('refuse a state that is not UTF-8', () => {
    expect(readAwareness(new Uint8Array([1, 1, 1, 1, 0xff]))).toBeNull();
  });
});
