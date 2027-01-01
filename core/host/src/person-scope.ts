// Who acts for the person across their workspaces (0613 2G): what your identity's routes do beyond one workspace, when
// your identity changes, a device of yours is removed or named, you sign in again or recover, your settings' store is
// handed on. A hub's acts in every workspace it holds and your settings' store (Hub's PersonScope, given each host it
// opens as HostOptions.person); a host on its own acts in its own workspace alone (hostScope). Your identity's routes
// are given one, on a workspace's host or on the hub with none open (PersonHere), never a host made up for them.
import type { PortOptions } from './host-ports.js';
import type { HostFeatures } from './features.js';
import type { BackupKeys, BoxPair, KeyEvent, KeyNaming, KeysKnown, MemberRecord, PersonKeys, YouSource } from './peers/index.js';
import { Pairings } from './pairings.js';

export interface PersonScope {
  /** Pairing words standing for this person (0171, 0473 W4): offers made, and devices' requests waiting for their answer. */
  readonly pairings: Pairings;
  /** Your identity changed (made, imported, a key revoked): said by every workspace that syncs now. */
  personChanged(): Promise<void>;
  /**
   * Where your recovery key is, as just read with who you are (null: no identity here): a hub keeps "only on this
   * device" in its list of notifications while it is so (1113 §5).
   */
  recoverySeen?(state: 'here' | 'saved' | 'missing' | null): void;
  /** The signing keys the workspaces know to be this identity's. */
  knownKeys(id: string): Promise<string[]>;
  /** What the workspaces know of this identity's keys (0433: your devices, by name, in Account), together. */
  keysSeen(id: string): Promise<KeysKnown>;
  /**
   * Whether a workspace here says this device is out only because its own person revoked the key it signs with (0433:
   * removed from another device of yours), and may come back by signing in again: as the workspace's People says it.
   */
  removedHere(): Promise<boolean>;
  /** Your devices a recovery took back knowingly, on this device or another of yours (1156: your settings' `keptKeys`), by key. */
  keptKeys?(): Promise<string[]>;
  /** Every event of this identity's log the workspaces have, changes beside each other too (0702, principle 4). */
  identityLog(id: string): Promise<KeyEvent[]>;
  /** The keys this identity's keys vouched for in the workspaces, with the key that vouched and when (0702, H3). */
  vouchesOf(id: string): Promise<{ key: string; by: string; at: number }[]>;
  /** What one of a person's keys is among their devices (0550: Identity.nameKey), signed by `naming` (0713), said in each workspace: how many said it. */
  nameKey(person: string, personKey: string, key: string, name: string, server: string | null, naming: KeyNaming): Promise<number>;
  /** Your identity recovered here (0454): each server of yours told its log now (YourServers.tellAll). */
  recovered(): Promise<void>;
  /** A key revoked as lost or stolen, as a workspace's record says (0454): said in each workspace (Peers.lostHere). */
  lostKey(r: MemberRecord): Promise<void>;
  /** Every workspace's syncing started again, as this device now signs (0433: signed in again, Host.comeBack). */
  comeBack(): Promise<void>;
  /** What is sealed for you opened with your backup key after a recovery (0806, 1041: PeerNode.reopenWith): in how many workspaces. */
  spacesReopened(backups: BoxPair[]): Promise<number>;
  /** Your backup key's halves held after a recovery here (Recovering.backupsHeld). None on a host on its own, which keeps no settings of yours. */
  backupsHeld?(backups: BackupKeys[]): void;
  /**
   * This copy goes on in the fork `to` of the workspace `from` (1069), both by their own ids, on the device `device`: what your
   * settings keep by the workspace kept for the fork too. None on a host on its own, which keeps no settings.
   */
  movedTo?(from: string, to: string, device: string): Promise<void>;
  /** Your settings' workspace as a device of it here knows it (0205), for a device signing in to be given; null where none is kept. */
  youSource(): Promise<unknown>;
  /** Your settings' workspace taken from another computer of yours, given with your identity as this device signs in. */
  youJoin(source: YouSource): Promise<void>;
  /** What this device is handed with its vouch (`source`, for `person`) kept on the disk before it answers (1040): taken at the next start if not before. */
  youHanded(source: YouSource, person: string): Promise<void>;
  /** That note taken back: the answer it came with was not kept. */
  youUnhanded(): Promise<void>;
  /** What this device is called (its hub's name for it), for a request to be vouched for (0454). */
  deviceName(): Promise<string>;
  /**
   * The lost identity whose place this one took on this device (0752: succession.ts), what was carried over from it,
   * and its workspaces here with its place in each; null where it took none. None on a host on its own.
   */
  succeeds?(): Promise<import('./succession.js').SucceedsInfo | null>;
  /**
   * The server keeping your identity kept among your servers, where it keeps your workspaces too, and handed those you
   * own (0697), in the background. None on a host on its own, which keeps no servers of yours.
   */
  accountServer?(): void;
  /**
   * A server made one of your devices by its address (0702) kept among your servers, as one (0073, step 4b): for each
   * computer of yours to ask it to open while you are away. None on a host on its own.
   */
  keepServerDevice?(line: { name: string; key: string; at: string }): Promise<void>;
  /**
   * Your server device on the server whose key this is opened by this device, for a while (0073, step 4b): for work that
   * waits for it. None on a host on its own.
   */
  openServerDevice?(serverKey: string): Promise<{ until: number }>;
  /**
   * The server keeping your identity, by name, where it gives you this workspace (its own id) to keep (0698): not left
   * from your app while it keeps your identity. Null where none does.
   */
  keptBy?(workspace: string): Promise<string | null>;
  /**
   * Relays that keep their key, as this person's workspaces here name them in invite links (0850: their servers', and
   * those named in settings), for pairing words that go through no workspace (0867): your own devices', your servers'.
   */
  keptRelays?(): Promise<string[]>;
}

