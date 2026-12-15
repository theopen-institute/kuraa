// This device among the workspace's devices: finding them (Hyperswarm, by the
// workspace's topic), checking who they are, pairing new ones by invite link,
// sharing who the members are, and letting paired devices fetch from it.
//
// Who is let in: a device in the workspace (0072: one whose person the policy
// has in it, its key vouched for by them and neither dropped nor revoked), and,
// for as long as it is connected, a device that presents an invite link a
// member made (any member checks it). It is in for good once its person's join,
// with an admin's grant, is in the policy. A device joining is let in only by
// the link's maker, or by a device the records it is sent show to be in, under
// the genesis the link names. See docs/decisions/0028-peers.md and 0072.
import type { Capability } from './policy.js';
import { SPACES } from './base/spaceRefs.js';
import { isHidden } from './packs.js';
import type { Person } from './person.js';
import type { SecretPair } from './base/keys.js';
import type { Duplex } from 'node:stream';
import type { SwarmConnection } from 'hyperswarm';
import type { Ref } from '../repository.js';
import { Identity } from './identity.js';
import type { WorkspaceIdentity } from './config.js';
import { addressGroup } from './tcp.js';
import { branchTips } from './tips.js';
import { GitTransfer } from './transfer.js';
import type { Offer } from './offers.js';
import type { WakeAddress } from './wake.js';
import type { Settling } from './baseKeeper.js';
import { Gossip } from './gossip.js';
import { Hellos } from './hellos.js';
import type { Via } from './connections.js';
import { BEFORE_LET_IN, JOINING_BEFORE_LET_IN, LinkBudget, PeerLink, type ControlMessage } from './link.js';
import { dataRefs } from './data.js';
import { Away } from './away.js';
import { ServerWord } from './serverWord.js';
import { Saying } from './saying.js';
import { Welcomes } from './welcomes.js';
import { Hearing } from './hearing.js';
import { Inbox } from './inbox.js';
import { SpaceKeyring } from './spaceKeyring.js';
import { SealedPacks } from './sealedPacks.js';
import { boxKeys, xwingKeys } from '../boxKey.js';
import { xwingPublicOf } from '../signerCore.js';
import { decodeLink } from './invite.js';
import { stepTimer, type StepTimer } from '../slowSteps.js';
import { letGoListFor, onPastVersionsChanged, pastVersionsFetched, PastVersionsKeeping, setVersionSource } from './letGo.js';
import type { SigningKey } from '../signer.js';
import { NodeTransport } from './nodeTransport.js';
import { NodeMembership } from './nodeMembership.js';
import type { MemberOptions, NodeEvents, NodeOptions } from './nodeTypes.js';
export type { MemberOptions, NodeEvents, NodeOptions } from './nodeTypes.js';

/** How long a device that connected may take to be let in (its hello, an invite link) before its link is closed (0071). */
const HELLO_MS = 60_000;

/** Where a connection is from, as limits count it (tcp.ts, addressGroup); '' where it cannot be said (0121). */
function addressOf(conn: unknown): string {
  const raw = (conn as { rawStream?: { remoteHost?: string; remoteAddress?: string } }).rawStream;
  const addr = raw?.remoteHost ?? raw?.remoteAddress ?? '';
  return addr ? addressGroup(addr) : '';
}

/** On a server, whose port anyone reaches (0112): a stranger's time to be let in, and how many may wait at once. */
const SERVER_HELLO_MS = 15_000;
const MAX_UNACCEPTED = 64;

export class PeerNode {
  readonly identity: Identity;
  /** Replaced when a joining node goes on as the workspace's device (becomeMember). */
  events: NodeEvents;
  ws!: WorkspaceIdentity;
  key!: SecretPair;
  name = '';
  readonly links = new Map<string, PeerLink>();
  /** How this device reaches the others, and they it: the DHT, TCP and the local network, relays, tunnels, dialling, hints (nodeTransport.ts). */
  private readonly transport: NodeTransport;
  /** Who is in and what each may do: whom this device is for, access, admission, the base, the devices out or held back (nodeMembership.ts). */
  private readonly membership: NodeMembership;
  /** What this device says to another: its hello, the link it shows, what shows it is in (hellos.ts). */
  private readonly hellos: Hellos;
  /** Who is in, passed on between devices (gossip.ts). */
  private readonly gossiping: Gossip;
  /** Git between this device and the others: serving, fetching, and the room on the disk (transfer.ts). */
  private readonly transfer: GitTransfer;
  private readonly unsetVersionSource: () => void;
  /** Past versions kept as the device's setting says (0756). */
  private readonly pastVersions: PastVersionsKeeping;
  /** The setting no longer followed (close): what this device offers said again as it changes (`keep`, 0756). */
  private readonly unsetKeepSaid: () => void;
  /** Whether this device let past versions go (0771), as its list says; told as that changes (`hearLetGo`). */
  private letGoAny = false;
  private unsetLetGoSaid: (() => void) | null = null;
  /** The work this device's host offers (0368, sayOffers), to which `keep` is added where it keeps the full history. */
  private workOffers: Offer[] = [];
  /** The app going to the background and coming back, and a round in the background (away.ts). */
  private readonly away: Away;
  /** What the workspace's servers say of themselves: health, web sides, and which a release would leave behind (serverWord.ts). */
  private readonly serverWord: ServerWord;
  /** A device let in by a link welcomed, and this one welcomed as it joins (welcomes.ts). */
  private readonly welcomes: Welcomes;
  /** What all this node's links may hold at once (0807): waiting to be written to devices, and to be taken from them. */
  private readonly budget = new LinkBudget();
  private closing = false;
  /** A device's hello heard: what it says of itself kept, and whether it is let in (hearing.ts). */
  private readonly hearing: Hearing;
  /** Each message another device says, handed to what takes it (inbox.ts). */
  private readonly inbox: Inbox;
  /** Space keys (0073, step 2): made before sealing, passed among readers' devices (spaceKeyring.ts). */
  readonly spaceKeys: SpaceKeyring;
  /** Sealed pack logs between readers (0073, step 3a): sealedPacks.ts. */
  readonly sealedPacks: SealedPacks;
  /** Devices met that speak another protocol (PROTOCOL), and which: they do not sync until updated (hearing.ts). */
  get versions(): Map<string, number> {
    return this.hearing.versions;
  }
  /** The release of kuraa each member's device last said it runs (0155), as its hello said it (hearing.ts). */
  get releases(): Map<string, string> {
    return this.hearing.releases;
  }

  /** What this device says of itself in its hellos as it changes (its offers, where it can be woken), and the phones it may wake (saying.ts). */
  private readonly saying: Saying;

  /** Where this device can be woken changed (0400): said again to every device it is paired with (saying.ts, sayWake). */
  sayWake(wake: WakeAddress | null): Promise<void> {
    return this.saying.sayWake(wake);
  }

