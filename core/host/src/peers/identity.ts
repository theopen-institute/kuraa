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
// - Invite links this device made: .git/kuraa/links.json; revoked or used ones,
//   `kuraa.revokedlinks` (shared with the other devices, as removals are). The
//   link this device joined by: .git/kuraa/joined-link.
// - Every record, signed by the device that made it: .git/kuraa/records.json
//   (records.ts). The config above is what the records this device took say, applied.
import type { XwingStatement } from './xwingNamed.js';
import type { BackupXwing } from './backupXwing.js';
import { hashing } from '../base/crypto.js';
import { rm } from 'node:fs/promises';
import crypto from 'hypercore-crypto';
import type { Repository } from '../repository.js';
import { serialQueue } from '../base/serial.js';
import { HeldWrites, WITHIN_MS } from '../selfWrites.js';
import { foundedState, startStateOf } from './start.js';
import type { Cut } from './cuts.js';
import { policyEntry, readRecord, recordKey, signRecord, type MemberRecord, type RecordKind } from './records.js';
import { WORKSPACE, type Policy } from './policy.js';
import { boundGrantMessage, linkProofMessage, type JoinRole, type PolicyEntry, type PolicyOp } from './policyOps.js';
import type { IdentityState, KeyEvent } from './kel.js';
import type { Person, Vouched } from './person.js';
import type { KeyPair, SecretPair } from '../base/keys.js';
import { WorkspaceConfig, type Member, type WorkspaceIdentity } from './config.js';
import { latestBy, latestEach } from './recordIndex.js';
import { cutKeysOf, devicesFrom, identitiesOf, personOfKey, policyInOrder, recordsAbout, recordsKey, revocationsCounting, whoOf, type DevicesInOut, type Who } from './who.js';
import { RecordStore, type BaseOrder } from './recordStore.js';
import { backupNamed } from './backupKey.js';
import { BASE_KINDS, firstBase, movingOrder, startFrom } from './policyOrder.js';
import { Inviting } from './inviting.js';
import type { InviteLink, IssuedLink, LinkHints } from './invite.js';
import { SECRET_KINDS, WorkspaceSecret } from './workspaceSecret.js';
import { Remotes } from './remotes.js';
import { CHANGES_WHO, POLICY_KINDS, RecordIntake } from './intake.js';
import { PEOPLE_KINDS } from './peopleQuota.js';
import { PolicyTooLarge } from './judging.js';
import { NO_POLICY, PolicyMaking } from './policyMaking.js';
import { KeyRecords, type KeyNaming } from './keyRecords.js';
import type { SigningKey } from '../signer.js';


/** At most this many records prove a device to be in (Identity.proof). */
export const MAX_PROOF = 200;

/** Removing a device that signs with this computer's key: another copy of the workspace here (0138; peers.ts, cli.ts). */
export const ANOTHER_COPY_HERE = 'That is another copy of this workspace on this computer: it signs with this computer’s key, so removing it would block this computer too. Take it off the list on this computer instead; if its folder is gone, it does no harm';

/** What a record made here (Identity.decide) carries besides its kind and subject. */
type Decided = { places?: [string, string, 'admin' | 'member'][]; keyName?: string; server?: string; keyNameProof?: string; n?: number; name?: string; proof?: string; keyProof?: string; person?: string; personKey?: string; event?: KeyEvent; op?: PolicyOp; parents?: string[]; signer?: string; heads?: string[]; policyHeads?: string[]; topic?: string; expires?: number; at?: number; lost?: true; writer?: string; encryptionKey?: string; previous?: string; contests?: true };

/**
 * Where to seal for one person (Identity.sealing): their devices' box keys and X-Wing keys as their identity named them,
 * what to seal to each device (its X-Wing key where named, else its box key: 0755), and their backup key.
 */
export interface Sealing {
  boxes: string[];
  xwings: string[];
  seals: string[];
  backup: string | null;
  /** The backup key's X-Wing half, where the backup key named it (0806: backupXwing.ts); what is sealed for the backup goes to it then. */
  backupXwing: string | null;
}

/** The most people whose dropped keys are kept worked out at once (droppedKeys): past it, worked out again. */
const DROPPED_MEMO_MOST = 1000;

/** A change to the workspace itself signed by a person's server device (0870): by whom, from which server, which, when. */
export interface ChangeFromServer { by: string; server: string; what: string; at: number }

/**
 * The changes to the workspace itself among `records` signed since `since` by a key whose identity's statement names a
 * server (0713: a server made that person's device, or keeping their identity), newest first, at most `most`: by the
 * person's name, and the server's (`names`, by its key; else its key, short).
 */
export function changesFromServersOf(records: readonly MemberRecord[], w: { signsWith: ReadonlyMap<string, string>; keyNames: ReadonlyMap<string, { server: string | null }>; personOf: ReadonlyMap<string, { name: string }> }, names: ReadonlyMap<string, string>, since: number, most = 20): ChangeFromServer[] {
  const out: ChangeFromServer[] = [];
  for (const r of records) {
    if (r.kind !== 'policy' || !r.op || !SHAPING.has(r.op.t) || r.at < since || !r.signer) continue;
    const key = w.signsWith.get(r.signer) ?? r.signer;
    const server = w.keyNames.get(key)?.server;
    if (!server) continue;
    out.push({ by: w.personOf.get(key)?.name || `${key.slice(0, 8)}…`, server: names.get(server) ?? `${server.slice(0, 8)}…`, what: r.op.t, at: r.at });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, most);
}

/** The changes to a workspace itself (0174's list): who is in it, what they may do, its rules and spaces, its owner. */
const SHAPING: ReadonlySet<string> = new Set(['grant', 'revoke', 'rule', 'perm', 'space', 'owner', 'owner-reads', 'drop', 'unlink', 'admit', 'sealed', 'sealed-refs']);

/**
 * A server's name (0099, 0856): what its newest device here calls itself, the devices given as they joined. A server set
 * up again joins with a new device, and the old one, gone, kept its old name: named by its first, the server went by a
 * name it no longer has (0895).
 */
export const serverNameOf = (deviceNames: readonly string[]): string | undefined => deviceNames.filter(Boolean).at(-1);

export class Identity {
  /** Changes to the members, one at a time (a device may be paired by two routes at once). */
  private readonly serial = serialQueue();

  /** The repository's config, and what is beside it, that say what this workspace is (config.ts). */
  private readonly settings: WorkspaceConfig;
  /** The records this device has made or accepted, and what is cached of them (recordStore.ts). */
  private readonly store: RecordStore;
  /** The invite links this device makes, and the links' life in the workspace (inviting.ts). */
  private readonly inviting: Inviting;
  /** The workspace's secret, the whole of its life (workspaceSecret.ts). */
  private readonly secret: WorkspaceSecret;
  /** The devices in git config, as remotes (remotes.ts). */
  private readonly remoteSet: Remotes;
  /** Records from another device taken (intake.ts). */
  private readonly intake: RecordIntake;
  /** The policy's operations made here (policyMaking.ts). */
  private readonly making: PolicyMaking;
  /** The records of people's keys made here (keyRecords.ts). */
  private readonly keyRecords: KeyRecords;