/** What a host on its own is, to act for its person in its own workspace alone. */
interface OneHost {
  readonly peers: {
    readonly node: {
      signingKey(): Promise<unknown>;
      linkHints(): Promise<{ relays: string[] }>;
      readonly identity: {
        people(): Promise<{ key: string; keys: string[] }[]>;
        nameKey(person: string, personKey: string, key: string, name: string, server: string | null, naming: KeyNaming): Promise<boolean>;
        identityEvents(id: string): Promise<KeyEvent[]>;
        vouchesOf(id: string): Promise<{ key: string; by: string; at: number }[]>;
      };
      reopenWith(backups: BoxPair[]): Promise<number>;
    };
    keysOf(person: string): Promise<KeysKnown>;
    mayComeBack(): Promise<boolean>;
    lostHere(r: MemberRecord): Promise<boolean>;
  } | null;
  comeBack(): Promise<void>;
}

/** A host on its own (no hub): in its own workspace alone, and nothing of your settings' store, which a hub keeps. */
export function hostScope(host: OneHost): PersonScope {
  return {
    pairings: new Pairings(),
    personChanged: async () => void (await host.peers?.node.signingKey()),
    knownKeys: async (id) => (host.peers ? (await host.peers.node.identity.people()).find((x) => x.key === id)?.keys ?? [] : []),
    keptRelays: async () => (host.peers ? (await host.peers.node.linkHints().catch(() => ({ relays: [] }))).relays : []),
    keysSeen: async (id) => (host.peers ? host.peers.keysOf(id) : { keys: [], cut: [] }),
    removedHere: async () => !!(await host.peers?.mayComeBack()),
    identityLog: async (id) => (host.peers ? host.peers.node.identity.identityEvents(id) : []),
    vouchesOf: async (id) => (host.peers ? host.peers.node.identity.vouchesOf(id) : []),
    nameKey: async (...a) => Number(!!(await host.peers?.node.identity.nameKey(...a))),
    recovered: async () => undefined,
    lostKey: async (r) => void (await host.peers?.lostHere(r)),
    comeBack: () => host.comeBack(),
    spacesReopened: async (backups) => (host.peers ? host.peers.node.reopenWith(backups) : 0),
    youSource: async () => null,
    youJoin: async () => undefined,
    youHanded: async () => undefined,
    youUnhanded: async () => undefined,
    deviceName: async () => 'A device',
  };
}

/**
 * What your identity's routes are given (http.ts: `/api/person…`, `/api/pair…`): a workspace's host, or the hub with no
 * workspace open (personRequest). Whose identity it is and how it is managed, who acts across the workspaces, the
 * components here (for the credentials they declare), and the log.
 */
export interface PersonHere {
  readonly options: Pick<PortOptions, 'managePerson' | 'peers' | 'invites' | 'opaque' | 'deviceBackups' | 'deviceCredentials'>;
  /** Whose identity it is: their keys (PersonKeys, 0719). */
  readonly keys: PersonKeys;
  readonly person: PersonScope;
  /** The components loaded here; none on the hub with no workspace open. */
  readonly features?: HostFeatures;
  log(message: string): void;
}
