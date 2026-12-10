// Who a workspace is, which device this is, and which devices it is paired
// with: all kept on the device, never in the files people commit, as git keeps
// its remotes (see docs/decisions/0028-peers.md).
//
// - The workspace's id and secret, and this device's name: git config (`kuraa.*`).
// - This device's key pair: .git/kuraa/device.json, readable only by its owner.
// - The devices in the workspace (0072): those that sign with a key a person
//   vouched for, whose person the policy has in it, the key neither dropped nor
//   revoked; and those that sign with a key the policy has as a server (0099). Each is a git remote whose URL is `kuraa://<device key>`, so
//   `git fetch laptop` works and their branches are `laptop/main`; the remotes
//   follow the records (syncRemotes).
// - Devices removed before (0072: no longer made): `kuraa.removed`, never accepted again.
// - Invite links this device made: .git/kuraa/links.json; revoked or used ones,
//   `kuraa.revokedlinks` (shared with the other devices, as removals are). The
//   link this device joined by: .git/kuraa/joined-link.
// - Every record, signed by the device that made it: .git/kuraa/records.json
//   (records.ts). The config above is what the records this device took say, applied.
import { hashing, randomBytes } from '../crypto.js';
import { rm } from 'node:fs/promises';
import crypto from 'hypercore-crypto';
import type { Repository } from '../repository.js';
import { serialQueue } from '../serial.js';
import { judge, policyEntry, readRecord, recordKey, rekeyOf, sign, heldMessage, signRecord, signsMessage, vouchMessage, witnessMessage, type MemberRecord, type RecordKind, type Standing } from './records.js';
import { CHANGES_WORKSPACE, KNOWN_RULES, PolicyTooLarge, opHash, policyMessage, admittedGrantMessage, boundGrantMessage, spaceIdFor, linkProofMessage, makeOp, WORKSPACE, type JoinRole, type Policy, type PolicyEntry, type PolicyOp, type Role } from './policy.js';
import { eventHash, type IdentityState, type KeyEvent } from './kel.js';
import { identityKeyOf, type Person, type Vouched } from './person.js';
import { NOT_CONFIRMED, describeChange, type PresentSigner, type PresentVouch } from './present.js';
import type { KeyPair } from '../keys.js';
import { KURAA_SCHEME, WorkspaceConfig, hex, remoteName, type Member, type WorkspaceIdentity } from './config.js';
import { latestBy, latestEach } from './recordIndex.js';
import { devicesFrom, identitiesOf, person0, policyInOrder, recordsAbout, recordsKey, revocationsCounting, whoOf, type DevicesInOut, type Who } from './who.js';
import { RecordStore, type BaseOrder } from './recordStore.js';
import { BASE_KINDS, currentSecret, movingOrder, secretAnewSince } from './policyOrder.js';
import { Inviting } from './inviting.js';
import { secretHashOf, type InviteLink, type IssuedLink, type LinkHints } from './invite.js';


/** At most this many records prove a device to be in (Identity.proof). */
export const MAX_PROOF = 200;

/** The records the policy is worked out from: its operations, and who people are (0099: its memo is keyed on these). */
const POLICY_KINDS = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key', 'held', 'witness']);

/**
 * The most records of who people are a workspace keeps (as 0136 for its operations, OPERATIONS_MOST): their
 * identities' events, vouches, the key each device signs with, servers' marks, devices' witnesses (0473, M2). Each is taken from whichever device
 * passes it on, before anything shows its maker to be in (records.ts, selfProven), and a device let in can make any
 * number. Past this, none of those last offered is kept, and the device says so. Far more than people make: a
 * workspace has no more people than its operations let in, each with a few of these.
 */
export const PEOPLE_RECORDS_MOST = 50_000;
const PEOPLE_KINDS = new Set<RecordKind>(['key-event', 'vouch', 'signs', 'held', 'witness']);

/** A workspace's records of who people are, more than are kept (PEOPLE_RECORDS_MOST). */
export class PeopleTooMany extends Error {
  constructor(readonly records: number) {
    super(`This workspace's records of people and their keys are too many to keep (${records}): someone in it made far more than people do. Those offered past them are not taken on this device.`);
    this.name = 'PeopleTooMany';
  }
}

/** This computer's key dropped here (0072): nothing it signs counts in this workspace (0138). */
/** Removing a device that signs with this computer's key: another copy of the workspace here (0138; peers.ts, cli.ts). */
export const ANOTHER_COPY_HERE = 'That is another copy of this workspace on this computer: it signs with this computer’s key, so removing it would block this computer too. Take it off the list on this computer instead; if its folder is gone, it does no harm';
export const BLOCKED_HERE = 'This computer is blocked in this workspace (its key was removed for good), so nothing it does counts here';
/** Said where a key a server holds (0174) is asked to change the workspace itself. */
export const HELD_HERE = 'A server keeps the key that signs for you here, so it cannot change who is in the workspace, their roles, who reads what, or its owner. Do this in the Kuraa app.';

/** Said where a workspace with no genesis pinned is asked to change its policy. */
const NO_POLICY = 'This workspace has no policy yet';

/** What a record made here (Identity.decide) carries besides its kind and subject. */
type Decided = { held?: true; keyName?: string; seat?: string; keyNameProof?: string; name?: string; proof?: string; keyProof?: string; person?: string; personKey?: string; event?: KeyEvent; op?: PolicyOp; parents?: string[]; signer?: string; heads?: string[]; policyHeads?: string[]; topic?: string; expires?: number; at?: number; lost?: true; writer?: string; encryptionKey?: string; previous?: string };

/** The kinds of record that say which secret counts (0517): secrets, and the marks the base orders them by. */
const SECRET_KINDS = new Set<RecordKind>(['secret', 'rekey']);

/** The kinds of record that may change which devices are in the workspace, or out, and who its admins are. */
const CHANGES_WHO = new Set<RecordKind>(['policy', 'vouch', 'key-event', 'signs', 'revoke-key', 'remove', 'held', 'witness']);

export class Identity {
  /** Changes to the members, one at a time (a device may be paired by two routes at once). */
  private readonly serial = serialQueue();

  /** The repository's config, and what is beside it, that say what this workspace is (config.ts). */
  private readonly settings: WorkspaceConfig;
  /** The records this device has made or accepted, and what is cached of them (recordStore.ts). */
  private readonly store: RecordStore;
  /** The invite links this device makes, and the links' life in the workspace (inviting.ts). */
  private readonly inviting: Inviting;

  constructor(private readonly git: Repository, private readonly stateDir: string) {
    this.settings = new WorkspaceConfig(git, stateDir);
    this.store = new RecordStore(stateDir);
    this.inviting = new Inviting({
      git,
      stateDir,
      workspace: () => this.workspace(),
      deviceKey: () => this.deviceKey(),
      deviceName: () => this.deviceName(),
      pin: () => this.pin(),
      policy: (list) => this.policy(list),
      records: () => this.records(),
      who: (list) => this.who(list),
      devices: () => this.devices(),
      revokedLinks: () => this.revokedLinks(),
      isHeld: (key) => this.isHeld(key),
      present: () => this.present,
      makePolicy: (op, key) => this.makePolicy(op, key),
      decide: (kind, subject, extra) => this.decide(kind, subject, extra),
      noPolicy: NO_POLICY,
      heldHere: HELD_HERE,
    });
  }

  /** The workspace's identity, or null if this repository is not yet a peer workspace (config.ts). */
  workspace(): Promise<WorkspaceIdentity | null> {
    return this.settings.workspace();
  }

  /** Make this repository a workspace of its own (the first device): a new id and secret. */
  found(): Promise<WorkspaceIdentity> {
    return this.settings.found();
  }

  /** Make this copy a workspace of its own, forked from the one it was (config.ts, fork). */
  fork(commit: string): Promise<WorkspaceIdentity> {
    return this.settings.fork(commit);
  }

  /** The secret of the workspace this one was forked from, to meet its devices. */
  originSecret(): Promise<string | null> {
    return this.settings.originSecret();
  }

  /** Take on a workspace's identity (a device joining it). */
  adopt(ws: WorkspaceIdentity): Promise<void> {
    return this.settings.adopt(ws);
  }

  /** What this device is called to its peers (config.ts, deviceName). */
  deviceName(): Promise<string> {
    return this.settings.deviceName();
  }

  setDeviceName(name: string): Promise<void> {
    return this.settings.setDeviceName(name);
  }

  /** This device's key pair, made the first time it is asked for (keys.ts): never where the workspace is gone (0151). */
  deviceKey(): Promise<KeyPair> {
    return this.settings.deviceKey();
  }

  /** The devices in the workspace, this one aside (0072): as the records say, each by its remote's name. */
  async members(): Promise<Member[]> {
    const { in: inside } = await this.devices();
    return (await this.remotes()).filter((m) => inside.has(m.key));
  }

  /**
   * The devices this one syncs or fetches with: those in the workspace, and, for
   * a fork, those of the workspace it came from (0072: as the records of that
   * one here say), each by its remote's name.
   */
  async devicesToMeet(): Promise<Member[]> {
    const members = await this.members();
    const ws = await this.workspace();
    const origin = ws?.forkedFrom?.split('@')[0];
    if (!origin) return members;
    const theirs = await this.devicesOf(origin);
    return [...members, ...(await this.remotes()).filter((r) => theirs.has(r.key) && !members.some((m) => m.key === r.key))];
  }

  /**
   * What each device is called, as it said itself in the records (0072): its name as its person
   * wrote it ("Ada’s Mac", 0332), and as it last said it, renamed or not. Not its remote's name
   * (devicesToMeet), which is made safe for git and numbered where taken. Those of the workspace
   * this one was forked from too, this workspace's first.
   */
  async deviceNames(): Promise<Map<string, string>> {
    const ws = await this.workspace();
    const records = await this.records();
    const names = new Map<string, string>();
    for (const w of [ws?.forkedFrom?.split('@')[0], ws?.id]) {
      if (!w) continue;
      for (const [by, latest] of latestEach('signs', records.filter((r) => r.workspace === w))) if (latest.name) names.set(by, latest.name);
    }
    return names;
  }