  /** What this device offers changed (0368): said again to every device it is paired with, if it differs (saying.ts, sayOffers). */
  sayOffers(offers: Offer[]): void {
    this.workOffers = offers;
    this.saying.sayOffers(this.offersNow());
  }

  /**
   * What this device offers: the work its host does for others, keeping the whole history where it does (0756), and
   * that it let past versions go where it did (0771).
   */
  private offersNow(): Offer[] {
    return [...this.workOffers, ...(this.fullHistory() ? [{ work: 'keep' } as const] : []), ...(this.letGoAny ? [{ work: 'letGo' } as const] : [])];
  }

  /**
   * The whole copies of the workspace this device knows of (0756, *Whole copies* 9), for its owner's Health: this one
   * where it keeps the full history; its servers, by their kind; and each other device in it that last said it does
   * (`keep`), with when. `devices`: how many devices the workspace has, this one too.
   */
  async wholeCopies(): Promise<{ devices: number; relying: number; known: { name: string; here: boolean; server: boolean; said: number | null }[] }> {
    const members = (await this.identity.members()).filter((m) => !this.isOut(m.key));
    const known: { name: string; here: boolean; server: boolean; said: number | null }[] = [];
    if (this.fullHistory()) known.push({ name: this.name, here: true, server: this.isServerDevice(this.myKey), said: null });
    let relying = this.letGoAny ? 1 : 0;
    for (const m of members) {
      const server = this.isServerDevice(m.key);
      const heard = this.saying.offersOf(m.key);
      const keeps = !!heard?.offers.some((o) => o.work === 'keep');
      if (server || keeps) known.push({ name: m.name, here: false, server, said: keeps ? heard!.at : null });
      if (heard?.offers.some((o) => o.work === 'letGo')) relying++;
    }
    return { devices: members.length + 1, relying, known };
  }

  /** What another device of the workspace offers to do (0368), live or as it last said (saying.ts, offersOf). */
  offersOf(key: string): { offers: Offer[]; at: number; live: boolean } | null {
    return this.saying.offersOf(key);
  }

