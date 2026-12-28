// Who a workspace is, which device this is, and which devices it is paired
// with: all kept on the device, never in the files people commit, as git keeps
// its remotes (see docs/decisions/0028-peers.md).
//
// - The workspace's id and secret, and this device's name:
//   .git/kuraa/device/workspace.json (base/workspaceFile.ts, 1066).
// - This device's key pair: .git/kuraa/device/device.json, readable only by its owner.
// - The devices in the workspace (0072): those that sign with a key a person
//   vouched for, whose person the policy has in it, the key neither dropped nor
//   revoked; and those that sign with a key the policy has as a server (0099). Each is a git remote whose URL is `kuraa://<device key>`, so
//   `git fetch laptop` works and their branches are `laptop/main`; the remotes
//   follow the records (syncRemotes).
// - Invite links this device made: .git/kuraa/device/links.json; revoked or used ones,
//   `revokedLinks` in workspace.json (shared with the other devices, as removals are). The
//   link this device joined by: .git/kuraa/device/joined-link.
// - Every record, signed by the device that made it: .git/kuraa/shared/records.json
//   (records.ts). The file and the remotes above are what the records this device took say, applied.
import type { XwingStatement } from './xwingNamed.js';
import type { BackupXwing } from './backupXwing.js';
import { personKeyFor, personKeysHere, type PersonKeyStatement } from './personKey.js';
import { lockboxFor } from './spaceKeys.js';
import { hashing } from '../base/crypto.js';
import { rm } from 'node:fs/promises';
import { isThereAsync, readIfThere, makeFolderIn } from '../base/files.js';
import { writePrivate } from '../base/keys.js';
import crypto from 'hypercore-crypto';
import type { Repository } from '../repository.js';
import { serialQueue } from '../base/serial.js';
import { HeldWrites, WITHIN_MS } from '../selfWrites.js';
import type { Cut } from './cuts.js';
import { aboutOf, foundedMessage, genesisHeld, handedHolds, joinedMessage, policyEntry, readRecord, sealedSlot, sign, signRecord, statementNumber, type MemberRecord, type RecordKind, type Standing } from './records.js';
import { WORKSPACE, type Policy, type Refusal } from './policy.js';
import { boundGrantMessage, byIdentity, genesisStateHolds, handedOn, handoverMessage, linkProofMessage, stateText, type GenesisState, type HandedWord, type JoinRole, type LetIn, type PolicyEntry, type PolicyOp, type Maker } from './policyOps.js';
import type { IdentityState, KeyEvent } from './kel.js';
import { verifyHex } from './keyKinds.js';
import type { Person, Vouched } from './person.js';
import type { KeyPair, SecretPair } from '../base/keys.js';
import { WorkspaceConfig, type Member, type WorkspaceIdentity } from './config.js';
import { latestBy, latestEach } from './recordIndex.js';
import { cutKeysOf, devicesFrom, identitiesOf, personOfKey, recordsAbout, recordsKey, revocationsCounting, revocationsPassed, sealedByOwn, whoOf, type DevicesInOut, type Who } from './who.js';
import { RecordStore } from './recordStore.js';
import { backupNamed } from './backupKey.js';
import type { Refusals } from './clashes.js';
import { checkpointsBefore } from './checkpoints.js';
import { followsFrom, pinIn, policyRead, possibleOwners, recordOrder, stateBegun, type SettledRecords } from './policyOrder.js';
import { placesDevices } from './log.js';
import { Readings, type Reread } from './reading.js';
import { Inviting, type LinksShut } from './inviting.js';
import type { InviteLink, IssuedLink, LinkHints } from './invite.js';
import { WorkspaceSecret } from './workspaceSecret.js';
import { xwingKeys } from '../boxKey.js';
import { JsonStore } from '../json-store.js';
import { Remotes } from './remotes.js';
import { CHANGES_WHO, POLICY_KINDS, RecordIntake } from './intake.js';
import { NO_POLICY, PolicyMaking, type Cutoff, type CutoffFor, type HandoverGiver, type HandoverWord } from './policyMaking.js';
import { KeyRecords, type KeyNaming } from './keyRecords.js';
import type { SigningKey } from '../signer.js';
import type { Founding } from './founding.js';
import { PEOPLE_MOST } from './peopleQuota.js';
import { forksKnown, forksToTell, type ForkKnown } from './forksKnown.js';
import type { TipsApart } from './tips.js';
import { inState, makeStateFolders } from '../base/stateFolder.js';


/** At most this many records prove a device to be in (Identity.proof). */
export const MAX_PROOF = 200;

/** Removing a device that signs with this computer's key: another copy of the workspace here (0138; peers.ts, cli.ts). */
export const ANOTHER_COPY_HERE = 'That is another copy of this workspace on this computer. Removing it would block this computer too. Take it off the list instead.';

/** What a record made here (Identity.decide) carries besides its kind and subject. */
type Decided = { places?: [string, string, 'admin' | 'member'][]; placed?: string[]; state?: string; keyName?: string; server?: string; keyNameProof?: string; n?: number; name?: string; proof?: string; keyProof?: string; person?: string; personKey?: string; event?: KeyEvent; op?: PolicyOp; parents?: string[]; signer?: string; heads?: string[]; inSpaces?: string[]; policyHeads?: string[]; topic?: string; expires?: number; at?: number; lost?: true; writer?: string; previous?: string; contests?: true; under?: string; from?: string; made?: number };

/** A beginning of the log a device has gone on from (1020): its genesis, and when that was made. */
export interface Beginning {
  genesis: string;
  /** The genesis gone on under: one that goes on from `genesis` or, the lesser of two, from what `genesis` goes on from. */
  under?: string;
  /** The geneses beside `under` whose state was not what this device worked out from the log it held then: not followed after, as the lesser of two, once that log is let go of. */
  differed?: string[];
  began: number;
  /** When this device went on from it (ms), and how many changes made here were not counted by then, and so not kept. */
  left?: number;
  mine?: number;
  /** The beginning gone on under said another state than this device worked out, and was followed all the same (1059): said, begunSaid. */
  disagreed?: true;
  /** Whom this device knew out of the workspace as it went on, and the beginning gone on under has in (1047): said, begunSaid. */
  back?: string[];
}

/** A join welcomed and not made yet (Identity.joinWaiting): the link's text and the word that let this device in. */
export interface JoinWaiting { link: string; letIn?: { by: string; at: number; sig: string } }

/** A change of this device's to make again under a beginning that did not keep it (1059): an admin's operation, or who reads a space of its person's (1065). */
export type AgainOp = Extract<PolicyOp, { t: 'grant' | 'revoke' | 'perm' | 'space' }>;

/** How long a device says that changes of its own were not kept as the log began again (begunSaid): a week. */
const BEGUN_SAID_MS = 7 * 24 * 60 * 60_000;

/** The folder, in a workspace's state on a device, of the logs it has gone on from (1020): one file each, never read by the app. */
export const LOGS_BEFORE = 'logs-before';

/** The mark, in a workspace's state on a device, of a log from before protocol 34 not begun again yet (Identity.fromBefore). */
const LOG_FROM_BEFORE = 'log-from-before';
const MET_SINCE = 'met-since.json';

/** Begun again with changes not confirmed yet: they would count for nothing. */
export const NOT_ALL_PLACED = 'Some changes to who is in this workspace are not confirmed yet. Try again in a moment.';

/** Whether a state is less sealed than a policy held (1020): the workspace sealed, its refs, or a space of its own, in the one and not the other. */
const lessSealed = (held: Pick<Policy, 'founded' | 'sealed' | 'sealedRefs' | 'spaces'>, state: GenesisState): boolean =>
  held.founded && ((held.sealed && state.sealed !== true) || (held.sealedRefs && state.sealedRefs !== true)
    // A space sealed of its own (0938) stays so: no operation unseals one. (The setting for new ones goes both ways.)
    || state.spaces.some(([id, x]) => held.spaces.get(id)?.sealed === true && !x.sealed && state.sealed !== true));

/**
 * Whether the chain read ends with a checkpoint that places a handover that counted (1050): its writer's term is over
 * by it, and nothing goes on after it there but the beginning that hands the workspace on.
 */
export const handedAt = (read: Pick<SettledRecords, 'chain' | 'final' | 'open' | 'ended'>): boolean => {
  const last = read.chain.at(-1);
  return !!last && read.open && !read.ended && last.placed.some((k) => k.startsWith('p:') && read.final.includes(k.slice(2)));
};
export const NOT_THE_WRITER = 'Only the device that confirms changes to who is in this workspace can do that';

/** The genesis a genesis on record says it goes on from (1020); undefined: not one that goes on. */
const goesOnFrom = (r: MemberRecord): string | undefined => {
  const op = policyEntry(r).op;
  return op.t === 'genesis' ? op.state.after : undefined;
};

/**
 * Where to seal for one person (Identity.sealing): their devices' box keys and X-Wing keys as their identity named them,
 * what to seal to each device (its X-Wing key where named, else its box key: 0755), and their backup key.
 */
export interface Sealing {
  boxes: string[];
  xwings: string[];
  /** What is sealed for the person is sealed to (1041): their own key, where their identity named one; and each server's device of theirs, by its own key. */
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
const SHAPING: ReadonlySet<string> = new Set(['grant', 'revoke', 'perm', 'space', 'owner', 'owner-reads', 'drop', 'unlink', 'admit', 'sealed', 'sealed-refs', 'private-sealed']);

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
  /** How the policy was last read here, and from which records (reading.ts): the same records read differently, kept. */
  private readonly readings: Readings;