  /** The kuraa:// remotes: the devices git fetches from. */
  remotes(): Promise<Member[]> {
    return this.settings.remotes();
  }

  /**
   * A remote for a device to fetch from (under a free name), unless it is out;
   * its name. Says nothing of whether it is in: a device joining fetches from the
   * device that lets it in before it holds the records that say so.
   */
  addRemote(key: string, name: string): Promise<string | null> {
    return this.serial(() => this.addRemoteNow(key, name));
  }

  private async addRemoteNow(key: string, name: string): Promise<string | null> {
    if (!hex.test(key) || key.length !== 64) throw new Error('Not a device key');
    if ((await this.removed()).includes(key)) return null;
    const remotes = await this.remotes();
    const known = remotes.find((m) => m.key === key);
    if (known) return known.name;
    const names = await this.git.remotes();
    const base = remoteName(name);
    let pick = base;
    for (let i = 2; names.includes(pick); i++) pick = `${base}-${i}`;
    await this.settings.write((g) => g.addRemote(pick, `${KURAA_SCHEME}${key}`));
    return pick;
  }

  /** A removal from before (0072: none made now), applied: never accepted again. */
  private async removeMemberNow(key: string): Promise<void> {
    // Recorded as removed before it is forgotten: stopped in between, the device is still never
    // accepted again, and whoever sees its remote gone can rely on the record being there.
    if (!(await this.settings.getAll('kuraa.removed')).includes(key)) await this.settings.write((g) => g.addSetting('kuraa.removed', key));
    const m = (await this.remotes()).find((x) => x.key === key);
    if (m) await this.settings.write((g) => g.removeRemote(m.name));
  }

  /**
   * Which devices are in the workspace, and which out, as records (`list`, or
   * those this device holds) say (0072). In: signs with a key a person vouched
   * for, whose person the policy has in the workspace (where there is no policy
   * yet: any person), the key neither dropped nor revoked. Out: its key dropped
   * or revoked, or its person taken out (or left); or removed before. A device
   * whose person is not known yet, or not in yet, is neither. `back`: those out
   * only because their own person revoked their key (who.ts, devicesFrom; 0433).
   */
  async devices(list?: MemberRecord[]): Promise<DevicesInOut> {
    const records = list ?? (await this.records());
    const ws = await this.workspace();
    const before = await this.settings.getAll('kuraa.removed');
    // Worked out once for the same records: asked for at every hello.
    const key = hashing('sha256').update(`${ws?.id ?? ''}\0${(await this.pin()) ?? ''}\0${before.join(',')}\0`).update(records.map((r) => r.sig).join('\n')).digest('hex');
    if (this.devicesMemo?.key === key) return this.devicesMemo.value;
    const value = this.devicesBy(records, await this.policy(records), ws?.id ?? '', new Set(before));
    this.devicesMemo = { key, value };
    return value;
  }

  private devicesMemo: { key: string; value: DevicesInOut } | null = null;

  private devicesBy(records: MemberRecord[], policy: Policy, workspace: string, removedBefore: Set<string>): DevicesInOut {
    return devicesFrom(this.who(records.filter((r) => r.workspace === workspace)), policy, removedBefore);
  }

  /**
   * The devices records sent by another device say are in a workspace (0072): for
   * a device joining, which holds none yet, to tell whether the device letting
   * it in is one, under the genesis its link names.
   */
  async devicesIn(list: unknown[], workspace: string, o: { people?: boolean } = {}): Promise<Set<string>> {
    const records = list.map(readRecord).filter((r): r is MemberRecord => !!r && r.workspace === workspace);
    // Under the genesis the link names (a workspace from before has none: it is founded again first, 0078).
    const policy = this.evaluatePolicy(records, workspace, await this.pin());
    if (!policy.founded) return new Set();
    // `people`: people's devices only, not servers' (0099: a device joining takes its first copy from a person's).
    return new Set([...this.devicesBy(records, policy, workspace, new Set()).in].filter(([, d]) => !o.people || !policy.isServer(d.person)).map(([k]) => k));
  }

  /**
   * The records that show this device to be in (0072), for a device that may not know yet: of the policy
   * operations its key signed, only its joins (0136). The rest (an admin's grants and revokes, naming others, rules
   * with their paths) show nothing of whether it is in, and reach that device as every member's records do.
   */
  async proof(): Promise<MemberRecord[]> {
    const mine = recordsAbout((await this.deviceKey()).publicKey.toString('hex'), await this.records());
    return mine.filter((r) => r.kind !== 'policy' || r.op?.t === 'join').slice(0, MAX_PROOF);
  }

  /**
   * Of the records a device not known to be in sends to show it is (its hello's
   * proof), those to keep: only those about it (about), and only if with them it
   * is in; of its policy operations, only those that count. None (empty) if it
   * is not in with them: nothing of a stranger's is kept, or passed on.
   */
  async proven(device: string, list: unknown[]): Promise<MemberRecord[]> {
    const ws = await this.workspace();
    if (!ws) return [];
    const have = await this.records();
    const known = new Set(have.map((r) => r.sig));
    const sent = list.slice(0, MAX_PROOF).map(readRecord).filter((r): r is MemberRecord => !!r && r.workspace === ws.id && !known.has(r.sig));
    const mine = recordsAbout(device, [...have, ...sent]).filter((r) => !known.has(r.sig));
    if (!mine.length) return [];
    // Worth weighing (0099: working the policy out costs, and anyone may send records): its person already has a
    // place here, or its key is a server's, or it carries a join whose grant an admin here signed. Else, no.
    if (!(await this.mayProve(mine))) return [];
    const all = [...have, ...mine];
    // As policy() works it out: in the base's order where there is one, and what it lacks after it (0616).
    const pin = await this.pin();
    const ordered = await this.inOrder(all, ws.id, pin);
    const policy = ordered ? policyInOrder(ordered, ws.id, pin) : this.evaluatePolicy(all, ws.id, pin);
    if (!this.devicesBy(all, policy, ws.id, new Set(await this.settings.getAll('kuraa.removed'))).in.has(device)) return [];
    const counted = new Set(policy.applied);
    return mine.filter((r) => r.kind !== 'policy' || counted.has(r.subject));
  }

  /**
   * Whether a secret a server handed a device joining is the workspace's (0099):
   * the latest a person's device made, as the records it sent say; where they say
   * none (never made anew since the workspace began), the one the link's maker had.
   * A link that says none (from before 0121) is refused (0453, L6): it would take any.
   * Or one a person's device made and marked (0517): which of those counts is the
   * base's order's to say, which a device joining does not have yet; a server
   * could as well leave the later ones out of the records it sends.
   */
  async secretMatches(list: unknown[], workspace: string, secret: string, link?: InviteLink): Promise<boolean> {
    const records = list.map(readRecord).filter((r): r is MemberRecord => !!r && r.workspace === workspace);
    const people = await this.devicesIn(list, workspace, { people: true });
    const made = records.filter((r) => r.kind === 'secret' && people.has(r.by));
    // None sent (0121): as the link's maker had it (a server that leaves the records out gains nothing).
    if (!made.length) return !!link?.secretHash && secretHashOf(secret) === link.secretHash;
    const latest = made.reduce((a, b) => (b.at > a.at || (b.at === a.at && b.sig > a.sig) ? b : a));
    if (latest.subject === secret) return true;
    const marked = new Set(records.filter((r) => r.kind === 'rekey' && people.has(r.by)).map((r) => `${r.by}\0${r.subject}`));
    return made.some((r) => r.subject === secret && marked.has(`${r.by}\0${rekeyOf(r)}`));
  }

  /** Whether records a device not known to be in sends could show it is (proven): cheap, before the policy is worked out. */
  private async mayProve(mine: MemberRecord[]): Promise<boolean> {
    const policy = await this.policy();
    if (!policy.founded) return true;
    if (mine.some((r) => r.kind === 'vouch' && !!r.person && (policy.role(r.person) !== null || policy.cutoffs.has(r.person)))) return true;
    if (mine.some((r) => r.kind === 'signs' && policy.isServer(r.subject))) return true;
    const ws = await this.workspace();
    const pin = await this.pin();
    const w = this.who(await this.records());
    return mine.some((r) => {
      const op = r.op;
      if (r.kind !== 'policy' || op?.t !== 'join' || op.issuer === undefined) return false;
      const granter = w.personOf.get(op.granter)?.key ?? null;
      if (!policy.isAdmin(granter, op.group)) return false;
      // A link of its own key (0121): its grant names the key, and the key's word on the join's signing key.
      const message = op.linkKey
        ? boundGrantMessage(ws!.id, pin, op.link, op.group, op.role, op.once, op.expires ?? 0, op.issuer, op.linkKey, op.reads ?? '')
        : admittedGrantMessage(ws!.id, pin, op.link, op.group, op.role, op.once, op.expires ?? 0, op.issuer);
      if (op.linkKey && !crypto.verify(linkProofMessage(ws!.id, op.link, r.signer ?? ''), Buffer.from(op.linkProof ?? '', 'hex'), Buffer.from(op.linkKey, 'hex'))) return false;
      return crypto.verify(message, Buffer.from(op.grant, 'hex'), Buffer.from(op.granter, 'hex'));
    });
  }

  /**
   * The devices in another workspace, as the records this device holds of it
   * say (0072): for a fork, those of the workspace it was forked from, which it
   * may fetch from.
   */
  async devicesOf(workspace: string): Promise<Set<string>> {
    const records = (await this.records()).filter((r) => r.workspace === workspace);
    const policy = this.evaluatePolicy(records, workspace, await this.pin());
    return new Set(this.devicesBy(records, policy, workspace, new Set(await this.settings.getAll('kuraa.removed'))).in.keys());
  }

  /**
   * Let go of the remotes of devices that are not in (0112): one let in by a link
   * whose join never came. `keep`: devices let in a moment ago, whose join may
   * still come. Only for a server, which forks nothing (a fork keeps the remotes
   * of the workspace it came from).
   */
  pruneRemotes(keep: Set<string>): Promise<number> {
    return this.serial(async () => {
      if (!(await this.workspace())) return 0;
      const self = (await this.deviceKey()).publicKey.toString('hex');
      const { in: inside } = await this.devices();
      let n = 0;
      for (const r of await this.remotes()) {
        if (r.key === self || inside.has(r.key) || keep.has(r.key)) continue;
        await this.settings.write((g) => g.removeRemote(r.name));
        n++;
      }
      return n;
    });
  }