  constructor(private readonly o: NodeOptions, events: NodeEvents = {}) {
    this.events = events;
    this.identity = new Identity(o.git, o.stateDir, o.keys.file);
    this.identity.log = (m) => this.o.log(m);
    // How this device reaches the others, and what it reaches of this node.
    this.transport = new NodeTransport({
      identity: this.identity,
      options: () => this.o,
      myKey: () => this.myKey,
      key: () => this.key,
      ws: () => this.ws,
      closing: () => this.closing,
      quitting: () => this.quitting,
      links: () => this.links,
      isServerDevice: (device) => this.isServerDevice(device),
      isOut: (key) => this.isOut(key),
      refuse: (key) => this.membership.refuse(key),
      linkUp: (conn, key) => this.linkUp(conn, key),
      helloFor: (link) => this.helloFor(link),
      membersChanged: () => this.membersChanged(),
      signingKeyNow: () => this.signingKeyNow(),
      suspended: () => this.away.suspended,
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    });
    // What this device says of itself as it changes, and what it reaches of this node.
    this.saying = new Saying({
      links: () => this.links,
      helloFor: (link) => this.helloFor(link),
      hints: () => this.transport.hints,
      saveHints: () => this.transport.hintsStore.save(),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    }, o.wake?.() ?? null);
    // Who is in and what each may do, and what it reaches of this node.
    this.membership = new NodeMembership({
      identity: this.identity,
      options: () => this.o,
      myKey: () => this.myKey,
      name: () => this.name,
      ws: () => this.ws,
      closing: () => this.closing,
      links: () => this.links,
      events: () => this.events,
      live: (key) => this.live(key),
      unban: (key) => this.unban(key),
      forget: (keys) => this.transport.forget(keys),
      weeklyKeys: () => this.transport.weeklyKeys(),
      turnAwayOlder: (links) => this.hearing.turnAwayOlder(links),
      changed: (before, taken) => this.gossiping.changed(before, taken),
      sayHealth: () => this.transfer.sayHealth(),
      refsMissed: (link) => {
        this.refsUnsaid.add(link);
        void this.refsMissed(link).catch((e: Error) => this.logUnlessClosing(e));
      },
      sayKeys: (link) => this.sayKeys(link),
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    });
    // What this device says to another, and what saying it reaches of this node.
    this.hellos = new Hellos({
      identity: this.identity,
      ws: () => this.ws,
      myKey: () => this.myKey,
      name: () => this.name,
      git: () => this.o.git,
      joining: () => !!this.o.joining,
      ticket: () => this.o.ticket,
      merges: () => this.o.merges,
      rooms: () => this.o.rooms !== false,
      dataRefs: () => this.dataRefs(),
      relays: () => this.o.relays,
      sealed: () => !!this.membership.access.policy?.sealed,
      spaceHeads: (device, listed) => this.membership.access.spaceHeads(device, listed),
      withholdsBranches: (device) => this.membership.access.withholdsBranches(device),
      hintsFrom: (device) => this.membership.access.hintsFrom(device),
      relayOffered: () => this.relayOffered,
      relayPublic: () => this.relayPublic,
      publicAddress: () => this.publicAddress,
      dhtAddress: () => this.transport.net.dhtAddress,
      heads: () => this.heads(),
      signingKeyNow: () => this.signingKeyNow(),
      turnedAway: (link) => this.hearing.turnedAway.has(link),
      offers: () => this.saying.offered,
      wake: () => this.saying.wakeAt,
    });
    // Who is in, passed on between devices, and what it reaches of this node.
    this.gossiping = new Gossip({
      closing: () => this.closing,
      myKey: () => this.myKey,
      workspace: () => this.ws.id,
      links: () => this.links,
      identity: this.identity,
      git: () => this.o.git,
      dataRefs: () => this.dataRefs(),
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
      isOut: (key) => this.isOut(key),
      joining: () => !!this.o.joining,
      joinedIn: () => this.welcomes.joinedIn,
      close: () => this.close(),
      dial: (key) => this.dial(key),
      letGo: (link) => this.membership.letGo(link),
      secretChanged: () => this.secretChanged(),
      lost: (r) => this.events.lost?.(r),
      readersChanged: () => {
        this.spaceKeys.sayAll();
        void this.spaceKeys.sealToNamed().catch((e: Error) => this.logUnlessClosing(e));
        this.sealedPacks.sayAll();
        // A reader new to a space given its lockbox now, to start at the log's latest snapshot (0073, step 3c).
        void this.sealedPacks.spacesMoved({ readersChanged: true }).catch((e: Error) => this.logUnlessClosing(e));
        // What this device let go of in a space its person reads no more, fetched back while it can be (0756).
        if (this.membership.access.policy) {
          const hidden = this.membership.access.hiddenRefs(this.myKey);
          void this.pastVersions.unread((space) => !isHidden(`${SPACES}${space}/heads/main`, hidden)).catch((e: Error) => this.logUnlessClosing(e));
        }
      },
      keyEvents: async () => {
        if (await this.membership.self.followLog()) void this.membersChanged().catch(() => undefined);
      },
      refresh: () => this.refresh(),
      retopic: () => this.retopic(),
      heads: () => this.heads(),
      helloFor: (link, same) => this.helloFor(link, same),
      members: () => this.events.members?.(),
      sameRecords: (link) => this.membership.confirmHeld(link),
    });
    // What git serving and fetching reach of this node, read as it is when they ask (becomeMember replaces options).
    this.transfer = new GitTransfer({
      git: () => this.o.git,
      dir: () => this.o.dir,
      log: (m) => this.o.log(m),
      closing: () => this.closing,
      links: () => this.links,
      myKey: () => this.myKey,
      // Nor to a device held back (0670): it fetches nothing of this one's until another shows it in still.
      isOut: (device) => this.isOut(device) || this.heldBack(device),
      can: (device, cap) => this.can(device, cap),
      hintsFrom: (device) => this.membership.access.hintsFrom(device),
      hiddenRefs: (device) => this.membership.access.hiddenRefs(device),
      webOrigin: () => this.o.webOrigin ?? null,
      linkTo: async (remote) => {
        const member = (await this.identity.remotes()).find((m) => m.name === remote);
        return member ? this.links.get(member.key) : undefined;
      },
      spacesSealedOnly: () => !!this.o.spacesSealedOnly,
      sealed: () => this.sealedPacks,
      fullHistory: () => this.fullHistory(),
      // A server is a whole copy where it reads (the policy's `wholeCopy`); a person's device may be, by its mode, which
      // it alone knows: asked, it answers or refuses.
      mayBeWholeCopy: (device) => this.can(device, 'wholeCopy') || !this.membership.access.isServerDevice(device),
      branchesWithheld: () => !!this.o.branchesSealedOnly || this.membership.access.withholdsBranches(this.myKey),
      readsNoSpace: () => this.membership.readsNoSpace(),
      letGoOfSpaces: () => this.events.carrying?.(),
    }, o.maxFetchBytes);
    // Past versions this device let go of fetched from the whole copies it is linked to (0756).
    this.unsetVersionSource = setVersionSource(this.o.dir, () => this.transfer.versionSource());
    this.pastVersions = new PastVersionsKeeping({ repo: () => this.o.git, copies: () => this.transfer.versionSource(), log: (s) => this.o.log(`peers: ${s}`), ...(o.serial ? { turn: o.serial } : {}) });
    this.saying.sayOffers(this.offersNow());
    this.unsetKeepSaid = onPastVersionsChanged(() => this.saying.sayOffers(this.offersNow()));
    void this.hearLetGo();
    // Going away and coming back, and a round in the background, and what they reach of this node.
    this.away = new Away({
      closing: () => this.closing,
      myKey: () => this.myKey,
      links: () => this.links,
      transports: () => this.transport.transports(),
      letGoDials: () => this.transport.reaching.letGo(),
      devicesToDial: () => this.transport.devicesToDial(),
      devicesToMeet: () => this.identity.devicesToMeet(),
      dial: (key) => this.dial(key),
      dialKnown: () => this.transport.connections.dialKnown(),
      lookAgain: () => this.lookAgain(),
      busy: () => this.transfer.busy(),
      log: (m) => this.o.log(m),
    });
    // What the workspace's servers say of themselves, and what it reaches of this node.
    this.serverWord = new ServerWord({
      git: () => this.o.git,
      identity: this.identity,
      hints: () => this.transport.hints,
      isOut: (device) => this.isOut(device),
      can: (device, cap) => this.can(device, cap),
      isServerDevice: (device) => this.isServerDevice(device),
      shown: (link) => this.events.shown?.(link),
    });
    // Welcoming and being welcomed, and what it reaches of this node (becomeMember replaces options and events).
    this.welcomes = new Welcomes({
      identity: this.identity,
      ws: () => this.ws,
      adopted: (ws) => {
        this.ws = ws;
      },
      name: () => this.name,
      myKey: () => this.myKey,
      joining: () => !!this.o.joining,
      ticket: () => this.o.ticket,
      branch: () => this.o.branch(),
      parts: () => this.gossiping.parts,
      takeRecords: (link, records) => this.takeRecords(link, records),
      tellPresence: () => this.transport.reaching.tellPresence(),
      retopic: () => this.retopic(),
      sayAgain: () => this.membership.self.sayAgain(),
      syncPerson: () => this.membership.self.syncPerson(),
      me: () => this.me(),
      signingKeyNow: () => this.signingKeyNow(),
      membersChanged: () => this.membersChanged(),
      close: () => this.close(),
      out: (why) => this.events.out?.(why),
      welcomed: (link, m, fromServer) => this.events.welcome?.(link, m, fromServer),
      holdBack: (device) => this.membership.holdBack(device),
      log: (m) => this.o.log(m),
    });
    // Hearing a device's hello, and what it reaches of this node (becomeMember replaces options and events).
    this.hearing = new Hearing({
      identity: this.identity,
      access: this.membership.access,
      admission: this.membership.admission,
      gossiping: this.gossiping,
      hintsStore: this.transport.hintsStore,
      hints: () => this.transport.hints,
      saying: this.saying,
      ws: () => this.ws,
      myKey: () => this.myKey,
      events: () => this.events,
      joining: () => !!this.o.joining,
      ticket: () => this.o.ticket,
      isOut: (device) => this.isOut(device),
      mayComeBack: (device) => this.membership.mayComeBack(device),
      can: (device, cap) => this.can(device, cap),
      isServerDevice: (device) => this.isServerDevice(device),
      letGo: (link) => this.membership.letGo(link),
      prove: (link, h) => this.hellos.prove(link, h),
      takeRecords: (link, records) => this.takeRecords(link, records),
      welcome: (link) => this.welcomes.welcome(link),
      refresh: () => this.refresh(),
      membersChanged: (except) => this.membersChanged(except),
      signingKeyNow: () => this.signingKeyNow(),
      settle: (conn) => this.transport.connections.settle(conn),
      carry: (link) => this.membership.keeping.carry(link),
      sayHealth: (link) => this.transfer.sayHealth(link),
      tellPresence: () => this.transport.reaching.tellPresence(),
      sayAlso: (link) => this.sayAlso(link),
      refsMissed: (link) => void this.refsMissed(link).catch((e: Error) => this.logUnlessClosing(e)),
      sayKeys: (link) => this.sayKeys(link),
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    });
    this.spaceKeys = new SpaceKeyring({
      stateDir: () => this.o.stateDir,
      workspace: () => this.ws.id,
      identity: this.identity,
      personOfDevice: (device) => this.membership.access.personOfDevice(device),
      // Not a device held back (0670), as the pack logs: no lockbox of this device's made or passed on to it until
      // another shows it in (sayKeys says them then).
      links: () => [...this.links.values()].filter((l) => !this.heldBack(l.key)),
      heldBack: (device) => this.heldBack(device),
      signingKeyNow: () => this.signingKeyNow(),
      box: () => boxKeys(this.o.keys.file),
      xwing: () => xwingKeys(this.o.keys.file),
      // Carriers keep epochs and lockboxes sealed against a quantum computer (0755), as they keep packs (step 4, 6).
      sealed: () => !!this.membership.access.policy?.sealed,
      carries: () => !!this.membership.access.policy?.sealed && (this.membership.access.isServerDevice(this.myKey) || this.fullHistory()),
      changed: () => {
        this.sealedPacks.retry();
        void this.historyFromLink();
      },
      log: (m) => this.o.log(m),
    });
    this.sealedPacks = new SealedPacks({
      stateDir: () => this.o.stateDir,
      workspace: () => this.ws.id,
      git: () => this.o.git,
      identity: this.identity,
      keyring: this.spaceKeys,
      personOfDevice: (device) => this.membership.access.personOfDevice(device),
      // Not a device held back (0670): nothing of this device's own, sealed or not, until another shows it in.
      links: () => [...this.links.values()].filter((l) => l.accepted && !l.closed && !this.heldBack(l.key)),
      heldBack: (device) => this.heldBack(device),
      signingKeyNow: () => this.signingKeyNow(),
      closing: () => this.closing,
      log: (m) => this.o.log(m),
      taken: (by, space) => this.events.sealed?.(by, space),
      // A server of a sealed workspace carries its readers' logs (0073, step 4).
      carrier: () => !!this.membership.access.policy?.sealed && this.membership.access.isServerDevice(this.myKey),
      isCarrier: (device) => !!this.membership.access.policy?.sealed && this.membership.access.isServerDevice(device),
      sealed: () => !!this.membership.access.policy?.sealed,
      // And any person's device that keeps the full history, of the spaces its person does not read (step 6).
      carriesForOthers: () => !!this.membership.access.policy?.sealed && !this.membership.access.isServerDevice(this.myKey) && this.fullHistory(),
      signingKeyOf: (device) => this.identity.signingKeyOf(device),
      myKey: () => this.myKey,
      // Versions a snapshot left out listed (0769): fetched back now by a device of full history, as its round does.
      versionsListed: () => void this.pastVersions.round(),
      // A file a sealed pack's snapshots hold, missing here, fetched from a whole copy before the pack is refused (0804).
      wholeCopies: () => this.transfer.versionSource(),
    });
    // Each message another device says, handed to what takes it, and what it reaches of this node.
    this.inbox = new Inbox({
      spaceKeys: this.spaceKeys,
      sealedPacks: this.sealedPacks,
      identity: this.identity,
      hearing: this.hearing,
      welcomes: this.welcomes,
      serverWord: this.serverWord,
      saying: this.saying,
      gossiping: this.gossiping,
      tunnels: this.transport.tunnels,
      ws: () => this.ws,
      events: () => this.events,
      joining: () => !!this.o.joining,
      isOut: (device) => this.isOut(device),
      takeRecords: (link, records) => this.takeRecords(link, records),
      reach: () => this.transport.reaching.reach(),
      log: (m) => this.o.log(m),
    });
  }

