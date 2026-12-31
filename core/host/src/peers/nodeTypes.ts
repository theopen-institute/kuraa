// What a workspace's node (node.ts) is given and tells, as types alone (0792 R6): its options (NodeOptions), those a
// joining node takes on as it goes on as the workspace's device (MemberOptions), and the events it tells (NodeEvents).
// A leaf, so that the node's parts (hearing.ts, inbox.ts and the others) name them without importing node.ts, which
// imports them.
import type { Duplex } from 'node:stream';
import type { Repository } from '../repository.js';
import type { DeviceFor } from './personKeys.js';
import type { WakeAddress } from './wake.js';
import type { MemberRecord } from './records.js';
import type { ControlMessage, DataFrame, PeerLink, RefusalCode } from './link.js';
import type { PastVersionsFacts, PastVersionsSetting } from './letGo.js';
import type { JoinReport } from './joinReport.js';

export interface NodeOptions extends DeviceFor {
  /** The repository's working tree. */
  dir: string;
  git: Repository;
  /** .git/kuraa */
  stateDir: string;
  /** DHT bootstrap nodes: a private network, or tests. Default: Hyperswarm's public ones. */
  bootstrap?: unknown[];
  /** The most one fetch from a device may bring, in bytes. Default 2 GiB. */
  maxFetchBytes?: number;
  /** How many connections the swarm keeps (Hyperswarm's maxPeers; 64 by default): more for a server (0112). */
  maxPeers?: number;
  /** What this device is called, as its person named it (0332): taken as the node starts, where it differs. */
  deviceName?: string;
  /** The branch a joining device should start on. */
  branch(): Promise<string>;
  log(m: string): void;
  /** The host's turn for changing the repository (its commits, the work it brings in), where it has one (0804). */
  serial?<T>(fn: () => Promise<T>): Promise<T>;
  /** Joining: the invite link to present to the workspace's devices. */
  ticket?: string;
  /** Joining: any device the link's maker vouches for lets this one in. */
  joining?: boolean;
  /** Joining: each way tried to reach a device, and how it ended, kept for the join's report (joinReport.ts, 0996). */
  report?: JoinReport;
  /**
   * Copying a workspace of yours from another device (copyFromDevice, 0376): no base opened or made (0504) until it
   * goes on as its host's (becomeMember), by when it holds the workspace's records, the `base` record among them. An
   * owner's device copying one otherwise made a base of its own before that record came.
   */
  copying?: boolean;
  /**
   * Joining by a link that does not carry the workspace's secret (0050): the
   * workspace, the topic to look its members up by, and the devices to dial
   * (the link's maker, and those it came in through). The secret comes with the
   * welcome.
   */
  joinAs?: { id: string; forkedFrom: string | null; topic: string; dial: string[]; /** `key@host:port`: servers taking TCP connections (the link's hints). */ tcp?: string[] };
  /** How this device merges, told to the others (merging.ts, mergeSignature). */
  merges?: string;
  /** A copy still waiting for its history (0846): what its fetches bring counted meanwhile (copyProgress.ts, 0927). */
  awaitingHistory?(): boolean;
  /**
   * Whether it edits live with others (Peers given rooms): false, its hello says room protocol 0, so that no device
   * sends it a room's changes (the notes host's, 0601). Not said: it does.
   */
  rooms?: boolean;
  /**
   * Spaces between readers' devices by their sealed packs alone (0073 step 3b): plain git fetches a device's branches,
   * not its spaces. Tried by the tests while plain git still carries them too; the way once carriers keep the packs.
   */
  spacesSealedOnly?: boolean;
  /**
   * The workspace's branches by the everyone-space's sealed packs alone (0757), as `spacesSealedOnly` has spaces: plain
   * git fetches none. A test's, to see a copy take its history from the packs a server carries.
   */
  branchesSealedOnly?: boolean;
  /**
   * A workspace made here founded unsealed: its owner's choice where it was made (0914: the hub's entry says so, and its start, `sealed: false`), or a test's,
   * trying what an unsealed workspace still does until the unsealed way goes (0073, *Decided* 15). Your settings' store
   * is sealed too since 0830.
   */
  unsealed?: boolean;
  /**
   * A workspace made here founded with its sealed work carried on refs of its own, not in pack logs (0868, *Tried
   * first*): the person's choice where a workspace is made, experimental. Read only as it is founded.
   */
  sealedRefs?: boolean;
  /**
   * What this device seals written to pack logs (0073), as before 0868's step 7, not to its chains; nor any chain said,
   * served or read. A test's, of the logs older devices left, which are read and carried until they are taken out.
   */
  packLogs?: boolean;
  /**
   * Whether this device keeps the current content alone, not the full history: it lets go of past versions of large
   * files (0756), and still carries for others in a sealed workspace, whole (0829). Default: as the device's setting
   * says (Settings › Host, `pastVersions`; unset, the full history, on every device: 0756).
   */
  currentContent?: boolean;
  /**
   * The device's facts of past versions (device.ts, 0831 R7): how whole copies last answered for what it let go of, and
   * what could not come back, noted here for the workspace's Health (its host's device's). Default: noted nowhere.
   */
  pastVersionsFacts?: PastVersionsFacts;
  /**
   * The device's setting for past versions (Settings › Host, 0756), as its hub keeps it for its person: followed where
   * `currentContent` does not say. Default: kept (the full history), as unset.
   */
  pastVersions?: PastVersionsSetting;
  /** Whether it keeps components' device data (Peers given data): false, it reads and announces none (0601). Not said: it does. */
  data?: boolean;
  /** How long a device is dialled for, when there is reason to (dial), in ms. Default a minute. */
  dialMs?: number;
  /** When to look the workspace up again while a member is missing, in ms after it went (lookAgain). */
  lookupsMs?: number[];
  /** Whether the device saves its battery (0389): looked up again less often (SAVING_BATTERY), unless `lookupsMs` says. */
  savingBattery?: () => boolean;
  /** Where this device can be woken (0400) as these peers start: said again by `sayWake` as it changes. */
  wake?: () => WakeAddress | null;
  /** Relays run by someone (relay.ts, `kuraa relay`), by key: gone through when no member offers one. */
  relays?: string[];
  /** Offer the workspace's other members a relay (relay.ts) when this network allows. Default: yes. */
  offerRelay?: boolean;
  /** Find devices on the local network too (lan.ts). Default: yes. */
  lan?: boolean;
  /**
   * A server's: take connections over TCP on this port (tcp.ts), for devices on
   * networks that block the DHT's UDP. With `publicAddress`, said to the members.
   */
  peerPort?: number;
  /** Where others reach this device over TCP (`host:port`, or `host`, with peerPort): told to the members, and put in invite links. */
  publicAddress?: string;
  /** Run this computer's DHT node on this port (dht.ts): with publicAddress, the members can start from it (a server). */
  dhtPort?: number;
  /**
   * Dial this computer's own addresses (its loopback, or an address of one of its interfaces) where another device's
   * word names them: a member's TCP address, a server's DHT node (connections.ts, mayDialHint; 0977). Refused
   * otherwise, so that no member can have this device reach what listens here. Tests, and a server and a device on one
   * computer, set it.
   */
  dialThisComputer?: boolean;
  /**
   * Where the device's one key is kept (1040: storedKeys.ts, takeDeviceKey), taken as this workspace's where its
   * repository has no device key yet. None: a key of the workspace's own, made as it is first asked for.
   */
  deviceKeyFrom?: string;
  /** Told as this device reads itself as out of the workspace for good (1135): for its hub to join it again as a new device. */
  deviceKeyOut?: (workspace: string) => void;
  /**
   * `key@host:port`: addresses this computer named itself for a device (a server device's copy from the server it is
   * on, 0170: copyFromDevice): dialled even where they are this computer's own (0977).
   */
  ownHints?: string[];
  /** false: never serve the public DHT (a node with a public address does after a while, by default). */
  serveDht?: boolean;
  /** A server's web side (0170: `https://<domain>`), where its pages published are (0268): said to the members. */
  webOrigin?: string;
  /** Tests: whether this device can reach a device directly (DHT, local network, TCP); default: every one. Tunnels are not direct. */
  direct?: (key: string) => boolean;
  /** How long a device another one reaches is dialled before going through that one instead (tunnels). Default 20 s. */
  tunnelAfterMs?: number;
}