  /** Make the remotes what the records say (0072): one for each device in, none for a device out. */
  private async syncRemotesNow(): Promise<void> {
    if (!(await this.workspace())) return;
    const self = (await this.deviceKey()).publicKey.toString('hex');
    const { in: inside, out } = await this.devices();
    const remotes = await this.remotes();
    for (const r of remotes) if (out.has(r.key)) await this.settings.write((g) => g.removeRemote(r.name));
    const have = new Set(remotes.map((r) => r.key));
    for (const [key, d] of inside) {
      if (key === self || have.has(key)) continue;
      // One device's name never stands in the way of the rest (0136): a name git will not have as a
      // remote's gives way to a plain one. Git's settings held by another writer: later, as ever.
      try {
        await this.addRemoteNow(key, d.name || 'device');
      } catch (e) {
        if (/could not lock config file/.test((e as Error).message)) throw e;
        await this.addRemoteNow(key, 'device');
      }
    }
  }

  /** The remotes made what the records say; if they cannot be now (git config held by another writer), before the next change (reconcile). */
  private async syncRemotesOrLater(): Promise<void> {
    try {
      await this.syncRemotesNow();
    } catch {
      this.unapplied = true;
    }
  }

  /** Devices out of the workspace (0072): never accepted, never sent the secret. */
  async removed(): Promise<string[]> {
    return [...(await this.devices()).out];
  }

  /**
   * Devices out only because their own person revoked the key they sign with (0433; who.ts, devicesFrom): never
   * accepted as they are, never sent the secret, but not turned away before their hello either, where they may
   * show a new key their person vouched for (proven).
   */
  async mayComeBack(): Promise<Set<string>> {
    return (await this.devices()).back;
  }

  /**
   * Whether this copy would be in again if this device signed with a new key (0433): it is out only because the key
   * it signs with was revoked by its own person, `person` (the identity kept here).
   */
  async mayComeBackHere(person: string): Promise<boolean> {
    if (!(await this.workspace())) return false;
    const self = (await this.deviceKey()).publicKey.toString('hex');
    if (!(await this.mayComeBack()).has(self)) return false;
    const w = this.who(await this.records());
    return w.formerly.get(w.signsWith.get(self) ?? '')?.key === person;
  }

  // Signed records (records.ts) --------------------------------------------

  /** The records this device has made or accepted (recordStore.ts). */
  records(): Promise<MemberRecord[]> {
    return this.store.records();
  }

  /** Each identity's log, as the events on record show it (kel.ts), by ID: worked out once for the same records. */
  private identities(list: MemberRecord[]): Map<string, IdentityState> {
    const key = recordsKey(list);
    if (this.identitiesMemo?.key === key) return this.identitiesMemo.value;
    const value = identitiesOf(list);
    this.identitiesMemo = { key, value };
    return value;
  }

  private identitiesMemo: { key: string; value: Map<string, IdentityState> } | null = null;

  /** An identity's log as this workspace knows it; null if it knows none. */
  async identityState(id: string): Promise<IdentityState | null> {
    return this.identities(await this.records()).get(id) ?? null;
  }

  /** Who is who, from the records (who.ts, whoOf). */
  private who(list: MemberRecord[]): Who {
    // Worked out once for the same records (0072): asked for at every turn, and each identity's log is checked by its signatures.
    const key = recordsKey(list);
    if (this.whoMemo?.key === key) return this.whoMemo.value;
    const value = whoOf(list, this.identities(list));
    this.whoMemo = { key, value };
    return value;
  }

  private whoMemo: { key: string; value: Who } | null = null;

  /** Whether a signing key is held by a server (0174), as the records say: it changes nothing about the workspace. */
  async isHeld(key: string): Promise<boolean> {
    return this.who(await this.records()).held.has(key);
  }

  /**
   * Say, in this workspace, that this device's signing key is held by a server (0174: a seat, 0170), with the
   * policy operations it has now: what it signed among them still counts, and nothing it signs after changes the
   * workspace. Once: a key's later word could only narrow what it allowed.
   */
  async markHeld(key: KeyPair): Promise<void> {
    if (!(await this.workspace())) return;
    const k = key.publicKey.toString('hex');
    if ((await this.records()).some((r) => r.kind === 'held' && r.subject === k)) return;
    const heads = (await this.pin()) ? (await this.policy()).heads : [];
    await this.decide('held', k, { keyProof: sign(heldMessage(k), key), policyHeads: heads });
  }

  /** The signing key a device's commits are signed with, as it says (with that key's signature); null if it has not said. */
  async signingKeyOf(device: string): Promise<string | null> {
    return this.who(await this.records()).signsWith.get(device) ?? null;
  }

  /**
   * The records that say a device is out because its key was revoked (0433): its word that it signs with that key, and
   * the revocations of it. For a device that may come back and has not, to know it is out (node.ts, hello).
   */
  async revocationsOf(device: string): Promise<MemberRecord[]> {
    const records = await this.records();
    const signs = latestBy('signs', device, records);
    if (!signs) return [];
    return [signs, ...records.filter((r) => r.kind === 'revoke-key' && r.subject === signs.subject)];
  }

  /** The devices whose latest word is that they sign with `key`, in the workspace or out of it (0433). */
  async devicesSigningWith(key: string): Promise<string[]> {
    return [...this.who(await this.records()).signsWith].filter(([, k]) => k === key).map(([d]) => d);
  }

  /**
   * A person's signing keys as this workspace knows them (0433: your devices in Account): each key that is theirs now
   * with the devices that sign with it and their names, and whether a server holds it (0174); and their keys revoked
   * or left behind (cut), whose devices are out.
   */
  async keysOf(person: string): Promise<{ keys: { key: string; devices: { key: string; name: string }[]; held: boolean; said: { name: string; seat: string | null } | null }[]; cut: string[]; revoked: { key: string; by: string; names: string[] }[] }> {
    const list = await this.records();
    const w = this.who(list);
    const keys = new Map<string, { key: string; devices: { key: string; name: string }[]; held: boolean; said: { name: string; seat: string | null } | null }>();
    // `said`: what the identity said the key is (0550), where it did.
    for (const [key, p] of w.personOf) if (p.key === person) keys.set(key, { key, devices: [], held: w.held.has(key), said: w.keyNames.get(key) ?? null });
    for (const [device, key] of w.signsWith) keys.get(key)?.devices.push({ key: device, name: w.names.get(device) ?? '' });
    const cut = [...w.cut.keys()].filter((k) => w.formerly.get(k)?.key === person);
    // Revoked, by which of the identity's keys (0454: a recovery undoes what the key it replaces revoked, where asked).
    const named = (k: string) => [...new Set([...w.signsWith].filter(([, s]) => s === k).map(([d]) => w.names.get(d) ?? '').filter(Boolean))];
    const revoked = revocationsCounting(list, this.identities(list)).filter((r) => r.person === person && r.personKey !== r.subject).map((r) => ({ key: r.subject, by: r.personKey!, names: named(r.subject) }));
    return { keys: [...keys.values()], cut, revoked };
  }

  /** The person a device (or a signing key) is, as their identity vouched for its signing key; null if none (or revoked). */
  async personOf(deviceOrKey: string): Promise<{ key: string; name: string } | null> {
    const w = this.who(await this.records());
    return w.personOf.get(w.signsWith.get(deviceOrKey) ?? deviceOrKey) ?? null;
  }

  /** The people whose identities vouched for signing keys in this workspace: their keys, and the devices that sign with them. */
  async people(): Promise<{ key: string; name: string; keys: string[]; devices: string[] }[]> {
    const w = this.who(await this.records());
    const out = new Map<string, { key: string; name: string; keys: string[]; devices: string[] }>();
    for (const [key, p] of w.personOf) {
      const e = out.get(p.key) ?? { key: p.key, name: p.name, keys: [], devices: [] };
      e.keys.push(key);
      out.set(p.key, e);
    }
    for (const [device, key] of w.signsWith) {
      const p = w.personOf.get(key);
      if (p) out.get(p.key)!.devices.push(device);
    }
    return [...out.values()];
  }

  /** Say, in this workspace, that this device's commits are signed with this key (with its signature). */
  async signsWith(key: KeyPair): Promise<void> {
    if (!(await this.workspace())) return;
    const self = (await this.deviceKey()).publicKey.toString('hex');
    const hex = key.publicKey.toString('hex');
    const name = await this.deviceName();
    const latest = latestBy('signs', self, await this.records());
    if (latest?.subject === hex && latest.name === name) return;
    // With this device's name (0072): what the others call it; and its log in the base, as it said (0504).
    await this.decide('signs', hex, { proof: sign(signsMessage(self), key), name, ...(latest?.writer ? { writer: latest.writer } : {}) });
  }

  /**
   * Say this device's log in the workspace's base (0504): its `signs` again, naming it, so that it writes there once it
   * is in. Nothing where it already says so, or where this device signs with no key yet.
   */
  async nameWriter(writer: string): Promise<void> {
    if (!(await this.workspace())) return;
    const self = (await this.deviceKey()).publicKey.toString('hex');
    const latest = latestBy('signs', self, await this.records());
    if (!latest || latest.writer === writer) return;
    await this.decide('signs', latest.subject, { proof: latest.proof!, ...(latest.name !== undefined ? { name: latest.name } : {}), writer });
  }