  /** How far the workspace's policy has settled here (0504), null with no base yet. */
  get settling(): Settling | null {
    return this.membership.keeping.settling;
  }

  /** Begin settling again, in a new base carrying on from this one (0504, step 4): the owner's. */
  settleAgain(): Promise<void> {
    return this.membership.keeping.beginAgain();
  }

  get myKey(): string {
    return this.key.publicKey.toString('hex');
  }

  /** Start, as a device of the workspace this repository belongs to; `found` makes it one if it is not yet. */
  async start(found: boolean): Promise<void> {
    // Its steps timed: one that takes long said in the log, by name (slowSteps.ts).
    const steps = stepTimer('peers: starting', this.o.log);
    try {
      await this.startNow(found, steps);
    } finally {
      steps.done();
    }
  }

  private async startNow(found: boolean, steps: StepTimer): Promise<void> {
    steps.begin('reading this device and its workspace');
    const ws = await this.identity.workspace();
    const joinAs = this.o.joinAs;
    if (!ws && !found && !joinAs) throw new Error('This repository is not a workspace shared between devices yet');
    // Joining by a link without the secret: the workspace is known by its id until the welcome brings the secret.
    this.ws = ws ?? (joinAs ? { id: joinAs.id, secret: '', forkedFrom: joinAs.forkedFrom } : await this.identity.found());
    this.key = await this.identity.deviceKey();
    await this.membership.readHeld();
    // Named for every workspace at once (0332): this one takes it, if it had another (renamed while it was closed).
    if (this.o.deviceName && this.o.deviceName !== (await this.identity.deviceName())) await this.identity.setDeviceName(this.o.deviceName);
    this.name = await this.identity.deviceName();
    // Whose this device is: said in this workspace, with their signature. A computer with no identity yet is given one (0066).
    steps.begin('saying whose this device is');
    await this.membership.self.ensurePerson();
    await this.membership.self.syncPerson();
    steps.begin('writing the workspace’s policy down');
    // The policy written down, if there is none: a workspace made now has its own genesis. A device joining writes
    // none: it takes the workspace's.
    if (!ws && found && !joinAs) await this.membership.self.ensureGenesis(true);
    // Links this device revoked, or made and expired, unlinked in the policy, where their grants could still let someone in.
    if (ws && !this.o.joining) await this.identity.unlinkStale(await this.signingKeyNow()).catch((e: Error) => this.o.log(`peers: could not unlink old invite links: ${e.message}`));
    // What the records say, applied, in case a record was kept and this device stopped before applying it.
    steps.begin('reading the workspace’s policy: applying its records');
    await this.identity.reconcile();
    steps.begin('reading the workspace’s policy: its records');
    this.gossiping.told(await this.identity.records());
    await this.refresh(steps);
    // Out of the workspace already (removed, or its person taken out): it no longer syncs, so it looks for no one,
    // as when it takes the record of it (takeRecords). Every device would turn it away, for as long as it ran (0138).
    if (!joinAs && !this.o.joining && (await this.identity.removed()).includes(this.myKey)) {
      this.o.log('peers: this device is out of the workspace (removed, or its person taken out); not syncing');
      await this.close();
      return;
    }
    // The workspace's base, opened, or made on its owner's device (0504): not waited for.
    this.keepBase();
    if (!(await this.transport.start(steps))) return;
    this.o.log(`peers: this device is ${this.name} (${this.myKey.slice(0, 8)}…) in workspace ${this.ws.id.slice(0, 8)}…`);
  }