  /** `person`: whose device this is, by their identity's file (0479): their key store keeps its device key (0696). */
  constructor(private readonly git: Repository, private readonly stateDir: string, private readonly person?: string) {
    this.settings = new WorkspaceConfig(git, stateDir, person);
    this.store = new RecordStore(stateDir);
    this.readings = new Readings(stateDir);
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
      makePolicy: (op, key, o) => this.making.makePolicy(op, key, o),
      decide: (kind, subject, extra) => this.decide(kind, subject, extra),
      noPolicy: NO_POLICY,
    });
    this.secret = new WorkspaceSecret({
      settings: this.settings,
      workspace: () => this.workspace(),
      pin: () => this.pin(),
      records: () => this.records(),
      policy: (list) => this.policy(list),
      who: (list) => this.who(list),
      devices: (list) => this.devices(list),
      orderOf: (records, workspace, pin) => this.orderOf(records, workspace, pin),
      xwing: () => xwingKeys(this.person),
      deviceKey: () => this.deviceKey(),
      personKeys: async () => (this.person ? personKeysHere(this.person) : []),
      log: (m) => this.log?.(m),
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
      applyOrLater: (r, o) => this.applyOrLater(r, o),
      applySecret: () => this.secret.applySecret(),
      reconcileNow: () => this.reconcileNow(),
      syncRemotesOrLater: () => this.syncRemotesOrLater(),
      unapplied: () => this.unapplied,
      markUnapplied: () => {
        this.unapplied = true;
      },
      pin: () => this.pin(),
      inWorkspace: async () => {
        const policy = await this.policy();
        const people = policy.groups.get(WORKSPACE);
        // A workspace with no policy yet (0038): the people of its devices in.
        const ofDevices = new Set((await this.managers()).persons.values());
        return (who) => !!people?.has(who) || policy.out.people.has(who) || policy.servers.has(who) || ofDevices.has(who);
      },
      chainRead: async (list) => {
        const ws = await this.workspace();
        return new Set(this.orderOf(list, ws?.id ?? '', await this.pin()).chain.map((c) => c.id));
      },
    });
    this.making = new PolicyMaking({
      workspace: () => this.workspace(),
      pin: () => this.pin(),
      setPin: (genesis) => this.setPin(genesis),
      records: () => this.records(),
      policy: (list) => this.policy(list),
      who: (list) => this.who(list),
      identities: (list) => this.identities(list),
      decide: (kind, subject, extra) => this.decide(kind, subject, extra),
      tryPolicy: (subject, extra) => this.tryPolicy(subject, extra),
    });
    this.keyRecords = new KeyRecords({
      workspace: () => this.workspace(),
      deviceKey: () => this.deviceKey(),
      deviceName: () => this.deviceName(),
      pin: () => this.pin(),
      records: () => this.records(),
      policy: () => this.policy(),
      oneKey: () => this.oneKey,
      decide: (kind, subject, extra) => this.decide(kind, subject, extra),
      who: (list) => this.who(list),
      backupXwingOf: async (person) => (await this.sealing()).people.get(person)?.backupXwing ?? null,
    });
  }

  /** Changes that had no effect whose lines are dismissed on this device (0937: config.ts). */
  dismissedClashes(): Promise<string[]> {
    return this.settings.dismissedClashes();
  }

  dismissClash(op: string): Promise<void> {
    return this.settings.dismissClash(op);
  }

  /** The workspace's identity, or null if this repository is not yet a peer workspace (config.ts). */
  workspace(): Promise<WorkspaceIdentity | null> {
    return this.settings.workspace();
  }

  /** Make this repository a workspace of its own (the first device): a new id and secret. */
  found(): Promise<WorkspaceIdentity> {
    return this.settings.found();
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

  /** The key this folder had before it took the device's one (1040, carries/device-one-key.ts); null where none. */
  deviceKeyBefore(): Promise<SecretPair | null> {
    return this.settings.deviceKeyBefore();
  }

  /** The devices in the workspace, this one aside (0072): as the records say, each by its remote's name (remotes.ts). */
  members(): Promise<Member[]> {
    return this.remoteSet.members();
  }

  /** Every device key in, a key a device was under before too (1040; remotes.ts): for whose word counts, not whom to meet. */
  membersOfRecord(): Promise<Member[]> {
    return this.remoteSet.membersOfRecord();
  }

  /**
   * What each device is called, as it said itself in the records (0072): its name as its person
   * wrote it ("Ada’s Mac", 0332), and as it last said it, renamed or not. Not its remote's name
   * (members), which is made safe for git and numbered where taken.
   */
  async deviceNames(): Promise<Map<string, string>> {
    const ws = await this.workspace();
    const names = new Map<string, string>();
    if (!ws) return names;
    for (const [by, latest] of latestEach('signs', (await this.records()).filter((r) => r.workspace === ws.id))) if (latest.name) names.set(by, latest.name);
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
    // Worked out once for the same records (the policy is worked out from them): asked for at every hello.
    const key = `${ws?.id ?? ''}\0${(await this.pin()) ?? ''}\0${this.listKey(records)}`;
    if (this.devicesMemo?.key === key) return this.devicesMemo.value;
    const policy = await this.policy(records);
    const value = this.devicesBy(records, policy, ws?.id ?? '');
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
    const pin = await this.pin();
    const read = this.orderOf(records, workspace, pin);
    const policy = policyRead(read, workspace, pin);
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
    // As policy() works it out: in the one order (recordOrder).
    const pin = await this.pin();
    const read = this.orderOf(all, ws.id, pin);
    const policy = policyRead(read, ws.id, pin);
    if (!this.devicesBy(all, policy, ws.id).in.has(device)) return [];
    const counted = new Set(policy.applied);
    return mine.filter((r) => r.kind !== 'policy' || counted.has(r.subject));
  }

  /**
   * A policy operation tried before it is made (0937): its record signed and judged with the rest, as policy() would
   * judge it once kept, but neither kept nor remembered as a reading. Whether it would count, and if not why.
   */
  async tryPolicy(subject: string, extra: Decided): Promise<{ counts: boolean; refused?: Refusal }> {
    const ws = await this.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    const trial = signRecord({ kind: 'policy', workspace: ws.id, subject, ...extra }, await this.deviceKey());
    const pin = await this.pin();
    const policy = policyRead(this.orderOf([...(await this.records()), trial], ws.id, pin), ws.id, pin);
    if (policy.counted.has(subject)) return { counts: true };
    const refused = policy.clashes.find((c) => c.lost === subject)?.refused;
    return { counts: false, ...(refused ? { refused } : {}) };
  }

  /** Whether a secret a welcome hands a device joining is the workspace's (0099, 0916: workspaceSecret.ts). */
  secretMatches(list: unknown[], workspace: string, secret: string, link: InviteLink | undefined, fromServer: boolean): Promise<boolean> {
    return this.secret.secretMatches(list, workspace, secret, link, fromServer);
  }

  /** The secret a removal of before made anew, opened here where it can be now (workspaceSecret.ts; 1056: read still). */
  openSecret(): Promise<void> {
    return this.secret.applySecret();
  }

  /** Whether the secret held here is the one the last counted removal carries (workspaceSecret.ts); false where none carries one. */
  secretCounts(): Promise<boolean> {
    return this.secret.counts();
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
    // A new device of a person in it, signing with a key of theirs vouched for here already (0789: a copy of one of
    // your workspaces, its key new, from a server; the trial of 0868, 2026-12-18): its word that it signs with that key
    // is all it has to show, the vouch being known. Weighed in full below (proven), as any other.
    if (mine.some((r) => {
      if (r.kind !== 'signs') return false;
      const person = w.personOf.get(r.subject)?.key ?? null;
      return person !== null && (policy.role(person) !== null || policy.out.people.has(person));
    })) return true;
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
    const pin = await this.pin();
    const read = this.orderOf(records, workspace, pin);
    return new Set(this.devicesBy(records, policyRead(read, workspace, pin), workspace).in.keys());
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
   * Why this device's own join did not count (1061), where none of its joins does and it is not in: it was welcomed,
   * and the policy then refused the join where it fell in the order (a link for one person used by another first).
   * Null where it is in, or made no join that was refused. Such a device is neither in nor removed: said as out, with
   * the reason, and joined again by a new link (0883).
   */
  async joinRefusedHere(): Promise<Refusal | null> {
    const self = (await this.deviceKey()).publicKey.toString('hex');
    if ((await this.devices()).in.has(self)) return null;
    const joins = (await this.records()).filter((r) => r.kind === 'policy' && r.op?.t === 'join' && r.by === self);
    if (!joins.length) return null;
    const policy = await this.policy();
    if (joins.some((r) => policy.counted.has(r.subject))) return null;
    return policy.clashes.find((c) => joins.some((r) => r.subject === c.lost))?.refused ?? null;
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
  private who(list: MemberRecord[]): Promise<Who> {
    return Promise.resolve(this.whoUnder(list));
  }

  /**
   * Who is who, from the records (who.ts, whoOf), in no order (1052): a key several identities state is no one's now
   * (only whoever holds it can make that so; what it made that is placed counts as its maker's all the same, log.ts);
   * `devices` false: by every vouch, as before 0702 (keysOf).
   */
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

  /** The names of the devices that sign with a key, as each says its own (How it is kept: the device that confirms the changes). */
  async namesSigningWith(key: string): Promise<string[]> {
    const w = await this.who(await this.records());
    return [...new Set([...w.signsWith].filter(([, k]) => k === key).map(([d]) => w.names.get(d) ?? '').filter(Boolean))];
  }

  async devicesSigningWith(key: string): Promise<string[]> {
    return [...(await this.who(await this.records())).signsWith].filter(([, k]) => k === key).map(([d]) => d);
  }

  /**
   * A person's signing keys as this workspace knows them (0433: your devices in Account): each key that is theirs now
   * with the devices that sign with it and their names, and whether it is stated as a device of theirs (0702); and their
   * keys revoked or left behind (cut), whose devices are out; and those a recovery kept though an earlier key of theirs
   * had removed them (passed, 1061).
   */
  async keysOf(person: string): Promise<{ keys: { key: string; devices: { key: string; name: string }[]; stated: boolean; said: { name: string; server: string | null } | null; box: string | null }[]; cut: string[]; revoked: { key: string; by: string; names: string[] }[]; passed: string[] }> {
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
    // Removed by an earlier key of theirs, and kept by a recovery since (1061): theirs still, and said so.
    const passed = [...new Set(revocationsPassed(list, this.identities(list)).filter((r) => r.person === person && keys.get(r.subject)?.stated).map((r) => r.subject))];
    return { keys: [...keys.values()], cut, revoked, passed };
  }

  /**
   * Whether a person has a device in the workspace by a key stated as theirs (another than `but`): one that can confirm
   * changes where they are its owner (1013). Not one taken out, whose key may still be theirs elsewhere (dropped here).
   */
  async hasDeviceIn(person: string, but?: string): Promise<boolean> {
    const [{ keys }, { in: inside, out }] = [await this.keysOf(person), await this.devices()];
    return keys.some((k) => k.key !== but && k.stated && k.devices.some((d) => inside.has(d.key) && !out.has(d.key)));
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
      if (xwing) sealOfKey.set(key, xwing);
      // Sealed to the person's own key (1041), once for all their devices; a server's device of theirs by its own key
      // (decision 3). A person whose identity has named no key yet, or whose key leaves in a key of theirs revoked since
      // (who.ts, personKeys: the device removed may have it), is sealed to by each device's own key, until one is named.
      const seal = (!sealedByOwn(w, key) && w.personKeys.get(p.key)?.xwing) || xwing;
      if (seal && !e.seals.includes(seal)) e.seals.push(seal);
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

  /** What this workspace has of a person's devices, their keys revoked and their identity's log: what `carry` says in their other workspaces (1041). */
  async saidOf(person: string): Promise<MemberRecord[]> {
    const list = await this.records();
    // Their keys as their identity's statements count them, and its revocations that count (the audit of 1041: by any
    // vouch naming them, and any revocation, another's made-up key was carried as theirs and a key of theirs dropped).
    const keys = new Set([...(await this.who(list)).personOf].filter(([, p]) => p.key === person).map(([k]) => k));
    const revoked = new Set(revocationsCounting(list, this.identities(list)).filter((r) => r.person === person));
    // A binding that names its device: made under the device's one key (1040), or carried here already. A key a folder
    // had of its own is that folder's alone. And of the devices bound to one signing key the one bound last, none that
    // said it moved.
    const moved = new Set(list.filter((r) => r.kind === 'moved').map((r) => r.by));
    const last = new Map<string, MemberRecord>();
    for (const r of list) if (r.kind === 'signs' && keys.has(r.subject) && (r.n ?? 0) >= (last.get(r.subject)?.n ?? 0)) last.set(r.subject, r);
    return list.filter((r) => (r.kind === 'signs' ? r.device !== undefined && last.get(r.subject) === r && !moved.has(aboutOf(r)) : r.kind === 'key-event' ? r.subject === person : r.kind === 'revoke-key' ? revoked.has(r) : (r.kind === 'vouch' || r.kind === 'xwing') && r.person === person && keys.has(r.subject)));
  }

  /** Say, in this workspace, what a person's other workspaces here have of their devices (1041: keyRecords.ts, carry). */
  carry(person: string, theirs: MemberRecord[], had: (() => Promise<TipsApart>) | null): Promise<number> {
    return this.keyRecords.carry(person, theirs, had);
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

  /** Say, in this workspace, a person's own sealing key as their identity named it (1041: keyRecords.ts). */
  personKeyNamed(statement: PersonKeyStatement): Promise<void> {
    return this.keyRecords.personKeyNamed(statement);
  }

  /** A person's own sealing key as this workspace has it named (1041: keyRecords.ts). */
  personKeySaid(person: string): Promise<PersonKeyStatement | null> {
    return this.keyRecords.personKeySaid(person);
  }

  /** A person's own sealing key as this workspace has it sealed to one of their keys (1041: keyRecords.ts). */
  personKeySealed(person: string, to: string, xwing: string, toXwing: string): Promise<string[]> {
    return this.keyRecords.personKeySealed(person, to, xwing, toXwing);
  }

  /**
   * Whether a signing key is sealed to by its own X-Wing key, never its person's (decision 3; who.ts, sealedByOwn).
   */
  async sealedByOwn(key: string): Promise<boolean> {
    return sealedByOwn(await this.who(await this.records()), key);
  }

  /** A person's own sealing key sealed to each device of theirs here that lacks it (1041: keyRecords.ts). */
  passPersonKey(person: string, xwing: string, seal: (to: string) => string): Promise<number> {
    return this.keyRecords.passPersonKey(person, xwing, seal);
  }

  /** The latest statement this workspace has naming `xwing` for `key` (0755: keyRecords.ts). */
  xwingSaid(key: string, xwing: string): Promise<XwingStatement | null> {
    return this.keyRecords.xwingSaid(key, xwing);
  }

  /**
   * Pass on a person's revocation of one of their signing keys, with its cutoff (0066: keyRecords.ts); `admin`, by an
   * admin's device (0708).
   */
  revokeKey(person: string, personKey: string, key: string, proof: string, had: string[] | TipsApart = [], o: { lost?: boolean; admin?: boolean } = {}): Promise<void> {
    return this.keyRecords.revokeKey(person, personKey, key, proof, had, o);
  }

  /** Whether this folder is under its device's one key (1040: node.ts says so as it starts): its binding names the device, for the person's other devices to carry (1041). */
  oneKey = false;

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

  /** The genesis this workspace is pinned to (0915): the one this device made, or the one named by the link it joined by. Null: none kept. */
  pin(): Promise<string | null> {
    return this.settings.pin();
  }

  /** Keep the genesis this device trusts: made or founded here, or named by the link it joined by (pin). */
  async setPin(genesis: string): Promise<void> {
    await this.settings.setPin(genesis);
  }

  /**
   * Whether this copy can take no part in the workspace, so the UI suggests claiming it (0138, 0740; since 0753 it gates
   * nothing): this device is out of the workspace (its key dropped, or its person taken out), and its key is still this
   * person's (a computer taken from them is not urged to).
   */
  async mayFoundAlone(person: string, key: KeyPair): Promise<boolean> {
    if (!(await this.workspace()) || !(await this.pin())) return false;
    const self = (await this.deviceKey()).publicKey.toString('hex');
    if (!(await this.removed()).includes(self)) return false;
    return (await this.who(await this.records())).personOf.get(key.publicKey.toString('hex'))?.key === person;
  }

  /**
   * A fork begun here (0753: what claiming ownership is; 1069), in the empty repository it is begun in beside the copy
   * (going-on.ts), this person its owner: `f.state` its genesis's, the permissions and spaces as they were, and which
   * workspaces it came from (founding.ts). Anyone with a copy may: it reaches no one who does not join it. Its notice
   * said in it too, for the places. Its genesis.
   */
  async beginFork(person: string, key: KeyPair, f: Founding): Promise<string> {
    const genesis = await this.making.found(person, key, f.state);
    await this.sayFounded(f, key);
    await this.tellForks(f.known ?? []);
    return genesis;
  }

  /** The claim `f` said here (0689, 0753), signed with `key`: in the workspace it leaves, and in the fork. Nothing where there is no owner to name. */
  async sayFounded(f: Founding, key: KeyPair): Promise<void> {
    const ws = await this.workspace();
    if (!ws || !f.owner) return;
    const n = await this.claimNumber();
    await this.decide('founded', f.workspace, { person: f.owner, signer: key.publicKey.toString('hex'), places: f.roles, n, ...(f.reclaims ? {} : { contests: true as const }), proof: sign(foundedMessage(ws.id, f.workspace, f.owner, f.roles, !f.reclaims, n), key, 'device') });
  }

  /** That `person` goes on in the fork `fork` (its ID; its genesis, of one made before 1069), signed with `key` (0753). */
  async sayJoined(fork: string, person: string, key: KeyPair): Promise<void> {
    const ws = await this.workspace();
    if (!ws) return;
    const n = await this.claimNumber();
    await this.decide('joined', fork, { person, signer: key.publicKey.toString('hex'), n, proof: sign(joinedMessage(ws.id, fork, person, n), key, 'device') });
  }

  /** The forks this workspace knows of (1070: forksKnown.ts), itself among them where it is one. */
  async forksKnown(): Promise<ForkKnown[]> {
    const records = await this.records();
    const signers = new Set(records.flatMap((r) => (r.kind === 'founded' ? [r.signer!] : [])));
    const persons = new Map(await Promise.all([...signers].map(async (k) => [k, await this.personOfKey(k)] as const)));
    return forksKnown(await this.policy(records), records, (k) => persons.get(k) ?? null);
  }

  /**
   * This workspace told of those of the forks `known` elsewhere it has not heard of (1070). How many. As many as a
   * device's share of them holds (peopleQuota.ts), and no more: one past it would be let go of, and told again for good.
   */
  async tellForks(known: readonly ForkKnown[]): Promise<number> {
    const ws = await this.workspace();
    if (!ws) return 0;
    const self = (await this.deviceKey()).publicKey.toString('hex');
    const told = (await this.records()).filter((r) => r.kind === 'fork' && r.by === self).length;
    const tell = forksToTell(ws.id, await this.forksKnown(), known).slice(0, Math.max(0, PEOPLE_MOST.key - told));
    for (const f of tell) await this.decide('fork', f.fork, { from: f.from, person: f.by, made: f.at });
    return tell.length;
  }

  /** The number of the next word of a claim said here (`founded`, `joined`): past every one held (1013), so the latest said counts, whatever the clocks. */
  private async claimNumber(): Promise<number> {
    return statementNumber(Math.max(0, ...(await this.records()).flatMap((r) => (r.kind === 'founded' || r.kind === 'joined' ? [r.n ?? 0] : []))));
  }

  /**
   * This copy goes on in another workspace (1069): `ws`, a fork it was let in by or began, under `genesis`, with the
   * records it has of it. Those of the workspace before go, who people are with them: each names that workspace, and is
   * passed on in it alone. Its files, history and sealed work stay. Its own ID last: until then it is the workspace
   * before to whatever asks, and this is done again.
   */
  async moveTo(ws: WorkspaceIdentity, genesis: string, records: MemberRecord[]): Promise<void> {
    await this.letGoOfPolicy();
    await this.serial(() => this.store.writeRecords(records));
    await this.setPin(genesis);
    await this.adopt(ws);
    this.unapplied = true;
    await this.serial(() => this.reconcileNow()).catch(() => undefined);
  }

  /**
   * This copy goes on in this same workspace under `genesis`, which it cannot follow to: its old policy, links and
   * secrets let go of, its secret too (the new one comes as the link lets it in), and the new genesis pinned. Its files,
   * history and who signs with which key stay. (A claim of before 1069 is this too: the same workspace by its ID.)
   */
  async leaveFor(genesis: string): Promise<void> {
    await this.letGoOfPolicy();
    await this.settings.setSecret(null);
    await this.setPin(genesis);
  }

  /**
   * The log as the records would have it without the checkpoints this key wrote in its `n`-th term: where the chain
   * ended before this device was made the writer, as far as it is held now (checkpointing.ts, writeNext).
   */
  async settledWithout(key: string, n: number): Promise<SettledRecords> {
    const all = await this.records();
    const ws = await this.workspace();
    return recordOrder(all.filter((r) => !(r.kind === 'checkpoint' && r.signer === key && r.n === n)), ws?.id ?? '', await this.pin(), new Set());
  }

  /** How many checkpoints are held from before the log began again (1013; checkpointsBefore, below). */
  async checkpointsBefore(): Promise<number> {
    return checkpointsBefore(await this.records()).size;
  }

  /**
   * The log begun again here (1013; carries/log-begun-again.ts): the checkpoints from before let go of, with what
   * this device kept of their chain, as no chain of before is read and the owner's device places the whole log again.
   * How many checkpoints went.
   */
  async beginLogAgain(): Promise<number> {
    return this.serial(async () => {
      if (this.unapplied) await this.reconcileNow();
      const records = await this.records();
      const before = checkpointsBefore(records);
      if (!before.size) return 0;
      await this.store.writeRecords(records.filter((r) => !(r.kind === 'checkpoint' && before.has(`${r.subject}\0${r.by}`))));
      this.agreed.clear();
      // A log from before protocol 34: its writer begins it again once all of it is placed (fromBefore).
      await writePrivate(inState(this.stateDir, LOG_FROM_BEFORE), '');
      return before.size;
    });
  }

  /**
   * Whether the workspace's log is one from before protocol 34 that has not begun again since (1020): the pinned
   * genesis goes on from none, and this device let go of checkpoints of before (beginLogAgain's mark), or the log
   * holds an operation of a form from before 0915; or one from before 1052 (below). Its writer begins it again once, with all of it placed
   * (checkpointing.ts): the log then holds today's forms alone, and what is let go of is kept beside (goOnUnder).
   */
  // TRANSITION(1020, until 0.39): with the forms of before no longer read, no log is from before.
  async fromBefore(): Promise<boolean> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) return false;
    // TRANSITION(1052, until 0.41): a log that places something of a device (a claim, an identity's change, a
    // sign-out: log.ts), or goes on from one and carries those on, is begun again once too, to hold operations alone.
    const read = await this.settled();
    if (placesDevices([...read.begun, ...read.keys])) return true;
    const records = (await this.records()).filter((r) => r.kind === 'policy' && r.workspace === ws.id);
    // TRANSITION(1054, until 0.41): so too a log that places an `admit`, the word that let someone in as an operation
    // of its own: begun again, it holds joins that count by the state alone, and the reading of `admit` can go.
    const admits = new Set(records.filter((r) => r.op?.t === 'admit').map((r) => `p:${r.subject}`));
    if (admits.size && [...read.begun, ...read.keys].some((k) => admits.has(k))) return true;
    const genesis = records.find((r) => r.subject === pin);
    if (!genesis || goesOnFrom(genesis)) return false;
    if (await isThereAsync(inState(this.stateDir, LOG_FROM_BEFORE))) return true;
    return records.some((r) => !!r.op && (r.op.t === 'start' || (r.op.t === 'genesis' && !('state' in r.op))));
  }

  /** The devices this one has compared records with while its log is one from before protocol 34 (metAll): kept here alone. */
  // TRANSITION(1020, until 0.41): from then a log from before is begun again whoever has been met. With the logs of
  // 1052 and 1054 (fromBefore), which are read until then: let go sooner, the changes of a device not updated yet,
  // not placed, would be dropped by the tidying (1058).
  private readonly metSince = new JsonStore<string[]>(() => inState(this.stateDir, MET_SINCE), {
    private: true,
    makeFolder: false,
    read: (text) => {
      const v = text ? (JSON.parse(text) as unknown) : [];
      if (!Array.isArray(v) || !v.every((k) => typeof k === 'string')) throw new Error('not a list of devices');
      return v as string[];
    },
  });

  /** Records compared with a device (node.ts): noted while the log is one from before protocol 34 (metAll). */
  async metNow(device: string): Promise<void> {
    if (!(await this.fromBefore())) return;
    await this.metSince.change((now) => (now.includes(device) ? undefined : [...now, device]));
  }

  /**
   * Whether this device has compared records, since it has been on protocol 34, with every device in the workspace
   * (the full audit, 2): devices on 33 and 34 do not sync, so what one not yet updated has made (someone let in or
   * taken out) is not here, and a log begun again before it came would leave it out. Until then the log from before is
   * not begun again by itself; by hand it is (Tidy), as where a device will not come back.
   */
  async metAll(): Promise<boolean> {
    const met = new Set(await this.metSince.get());
    return (await this.members()).every((m) => met.has(m.key));
  }

  /** What this device kept of the chain it read let go of: the checkpoints it agreed with. */
  private forgetChain(): Promise<void> {
    this.agreed.clear();
    return Promise.resolve();
  }

  /** Whether the handover the chain ends on was made by a link: its beginning is the placing writer's alone (handedBy). */
  async handedByLink(read: Pick<SettledRecords, 'final'>): Promise<boolean> {
    const op = (await this.records()).find((r) => r.kind === 'policy' && r.subject === read.final.at(-1))?.op;
    return op?.t === 'owner' && !!op.link;
  }

  /**
   * The workspace's log begun again in place (1020), by this device, the writer of its order: a new genesis that goes on
   * from the pinned one and carries the policy's state in full, signed by the key the chain has as its writer's, with
   * the workspace's secret sealed to the devices in. From the state as it stands, with all this device holds placed
   * (no way back to an earlier state: what is to be undone is undone by a change). Every device that reads the chain
   * goes on under it by itself (goOnIfBegun). The new genesis.
   */
  async beginInPlace(key: KeyPair, handing: boolean | HandedWord = false): Promise<string> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) throw new Error('This repository is not a workspace shared between devices');
    const read = await this.settled();
    const signer = key.publicKey.toString('hex');
    // TRANSITION(1052, until 0.41): a handover made as an operation and placed (1050; before 1052 a handover was one):
    // the log is begun again from it, by the writer that placed it, or by a device of whoever took the workspace where
    // that writer never did. Nothing is placed after it, so what is not placed is let go of, and said to its maker.
    const handed = handing === true;
    if (handed ? !handedAt(read) || (read.writer !== signer && !(!!read.owner && (await this.personOf(signer))?.key === read.owner)) : read.writer !== signer || read.open) throw new Error(NOT_THE_WRITER);
    if (read.waitingFor) throw new Error('The order of changes waits for a record this device does not hold yet');
    // Only with all placed that may be: what is not would count for nothing after (a reader's word on a space among
    // it). What waits for a record no one holds may never be placed, and is let go of (the full audit, 3).
    if (read.settles && !handed) throw new Error(NOT_ALL_PLACED);
    const stood = stateBegun(await this.records(), ws.id, pin, read);
    if (!stood) throw new Error('This workspace has no policy to begin again from');
    const { at: _at, ...plain } = stood;
    // Handed on (1052): the state as the handover leaves it, with its word.
    const said: GenesisState = { ...plain, at: read.chain.at(-1)?.id ?? pin };
    const state = typeof handing === 'object' ? handedOn(said, handing.who) : said;
    const secret = await this.secret.sealedNow();
    // Not one the others' doors would not read (a state past what a record's shape holds): none would follow.
    if (!genesisStateHolds(state)) throw new Error('This workspace’s log cannot be tidied: what it would carry on is more than a record holds');
    // The handover's beginning carries the owner's identity's word for it: the last the chain made final.
    let word: HandedWord | undefined = typeof handing === 'object' ? handing : undefined;
    if (handed) {
      const made = (await this.records()).find((r) => r.kind === 'policy' && r.workspace === ws.id && r.subject === read.final.at(-1));
      const op = made?.op;
      if (made?.signer && op?.t === 'owner' && byIdentity(op)) word = { who: op.who, n: op.n, ...(op.link ? { link: op.link } : {}), personKey: op.personKey, given: op.given, signer: made.signer };
    }
    // Without the word no device would follow it; and one by a link only from the writer that judged it (handedBy).
    if (handed && (!word || (word.link && read.writer !== signer))) throw new Error(NOT_THE_WRITER);
    const genesis = await this.making.makePolicy({ t: 'genesis', state, ...(secret ? { secret } : {}), ...(word ? { handed: word } : {}) }, key);
    await this.goOnUnder(genesis, pin);
    this.log?.(`peers: the workspace's log begun again: ${genesis.slice(0, 8)} goes on from ${pin.slice(0, 8)}`);
    return genesis;
  }

  /**
   * Whom a beginning of the log this device went on under named as reading a sealed space, that the policy it held
   * until then did not (1039): by space. A beginning carries the state, what a space's readers agreed to in it, and a
   * device behind where it stood takes it on its writer's word; so a state made by whoever holds the writer's device
   * named anyone as agreed to, and every reader's device sealed them the space's key. Kept here alone: to these this
   * device seals nothing of the space and serves none of it (spaceKeyring.ts, access.ts), until a reader it knew has
   * sealed them its latest key, or its own person agrees (letRead).
   */
  private readonly withheld = new JsonStore<Record<string, string[]>>(() => inState(this.stateDir, 'readers-withheld.json'), {
    private: true,
    makeFolder: false,
    read: (text) => {
      const v = text ? (JSON.parse(text) as unknown) : {};
      if (!v || typeof v !== 'object' || Array.isArray(v) || !Object.values(v).every((l) => Array.isArray(l) && l.every((p) => typeof p === 'string'))) throw new Error('not readers by space');
      return v as Record<string, string[]>;
    },
  });

  /**
   * Who read each sealed space by the policy this device held as it went on under a beginning (goOnUnder), noted before
   * the beginning is pinned and until those it names besides are withheld from (withholdNamed): stopped between the
   * pin and that note, the device went on under the beginning withholding from no one, the policy of before gone.
   */
  private readonly readBefore = new JsonStore<{ genesis: string; read: Record<string, string[]>; out?: string[] } | null>(() => inState(this.stateDir, 'readers-before.json'), {
    private: true,
    makeFolder: false,
    read: (text) => {
      const v = text ? (JSON.parse(text) as { genesis?: unknown; read?: unknown; out?: unknown } | null) : null;
      if (v === null) return null;
      if (typeof v !== 'object' || typeof v.genesis !== 'string' || !v.read || typeof v.read !== 'object' || !Object.values(v.read).every((l) => Array.isArray(l) && l.every((p) => typeof p === 'string')) || (v.out !== undefined && !(Array.isArray(v.out) && v.out.every((p) => typeof p === 'string')))) throw new Error('not readers by space');
      return v as { genesis: string; read: Record<string, string[]>; out?: string[] };
    },
  });

  /**
   * Whom the beginning this device went on under names as reading a sealed space, that the policy it held until then
   * did not (readBefore): withheld from here, whatever the state says its readers agreed to (1039). None where the
   * state is what this device worked out. Never this device's own person: what it gives itself is nothing to withhold.
   * Run as the device goes on under the beginning, and again as it starts, where it stopped before this was done.
   */
  private async withholdNamed(): Promise<void> {
    const before = await this.readBefore.get().catch(() => null);
    if (!before) return;
    if ((await this.pin()) === before.genesis) {
      const me = await this.whoIs((await this.deviceKey()).publicKey.toString('hex'));
      const named = new Map<string, string[]>();
      const policy = await this.policy();
      // Whom this device knew out of the workspace, in under this beginning (1047): noted with the beginning left.
      const back = (before.out ?? []).filter((p) => p !== me && !!policy.role(p)).sort();
      if (back.length) await this.beginnings.change((now) => now.map((b) => (b.under === before.genesis ? { ...b, back } : b)));
      for (const [space, now] of this.sealedReaders(policy)) {
        const added = [...now].filter((p) => p !== me && !before.read[space]?.includes(p)).sort();
        if (added.length) named.set(space, added);
      }
      if (named.size) {
        await this.withheld.change((now) => ({ ...now, ...Object.fromEntries([...named].map(([space, added]) => [space, [...new Set([...(now[space] ?? []), ...added])].sort()])) }));
        this.log?.(`peers: the beginning names ${[...named.values()].reduce((n, l) => n + l.length, 0)} reader(s) of ${named.size} sealed space(s) that this device did not know to read them: it gives them nothing of those until a reader it knew has, or its person agrees`);
      }
    }
    await this.readBefore.change(() => null);
  }

  /** Whom this device gives nothing of a sealed space, though the policy says they read it (withheld): by space. */
  async withheldReaders(): Promise<Map<string, Set<string>>> {
    return new Map(Object.entries(await this.withheld.get().catch(() => ({} as Record<string, string[]>))).map(([space, people]) => [space, new Set(people)]));
  }

  /** Readers of a space withheld from no longer (withheld): these, or all of them. Whether any were. */
  async letRead(space: string, people?: readonly string[]): Promise<boolean> {
    if (!(await this.withheldReaders()).get(space)?.size) return false;
    await this.withheld.change((now) => {
      const left = people ? (now[space] ?? []).filter((p) => !people.includes(p)) : [];
      const { [space]: _was, ...rest } = now;
      return left.length ? { ...rest, [space]: left } : rest;
    });
    return true;
  }

  /** The readers of each sealed space as a policy has them (the workspace's own history too, where it is sealed: 0757). */
  private sealedReaders(policy: Policy): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    if (!policy.founded) return out;
    for (const space of new Set([...policy.sealedSpaces(), ...(policy.sealed ? [policy.everyone] : [])])) out.set(space, policy.audienceReaders(space));
    return out;
  }

  /** The beginnings of the log this device has gone on from (1020), and what it lost at each: kept here alone, for what it says after (begunSaid). */
  private readonly beginnings = new JsonStore<Beginning[]>(() => inState(this.stateDir, 'beginnings.json'), {
    private: true,
    makeFolder: false,
    read: (text) => {
      const v = text ? (JSON.parse(text) as unknown) : [];
      if (!Array.isArray(v) || !v.every((b: Beginning) => typeof b?.genesis === 'string' && typeof b.began === 'number')) throw new Error('not a list of beginnings');
      return v as Beginning[];
    },
  });

  /**
   * The changes this device made that a beginning it went on under did not keep (goOnUnder), to make again under it
   * (1059): its own grants, removals and rules, and a place in the workspace for each person it let in by a link whose
   * join was not kept. Made by Reacting as the policy next changes, once; kept here alone until then.
   */
  private readonly again = new JsonStore<{ under: string; ops: AgainOp[] } | null>(() => inState(this.stateDir, 'made-again.json'), {
    private: true,
    makeFolder: false,
    read: (text) => {
      const v = text ? (JSON.parse(text) as { under?: unknown; ops?: unknown } | null) : null;
      return v && typeof v.under === 'string' && Array.isArray(v.ops) ? { under: v.under, ops: v.ops as AgainOp[] } : null;
    },
  });

  /**
   * A join this device was welcomed for and could not make yet, as it had not said whose it is (welcomes.ts): the link
   * and the word that let it in, kept until the join is made or refused for another reason (1064, step 3). In memory
   * alone, a restart lost it: the device had the workspace's secret and its history, and was in no one's People.
   */
  private readonly waitingJoin = new JsonStore<JoinWaiting | null>(() => inState(this.stateDir, 'join-waiting.json'), {
    private: true,
    makeFolder: false,
    read: (text) => {
      const v = text ? (JSON.parse(text) as { link?: unknown; letIn?: { by?: unknown; at?: unknown; sig?: unknown } } | null) : null;
      if (!v || typeof v.link !== 'string') return null;
      const w = v.letIn;
      return { link: v.link, ...(w && typeof w.by === 'string' && typeof w.sig === 'string' && typeof w.at === 'number' ? { letIn: { by: w.by, at: w.at, sig: w.sig } } : {}) };
    },
  });

  /** The join that waits (waitingJoin), or null. */
  joinWaiting(): Promise<JoinWaiting | null> {
    return this.waitingJoin.get().catch(() => null);
  }

  /** Keep the join that waits, or none (null). */
  async setJoinWaiting(w: JoinWaiting | null): Promise<void> {
    await this.waitingJoin.change(() => w);
  }

  /** What to make again under the beginning this device is pinned to (1059); none where it has gone on since. */
  async toMakeAgain(): Promise<AgainOp[]> {
    const kept = await this.again.get().catch(() => null);
    return kept && kept.under === (await this.pin()) ? kept.ops : [];
  }

  /** Those made again, `made` of them: tried once, and that many fewer said as not kept (begunSaid). */
  async madeAgain(made: number): Promise<void> {
    const pin = await this.pin();
    await this.again.change(() => null);
    if (!made) return;
    await this.beginnings.change((now) => {
      // Lost at the last beginning, or at one before it (1065): back along them, as many as were made.
      const out = [...now];
      let [left, under] = [made, pin];
      for (let i = out.length - 1; i >= 0 && left > 0; i--) {
        const b = out[i]!;
        if (b.under !== under) continue;
        const less = Math.min(left, b.mine ?? 0);
        if (less) out[i] = { ...b, mine: b.mine! - less };
        left -= less;
        under = b.genesis;
      }
      return out;
    });
  }

  /**
   * Whether what is said of this workspace elsewhere (your list: 1029) is of the log kept here: by the same genesis, or
   * one goes on from the other or both from one before (1020), as the genesis records held here and said there tell.
   * Not where one of the two was claimed before 1069 (0753): the same id, and another workspace since.
   */
  async sameLog(said: { genesis: string | null; records: unknown[] }): Promise<boolean> {
    const pin = await this.pin();
    if (!pin || !said.genesis || said.genesis === pin) return true;
    const id = (await this.workspace())?.id;
    const from = new Map([...(await this.records()), ...said.records.map(readRecord)].flatMap((r) => (r?.kind === 'policy' && r.workspace === id ? [[r.subject, goesOnFrom(r)] as const] : [])));
    const chain = (genesis: string): Set<string> => {
      const all = new Set<string>();
      for (let at: string | undefined = genesis; at && !all.has(at); at = from.get(at)) all.add(at);
      return all;
    };
    const here = chain(pin);
    return [...chain(said.genesis)].some((g) => here.has(g));
  }

  /**
   * What a link's genesis is to this copy (1065): the one it is under (`here`); one its log has gone on from, so the
   * link has ended (`ended`: each beginning ends the links made before it); another of the same workspace, held here
   * and not gone on under (`begun`: joined again by a link, 1020); or one nothing here ties to it (`other`): a claim
   * (0753), or a beginning this copy has not heard of, told apart once it has let this copy in (going-on.ts).
   */
  async genesisStands(genesis: string): Promise<'here' | 'ended' | 'begun' | 'other'> {
    const pin = await this.pin();
    if (!pin || genesis === pin) return 'here';
    const from = new Map((await this.records()).flatMap((r) => (r.kind === 'policy' ? [[r.subject, goesOnFrom(r)] as const] : [])));
    const before = new Set<string>();
    for (let at = from.get(pin); at && !before.has(at); at = from.get(at)) before.add(at);
    if (before.has(genesis)) return 'ended';
    return from.has(genesis) && (await this.sameLog({ genesis, records: [] })) ? 'begun' : 'other';
  }

  // TRANSITION(1069, until 0.41): a claim made before forks had an ID of their own is under this workspace's in your list.
  /**
   * Whether what your list says of this workspace is `person`'s claim of it (0753, 1030), this copy still the workspace
   * as it was, someone else's: claiming is leaving that, whether or not this copy has heard so. Told by the claim's
   * genesis, which names its owner. Never on the copy claimed, whose owner is `person`.
   */
  async claimedElsewhere(said: { genesis: string | null; records: unknown[] }, person: string): Promise<boolean> {
    if (await this.sameLog(said)) return false;
    const genesis = said.records.map(readRecord).find((r) => r?.kind === 'policy' && r.subject === said.genesis);
    const op = genesis ? policyEntry(genesis).op : undefined;
    return op?.t === 'genesis' && op.state.owner === person && (await this.policy()).owner !== person;
  }

  /**
   * What to say of the log's last beginning here (1020), for a week after: how many changes made on this device it
   * had not seen placed (`mine`: not kept, unless the checkpoint that placed them had not reached it). A beginning that lost nothing of this device's changes nothing for anyone and is not said.
   * `back`: people this device knew out of the workspace (taken out, or gone) as it went on under a beginning, whom
   * that beginning has in (1047: a removal settled under the log left does not follow from another): said for a week,
   * while they are in.
   * `missed`: this device holds a genesis that goes on from its own, by a key of the owner's (one cut since too),
   * placed by a first checkpoint, or by a key of the one it names the owner and not placed by the chain read (handed
   * on while this device was away), and does not follow it, as it cannot tell its maker is the writer (it was away
   * while the writer changed, or holds that key's removal already): it joins again by a link. `differs`: the writer signed one whose state is not what this device works out from the log it
   * holds (differs), which it does not follow.
   */
  async begunSaid(now = Date.now()): Promise<{ begun?: { at: number; mine: number }; back?: string[]; missed?: true; differs?: true; disagreed?: true }> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) return {};
    const records = (await this.records()).filter((r) => r.workspace === ws.id);
    const next = new Set(records.filter((r) => r.kind === 'policy' && goesOnFrom(r) === pin).map((r) => r.subject));
    // One held is one not followed (goOnIfBegun, after every batch). By a key of the owner's, one cut since too, or the
    // writer's: said, as one whose state is not what this device works out from the log it holds (`differs`), else
    // as one it cannot follow. So too one a first checkpoint places.
    // (Placed by its own maker's: a member's genesis, placed with the rest by the writer's, is no beginning.)
    const signerOf = new Map(records.filter((r) => r.kind === 'policy' && next.has(r.subject)).map((r) => [r.subject, r.signer]));
    let missed = next.size > 0 && records.some((r) => r.kind === 'checkpoint' && !r.previous && !!r.signer && r.placed?.some((k) => signerOf.get(k.slice(2)) === r.signer));
    let differs = false;
    if (next.size) {
      const read = await this.settled();
      const w = await this.who(await this.records());
      const owner = read.chain.length ? read.owner : (await this.policy()).owner;
      const placed = new Set(read.keys);
      for (const r of records) {
        if (r.kind !== 'policy' || !next.has(r.subject)) continue;
        if (!(r.signer === read.writer || (!!owner && personOfKey(w, r.signer ?? '') === owner))) {
          // By a key of the one it names the owner, whom this device does not read as the owner, and the chain it
          // reads does not place it: the workspace was handed on and its log begun again while this device was away
          // (the third full audit: it holds that genesis alone, the handover let go of by every other device, and
          // was told nothing). One a member makes of themselves says the same until the writer places it.
          const op = policyEntry(r).op;
          if (op.t === 'genesis' && !placed.has(`p:${r.subject}`) && w.personOf.get(r.signer ?? '')?.key === op.state.owner) missed = true;
          continue;
        }
        if ((await this.differs(r, read)) === true) differs = true;
        else missed = true;
      }
    }
    // Every beginning gone on from within the week, up to the pinned genesis: a device away across several lost its
    // changes at the first, and says so though the last lost nothing.
    const all = await this.beginnings.get();
    const last = all.at(-1);
    const genesis = records.find((r) => r.kind === 'policy' && r.subject === pin);
    const here = !!last && !!genesis && (last.under ? last.under === pin : goesOnFrom(genesis) === last.genesis);
    const lately = here ? all.filter((b) => !!b.mine && b.left !== undefined && now - b.left < BEGUN_SAID_MS) : [];
    const mine = lately.reduce((n, b) => n + b.mine!, 0);
    // Whom this device knew out, in again under a beginning gone on under within the week: said while they are in.
    const knewOut = here ? [...new Set(all.filter((b) => b.left !== undefined && now - b.left < BEGUN_SAID_MS).flatMap((b) => b.back ?? []))] : [];
    const policy = knewOut.length ? await this.policy() : null;
    const back = knewOut.filter((p) => !!policy?.role(p)).sort();
    // A beginning followed within the week though it said another state than this device worked out (1059).
    const disagreed = here && all.some((b) => !!b.disagreed && b.left !== undefined && now - b.left < BEGUN_SAID_MS);
    return { ...(back.length ? { back } : {}), ...(mine ? { begun: { at: Math.max(...lately.map((b) => b.left!)), mine } } : {}), ...(differs ? { differs: true as const } : missed ? { missed: true as const } : {}), ...(disagreed ? { disagreed: true as const } : {}) };
  }

  /**
   * A beginning of the log held here that goes on from this device's own and is not followed, made by a key that was
   * the owner's and is theirs no more (signed out, or left behind by a recovery), the workspace not handed on by it
   * (1048): the devices under it stay there for good unless the writer here begins the log again, to which they cross
   * (goOnIfBegun, the one by a key the owner's now). `settled`: how many changes the checkpoints held here place under
   * it, which that would undo; none where no device has passed any on.
   */
  async begunBeside(): Promise<{ genesis: string; settled: number } | null> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) return null;
    const all = await this.records();
    const records = all.filter((r) => r.workspace === ws.id);
    const beside = records.filter((r) => r.kind === 'policy' && !!r.signer && goesOnFrom(r) === pin);
    if (!beside.length) return null;
    const read = await this.settled();
    const owner = read.chain.length ? read.owner : (await this.policy()).owner;
    const w = await this.who(all);
    let found: { genesis: string; settled: number } | null = null;
    for (const r of beside) {
      const op = policyEntry(r).op;
      if (op.t !== 'genesis' || !owner || op.state.owner !== owner) continue;
      if (personOfKey(w, r.signer!) !== owner || w.personOf.get(r.signer!)?.key === owner) continue;
      const under = followsFrom(records, ws.id, r.subject).checkpoints;
      const placed = new Set(records.filter((c) => c.kind === 'checkpoint' && under.has(c.subject)).flatMap((c) => c.placed ?? []));
      placed.delete(`p:${r.subject}`);
      if (!found || placed.size > found.settled) found = { genesis: r.subject, settled: placed.size };
    }
    return found;
  }

  /**
   * What a beginning held says of whose the workspace is under it, read on a device whose owner is `owner` (1050).
   * Null: the same owner, and no word. The word: it hands the workspace on from the genesis it goes on from, by that
   * owner's identity's own word (signed by a key the identity has or had: a recovery since does not undo a handover),
   * to the owner it names, and is made with the signing key the word names or one of the taker's. False: it names
   * another owner with no such word (a tidying never does), or carries a word that does not hold: not followed.
   */
  private async handedBy(r: MemberRecord, owner: string | null): Promise<HandedWord | null | false> {
    const ws = await this.workspace();
    const op = policyEntry(r).op;
    if (!ws || op.t !== 'genesis') return false;
    if (!op.handed) return !owner || !op.state.owner || op.state.owner === owner ? null : false;
    const h = op.handed;
    const from = op.state.after;
    if (!from || !owner || h.who === owner || op.state.owner !== h.who) return h.who === owner && op.state.owner === owner ? null : false;
    const w = await this.who(await this.records());
    // A word by a link names no one itself: whose it became is the chain's to judge, so only the device that judged
    // it there makes its beginning.
    if (r.signer !== h.signer && (!!h.link || personOfKey(w, r.signer!) !== h.who)) return false;
    const state = await this.identityState(owner);
    if (!(state?.events ?? []).some((e) => e.key === h.personKey)) return false;
    return verifyHex(h.personKey, handoverMessage(ws.id, from, { who: h.who, link: h.link }, h.n, h.signer), h.given) ? h : false;
  }

  /** The log this device went on from still written since (linesBeside): when it was last seen so, kept here alone. */
  private readonly writtenBefore = new JsonStore<{ under: string; seen: number } | null>(() => inState(this.stateDir, 'written-before.json'), {
    private: true,
    makeFolder: false,
    read: (text) => {
      const v = text ? (JSON.parse(text) as { under?: unknown; seen?: unknown } | null) : null;
      return v && typeof v.under === 'string' && typeof v.seen === 'number' ? { under: v.under, seen: v.seen } : null;
    },
  });

  /**
   * Noted as records come (takeRecords): a checkpoint of this workspace not taken, by a device of whoever owned it
   * under the genesis of before, that follows the checkpoint the pinned genesis says the log of before ended at (its
   * state's `at`; the first of that log, where it had none). The log of before is written still: some devices stayed
   * under it. By what the checkpoint follows, not by two devices' clocks (the reviews of 27 December: a primary
   * device's clock a little ahead said a second copy after an ordinary tidying).
   */
  private async noteWrittenBefore(offered: readonly MemberRecord[]): Promise<void> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) return;
    if (!offered.some((r) => r.kind === 'checkpoint' && r.workspace === ws.id)) return;
    const records = await this.records();
    const held = new Set(records.filter((r) => r.kind === 'checkpoint').map((r) => r.subject));
    // By a device of whoever owned the workspace under the genesis this one goes on from: only theirs writes its log.
    const at = records.find((r) => r.kind === 'policy' && r.subject === pin);
    const from = at ? goesOnFrom(at) : undefined;
    if (!at || !from) return;
    const begun = policyEntry(at).op;
    const end = begun.t === 'genesis' && 'state' in begun ? begun.state.at : undefined;
    const follows = (r: MemberRecord) => (end && end !== from ? r.previous === end : !r.previous && !!r.placed?.includes(`p:${from}`));
    const late = offered.filter((r) => r.kind === 'checkpoint' && r.workspace === ws.id && follows(r) && !!readRecord(r));
    if (!late.length) return;
    const before = records.find((r) => r.kind === 'policy' && r.subject === from);
    const op = before ? policyEntry(before).op : undefined;
    const owner = op?.t === 'genesis' ? op.state.owner : undefined;
    const w = await this.who(records);
    if (!owner || !late.some((r) => !held.has(r.subject) && !!r.signer && personOfKey(w, r.signer) === owner)) return;
    await this.writtenBefore.change(() => ({ under: pin, seen: Date.now() }));
  }

  /**
   * The other lines of this workspace this device knows of (1050): where the log was begun again more than one way, or
   * handed on while a device went on by itself, the workspace goes on as two, each with all that was written, and
   * its people are to know (a fork is theirs to keep or to end). Each a beginning held that is not on this device's
   * line, by a key that is or was a possible owner's or carrying a handover's word, the last held of its own line:
   * whose the workspace is there, and whether it was handed on there. And the log this device went on from, where it
   * was seen written since (`before`).
   */
  async linesBeside(): Promise<{ genesis?: string; owner: string | null; handed?: true; before?: true }[]> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) return [];
    const records = await this.records();
    const gen = new Map(records.filter((r) => r.kind === 'policy' && r.workspace === ws.id && r.op?.t === 'genesis' && !!r.signer).map((r) => [r.subject, r]));
    const stateOf = (id: string) => { const r = gen.get(id); const op = r ? policyEntry(r).op : undefined; return op?.t === 'genesis' ? op : undefined; };
    const line = new Set<string>();
    for (let g: string | undefined = pin; g && !line.has(g); g = stateOf(g)?.state.after) line.add(g);
    const { ownerKeys, ownerIdKeys } = await this.managers(records);
    const given = await this.givenUp(records, ws.id, pin);
    const off = [...gen.keys()].filter((id) => !line.has(id) && !given.has(id) && (ownerKeys.has(gen.get(id)!.signer!) || handedHolds(gen.get(id)!, ownerIdKeys)));
    const parents = new Set(off.map((id) => stateOf(id)?.state.after));
    const out: { genesis?: string; owner: string | null; handed?: true; before?: true }[] = off.filter((id) => !parents.has(id)).sort().map((id) => ({ genesis: id, owner: stateOf(id)?.state.owner ?? null, ...(stateOf(id)?.handed ? { handed: true as const } : {}) }));
    // Said still after this device's line was tidied since (the reviews of 27 December: the side that took a
    // handover stopped saying the other once it tidied, and no longer held its work apart).
    const written = await this.writtenBefore.get().catch(() => null);
    const from = written && line.has(written.under) ? stateOf(written.under)?.state.after : undefined;
    if (from) out.push({ owner: stateOf(from)?.state.owner ?? null, before: true });
    return out;
  }

  /**
   * The beginnings this device holds that are not of its own line (linesBeside), each by its ID: the workspace's other
   * copy's. Written work that names one, or anything under one, is that copy's and is not brought in here (1050:
   * bringing.ts, gateContext), as the two may differ on who may write, and what one refuses would be undone in the other.
   */
  async beginningsBeside(): Promise<Set<string>> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) return new Set();
    const gen = new Map((await this.records()).filter((r) => r.kind === 'policy' && r.workspace === ws.id && r.op?.t === 'genesis').map((r) => [r.subject, policyEntry(r).op]));
    const line = new Set<string>();
    for (let g: string | undefined = pin; g && !line.has(g);) {
      line.add(g);
      const op = gen.get(g);
      g = op?.t === 'genesis' ? op.state.after : undefined;
    }
    const given = await this.givenUp(await this.records(), ws.id, pin);
    return new Set([...gen.keys()].filter((id) => !line.has(id) && !given.has(id)));
  }

  /**
   * The beginnings held, off this device's line, that no device goes on under (the reviews of 27 December): made for
   * this line's owner, handing nothing on, by a key that was the owner's and is theirs no more, and going on from a
   * beginning this line has gone on from since by one of its own (or from one given up so). Every device under such a
   * one crosses to this line as it hears (goOnIfBegun, 1048), so it is no copy of the workspace, and what was written
   * under it is this workspace's. Not one that goes on from the pinned genesis itself: its devices stay under it until
   * the log is begun again here (begunBeside).
   */
  private async givenUp(records: MemberRecord[], workspace: string, pin: string): Promise<Set<string>> {
    const gen = new Map(records.filter((r) => r.kind === 'policy' && r.workspace === workspace && r.op?.t === 'genesis' && !!r.signer).map((r) => [r.subject, r]));
    const line = new Set<string>();
    for (let g: string | undefined = pin; g && !line.has(g); g = gen.get(g) ? goesOnFrom(gen.get(g)!) ?? undefined : undefined) line.add(g);
    if (gen.size <= line.size) return new Set();
    const pinned = gen.get(pin);
    const pinnedOp = pinned ? policyEntry(pinned).op : undefined;
    const owner = pinnedOp?.t === 'genesis' && 'state' in pinnedOp ? pinnedOp.state.owner : null;
    if (!owner) return new Set();
    const w = await this.who(records);
    const out = new Set<string>();
    for (let more = true; more;) {
      more = false;
      for (const [id, r] of gen) {
        if (line.has(id) || out.has(id)) continue;
        const op = policyEntry(r).op;
        if (op.t !== 'genesis' || !('state' in op) || op.handed || op.state.owner !== owner) continue;
        if (personOfKey(w, r.signer!) !== owner || w.personOf.get(r.signer!)?.key === owner) continue;
        const from = goesOnFrom(r);
        if (!from || from === pin || !(line.has(from) || out.has(from))) continue;
        out.add(id);
        more = true;
      }
    }
    return out;
  }

  /** The signing key the pinned genesis was made with: its device goes on as the writer under it (checkpointing.ts). */
  async begunBy(): Promise<string | null> {
    const pin = await this.pin();
    return (pin && (await this.records()).find((r) => r.kind === 'policy' && r.subject === pin)?.signer) || null;
  }

  /**
   * Go on under a genesis held that goes on from the pinned one (1020), signed by the chain's writer as this device
   * reads the chain, or by a key that is the owner's now: the chain a device reads may be one that another of the
   * owner's began apart, which says nothing of who began the log again (the full audit, 1). Of several, the least ID;
   * and where the pinned genesis is itself a beginning, one that goes on from the same, by a key of the owner's, where
   * the pinned one's key is the owner's no more, or with a lesser ID (two of the owner's each began the log again:
   * every device ends under the same one). Again, for one
   * that goes on from that. Tried as records are taken and as the device starts; each time, what is held and does not
   * follow from the pinned genesis is let go of (leaveBefore: a move cut short, or records taken before the genesis
   * was). Whether it went on.
   */
  async goOnIfBegun(): Promise<boolean> {
    let went = false;
    await this.serial(async () => {
      await this.leaveBefore();
      // Stopped as it went on under a beginning, before those it names were withheld from (goOnUnder): finished now.
      if (!(await this.readBefore.get().catch(() => null))) return;
      this.unapplied = true;
      await this.reconcileNow().catch(() => undefined);
      await this.withholdNamed();
    });
    for (;;) {
      const ws = await this.workspace();
      const pin = await this.pin();
      if (!ws || !pin) return went;
      const policies = (await this.records()).filter((r) => r.kind === 'policy' && r.workspace === ws.id && !!r.signer);
      const pinned = policies.find((r) => r.subject === pin);
      const from = pinned ? goesOnFrom(pinned) : undefined;
      if (!policies.some((r) => r.subject !== pin && (goesOnFrom(r) === pin || (!!from && goesOnFrom(r) === from)))) return went;
      const read = await this.settled();
      // Whose the workspace is at the chain's end; with no chain, over all that is held (as who may be the writer).
      const owner = read.chain.length ? read.owner : (await this.policy()).owner;
      const who = await this.who(await this.records());
      // A key that is the owner's now, not one that was.
      const owners = (key: string) => !!owner && who.personOf.get(key)?.key === owner;
      // Not one this device found to differ from the log it held as it went on (below): it holds that log no more.
      const differed = new Set((await this.beginnings.get()).filter((b) => b.under === pin).flatMap((b) => b.differed ?? []));
      // Of two beginnings from one genesis: the one by a key that is the owner's now, then the lesser ID (the third
      // full audit: by the lesser ID alone, a writer that began the log again and was signed out after kept the
      // devices under its beginning there for good, half the time).
      const beside = (r: MemberRecord) => !!from && r.subject !== pin && goesOnFrom(r) === from && !differed.has(r.subject) && owners(r.signer!) && (!owners(pinned!.signer!) || r.subject < pin);
      const least = (a: MemberRecord, b: MemberRecord) => (a.subject < b.subject ? -1 : 1);
      const next = [...policies.filter(beside).sort(least), ...policies.filter((r) => goesOnFrom(r) === pin).sort(least)];
      if (!next.length) return went;
      let by: MemberRecord | undefined;
      let disagreed = false;
      const differs: string[] = [];
      for (const r of next) {
        // Whose the workspace is under it (1050): the owner's here, unless it carries the owner's identity's word for
        // handing it on, made by the device the word names or by one of whoever takes it. A tidying names no new owner.
        const word = await this.handedBy(r, owner);
        if (word === false) continue;
        // A handover's beginning made by its taker's device (the giver's never made one): followed where the handover
        // was made with the key of the chain's writer as this device reads it, so not by a device that has gone on
        // by itself since (it stays, with what it settled, and the other line is said: linesBeside).
        const taken = !!word && !beside(r) && !!read.chain.length && word.signer === read.writer;
        // A handover's beginning by the device its word names, a key that was the giver's and is theirs no more (signed
        // out since), where this device holds no checkpoint under its own beginning: no device has gone on by itself
        // that it knows of, and a sign-out since does not undo a handover, as a recovery does not (the reviews of 27
        // December: handed on twice, the second giver's device signed out before the others heard, the devices that
        // had not heard stayed under the first, with no one who could confirm a change).
        const unheard = !!word && !beside(r) && !read.chain.length && r.signer === word.signer && personOfKey(who, r.signer!) === owner;
        if (!(owners(r.signer!) || taken || unheard || (!beside(r) && !!read.chain.length && r.signer === read.writer))) continue;
        // Not one that is no beginning to this device (differs: it says not where it stood, is less sealed, stands
        // earlier in the chain, or hands on by a word that does not fit): said, begunSaid. One whose state alone is
        // not what this device works out is followed, and said (1059): as a checkpoint whose state differs is
        // (checkpoints.ts, disagrees). A device that stayed behind brought in no one's work from then on, and only
        // Health said so; whoever restates the record falsely on the owner's device is answered by a fork.
        const d = await this.differs(r, read, word);
        if (d === true) {
          differs.push(r.subject);
          continue;
        }
        by = r;
        disagreed = d === 'state';
        break;
      }
      if (!by) return went;
      // Only from the genesis all this was read under (another run may have moved on meanwhile): else read again.
      if (!(await this.goOnUnder(by.subject, pin, differs, disagreed))) continue;
      this.log?.(`peers: the workspace's log was begun again by its owner's device: this device goes on under ${by.subject.slice(0, 8)}`);
      went = true;
    }
  }

  /**
   * Whether the state a genesis that goes on from the pinned one says is the state this device works out (1020), where
   * it holds what the genesis says it stood at (`at`): the chain's last checkpoint, or the pinned genesis. Not said
   * to differ where it does not (a device behind), or holds that checkpoint and not yet all it places: it has only
   * the writer's word, as a device that joins has its link's. `'state'`: it is well made and stands where it should,
   * and says another state than this device works out.
   */
  private async differs(r: MemberRecord, read: SettledRecords, word: HandedWord | null = null): Promise<boolean | 'state'> {
    const ws = await this.workspace();
    const pin = await this.pin();
    const op = policyEntry(r).op;
    if (!ws || !pin || op.t !== 'genesis') return false;
    // One that does not say where its state stood is not checked by anyone: not one to follow (a record made by hand; the door takes none).
    if (!op.state.at) return true;
    // Nor one less sealed than the policy held: no operation unseals a workspace or takes its sealed refs back, so
    // no state that follows from this one is so (a device needs no log to tell; the third audit).
    if (lessSealed(await this.policy(), op.state)) return true;
    // A record the chain places is not here yet (sync cut between parts): the state worked out would be a part of it,
    // and the others have let go of what this device lacks (the full audit, 4).
    if (read.waitingFor) return false;
    const at = op.state.at;
    const last = read.chain.at(-1)?.id ?? pin;
    // Where the chain it holds ends, the state is worked out. Elsewhere in it: a state that stood earlier, not one
    // to begin again from. Not in it: this device is behind, and cannot check.
    if (at !== last) return at === pin || read.chain.some((c) => c.id === at);
    const stood = stateBegun(await this.records(), ws.id, pin, read);
    if (!stood) return false;
    // It hands the workspace on by its word (handedBy; 1052): the next handover of the state held, by a link only
    // to whom that link let in, and the state as that leaves it.
    if (word && (word.n !== (stood.handed ?? 0) + 1 || (!!word.link && policyRead(read, ws.id, pin).usedBy.get(word.link) !== word.who))) return true;
    const mine = word ? handedOn(stood, word.who) : stood;
    const plain = ({ at: _at, ...state }: GenesisState) => stateText(state);
    // The state alone, at the chain's end, by the device that may begin it again: this device and the owner's read
    // the same log otherwise, as two versions might. Followed all the same, and said (goOnIfBegun; 1059).
    return plain(mine) !== plain(op.state) ? 'state' : false;
  }

  /**
   * This device goes on under `genesis`, held, from the genesis it is pinned to, `from` (1020): what it lost noted, the
   * genesis pinned, then all that does not follow from it let go of (leaveBefore). Who signs with which key, and the
   * secret, stay. Not where the pin is no longer `from` (it has moved since the caller read it): false.
   */
  private async goOnUnder(genesis: string, from: string, differed: string[] = [], disagreed = false): Promise<boolean> {
    const ws = await this.workspace();
    if (!ws) return false;
    return this.serial(async () => {
      if (this.unapplied) await this.reconcileNow();
      const pin = await this.pin();
      const ours = (await this.records()).filter((r) => r.workspace === ws.id);
      const next = ours.find((r) => r.kind === 'policy' && r.subject === genesis);
      if (pin !== from || pin === genesis || !next) return false;
      // Who read each sealed space by the policy held until now (withheld).
      const held = await this.policy();
      const read = this.sealedReaders(held);
      // The beginning gone on from, noted here with what this device lost at it (begunSaid).
      const was = ours.find((r) => r.kind === 'policy' && r.subject === pin);
      if (was && policyEntry(was).op.t === 'genesis') {
        // What this device made and the writer had not counted: not kept (said, begunSaid).
        const self = (await this.deviceKey()).publicKey.toString('hex');
        // Left for another that goes on from the same (goOnIfBegun, the lesser of two): all it made under this one,
        // placed or not, as none of it follows from the other.
        const beside = goesOnFrom(next) !== pin;
        // Its own, and the join of someone it let in by a link (1054: its word is in their join, and it is the one to let them in again).
        const signer = await this.signingKeyOf(self);
        const lost = (beside ? ours.filter((r) => r.kind === 'policy' && r.op?.t !== 'genesis') : (await this.settled()).tail)
          .filter((r) => r.kind === 'policy' && r.subject !== genesis && (r.by === self || (!!signer && r.op?.t === 'join' && r.op.letIn?.by === signer)));
        const mine = lost.length;
        // To make again under the beginning gone on under, where they still may be (1059; toMakeAgain): in the order made.
        const ops = lost.flatMap((r): AgainOp[] => {
          const op = r.op;
          // A space's readers too (1065): its rule made again without it named a space no one may read.
          if (op?.t === 'grant' || op?.t === 'revoke' || op?.t === 'perm' || op?.t === 'space') return r.by === self ? [op] : [];
          if (op?.t !== 'join' || op.role === 'server' || !r.person) return [];
          // In the workspace, and in the group the link was for.
          const role = op.role === 'admin' ? 'admin' as const : 'member' as const;
          return op.group === WORKSPACE ? [{ t: 'grant', group: WORKSPACE, who: r.person, role }] : [{ t: 'grant', group: WORKSPACE, who: r.person, role: 'member' }, { t: 'grant', group: op.group, who: r.person, role }];
        });
        // After those still to make again under the one it leaves (1065): a device away across several goes on under each
        // in one go, and only the last one's were left. Noted for this one already (cut short after): as they are.
        await this.again.change((had) => (had?.under === genesis ? undefined : had?.under === pin || ops.length ? { under: genesis, ops: [...(had?.under === pin ? had.ops : []), ...ops] } : null));
        await this.beginnings.change((now) => (now.some((b) => b.genesis === pin) ? undefined : [...now, { genesis: pin, under: genesis, began: was.at, left: Date.now(), ...(mine ? { mine } : {}), ...(differed.length ? { differed } : {}), ...(disagreed ? { disagreed: true as const } : {}) }]));
      }
      // What this device kept beside the records of the log of before; then the pin, and the records themselves. Cut
      // short anywhere, it is done again or finished as the device starts (goOnIfBegun): each step may run twice.
      // Who read each sealed space until now, noted before the pin (readBefore): what withholdNamed goes by.
      await this.readBefore.change(() => ({ genesis, read: Object.fromEntries([...read].map(([space, people]) => [space, [...people].sort()])), out: [...held.out.people.keys()].sort() }));
      await this.settings.forgetRevokedLinks();
      await this.forgetChain();
      await rm(this.inviting.linksFile, { force: true });
      await rm(inState(this.stateDir, LOG_FROM_BEFORE), { force: true });
      await rm(inState(this.stateDir, MET_SINCE), { force: true });
      await this.setPin(genesis);
      await this.leaveBefore();
      this.unapplied = true;
      await this.reconcileNow().catch(() => undefined);
      await this.withholdNamed();
      return true;
    });
  }

  /**
   * Where the log has begun again (the pinned genesis goes on from another), all this device holds of the workspace
   * that does not follow from the pinned genesis let go of (1020; in turn): operations and checkpoints (policyOrder.ts,
   * followsFrom), and the acknowledgements, links and link revocations not made under it. The geneses a device holds
   * under this one stay (records.ts, genesisHeld): each beginning before it, one record each, passed on as any record,
   * so that a device away across several walks forward through them; and one that goes on from it, not followed yet.
   * What goes is kept beside for the record (the owner, 24 December): as signed, in a file named by the genesis the
   * pinned one goes on from. Nothing reads it. Nothing to let go of, almost always: then nothing is written.
   */
  private async leaveBefore(): Promise<void> {
    const ws = await this.workspace();
    const pin = await this.pin();
    if (!ws || !pin) return;
    const records = await this.records();
    const follows = followsFrom(records, ws.id, pin);
    if (!follows.from) return;
    const { ownerKeys, ownerIdKeys } = await this.managers(records);
    const gone = (r: MemberRecord): boolean => {
      if (r.workspace !== ws.id) return false;
      if (r.kind === 'checkpoint') return !follows.checkpoints.has(r.subject);
      if (r.kind === 'ack' || r.kind === 'link' || r.kind === 'revoke-link') return r.under !== pin;
      if (r.kind !== 'policy') return false;
      const op = policyEntry(r).op;
      return op.t === 'genesis' ? !genesisHeld(r.subject, op.state.after, { pin, ...follows }, ownerKeys.has(r.signer ?? '') || handedHolds(r, ownerIdKeys)) : !follows.ops.has(r.subject);
    };
    const past = records.filter(gone);
    if (!past.length) return;
    const file = inState(this.stateDir, LOGS_BEFORE, `${follows.from}.json`);
    // Added to what a move cut short, or the greater of two beginnings left, wrote there before.
    let had: MemberRecord[] = [];
    try {
      const v = JSON.parse((await readIfThere(file)) ?? '{}') as { records?: MemberRecord[] };
      if (Array.isArray(v.records)) had = v.records;
    } catch {
      // Not whole: written again.
    }
    const sigs = new Set(had.map((r) => r.sig));
    await makeStateFolders(this.stateDir);
    await makeFolderIn(inState(this.stateDir, LOGS_BEFORE));
    await writePrivate(file, JSON.stringify({ workspace: ws.id, genesis: follows.from, goesOn: pin, left: Date.now(), records: [...had, ...past.filter((r) => !sigs.has(r.sig))] }));
    await this.store.writeRecords(records.filter((r) => !gone(r)));
    this.unapplied = true;
  }

  /**
   * The workspace's policy, its order's checkpoints, links and secrets let go of here (moveTo, leaveFor): who signs with
   * which key (signs, vouches, key events) stays on record.
   */
  private async letGoOfPolicy(): Promise<void> {
    const LET_GO: RecordKind[] = ['policy', 'ack', 'link', 'revoke-link', 'checkpoint'];
    await this.serial(async () => {
      if (this.unapplied) await this.reconcileNow();
      await this.store.writeRecords((await this.records()).filter((r) => !LET_GO.includes(r.kind)));
      await this.settings.forgetRevokedLinks();
      await this.settings.setPin(null);
      await this.forgetChain();
      await rm(this.inviting.linksFile, { force: true });
      await rm(inState(this.stateDir, 'beginnings.json'), { force: true });
      // The logs of before kept beside (goOnUnder) go with the workspace they were of (the owner, 24 December).
      await rm(inState(this.stateDir, LOGS_BEFORE), { recursive: true, force: true });
      await rm(inState(this.stateDir, LOG_FROM_BEFORE), { force: true });
      await rm(inState(this.stateDir, MET_SINCE), { force: true });
    });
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
    // In the one order the records themselves say (0903, recordOrder): the chain of checkpoints, then what is not placed yet.
    // The same records as last asked (the store's counts, 0831 R3): as worked out then, at no cost.
    const asked = `${ws?.id ?? ''}\0${pin ?? ''}\0${this.listKey(records)}`;
    if (this.policyMemo?.asked === asked) return this.policyMemo.policy;
    const key = hashing('sha256').update(`${ws?.id ?? ''}\0${pin ?? ''}\0`).update(records.filter((r) => POLICY_KINDS.has(r.kind)).map((r) => r.sig).join('\n')).digest('hex');
    if (this.policyMemo?.key === key) {
      this.policyMemo = { ...this.policyMemo, asked };
      return this.policyMemo.policy;
    }
    const policy = Promise.resolve().then(async () => {
      const read = this.orderOf(records, ws?.id ?? '', pin);
      return policyRead(read, ws?.id ?? '', pin);
    });
    this.policyMemo = { key, asked, policy };
    // Kept as read, and said where the same records read differently before (an update: reading.ts); never in its way.
    void policy.then((p) => this.readings.note(key, p, undefined, (id) => records.find((r) => r.kind === 'policy' && r.subject === id)?.op?.t)).then((r) => {
      if (r) this.log?.(`peers: the same records read differently since ${r.from ?? 'the last run'} (now ${r.to ?? 'not a release'}): ${r.joined.length} in, ${r.left.length} out, ${r.roles.length} in another role; ${r.counts} operations count that did not, ${r.countsNoMore} no longer`);
    }).catch(() => undefined);
    policy.catch(() => {
      if (this.policyMemo?.policy === policy) this.policyMemo = null;
    });
    return policy;
  }

  /**
   * What was refused in the whole log, each at its place (1013: "derivable in a fixed way from the log"): as the
   * policy has it, read from the top as it always is, with where the chain places each entry. What shows the refusals
   * (Health, pathRules.ts) asks here. Worked out once for the same policy.
   */
  async refusals(): Promise<Refusals> {
    const policy = await this.policy();
    if (this.refusalsMemo?.policy === policy) return this.refusalsMemo.said;
    const [read, p] = [await this.settled(), policy];
    // Each entry's place: what the chain places, counted from 1; what is not placed yet has none (it may still move).
    const places = new Map(read.keys.map((k, i) => [k, i + 1]));
    const said: Refusals = { clashes: p.clashes, judged: p.judged, passedOver: p.passedOver, counted: p.counted, places, order: read.order };
    this.refusalsMemo = { policy, said };
    return said;
  }

  private refusalsMemo: { policy: Policy; said: Refusals } | null = null;

  /**
   * The policy last worked out: by the operations it was worked out from (`key`), and by what was asked (`asked`: the
   * records by the store's counts), so that a change that changes none of its operations (an acknowledgement, a name)
   * keeps it, while the same records asked again cost no hash of them.
   */
  private policyMemo: { key: string; asked: string; policy: Promise<Policy> } | null = null;

  /** The checkpoints whose state this device has worked out and found as they say (policyOrder.ts, judgeFor): not worked out again at each reading, while it runs. */
  private readonly agreed = new Set<string>();

  private orderOf(records: MemberRecord[], workspace: string, pin: string | null): SettledRecords {
    const key = `${workspace}\0${pin ?? ''}\0${this.listKey(records)}`;
    if (this.orderMemo?.key === key) return this.orderMemo.value;
    const value = recordOrder(records, workspace, pin, this.agreed);
    this.orderMemo = { key, value };
    return value;
  }

  private orderMemo: { key: string; value: SettledRecords } | null = null;

  /** The same records last read differently here, while it is said (reading.ts): for Health. */
  async reread(): Promise<Reread | null> {
    return this.readings.reread();
  }

  /** How far the policy's order has settled here (0903): the chain read, what it places, and what waits to be placed. */
  async settled(): Promise<SettledRecords> {
    const ws = await this.workspace();
    const records = await this.records();
    const read = this.orderOf(records, ws?.id ?? '', await this.pin());
    return read;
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
  private async managers(list?: MemberRecord[]): Promise<{ managers: Set<string> | null; persons: Map<string, string>; once: Map<string, string>; adminDevices: Set<string>; assigners: Set<string>; owners: Set<string>; linkMakers: Set<string>; ownerKeys: Set<string>; ownerIdKeys: Set<string> }> {
    const records = list ?? (await this.records());
    const policy = await this.policy(records);
    const w = (await this.who(records));
    const self = (await this.deviceKey()).publicKey.toString('hex');
    const persons = new Map<string, string>();
    const managers = new Set<string>();
    const assigners = new Set<string>();
    const linkMakers = new Set<string>();
    const groups = [...policy.groups.keys()];
    for (const d of [self, ...(await this.membersOfRecord()).map((m) => m.key)]) {
      const id = w.personOf.get(w.signsWith.get(d) ?? '')?.key ?? null;
      if (id) persons.set(d, id);
      if (policy.isAdmin(id)) managers.add(d);
      if (policy.mayAssignAdmins(id)) assigners.add(d);
      // Who may make an invite link (inviting.ts, createLink): an admin of the workspace, or of a group (0974).
      if (groups.some((g) => policy.isAdmin(id, g))) linkMakers.add(d);
    }
    // Whose each device's key is or was (records.ts, judge: a revocation it passes on).
    const once = new Map<string, string>();
    for (const [d, key] of w.signsWith) {
      const id = personOfKey(w, key);
      if (id) once.set(d, id);
    }
    // Who could own the workspace at all (0974): only a device of theirs writes a checkpoint that is taken.
    const ws = await this.workspace();
    const owners = possibleOwners(records, ws?.id ?? '', (await this.pin()) ?? pinIn(records, ws?.id ?? ''), (key, person) => personOfKey(w, key) === person);
    // The keys that are or were theirs: whose beginning of the log beside the pinned one is held (records.ts, genesisHeld).
    const ownerKeys = new Set([...[...w.personOf].filter(([, p]) => owners.has(p.key)).map(([key]) => key), ...[...w.cut].filter(([, c]) => !!c.person && owners.has(c.person)).map(([key]) => key)]);
    // The keys their identities have or had: what a handover's word is signed with (records.ts, handedHolds).
    const ids = this.identities(records);
    // Of whoever owned it under each beginning of this device's line too: a beginning handed on from one of those is
    // signed by its owner then, not by who owns the workspace here now (two handed on from one are two copies, each
    // to hold and say the other).
    const gen = new Map(records.filter((r) => r.kind === 'policy' && r.workspace === ws?.id && r.op?.t === 'genesis').map((r) => [r.subject, policyEntry(r).op]));
    const gave = new Set(owners);
    for (let g = (await this.pin()) ?? undefined, seen = new Set<string>(); g && !seen.has(g);) {
      seen.add(g);
      const op = gen.get(g);
      if (op?.t !== 'genesis' || !('state' in op)) break;
      if (op.state.owner) gave.add(op.state.owner);
      g = op.state.after;
    }
    const ownerIdKeys = new Set([...gave].flatMap((o) => [...(ids.get(o)?.events ?? []), ...(ids.get(o)?.contested ?? [])].map((e) => e.key)));
    return { managers: policy.founded ? managers : null, persons, once, adminDevices: new Set(managers), assigners, owners, linkMakers, ownerKeys, ownerIdKeys, ...this.sealable(records, w) };
  }

  /** What may be sealed here, and by whom not (records.ts, Standing.sealedFor and servers). */
  private sealable(records: MemberRecord[], w: Who): Pick<Standing, 'sealedFor' | 'servers'> {
    const named = new Map<string, Set<string>>();
    const to = new Map<string, [string, string][]>();
    const put = (person: string, subject: string, xwing: string) => to.set(person, [...(to.get(person) ?? []), [subject, xwing]]);
    for (const r of records) {
      if (r.kind === 'person-key') named.set(r.subject, (named.get(r.subject) ?? new Set()).add(r.xwing!));
      if (r.kind === 'backup-xwing' && r.xwing) put(r.subject, r.subject, r.xwing);
    }
    for (const [key, p] of w.personOf) if (w.xwings.has(key) && !sealedByOwn(w, key)) put(p.key, key, w.xwings.get(key)!);
    const sealedFor = new Set<string>();
    for (const [person, xwings] of named) for (const x of xwings) for (const [subject, toXwing] of to.get(person) ?? []) sealedFor.add(sealedSlot({ kind: 'person-key-for', person, subject, of: personKeyFor(x, toXwing) }));
    const lockboxes = [...new Set([...[...named.values()].flatMap((s) => [...s]), ...w.xwings.values()])].map(lockboxFor);
    for (const r of records) if (r.secret) for (const l of lockboxes) sealedFor.add(sealedSlot({ kind: 'secret-for', subject: l, of: r.secret.hash }));
    return { sealedFor, servers: new Set([...w.signsWith].filter(([, key]) => sealedByOwn(w, key)).map(([d]) => d)) };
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
    if (!policy.founded) return !policy.awaits;
    return policy.isAdmin(await this.personIdOf(device), group);
  }

  /** Make a policy operation, signed with this person's signing key, after all this device knows of (policyMaking.ts). */
  makePolicy(op: PolicyOp, key: KeyPair): Promise<string> {
    return this.making.makePolicy(op, key);
  }

  /** The maker an operation signed with `key` names (0918: policyMaking.ts); undefined where none. */
  makerFor(key: string): Promise<Maker | undefined> {
    return this.making.makerFor(key);
  }

  /** Say what one of a person's keys is among their devices (0550: keyRecords.ts); whether it was said. */
  nameKey(person: string, personKey: string, key: string, name: string, server: string | null, naming: KeyNaming): Promise<boolean> {
    return this.keyRecords.nameKey(person, personKey, key, name, server, naming);
  }

  /** A change to the policy that only an admin may make: refused here first if this person may not, and checked after (policyMaking.ts). */
  adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'perm' }>, key: KeyPair): Promise<void> {
    return this.making.adminOp(op, key);
  }

  /**
   * The owner's role handed on, by the owner's identity's own act (0979: policyMaking.ts, handedWord), as the
   * beginning that carries its word (1050, 1052): on the device that confirms the changes, with all it holds
   * confirmed, in one record. No operation is made for it, and nothing waits to be placed.
   */
  async handOver(who: string, key: KeyPair, give: HandoverGiver | { link: string; word: HandoverWord & { n: number; signer: string } }): Promise<void> {
    const read = await this.settled();
    if (read.writer !== key.publicKey.toString('hex') || read.open) throw new Error(NOT_THE_WRITER);
    if (read.waitingFor || read.settles) throw new Error(NOT_ALL_PLACED);
    await this.beginInPlace(key, await this.making.handedWord(who, key, give));
  }

  /** Make again, on purpose, an operation that lost a clash (0078: policyMaking.ts). */
  redo(op: string, key: KeyPair, cutoffFor: CutoffFor | string[]): Promise<void> {
    return this.making.redo(op, key, cutoffFor);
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
    const latest = latestBy('ack', self, records);
    if ((latest?.policyHeads ?? []).join() === policy.heads.join()) return false;
    // Numbered as a binding is (1013): the higher is this device's latest, whatever its clock said.
    await this.decide('ack', hashing('sha256').update(`kuraa-ack\0${policy.heads.join(',')}`).digest('hex'), { policyHeads: policy.heads, n: statementNumber(latest?.n) });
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

  /** Whether the owner reads everything, as the sealed workspace's rule (0073, step 5): PolicyMaking.ownerReads. */
  ownerReads(on: boolean, key: KeyPair): Promise<void> {
    return this.making.ownerReads(on, key);
  }

  /** Private files sealed (0938): PolicyMaking.privateSealed. */
  privateSealed(on: boolean, key: KeyPair): Promise<void> {
    return this.making.privateSealed(on, key);
  }

  /** Say no, as a space's reader, to whom its audience proposes (0073, step 5): PolicyMaking.decline. */
  decline(space: string, key: KeyPair): Promise<void> {
    return this.making.decline(space, key);
  }

  /** Agree, as a space's reader, to whom its audience now names (0073, step 2b): PolicyMaking.agree. */
  async agree(space: string, key: KeyPair): Promise<void> {
    await this.making.agree(space, key);
    // And to whom a beginning named there, withheld from here until this person's word (withheld).
    await this.letRead(space);
  }

  /** Write the policy down for a workspace just made (`fresh`): its genesis, pinned (policyMaking.ts). */
  ensureGenesis(person: string, key: KeyPair, fresh: boolean, o: { unsealed?: boolean; sealedRefs?: boolean } = {}): Promise<void> {
    return this.making.ensureGenesis(person, key, fresh, o);
  }

  /** Drop one of a person's signing keys here (0072: policyMaking.ts). */
  dropKey(target: string, cutoff: Cutoff | string[], key: KeyPair): Promise<void> {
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
    const mine = list.filter((r) => r.workspace === ws.id);
    await this.remoteSet.syncRemotesNow();
    const revoked = new Set(await this.revokedLinks());
    for (const r of mine) if (r.kind === 'revoke-link' && !revoked.has(r.subject)) {
      await this.settings.revokeLink(r.subject);
      revoked.add(r.subject);
    }
    await this.secret.applySecret();
    this.unapplied = false;
  }

  /** This device's clock (ms), for judging records dated ahead: a test's to set. */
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
    if (r.kind === 'revoke-link' && !(await this.revokedLinks()).includes(r.subject)) await this.settings.revokeLink(r.subject);
    // A removal, which carries the secret (0916), a checkpoint, which orders them, or who is out, and so whose counts (0136);
    // `secretLater`: once for all the records being taken.
    if (!o.secretLater && (r.kind === 'checkpoint' || r.kind === 'secret-for' || CHANGES_WHO.has(r.kind))) await this.secret.applySecret();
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
    // An acknowledgement, a link or its revocation says the genesis it is made under (1020; records.ts, underBegun).
    const under = kind === 'ack' || kind === 'link' || kind === 'revoke-link' ? await this.pin() : null;
    if (under) extra = { ...extra, under };
    if (latest && sameSaying(latest, { kind, workspace: ws.id, subject, ...extra }) && last(ours.filter((r) => r.subject === subject)) === latest) return latest;
    const since = Date.now() - WITHIN_MS;
    this.writes.check(kind, mine.filter((r) => r.at >= since).length, 'peers');
    const r = signRecord({ kind, workspace: ws.id, subject, ...extra }, key);
    await this.store.keepRecord(r);
    await this.applyOrLater(r, { rethrow: true });
    await this.syncRemotesOrLater();
    return r;
  }

  /** Kinds of record this device made too many of lately, held back (0745): what Settings says. */
  readonly writes = new HeldWrites((m) => this.log?.(m));

  /** Where what this device holds back is said: the node's log, once it is started. */
  log: ((message: string) => void) | null = null;

  /** Records from another device, each taken as records.ts (judge) says, until no more can be; those taken (intake.ts). */
  async takeRecords(list: unknown[]): Promise<MemberRecord[]> {
    const taken = await this.intake.takeRecords(list);
    await this.noteWrittenBefore(list.filter((r): r is MemberRecord => !!r && typeof r === "object" && typeof (r as MemberRecord).kind === "string")).catch(() => undefined);
    // A genesis that goes on from this one, the writer's (1020): followed. Tried after every batch, as what one held
    // waited for may have come (the chain that says who the writer is, a record its checkpoint places).
    if (taken.length) await this.goOnIfBegun();
    return taken;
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
  createLink(hours: number | null, once: boolean, hints: LinkHints = { relays: [], tcp: [] }, grant?: { key: KeyPair; group?: string; role?: JoinRole; place?: string; owner?: string; give?: HandoverGiver }): Promise<string> {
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
  joinPolicy(l: InviteLink, key: KeyPair, letIn?: LetIn): Promise<void> {
    return this.inviting.joinPolicy(l, key, letIn);
  }

  /** Revoke a link, on record, and unlink it in the policy with this person's key (inviting.ts, revokeLink). */
  revokeLink(id: string, key?: SigningKey): Promise<void> {
    return this.inviting.revokeLink(id, key);
  }

  /** Unlink in the policy what no longer lets anyone in but its join could still count by (inviting.ts, unlinkStale). */
  unlinkStale(key: KeyPair): Promise<void> {
    return this.inviting.unlinkStale(key);
  }

  /** This device's word that it let the holder of `signer` in by a link, for their join to carry (inviting.ts, letInWord). */
  letInWord(link: string, signer: string, key: KeyPair): Promise<LetIn | null> {
    return this.inviting.letInWord(link, signer, key);
  }

  /** Whether a link for one person, used, was used by the holder of `signer`, who may be let in by it again (inviting.ts, usedBy). */
  usedBy(link: string, signer: string): Promise<boolean> {
    return this.inviting.usedBy(link, signer);
  }

  /** Links that no longer let anyone in: revoked, or used (for one person). */
  revokedLinks(): Promise<string[]> {
    return this.settings.revokedLinks();
  }

  /** What shuts links, as this device knows (inviting.ts, linkState). */
  linksShut(): Promise<LinksShut> {
    return this.inviting.linksShut();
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

/** What a record says, apart from who signed it, when, and its signature: canonical JSON, keys sorted, nothing undefined. */
function saying(r: Record<string, unknown>): string {
  const skip = new Set(['v', 'by', 'at', 'sig']);
  const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)])) : v);
  return JSON.stringify(canon(Object.fromEntries(Object.entries(r).filter(([k]) => !skip.has(k)))));
}

/** Whether a record made now would say just what `r` says (0745). */
const sameSaying = (r: MemberRecord, now: Record<string, unknown>): boolean => saying(r as unknown as Record<string, unknown>) === saying(now);