  /**
   * The workspace's base (0504): the first made by a device of its owner's, or of its founder's (the genesis's admin,
   * whose device moved it into one); then, each time the owner began settling again (step 4), the one a device of the
   * owner's made after it, naming it. Null: none yet. No one else's device names it.
   */
  async baseRecord(): Promise<MemberRecord | null> {
    const ws = await this.workspace();
    const records = await this.records();
    const made = records.filter((r) => r.kind === 'base' && r.workspace === ws?.id);
    if (!made.length) return null;
    const pin = await this.pin();
    const founders = records.find((r) => r.kind === 'policy' && r.subject === pin && r.op?.t === 'genesis')?.op;
    const owner = (await this.policy(records)).owner;
    const w = this.who(records);
    const personOf = (device: string) => {
      const key = latestBy('signs', device, records)?.subject;
      return key ? (w.personOf.get(key)?.key ?? null) : null;
    };
    const first = (list: MemberRecord[]) => list.sort((a, b) => a.at - b.at || (a.sig < b.sig ? -1 : 1))[0];
    const ofOwner = (r: MemberRecord) => !!owner && personOf(r.by) === owner;
    let at = first(made.filter((r) => !r.previous && (ofOwner(r) || (founders?.t === 'genesis' && founders.admins.includes(personOf(r.by) ?? '')))));
    for (const seen = new Set<string>(); at && !seen.has(at.subject);) {
      seen.add(at.subject);
      const next = first(made.filter((r) => r.previous === at!.subject && ofOwner(r)));
      if (!next) break;
      at = next;
    }
    return at ?? null;
  }

  /** The base's order as the host keeping it last wrote it (0504); null, none. */
  baseOrder(): Promise<BaseOrder | null> {
    return this.store.order();
  }

  /**
   * The base's order, as the host keeping it reads it (0504): written down for every process here, and the records in
   * it kept with the rest (passed on by gossip as any, so a device not yet writing has them). Returns those new here.
   */
  takeFromBase(read: () => Promise<BaseOrder>): Promise<{ order: BaseOrder; kept: MemberRecord[] }> {
    return this.serial(async () => {
      // Read here, in turn with records made here (baseWriter): never an order older than one written.
      const order = await read();
      await this.store.writeOrder(order);
      const kept = await this.store.batch(async () => {
        const out: MemberRecord[] = [];
        for (const r of order.records) if (await this.store.keepRecord(r)) out.push(r);
        return out;
      });
      for (const r of kept) await this.applyOrLater(r, { rethrow: false, secretLater: true });
      // Which secret counts follows the order (0517), which may have changed with nothing new kept: always worked out again.
      await this.applySecret().catch(() => {
        this.unapplied = true;
      });
      return { order, kept };
    });
  }

  /**
   * The base, as the host keeping it lends it (0504): a record of its kinds made here appended at once, where this
   * device writes, and the order it then has; null where it does not write (the record reaches it through one that
   * does). A change made here takes effect here at once.
   */
  baseWriter: ((list: MemberRecord[]) => Promise<BaseOrder | null>) | null = null;

  /** Put an identity's events on record in this workspace (those not yet), so every device can follow its keys. */
  async publishIdentity(events: KeyEvent[]): Promise<void> {
    if (!(await this.workspace())) return;
    const have = new Set((await this.records()).filter((r) => r.kind === 'key-event').map((r) => eventHash(r.event!)));
    for (const e of events) {
      if (have.has(eventHash(e))) continue;
      await this.decide('key-event', e.t === 'icp' ? person0(events) : e.id, { event: e });
    }
  }

  /**
   * Witness, with this device's signing key, each change in a person's log as this device has it (0454; 0453, H2): what
   * it made itself, or took first. Where two changes meet at one place, the one more of the person's devices witnessed
   * is theirs (who.ts, witnessSettle); none said twice.
   */
  async witness(person: string, events: KeyEvent[], key: KeyPair): Promise<void> {
    if (!(await this.workspace())) return;
    const signer = key.publicKey.toString('hex');
    const said = new Set((await this.records()).filter((r) => r.kind === 'witness' && r.signer === signer).map((r) => r.subject));
    for (const e of events) {
      if (e.t === 'icp') continue;
      const hash = eventHash(e);
      if (said.has(hash)) continue;
      await this.decide('witness', hash, { person, signer, proof: sign(witnessMessage(person, hash), key) });
    }
  }

  /** Say, in this workspace, that a signing key is a person's: with their identity's signature (its key now) and the key's own; its log first. */
  async vouch(person: Person, key: KeyPair, o: { held?: boolean } = {}): Promise<void> {
    if (!(await this.workspace())) return;
    await this.publishIdentity(person.events);
    const pk = person.publicKey.toString('hex');
    const k = key.publicKey.toString('hex');
    const held = o.held === true;
    if ((await this.records()).some((r) => r.kind === 'vouch' && r.person === person.id && r.personKey === pk && r.subject === k && r.name === person.name && (r.held === true) === held)) return;
    // A key held by a server (0174: a seat keeping its person's identity), so marked in what the identity signs.
    const m = vouchMessage(k, person.id, person.name, held);
    await this.decide('vouch', k, { person: person.id, personKey: pk, name: person.name, proof: sign(m, identityKeyOf(person)), keyProof: sign(m, key), ...(held ? { held: true as const } : {}) });
  }

  /**
   * A vouch for `key` by a person's identity's key `personKey`, as this workspace has it (not held by a server): its
   * name and signature, the one with `name` first; null where none (0578: a device's own vouch found).
   */
  async vouchSaid(person: string, personKey: string, key: string, name: string): Promise<{ name: string; proof: string } | null> {
    if (!(await this.workspace())) return null;
    const vs = (await this.records()).filter((r) => r.kind === 'vouch' && r.person === person && r.personKey === personKey && r.subject === key && !r.held && typeof r.name === 'string' && typeof r.proof === 'string');
    const v = vs.find((r) => r.name === name) ?? vs.at(-1);
    return v ? { name: v.name!, proof: v.proof! } : null;
  }

  /**
   * Say, in this workspace, that a signing key is a person's whose identity is on
   * another computer, which signed it there (0170: person.ts, vouchFor); with the
   * key's own signature, and the identity's log first.
   */
  async vouchFrom(v: Vouched, key: KeyPair): Promise<void> {
    if (!(await this.workspace())) return;
    await this.publishIdentity(v.events);
    const k = key.publicKey.toString('hex');
    const held = v.held === true;
    if ((await this.records()).some((r) => r.kind === 'vouch' && r.person === v.id && r.personKey === v.personKey && r.subject === k && r.name === v.name && (r.held === true) === held)) return;
    // Marked held where the identity said so (0174: a seat approved from the app): the mark is in what it signed.
    await this.decide('vouch', k, { person: v.id, personKey: v.personKey, name: v.name, proof: v.proof, keyProof: sign(vouchMessage(k, v.id, v.name, held), key), ...(held ? { held: true as const } : {}) });
  }

  /**
   * Pass on a person's revocation of one of their signing keys (signed by
   * `personKey`, one of their identity's keys), in this workspace, with the
   * commits this device has (`heads`): what the key signed among them still
   * counts, and nothing else it signs (its cutoff, 0066).
   */
  async revokeKey(person: string, personKey: string, key: string, proof: string, heads: string[] = [], o: { lost?: boolean } = {}): Promise<void> {
    if (!(await this.workspace())) return;
    if ((await this.records()).some((r) => r.kind === 'revoke-key' && r.person === person && r.subject === key && r.personKey === personKey && (r.lost === true || !o.lost))) return;
    // With the policy as this device has it: what the key signed of it still counts, and nothing after (0072). Lost or
    // stolen (0454): said in it, for every device here to make the secret anew.
    await this.decide('revoke-key', key, { person, personKey, proof, heads: [...new Set(heads)].sort(), policyHeads: (await this.policy()).heads, ...(o.lost ? { lost: true as const } : {}) });
  }

  /**
   * Signing keys whose word no longer counts here (revoked by their person, or
   * no longer theirs since their identity was recovered), with whose they were
   * and the commits that still count as theirs (every cutoff said of them,
   * together); for judging commits (gate.ts).
   */
  async cutKeys(): Promise<Map<string, { person: string; heads: string[] }>> {
    const list = await this.records();
    const ids = this.identities(list);
    const w = this.who(list);
    const now = w.personOf;
    const out = new Map<string, { person: string; heads: string[] }>();
    // Dropped here (0072): its cutoff the commits the dropper had.
    for (const [key, heads] of (await this.policy(list)).dropped) {
      const p = now.get(key) ?? w.formerly.get(key);
      if (p) out.set(key, { person: p.key, heads: [...heads].sort() });
    }
    for (const r of revocationsCounting(list, ids)) {
      if (now.has(r.subject)) continue;
      const had = out.get(r.subject);
      out.set(r.subject, { person: r.person!, heads: [...new Set([...(had?.heads ?? []), ...(r.heads ?? [])])].sort() });
    }
    return out;
  }

  /** Signing keys an identity vouched for here whose vouches no longer count (dropped when it was recovered): to revoke, with a cutoff. */
  async droppedKeys(person: string): Promise<string[]> {
    const list = await this.records();
    const counting = this.who(list).personOf;
    const revoked = new Set(list.filter((r) => r.kind === 'revoke-key' && r.person === person).map((r) => r.subject));
    return [...new Set(list.filter((r) => r.kind === 'vouch' && r.person === person && !counting.has(r.subject) && !revoked.has(r.subject)).map((r) => r.subject))];
  }

  // The policy (policy.ts, 0066) -----------------------------------------------

  /** The genesis this workspace is pinned to (made since policies, or joined by a link that names it); null: one from before. */
  pin(): Promise<string | null> {
    return this.settings.pin();
  }

  setPin(genesis: string): Promise<void> {
    return this.settings.setPin(genesis);
  }

  /**
   * Whether this copy may start afresh (0138): this device is out of the
   * workspace (its key dropped, or its person taken out), and its key is still
   * this person's (not revoked: a computer taken from them starts nothing).
   */
  async mayStartAfresh(person: string, key: KeyPair): Promise<boolean> {
    if (!(await this.workspace()) || !(await this.pin())) return false;
    const self = (await this.deviceKey()).publicKey.toString('hex');
    if (!(await this.removed()).includes(self)) return false;
    return this.who(await this.records()).personOf.get(key.publicKey.toString('hex'))?.key === person;
  }