  /** Dial a device for a while (reach.ts, dial): as the node and the tests ask. */
  private dial(key: string): void {
    this.transport.dial(key);
  }

  /** Look the workspace up again on the schedule, from its start (reach.ts, lookAgain). */
  private lookAgain(): void {
    this.transport.lookAgain();
  }

  /**
   * The network back (the DHT reached again, or the device's app says it is online again: peers.ts): the workspace's
   * devices and servers looked up and dialled at once (reach.ts, lookNow), as when the app comes back from the background.
   * Not while in the background, nor closing: resume does it then.
   */
  networkBack(): void {
    this.transport.networkBack();
  }

  /** The port this process takes TCP connections on, once it does (tcp.ts): for a server device on this computer to dial (0170). */
  get tcpPort(): number | null {
    return this.transport.tcpPort;
  }

  /** Let Hyperswarm connect to a device again (connections.ts, unban): when a link closes, and as the tests ask for it. */
  private unban(key: string): void {
    this.transport.unban(key);
  }

  /** A link to the device, not closed. */
  private live(key: string): boolean {
    return this.transport.live(key);
  }

  // Tunnels: another device's connection, carried on a link (tunnels.ts) -----------

  /** Go through `via` to a device (tunnels.ts, tunnelTo). */
  tunnelTo(key: string, via: PeerLink, also = false): void {
    this.transport.tunnels.tunnelTo(key, via, also);
  }

  /** A tunnel from another device has reached this one: a link like any other, once it proves it is `from`. */
  tunnelArrived(from: string, stream: Duplex, also = false): void {
    this.transport.tunnels.tunnelArrived(from, stream, also);
  }

  /** Tell a device connected here which of this computer's other workspaces this computer is in (tunnels.ts, sayAlso). */
  sayAlso(link: PeerLink): void {
    this.transport.tunnels.sayAlso(link);
  }

  /** Be on the topics this device should be on, and on no others (announcing.ts, retopic). */
  retopic(): Promise<void> {
    return this.transport.announcing.retopic();
  }

  /** The workspace's secret on file now (a record made it anew): the topics follow it. */
  private async secretChanged(): Promise<void> {
    const ws = await this.identity.workspace();
    if (!ws || ws.secret === this.ws.secret) return;
    this.ws = ws;
    this.o.log('peers: the workspace\'s secret was made anew; finding the devices by the new one');
    await this.retopic();
  }

  /**
   * Make the workspace's secret anew (Peers.removeDevice: a device removed knew
   * the old one) and go on by it; the members get it with the records, and a
   * removed device never does (membersChanged).
   */
  async newSecret(): Promise<void> {
    await this.identity.newSecret();
    await this.secretChanged();
  }

  /** Members not connected here that a device connected here says it is connected to. */
  through(key: string): PeerLink[] {
    return this.transport.reaching.through(key);
  }

  /** The relay this device offers members, if it does (network.ts, relayOffered). */
  get relayOffered(): string | null {
    return this.transport.net.relayOffered;
  }

  /** Whether the relay offered is on a public address (no router in the way): the best kind. */
  get relayPublic(): boolean {
    return this.transport.net.relayPublic;
  }

  /** Where others reach this device over TCP, as said (with peerPort for a host given alone); null if nowhere. */
  get publicAddress(): string | null {
    return this.transport.net.publicAddress;
  }

  /** The web sides of the workspace's servers (0268), as each last said (serverWord.ts, serverWebOrigins). */
  serverWebOrigins(): Promise<{ device: string; web: string }[]> {
    return this.serverWord.serverWebOrigins();
  }

  /**
   * What an invite link made here says about reaching the workspace, besides
   * the DHT (invite.ts, hints): relays named (here or by members), and servers
   * that take TCP, this one's or members', as `key@host:port`. A device joining
   * from a network the DHT cannot cross, or both ends on hard networks, gets in
   * through them.
   */
  linkHints(): Promise<{ relays: string[]; tcp: string[] }> {
    return this.transport.linkHints();
  }

  /** How a device is connected here, if it is. */
  via(key: string): Via | null {
    const link = this.links.get(key);
    if (!link?.accepted || link.closed) return null;
    return this.transport.connections.kindOf(link.conn) ?? 'internet';
  }

  /** When a device was last connected here (ms since 1970), if ever (kept between runs). */
  lastSeen(key: string): number | null {
    return this.transport.hints.seen[key] ?? null;
  }

  /** When a device last held this device's latest work (ms since 1970, 0551), if ever (kept between runs). */
  lastSynced(key: string): number | null {
    return this.transport.hints.synced[key] ?? null;
  }

  /** That a device holds this device's latest work now (0551); `last`, as its link closes. */
  noteSynced(key: string, last = false): void {
    if (!this.isOut(key)) this.transport.hintsStore.noteSynced(key, Date.now(), last);
  }

  /** What this computer's network is like, as far as connecting goes (network.ts, network). */
  network(): { kind: 'starting' | 'open' | 'router' | 'hard' | 'unreachable'; tcp: string | null; lan: boolean } {
    return this.transport.net.network();
  }

  /** Whether this computer is behind a router that changes its port for each connection (network.ts, slowNetwork). */
  get slowNetwork(): boolean {
    return this.transport.net.slowNetwork;
  }

  /**
   * Joining is over (join.ts): go on as this workspace's device for good, for
   * its host, on the connections the join made. Starting again instead would
   * mean connecting to every device anew, which on a network that is slow to
   * connect through takes as long as the join did. Devices already let in are
   * told to `events` as if they had just been; those that said hello while this
   * device was being let in are answered now, as a member.
   */
  async becomeMember(o: MemberOptions, events: NodeEvents): Promise<void> {
    // A copy (0376) goes on making no base until it holds what the device it came from holds (mayMakeBase).
    if (this.o.copying) this.membership.awaitRecordsOf([...this.links.values()].filter((l) => l.accepted && !l.closed).map((l) => l.key));
    Object.assign(this.o, o, { joining: false, copying: false, ticket: undefined });
    this.events = events;
    await this.membership.self.syncPerson();
    // The members the join learned of: just paired, so dialled.
    for (const m of await this.identity.members()) this.dial(m.key);
    // How it merges, and the records, which the join's hello did not carry.
    await this.membersChanged();
    for (const link of [...this.links.values()]) {
      if (link.accepted) events.accepted?.(link);
      else if (link.hello) await this.hearing.hello(link, link.hello);
    }
    this.transport.reaching.tellPresence();
    await this.retopic();
    this.lookAgain();
  }