/** What a node joining a workspace (join.ts) takes on when it goes on as the workspace's device for its host. */
export type MemberOptions = Pick<NodeOptions, 'git' | 'branch' | 'log' | 'merges' | 'rooms' | 'data' | 'spacesSealedOnly' | 'branchesSealedOnly' | 'unsealed' | 'sealedRefs' | 'packLogs' | 'currentContent' | 'pastVersionsFacts' | 'pastVersions' | 'awaitingHistory' | 'deviceKeyOut'> & DeviceFor;

export interface NodeEvents {
  /** A device's hello was accepted: it can be fetched from, and talked to. */
  accepted?(link: PeerLink): void;
  /** This device in again after listening as out (nodeMembership.ts, backIn): what was not sent a device meanwhile (the rooms open here) is sent now. */
  backIn?(link: PeerLink): void;
  closed?(link: PeerLink): void;
  /** A device says its branches changed. */
  refs?(link: PeerLink): void;
  /** A message about rooms. */
  room?(link: PeerLink, m: Extract<ControlMessage, { type: 'room' }>): void;
  /** Work asked of this device, its answer, or a stop (0368, work.ts). */
  work?(link: PeerLink, m: Extract<ControlMessage, { type: 'work' | 'worked' | 'work-stop' | 'work-unwanted' }>): void;
  /** A server device's ask for its person's workspaces, or its answer (0467, yoursAsk.ts). */
  yours?(link: PeerLink, m: Extract<ControlMessage, { type: 'yours' | 'yours-answer' }>): void;
  /** A device of this workspace said what it offers to do (0368), in a hello. */
  offers?(link: PeerLink): void;
  /** Work whose result is a file, asked over a stream (0368: a render). */
  workStream?(link: PeerLink, ask: Record<string, unknown>, stream: Duplex): void;
  /** A component's device data as it happens on the device (deviceData.ts, 0319). */
  data?(link: PeerLink, shelf: string, frame: DataFrame): void;
  /** The answer of the device that let this one in, when joining; `fromServer`: a server's (0099), its copy to be checked. */
  welcome?(link: PeerLink, m: Extract<ControlMessage, { type: 'welcome' }>, fromServer?: boolean): void;
  /** The members changed (a device paired or removed). */
  members?(): void;
  /** A key revoked as lost or stolen (0454), the record taken from another device. */
  lost?(r: MemberRecord): void;
  /** A device turned this one away, saying why. */
  /** Turned away by a device: why, as said here, and its code where it said one (link.ts, RefusalCode). */
  refused?(link: PeerLink, reason: string, code?: RefusalCode): void;
  /** Joining, this device is out of the workspace even with its own join counted: why (0099). */
  out?(why: string): void;
  /** A device does not hold these policy operations, asked for as its commits name them (gate.ts). */
  unheld?(link: PeerLink, ids: string[]): void;
  /** A device connected already says it takes connections elsewhere now (1088: your settings' list says where a server does). */
  reached?(link: PeerLink): void;
  /** What is only shown of a device changed (0622): a server's health, or which devices one reaches (0121). */
  shown?(link: PeerLink): void;
  /** A pack from a device's sealed pack log was taken in, moving its refs of a space (0073 step 3b). */
  sealed?(by: string, space: string): void;
  /** This device is a server of a sealed workspace: it reads no space, and lets go of those it held (0073, step 4). */
  carrying?(): void;
  /** A server of a workspace not sealed whose spaces are sealed on their own (0938): those it held let go of. */
  carryingSome?(): void;
  /** A log this server carries grew (0832): the plain history it keeps until its members' sealed packs hold it may be held now. */
  carriedGrew?(): void;
  /** Blocks of a log this server carries came (0849): sealed work taken in, as a fetch's is brought in. */
  carriedTaken?(): void;
}
