// What the network review found, and how it is held to now (docs/decisions/0071-network-review.md):
// records compared by what they say (what a device is served without what it hides: packs.test.ts), grants
// that sign their link's expiry, devices paired only as the admins let them be.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { decodeLink, linkProofFor } from '../src/peers/invite.js';
import { digestOf } from '../src/peers/gossip.js';
import { readHeads } from '../src/peers/link.js';
import { FUTURE_MS, judge, sign, signRecord, signsMessage, vouchMessage } from '../src/peers/records.js';
import { identityId, incept, type KeyEvent } from '../src/peers/kel.js';
import { makeOp } from '../src/peers/policyOps.js';
import { repositoryAt } from '../src/repositoryAt.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-${name}-`));
  dirs.push(d);
  return d;
};
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
/** A device's box key, which its person's statement names (0702): a statement, which alone makes a key a device. */
const BOX = 'cd'.repeat(32);

interface TestIdentity { id: string; key: ReturnType<typeof crypto.keyPair>; events: KeyEvent[] }
function identity(): TestIdentity {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { id: identityId(icp), key, events: [icp] };
}

describe('what a device says', () => {
  it('takes branch names only as git allows them', () => {
    const oid = 'a'.repeat(40);
    expect(readHeads({ main: oid, 'feature/x': oid })).toEqual({ main: oid, 'feature/x': oid });
    for (const bad of ['a b', 'a\nb', 'a\u0000b', 'x..y', '-x', 'a:b', 'a~1', 'a^', 'a?', 'a*', 'a[', 'a\\b', '/a', 'a/', 'a//b', 'a.lock', 'a@{1}']) expect(readHeads({ [bad]: oid })).toBeNull();
  });
});

describe('records, as devices compare them', () => {
  it('one event passed on by two devices is the same records, so neither asks the other for it again and again', () => {
    const p = identity();
    const ws = 'ab'.repeat(16);
    const one = signRecord({ kind: 'key-event', workspace: ws, subject: p.id, event: p.events[0]! }, crypto.keyPair());
    const two = signRecord({ kind: 'key-event', workspace: ws, subject: p.id, event: p.events[0]! }, crypto.keyPair());
    expect(one.sig).not.toBe(two.sig);
    expect(digestOf([one])).toBe(digestOf([two]));
    // Other records, by their signature.
    const a = signRecord({ kind: 'secret', workspace: ws, subject: 'cd'.repeat(32) }, crypto.keyPair());
    expect(digestOf([one, a])).not.toBe(digestOf([one]));
  });

  it('dated far ahead of this device’s clock, waits until it no longer is', () => {
    const by = crypto.keyPair();
    const ws = 'ab'.repeat(16);
    const r = signRecord({ kind: 'secret', workspace: ws, subject: 'ee'.repeat(32), at: Date.now() + 365 * 86_400_000 }, by);
    const standing = { workspace: ws, self: 'ff'.repeat(32), members: new Set([hex(by)]), removed: new Set<string>(), managers: null };
    expect(judge(r, standing)).toBe('wait');
    expect(judge(r, { ...standing, now: r.at - FUTURE_MS + 1 })).toBe('take');
    expect(judge(signRecord({ kind: 'secret', workspace: ws, subject: 'ee'.repeat(32), at: Date.now() + 60_000 }, by), standing)).toBe('take');
  });
});