  /** The commits this device's branches, and the spaces it holds, are at: a cutoff's heads (0066). */
  branchTips(): Promise<string[]> {
    return branchTips(this.o.git);
  }

  /** This computer's person's key, if it keeps one (self.ts, person). */
  person(): Promise<Person | null> {
    return this.membership.self.person();
  }

  /** The workspace's policy, and who this device is to it (self.ts, policy). */
  policy(): Promise<{ policy: import('./policy.js').Policy; me: string | null }> {
    return this.membership.self.policy();
  }

  /** Whom this computer is for, by their identity (self.ts, me). */
  me(): Promise<{ id: string; name: string } | null> {
    return this.membership.self.me();
  }

  /** This computer's signing key, for its person (self.ts, signingKeyNow). */
  signingKeyNow(): Promise<SigningKey> {
    return this.membership.signingKeyNow();
  }

  /**
   * The key the commits made here are signed with (0035): this computer's
   * signing key for its person, vouched for by their identity if this computer
   * keeps it. A host is one person, whoever edits through it.
   */
  async signingKey(): Promise<SigningKey> {
    if (await this.membership.self.syncPerson()) void this.membersChanged().catch(() => undefined);
    return this.signingKeyNow();
  }

  /** Whether a device's person may change a file, by the workspace's write rules (access.ts, mayWrite). */
  mayWrite(device: string, path: string): boolean {
    return this.membership.access.mayWrite(device, path);
  }

  /** Whether a device (this one too) is a server's, as the policy said when the members last changed (0099). */
  isServerDevice(device: string): boolean {
    return this.membership.access.isServerDevice(device);
  }

  /** Whether the link this device joined by has opened the workspace's own history here (0757), or holds no key to it. */
  private historyLinkDone = false;

  /**
   * The workspace's own history opened by the key in the link this device joined by (0757): its lockbox, which carriers
   * keep, opened with it and sealed for this device, so that a newcomer reads it whoever is online. Tried as space keys
   * come and as the members change, until it opens.
   */
  private async historyFromLink(): Promise<void> {
    if (this.historyLinkDone || this.closing || !this.membership.access.policy?.sealed) return;
    const code = await this.identity.joinedLink().catch(() => null);
    let seed: string | undefined;
    try {
      seed = code ? decodeLink(code).historyKey : undefined;
    } catch {
      seed = undefined;
    }
    if (!seed) {
      this.historyLinkDone = true;
      return;
    }
    const secretKey = Buffer.from(seed, 'hex');
    const opened = await this.spaceKeys.fromLink(this.membership.access.policy.everyone, { publicKey: xwingPublicOf(secretKey), secretKey }).catch((e: Error) => {
      this.o.log(`peers: the key in the link this device joined by not used: ${e.message}`);
      return false;
    });
    if (!opened) return;
    this.historyLinkDone = true;
    this.o.log('peers: the workspace’s history opened by the key in the link this device joined by');
    this.sealedPacks.retry();
  }

  /** Whether the workspace is sealed (0073, *Decided* 15), as the policy was when the members last changed. */
  get sealed(): boolean {
    return !!this.membership.access.policy?.sealed;
  }

  /** Whether a device is withheld the workspace's branches (0757: a server of a sealed workspace). */
  withholdsBranches(device: string): boolean {
    return this.membership.access.withholdsBranches(device);
  }

  /** The servers of this workspace that a release speaking `release` would leave behind (0293: serverWord.ts, serversLeftBehind). */
  serversLeftBehind(release: { protocol: number; min: number }): Promise<{ key: string; name: string; release: string | null }[]> {
    return this.serverWord.serversLeftBehind(release);
  }

  /** Whether it let past versions go (0771), said again to the others whenever that changes. */
  private async hearLetGo(): Promise<void> {
    try {
      const list = letGoListFor(await this.o.git.gitDir());
      if (this.closing) return;
      const said = (holds: boolean) => {
        if (holds === this.letGoAny) return;
        this.letGoAny = holds;
        this.saying.sayOffers(this.offersNow());
      };
      this.unsetLetGoSaid = list.onHolds(said);
      said(await list.holds());
    } catch (e) {
      this.logUnlessClosing(e as Error);
    }
  }

  /** Whether this device keeps the full history (0073 step 6, 0756): its option, else the device's setting. */
  private fullHistory(): boolean {
    return !(this.o.currentContent ?? pastVersionsFetched());
  }

  /** A round of keeping past versions now (0769: the versions opened lately let go of at once), done when it is. */
  pastVersionsRound(): Promise<void> {
    return this.pastVersions.round();
  }

  /** What a device does by its kind (0121: Policy.can), as the records said when the members last changed. */
  can(device: string, cap: Capability): boolean {
    return this.membership.access.can(device, cap);
  }

  /** Whose a device is (its person's identity ID; a server's key, for a server's: 0099), as the records said when the members last changed; null if no one's known. */
  personOfDevice(device: string): string | null {
    return this.membership.access.personOfDevice(device);
  }

  /** Whether a device's person may read a space: yes, no, or not known here yet (access.ts, spaceAccess). */
  spaceAccess(device: string, space: string): 'read' | 'no' | 'unknown' {
    return this.membership.access.spaceAccess(device, space);
  }

  /** Whether a device's person may read a file of a space (null: the workspace's own, which anyone in it reads) (0066). */
  mayReadSpace(device: string, space: string | null): boolean {
    return this.membership.access.mayReadSpace(device, space);
  }

  /**
   * Whether a device is out of the workspace (0072: removed, its key dropped or
   * revoked, or its person taken out), as the records said when the members last
   * changed. Its link, if it was let in before, is being let go of (letGo):
   * meanwhile nothing is served to it, sent it, or taken from it, but the
   * records saying it is out.
   */
  isOut(device: string): boolean {
    return this.membership.isOut(device);
  }

  /**
   * Whether a device that let this one in is held back (0670): it may have been taken out since the link was made, and
   * welcomed this one from what it had then. Until another device of the workspace shows it in still (confirmHeld),
   * nothing of this device's own is served it (fetches), sent it (rooms' edits) or said to it (where its branches are).
   */
  heldBack(device: string): boolean {
    return this.membership.heldBack(device);
  }

  /**
   * Say a device's space keys and pack logs (0073): none to a device held back (0670), whose work could carry this
   * device's to it unseen by plain git's hold (transfer.ts); said once another device shows it in (confirmHeld).
   */
  private sayKeys(link: PeerLink): void {
    if (this.heldBack(link.key)) return;
    void this.spaceKeys.say(link).catch((e: Error) => this.logUnlessClosing(e));
    void this.sealedPacks.say(link).catch((e: Error) => this.logUnlessClosing(e));
  }