  /**
   * Start this copy afresh (0138): a device out of its workspace, with no way
   * back in (its key blocked for good, or no one left to let it in), goes on
   * as a workspace of its own, this person its owner. The same workspace id
   * (what private paths are hashed with, and spaces' ids made from), a new
   * secret, and a new genesis pinned here, under which the permissions and
   * spaces go on as they were; no one else is in it, and its old policy, links
   * and secrets are let go of. Who signs with which key (signs, vouches, key
   * events) stays on record. The devices of the old workspace never take it:
   * they hold this device out. Its genesis.
   */
  async startAfresh(person: string, key: KeyPair): Promise<string> {
    if (!(await this.mayStartAfresh(person, key))) throw new Error('Only a device out of its workspace starts it afresh, as the person whose key it still signs with');
    const old = await this.policy();
    const perms = [...old.perms].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const spaces = [...old.spaces].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const LET_GO: RecordKind[] = ['policy', 'ack', 'secret', 'rekey', 'link', 'revoke-link', 'base'];
    await this.serial(async () => {
      if (this.unapplied) await this.reconcileNow();
      await this.store.writeRecords((await this.records()).filter((r) => !LET_GO.includes(r.kind)));
      // The base and its order too (0504): the workspace's policy begins again, in a base of its own.
      await this.store.forgetOrder();
      await this.settings.write((g) => g.unsetSetting('kuraa.revokedlinks', { all: true }));
      await this.settings.write((g) => g.unsetSetting('kuraa.genesis'));
      await rm(this.inviting.linksFile, { force: true });
    });
    await this.newSecret();
    await this.applySecret();
    const genesis = await this.makePolicy({ t: 'genesis', admins: [person], legacy: false }, key);
    await this.setPin(genesis);
    const make = (op: PolicyOp) => this.makePolicy(op, key);
    for (const [path, perm] of perms) await make({ t: 'perm', path, ...perm });
    for (const [id, s] of spaces) {
      // A space is made by someone it holds: made for this person first where it does not, then given its audience.
      if (!s.audience.includes(person) && !s.audience.includes('admins')) await make({ t: 'space', id, audience: [person] });
      await make({ t: 'space', id, audience: s.audience });
    }
    return genesis;
  }

  /** The workspace's policy, as the operations on record make it. */
  async policy(list?: MemberRecord[]): Promise<Policy> {
    const records = list ?? (await this.records());
    const ws = await this.workspace();
    const pin = await this.pin();
    // Worked out once for the same records (0071): it is asked for often, and costs more the more there are.
    // Nothing in it depends on this computer's clock.
    // By the records it is worked out from alone (0099): operations, and who people are (their logs, vouches and
    // revocations). Acknowledgements, names, links and the rest, which come often, change nothing of it.
    // From the base's order where there is one (0504): what is in it alone counts, each judged where it fell.
    // Where there is none, all of them in the order every device places what its base's order lacks (0616).
    const ordered = await this.inOrder(records, ws?.id ?? '', pin);
    const inOrder = !!ordered;
    const from = ordered ?? records;
    const key = hashing('sha256').update(`${ws?.id ?? ''}\0${pin ?? ''}\0${inOrder ? 'order' : ''}\0`).update(from.filter((r) => POLICY_KINDS.has(r.kind)).map((r) => r.sig).join('\n')).digest('hex');
    if (this.policyMemo?.key === key) return this.policyMemo.policy;
    const policy = Promise.resolve().then(() => (ordered ? policyInOrder(ordered, ws?.id ?? '', pin) : this.evaluatePolicy(records, ws?.id ?? '', pin)));
    this.policyMemo = { key, policy };
    policy.catch(() => {
      if (this.policyMemo?.policy === policy) this.policyMemo = null;
    });
    return policy;
  }

  private policyMemo: { key: string; policy: Promise<Policy> } | null = null;

  /**
   * The records in the base's order (0504), and after it what has come here that is not in it yet (no device here
   * writes yet, or none that writes has appended it), placed as a workspace from before moves (movingOrder): a change
   * takes effect as it arrives, and is put in its place in the order once there. Null: no order here that begins with
   * this workspace's genesis (no base yet, a device still joining).
   */
  private async inOrder(records: MemberRecord[], workspace: string, pin: string | null): Promise<MemberRecord[] | null> {
    const order = await this.store.order();
    if (!pin || !order?.records.some((r) => r.subject === pin)) return null;
    const inIt = new Set(order.records.map(recordKey));
    return [...order.records, ...movingOrder(records.filter((r) => !inIt.has(recordKey(r))), workspace)];
  }

  /**
   * The policy records make under a genesis where there is no base's order (0616): in one order, the one every device
   * places what its base's order lacks in (movingOrder: who is who first, the operations parents first then by ID, each
   * revocation and mark of a held key after the last operation its maker had seen), each judged by all before it, as
   * the base's order is (policyInOrder). None pinned, no policy yet.
   */
  private evaluatePolicy(records: MemberRecord[], workspace: string, pin: string | null): Policy {
    return policyInOrder(movingOrder(records, workspace), workspace, pin);
  }

  /** The policy operations on record in this workspace, by ID. */
  async policyEntries(): Promise<Map<string, PolicyEntry>> {
    const ws = await this.workspace();
    return new Map((await this.records()).filter((r) => r.kind === 'policy' && r.workspace === ws?.id).map((r) => [r.subject, policyEntry(r)]));
  }

  /** The person a signing key is or was (a key revoked, for its past word), as the records say; null if no one's. */
  async personOfKey(key: string): Promise<string | null> {
    const w = this.who(await this.records());
    return (w.personOf.get(key) ?? w.formerly.get(key))?.key ?? null;
  }

  /**
   * The devices whose person is an admin of the workspace (null if there is no
   * policy yet), and the person each device is, where known: who may remove a
   * device (an admin, or the same person: 0068).
   */
  private async managers(list?: MemberRecord[]): Promise<{ managers: Set<string> | null; persons: Map<string, string>; adminDevices: Set<string>; assigners: Set<string> }> {
    const records = list ?? (await this.records());
    const policy = await this.policy(records);
    const w = this.who(records);
    const self = (await this.deviceKey()).publicKey.toString('hex');
    const persons = new Map<string, string>();
    const managers = new Set<string>();
    const assigners = new Set<string>();
    for (const d of [self, ...(await this.members()).map((m) => m.key)]) {
      const id = w.personOf.get(w.signsWith.get(d) ?? '')?.key ?? null;
      if (id) persons.set(d, id);
      if (policy.isAdmin(id)) managers.add(d);
      if (policy.mayAssignAdmins(id)) assigners.add(d);
    }
    return { managers: policy.founded ? managers : null, persons, adminDevices: new Set(managers), assigners };
  }

  /**
   * Whether a device may remove another (0068, 0070): with no policy, any; its
   * own person, always; an admin, a member's computer; the owner, anyone's; a
   * server, only the owner (0099).
   */
  async mayRemove(device: string, other: string): Promise<boolean> {
    const { managers, persons, adminDevices, assigners } = await this.managers();
    if (!managers) return true;
    if (await this.isServerDevice(other)) return assigners.has(device);
    const whose = persons.get(device);
    if (whose && whose === persons.get(other)) return true;
    return managers.has(device) && (!adminDevices.has(other) || assigners.has(device));
  }

  /** The person (identity ID) a device is, as its signing key's vouch says; null if none. */
  async personIdOf(device: string): Promise<string | null> {
    return (await this.personOf(device))?.key ?? null;
  }

  /**
   * Who a device (or a signing key) is, to the policy: its person (identity ID);
   * or, for a server's (0099), the server's key, which the policy names it by;
   * null if neither.
   */
  async whoIs(deviceOrKey: string): Promise<string | null> {
    const records = await this.records();
    const w = this.who(records);
    const key = w.signsWith.get(deviceOrKey) ?? deviceOrKey;
    const person = w.personOf.get(key)?.key;
    if (person) return person;
    return (await this.policy(records)).isServer(key) ? key : null;
  }

  /** Whether a device is a server's (0099): it signs with a key the policy has as a server's. */
  async isServerDevice(device: string): Promise<boolean> {
    const records = await this.records();
    const key = this.who(records).signsWith.get(device);
    return !!key && !this.who(records).personOf.has(key) && (await this.policy(records)).isServer(key);
  }

  /** Servers' keys, now or before (0099): those whose joins as a server counted. */
  async everServers(list?: MemberRecord[]): Promise<Set<string>> {
    const records = list ?? (await this.records());
    const policy = await this.policy(records);
    return new Set(records.filter((r) => r.kind === 'policy' && r.op?.t === 'join' && r.op.role === 'server' && policy.counted.has(r.subject)).map((r) => r.signer!));
  }

  /** What servers, now or before, call themselves (0099): their devices' names, by the server's key. */
  async serverNames(): Promise<Map<string, string>> {
    const records = await this.records();
    const w = this.who(records);
    const out = new Map<string, string>();
    for (const key of await this.everServers(records)) {
      const name = [...w.signsWith].filter(([, k]) => k === key).map(([d]) => w.names.get(d) ?? '').find(Boolean);
      if (name) out.set(key, name);
    }
    return out;
  }

  /** The servers in the workspace (0099): each one's key, and its devices here with their names. */
  async servers(): Promise<{ key: string; devices: { key: string; name: string }[] }[]> {
    const records = await this.records();
    const w = this.who(records);
    const policy = await this.policy(records);
    return [...policy.servers].sort().map((key) => ({
      key,
      devices: [...w.signsWith].filter(([, k]) => k === key).map(([device]) => ({ key: device, name: w.names.get(device) ?? '' })),
    }));
  }

  /** Whether a device's person is an admin of the workspace (or of `group`); with no policy yet, every member is (0038). */
  async mayManage(device: string, group: string = WORKSPACE): Promise<boolean> {
    const policy = await this.policy();
    if (!policy.founded) return true;
    return policy.isAdmin(await this.personIdOf(device), group);
  }