describe('invites and pairing, under a policy', () => {
  async function workspace() {
    const dir = tmp('net');
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
    const ws = await id.found();
    const ada = identity();
    const adaKey = crypto.keyPair();
    await id.signsWith(adaKey);
    await id.vouch({ name: 'Ada', ...ada.key, id: ada.id, events: ada.events }, adaKey, { box: BOX });
    await id.ensureGenesis(ada.id, adaKey, true);
    return { id, ws, ada, adaKey };
  }

  /** A device's records of itself and its person: its key events, the key it signs with, and that key vouched for. */
  function deviceOf(ws: string, person: TestIdentity, name: string) {
    const device = crypto.keyPair();
    const signing = crypto.keyPair();
    // As a device (0702: its box key named).
    const box = 'cd'.repeat(32);
    const m = vouchMessage(hex(signing), person.id, name, false, box);
    return {
      device,
      signing,
      records: [
        ...person.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: person.id, event: e }, device)),
        signRecord({ kind: 'signs', workspace: ws, subject: hex(signing), proof: sign(signsMessage(hex(device)), signing, 'device') }, device),
        signRecord({ kind: 'vouch', workspace: ws, subject: hex(signing), person: person.id, personKey: hex(person.key), name, proof: sign(m, person.key, 'identity'), keyProof: sign(m, signing, 'device'), box }, device),
      ],
    };
  }

  it('a link’s grant signs when it stops letting people in and who made it: changed after, it lets no one in', async () => {
    const { id, adaKey } = await workspace();
    const l = decodeLink(await id.createLink(1, false, { relays: [], tcp: [] }, { key: adaKey }));
    expect(await id.refuseGrant(l)).toBeNull();
    // Made never to expire, or by another device: the grant no longer holds.
    expect(await id.refuseGrant({ ...l, expires: 0 })).toBe('the link is not signed by the person it names');
    expect(await id.refuseGrant({ ...l, issuer: { key: 'cd'.repeat(32), name: 'x' } })).toBe('the link is not signed by the person it names');
    // A grant naming no key of the link's own (0121), from before, is no longer read (0712); nor a link with none: made by an older kuraa, ask for a new one.
    const g = l.grant!;
    const { linkKey: _key, ...before } = g;
    void _key;
    const old = ['kuraa-grant', l.workspace.id, g.genesis ?? '', l.id, g.group, g.role, l.once ? 'once' : 'anyone'].join('\0');
    expect(await id.refuseGrant({ ...l, grant: { ...before, signature: crypto.sign(Buffer.from(old), adaKey.secretKey).toString('hex') } })).toMatch(/older kuraa/);
    expect(await id.refuseGrant({ ...l, grant: undefined })).toMatch(/older kuraa/);
  });

  it('a device is in once its person came in by an admin’s grant; a member passing on someone’s records says nothing (0072)', async () => {
    const { id, ws, adaKey } = await workspace();
    // Bo: a member, not an admin.
    const boId = identity();
    const bo = deviceOf(ws.id, boId, 'Bo');
    await id.addRemote(hex(bo.device), 'bo');
    await id.takeRecords(bo.records);
    await id.adminOp({ t: 'grant', group: 'workspace', who: boId.id, role: 'member' }, adaKey);
    expect((await id.policy()).role(boId.id)).toBe('member');
    // A device of someone the admins never let in, its records passed on by Bo's: it is not in.
    const mallory = deviceOf(ws.id, identity(), 'Mallory');
    await id.takeRecords(mallory.records);
    expect((await id.members()).map((m) => m.key)).not.toContain(hex(mallory.device));
    // Dee came in by Ada's link (her join, with its grant, signed with her key), a device in having let her in by it: her device is in.
    const deeId = identity();
    const dee = deviceOf(ws.id, deeId, 'Dee');
    const l = decodeLink(await id.createLink(1, true, { relays: [], tcp: [] }, { key: adaKey }));
    const g = l.grant!;
    // With the link's key's word that Dee's signing key is its holder's (0121).
    const joinOp = { t: 'join' as const, group: g.group, role: g.role, link: l.id, once: l.once, granter: g.granter, grant: g.signature, expires: l.expires, issuer: l.issuer.key, linkKey: g.linkKey!, linkProof: linkProofFor(l, hex(dee.signing))! };
    const record = (e: ReturnType<typeof makeOp>) => signRecord({ kind: 'policy', workspace: ws.id, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, dee.device);
    // Not let in by anyone yet: her join, with the grant alone, does not count.
    const early = makeOp(ws.id, joinOp, (await id.policy()).heads, dee.signing);
    await id.takeRecords([...dee.records, record(early)]);
    expect((await id.policy()).role(deeId.id)).toBeNull();
    await id.admit(l.id, hex(dee.signing), adaKey);
    const join = makeOp(ws.id, joinOp, (await id.policy()).heads, dee.signing);
    await id.takeRecords([record(join)]);
    expect((await id.members()).map((m) => m.key)).toContain(hex(dee.device));
    expect((await id.policy()).role(deeId.id)).toBe('member');
    // Her early join, refused where it fell, stays on record, but is not said: what it would have done holds (0883).
    const { clashWords } = await import('../src/peers/clashes.js');
    const policy = await id.policy();
    expect(policy.clashes.map((c) => c.refused)).toEqual(['notLetIn']);
    expect(await clashWords(policy, await id.policyEntries(), (k) => id.personOfKey(k), new Map(), null, (k) => k)).toEqual([]);
  });

  it('a join to change it that did not count is said for a member, not for an admin, who may change it anyway (0890)', async () => {
    const { id, ws, adaKey } = await workspace();
    const { clashWords } = await import('../src/peers/clashes.js');
    const l = decodeLink(await id.createLink(1, false, { relays: [], tcp: [] }, { key: adaKey, group: 'can-change' }));
    const g = l.grant!;
    const said = async () => (await clashWords(await id.policy(), await id.policyEntries(), (k) => id.personOfKey(k), new Map(), null, (k) => k)).map((c) => c.words);
    // Bo, an admin, and Cy, a member, each join by the link, no one having let them in by it: neither join counts.
    for (const [name, role] of [['Bo', 'admin'], ['Cy', 'member']] as const) {
      const person = identity();
      const device = deviceOf(ws.id, person, name);
      await id.takeRecords(device.records);
      await id.adminOp({ t: 'grant', group: 'workspace', who: person.id, role }, adaKey);
      const joinOp = { t: 'join' as const, group: g.group, role: g.role, link: l.id, once: l.once, granter: g.granter, grant: g.signature, expires: l.expires, issuer: l.issuer.key, linkKey: g.linkKey!, linkProof: linkProofFor(l, hex(device.signing))! };
      const join = makeOp(ws.id, joinOp, (await id.policy()).heads, device.signing);
      await id.takeRecords([signRecord({ kind: 'policy', workspace: ws.id, subject: join.id, op: join.op, parents: join.parents, signer: join.signer, proof: join.proof }, device.device)]);
      expect((await id.policy()).role(person.id, 'can-change')).toBeNull();
    }
    expect((await id.policy()).clashes).toHaveLength(2);
    // Bo's is not said: an admin may change it whoever is in the group. Cy's is, the group by what it is, not its id.
    const words = await said();
    expect(words).toHaveLength(1);
    expect(words[0]).toMatch(/joined by an invite link to change it: it did not count/);
    expect(words[0]).not.toMatch(/can-change/);
  });

  it('a new secret is dated after the latest on record, whatever this computer’s clock says', async () => {
    const { id } = await workspace();
    const ahead = Date.now() + 5 * 60_000;
    await id.takeRecords([]);
    await id.decide('secret', 'ee'.repeat(32), { at: ahead });
    const secret = await id.newSecret();
    expect((await id.workspace())!.secret).toBe(secret);
    expect((await id.records()).find((r) => r.kind === 'secret' && r.subject === secret)!.at).toBeGreaterThan(ahead);
  });
});