  /** Read the removed devices again (after a change), and tell git which keys sign for which devices (nodeMembership.ts, refresh). */
  refresh(steps?: StepTimer): Promise<void> {
    return this.membership.refresh(steps);
  }

  /** A link on a connection, to the device whose it is (`key`). */
  private linkUp(conn: SwarmConnection, key: string): void {
    this.links.get(key)?.close();
    // So many not let in yet at once (0112): past that, the one waiting longest makes way, as a device that is in is let in
    // at its hello, a moment after connecting.
    if (!this.o.joining) {
      // Not one that has said hello (0121): it is being let in (a join through a server takes a moment); of the rest, from
      // the address that holds the most places, the one waiting longest.
      const waiting = [...this.links.values()].filter((l) => !l.accepted && !l.closed && !l.hello);
      if (waiting.length >= MAX_UNACCEPTED) {
        const counts = new Map<string, number>();
        for (const l of waiting) counts.set(addressOf(l.conn), (counts.get(addressOf(l.conn)) ?? 0) + 1);
        const most = [...counts].sort((a, b) => b[1] - a[1])[0]![0];
        waiting.find((l) => addressOf(l.conn) === most)?.close();
      }
    }
    // Not let in a while after connecting (no hello, or none that lets it in): closed, not kept up by keepalives for good;
    // on a server, sooner.
    const helloTimer = setTimeout(() => {
      if (!link.accepted && !link.closed && !this.o.joining) link.close();
    }, this.can(this.myKey, 'exposed') ? SERVER_HELLO_MS : HELLO_MS);
    helloTimer.unref();
    const link: PeerLink = new PeerLink(conn, () => {
      clearTimeout(helloTimer);
      if (this.links.get(key) === link) this.links.delete(key);
      // Hyperswarm may connect to it again (its firewall refused it while this link was open).
      if (!this.closing && !this.live(key)) this.unban(key);
      if (!link.accepted || this.closing) return;
      this.transport.hints.seen[key] = Date.now();
      this.transport.hintsStore.save();
      this.events.closed?.(link);
      // Gone: the others hear it, and the workspace is looked up again on the schedule from its start.
      this.transport.reaching.tellPresence();
      this.lookAgain();
    }, {
      // Joining: its welcome, and all its records, come from a device it has not let in yet (welcomed): as much as they
      // may be, and no more (0807).
      beforeLetIn: this.o.joining ? JOINING_BEFORE_LET_IN : BEFORE_LET_IN,
      log: (m) => this.o.log(m),
      budget: this.budget,
      key,
    });
    this.links.set(key, link);
    // One message at a time, in the order sent: a room message never overtakes the hello before it. A device sending
    // faster than they are taken waits (link.ts, serve).
    link.serve((m) => this.message(link, m), (e) => this.o.log(`peers: ${e.message}`));
    link.onGit((service, protocol, stream) => this.serveGit(link, service, protocol, stream));
    link.onTunnel((ask, stream) => this.transport.tunnels.tunnelAsked(link, ask, stream));
    // Work whose result is a file (0368), only between devices of this workspace, let in.
    link.onWork((ask, stream) => {
      if (link.accepted && link.hello?.workspace === this.ws.id && this.events.workStream) this.events.workStream(link, ask, stream);
      else stream.destroy();
    });
    // This device's hello goes first: nothing it says on this link (room messages, once it has let the
    // other in) may reach the other before it, or the other, not having let this one in yet, would drop it.
    link.said = this.saying.sendHello(link).catch((e: Error) => this.o.log(`peers: ${e.message}`));
  }

  /**
   * A hello for a device (hellos.ts, helloFor): as the node sends it at connecting, after a change and once the
   * network is known, and as the tests ask for it.
   */
  private helloFor(link: PeerLink, same?: { heads: Record<string, string>; spaces: Ref[]; data: Record<string, string>; digest: string } | null, proving = false): Promise<ControlMessage> {
    return this.hellos.helloFor(link, same, proving);
  }

  /** This device's branches: name → commit. */
  async heads(): Promise<Record<string, string>> {
    const heads: Record<string, string> = {};
    for (const { name, oid } of await this.o.git.refs('refs/heads/')) heads[name.slice('refs/heads/'.length)] = oid;
    return heads;
  }

  /**
   * Whether a device merges differently from this one (another version of
   * kuraa, or other document types): only one of the two may then make the
   * merges between them. Unknown until it has said hello.
   */
  mergesDiffer(key: string): boolean {
    const hello = this.links.get(key)?.hello;
    return !!hello && hello.merges !== (this.o.merges ?? '');
  }

  /** A message from a device, taken (inbox.ts): as each link serves them, and as the tests hand them in. */
  private message(link: PeerLink, m: ControlMessage): Promise<void> {
    return this.inbox.take(link, m);
  }

  /** Signed records (records.ts): each taken if its signer may make it, whoever passed it on (gossip.ts, takeRecords). */
  private async takeRecords(link: PeerLink, records: unknown[]): Promise<void> {
    await this.gossiping.takeRecords(link, records);
    // A fresh start of the policy among them (0712), the owner's: pinned, and the topics and members as it has them.
    if (!this.o.joining && (await this.identity.followStart((m) => this.o.log(m)).catch(() => false))) {
      void this.retopic();
      void this.membersChanged().catch((e: Error) => this.logUnlessClosing(e));
    }
    await this.membership.recordsTaken(link);
    this.keepBase();
    await this.membership.confirmHeld(link);
  }

  /** The base opened, or made, and given the records it lacks (0504): after records taken or made here (nodeMembership.ts, keepBase). */
  private keepBase(): void {
    this.membership.keepBase();
  }

  /**
   * The members changed: tell the other devices (not `except`, which told this
   * one) the records taken or made here since, and a new hello (gossip.ts, membersChanged).
   */
  membersChanged(except?: PeerLink): Promise<void> {
    this.keepBase();
    void this.historyFromLink();
    // Who reads a space may have changed: what this device holds of each said again to those who read it now.
    this.spaceKeys.sayAll();
    // A device's X-Wing key named since: the epochs sealed to its box key sealed to it too, for carriers to keep (0777).
    void this.spaceKeys.sealToNamed().catch((e: Error) => this.logUnlessClosing(e));
    this.sealedPacks.sayAll();
    void this.sealedPacks.spacesMoved({ readersChanged: true }).catch((e: Error) => this.logUnlessClosing(e));
    return this.gossiping.membersChanged(except);
  }

  /** Let a paired device fetch (transfer.ts, serveGit): on its link, and as the tests ask for it. */
  private serveGit(link: PeerLink, service: string, protocol: string, stream: Duplex): void {
    this.transfer.serveGit(link, service, protocol, stream);
  }

  /** The most one fetch brings from now on (0121: a server's node, its first copy made, back to the usual). */
  setMaxFetchBytes(bytes: number): void {
    this.transfer.setMaxFetchBytes(bytes);
  }

