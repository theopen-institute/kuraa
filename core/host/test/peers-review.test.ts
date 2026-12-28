// What a second review of the network found, and how it is held to now: invite
// links unlinked, and joins counted only where a device in let their holder in; only what shows a device
// to be in kept of what it sends before it is; edits passed on judged by whose they are;
// a stream's window held to; links and look-alike paths refused at the gate;
// what a device says on the local network tied to where it says it from.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { PassThrough, duplexPair, type Duplex } from 'node:stream';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import fc from 'fast-check';
import Protomux from 'protomux';
import c from 'compact-encoding';
import type { SwarmConnection } from 'hyperswarm';
import { Identity } from '../src/peers/identity.js';
import { BLOCKED_HERE } from '../src/peers/policyMaking.js';
import { decodeLink, linkProofFor } from '../src/peers/invite.js';
import { WORKSPACE } from '../src/peers/policy.js';
import { makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { evaluateInOrder, type PolicyContext } from '../src/peers/judging.js';
import { foundedState } from '../src/peers/founding.js';
import { evaluate, joinOp } from './policyOf.js';
import { revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage } from '../src/peers/records.js';
import { identityId, incept, type KeyEvent } from '../src/peers/kel.js';
import { PeerLink, ROOM_PROTOCOL, type RoomMessage } from '../src/peers/link.js';
import { checkMessage, STATE_VECTOR_MOST } from '../src/peers/messages.js';
import { PeerNode } from '../src/peers/node.js';
import { PACK_SERVICE } from '../src/peers/packs.js';
import { ROOMS_MOST, Rooms, readAwareness, writeAwareness } from '../src/peers/rooms.js';
import { gate, type GateContext } from '../src/peers/gate.js';
import { lanTag, saidBy } from '../src/peers/lan.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { roomEditText, roomLeadText } from '@kuraa-writer/kernel/signed';
import { personFile } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';

const WS = 'ab'.repeat(16);

/** A room message as a link delivers it (PeerLink.deliver): taken only if it is of its shape (messages.ts, 0613 2D). */
function said(r: Rooms, link: PeerLink, m: Record<string, unknown>): void {
  const checked = checkMessage(m);
  if ('m' in checked) r.message(link, checked.m as RoomMessage);
}
type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
/** A device's box key, which its person's statement names (0702): a statement, which alone makes a key a device. */
const BOX = 'cd'.repeat(32);
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-${name}-`));
  dirs.push(d);
  return d;
};
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/** People for the policy alone: each a signing key, and the identity it is (as vouches would say). */
function people() {
  const keys = new Map<string, string>();
  const person = () => {
    const p = { key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex') };
    keys.set(hex(p.key), p.id);
    return p;
  };
  /** Another key of the same person (a fresh computer of theirs). */
  const another = (p: { id: string }) => {
    const key = crypto.keyPair();
    keys.set(hex(key), p.id);
    return key;
  };
  return { person, another, personOf: (k: string) => keys.get(k) ?? null };
}

describe('invite links in the policy', () => {
  /** Ada's pinned workspace; a link for anyone, its grant signed long ago (expired). As join.ts in the review. */
  function workspace() {
    const p = people();
    const [ada, bo, mal, mal2] = [p.person(), p.person(), p.person(), p.person()];
    const entries: PolicyEntry[] = [];
    const ctx = (): PolicyContext => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf: p.personOf });
    const now = () => evaluate(entries, ctx());
    const add = (op: PolicyOp, by: { key: Key }, parents = op.t === 'genesis' ? [] : now().heads) => {
      const e = makeOp(WS, op, parents, by.key);
      entries.push(e);
      return e;
    };
    const g = add({ t: 'genesis', state: firstState(ada.id) }, ada);
    add({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' }, ada);
    const link = '0123456789abcdef';
    const expires = Date.now() - 30 * 86_400_000;
    const issuer = 'cd'.repeat(32);
    /** The join by it of `who`, its key's word for theirs (0121). */
    const join = (who: { key: Key }): PolicyOp => joinOp(WS, g.id, { signer: hex(who.key), granter: ada.key, link, role: 'member', once: false, issuer, expires });
    /** In the order they were made, as a base appends them (0504). */
    const inMadeOrder = () => evaluateInOrder(entries, ctx());
    return { ada, bo, mal, mal2, entries, now, add, g, link, join, inMadeOrder };
  }

  it('lets no one in by a link unlinked: not someone taken out coming back as another, nor anyone at the same time', () => {
    const w = workspace();
    w.add({ t: 'admit', link: w.link, key: hex(w.mal.key) }, w.ada);
    w.add(w.join(w.mal), w.mal);
    expect(w.now().role(w.mal.id)).toBe('member');
    w.add({ t: 'revoke', group: 'workspace', who: w.mal.id }, w.ada);
    w.add({ t: 'unlink', link: w.link, group: 'workspace' }, w.ada);
    expect(w.now().unlinked.has(w.link)).toBe(true);
    // Mal, as someone new, the same grant, let in after the genesis (all the link says), as if at the same time as the
    // unlink: made after it, a base puts it after it, so not in. (With no base, it falls where its ID puts it among
    // those made since its parents: 0616.)
    const admitted = w.add({ t: 'admit', link: w.link, key: hex(w.mal2.key) }, w.ada, [w.g.id]);
    w.add(w.join(w.mal2), w.mal2, [admitted.id]);
    expect(w.inMadeOrder().role(w.mal2.id)).toBeNull();
    // Nor after it.
    w.add(w.join(w.mal2), w.mal2);
    expect(w.inMadeOrder().role(w.mal2.id)).toBeNull();
  });

  it('keeps those who came in by a link before it was unlinked; an unlink is an admin’s of its group', () => {
    const w = workspace();
    w.add({ t: 'admit', link: w.link, key: hex(w.mal.key) }, w.ada);
    w.add(w.join(w.mal), w.mal);
    // Bo, a member, may not unlink it.
    w.add({ t: 'unlink', link: w.link, group: 'workspace' }, w.bo);
    expect(w.now().unlinked.size).toBe(0);
    w.add({ t: 'unlink', link: w.link, group: 'workspace' }, w.ada);
    expect(w.now().role(w.mal.id)).toBe('member');
  });

  it('counts a join by a grant made since only for whom a device in let in by its link (it checked the link had not expired)', () => {
    const w = workspace();
    // The expired link's grant, alone: no one is let in by it.
    w.add(w.join(w.mal2), w.mal2, [w.g.id]);
    expect(w.now().role(w.mal2.id)).toBeNull();
    // A stranger saying they let someone in does not count.
    const p = people();
    const stranger = p.person();
    w.add({ t: 'admit', link: w.link, key: hex(w.mal2.key) }, stranger);
    w.add(w.join(w.mal2), w.mal2);
    expect(w.now().role(w.mal2.id)).toBeNull();
    // Ada's device let Mal in by it: Mal's join counts; Mal2's, whom it did not, still does not.
    w.add({ t: 'admit', link: w.link, key: hex(w.mal.key) }, w.ada);
    w.add(w.join(w.mal), w.mal);
    expect(w.now().role(w.mal.id)).toBe('member');
    expect(w.now().role(w.mal2.id)).toBeNull();
  });
});

interface TestIdentity { id: string; key: Key; events: KeyEvent[] }
function identity(): TestIdentity {
  const key = crypto.keyPair();
  const icp = incept(key, crypto.keyPair());
  return { id: identityId(icp), key, events: [icp] };
}

/** A device's records of itself and its person: its key events, the key it signs with, and that key vouched for. */
function deviceOf(ws: string, person: TestIdentity, name: string) {
  const device = crypto.keyPair();
  const signing = crypto.keyPair();
  const m = vouchMessage(hex(signing), person.id, name, false, BOX);
  return {
    device,
    signing,
    records: [
      ...person.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: person.id, event: e }, device)),
      signRecord({ kind: 'signs', workspace: ws, subject: hex(signing), proof: sign(signsMessage(hex(device)), signing, 'device') }, device),
      signRecord({ kind: 'vouch', workspace: ws, subject: hex(signing), person: person.id, personKey: hex(person.key), name, proof: sign(m, person.key, 'identity'), keyProof: sign(m, signing, 'device'), box: BOX }, device),
    ],
  };
}

const policyRecord = (ws: string, e: PolicyEntry, by: Key) => signRecord({ kind: 'policy', workspace: ws, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof }, by);

/** A workspace on a device of Ada's, pinned to her genesis. */
async function workspace() {
  const dir = tmp('review');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
  const ws = await id.found();
  const ada = identity();
  const adaKey = crypto.keyPair();
  await id.signsWith(adaKey);
  // As a device (0702: a box key named), so its owner raises the rules to the latest.
  await id.vouch({ name: 'Ada', ...ada.key, id: ada.id, events: ada.events }, adaKey, { box: 'cd'.repeat(32) });
  await id.ensureGenesis(ada.id, adaKey, true);
  return { id, ws, ada, adaKey, dir };
}

describe('what a device not known to be in sends', () => {
  it('a stranger’s genesis, and what she made after it, in its hello’s proof: nothing kept, the workspace still Ada’s', async () => {
    const { id, ws, ada, dir } = await workspace();
    expect((await id.policy()).isAdmin(ada.id)).toBe(true);
    const eve = deviceOf(ws.id, identity(), 'Eve');
    const eveId = (eve.records.find((r) => r.kind === 'vouch')!).person!;
    const g = makeOp(ws.id, { t: 'genesis', state: firstState(eveId) }, [], eve.signing);
    const s = makeOp(ws.id, { t: 'perm', path: '', write: [eveId] }, [g.id], eve.signing);
    const proof = [...eve.records, policyRecord(ws.id, g, eve.device), policyRecord(ws.id, s, eve.device)];
    const before = readFileSync(join(dir, '.git', 'kuraa', 'shared', 'records.json'), 'utf8');
    expect(await id.proven(hex(eve.device), proof)).toEqual([]);
    expect(readFileSync(join(dir, '.git', 'kuraa', 'shared', 'records.json'), 'utf8')).toBe(before);
    // Even taken as a member would pass them on: her genesis is not this workspace's.
    await id.takeRecords(proof);
    const p = await id.policy();
    expect(p.isAdmin(ada.id)).toBe(true);
    expect(p.role(eveId)).toBeNull();
    expect((await id.members()).map((m) => m.key)).not.toContain(hex(eve.device));
  });

  it('of a new device of a person in it, signing with a key of theirs vouched for here already: its word that it does, taken, and it is in (0789; the trial of 0868)', async () => {
    const { id, ws, adaKey } = await workspace();
    // A copy of one of Ada's workspaces on her phone, from a server: a new device key, signing with her key.
    const phone = crypto.keyPair();
    const signs = signRecord({ kind: 'signs', workspace: ws.id, subject: hex(adaKey), proof: sign(signsMessage(hex(phone)), adaKey, 'device') }, phone);
    expect((await id.members()).map((m) => m.key)).not.toContain(hex(phone));
    const kept = await id.proven(hex(phone), [signs]);
    expect(kept.map((r) => r.sig)).toEqual([signs.sig]);
    await id.takeRecords(kept);
    expect((await id.members()).map((m) => m.key)).toContain(hex(phone));
    // A stranger's key, signing with a key no one here vouched for: nothing.
    const eve = crypto.keyPair();
    const eveSigning = crypto.keyPair();
    const eveSigns = signRecord({ kind: 'signs', workspace: ws.id, subject: hex(eveSigning), proof: sign(signsMessage(hex(eve)), eveSigning, 'device') }, eve);
    expect(await id.proven(hex(eve), [eveSigns])).toEqual([]);
  });

  it('of one whose join counts, only what is about it and counts', async () => {
    const { id, ws, adaKey } = await workspace();
    const dee = deviceOf(ws.id, identity(), 'Dee');
    const deeId = dee.records.find((r) => r.kind === 'vouch')!.person!;
    const l = decodeLink(await id.createLink(1, false, { relays: [], tcp: [] }, { key: adaKey }));
    const g = l.grant!;
    const join = makeOp(ws.id, { t: 'join', group: g.group, role: g.role, link: l.id, once: l.once, granter: g.granter, grant: g.signature, expires: l.expires, issuer: l.issuer.key, linkKey: g.linkKey!, linkProof: linkProofFor(l, hex(dee.signing))!, letIn: (await id.letInWord(l.id, hex(dee.signing), adaKey))! }, (await id.policy()).heads, dee.signing);
    // With her proof: an operation of hers that counts for nothing, and someone else's records.
    const junk = makeOp(ws.id, { t: 'perm', path: '', write: [deeId] }, [join.id], dee.signing);
    const other = deviceOf(ws.id, identity(), 'Other');
    const proof = [...dee.records, policyRecord(ws.id, join, dee.device), policyRecord(ws.id, junk, dee.device), ...other.records];
    const kept = await id.proven(hex(dee.device), proof);
    expect(kept.map((r) => r.subject)).toContain(join.id);
    expect(kept.map((r) => r.subject)).not.toContain(junk.id);
    expect(kept.some((r) => other.records.some((o) => o.sig === r.sig))).toBe(false);
    await id.takeRecords(kept);
    expect((await id.members()).map((m) => m.key)).toContain(hex(dee.device));
  });

  // 0136: a device's proof carried every policy operation its key signed: an admin's grants, revokes and rules, with
  // the people and paths they name.
  it('of this device, shows only what puts it in: its key, vouched for, its person, its joins', async () => {
    const { id, ws, adaKey } = await workspace();
    const dee = deviceOf(ws.id, identity(), 'Dee');
    const deeId = dee.records.find((r) => r.kind === 'vouch')!.person!;
    await id.takeRecords(dee.records);
    const grant = makeOp(ws.id, { t: 'grant', group: WORKSPACE, who: deeId, role: 'member' }, (await id.policy()).heads, adaKey);
    await id.decide('policy', grant.id, { op: grant.op, parents: grant.parents, signer: grant.signer, proof: grant.proof });
    const rule = makeOp(ws.id, { t: 'perm', path: 'plans/secret.md', read: [deeId] }, [grant.id], adaKey);
    await id.decide('policy', rule.id, { op: rule.op, parents: rule.parents, signer: rule.signer, proof: rule.proof });
    expect((await id.policy()).role(deeId)).toBe('member');
    const proof = await id.proof();
    expect(proof.filter((r) => r.kind === 'policy')).toEqual([]);
    expect(new Set(proof.map((r) => r.kind))).toEqual(new Set(['signs', 'vouch', 'key-event']));
    expect(JSON.stringify(proof)).not.toContain(deeId);
    expect(JSON.stringify(proof)).not.toContain('plans/secret.md');
  });

  it('revoking a link unlinks it in the policy, so its grant lets no one in, wherever it is checked', async () => {
    const { id, adaKey } = await workspace();
    const l = decodeLink(await id.createLink(null, false, { relays: [], tcp: [] }, { key: adaKey }));
    expect(await id.refuseGrant(l)).toBeNull();
    await id.revokeLink(l.id, adaKey);
    expect((await id.policy()).unlinked.has(l.id)).toBe(true);
    expect(await id.refuseGrant(l)).toBe('the link was revoked');
  });
});

describe('edits passed on in a room', () => {
  const KEY = 'main\0notes.md\0pandoc@1';
  const SESSION = 'the-session';
  const [me, allowed, barred, forwarding, other] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const [ME, ALLOWED, BARRED, FORWARDER, OTHER] = [me, allowed, barred, forwarding, other].map(hex) as [string, string, string, string, string];
  /** Each device's person, as the records say. */
  const PERSON: Record<string, string> = { [ME]: 'p-me', [ALLOWED]: 'p-allowed', [BARRED]: 'p-barred', [FORWARDER]: 'p-forwarder', [OTHER]: 'p-other' };
  const sha = (v: string | Uint8Array) => createHash('sha256').update(v).digest('hex');

  /** An edit signed as a device of this release signs its own (0807). `session`, `workspace`: where not this one's. */
  function signed(by: Key, update: Uint8Array, o: { session?: string; workspace?: string } = {}) {
    return { sig: crypto.sign(Buffer.from(roomEditText(o.workspace ?? WS, o.session ?? SESSION, sha(KEY), sha(update))), by.secretKey) };
  }

  /**
   * This device (`self`) in a room's session, with the devices `inSession` linked to it there. `changes`: what each edit
   * changes, where features keep state in rooms (0082; none: no feature does, and edits are taken as they always were).
   */
  function rooms(o: { self?: Key; inSession?: string[]; changes?: (update: Uint8Array) => { doc: boolean; people: Set<string>; other: boolean } } = {}) {
    const self = o.self ?? me;
    const applied: { peer: string; user: unknown; sync: boolean }[] = [];
    const awareness: Uint8Array[] = [];
    const logs: string[] = [];
    const sent = new Map<string, RoomMessage[]>();
    const listeners: ((name: string, update: Uint8Array, source: unknown) => void)[] = [];
    // This device's own client in the room: id 1.
    const local = writeAwareness([{ id: 1, clock: 1, state: JSON.stringify({ user: { name: 'Ada' } }) }]);
    const room = { name: 'r', key: KEY, path: 'notes.md', branch: 'main', session: SESSION, leading: false, base: null };
    const relay = {
      onUpdate: (fn: (typeof listeners)[number]) => {
        listeners.push(fn);
        return () => undefined;
      },
      onAwareness: () => () => undefined,
      stateVector: () => new Uint8Array(),
      diff: () => null,
      awarenessState: () => local,
      whatChanged: (_name: string, update: Uint8Array) => o.changes?.(update) ?? null,
      applyPeerUpdate: (_name: string, _update: Uint8Array, peer: string, user: unknown, s: { sync?: boolean } = {}) => applied.push({ peer, user, sync: !!s.sync }),
      applyPeerAwareness: (_name: string, update: Uint8Array) => awareness.push(update),
      removePeerAwareness: () => undefined,
    };
    const host = {
      sessionRelay: relay, roomView: () => room, liveRoom: () => room, liveRooms: () => [room], spaceOf: () => null, roomHolds: () => undefined,
      leadingChanged: () => undefined, timings: { rejoinMs: 60_000, idleCommitMs: 60_000, dropMs: 60_000 }, log: (m: string) => logs.push(m),
      roomContributors: () => [], addContributors: () => undefined, commitSoon: () => undefined,
      features: { keepsRoomState: () => !!o.changes, person: () => null },
    };
    const links = new Map<string, PeerLink>();
    const link = (key: string) => {
      const l = { key, accepted: true, closed: false, remote: key.slice(0, 4), hello: { workspace: WS, rooms: ROOM_PROTOCOL }, sendRoom: (m: RoomMessage) => void (m.op === 'update' && sent.set(key, [...(sent.get(key) ?? []), m])) } as unknown as PeerLink;
      links.set(key, l);
      return l;
    };
    // Devices out of the workspace (0072), their links being let go of.
    const out = new Set<string>();
    const node = {
      links,
      ws: { id: WS },
      myKey: hex(self),
      key: self,
      mayWrite: (k: string) => k !== BARRED,
      mayReadSpace: () => true,
      isOut: (k: string) => out.has(k),
      listeningOut: () => false,
      personOfDevice: (k: string) => PERSON[k] ?? null,
      identity: { personOf: async (k: string) => ({ key: k, name: `person ${PERSON[k]}` }) },
    };
    const r = new Rooms(host as never, node as never);
    const inSession = (key: string) => {
      const l = link(key);
      said(r, l, { type: 'room', op: 'open', key: KEY, session: SESSION, sv: new Uint8Array() });
      sent.delete(key);
      return l;
    };
    const forwarder = inSession(FORWARDER);
    for (const k of o.inSession ?? []) inSession(k);
    /** This device's room changed (its relay's update), as `source` says. */
    const changed = (update: Uint8Array, source: unknown) => {
      for (const fn of listeners) fn('r', update, source);
    };
    return { r, applied, awareness, forwarder, links, inSession, out, sent, logs, changed };
  }

  // The audit of 2026-12: someone taken out on this device kept the link they had to it, and their device went on
  // being sent the room's edits and having its own taken.
  it('takes a view of a device of the session from it, or passed on by one that may change the document; not from one that only reads (0975, PA-6)', () => {
    const { r, inSession, forwarder, links } = rooms({ inSession: [ALLOWED] });
    const reader = inSession(BARRED);
    const views = () => (r as unknown as { local: Map<string, { views: Map<string, { seq: number; holds: boolean }> }> }).local.get(KEY)?.views;
    const view = (device: string, seq: number, holds: boolean) => ({ device, seq, sees: [ME, FORWARDER], holds });
    // A reader saying a writer holds the lead, or that one that holds it does not: neither kept.
    said(r, reader, { type: 'room', op: 'views', key: KEY, session: SESSION, views: [view(ALLOWED, 99, true), view(OTHER, 99, false)] });
    said(r, reader, { type: 'room', op: 'view', key: KEY, session: SESSION, ...view(OTHER, 100, true) });
    expect(views()?.has(ALLOWED)).toBe(false);
    expect(views()?.has(OTHER)).toBe(false);
    // The device itself, and a writer of the session passing another's on: kept.
    said(r, forwarder, { type: 'room', op: 'view', key: KEY, session: SESSION, ...view(OTHER, 1, true) });
    said(r, links.get(ALLOWED)!, { type: 'room', op: 'views', key: KEY, session: SESSION, views: [view(ALLOWED, 1, false)] });
    expect(views()?.get(OTHER)?.holds).toBe(true);
    expect(views()?.get(ALLOWED)?.seq).toBe(1);
  });

  it('takes nothing from a device out of the workspace', () => {
    const { r, applied, forwarder, out } = rooms();
    out.add(FORWARDER);
    const update = new Uint8Array([1]);
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update, origin: ALLOWED, ...signed(allowed, update) });
    expect(applied).toEqual([]);
    r.close();
  });

  it('takes an edit passed on only as signed by the device it was made on, which may change the document too; credits whom the records say', async () => {
    const { r, applied, forwarder, logs } = rooms();
    const [one, two] = [new Uint8Array([1]), new Uint8Array([2])];
    // Said to be another's, and not signed by it (0807): not taken.
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: one, origin: ALLOWED });
    expect(applied).toEqual([]);
    expect(logs.at(-1)).toMatch(/not signed by it.*not taken/);
    // Signed by a device that may not change it (0066): not taken.
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: one, origin: BARRED, ...signed(barred, one) });
    expect(applied).toEqual([]);
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: one, origin: ALLOWED, ...signed(allowed, one), by: { name: 'The Queen', email: 'queen@example.org', color: '#f00' } });
    expect(applied).toHaveLength(1);
    expect(applied[0]!.peer).toBe(`${FORWARDER}>${ALLOWED}`);
    expect(applied[0]!.user).not.toMatchObject({ name: 'The Queen' });
    expect(applied[0]!.user).not.toMatchObject({ email: 'queen@example.org' });
    // Once the records are read: the person whose device it was made on.
    await new Promise((res) => setTimeout(res, 10));
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: two, origin: ALLOWED, ...signed(allowed, two), by: { name: 'The Queen', email: 'queen@example.org', color: '#f00' } });
    expect(applied[1]!.user).toMatchObject({ name: 'person p-allowed', email: '' });
    r.close();
  });

  // 0792 F8: the maker of a person's notes in a room (0082) was the device the one passing an edit on named, so a
  // writer could put notes under another writer's name, and that writer's own devices wrote them into their file.
  it('refuses a writer passing on its own edit as another writer’s (0807)', () => {
    // The edit holds notes of Allowed's person, and nothing of the document.
    const theirs = new Uint8Array([7]);
    const { r, applied, forwarder } = rooms({ changes: () => ({ doc: false, people: new Set([PERSON[ALLOWED]!]), other: false }) });
    // Unsigned, signed by itself, or said as its own: none taken.
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: theirs, origin: ALLOWED });
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: theirs, origin: ALLOWED, ...signed(forwarding, theirs) });
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: theirs, ...signed(forwarding, theirs) });
    // Allowed's own, signed in another session or another workspace: not this one's.
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: theirs, origin: ALLOWED, ...signed(allowed, theirs, { session: 'another-session' }) });
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: theirs, origin: ALLOWED, ...signed(allowed, theirs, { workspace: 'cd'.repeat(16) }) });
    expect(applied).toEqual([]);
    // Allowed's own, signed by it, passed on by the writer: taken, as Allowed's.
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: theirs, origin: ALLOWED, ...signed(allowed, theirs) });
    expect(applied).toEqual([{ peer: `${FORWARDER}>${ALLOWED}`, user: expect.anything(), sync: false }]);
    r.close();
  });

  it('takes an edit passed on as its origin’s exactly where that device signed it, in this session, and may change the document (0807)', () => {
    const devices = { [ALLOWED]: allowed, [BARRED]: barred, [FORWARDER]: forwarding, [OTHER]: other } as Record<string, Key>;
    const key = fc.constantFrom(ALLOWED, BARRED, FORWARDER, OTHER);
    // An edit, the device it is said to be made on (none: the one passing it on), who signed it, and in which session.
    fc.assert(fc.property(fc.uint8Array({ minLength: 1, maxLength: 64 }), fc.option(key, { nil: undefined }), fc.option(key, { nil: undefined }), fc.boolean(), (update, origin, signer, sameSession) => {
      const { r, applied, forwarder } = rooms({ inSession: [OTHER] });
      const sig = signer ? signed(devices[signer]!, update, sameSession ? {} : { session: 'elsewhere' }).sig : undefined;
      said(r, forwarder, { type: 'room', op: 'update', key: KEY, update, ...(origin ? { origin } : {}), ...(sig ? { sig } : {}) });
      const maker = origin ?? FORWARDER;
      const proven = maker === FORWARDER || (signer === maker && sameSession);
      expect(applied.length, `made on ${maker.slice(0, 4)}, signed by ${signer?.slice(0, 4)}, same session ${sameSession}`).toBe(proven && maker !== BARRED ? 1 : 0);
      r.close();
    }), { numRuns: 200 });
  });

  it('passes an edit on once, as it came, signed, to the others of the session: not back, nor to the device it was made on', () => {
    const { r, applied, forwarder, sent, links } = rooms({ inSession: [OTHER, ALLOWED] });
    const update = new Uint8Array([3, 1, 4]);
    const edit = { type: 'room', op: 'update', key: KEY, update, origin: ALLOWED, ...signed(allowed, update) };
    said(r, forwarder, edit);
    expect(applied).toHaveLength(1);
    expect(sent.get(OTHER)).toEqual([{ ...edit, by: null }]);
    expect(sent.get(FORWARDER)).toBeUndefined();
    expect(sent.get(ALLOWED)).toBeUndefined();
    // The same edit again, through another: neither taken nor passed on again.
    said(r, links.get(OTHER)!, edit);
    expect(applied).toHaveLength(1);
    expect(sent.get(OTHER)).toHaveLength(1);
    expect(sent.get(FORWARDER)).toBeUndefined();
    r.close();
  });

  it('signs its own edits, so that a device it reaches through another takes them as its (0807)', () => {
    const here = rooms({ inSession: [OTHER] });
    const update = new Uint8Array([9, 9]);
    here.changed(update, { from: 'client', user: { name: 'Ada', email: '', color: '#0a0' } });
    const m = here.sent.get(OTHER)![0] as unknown as Record<string, unknown>;
    expect(m).toMatchObject({ op: 'update', update, sig: expect.any(Uint8Array) });
    expect(m.origin).toBeUndefined();
    // Another device, which hears it through the forwarder: taken as this device's.
    const there = rooms({ self: other });
    said(there.r, there.forwarder, { ...m, origin: ME });
    expect(there.applied).toEqual([{ peer: `${FORWARDER}>${ME}`, user: expect.anything(), sync: false }]);
    // Changed in passing (or another edit under its signature): not taken.
    said(there.r, there.forwarder, { ...m, origin: ME, update: new Uint8Array([9, 8]) });
    expect(there.applied).toHaveLength(1);
    here.r.close();
    there.r.close();
  });

  it('passes a sync’s changes on as a sync’s, judged as from the device passing them on, never as anyone’s own (0807)', () => {
    const notes = new Uint8Array([7]);
    const { r, applied, forwarder, sent, changed, inSession } = rooms({ inSession: [OTHER], changes: (u) => (u[0] === 7 ? { doc: false, people: new Set([PERSON[ALLOWED]!]), other: false } : { doc: true, people: new Set(), other: false }) });
    // Taken whole from a writer, as a sync is: shown, written into no one's file (applied as a sync), credited to no one.
    said(r, forwarder, { type: 'room', op: 'update', key: KEY, update: notes, sync: true });
    expect(applied).toEqual([{ peer: FORWARDER, user: null, sync: true }]);
    // From a device that may not change the document, its changes to it: not taken.
    said(r, inSession(BARRED), { type: 'room', op: 'update', key: KEY, update: new Uint8Array([1]), sync: true });
    expect(applied).toHaveLength(1);
    // A sync's changes here, passed on as a sync's: to the others, not to the device they came from.
    changed(notes, { from: 'peer', peer: FORWARDER, user: null, sync: true });
    expect(sent.get(OTHER)).toEqual([{ type: 'room', op: 'update', key: KEY, update: notes, sync: true }]);
    expect(sent.get(FORWARDER)).toBeUndefined();
    // An edit from another device: passed on as it came (above), not as the relay says it changed the room.
    changed(notes, { from: 'peer', peer: `${FORWARDER}>${ALLOWED}`, user: null });
    expect(sent.get(OTHER)).toHaveLength(1);
    r.close();
  });

  it('lets a device set where people are only for clients it brought, not this device’s own or another’s', () => {
    const { r, awareness, forwarder, inSession } = rooms();
    const update = writeAwareness([{ id: 1, clock: 9, state: JSON.stringify({ user: { name: 'Not Ada' } }) }, { id: 7, clock: 1, state: JSON.stringify({ user: { name: 'Bo' } }) }]);
    said(r, forwarder, { type: 'room', op: 'awareness', key: KEY, update });
    expect(awareness.map((u) => readAwareness(u)!.map((e) => e.id))).toEqual([[7]]);
    said(r, inSession(OTHER), { type: 'room', op: 'awareness', key: KEY, update: writeAwareness([{ id: 7, clock: 2, state: 'null' }]) });
    expect(awareness).toHaveLength(1);
    r.close();
  });

  // 0792 F9 (0136's open item): a `base` said a state vector of any size, kept from each writer and in each commit said.
  it('takes a commit said with a state vector no larger than any session has, and none larger (0807)', () => {
    const { r, forwarder } = rooms();
    const holds: unknown[] = [];
    (r as unknown as { host: { roomHolds: (...a: unknown[]) => void } }).host.roomHolds = (...a) => holds.push(a);
    const commit = 'c0'.repeat(20);
    said(r, forwarder, { type: 'room', op: 'base', key: KEY, session: SESSION, commit, sv: new Uint8Array(STATE_VECTOR_MOST + 1), id: 'b1' });
    said(r, forwarder, { type: 'room', op: 'base', key: KEY, session: SESSION, commit, at: new Uint8Array(STATE_VECTOR_MOST + 1), id: 'b2' });
    expect(holds).toEqual([]);
    said(r, forwarder, { type: 'room', op: 'base', key: KEY, session: SESSION, commit, sv: new Uint8Array([1, 2]), id: 'b3' });
    expect(holds).toHaveLength(1);
    r.close();
  });
});

// 0136: a device let in could say it opened rooms without end, each kept here while it stayed connected.
describe('the rooms a device says it has open', () => {
  // The audit of 2026-12: a device taken out was still sent the room's edits on the link it had.
  it('do not count a device out of the workspace among those with a document open', () => {
    const host = { sessionRelay: { onUpdate: () => () => undefined, onAwareness: () => () => undefined }, liveRoom: () => null, spaceOf: () => null };
    const link = { key: '2'.repeat(64), accepted: true, closed: false, remote: 'bo', hello: { workspace: WS, rooms: ROOM_PROTOCOL }, sendRoom: () => true } as unknown as PeerLink;
    const out = new Set<string>();
    const node = { links: new Map([[link.key, link]]), ws: { id: WS }, myKey: '1'.repeat(64), mayWrite: () => true, mayReadSpace: () => true, isOut: (k: string) => out.has(k), listeningOut: () => false };
    const r = new Rooms(host as never, node as never);
    said(r, link, { type: 'room', op: 'open', key: 'main\0notes.md\0pandoc@1', session: 's', sv: new Uint8Array() });
    expect(r.devicesWith('notes.md')).toEqual([link]);
    out.add(link.key);
    expect(r.devicesWith('notes.md')).toEqual([]);
  });

  it('are counted up to a number no one has open, and the rest not kept; one closed makes room for another', () => {
    const host = { sessionRelay: { onUpdate: () => () => undefined, onAwareness: () => () => undefined }, liveRoom: () => null, spaceOf: () => null };
    const link = { key: '2'.repeat(64), accepted: true, closed: false, remote: 'bo', hello: { workspace: WS, rooms: ROOM_PROTOCOL }, sendRoom: () => true } as unknown as PeerLink;
    const node = { links: new Map([[link.key, link]]), ws: { id: WS }, myKey: '1'.repeat(64), mayWrite: () => true, mayReadSpace: () => true, isOut: () => false, listeningOut: () => false };
    const r = new Rooms(host as never, node as never);
    const opened: string[] = [];
    r.onOpened = (_link, path) => opened.push(path);
    const key = (i: number) => `main\0made-up/${i}.md\0pandoc@1`;
    for (let i = 0; i < ROOMS_MOST + 50; i++) said(r, link, { type: 'room', op: 'open', key: key(i), session: 's', sv: new Uint8Array() });
    expect(opened).toHaveLength(ROOMS_MOST);
    expect(r.devicesWith('made-up/0.md')).toEqual([link]);
    expect(r.devicesWith(`made-up/${ROOMS_MOST + 49}.md`)).toEqual([]);
    // One it has open already is still heard of (another session of it).
    said(r, link, { type: 'room', op: 'open', key: key(0), session: 't', sv: new Uint8Array() });
    expect(r.devicesWith('made-up/0.md')).toEqual([link]);
    // And one closed, the next opened is counted.
    said(r, link, { type: 'room', op: 'close', key: key(1) });
    said(r, link, { type: 'room', op: 'open', key: key(ROOMS_MOST + 49), session: 's', sv: new Uint8Array() });
    expect(r.devicesWith(`made-up/${ROOMS_MOST + 49}.md`)).toEqual([link]);
    // A key or a session's id longer than any made: not kept.
    said(r, link, { type: 'room', op: 'close', key: key(2) });
    said(r, link, { type: 'room', op: 'open', key: `main\0${'x'.repeat(20_000)}.md\0pandoc@1`, session: 's', sv: new Uint8Array() });
    said(r, link, { type: 'room', op: 'open', key: key(2), session: 's'.repeat(1000), sv: new Uint8Array() });
    expect(r.devicesWith(`${'x'.repeat(20_000)}.md`)).toEqual([]);
    expect(r.devicesWith('made-up/2.md')).toEqual([]);
  }, 20_000);
});

// 0613 L15: a room's `lead` and `pass` were taken from any writer as they said whom they came from, so a writer could
// say the holder handed the lead to another, and the session had two holders. Now taken from that device itself, or
// signed by it, however far passed on through the session (0246).
describe('the lead of a room handed on', () => {
  const KEY = 'main\0notes.md\0pandoc@1';
  const SESSION = 'the-session';

  function rooms() {
    const me = crypto.keyPair();
    const holder = crypto.keyPair();
    const writer = crypto.keyPair();
    const logs: string[] = [];
    const room = { name: 'r', key: KEY, seed: 's', path: 'notes.md', branch: 'main', session: SESSION, leading: false };
    const relay = { onUpdate: () => () => undefined, onAwareness: () => () => undefined, stateVector: () => null };
    const host = {
      sessionRelay: relay, roomView: () => room, liveRoom: () => room, liveRooms: () => [room], spaceOf: () => null, roomHolds: () => undefined,
      leadingChanged: () => undefined, timings: { rejoinMs: 60_000, idleCommitMs: 60_000, dropMs: 60_000 }, log: (m: string) => logs.push(m),
      features: { keepsRoomState: () => false, person: () => null }, roomContributors: () => [], addContributors: () => undefined, commitSoon: () => undefined,
    };
    const links = new Map<string, PeerLink>();
    const link = (key: string) => {
      const l = { key, accepted: true, closed: false, remote: key.slice(0, 4), hello: { workspace: WS, rooms: ROOM_PROTOCOL }, sendRoom: () => true } as unknown as PeerLink;
      links.set(key, l);
      return l;
    };
    const node = { links, ws: { id: WS }, myKey: hex(me), key: me, mayWrite: () => true, mayReadSpace: () => true, isOut: () => false, listeningOut: () => false, identity: { personOf: async () => null } };
    const r = new Rooms(host as never, node as never);
    // A writer of the session, linked to this device; the holder, not: what it says comes through the writer.
    const through = link(hex(writer));
    said(r, through, { type: 'room', op: 'open', key: KEY, seed: 's', session: SESSION, sv: new Uint8Array() });
    const granted = () => !!(r as unknown as { local: Map<string, { granted: boolean }> }).local.get(KEY)?.granted;
    return { r, me, holder, writer, through, logs, granted };
  }

  const leadText = (id: string, from: string, to: string) => Buffer.from(roomLeadText(SESSION, id, from, to, '', ''));

  it('is not taken from a writer saying the holder handed it to this device', () => {
    const { r, me, holder, writer, through, logs, granted } = rooms();
    // Unsigned, and signed by the writer passing it on, not by the holder it names.
    said(r, through, { type: 'room', op: 'lead', key: KEY, session: SESSION, id: 'forged-1', from: hex(holder), to: hex(me) });
    said(r, through, { type: 'room', op: 'lead', key: KEY, session: SESSION, id: 'forged-2', from: hex(holder), to: hex(me), sig: sign(leadText('forged-2', hex(holder), hex(me)), writer, 'device') });
    expect(granted()).toBe(false);
    expect(logs.filter((m) => /not signed by it/.test(m))).toHaveLength(2);
  });

  it('is taken as the holder signed it, passed on by another device of the session', () => {
    const { r, me, holder, through, logs, granted } = rooms();
    said(r, through, { type: 'room', op: 'lead', key: KEY, session: SESSION, id: 'real', from: hex(holder), to: hex(me), sig: sign(leadText('real', hex(holder), hex(me)), holder, 'device') });
    expect(granted()).toBe(true);
    expect(logs.some((m) => /handed to this device/.test(m))).toBe(true);
  });

  it('is taken from the holder itself, signed or not (a device of the release before)', () => {
    const { r, me, holder, granted } = rooms();
    const direct = { key: hex(holder), accepted: true, closed: false, remote: 'hold', hello: { workspace: WS, rooms: ROOM_PROTOCOL }, sendRoom: () => true } as unknown as PeerLink;
    said(r, direct, { type: 'room', op: 'open', key: KEY, seed: 's', session: SESSION, sv: new Uint8Array() });
    said(r, direct, { type: 'room', op: 'lead', key: KEY, session: SESSION, id: 'old', from: hex(holder), to: hex(me) });
    expect(granted()).toBe(true);
  });
});

describe('a stream between devices', () => {
  it('is closed when the other end sends past its window, not piled up here', async () => {
    const [x, y] = duplexPair();
    const a = new PeerLink(Object.assign(x, { remotePublicKey: Buffer.alloc(32, 1), publicKey: Buffer.alloc(32, 2) }) as unknown as SwarmConnection, () => undefined);
    // Let in (node.ts, at its hello): a stream is opened for no other (0136).
    a.letIn();
    let served: Duplex | null = null;
    a.onGit((_service, _protocol, stream) => (served = stream));
    // The other end, by hand: it asks for a stream, then sends 4 MiB without waiting for what it is told was taken.
    const mux = Protomux.from(y);
    const channel = mux.createChannel({ protocol: 'kuraa/git/1', id: Buffer.alloc(16, 3) })!;
    const request = channel.addMessage({ encoding: c.json, onmessage: () => undefined });
    const data = channel.addMessage({ encoding: c.buffer, onmessage: () => undefined });
    channel.addMessage({ encoding: c.buffer, onmessage: () => undefined });
    // What it is told was taken: not waited for.
    channel.addMessage({ encoding: c.uint, onmessage: () => undefined });
    channel.open();
    request.send({ service: 'git-upload-pack', protocol: '' });
    for (let i = 0; i < 100 && !served; i++) await new Promise((r) => setTimeout(r, 10));
    expect(served).not.toBeNull();
    const stream = served as unknown as Duplex;
    for (let i = 0; i < 64; i++) data.send(Buffer.alloc(64 * 1024, 7));
    for (let i = 0; i < 200 && !stream.destroyed; i++) await new Promise((r) => setTimeout(r, 10));
    expect(stream.destroyed).toBe(true);
    // Taken here meanwhile: about the window, not all it sent.
    expect(stream.readableLength).toBeLessThan(3 * 1024 * 1024);
    a.close();
    y.destroy();
  });

  // The audit of 2026-12: each git stream a device let in asked for ran a git upload-pack, as many at once as it asked;
  // and one taken out kept fetching on the link it had. Since 0804 a device serves its packs alone, and git's fetch not.
  it('serves a few packs for a device at once, the rest refused saying why (0901); none for one out of the workspace, nor git\'s fetch', async () => {
    const dir = tmp('serve');
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'Base');
    const node = new PeerNode({ dir, git: repositoryAt(dir), stateDir: join(dir, '.git', 'kuraa'), branch: async () => 'main', keys: new PersonKeys(personFile()), log: () => undefined });
    const serve = (key: string, service = PACK_SERVICE) => {
      const stream = new PassThrough();
      (node as unknown as { serveGit(l: unknown, s: string, p: string, d: Duplex): void }).serveGit({ key, accepted: true }, service, '', stream);
      return stream;
    };
    // Refused saying why (0901): its stream ended with a frame saying so, as each service's asking end reads it.
    const said = (s: PassThrough) => {
      if (!s.writableEnded) return null;
      const b = s.read() as Buffer | null;
      return b ? (JSON.parse(b.subarray(4, 4 + b.readUInt32BE(0)).toString('utf8')) as { error?: string }).error ?? null : null;
    };
    const bo = 'b'.repeat(64);
    // Git's own fetch: refused at once.
    expect(serve(bo, 'git-upload-pack').destroyed).toBe(true);
    const streams = Array.from({ length: 6 }, () => serve(bo));
    expect(streams.map((s) => s.writableEnded)).toEqual([false, false, false, false, false, true]);
    expect(said(streams[5]!)).toMatch(/busy: 5 fetches of yours are going already/);
    // Another device's not counted against them.
    const cy = serve('c'.repeat(64));
    expect(cy.destroyed).toBe(false);
    // One done, another may begin.
    streams[0]!.destroy();
    let again = serve(bo);
    for (let i = 0; i < 200 && again.writableEnded; i++) {
      await new Promise((r) => setTimeout(r, 10));
      again = serve(bo);
    }
    expect(again.writableEnded).toBe(false);
    // A device out of the workspace (0072), its link being let go of: nothing served it.
    (node as unknown as { membership: { removedKeys: Set<string> } }).membership.removedKeys = new Set(['d'.repeat(64)]);
    expect(said(serve('d'.repeat(64)))).toBe('your device is out of the workspace');
    for (const s of [...streams, cy, again]) s.destroy();
  });
});

describe('the gate, on what a commit brings', () => {
  function repo() {
    const dir = tmp('gate');
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test');
    git(dir, 'config', 'user.email', 'test@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Base');
    return { dir, git: repositoryAt(dir), base: git(dir, 'rev-parse', 'HEAD') };
  }

  /** A commit on `parent` with these entries added (mode, path, text), made with git's plumbing (as any device could). */
  function commitOf(dir: string, parent: string, entries: [string, string, string][]): string {
    const index = join(dir, '.git', `index-${Math.random().toString(16).slice(2)}`);
    // Paths as given, in whichever Unicode form (git on a Mac would otherwise compose them).
    const env = { ...process.env, GIT_INDEX_FILE: index, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.precomposeunicode', GIT_CONFIG_VALUE_0: 'false' };
    execFileSync('git', ['read-tree', parent], { cwd: dir, env });
    for (const [mode, path, text] of entries) {
      const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, input: text, encoding: 'utf8' }).trim();
      execFileSync('git', ['update-index', '--add', '--cacheinfo', `${mode},${blob},${path}`], { cwd: dir, env });
    }
    const tree = execFileSync('git', ['write-tree'], { cwd: dir, env, encoding: 'utf8' }).trim();
    return execFileSync('git', ['commit-tree', tree, '-p', parent, '-m', 'Theirs'], { cwd: dir, encoding: 'utf8' }).trim();
  }

  function ctx(...ops: PolicyOp[]): GateContext {
    const p = people();
    const ada = p.person();
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], ada.key);
    const entries: PolicyEntry[] = [genesis];
    for (const op of ops) entries.push(makeOp(WS, op, [entries.at(-1)!.id], ada.key));
    return { policy: evaluate(entries, { workspace: WS, pin: genesis.id, personOf: p.personOf }), known: new Set(entries.map((e) => e.id)), personOf: p.personOf, nameOf: () => null };
  }

  it('refuses a link (a symlink) a commit brings, whatever the rules, keeping the rest', async () => {
    const r = repo();
    const theirs = commitOf(r.dir, r.base, [['120000', 'escape.md', '/etc/passwd'], ['100644', 'ok.md', 'fine\n']]);
    for (const c of [ctx(), ctx({ t: 'perm', path: 'notes.md', write: ['admins'] })]) {
      const g = await gate(r.git, r.base, theirs, c);
      expect([...g.keeps]).toEqual([['escape.md', null]]);
      expect(g.refused.map((x) => x.path)).toEqual(['escape.md']);
    }
  });

  it('refuses a path that is another, or one a rule names, but for case or Unicode form', async () => {
    const r = repo();
    // notes.md is here: NOTES.md is the same file on most Macs' disks.
    const upper = commitOf(r.dir, r.base, [['100644', 'NOTES.md', 'Mine now.\n']]);
    expect([...(await gate(r.git, r.base, upper, ctx())).keeps.keys()]).toEqual(['NOTES.md']);
    // A rule on secret/ (nothing in it yet): Secret/ is the same folder there, round the rule.
    const round = commitOf(r.dir, r.base, [['100644', 'Secret/plan.md', 'Mine.\n']]);
    expect([...(await gate(r.git, r.base, round, ctx({ t: 'perm', path: 'secret/', write: ['admins'] }))).keeps.keys()]).toEqual(['Secret/plan.md']);
    // One spelt in another Unicode form (é as e and a combining accent).
    const base2 = commitOf(r.dir, r.base, [['100644', 'café.md', 'One.\n']]);
    const nfd = commitOf(r.dir, base2, [['100644', 'café.md', 'Two.\n']]);
    expect([...(await gate(r.git, base2, nfd, ctx())).keeps.keys()]).toEqual(['café.md']);
    // An ordinary new file: taken.
    const plain = commitOf(r.dir, r.base, [['100644', 'other.md', 'Fine.\n']]);
    expect((await gate(r.git, r.base, plain, ctx())).keeps.size).toBe(0);
  });

  it('refuses a path with a backslash or a control character, which the host would write as another (0966)', async () => {
    const r = repo();
    // protected\doc.md is protected/doc.md where a backslash parts names (Windows, the host's paths), round the rule on
    // protected/; \notes.md, the workspace's own notes.md.
    const odd = commitOf(r.dir, r.base, [['100644', 'protected\\doc.md', 'Mine.\n'], ['100644', '\\notes.md', 'Mine.\n'], ['100644', 'tab\there.md', 'Mine.\n'], ['100644', 'other.md', 'Fine.\n']]);
    const g = await gate(r.git, r.base, odd, ctx({ t: 'perm', path: 'protected/', write: ['admins'] }));
    expect([...g.keeps.keys()].sort()).toEqual(['\\notes.md', 'protected\\doc.md', 'tab\there.md']);
  });
});

describe('a device on the local network', () => {
  it('is taken to be where it said it was only from the address it said it from', () => {
    const key = Buffer.alloc(32, 5);
    const device = 'ab'.repeat(32);
    const tags = new Set([lanTag(key, device, 4000, '192.168.1.20')]);
    expect(saidBy(tags, key, device, 4000, '192.168.1.20')).toBe(true);
    // The same, said again by another computer on the network.
    expect(saidBy(tags, key, device, 4000, '192.168.1.66')).toBe(false);
    // Said from an address it could not tell: only from this computer itself.
    const unaddressed = new Set([lanTag(key, device, 4000, '')]);
    expect(saidBy(unaddressed, key, device, 4000, '127.0.0.1')).toBe(true);
    expect(saidBy(unaddressed, key, device, 4000, '192.168.1.66')).toBe(false);
  });
});

// The audit of 2026-12: a device closed while it was starting left its TCP listener taking connections, and itself on
// the local network, for as long as the process ran (0071: nothing of a device outlives its closing).
describe('a device closed while it starts', () => {
  const freePort = () => new Promise<number>((resolve) => {
    const srv = createServer().listen(0, () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => resolve(port));
    });
  });
  const portFree = (port: number) => new Promise<boolean>((resolve) => {
    const srv = createServer().once('error', () => resolve(false)).listen(port, () => srv.close(() => resolve(true)));
  });
  const starting = async (lan: boolean) => {
    const dir = tmp('closing');
    git(dir, 'init', '-q', '-b', 'main');
    const port = await freePort();
    const node = new PeerNode({ dir, git: repositoryAt(dir), stateDir: join(dir, '.git', 'kuraa'), branch: async () => 'main', keys: new PersonKeys(personFile()), log: () => undefined, peerPort: port, lan });
    (node as unknown as { key: Key }).key = crypto.keyPair();
    const inner = (node as unknown as { transport: { startTcp(): Promise<void>; tcp: unknown; lan: unknown } }).transport;
    return { node, inner, port };
  };

  it('stops taking connections over TCP, closed while it opened its port', async () => {
    const { node, inner, port } = await starting(false);
    const started = inner.startTcp();
    await node.close();
    await started;
    expect(inner.tcp).toBeNull();
    expect(await portFree(port)).toBe(true);
  });

  it('leaves the local network, closed while it joined it', async () => {
    const { node, inner, port } = await starting(true);
    // Closed once it listens, as it goes on to join the local network (before that is done: it waits on a socket).
    let closed: Promise<void> | null = null;
    let tcp: unknown = null;
    const started = inner.startTcp();
    // Its TCP and local network (transport.ts, 0360): made as it starts, given its port once it listens.
    Object.defineProperty((node as unknown as { transport: { local: object } }).transport.local, 'tcp', {
      get: () => tcp,
      set: (v) => {
        tcp = v;
        if (v) queueMicrotask(() => void (closed = node.close()));
      },
    });
    await started;
    await closed;
    expect(closed).not.toBeNull();
    expect(inner.lan).toBeNull();
    expect(await portFree(port)).toBe(true);
  });
});

describe('a device its own person removed comes back (0433)', () => {
  /** A device's word that it signs with a new key, and its person's vouch for it: what it shows once signed in again. */
  function newKey(ws: string, device: Key, person: TestIdentity, name: string) {
    const signing = crypto.keyPair();
    const m = vouchMessage(hex(signing), person.id, name, false, BOX);
    return {
      signing,
      records: [
        ...person.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: person.id, event: e }, device)),
        signRecord({ kind: 'signs', workspace: ws, subject: hex(signing), proof: sign(signsMessage(hex(device)), signing, 'device'), name, at: Date.now() + 10 }, device),
        signRecord({ kind: 'vouch', workspace: ws, subject: hex(signing), person: person.id, personKey: hex(person.key), name, proof: sign(m, person.key, 'identity'), keyProof: sign(m, signing, 'device'), box: BOX }, device),
      ],
    };
  }
  const revocation = (person: TestIdentity, key: Key) => sign(revokeKeyMessage(hex(key)), person.key, 'identity');

  it('lets back, by a new key its person vouched for, a device out only for its key revoked; not one dropped, nor one whose person is out', async () => {
    const { id, ws, ada, adaKey } = await workspace();
    // Ada's phone, Ada's tablet, and Bo's laptop, all in.
    const phone = deviceOf(ws.id, ada, 'Phone');
    const tablet = deviceOf(ws.id, ada, 'Tablet');
    const bo = identity();
    const laptop = deviceOf(ws.id, bo, 'Laptop');
    await id.takeRecords([...phone.records, ...tablet.records, ...laptop.records]);
    await id.makePolicy({ t: 'grant', group: WORKSPACE, who: bo.id, role: 'member' }, adaKey);
    const inside = new Set((await id.devices()).in.keys());
    for (const d of [phone, tablet, laptop]) expect(inside.has(hex(d.device))).toBe(true);

    // The phone's key revoked by Ada; the tablet's dropped; Bo's key revoked by him, and Bo taken out.
    await id.revokeKey(ada.id, hex(ada.key), hex(phone.signing), revocation(ada, phone.signing));
    await id.dropKey(hex(tablet.signing), [], adaKey);
    await id.revokeKey(bo.id, hex(bo.key), hex(laptop.signing), revocation(bo, laptop.signing));
    await id.makePolicy({ t: 'revoke', group: WORKSPACE, who: bo.id, cutoff: [] }, adaKey);
    const removed = await id.removed();
    for (const d of [phone, tablet, laptop]) expect(removed).toContain(hex(d.device));
    expect([...(await id.mayComeBack())]).toEqual([hex(phone.device)]);

    // The tablet and the laptop showing a new key: still out, and nothing they sign counts (a node turns them away
    // before their proof, too: nodeMembership.ts, refuse). Their records of who people are may be kept, as a stranger's are
    // (0801: refused from a removed device alone, devices came to different people); what keeps them out is that
    // the new key's vouch is made by a device out, not that it is refused.
    for (const [d, who, name] of [[tablet, ada, 'Tablet'], [laptop, bo, 'Laptop']] as const) {
      const again = newKey(ws.id, d.device, who, name);
      for (const r of await id.takeRecords(again.records)) expect(['key-event', 'vouch', 'xwing']).toContain(r.kind);
      expect(await id.removed()).toContain(hex(d.device));
      expect((await id.devices()).in.has(hex(again.signing))).toBe(false);
    }
    // What the phone makes, but its word of who it is, waits as a stranger's does: its acknowledgement is not taken.
    const secret = signRecord({ kind: 'ack', workspace: ws.id, subject: 'cd'.repeat(32), policyHeads: [] }, phone.device);
    expect(await id.takeRecords([secret])).toEqual([]);

    // The phone signed in again: its new key, vouched for by Ada, is proven, taken, and it is in again.
    const again = newKey(ws.id, phone.device, ada, 'Phone');
    const proven = await id.proven(hex(phone.device), again.records);
    expect(proven.map((r) => r.kind)).toEqual(expect.arrayContaining(['signs', 'vouch']));
    await id.takeRecords(proven);
    expect((await id.devices()).in.has(hex(phone.device))).toBe(true);
    expect(await id.removed()).not.toContain(hex(phone.device));
    expect((await id.mayComeBack()).size).toBe(0);
    // Its old key stays revoked: what it signed after counts for nothing.
    expect((await id.cutKeys()).has(hex(phone.signing))).toBe(true);
  });

  it('says on the device itself whether signing in again would bring it back', async () => {
    const { id, ada, adaKey } = await workspace();
    expect(await id.mayComeBackHere(ada.id)).toBe(false);
    await id.revokeKey(ada.id, hex(ada.key), hex(adaKey), revocation(ada, adaKey));
    expect(await id.removed()).toContain(hex(await id.deviceKey()));
    expect(await id.mayComeBackHere(ada.id)).toBe(true);
    expect(await id.mayComeBackHere(identity().id)).toBe(false);
    // Signed in again: a new key, vouched for, and it is in.
    const fresh = crypto.keyPair();
    await id.signsWith(fresh);
    await id.vouch({ name: 'Ada', ...ada.key, id: ada.id, events: ada.events }, fresh, { box: BOX });
    expect(await id.removed()).not.toContain(hex(await id.deviceKey()));
    expect(await id.mayComeBackHere(ada.id)).toBe(false);
  });

  it('a device vouched for before statements is out, and a statement brings it back (0702)', async () => {
    // Made as an older Kuraa made it: this device's key vouched for naming no box key, so a device of no one's now.
    const dir = tmp('review');
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
    await id.found();
    const ada = identity();
    const adaKey = crypto.keyPair();
    const adaPerson = { name: 'Ada', ...ada.key, id: ada.id, events: ada.events };
    await id.signsWith(adaKey);
    await id.vouch(adaPerson, adaKey);
    await id.ensureGenesis(ada.id, adaKey, true);
    expect(await id.removed()).toContain(hex(await id.deviceKey()));
    expect((await id.keysOf(ada.id)).cut).toContain(hex(adaKey));
    // Stated as a device of hers: in again, nothing to say.
    await id.vouch(adaPerson, adaKey, { box: 'cd'.repeat(32) });
    expect(await id.removed()).not.toContain(hex(await id.deviceKey()));
  });

  it('takes a lost key’s revocation passed on by an admin’s device, where no device of its person is in (0708)', async () => {
    const { id, ws, adaKey } = await workspace();
    const bo = identity();
    const laptop = deviceOf(ws.id, bo, 'Laptop');
    await id.takeRecords(laptop.records);
    await id.makePolicy({ t: 'grant', group: WORKSPACE, who: bo.id, role: 'member' }, adaKey);
    expect((await id.devices()).in.has(hex(laptop.device))).toBe(true);
    // Bo said his laptop lost elsewhere; Ada's device, an admin's here, passes his revocation on, wrapped by her.
    await id.revokeKey(bo.id, hex(bo.key), hex(laptop.signing), revocation(bo, laptop.signing), [], { lost: true, admin: true });
    const said = (await id.records()).filter((r) => r.kind === 'revoke-key' && r.subject === hex(laptop.signing));
    expect(said).toMatchObject([{ person: bo.id, lost: true, by: hex(await id.deviceKey()) }]);
    expect((await id.cutKeys()).has(hex(laptop.signing))).toBe(true);
    expect(await id.removed()).toContain(hex(laptop.device));
    // Said once: passed on again, nothing more.
    await id.revokeKey(bo.id, hex(bo.key), hex(laptop.signing), revocation(bo, laptop.signing), [], { lost: true, admin: true });
    expect((await id.records()).filter((r) => r.kind === 'revoke-key' && r.subject === hex(laptop.signing))).toHaveLength(1);
  });
});

describe('a computer blocked in its own workspace (0138)', () => {
  // As on a computer with two copies of a workspace, one removed from the other: both sign with the computer's key,
  // so the owner's own key is dropped.
  async function blocked() {
    const w = await workspace();
    const space = await w.id.newSpace([w.ada.id], w.adaKey);
    await w.id.makePolicy({ t: 'perm', path: 'diary/', read: [w.ada.id], write: [w.ada.id], space }, w.adaKey);
    await w.id.dropKey(hex(w.adaKey), [], w.adaKey);
    const self = hex(await w.id.deviceKey());
    expect(await w.id.removed()).toContain(self);
    return { ...w, space, self };
  }

  it('makes nothing it signs, which would count for nothing: no unlinks', async () => {
    const { id, adaKey } = await blocked();
    const before = (await id.records()).length;
    for (let i = 0; i < 3; i++) await id.unlinkStale(adaKey);
    expect((await id.records()).length).toBe(before);
    await expect(id.makePolicy({ t: 'grant', group: 'workspace', who: identity().id, role: 'member' }, adaKey)).rejects.toThrow(BLOCKED_HERE);
  });

  it('is claimed alone: the same workspace, a new secret and genesis, its owner this person, permissions and spaces kept', async () => {
    const { id, ws, ada, adaKey, space, self } = await blocked();
    expect(await id.mayFoundAlone(ada.id, adaKey)).toBe(true);
    // Not as anyone else, nor with another key.
    expect(await id.mayFoundAlone(identity().id, adaKey)).toBe(false);
    expect(await id.mayFoundAlone(ada.id, crypto.keyPair())).toBe(false);
    await id.forkUnder(ada.id, adaKey, foundedState(await id.policy(), ada.id, null));
    const now = (await id.workspace())!;
    expect(now.id).toBe(ws.id);
    expect(now.secret).not.toBe(ws.secret);
    expect(await id.removed()).not.toContain(self);
    expect(await id.mayFoundAlone(ada.id, adaKey)).toBe(false);
    const p = await id.policy();
    expect(p.isOwner(ada.id)).toBe(true);
    expect(p.out.keys.size).toBe(0);
    expect(p.spaces.get(space)?.audience).toEqual([ada.id]);
    expect([...p.perms.values()]).toEqual([{ read: [ada.id], write: [ada.id], space }]);
    // The old policy let go of: every policy record left is its genesis, or counts from it.
    const policies = (await id.records()).filter((r) => r.kind === 'policy' && r.op?.t !== 'genesis');
    expect(policies.every((r) => p.applied.includes(r.subject))).toBe(true);
  });

  it('a device still in is not urged to claim it, but may: a fork of its own copy (0753)', async () => {
    const { id, ws, ada, adaKey } = await workspace();
    expect(await id.mayFoundAlone(ada.id, adaKey)).toBe(false);
    const genesis = await id.forkUnder(ada.id, adaKey, foundedState(await id.policy(), ada.id, null));
    expect((await id.workspace())!.id).toBe(ws.id);
    expect((await id.policy()).isOwner(ada.id)).toBe(true);
    expect(genesis).toBeTruthy();
  });
});