  /** Make a policy operation, signed with this person's signing key, after all this device knows of. */
  async makePolicy(op: PolicyOp, key: KeyPair): Promise<string> {
    const ws = await this.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    const policy = op.t === 'genesis' ? null : await this.policy();
    // Signed by a key dropped here (this computer blocked, 0072), an operation counts for nothing: not made (0138).
    if (policy?.dropped.has(key.publicKey.toString('hex'))) throw new Error(BLOCKED_HERE);
    const parents = policy?.heads ?? [];
    // Signed by a key a server holds (0174), a change to the workspace itself would count for nothing: signed instead
    // by its person's present key, in their browser, once they confirm it (step 2); with none, not made.
    // A seat founding a workspace (0384: its person's settings' store, the one a seat founds) has it founded by its
    // person's present key where it has one, as they chose: in their browser, confirmed with their passkey.
    const held = op.t === 'genesis'
      ? !!this.present && (await this.isHeld(key.publicKey.toString('hex')))
      : !!policy && policy.rulesVersion >= 14 && CHANGES_WORKSPACE.has(op.t) && (await this.isHeld(key.publicKey.toString('hex')));
    if (held && !this.present) throw new Error(HELD_HERE);
    const e = held ? await this.presentEntry(ws.id, op, parents) : makeOp(ws.id, op, parents, key);
    await this.decide('policy', e.id, { op: e.op, parents: e.parents, signer: e.signer, proof: e.proof });
    return e.id;
  }

  /**
   * A seat's person's present key (0174, step 2): what this device's own key, held by a server, may not sign of the
   * workspace's changes, it asks their browser to, once they confirm. Null: none (signed in from the Kuraa app).
   */
  present: PresentSigner | null = null;

  /** An operation signed by one of the present keys (the page's): what each would sign sent to it, the signature checked. */
  private async presentEntry(workspace: string, op: PolicyOp, parents: string[]): Promise<PolicyEntry> {
    const present = this.present!;
    const sorted = [...new Set(parents)].sort();
    const names = new Map((await this.people()).map((p) => [p.key, p.name]));
    const { key, signature } = await present.sign((k) => policyMessage(workspace, op, sorted, k), describeChange(op, (id) => names.get(id) ?? null));
    if (!present.keys.includes(key) || !crypto.verify(policyMessage(workspace, op, sorted, key), Buffer.from(signature, 'hex'), Buffer.from(key, 'hex'))) throw new Error(NOT_CONFIRMED);
    return { id: opHash(workspace, op, sorted, key), op, parents: sorted, signer: key, proof: signature };
  }

  /** Say in this workspace that a present key is its person's (0174, step 2): their identity's word and the key's own, given. */
  async passVouch(v: PresentVouch): Promise<void> {
    if (!(await this.workspace())) return;
    // Said already; and said with what it is (0550), where this one says nothing of it, so as not to unsay it.
    const named = (r: MemberRecord) => (v.keyName === undefined || (r.keyName === v.keyName && r.seat === v.seat));
    if ((await this.records()).some((r) => r.kind === 'vouch' && r.subject === v.key && r.person === v.person && r.personKey === v.personKey && r.name === v.name && !r.held && named(r))) return;
    const keyName = v.keyName !== undefined && v.keyNameProof ? { keyName: v.keyName, ...(v.seat ? { seat: v.seat } : {}), keyNameProof: v.keyNameProof } : {};
    await this.decide('vouch', v.key, { person: v.person, personKey: v.personKey, name: v.name, proof: v.proof, keyProof: v.keyProof, ...keyName });
  }

  /**
   * Say what one of a person's keys is among their devices (0550: a browser approved before its name was signed), by
   * their identity's word (`proof`, keyNameMessage, by `personKey`): the vouch for it said again with it, as it was
   * signed. Whether it was said: not where no vouch by that key of the identity is here (nor one held by a server), or
   * one says so already.
   */
  async nameKey(person: string, personKey: string, key: string, name: string, seat: string | null, proof: string): Promise<boolean> {
    if (!(await this.workspace())) return false;
    const vs = (await this.records()).filter((r) => r.kind === 'vouch' && r.subject === key && r.person === person && r.personKey === personKey && !r.held);
    const v = vs.reduce<MemberRecord | null>((a, b) => (!a || b.at > a.at || (b.at === a.at && b.sig > a.sig) ? b : a), null);
    if (!v || (v.keyName === name && (v.seat ?? null) === seat)) return false;
    await this.decide('vouch', key, { person, personKey, name: v.name!, proof: v.proof!, keyProof: v.keyProof!, keyName: name, ...(seat ? { seat } : {}), keyNameProof: proof });
    return true;
  }