  /** `person`: whose device this is, by their identity's file (0479): their key store keeps its device key (0696). */
  constructor(private readonly git: Repository, private readonly stateDir: string, person?: string) {
    this.settings = new WorkspaceConfig(git, stateDir, person);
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
      cutKeys: () => this.cutKeys(),
      makePolicy: (op, key) => this.makePolicy(op, key),
      decide: (kind, subject, extra) => this.decide(kind, subject, extra),
      noPolicy: NO_POLICY,
    });
    this.secret = new WorkspaceSecret({
      serial: this.serial,
      settings: this.settings,
      store: this.store,
      workspace: () => this.workspace(),
      pin: () => this.pin(),
      records: () => this.records(),
      devices: (list) => this.devices(list),
      devicesIn: (list, workspace, o) => this.devicesIn(list, workspace, o),
      inOrder: (records, workspace, pin) => this.inOrder(records, workspace, pin),
      clock: () => this.clock(),
      decideNow: (kind, subject, extra) => this.decideNow(kind, subject, extra),
    });
    this.remoteSet = new Remotes({
      git,
      settings: this.settings,
      serial: this.serial,
      workspace: () => this.workspace(),
      deviceKey: () => this.deviceKey(),
      devices: () => this.devices(),
      removed: () => this.removed(),
      devicesOf: (workspace) => this.devicesOf(workspace),
    });
    this.intake = new RecordIntake({
      serial: this.serial,
      store: this.store,
      workspace: () => this.workspace(),
      deviceKey: () => this.deviceKey(),
      records: () => this.records(),
      policy: () => this.policy(),
      devices: () => this.devices(),
      members: () => this.members(),
      managers: () => this.managers(),
      clock: () => this.clock(),
      baseWriter: () => this.baseWriter,
      applyOrLater: (r, o) => this.applyOrLater(r, o),
      applySecret: () => this.secret.applySecret(),
      reconcileNow: () => this.reconcileNow(),
      syncRemotesOrLater: () => this.syncRemotesOrLater(),
      unapplied: () => this.unapplied,
      markUnapplied: () => {
        this.unapplied = true;
      },
      forgetPolicy: () => {
        this.policyMemo = null;
      },
      inWorkspace: async () => {
        const policy = await this.policy();
        const people = policy.groups.get(WORKSPACE);
        // A workspace with no policy yet (0038): the people of its devices in.
        const ofDevices = new Set((await this.managers()).persons.values());
        return (who) => !!people?.has(who) || policy.out.people.has(who) || policy.servers.has(who) || ofDevices.has(who);
      },
    });
    this.making = new PolicyMaking({
      workspace: () => this.workspace(),
      pin: () => this.pin(),
      setPin: (genesis) => this.setPin(genesis),
      records: () => this.records(),
      policy: (list) => this.policy(list),
      who: (list) => this.who(list),
      decide: (kind, subject, extra) => this.decide(kind, subject, extra),
    });
    this.keyRecords = new KeyRecords({
      workspace: () => this.workspace(),
      deviceKey: () => this.deviceKey(),
      deviceName: () => this.deviceName(),
      pin: () => this.pin(),
      records: () => this.records(),
      policy: () => this.policy(),
      decide: (kind, subject, extra) => this.decide(kind, subject, extra),
      who: (list) => this.who(list),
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
  deviceKey(): Promise<SecretPair> {
    return this.settings.deviceKey();
  }

  /** The devices in the workspace, this one aside (0072): as the records say, each by its remote's name (remotes.ts). */
  members(): Promise<Member[]> {
    return this.remoteSet.members();
  }

  /** The devices this one syncs or fetches with: those in the workspace, and a fork's origin's (0072; remotes.ts). */
  devicesToMeet(): Promise<Member[]> {
    return this.remoteSet.devicesToMeet();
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

  /** A remote for a device to fetch from (under a free name), unless it is out; its name (remotes.ts). */
  addRemote(key: string, name: string): Promise<string | null> {
    return this.remoteSet.addRemote(key, name);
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
    // Worked out once for the same records and base's order (the policy is worked out from both): asked for at every hello.
    await this.store.order();
    const key = `${ws?.id ?? ''}\0${(await this.pin()) ?? ''}\0${this.listKey(records)}\0${this.store.orderGeneration}`;
    if (this.devicesMemo?.key === key) return this.devicesMemo.value;
    const value = this.devicesBy(records, await this.policy(records), ws?.id ?? '');
    this.devicesMemo = { key, value };
    return value;
  }

  private devicesMemo: { key: string; value: DevicesInOut } | null = null;

  private devicesBy(records: MemberRecord[], policy: Policy, workspace: string): DevicesInOut {
    return devicesFrom(this.whoUnder(records.filter((r) => r.workspace === workspace)), policy);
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
    return new Set([...this.devicesBy(records, policy, workspace).in].filter(([, d]) => !o.people || !policy.isServer(d.person)).map(([k]) => k));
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
    if (!this.devicesBy(all, policy, ws.id).in.has(device)) return [];
    const counted = new Set(policy.applied);
    return mine.filter((r) => r.kind !== 'policy' || counted.has(r.subject));
  }

  /** Whether a secret a server handed a device joining is the workspace's (0099, 0517: workspaceSecret.ts). */
  secretMatches(list: unknown[], workspace: string, secret: string, link?: InviteLink): Promise<boolean> {
    return this.secret.secretMatches(list, workspace, secret, link);
  }

  /** Whether records a device not known to be in sends could show it is (proven): cheap, before the policy is worked out. */
  private async mayProve(mine: MemberRecord[]): Promise<boolean> {
    const policy = await this.policy();
    if (!policy.founded) return true;
    if (mine.some((r) => r.kind === 'vouch' && !!r.person && (policy.role(r.person) !== null || policy.out.people.has(r.person)))) return true;
    if (mine.some((r) => r.kind === 'signs' && policy.isServer(r.subject))) return true;
    const ws = await this.workspace();
    const pin = await this.pin();
    const w = (await this.who(await this.records()));
    return mine.some((r) => {
      const op = r.op;
      if (r.kind !== 'policy' || op?.t !== 'join' || op.issuer === undefined) return false;
      const granter = w.personOf.get(op.granter)?.key ?? null;
      if (!policy.isAdmin(granter, op.group)) return false;
      // A link of its own key (0121): its grant names the key, and the key's word on the join's signing key.
      if (!op.linkKey) return false;
      const message = boundGrantMessage(ws!.id, pin, op.link, op.group, op.role, op.once, op.expires ?? 0, op.issuer, op.linkKey, op.reads ?? '');
      if (!crypto.verify(linkProofMessage(ws!.id, op.link, r.signer ?? ''), Buffer.from(op.linkProof ?? '', 'hex'), Buffer.from(op.linkKey, 'hex'))) return false;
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
    return new Set(this.devicesBy(records, policy, workspace).in.keys());
  }

  /** Let go of the remotes of devices that are not in (0112): a server's (remotes.ts). */
  pruneRemotes(keep: Set<string>): Promise<number> {
    return this.remoteSet.pruneRemotes(keep);
  }

  /** The remotes made what the records say; if they cannot be now (git config held by another writer), before the next change (reconcile). */
  private async syncRemotesOrLater(): Promise<void> {
    try {
      await this.remoteSet.syncRemotesNow();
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
    const w = (await this.who(await this.records()));
    return w.cut.get(w.signsWith.get(self) ?? '')?.person === person;
  }

  // TRANSITION(0727, until 0.31): a device added before 0.29, signed in again (http.ts, /api/person/again/here)
  /**
   * Whether this device is out only because its person vouched for the key it signs with before statements (0702, 0727):
   * the key is cut, and is still its person's by the vouches of before (never revoked). Signing in again (a new
   * statement for it, or a new key) brings it back; nothing removed it.
   */
  async addedBefore(): Promise<boolean> {
    if (!(await this.workspace())) return false;
    const self = (await this.deviceKey()).publicKey.toString('hex');
    const list = await this.records();
    const w = await this.who(list);
    const key = w.signsWith.get(self);
    const c = key ? w.cut.get(key) : undefined;
    return !!c && this.whoUnder(list, false).personOf.get(key!)?.key === c.person;
  }

  // Signed records (records.ts) --------------------------------------------

  /** The records this device has made or accepted (recordStore.ts). */
  records(): Promise<MemberRecord[]> {
    return this.store.records();
  }

  /**
   * What says which records a list holds, for what is worked out of them to be kept to (0831 R3): the store's count for
   * a list it handed out (records: never changed), at no cost; else its content (who.ts, recordsKey).
   */
  private listKey(list: MemberRecord[]): string {
    const generation = this.store.generationOf(list);
    return generation === null ? recordsKey(list) : `g${generation}`;
  }

  /** Each identity's log, as the events on record show it (kel.ts), by ID: worked out once for the same records. */
  private identities(list: MemberRecord[]): Map<string, IdentityState> {
    const key = this.listKey(list);
    if (this.identitiesMemo?.key === key) return this.identitiesMemo.value;
    const value = identitiesOf(list);
    this.identitiesMemo = { key, value };
    return value;
  }

  private identitiesMemo: { key: string; value: Map<string, IdentityState> } | null = null;

  /** Every event of an identity's log on record here, changes beside each other too (0702, principle 4: a log gathered). */
  async identityEvents(id: string): Promise<KeyEvent[]> {
    return (await this.records()).filter((r) => r.kind === 'key-event' && r.subject === id).map((r) => r.event!);
  }

  /**
   * The keys an identity's keys vouched for here: each with the identity's key that vouched, and when (0702, H3: a
   * recovery offers them with who vouched and when, not only those that count now).
   */
  async vouchesOf(id: string): Promise<{ key: string; by: string; at: number }[]> {
    return (await this.records()).filter((r) => r.kind === 'vouch' && r.person === id && typeof r.personKey === 'string').map((r) => ({ key: r.subject, by: r.personKey!, at: r.at }));
  }

  /** An identity's log as this workspace knows it; null if it knows none. */
  async identityState(id: string): Promise<IdentityState | null> {
    return this.identities(await this.records()).get(id) ?? null;
  }

  /** Who is who, from the records (who.ts, whoOf): a key a person's by their statement for it as a device (0702). */
  private async who(list: MemberRecord[]): Promise<Who> {
    return this.whoUnder(list);
  }

  /** Who is who, from the records (who.ts, whoOf); `devices` false: by every vouch, as before 0702 (keysOf). */
  private whoUnder(list: MemberRecord[], devices = true): Who {
    // Worked out once for the same records (0072): asked for at every turn, and each identity's log is checked by its signatures.
    const key = `${devices ? 'devices:' : ''}${this.listKey(list)}`;
    if (this.whoMemo?.key === key) return this.whoMemo.value;
    const value = whoOf(list, this.identities(list), devices);
    this.whoMemo = { key, value };
    return value;
  }

  private whoMemo: { key: string; value: Who } | null = null;

  /** The signing key a device's commits are signed with, as it says (with that key's signature); null if it has not said. */
  async signingKeyOf(device: string): Promise<string | null> {
    return (await this.who(await this.records())).signsWith.get(device) ?? null;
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
  /**
   * The server a device runs on, where it is a person's server device (0702: their identity's statement for the key it
   * signs with names the server, by its key); null where it is not one.
   */
  async serverOfDevice(device: string): Promise<string | null> {
    const w = await this.who(await this.records());
    return w.keyNames.get(w.signsWith.get(device) ?? device)?.server ?? null;
  }

  /**
   * Changes to the workspace itself (who is in it, roles, rules, permissions, spaces, its owner) signed since `since` by a
   * person's server device (0870): a server they made their device, or keep their identity on, signs as them, so one run
   * against them could make such a change; said to the owner and admins in Health, so that one is seen and undone. Newest
   * first, at most `most`. `server`: its name where this workspace knows it, else its key, short.
   */
  async changesFromServers(since: number, most = 20): Promise<ChangeFromServer[]> {
    const records = await this.records();
    return changesFromServersOf(records, await this.who(records), await this.serverNames(), since, most);
  }

  async devicesSigningWith(key: string): Promise<string[]> {
    return [...(await this.who(await this.records())).signsWith].filter(([, k]) => k === key).map(([d]) => d);
  }

  /**
   * A person's signing keys as this workspace knows them (0433: your devices in Account): each key that is theirs now
   * with the devices that sign with it and their names, and whether it is stated as a device of theirs (0702); and their
   * keys revoked or left behind (cut), whose devices are out.
   */
  async keysOf(person: string): Promise<{ keys: { key: string; devices: { key: string; name: string }[]; stated: boolean; said: { name: string; server: string | null } | null; box: string | null }[]; cut: string[]; revoked: { key: string; by: string; names: string[] }[] }> {
    const list = await this.records();
    const w = (await this.who(list));
    const keys = new Map<string, { key: string; devices: { key: string; name: string }[]; stated: boolean; said: { name: string; server: string | null } | null; box: string | null }>();
    // `said`: what the identity said the key is (0550), where it did. `box`: where to seal to it, as its statement as a
    // device names it (0708), never as the device says.
    // Those vouched for the old way too, not stated: counting for nothing since a fresh start (0712) until their person
    // confirms them, so listed for that.
    const before = this.whoUnder(list, false);
    for (const who of [w, before]) for (const [key, p] of who.personOf) {
      if (p.key !== person || keys.has(key)) continue;
      const stated = w.personOf.get(key)?.key === person;
      keys.set(key, { key, devices: [], stated, said: who.keyNames.get(key) ?? null, box: stated ? (w.boxes.get(key) ?? null) : null });
    }
    for (const [device, key] of w.signsWith) keys.get(key)?.devices.push({ key: device, name: w.names.get(device) ?? '' });
    const cut = [...w.cut].filter(([, c]) => c.person === person).map(([k]) => k);
    // Revoked, by which of the identity's keys (0454: a recovery undoes what the key it replaces revoked, where asked).
    const named = (k: string) => [...new Set([...w.signsWith].filter(([, s]) => s === k).map(([d]) => w.names.get(d) ?? '').filter(Boolean))];
    const revoked = revocationsCounting(list, this.identities(list)).filter((r) => r.person === person && r.personKey !== r.subject).map((r) => ({ key: r.subject, by: r.personKey!, names: named(r.subject) }));
    return { keys: [...keys.values()], cut, revoked };
  }

  /**
   * Where to seal for each person (0073, step 2), by their identity's ID: the box key each of their signing keys is
   * stated with now (0702: a statement as a device names it, never the device's own word), the X-Wing key their identity
   * named for it (0755), and for each key the one to seal to (`seals`: its X-Wing key where named, else its box key);
   * and the backup key their log names (backupKey.ts; null: none). And whose each signing key is now: a key cut or
   * revoked is no one's (`onceOfKey`: whose such a key was); what to seal to each key (`sealOfKey`), and the box key each is stated with (`boxOfKey`).
   */
  async sealing(): Promise<{ people: Map<string, Sealing>; personOfKey: Map<string, string>; onceOfKey: Map<string, string>; sealOfKey: Map<string, string>; boxOfKey: Map<string, string> }> {
    const list = await this.records();
    const w = await this.who(list);
    const ids = this.identities(list);
    const people = new Map<string, Sealing>();
    const sealOfKey = new Map<string, string>();
    const boxOfKey = new Map<string, string>();
    const personOfKey = new Map<string, string>();
    // Each backup key's X-Wing half as it named it (0806), for the backup key the person's log names now.
    const sealingOf = (person: string, backup: string | null): Sealing => ({
      boxes: [], xwings: [], seals: [], backup,
      backupXwing: (backup && list.find((r) => r.kind === 'backup-xwing' && r.subject === person && r.box === backup)?.xwing) || null,
    });
    for (const [key, p] of w.personOf) {
      personOfKey.set(key, p.key);
      const e = people.get(p.key) ?? sealingOf(p.key, backupNamed(ids.get(p.key)?.events ?? []));
      const box = w.boxes.get(key);
      const xwing = w.xwings.get(key);
      if (box) boxOfKey.set(key, box);
      if (box && !e.boxes.includes(box)) e.boxes.push(box);
      if (xwing && !e.xwings.includes(xwing)) e.xwings.push(xwing);
      // Sealed to its X-Wing key alone (0871): a device that names none is sealed nothing.
      const seal = xwing;
      if (seal) {
        if (!e.seals.includes(seal)) e.seals.push(seal);
        sealOfKey.set(key, seal);
      }
      people.set(p.key, e);
    }
    // Whose each key once a person's and theirs no longer was (who.ts, cut: revoked, or left behind in a recovery), for
    // what it made while it was theirs (0806: SpaceKeyring.take).
    const onceOfKey = new Map([...w.cut].flatMap(([k, c]) => (c.person ? [[k, c.person] as const] : [])));
    return { people, personOfKey, onceOfKey, sealOfKey, boxOfKey };
  }

  /** The person a device (or a signing key) is, as their identity vouched for its signing key; null if none (or revoked). */
  async personOf(deviceOrKey: string): Promise<{ key: string; name: string } | null> {
    const w = (await this.who(await this.records()));
    return w.personOf.get(w.signsWith.get(deviceOrKey) ?? deviceOrKey) ?? null;
  }

  /** The people whose identities vouched for signing keys in this workspace: their keys, and the devices that sign with them. */
  async people(): Promise<{ key: string; name: string; keys: string[]; devices: string[] }[]> {
    const w = (await this.who(await this.records()));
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

  /** Say, in this workspace, that this device's commits are signed with this key (keyRecords.ts). */
  signsWith(key: SigningKey): Promise<void> {
    return this.keyRecords.signsWith(key);
  }

  /** Say this device's log in the workspace's base (0504: keyRecords.ts). */
  nameWriter(writer: string, key: KeyPair): Promise<void> {
    return this.keyRecords.nameWriter(writer, key);
  }

  /**
   * The workspace's base (0504): the first made by a device of its owner's, or of its founder's (the genesis's admin,
   * whose device moved it into one); then, each time the owner began settling again (step 4), the one a device of the
   * owner's made after it, naming it. Null: none yet. No one else's device names it. Since a fresh start (0712), the
   * base the start names begins the chain. Whose device made each is judged by who owned the workspace then (0899, R3):
   * a handover keeps the chain as it was.
   */
  async baseRecord(): Promise<MemberRecord | null> {
    const ws = await this.workspace();
    const records = await this.records();
    const made = records.filter((r) => r.kind === 'base' && r.workspace === ws?.id);
    if (!made.length) return null;
    const pin = await this.pin();
    const root = records.find((r) => r.kind === 'policy' && r.subject === pin)?.op;
    const founders = root?.t === 'genesis' ? root : undefined;
    const policy = await this.policy(records);
    const w = (await this.who(records));
    const personOf = (device: string) => {
      const key = latestBy('signs', device, records)?.subject;
      return key ? (w.personOf.get(key)?.key ?? null) : null;
    };
    // Whose device a base was begun by is judged by who owned the workspace when it was begun (0899, R3: B2), not by
    // who owns it now: the first owner (the genesis's admin, or the start's), then each handover the policy applied,
    // by when it was made. Else a handover drops the bases the former owner's device began out of the chain, and
    // every device goes back to the one before them.
    const first = root?.t === 'start' ? root.state.owner : founders?.admins[0] ?? policy.owner;
    const handovers = records
      .filter((r) => r.kind === 'policy' && r.op?.t === 'owner' && policy.applied.includes(r.subject))
      .sort((x, y) => x.at - y.at);
    const ownerAt = (at: number) => {
      let who = first ?? null;
      for (const h of handovers) if (h.at <= at && h.op?.t === 'owner') who = h.op.who;
      return who;
    };
    const ofOwner = (r: MemberRecord) => {
      const owner = ownerAt(r.at);
      return !!owner && personOf(r.by) === owner;
    };
    // Since a fresh start (0712), the base it names; of others begun alike, the least key (0749): never a clock.
    let at = root?.t === 'start'
      ? (root.state.base ? made.find((r) => r.subject === root.state.base) : firstBase(made.filter((r) => !r.previous && ofOwner(r))))
      : firstBase(made.filter((r) => !r.previous && (ofOwner(r) || (founders?.admins.includes(personOf(r.by) ?? '') ?? false))));
    for (const seen = new Set<string>(); at && !seen.has(at.subject);) {
      seen.add(at.subject);
      const next = firstBase(made.filter((r) => r.previous === at!.subject && ofOwner(r)));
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
        // Records of who people are let go of past their maker's share (0793) not kept again, nor any others past it.
        for (const r of order.records) if (!this.intake.passedOver(r.sig) && (await this.store.keepRecord(r))) out.push(r);
        if (!out.some((r) => PEOPLE_KINDS.has(r.kind))) return out;
        const gone = await this.intake.letGoPastShares().catch((e: unknown) => {
          // A policy too large to work out: the records as the base has them, taken as before (intake.ts).
          if (e instanceof PolicyTooLarge) return new Set<string>();
          throw e;
        });
        return out.filter((r) => !gone.has(r.sig));
      });
      for (const r of kept) await this.applyOrLater(r, { rethrow: false, secretLater: true });
      // Which secret counts follows the order (0517), which may have changed with nothing new kept: always worked out again.
      await this.secret.applySecret().catch(() => {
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

  /** Put an identity's events on record in this workspace (those not yet), so every device can follow its keys (keyRecords.ts). */
  publishIdentity(events: KeyEvent[]): Promise<boolean> {
    return this.keyRecords.publishIdentity(events);
  }


  /** Say, in this workspace, that a signing key is a person's (keyRecords.ts). */
  vouch(person: Person, key: KeyPair, o: { held?: boolean; box?: string } = {}): Promise<void> {
    return this.keyRecords.vouch(person, key, o);
  }

  /** A vouch for `key` by a person's identity's key `personKey`, as this workspace has it (0578: keyRecords.ts). */
  vouchSaid(person: string, personKey: string, key: string, name: string, box?: string): Promise<Pick<Vouched, 'name' | 'proof' | 'box' | 'n' | 'keyName' | 'server'> | null> {
    return this.keyRecords.vouchSaid(person, personKey, key, name, box);
  }

  /** Say, in this workspace, that a signing key is a person's whose identity is on another computer (0170: keyRecords.ts). */
  vouchFrom(v: Vouched, key: KeyPair): Promise<void> {
    return this.keyRecords.vouchFrom(v, key);
  }

  /** Say, in this workspace, a device's X-Wing key as its identity named it (0755: keyRecords.ts). */
  xwingNamed(statement: XwingStatement): Promise<void> {
    return this.keyRecords.xwingNamed(statement);
  }

  /** Say, in this workspace, a person's backup key's X-Wing half as the backup key named it (0806: keyRecords.ts). */
  backupXwingNamed(statement: BackupXwing): Promise<void> {
    return this.keyRecords.backupXwingNamed(statement);
  }

  /** What this workspace has of `person`'s backup key `backup` naming its X-Wing half (0806: keyRecords.ts). */
  backupXwingSaid(person: string, backup: string): Promise<BackupXwing | null> {
    return this.keyRecords.backupXwingSaid(person, backup);
  }

  /** The latest statement this workspace has naming `xwing` for `key` (0755: keyRecords.ts). */
  xwingSaid(key: string, xwing: string): Promise<XwingStatement | null> {
    return this.keyRecords.xwingSaid(key, xwing);
  }

  /** Pass on a person's revocation of one of their signing keys, with its cutoff (0066: keyRecords.ts); `admin`, by an admin's device (0708). */
  revokeKey(person: string, personKey: string, key: string, proof: string, heads: string[] = [], o: { lost?: boolean; admin?: boolean } = {}): Promise<void> {
    return this.keyRecords.revokeKey(person, personKey, key, proof, heads, o);
  }

  /**
   * Signing keys whose word no longer counts here (dropped, revoked by their person, or no longer theirs since their
   * identity was recovered and then revoked), each its cut (0712, 4.2: cuts.ts): whose it was, and the commits that
   * still count as theirs (every cutoff said of them, together); for judging commits (gate.ts). A key dropped that was
   * no one's is not among them: a server's is judged as a server's.
   */
  async cutKeys(): Promise<Map<string, Cut>> {
    const list = await this.records();
    const ids = this.identities(list);
    const w = await this.who(list);
    const policy = await this.policy(list);
    // Worked out once for the same records and policy (0831 R3: a server asks it of every workspace each minute); a copy
    // handed out, as each caller had its own.
    const key = this.listKey(list);
    if (this.cutMemo?.key !== key || this.cutMemo.policy !== policy) this.cutMemo = { key, policy, value: cutKeysOf(list, ids, w, policy) };
    return new Map(this.cutMemo.value);
  }

  private cutMemo: { key: string; policy: Policy; value: Map<string, Cut> } | null = null;

  /**
   * Signing keys an identity vouched for here whose vouches no longer count (dropped when it was recovered): to revoke,
   * with a cutoff. None while it is in dispute (0702, M5): there no vouch counts, and every key would be revoked, for
   * good, over what its person settles by recovering or going on as a new identity.
   */
  async droppedKeys(person: string): Promise<string[]> {
    const list = await this.records();
    if (this.identities(list).get(person)?.disputed) return [];
    const counting = (await this.who(list)).personOf;
    // Worked out once for each person for the same records (0831 R3: a server asks it of every workspace each minute).
    const key = this.listKey(list);
    if (this.droppedMemo?.key !== key || this.droppedMemo.value.size >= DROPPED_MEMO_MOST) this.droppedMemo = { key, value: new Map() };
    let dropped = this.droppedMemo.value.get(person);
    if (!dropped) {
      const revoked = new Set(list.filter((r) => r.kind === 'revoke-key' && r.person === person).map((r) => r.subject));
      dropped = [...new Set(list.filter((r) => r.kind === 'vouch' && r.person === person && !counting.has(r.subject) && !revoked.has(r.subject)).map((r) => r.subject))];
      this.droppedMemo.value.set(person, dropped);
    }
    return [...dropped];
  }

  private droppedMemo: { key: string; value: Map<string, string[]> } | null = null;

  // The policy (policy.ts, 0066) -----------------------------------------------

  /**
   * Where this workspace's policy begins here (0746): from the genesis this device keeps (what it trusts: made here, or
   * named by the link it joined by), the fresh start every device follows as the records say (policyOrder.ts,
   * startFrom), as the base works it out from its order; else the genesis. Null: none kept (one from before). What is
   * kept may still name a start (kept so before 0746, or a link's): it goes on from that start's genesis once the
   * records hold both and whose key signed it is known; a device still taking records in keeps to it meanwhile (0737).
   */
  async pin(): Promise<string | null> {
    const kept = await this.settings.pin();
    const ws = kept ? await this.workspace() : null;
    if (!kept || !ws) return kept;
    return (await this.pinOf(await this.records(), ws.id, kept)).pin;
  }

  /** Where the policy begins, and the genesis it goes on from where the records say it (null: as kept): worked out once for the same records. */
  private async pinOf(records: MemberRecord[], workspace: string, kept: string): Promise<{ pin: string; genesis: string | null }> {
    const key = `${kept}\0${this.listKey(records)}`;
    if (this.pinMemo?.key === key) return this.pinMemo.value;
    const ops = records.filter((r) => r.kind === 'policy' && r.workspace === workspace);
    const at = ops.find((r) => r.subject === kept);
    const from = at?.op?.t === 'genesis' ? kept : at?.op?.t === 'start' ? at.op.from : null;
    const isGenesis = !!from && ops.some((r) => r.subject === from && r.op?.t === 'genesis');
    const known = at?.op?.t !== 'start' || !!(await this.who(records)).personOf.get(at.signer!);
    const value = from && isGenesis && known ? { pin: startFrom(records, workspace, from), genesis: from } : { pin: kept, genesis: null };
    this.pinMemo = { key, value };
    return value;
  }

  private pinMemo: { key: string; value: { pin: string; genesis: string | null } } | null = null;

  /** Keep the genesis (or a link's start) this device trusts: made or founded here, joined by a link (pin). */
  async setPin(genesis: string): Promise<void> {
    // A start (one made here, or a link's) kept as the genesis it goes on from, where the records say it already (0746).
    const ws = await this.workspace();
    const at = ws ? await this.pinOf(await this.records(), ws.id, genesis) : { pin: genesis, genesis: null };
    await this.settings.setPin(at.genesis ?? genesis);
    // This device's own doing, not a move for followStart to say: where the policy begins now (a founder's own start
    // said as a move had its node look for its devices anew, for nothing).
    this.pinSaid = at.pin;
  }

  /**
   * Whether this copy can take no part in the workspace, so the UI suggests claiming it (0138, 0740; since 0753 it gates
   * nothing): this device is out of the workspace (its key dropped, or its person taken out), and its key is still this
   * person's (a computer taken from them is not urged to). Or (mayBeginAgain) the workspace waits for this person, its
   * owner, to begin it again.
   */
  async mayFoundAlone(person: string, key: KeyPair): Promise<boolean> {
    if (!(await this.workspace()) || !(await this.pin())) return false;
    if (await this.mayBeginAgain(person, key)) return true;
    const self = (await this.deviceKey()).publicKey.toString('hex');
    if (!(await this.removed()).includes(self)) return false;
    return (await this.who(await this.records())).personOf.get(key.publicKey.toString('hex'))?.key === person;
  }

  /**
   * Whether this person may begin the workspace again (0712, step 5): it was never started, so it is judged no more
   * (Policy.waiting), and they are its owner, as its genesis names them, signing with a key of theirs; and no start of
   * it is on record here (one this device does not follow: it is let in again by a link, not begun apart from it).
   */
  async mayBeginAgain(person: string, key: KeyPair): Promise<boolean> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) return false;
    const records = await this.records();
    const policy = await this.policy(records);
    if (!policy.waiting || !policy.isOwner(person)) return false;
    if (records.some((r) => r.kind === 'policy' && r.workspace === ws.id && r.op?.t === 'start' && r.op.from === pin)) return false;
    return (await this.who(records)).personOf.get(key.publicKey.toString('hex'))?.key === person;
  }

  // TRANSITION(0750, until 0.31): with carries/settings-started-late (and mayStartLate, lateStart below)
  /**
   * A workspace waiting (0712, step 5) started late, in place (0750), by a device of its owner's: the start their device
   * would have made in 0.29.1, under the genesis it has, saying them its one admin and the keys they dropped, after every
   * operation on record (none of the old history judged after it). Every device that has the genesis follows it from the
   * records (whyNotFollow), with the same secret and history: nothing to let in again, as beginning it again (a new
   * genesis and secret) would leave. Only for a workspace whose one person is its owner, as the caller knows (your
   * settings: youStore); anyone else in it would be left out. Not where a start from the genesis is on record (followed,
   * or said why not: 0747), nor where its owner may have changed (no start of it could be followed). Its ID; null, none.
   */
  async startLate(person: string, key: KeyPair): Promise<string | null> {
    const late = await this.lateStart(person, key);
    // Not pinned: where the policy begins is worked out from the records (0746), and followStart says it moved.
    return late && this.making.makePolicy({ t: 'start', from: late.genesis, state: startStateOf(late.policy) }, key, late.after);
  }

  /** Whether it waits to be started late by this person's device (startLate), from its records alone: nothing made (0754's carries ask it). */
  async mayStartLate(person: string, key: KeyPair): Promise<boolean> {
    return !!(await this.lateStart(person, key));
  }

  /** What a late start (startLate) would be made from: the genesis, the policy, the operations it comes after; null where none may be. */
  private async lateStart(person: string, key: KeyPair): Promise<{ genesis: string; policy: Policy; after: string[] } | null> {
    const ws = await this.workspace();
    const genesis = await this.pin();
    if (!ws || !genesis) return null;
    const records = await this.records();
    const policy = await this.policy(records);
    if (!policy.waiting || !policy.isOwner(person)) return null;
    const ops = records.filter((r) => r.kind === 'policy' && r.workspace === ws.id);
    if (ops.some((r) => (r.op?.t === 'start' && r.op.from === genesis) || r.op?.t === 'owner')) return null;
    if ((await this.who(records)).personOf.get(key.publicKey.toString('hex'))?.key !== person) return null;
    const heads = new Set(ops.map((r) => r.subject));
    for (const r of ops) for (const p of r.parents ?? []) heads.delete(p);
    return { genesis, policy, after: [...heads].sort() };
  }

  /**
   * Fork the workspace (0753: what claiming ownership is), this person its owner: the same workspace id (what private
   * paths are hashed with, and spaces' ids made from), a new secret, and a new genesis and its start pinned here, under
   * which the permissions and spaces go on as this copy judges them; its old policy, links and secrets let go of, who
   * signs with which key (signs, vouches, key events) kept. The devices of the old workspace never take it: a device in
   * it leaves it first (Host.fork), and they hold it out.
   *
   * Anyone with a copy may: it reaches no one who does not join it. `swap`, the owner whose place this person says is
   * theirs (reclaiming, 0753's layer 1): wherever a permission or space named them, it names this person; null, nothing
   * swapped. A workspace waiting for its owner (0712, step 5) starts from nothing, its old policy judged no more.
   * Its genesis.
   */
  async forkUnder(person: string, key: KeyPair, swap: string | null): Promise<string> {
    if (!(await this.workspace())) throw new Error('This repository is not a workspace shared between devices');
    return this.beginAgain(person, key, swap);
  }

  /**
   * This copy goes on in the claim of ownership under `genesis` (0688, 0753): its old policy, links, secrets and base let
   * go of, its secret too (the new one comes as the link lets it in), and the new genesis pinned. Its files, history and
   * who signs with which key stay.
   */
  async leaveFor(genesis: string): Promise<void> {
    await this.letGoOfPolicy();
    await this.settings.write((g) => g.unsetSetting('kuraa.secret'));
    await this.setPin(genesis);
  }

  /**
   * The workspace's policy, links, secrets and base let go of here (fork, leaveFor): who signs with
   * which key (signs, vouches, key events) stays on record.
   */
  private async letGoOfPolicy(): Promise<void> {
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
  }

  /**
   * The workspace begun again here, this person its owner (fork): a new genesis, and its start
   * saying the permissions and spaces as they were (`swap`, whose place they take, given to this person), or nothing
   * where the old policy was judged no more (0712, step 5: waiting). Its genesis.
   */
  private async beginAgain(person: string, key: KeyPair, swap: string | null): Promise<string> {
    const old = await this.policy();
    const state = foundedState(old, person, swap);
    await this.letGoOfPolicy();
    await this.newSecret();
    await this.secret.applySecret();
    return this.making.found(person, key, state);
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
    const order = await this.store.order();
    // The same records and order as last asked (the store's counts, 0831 R3): as worked out then, at no cost.
    const asked = `${ws?.id ?? ''}\0${pin ?? ''}\0${this.listKey(records)}\0${this.store.orderGeneration}`;
    if (this.policyMemo?.asked === asked) return this.policyMemo.policy;
    const ordered = this.inOrderOf(order, records, ws?.id ?? '', pin);
    const inOrder = !!ordered;
    const from = ordered ?? records;
    const key = hashing('sha256').update(`${ws?.id ?? ''}\0${pin ?? ''}\0${inOrder ? 'order' : ''}\0`).update(from.filter((r) => POLICY_KINDS.has(r.kind)).map((r) => r.sig).join('\n')).digest('hex');
    if (this.policyMemo?.key === key) {
      this.policyMemo = { ...this.policyMemo, asked };
      return this.policyMemo.policy;
    }
    const policy = Promise.resolve().then(() => (ordered ? policyInOrder(ordered, ws?.id ?? '', pin) : this.evaluatePolicy(records, ws?.id ?? '', pin)));
    this.policyMemo = { key, asked, policy };
    policy.catch(() => {
      if (this.policyMemo?.policy === policy) this.policyMemo = null;
    });
    return policy;
  }

  /**
   * The policy last worked out: by the operations it was worked out from (`key`), and by what was asked (`asked`: the
   * records and the base's order by the store's counts), so that a change that changes none of its operations (an
   * acknowledgement, a name) keeps it, while the same records asked again cost no hash of them.
   */
  private policyMemo: { key: string; asked: string; policy: Promise<Policy> } | null = null;

  /**
   * The records in the base's order (0504), and after it what has come here that is not in it yet (no device here
   * writes yet, or none that writes has appended it), placed as a workspace from before moves (movingOrder): a change
   * takes effect as it arrives, and is put in its place in the order once there. Null: no order here that begins with
   * this workspace's genesis (no base yet, a device still joining).
   */
  private async inOrder(records: MemberRecord[], workspace: string, pin: string | null): Promise<MemberRecord[] | null> {
    return this.inOrderOf(await this.store.order(), records, workspace, pin);
  }

  /** The records in the base's order as read (inOrder). */
  private inOrderOf(order: BaseOrder | null, records: MemberRecord[], workspace: string, pin: string | null): MemberRecord[] | null {
    if (!pin || !order?.records.some((r) => r.subject === pin)) return null;
    const inIt = new Set(order.records.map(recordKey));
    return [...order.records, ...movingOrder(records.filter((r) => !inIt.has(recordKey(r))), workspace)];
  }

  /**
   * The policy records make under a genesis where there is no base's order (0616): in one order, the one every device
   * places what its base's order lacks in (movingOrder: who is who first, the operations parents first then by ID, each
   * revocation after the last operation its maker had seen), each judged by all before it, as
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
    return personOfKey(await this.who(await this.records()), key);
  }

  /**
   * The devices whose person is an admin of the workspace (null if there is no
   * policy yet), and the person each device is, where known: who may remove a
   * device (an admin, or the same person: 0068).
   */
  private async managers(list?: MemberRecord[]): Promise<{ managers: Set<string> | null; persons: Map<string, string>; once: Map<string, string>; adminDevices: Set<string>; assigners: Set<string> }> {
    const records = list ?? (await this.records());
    const policy = await this.policy(records);
    const w = (await this.who(records));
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
    // Whose each device's key is or was (records.ts, judge: a revocation it passes on).
    const once = new Map<string, string>();
    for (const [d, key] of w.signsWith) {
      const id = personOfKey(w, key);
      if (id) once.set(d, id);
    }
    return { managers: policy.founded ? managers : null, persons, once, adminDevices: new Set(managers), assigners };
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
    const w = (await this.who(records));
    const key = w.signsWith.get(deviceOrKey) ?? deviceOrKey;
    const person = w.personOf.get(key)?.key;
    if (person) return person;
    return (await this.policy(records)).isServer(key) ? key : null;
  }

  /** Whether a device is a server's (0099): it signs with a key the policy has as a server's. */
  async isServerDevice(device: string): Promise<boolean> {
    const records = await this.records();
    const key = (await this.who(records)).signsWith.get(device);
    return !!key && !(await this.who(records)).personOf.has(key) && (await this.policy(records)).isServer(key);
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
    const w = (await this.who(records));
    const out = new Map<string, string>();
    for (const key of await this.everServers(records)) {
      const name = serverNameOf([...w.signsWith].filter(([, k]) => k === key).map(([d]) => w.names.get(d) ?? ''));
      if (name) out.set(key, name);
    }
    return out;
  }

  /** The servers in the workspace (0099): each one's key, and its devices here with their names, the first to join first. */
  async servers(): Promise<{ key: string; devices: { key: string; name: string }[] }[]> {
    const records = await this.records();
    const w = (await this.who(records));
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

  /** Make a policy operation, signed with this person's signing key, after all this device knows of (policyMaking.ts). */
  makePolicy(op: PolicyOp, key: KeyPair): Promise<string> {
    return this.making.makePolicy(op, key);
  }

  /** Say what one of a person's keys is among their devices (0550: keyRecords.ts); whether it was said. */
  nameKey(person: string, personKey: string, key: string, name: string, server: string | null, naming: KeyNaming): Promise<boolean> {
    return this.keyRecords.nameKey(person, personKey, key, name, server, naming);
  }

  /** A change to the policy that only an admin may make: refused here first if this person may not, and checked after (policyMaking.ts). */
  adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'rule' | 'perm' | 'owner' }>, key: KeyPair): Promise<void> {
    return this.making.adminOp(op, key);
  }

  /** Make again, on purpose, an operation that lost a clash (0078: policyMaking.ts). */
  redo(op: string, key: KeyPair, tips: string[]): Promise<void> {
    return this.making.redo(op, key, tips);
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
    const w = (await this.who(records));
    const entries = new Map(records.filter((r) => r.kind === 'policy').map((r) => [r.subject, policyEntry(r)]));
    // A server, now or before (0099), by its key: its devices confirm, as people's do.
    const servers = await this.everServers(records);
    const whoseKey = (k: string) => personOfKey(w, k) ?? (servers.has(k) ? k : null);
    // What each person's devices hold of the policy: all their acknowledged heads descend from.
    const held = new Map<string, Set<string>>();
    for (const device of new Set(records.filter((r) => r.kind === 'ack').map((r) => r.by))) {
      const ack = latestBy('ack', device, records)!;
      const person = whoseKey(w.signsWith.get(device) ?? '');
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
      const who = e.op.t === 'revoke' && e.op.group === WORKSPACE ? e.op.who : e.op.t === 'drop' ? whoseKey(e.op.key) : null;
      if (!who) continue;
      const by = whoseKey(e.signer);
      const confirmedBy = [...held].filter(([p, ops]) => p !== by && p !== who && ops.has(id)).map(([p]) => p).sort();
      // A server taken out, or its key dropped for good (0099); a person taken out; a computer removed.
      const kind = e.op.t === 'drop' ? (servers.has(e.op.key) ? 'server' : 'computer') : servers.has(who) ? 'server-out' : 'person';
      out.push({ op: id, kind, who, by, confirmedBy });
      if (out.length >= limit) break;
    }
    return out;
  }

  /** A new space, its ID its maker's (0121: policyMaking.ts): its ID. */
  newSpace(audience: string[], key: KeyPair): Promise<string> {
    return this.making.newSpace(audience, key);
  }

  /** Make a space, or change who reads it (0066: policyMaking.ts). */
  makeSpace(id: string, audience: string[], key: KeyPair, nonce?: string): Promise<void> {
    return this.making.makeSpace(id, audience, key, nonce);
  }

  /** Seal the workspace (0073, *Decided* 15): PolicyMaking.seal. */
  seal(key: KeyPair): Promise<void> {
    return this.making.seal(key);
  }

  /** Whether this device's person, the owner, would seal the workspace now (0778: PolicyMaking.maySeal). */
  maySeal(key: KeyPair): Promise<boolean> {
    return this.making.maySeal(key);
  }

  /** The workspace switched to sealed refs (0868, *Tried first* 6): PolicyMaking.switchSealedRefs. */
  switchSealedRefs(key: KeyPair): Promise<void> {
    return this.making.switchSealedRefs(key);
  }

  /** Whether the owner reads everything, as the sealed workspace's rule (0073, step 5): PolicyMaking.ownerReads. */
  ownerReads(on: boolean, key: KeyPair): Promise<void> {
    return this.making.ownerReads(on, key);
  }

  /** Say no, as a space's reader, to whom its audience proposes (0073, step 5): PolicyMaking.decline. */
  decline(space: string, key: KeyPair): Promise<void> {
    return this.making.decline(space, key);
  }

  /** Agree, as a space's reader, to whom its audience now names (0073, step 2b): PolicyMaking.agree. */
  agree(space: string, key: KeyPair): Promise<void> {
    return this.making.agree(space, key);
  }

  /** Write the policy down for a workspace just made (`fresh`): its genesis, pinned (policyMaking.ts). */
  ensureGenesis(person: string, key: KeyPair, fresh: boolean, o: { unsealed?: boolean; sealedRefs?: boolean } = {}): Promise<void> {
    return this.making.ensureGenesis(person, key, fresh, o);
  }

  /** Drop one of a person's signing keys here (0072: policyMaking.ts). */
  dropKey(target: string, cutoff: string[], key: KeyPair): Promise<void> {
    return this.making.dropKey(target, cutoff, key);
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
    await this.remoteSet.syncRemotesNow();
    const revoked = new Set(await this.revokedLinks());
    for (const r of mine) if (r.kind === 'revoke-link' && !revoked.has(r.subject)) {
      await this.settings.write((g) => g.addSetting('kuraa.revokedlinks', r.subject));
      revoked.add(r.subject);
    }
    await this.secret.applySecret();
    this.unapplied = false;
  }

  /** Whether the workspace's secret was made anew after a key's revocation by a device still in (0473 M7, 0517: workspaceSecret.ts). */
  secretSince(revocation: Pick<MemberRecord, 'at'> & { sig?: string }): Promise<boolean> {
    return this.secret.secretSince(revocation);
  }

  /** Make the workspace's secret anew, on record, with its mark (0517: workspaceSecret.ts). */
  newSecret(): Promise<string> {
    return this.secret.newSecret();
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
    if (r.kind === 'revoke-link' && !(await this.revokedLinks()).includes(r.subject)) await this.settings.write((g) => g.addSetting('kuraa.revokedlinks', r.subject));
    // The secret, its mark (0517), or who is out, and so whose secret counts (0136); `secretLater`: once for all the records being taken.
    if (!o.secretLater && (SECRET_KINDS.has(r.kind) || CHANGES_WHO.has(r.kind))) await this.secret.applySecret();
    // signs, vouch, revoke-key, link, key-event: kept as they are, and read from the records.
  }

  /**
   * A change this device makes: signed with its key, kept, applied here, and
   * passed on. Any member may make one, and every other takes it (records.ts, judge).
   */
  decide(kind: RecordKind, subject: string, extra: Decided = {}): Promise<MemberRecord> {
    return this.serial(() => this.decideNow(kind, subject, extra));
  }

  /**
   * decide, in turn already (serial). Every record this device makes comes through here, those it makes by itself as
   * much as those its person asks for, so the rules for writing by itself are kept here (0745): a record saying just
   * what this device's latest of its kind says is not made again (the one there returned); and past the most of its
   * kind in an hour (selfWrites.ts), counted from the records, none is made, said once (HeldBack). A write made because
   * of what this device works out must also take its own reason away, or the next reading makes it again: that is for
   * each place that writes, which the limit only stops.
   */
  private async decideNow(kind: RecordKind, subject: string, extra: Decided = {}): Promise<MemberRecord> {
    const ws = await this.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    if (this.unapplied) await this.reconcileNow();
    const key = await this.deviceKey();
    const self = key.publicKey.toString('hex');
    const ours = (await this.records()).filter((r) => r.workspace === ws.id && r.by === self);
    const mine = ours.filter((r) => r.kind === kind);
    const last = (list: MemberRecord[]) => list.reduce<MemberRecord | null>((a, r) => (!a || r.at > a.at ? r : a), null);
    const latest = last(mine);
    // Nothing else said of it since (a vouch, its key revoked, vouched for again: the last one counts).
    if (latest && sameSaying(latest, { kind, workspace: ws.id, subject, ...extra }) && last(ours.filter((r) => r.subject === subject)) === latest) return latest;
    const since = Date.now() - WITHIN_MS;
    this.writes.check(kind, mine.filter((r) => r.at >= since).length, 'peers');
    const r = signRecord({ kind, workspace: ws.id, subject, ...extra }, key);
    await this.store.keepRecord(r);
    await this.applyOrLater(r, { rethrow: true });
    const order = this.baseWriter && BASE_KINDS.has(kind) ? await this.baseWriter([r]) : null;
    if (order) await this.store.writeOrder(order);
    await this.syncRemotesOrLater();
    return r;
  }

  /** Kinds of record this device made too many of lately, held back (0745): what Settings says. */
  readonly writes = new HeldWrites((m) => this.log?.(m));

  /** Where what this device holds back is said: the node's log, once it is started. */
  log: ((message: string) => void) | null = null;

  /** Records from another device, each taken as records.ts (judge) says, until no more can be; those taken (intake.ts). */
  takeRecords(list: unknown[]): Promise<MemberRecord[]> {
    return this.intake.takeRecords(list);
  }

  /** Why this workspace's records are no longer taken here, if they are not (0136: intake.ts). */
  get tooLarge(): string | null {
    return this.intake.tooLarge;
  }

  // Invite links (inviting.ts) ----------------------------------------------

  /** The links this device made. */
  links(): Promise<IssuedLink[]> {
    return this.inviting.links();
  }

  /** Make an invite link (inviting.ts, createLink): whoever has it can join the workspace as a device. */
  createLink(hours: number | null, once: boolean, hints: LinkHints = { relays: [], tcp: [] }, grant?: { key: KeyPair; group?: string; role?: JoinRole; place?: string; owner?: string }): Promise<string> {
    return this.inviting.createLink(hours, once, hints, grant);
  }

  /** A link's place given, or no longer to give (0738: inviting.ts, placeDone). */
  placeDone(id: string): Promise<void> {
    return this.inviting.placeDone(id);
  }

  /** Why a link's grant does not let its holder in under this workspace's policy, or null if it does (inviting.ts). */
  /** Why this device may not let anyone in by a link under the workspace's rules (0711: inviting.ts), or null. */
  refuseLetIn(l: InviteLink, signer: string): Promise<string | null> {
    return this.inviting.refuseLetIn(l, signer);
  }

  refuseGrant(l: InviteLink): Promise<string | null> {
    return this.inviting.refuseGrant(l);
  }

  /** Joined by a link that puts its holder in a group: say so in the policy (inviting.ts, joinPolicy). */
  joinPolicy(l: InviteLink, key: KeyPair): Promise<void> {
    return this.inviting.joinPolicy(l, key);
  }

  /** Revoke a link, on record, and unlink it in the policy with this person's key (inviting.ts, revokeLink). */
  revokeLink(id: string, key?: SigningKey): Promise<void> {
    return this.inviting.revokeLink(id, key);
  }

  /** Unlink in the policy what no longer lets anyone in but its join could still count by (inviting.ts, unlinkStale). */
  unlinkStale(key: KeyPair, now = Date.now()): Promise<void> {
    return this.inviting.unlinkStale(key, now);
  }

  /**
   * Keep only the genesis here, and say whether where the policy begins moved since last asked (0746), for the caller to
   * take the members and topics again: the start followed is the records' to say (pin), never kept. A start kept before
   * 0746, or named by the link this device joined by, is kept as the genesis it goes on from once the records hold both
   * and whose key signed it is known. Each start not followed, and why, said once.
   */
  async followStart(log: (m: string) => void): Promise<boolean> {
    const ws = await this.workspace();
    const kept = await this.settings.pin();
    if (!ws || !kept) return false;
    const records = await this.records();
    const { pin, genesis } = await this.pinOf(records, ws.id, kept);
    if (genesis) {
      const unsaid = records.some((r) => r.kind === 'policy' && r.workspace === ws.id && r.op?.t === 'start' && r.op.from === genesis && r.subject !== pin && !this.notFollowedSaid.has(r.subject));
      if (unsaid) {
        startFrom(records, ws.id, genesis, (start, why) => {
          if (this.notFollowedSaid.has(start)) return;
          this.notFollowedSaid.add(start);
          log(start === kept ? `peers: the fresh start this device followed is not one to follow (${why}): back to the workspace's genesis` : `peers: a fresh start of this workspace's policy not followed: ${why}`);
        });
      }
      // TRANSITION(0746, until 0.31): a start kept as the pin before 0746 put back to its genesis
      if (genesis !== kept) await this.settings.setPin(genesis);
    }
    const before = this.pinSaid ?? kept;
    this.pinSaid = pin;
    return pin !== before;
  }

  /**
   * Whose a fresh start of this workspace on record but not followed names its owner (0747): of those from where the
   * policy begins (its genesis, as it waits), the least ID's, as every device would follow it. Null: none.
   */
  async startNotFollowed(): Promise<string | null> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) return null;
    const start = (await this.records())
      .filter((r) => r.kind === 'policy' && r.workspace === ws.id && r.op?.t === 'start' && r.op.from === pin)
      .sort((a, b) => (a.subject < b.subject ? -1 : 1))[0];
    return start?.op?.t === 'start' ? start.op.state.owner || null : null;
  }

  /** Where the policy began when followStart or setPin last said (undefined: neither yet, so as kept); the starts not followed, said. */
  private pinSaid: string | undefined = undefined;
  private readonly notFollowedSaid = new Set<string>();

  /** Say in the policy that this device let someone in by a link (inviting.ts, admit). */
  admit(link: string, signer: string, key: KeyPair): Promise<void> {
    return this.inviting.admit(link, signer, key);
  }

  /** Whether a device has said in the policy that it let the holder of `signer` in by the link (inviting.ts, letInBy). */
  letInBy(link: string, signer: string): Promise<boolean> {
    return this.inviting.letInBy(link, signer);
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

  /** The devices that let this one in, held back until another shows them in (0670: config.ts, heldBack). */
  heldBack(): Promise<string[]> {
    return this.settings.heldBack();
  }

  setHeldBack(keys: string[]): Promise<void> {
    return this.settings.setHeldBack(keys);
  }
}

/** What a record says, apart from who signed it, when, and its signature: canonical JSON, keys sorted, nothing undefined. */
function saying(r: Record<string, unknown>): string {
  const skip = new Set(['v', 'by', 'at', 'sig']);
  const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)])) : v);
  return JSON.stringify(canon(Object.fromEntries(Object.entries(r).filter(([k]) => !skip.has(k)))));
}

/** Whether a record made now would say just what `r` says (0745). */
const sameSaying = (r: MemberRecord, now: Record<string, unknown>): boolean => saying(r as unknown as Record<string, unknown>) === saying(now);