  /** Fetch a paired device's branches, and the spaces it lets this one fetch (transfer.ts, fetch). Returns whether it worked. */
  fetch(remote: string, o: { progress?: (said: string) => void } = {}): Promise<boolean> {
    return this.transfer.fetch(remote, o);
  }

  /** Fetch the device data a paired device has (transfer.ts, fetchData). */
  fetchData(remote: string): Promise<boolean> {
    return this.transfer.fetchData(remote);
  }

  /** Something that went wrong in the background, logged; not once this device is closing (what it worked on may be gone). */
  /** Said in the log, as the node says what it does. */
  log(m: string): void {
    this.o.log(m);
  }

  private logUnlessClosing(e: Error): void {
    if (!this.closing) this.o.log(`peers: ${e.message}`);
  }

  /** Where this device's components' data is (data.ts): none read where it keeps none (NodeOptions.data). */
  dataRefs(): Promise<Record<string, string>> {
    return this.o.data === false ? Promise.resolve({}) : dataRefs(this.o.git);
  }

  /**
   * Links not let in yet when this device's branches moved (broadcastRefs): their hello may have gone before the move,
   * saying where the branches were, and nothing said it since. Told as each is let in (refsMissed).
   */
  private readonly refsUnsaid = new WeakSet<PeerLink>();

  /** Tell every connected device where this one's branches and device data are, and the spaces each may read (0066). */
  async broadcastRefs(heads: Record<string, string>, data: Record<string, string>): Promise<void> {
    // The spaces read once, and each device told those its person may read (0071: not once for each device).
    const listed = await this.o.git.refs(SPACES);
    // Each space's moves sealed in this device's pack log of it, where its person reads it (0073, step 3a).
    void this.sealedPacks.spacesMoved().catch((e: Error) => this.logUnlessClosing(e));
    for (const link of this.links.values()) {
      if (this.isOut(link.key)) continue;
      // Held back (0670): told once another device shows it in still (confirmHeld).
      if (this.heldBack(link.key)) {
        this.refsUnsaid.add(link);
        continue;
      }
      // No branches nor shelves to a server of a sealed workspace, which carries them sealed (0757).
      const withheld = this.membership.access.withholdsBranches(link.key);
      if (link.accepted) link.send({ type: 'refs', heads: withheld ? {} : heads, data: withheld ? {} : data, spaces: await this.membership.access.spaceHeads(link.key, listed) });
      else if (!link.closed) this.refsUnsaid.add(link);
    }
    // Phones away that lack them, woken (0400): not one connected now (told just now), nor one out of the workspace.
    const here = new Set([...this.links.values()].filter((l) => l.accepted && !l.closed).map((l) => l.key));
    for (const k of this.membership.removedKeys) here.add(k);
    this.saying.wakes.changed(heads, here);
  }

  /**
   * A device let in on a link this device's branches moved while it was not (refsUnsaid): told where they are now. Its
   * hello there said where they were before, and the device, thinking itself up to date, would fetch nothing until
   * they moved again (your workspaces, 0376: an entry written once, never read on your other computer).
   */
  private async refsMissed(link: PeerLink): Promise<void> {
    if (!this.refsUnsaid.delete(link)) return;
    await link.said;
    const [heads, data] = await Promise.all([this.heads(), this.dataRefs()]);
    if (link.closed || this.isOut(link.key)) return;
    const withheld = this.membership.access.withholdsBranches(link.key);
    link.send({ type: 'refs', heads: withheld ? {} : heads, data: withheld ? {} : data, spaces: await this.membership.access.spaceHeads(link.key) });
  }

  /** Tell every connected device something. */
  broadcast(m: ControlMessage): void {
    for (const link of this.links.values()) if (link.accepted) link.send(m);
  }

  /** The app going to the background (away.ts, suspend). */
  suspend(): Promise<void> {
    return this.away.suspend();
  }

  /** Back from the background (away.ts, resume). */
  resume(): Promise<void> {
    return this.away.resume();
  }

  /** A round in the background (a phone woken to sync, 0327), once resumed (away.ts, settle). */
  settle(deadline: number, quiet = 2000): Promise<{ met: number; settled: boolean; metMs: number | null; busyMs: number }> {
    return this.away.settle(deadline, quiet);
  }

  /**
   * Close: once, a second call waiting for the first to be done (a join stopped by its signal closes its node, and
   * the join's own end closes it again, then takes its folder away: until then, the first close still writes there).
   */
  close(o: { quitting?: boolean; took?: (step: string, ms: number) => void } = {}): Promise<void> {
    this.closed ??= this.closeNow(o);
    return this.closed;
  }

  /** The close under way, or done (close). */
  private closed: Promise<void> | null = null;

  /**
   * The app is quitting (0774): the swarm destroyed without taking back this device's notices on the DHT one topic at
   * a time (a round trip to the nodes nearest each, a second or two for every workspace). Nothing rests on them: they
   * expire by themselves within the DHT's twenty minutes or so, as they do when a computer sleeps or loses its network,
   * and a device that finds one meanwhile tries this one, fails and goes on with the others.
   */
  private quitting = false;

  private async closeNow(o: { quitting?: boolean; took?: (step: string, ms: number) => void }): Promise<void> {
    this.closing = true;
    this.quitting = !!o.quitting;
    const timed = async (step: string, under: Promise<unknown>): Promise<void> => {
      const since = Date.now();
      await under;
      o.took?.(step, Date.now() - since);
    };
    this.membership.close();
    this.unsetVersionSource();
    this.pastVersions.close();
    this.unsetKeepSaid();
    this.unsetLetGoSaid?.();
    this.unsetLetGoSaid = null;
    this.transport.reaching.close();
    this.transport.announcing.close();
    this.transfer.close();
    this.transport.connections.close();
    await timed("the workspace's base", this.membership.keeping.close().catch((e: Error) => this.o.log(`peers: the workspace's base: ${e.message}`)));
    await timed('pack logs', this.sealedPacks.close().catch((e: Error) => this.o.log(`peers: pack logs: ${e.message}`)));
    if (this.key) this.transport.tunnels.unregister();
    await timed('the local network', this.transport.local?.close() ?? Promise.resolve());
    await this.transport.hintsStore.flush();
    for (const t of this.transport.dialling.values()) clearTimeout(t);
    for (const link of this.links.values()) link.close();
    // Fetches under way end with their links: waited for, so none goes on writing (a pack taken in, its quarantine
    // taken away) once this device is closed.
    await timed('transfers ending', this.transfer.settled());
    await timed('the relay', this.transport.net.release());
    await timed(this.quitting ? 'the DHT' : 'the DHT, its notices taken back', this.transport.closeSwarm());
  }
}