  /**
   * A change to the policy that only an admin may make (`group`'s, or the
   * workspace's): refused here first if this person may not, and checked after.
   */
  async adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'rule' | 'perm' | 'owner' }>, key: KeyPair): Promise<void> {
    const policy = await this.policy();
    const me = this.who(await this.records()).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    if (!policy.founded) throw new Error(NO_POLICY);
    // The owner's (0070): giving the role; making, unmaking or taking out admins; the owner is never made a member or taken out.
    if (op.t === 'owner' && !policy.isOwner(me)) throw new Error('Only the owner gives the owner’s role');
    if ((op.t === 'grant' || op.t === 'revoke') && op.group === WORKSPACE) {
      if (op.who === policy.owner && (op.t === 'revoke' || op.role !== 'admin')) throw new Error('The owner stays an admin and in the workspace: they give the owner’s role to someone else first');
      const admin = policy.groups.get(WORKSPACE)?.get(op.who) === 'admin';
      if (((op.t === 'grant' && (op.role === 'admin' || admin)) || (op.t === 'revoke' && admin && op.who !== me)) && !policy.mayAssignAdmins(me)) {
        throw new Error('Only the workspace’s owner makes, unmakes or takes out admins');
      }
    }
    if (op.t === 'owner') {
      // Checked above.
    } else if (op.t === 'rule' || op.t === 'perm') {
      if (!policy.isAdmin(me)) throw new Error('Only an admin of this workspace can say who may change what');
    } else if (!policy.isAdmin(me, op.group) && !(op.t === 'revoke' && op.who === me)) {
      throw new Error(op.group === WORKSPACE ? 'Only an admin of this workspace can change who is in it' : `Only an admin of ${op.group} can change who is in it`);
    }
    const id = await this.makePolicy(op, key);
    if (!(await this.policy()).applied.includes(id)) throw new Error('That change is not allowed');
  }

  /**
   * Make again, on purpose, an operation that lost a clash (0078): the same
   * change, as this person's, after everything this device holds (so after
   * both), with the commits this device has (`tips`) as a removal's cutoff. A
   * join, which only its maker makes, is made again as a grant of the same place.
   * Refused if this person may not make it now; checked after.
   */
  async redo(op: string, key: KeyPair, tips: string[]): Promise<void> {
    if (!(await this.pin())) throw new Error(NO_POLICY);
    const records = await this.records();
    const r = records.find((x) => x.kind === 'policy' && x.subject === op);
    const was = r?.op;
    if (!r || !was) throw new Error('No such change');
    const by = this.who(records).personOf.get(r.signer!)?.key ?? null;
    const cutoff = [...new Set(tips)].sort();
    // A server's join is its own to make (0099): no one makes it again for it.
    if (was.t === 'join' && was.role === 'server') throw new Error('A server’s joining is the server’s own: invite it again');
    const again: PolicyOp = was.t === 'join' ? { t: 'grant', group: was.group, who: by ?? '', role: was.role as Role }
      : was.t === 'revoke' ? { ...was, cutoff }
        : was.t === 'drop' ? { ...was, cutoff }
          : was;
    if (again.t === 'grant' && !again.who) throw new Error('Whose that change was is not known here');
    if (['genesis', 'seal', 'verifier', 'admit'].includes(again.t)) throw new Error('That change is not one to make again');
    const made = await this.makePolicy(again, key);
    if (!(await this.policy()).counted.has(made)) throw new Error('You may not make that change');
  }

  /**
   * Say how much of the policy this device holds (0072), if that changed since
   * it last said: an acknowledgement, by which its person confirms the removals
   * in it. Whether it said anything.
   */
  async acknowledge(): Promise<boolean> {
    if (!(await this.workspace())) return false;
    const records = await this.records();
    const policy = await this.policy(records);
    const self = (await this.deviceKey()).publicKey.toString('hex');
    if (!policy.founded || !policy.heads.length || !(await this.devices(records)).in.has(self)) return false;
    if ((latestBy('ack', self, records)?.policyHeads ?? []).join() === policy.heads.join()) return false;
    await this.decide('ack', hashing('sha256').update(`kuraa-ack\0${policy.heads.join(',')}`).digest('hex'), { policyHeads: policy.heads });
    return true;
  }

  /**
   * Whether a device has said it holds this device's join by a link (0136): the policy it last acknowledged (0072)
   * comes after the join `signer` made by link `link`. Until it has, it may not know this device is in.
   */
  async holdsJoin(device: string, link: string, signer: string): Promise<boolean> {
    const records = await this.records();
    const heads = latestBy('ack', device, records)?.policyHeads ?? [];
    if (!heads.length) return false;
    const entries = new Map(records.filter((r) => r.kind === 'policy').map((r) => [r.subject, policyEntry(r)]));
    const joins = new Set([...entries].filter(([, e]) => e.op.t === 'join' && e.op.link === link && e.signer === signer).map(([id]) => id));
    if (!joins.size) return false;
    const seen = new Set<string>();
    for (const todo = [...heads]; todo.length;) {
      const id = todo.pop()!;
      if (joins.has(id)) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      todo.push(...(entries.get(id)?.parents ?? []));
    }
    return false;
  }

  /**
   * The removals that count (0072: people taken out of the workspace, computers
   * dropped), the latest first, with who confirmed each: the people, but
   * whoever made it and whoever it took out, whose devices' acknowledgements
   * say they hold it.
   */
  async confirmations(limit = 10): Promise<{ op: string; kind: 'person' | 'computer' | 'server' | 'server-out'; who: string; by: string | null; confirmedBy: string[] }[]> {
    const records = await this.records();
    const policy = await this.policy(records);
    const w = this.who(records);
    const entries = new Map(records.filter((r) => r.kind === 'policy').map((r) => [r.subject, policyEntry(r)]));
    // A server, now or before (0099), by its key: its devices confirm, as people's do.
    const servers = await this.everServers(records);
    const personOfKey = (k: string) => (w.personOf.get(k) ?? w.formerly.get(k))?.key ?? (servers.has(k) ? k : null);
    // What each person's devices hold of the policy: all their acknowledged heads descend from.
    const held = new Map<string, Set<string>>();
    for (const device of new Set(records.filter((r) => r.kind === 'ack').map((r) => r.by))) {
      const ack = latestBy('ack', device, records)!;
      const person = personOfKey(w.signsWith.get(device) ?? '');
      if (!person) continue;
      const seen = held.get(person) ?? new Set<string>();
      for (const todo = [...(ack.policyHeads ?? [])]; todo.length;) {
        const id = todo.pop()!;
        if (seen.has(id)) continue;
        seen.add(id);
        todo.push(...(entries.get(id)?.parents ?? []));
      }
      held.set(person, seen);
    }
    const out: { op: string; kind: 'person' | 'computer' | 'server' | 'server-out'; who: string; by: string | null; confirmedBy: string[] }[] = [];
    for (const id of [...policy.applied].reverse()) {
      const e = entries.get(id);
      if (!e) continue;
      const who = e.op.t === 'revoke' && e.op.group === WORKSPACE ? e.op.who : e.op.t === 'drop' ? personOfKey(e.op.key) : null;
      if (!who) continue;
      const by = personOfKey(e.signer);
      const confirmedBy = [...held].filter(([p, ops]) => p !== by && p !== who && ops.has(id)).map(([p]) => p).sort();
      // A server taken out, or its key dropped for good (0099); a person taken out; a computer removed.
      const kind = e.op.t === 'drop' ? (servers.has(e.op.key) ? 'server' : 'computer') : servers.has(who) ? 'server-out' : 'person';
      out.push({ op: id, kind, who, by, confirmedBy });
      if (out.length >= limit) break;
    }
    return out;
  }

  /**
   * A new space, its ID its maker's (0121: spaceIdFor), so no one else makes it
   * again at the same time: its ID.
   */
  async newSpace(audience: string[], key: KeyPair): Promise<string> {
    const ws = await this.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    const me = this.who(await this.records()).personOf.get(key.publicKey.toString('hex'))?.key;
    if (!me) throw new Error('Only a person makes a space');
    const nonce = randomBytes(16).toString('hex');
    const id = spaceIdFor(ws.id, me, nonce);
    await this.makeSpace(id, audience, key, nonce);
    return id;
  }

  /** Make a space, or change who reads it (0066): checked after, as the policy judges it. */
  async makeSpace(id: string, audience: string[], key: KeyPair, nonce?: string): Promise<void> {
    if (!(await this.pin())) throw new Error(NO_POLICY);
    const op: PolicyOp = { t: 'space', id, audience: [...new Set(audience)].sort(), ...(nonce ? { nonce } : {}) };
    const made = await this.makePolicy(op, key);
    if (!(await this.policy()).applied.includes(made)) throw new Error('That audience is not one you may make');
  }

  /**
   * Write the policy down for a workspace just made (`fresh`): its genesis,
   * naming this person its owner, pinned.
   */
  async ensureGenesis(person: string, key: KeyPair, fresh: boolean): Promise<void> {
    if (!fresh || !(await this.workspace()) || (await this.pin())) return;
    await this.setPin(await this.makePolicy({ t: 'genesis', admins: [person], legacy: false }, key));
  }

  /** What this device knows, to judge a record by. */
  private async standing(): Promise<Standing> {
    const ws = await this.workspace();
    const { out, back } = await this.devices();
    return {
      workspace: ws?.id ?? '',
      self: (await this.deviceKey()).publicKey.toString('hex'),
      members: new Set((await this.members()).map((m) => m.key)),
      removed: new Set(out),
      // A device that may come back (0433): what it says of its new key and its person's vouch is taken (judge).
      back,
      ...(await this.managers()),
      // Records dated ahead of this device's clock wait (FUTURE_MS).
      now: this.clock(),
    };
  }

  /**
   * Drop one of a person's signing keys here (0072): the computer that signs
   * with it stops syncing, and what it signs from now on counts for nothing; what
   * it signed among `cutoff` (the commits this device has) still counts. Its own
   * person's to do, or an admin's (the owner's, for an admin's computer).
   */
  async dropKey(target: string, cutoff: string[], key: KeyPair): Promise<void> {
    if (!(await this.pin())) throw new Error(NO_POLICY);
    const made = await this.makePolicy({ t: 'drop', key: target, cutoff: [...new Set(cutoff)].sort() }, key);
    if (!(await this.policy()).applied.includes(made)) throw new Error('Only an admin of this workspace (the owner, for an admin’s), or whoever it is, can remove a computer');
  }

  /**
   * Make the config say what the records say (the records are what counts; the
   * config is them applied): a device removed on record is removed here, one
   * paired on record is a remote here, a link revoked on record is revoked here.
   * Run when this device starts, and after a record could not be applied, so a
   * record kept but not applied (stopped in between, or git config could not be
   * written) is applied in the end. Remotes added by hand, or for a device not
   * on record (joining: the link's maker), are left as they are.
   */
  reconcile(): Promise<void> {
    return this.serial(() => this.reconcileNow());
  }

  private unapplied = false;

  private async reconcileNow(): Promise<void> {
    const list = await this.records();
    const ws = await this.workspace();
    if (!ws) return;
    // A workspace from before 0136: its config, which holds the secret, was readable by everyone on the computer.
    await this.settings.closeConfig();
    const mine = list.filter((r) => r.workspace === ws.id);
    // Removals from before (0072: none made now).
    const removed = new Set(await this.settings.getAll('kuraa.removed'));
    const remotes = new Set((await this.remotes()).map((m) => m.key));
    for (const r of mine) if (r.kind === 'remove' && (!removed.has(r.subject) || remotes.has(r.subject))) {
      await this.removeMemberNow(r.subject);
      removed.add(r.subject);
    }
    await this.syncRemotesNow();
    const revoked = new Set(await this.revokedLinks());
    for (const r of mine) if (r.kind === 'revoke-link' && !revoked.has(r.subject)) {
      await this.settings.write((g) => g.addSetting('kuraa.revokedlinks', r.subject));
      revoked.add(r.subject);
    }
    await this.applySecret();
    this.unapplied = false;
  }

  /**
   * The workspace's secret as the records say (made anew when a device is removed), into the config; none if none says.
   * Which one, the base's order says (0517, policyOrder.ts, currentSecret): the one the last mark of a device not out
   * names, once its record is here; where there is no order, the latest by its maker's clock. By the clock alone, a
   * device whose clock ran ahead made a secret that stayed the latest after a later removal's, which the device removed
   * knew. Not a record made by a device now out (0136): a device does not take one from a device out (judge), but one
   * taken while its maker was in stayed current, so a device that held it went on being found by a secret the removed
   * one made. Whoever removes a device makes the secret anew; worked out again whenever who is out, or the order, may
   * have changed (takeNow, apply, takeFromBase).
   */
  private async applySecret(): Promise<void> {
    const ws = await this.workspace();
    if (!ws) return;
    const records = await this.records();
    if (!records.some((r) => r.kind === 'secret' && r.workspace === ws.id)) return;
    const { out } = await this.devices();
    const current = currentSecret(records, ws.id, out, await this.inOrder(records, ws.id, await this.pin()));
    if (current && current.subject !== ws.secret) {
      await this.settings.closeConfig();
      await this.settings.write((g) => g.setSetting('kuraa.secret', current.subject));
    }
  }

  /**
   * Whether the workspace's secret was made anew after a key's revocation (`revocation`, as lost: Peers.lostHere) by a
   * device still in (0473 M7, 0517): in the base's order, a mark after it; with no order, one dated at or after it.
   * One a device now out made, dated ahead before its key's revocation reached the others (a stolen device's), says
   * nothing, as applySecret passes it over too.
   */
  async secretSince(revocation: Pick<MemberRecord, 'at'> & { sig?: string }): Promise<boolean> {
    const ws = await this.workspace();
    const records = await this.records();
    const { out } = await this.devices(records);
    return secretAnewSince(records, ws?.id ?? '', out, await this.inOrder(records, ws?.id ?? '', await this.pin()), revocation);
  }

  /**
   * Make the workspace's secret anew, on record (passed on to the members, never
   * to a removed device): devices find each other by it, so a device removed,
   * which knew the old one, can no longer find them. The new one is the secret
   * from now on, here and on each member as the record reaches it. With it, in the
   * same step, the mark that it was made (0517: `rekey`, naming its record, not
   * the secret), which the base orders, and whose place there makes it count.
   */
  async newSecret(): Promise<string> {
    const secret = randomBytes(32).toString('hex');
    await this.serial(() => this.store.batch(async () => {
      // The latest counts where there is no order yet: later than any on record, even if this computer's clock is behind (0071).
      const latest = Math.max(0, ...(await this.records()).filter((r) => r.kind === 'secret').map((r) => r.at));
      const at = Math.max(this.clock(), latest + 1);
      const made = await this.decideNow('secret', secret, { at });
      await this.decideNow('rekey', rekeyOf(made), { at });
    }));
    return secret;
  }

  /** This device's clock (ms), for when the secret is made and for judging records dated ahead: a test's to set. */
  clock: () => number = () => Date.now();

  /** The topics of the invite links members made that still let people in (inviting.ts, linkTopics). */
  linkTopics(now = Date.now()): Promise<{ topics: string[]; next: number }> {
    return this.inviting.linkTopics(now);
  }

  /** Apply a record taken; if it cannot be now, it will be (reconcile) before the next change. */
  private async applyOrLater(r: MemberRecord, o: { rethrow: boolean; secretLater?: boolean }): Promise<void> {
    try {
      await this.apply(r, o);
    } catch (e) {
      this.unapplied = true;
      if (o.rethrow) throw e;
    }
  }

  /** Apply a record taken. */
  private async apply(r: MemberRecord, o: { secretLater?: boolean } = {}): Promise<void> {
    // Pairings from before say nothing now (0072); removals from before still count.
    if (r.kind === 'remove') await this.removeMemberNow(r.subject);
    else if (r.kind === 'revoke-link' && !(await this.revokedLinks()).includes(r.subject)) await this.settings.write((g) => g.addSetting('kuraa.revokedlinks', r.subject));
    // The secret, its mark (0517), or who is out, and so whose secret counts (0136); `secretLater`: once for all the records being taken.
    if (!o.secretLater && (SECRET_KINDS.has(r.kind) || CHANGES_WHO.has(r.kind))) await this.applySecret();
    // signs, vouch, revoke-key, link, key-event: kept as they are, and read from the records.
  }

  /**
   * A change this device makes: signed with its key, kept, applied here, and
   * passed on. Any member may make one, and every other takes it (records.ts, judge).
   */
  decide(kind: RecordKind, subject: string, extra: Decided = {}): Promise<MemberRecord> {
    return this.serial(() => this.decideNow(kind, subject, extra));
  }

  /** decide, in turn already (serial). */
  private async decideNow(kind: RecordKind, subject: string, extra: Decided = {}): Promise<MemberRecord> {
    const ws = await this.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    if (this.unapplied) await this.reconcileNow();
    const r = signRecord({ kind, workspace: ws.id, subject, ...extra }, await this.deviceKey());
    await this.store.keepRecord(r);
    await this.applyOrLater(r, { rethrow: true });
    const order = this.baseWriter && BASE_KINDS.has(kind) ? await this.baseWriter([r]) : null;
    if (order) await this.store.writeOrder(order);
    await this.syncRemotesOrLater();
    return r;
  }

  /**
   * Records from another device: each taken as records.ts (judge) says, until
   * no more can be (one taken may make another's maker known to be in).
   * Returns those taken.
   */
  takeRecords(list: unknown[]): Promise<MemberRecord[]> {
    return this.serial(async () => {
      // Kept all at once, written down once (not the whole file again for each).
      const taken = await this.store.batch(async () => {
        const was = await this.records();
        try {
          const kept = await this.takeNow(list);
          // What they make of the policy can be worked out, or none of them is kept (0136).
          if (kept.some((r) => POLICY_KINDS.has(r.kind))) await this.policy();
          return kept;
        } catch (e) {
          if (!(e instanceof PolicyTooLarge) && !(e instanceof PeopleTooMany)) throw e;
          await this.setBack(was, e);
          return [];
        }
      });
      // Into the base at once, where this device writes (0504): what it takes counts here as it did before.
      const ofBase = taken.filter((r) => BASE_KINDS.has(r.kind));
      const order = this.baseWriter && ofBase.length ? await this.baseWriter(ofBase) : null;
      if (order) await this.store.writeOrder(order);
      return taken;
    });
  }

  /**
   * Why this workspace's records are no longer taken here, if they are not (0136): with those last
   * offered, its history of permissions was more than is worked out (PolicyTooLarge), or its records
   * of who people are more than are kept (PeopleTooMany). Someone in
   * the workspace made far more operations than people do, by design; every device they reach
   * would be held for minutes, or stopped, at each start. This device keeps the policy as it was
   * and takes none of them, nor (as each device passes them on with the rest) what comes with them.
   */
  tooLarge: string | null = null;
  /** Records offered and not kept for that, by signature: not worked out again each time they are passed on. */
  private readonly refused = new Set<string>();

  /** The records as they were before some were taken that made the policy too large to work out (or people's records too many); those, remembered as refused. */
  private async setBack(was: MemberRecord[], why: PolicyTooLarge | PeopleTooMany): Promise<void> {
    const had = new Set(was.map((r) => r.sig));
    // Never more remembered than a few floods' worth: past that, forgotten, and worked out again if offered.
    if (this.refused.size > 100_000) this.refused.clear();
    for (const r of await this.records()) if (!had.has(r.sig)) this.refused.add(r.sig);
    await this.store.restore(was);
    this.policyMemo = null;
    this.tooLarge = why.message;
    // What taking them did to git's settings (remotes, the secret), as the records kept say.
    this.unapplied = true;
    await this.reconcileNow().catch(() => undefined);
  }

  private async takeNow(list: unknown[]): Promise<MemberRecord[]> {
    if (this.unapplied) await this.reconcileNow();
    const known = new Set([...(await this.records()).map((r) => r.sig), ...this.refused]);
    // Those held already (or refused) passed over before their signatures are checked: every device passes on all it has.
    const sigOf = (v: unknown) => (typeof v === 'object' && v !== null ? (v as { sig?: unknown }).sig : undefined);
    let waiting = list.filter((v) => !known.has(sigOf(v) as string)).map(readRecord).filter((r): r is MemberRecord => !!r);
    const taken: MemberRecord[] = [];
    if (!waiting.length) return taken;
    let secret = false;
    // What this device knows, read once and kept up to date as records are taken.
    const standing = await this.standing();
    for (let progress = true; progress && waiting.length;) {
      progress = false;
      const next: MemberRecord[] = [];
      // Who is an admin, worked out again once a round (0071), not after each record: a record that waits for
      // what one taken this round says is judged again in the next.
      let stale = false;
      for (const r of waiting) {
        const verdict = judge(r, standing);
        if (verdict === 'take') {
          // One that says what a newer record says already is passed over: nothing changes.
          if (!(await this.store.keepRecord(r))) continue;
          // The secret, its mark (0517), and who is out (whose secret counts, 0136): applied once all are taken, not worked out for each.
          if (SECRET_KINDS.has(r.kind) || CHANGES_WHO.has(r.kind)) secret = true;
          await this.applyOrLater(r, { rethrow: false, secretLater: true });
          // Who is in, and who is an admin, may have changed: a record waiting for that is judged again.
          if (CHANGES_WHO.has(r.kind)) stale = true;
          taken.push(r);
          progress = true;
        } else if (verdict === 'wait') next.push(r);
      }
      if (stale) Object.assign(standing, await this.standing());
      waiting = next;
    }
    // No more records of who people are than a workspace has (PEOPLE_RECORDS_MOST): past that, none of these is kept
    // (takeRecords). A count every device holding the same records comes to alike.
    if (taken.some((r) => PEOPLE_KINDS.has(r.kind))) {
      let people = 0;
      for (const r of this.store.batchList ?? (await this.records())) if (PEOPLE_KINDS.has(r.kind)) people++;
      if (people > PEOPLE_RECORDS_MOST) throw new PeopleTooMany(people);
    }
    if (secret) {
      await this.applySecret().catch((e: Error) => {
        // A policy too large to work out is the caller's to undo (takeRecords); anything else, tried again later.
        if (e instanceof PolicyTooLarge) throw e;
        this.unapplied = true;
      });
    }
    // One could not be applied: try again now, and if that fails too, before the next change.
    if (this.unapplied) await this.reconcileNow().catch(() => undefined);
    if (taken.length) await this.syncRemotesOrLater();
    return taken;
  }

  // Invite links (inviting.ts) ----------------------------------------------

  /** The links this device made. */
  links(): Promise<IssuedLink[]> {
    return this.inviting.links();
  }

  /** Make an invite link (inviting.ts, createLink): whoever has it can join the workspace as a device. */
  createLink(hours: number | null, once: boolean, hints: LinkHints = { relays: [], tcp: [] }, grant?: { key: KeyPair; group?: string; role?: JoinRole }): Promise<string> {
    return this.inviting.createLink(hours, once, hints, grant);
  }

  /** Why a link's grant does not let its holder in under this workspace's policy, or null if it does (inviting.ts). */
  refuseGrant(l: InviteLink): Promise<string | null> {
    return this.inviting.refuseGrant(l);
  }

  /** Joined by a link that puts its holder in a group: say so in the policy (inviting.ts, joinPolicy). */
  joinPolicy(l: InviteLink, key: KeyPair): Promise<void> {
    return this.inviting.joinPolicy(l, key);
  }

  /** The devices this one came into the workspace through, back to the first (inviting.ts). */
  cameInThrough(): Promise<string[]> {
    return this.inviting.cameInThrough();
  }

  /** Revoke a link, on record, and unlink it in the policy with this person's key (inviting.ts, revokeLink). */
  revokeLink(id: string, key?: KeyPair): Promise<void> {
    return this.inviting.revokeLink(id, key);
  }

  /** Unlink in the policy what no longer lets anyone in but its join could still count by (inviting.ts, unlinkStale). */
  unlinkStale(key: KeyPair, now = Date.now()): Promise<void> {
    return this.inviting.unlinkStale(key, now);
  }

  /**
   * The owner's device says the workspace is judged by the rules this build
   * knows (0121), where it is not yet: every device that knows them judges its
   * whole history by them from then on. Whether it said so now: only if what it
   * said counts. Signed by a key dropped here (this computer blocked, 0072), it
   * would count for nothing, and is not said: said, it would be said again at
   * each turn, for good (0138).
   */
  async adoptRules(key: KeyPair): Promise<boolean> {
    if (!(await this.workspace()) || !(await this.pin())) return false;
    const records = await this.records();
    const policy = await this.policy(records);
    const signer = key.publicKey.toString('hex');
    const me = this.who(records).personOf.get(signer)?.key ?? null;
    if (!policy.founded || !policy.isOwner(me) || policy.dropped.has(signer) || policy.rulesVersion >= KNOWN_RULES) return false;
    await this.makePolicy({ t: 'rules', v: KNOWN_RULES }, key);
    return (await this.policy()).rulesVersion >= KNOWN_RULES;
  }

  /** Say in the policy that this device let someone in by a link (inviting.ts, admit). */
  admit(link: string, signer: string, key: KeyPair): Promise<void> {
    return this.inviting.admit(link, signer, key);
  }

  /** A link for one person has let them in: on record, so no device lets anyone else in by it. */
  useLink(id: string): Promise<void> {
    return this.inviting.useLink(id);
  }

  /** Links that no longer let anyone in: revoked, or used (for one person). */
  revokedLinks(): Promise<string[]> {
    return this.settings.revokedLinks();
  }

  /** Of those, the links for one person that were used. */
  usedLinks(): Promise<string[]> {
    return this.inviting.usedLinks();
  }

  /** The link this device joined by, shown to devices it meets that do not know it yet. */
  joinedLink(): Promise<string | null> {
    return this.settings.joinedLink();
  }

  setJoinedLink(link: string): Promise<void> {
    return this.settings.setJoinedLink(link);
  }
}
