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
//
// In three parts (0792 R6), each an object the node owns: how this device reaches the others (nodeTransport.ts), who is
// in and what each may do (nodeMembership.ts), and the history between devices (nodeHistory.ts). The node itself keeps
// the links, what is said and heard on them, and starting, joining and closing.
import type { Shown } from './asking.js';
import { belongs } from './topics.js';
import type { Capability } from './policy.js';
import type { Person } from './person.js';
import type { SecretPair } from '../base/keys.js';
import type { Duplex } from 'node:stream';
import type { SwarmConnection } from 'hyperswarm';
import type { Ref } from '../repository.js';
import { Identity } from './identity.js';
import type { WorkspaceIdentity } from './config.js';
import { addressGroup } from './tcp.js';
import { branchTips, tipsApart, type TipsApart } from './tips.js';
import { cutoffHere, cutoffsToSay, heldSpaces } from './spaceCutoffs.js';
import { HttpError } from '../base/errors.js';
import { SPACES, spaceOfRef } from '../base/spaceRefs.js';
import type { Offer } from './offers.js';
import type { WakeAddress } from './wake.js';
import type { Settling } from './checkpointing.js';
import { Gossip } from './gossip.js';
import { signRecord, type MemberRecord } from './records.js';
import { Hellos } from './hellos.js';
import type { Via } from './connections.js';
import { takeDeviceKey } from '../storedKeys.js';
import { wasFor } from './keyBefore.js';
import { BEFORE_LET_IN, JOINING_BEFORE_LET_IN, LinkBudget, PeerLink, linkTag, type ControlMessage, type Traffic } from './link.js';
import { dataRefs } from './data.js';
import { Away } from './away.js';
import { ServerWord } from './serverWord.js';
import { Saying } from './saying.js';
import { Welcomes } from './welcomes.js';
import { Hearing } from './hearing.js';
import { Inbox } from './inbox.js';
import { stepTimer, type StepTimer } from '../slowSteps.js';
import type { SigningKey } from '../signer.js';
import { NodeTransport } from './nodeTransport.js';
import { NodeMembership } from './nodeMembership.js';
import { NodeHistory } from './nodeHistory.js';
import type { SpaceKeyring } from './spaceKeyring.js';
import type { SealedPacks } from './sealedPacks.js';
import type { SealedRefs } from './sealedRefs.js';
import type { CopyCount } from './copyProgress.js';
import type { MemberOptions, NodeEvents, NodeOptions } from './nodeTypes.js';
import type { WholeCopies } from './letGo.js';
import type { ReadOn } from './readOn.js';
import type { Try } from './pair-diagnosis.js';
export type { MemberOptions, NodeEvents, NodeOptions } from './nodeTypes.js';

/** How long a device that connected may take to be let in (its hello, an invite link) before its link is closed (0071). */
const HELLO_MS = 60_000;

/** Where a connection is from, as limits count it (tcp.ts, addressGroup); '' where it cannot be said (0121). */
function addressOf(conn: unknown): string {
  const raw = (conn as { rawStream?: { remoteHost?: string; remoteAddress?: string } }).rawStream;
  const addr = raw?.remoteHost ?? raw?.remoteAddress ?? '';
  return addr ? addressGroup(addr) : '';
}

/** A removal asked of a copy that does not hold the workspace yet (cutoffFor). */
export const STILL_ARRIVING = 'This copy of the workspace is still arriving. Try again once it is here.';

/** On a server, whose port anyone reaches (0112): a stranger's time to be let in, and how many may wait at once. */
const SERVER_HELLO_MS = 15_000;
const MAX_UNACCEPTED = 64;

/** How long closing waits for one of its steps (1035): well over what each takes where it ends at all. */
const CLOSE_STEP_MS = 40_000;

export class PeerNode {
  readonly identity: Identity;
  /** Replaced when a joining node goes on as the workspace's device (becomeMember). */
  events: NodeEvents;
  ws!: WorkspaceIdentity;
  key!: SecretPair;
  /** The key this folder had before it took the device's one (1040, keyBefore.ts); null where none. */
  private keyBefore: SecretPair | null = null;
  name = '';
  readonly links = new Map<string, PeerLink>();
  /** How this device reaches the others, and they it: the DHT, TCP and the local network, relays, tunnels, dialling, hints (nodeTransport.ts). */
  private readonly transport: NodeTransport;
  /** Who is in and what each may do: whom this device is for, access, admission, the policy's checkpoints, the devices out (nodeMembership.ts). */
  private readonly membership: NodeMembership;
  /** What this device says to another: its hello, the link it shows, what shows it is in (hellos.ts). */
  private readonly hellos: Hellos;
  /** Who is in, passed on between devices (gossip.ts). */
  private readonly gossiping: Gossip;
  /** The history between devices: git served and fetched, space keys and sealed pack logs, past versions (nodeHistory.ts). */
  private readonly history: NodeHistory;

  /** Another device's sealed refs heard (0868): fetched and taken as checked. */
  sealedHeard(link: PeerLink): void {
    this.history.sealedHeard(link);
  }

  /** A server of a sealed workspace told which of its plain heads this device's sealed work holds (nodeHistory.ts, sayHeldSealed). */
  sayHeldSealed(link: PeerLink, heads: Record<string, string>): Promise<void> {
    return this.history.sayHeldSealed(link, heads);
  }

  /** Whether another device holds this device's latest work on a branch of a space, as its chain (0868, step 4: SealedRefs.holds). */
  sealedHolds(space: string, branch: string, commit: string, theirs: string | undefined): Promise<boolean> {
    return this.history.sealedRefs.holds(space, branch, commit, theirs);
  }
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
  get spaceKeys(): SpaceKeyring {
    return this.history.spaceKeys;
  }
  /** Sealed pack logs between readers (0073, step 3a): sealedPacks.ts. */
  get sealedPacks(): SealedPacks {
    return this.history.sealedPacks;
  }

  /** Sealed refs, the chains (0868): sealedRefs.ts. */
  get sealedRefs(): SealedRefs {
    return this.history.sealedRefs;
  }

  /** The disk all but full at the last fetch: nothing is fetched until it has room again (transfer.ts). */
  get roomShort(): boolean {
    return this.history.transfer.roomShort;
  }

  /** How far a copy waiting for its history has come (0927: copyProgress.ts); null where nothing is counted. */
  copyCount(): CopyCount | null {
    return this.history.copyCount();
  }

  /** Since when a space's key has been awaited here, to read its sealed work or to seal this device's (nodeHistory.ts). */
  keyAwaitedSince(): Promise<number | null> {
    return this.history.keyAwaitedSince();
  }

  /**
   * Whether the workspace's own history is here sealed and waits for its key (0868): no member's device has
   * sealed it for this one yet (0961).
   */
  get historyKeyAwaited(): boolean {
    const policy = this.membership.access.policy;
    return !!policy?.sealed && this.history.sealedRefs.waitsForKey(policy.everyone);
  }

  /** Whether some device is connected and let in now (a member's, or a server). */
  /** Whether this node is closing or closed: nothing more is reacted to (reacting.ts). */
  get isClosing(): boolean {
    return this.closing;
  }

  /** Whether this node is joining by a link, not in the workspace yet. */
  get joining(): boolean {
    return !!this.o.joining;
  }

  get anyConnected(): boolean {
    for (const link of this.links.values()) if (link.accepted) return true;
    return false;
  }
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
    this.history.sayOffers(offers);
  }

  /** What went to each device and came from it since this node was made (1158), by its key. */
  readonly traffic = { since: Date.now(), devices: new Map<string, Traffic>() };
  private trafficWith(key: string): Traffic {
    let t = this.traffic.devices.get(key);
    if (!t) this.traffic.devices.set(key, (t = { sent: 0, taken: 0 }));
    return t;
  }

  /**
   * The whole copies of the workspace this device knows of (0756, *Whole copies* 9), for its owner's Health: this one
   * where it keeps the full history; its servers, by their kind; and each other device in it that last said it does
   * (`keep`), with when. `devices`: how many devices the workspace has, this one too (nodeHistory.ts, wholeCopies).
   */
  wholeCopies(): Promise<{ devices: number; relying: number; known: { name: string; here: boolean; server: boolean; said: number | null }[] }> {
    return this.history.wholeCopies();
  }

  /** The whole sealed packs refused here as not holding the whole history (0868, step 6), for Health (nodeHistory.ts). */
  sealedRefused(): Promise<{ name: string; here: boolean; why: string; at: number }[]> {
    return this.history.sealedRefused();
  }

  /** The damaged sealed copies no device has mended for a while (0868), for Health (nodeHistory.ts). */
  sealedDamaged(): Promise<{ name: string; at: number }[]> {
    return this.history.sealedDamaged();
  }

  /** The sealed copies kept here looked over for damage (0868; nodeHistory.ts), as the history is (0826). */
  checkSealed(o: { full: boolean }): Promise<void> {
    return this.history.checkSealed(o);
  }

  /** A step of the pass through the sealed copies kept here (1081; nodeHistory.ts); null where none are kept. */
  readSealedOn(after: string, maxBytes: number): Promise<ReadOn | null> {
    return this.history.readSealedOn(after, maxBytes);
  }

  /** The pack logs kept still, not known to be on a chain (0868, step 7), for Health (nodeHistory.ts). */
  logsKept(): Promise<{ name: string; why: string }[]> {
    return this.history.logsKept();
  }

  /** What another device of the workspace offers to do (0368), live or as it last said (saying.ts, offersOf). */
  offersOf(key: string): { offers: Offer[]; at: number; live: boolean } | null {
    return this.saying.offersOf(key);
  }

  constructor(private readonly o: NodeOptions, events: NodeEvents = {}) {
    this.events = events;
    this.identity = new Identity(o.git, o.stateDir, o.keys.file);
    this.identity.log = (m) => this.o.log(m);
    // Its parts, each made with what it reaches of this node (read as it is when asked): the three that do most, how
    // this device reaches the others, who is in and may do what, and the history between devices; and between them
    // what is said and heard on the links. In this order, as each is handed those made before it.
    this.transport = this.transportPart();
    this.saying = this.sayingPart();
    this.membership = this.membershipPart();
    this.hellos = this.hellosPart();
    this.gossiping = this.gossipPart();
    this.history = this.historyPart();
    this.away = this.awayPart();
    this.serverWord = this.serverWordPart();
    this.welcomes = this.welcomesPart();
    this.hearing = this.hearingPart();
    this.inbox = this.inboxPart();
  }

  /** How this device reaches the others, and they it (nodeTransport.ts). */
  private transportPart(): NodeTransport {
    return new NodeTransport({
      identity: this.identity,
      options: () => this.o,
      myKey: () => this.myKey,
      key: () => this.key,
      keyBefore: () => this.keyBefore,
      movedTo: (was, now) => void this.movedTo(was, now).catch((e: Error) => this.logUnlessClosing(e)),
      wasFor: (to) => (this.keyBefore ? wasFor(this.keyBefore, this.myKey, to) : null),
      knows: async (key) => !this.closing && !this.isOut(key) && (await this.identity.membersOfRecord()).some((m) => m.key === key),
      ws: () => this.ws,
      closing: () => this.closing,
      leaving: () => this.left,
      quitting: () => this.quitting,
      links: () => this.links,
      isServerDevice: (device) => this.isServerDevice(device),
      isOut: (key) => this.isOut(key),
      refuse: (key) => this.membership.refuse(key),
      linkUp: (conn, key, letGo, tag, before) => this.linkUp(conn, key, letGo, tag, before),
      tags: (key) => this.tags(key),
      shows: (key) => this.hellos.shows(key),
      mayAsk: (key, shown) => this.mayAsk(key, shown),
      helloFor: (link) => this.helloFor(link),
      membersChanged: () => this.membersChanged(),
      signingKeyNow: () => this.signingKeyNow(),
      suspended: () => this.away.suspended,
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    });
  }

  /** What this device says of itself as it changes (saying.ts). */
  private sayingPart(): Saying {
    return new Saying({
      links: () => this.links,
      helloFor: (link) => this.helloFor(link),
      hints: () => this.transport.hints,
      saveHints: () => this.transport.hintsStore.save(),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    }, this.o.wake?.() ?? null);
  }

  /** Who is in and what each may do (nodeMembership.ts). */
  private membershipPart(): NodeMembership {
    return new NodeMembership({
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
      turnAwayOlder: (links) => this.hearing.turnAwayOlder(links),
      changed: (before, taken) => this.gossiping.changed(before, taken),
      told: () => (this.closing ? Promise.resolve() : this.membersChanged()),
      sayHealth: () => this.history.transfer.sayHealth(),
      refsMissed: (link) => this.history.refsAgain(link),
      sayKeys: (link) => this.history.sayKeys(link),
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    });
  }

  /** What this device says to another (hellos.ts). */
  private hellosPart(): Hellos {
    return new Hellos({
      identity: this.identity,
      ws: () => this.ws,
      myKey: () => this.myKey,
      was: (to) => (this.keyBefore ? wasFor(this.keyBefore, this.myKey, to) : undefined),
      name: () => this.name,
      git: () => this.o.git,
      joining: () => !!this.o.joining,
      ticket: () => this.o.ticket,
      merges: () => this.o.merges,
      rooms: () => this.o.rooms !== false,
      dataRefs: () => this.dataRefs(),
      // Those named in its settings, and its own where it keeps its key (a server's, 0850).
      relays: () => this.transport.net.named(),
      sealed: () => !!this.membership.access.policy?.sealed,
      sealedRefs: () => !!this.membership.access.policy?.sealedRefs,
      someSealed: () => !!this.membership.access.policy?.someSealed,
      sealedSaid: (device) => this.history.sealedSaid(device),
      spaceHeads: (device, listed) => this.membership.access.spaceHeads(device, listed),
      withholdsBranches: (device) => this.membership.access.withholdsBranches(device),
      hintsFrom: (device) => this.membership.access.hintsFrom(device),
      relayOffered: () => this.relayOffered,
      relayPublic: () => this.relayPublic,
      publicAddress: () => this.publicAddress,
      dhtAddress: () => this.transport.net.dhtAddress,
      heads: () => this.heads(),
      signingKeyNow: () => this.signingKeyNow(),
      offers: () => this.saying.offered,
      wake: () => this.saying.wakeAt,
    });
  }

  /** Who is in, passed on between devices (gossip.ts). */
  private gossipPart(): Gossip {
    return new Gossip({
      closing: () => this.closing,
      leaving: () => this.left,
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
      listenOut: () => this.membership.listenOut(() => this.close()),
      dial: (key) => this.dial(key),
      letGo: (link) => this.membership.letGo(link),
      secretChanged: () => this.secretChanged(),
      sayCutoffs: () => this.sayCutoffs(),
      lost: (r) => this.events.lost?.(r),
      readersChanged: () => this.history.readersChanged(),
      whoseChanged: () => this.passKeyOn(),
      keyEvents: async () => {
        if (await this.membership.self.followLog()) void this.membersChanged().catch(() => undefined);
      },
      refresh: () => this.refresh(),
      retopic: () => this.retopic(),
      heads: () => this.heads(),
      helloFor: (link, same) => this.helloFor(link, same),
      members: () => this.events.members?.(),
      sameRecords: async (link) => {
        await this.membership.compared(link);
      },
    });
  }

  /** The history between devices (nodeHistory.ts). */
  private historyPart(): NodeHistory {
    return new NodeHistory({
      identity: this.identity,
      access: this.membership.access,
      options: () => this.o,
      myKey: () => this.myKey,
      name: () => this.name,
      ws: () => this.ws,
      closing: () => this.closing,
      links: () => this.links,
      events: () => this.events,
      isOut: (device) => this.isOut(device),
      removed: () => this.membership.removedKeys,
      listeningOut: () => this.listeningOut(),
      can: (device, cap) => this.can(device, cap),
      readsNoSpace: () => this.membership.readsNoSpace(),
      signingKeyNow: () => this.signingKeyNow(),
      heads: () => this.heads(),
      dataRefs: () => this.dataRefs(),
      sayOffers: (offers) => this.saying.sayOffers(offers),
      offersOf: (key) => this.saying.offersOf(key),
      wakePhones: (heads, here) => this.saying.wakes.changed(heads, here),
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    });
  }

  /** Going away and coming back, and a round in the background (away.ts). */
  private awayPart(): Away {
    return new Away({
      closing: () => this.closing,
      myKey: () => this.myKey,
      links: () => this.links,
      transports: () => this.transport.transports(),
      letGoDials: () => {
        this.transport.reaching.letGo();
        this.transport.reaching.stopLooking();
      },
      devicesToDial: () => this.transport.devicesToDial(),
      members: () => this.identity.members(),
      dial: (key) => this.dial(key),
      dialKnown: () => this.transport.connections.dialKnown(),
      lookAgain: () => this.lookAgain(),
      busy: () => this.history.transfer.busy(),
      log: (m) => this.o.log(m),
    });
  }

  /** What the workspace's servers say of themselves (serverWord.ts). */
  private serverWordPart(): ServerWord {
    return new ServerWord({
      git: () => this.o.git,
      identity: this.identity,
      hints: () => this.transport.hints,
      isOut: (device) => this.isOut(device),
      can: (device, cap) => this.can(device, cap),
      isServerDevice: (device) => this.isServerDevice(device),
      shown: (link) => this.events.shown?.(link),
    });
  }

  /** Welcoming and being welcomed (welcomes.ts; becomeMember replaces options and events). */
  private welcomesPart(): Welcomes {
    return new Welcomes({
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
      log: (m) => this.o.log(m),
    });
  }

  /** Hearing a device's hello (hearing.ts; becomeMember replaces options and events). */
  private hearingPart(): Hearing {
    return new Hearing({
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
      outTold: (device) => this.membership.outTold(device),
      can: (device, cap) => this.can(device, cap),
      isServerDevice: (device) => this.isServerDevice(device),
      letGo: (link) => this.membership.letGo(link),
      prove: (link, h) => this.hellos.prove(link, h),
      takeRecords: (link, records) => this.takeRecords(link, records),
      welcome: (link, letIn) => this.welcomes.welcome(link, letIn),
      refresh: () => this.refresh(),
      membersChanged: (except) => this.membersChanged(except),
      signingKeyNow: () => this.signingKeyNow(),
      sayLetIn: (link) => this.sayLetIn(link),
      settle: (conn) => this.transport.connections.settle(conn),
      sayHealth: (link) => this.history.transfer.sayHealth(link),
      tellPresence: () => this.transport.reaching.tellPresence(),
      sayAlso: (link) => this.sayAlso(link),
      refsMissed: (link) => void this.history.refsMissed(link).catch((e: Error) => this.logUnlessClosing(e)),
      sayKeys: (link) => this.history.sayKeys(link),
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    });
  }

  /** Each message another device says, handed to what takes it (inbox.ts). */
  private inboxPart(): Inbox {
    return new Inbox({
      spaceKeys: this.history.spaceKeys,
      sealedPacks: this.history.sealedPacks,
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

  /** How far the workspace's policy has settled here (0903). */
  settling(): Promise<Settling> {
    return this.membership.checkpointing.settling();
  }

  /** The writing of the checkpoints (1013) moved off this device (`here` false: passed on to `to`, another of its owner's), or taken up here where there is no writer to wait for; whether done. */
  orderHere(here: boolean, to?: string): Promise<boolean> {
    return here ? this.membership.checkpointing.takeTerm() : this.membership.checkpointing.moveOff(to);
  }

  /** The log begun again by hand (1020): the owner's, on the device that confirms the changes. */
  beginAgain(): Promise<string> {
    return this.membership.checkpointing.beginAgain();
  }

  /** The policy's checkpoints (0903): the first written from the base's order by its carry. */
  get checkpointing() {
    return this.membership.checkpointing;
  }

  /**
   * A device of the workspace, reached under the key its folder had before, says the key it is under now (1040,
   * deviceSwarm.ts): looked for there, where its hello shows it is the device it was (keyBefore.ts). Only for a key in
   * the workspace and not out of it; whoever holds that key is the device.
   */
  private async movedTo(was: string, now: string): Promise<void> {
    if (this.closing || now === this.myKey || this.isOut(was) || this.isOut(now) || this.links.has(now)) return;
    if (!(await this.identity.membersOfRecord()).some((m) => m.key === was)) return;
    this.dial(now);
  }

  /**
   * This folder's key of before says, once, in the records, that its device is under this key now (1040: a `moved`
   * record, signed with the key of before): every device that takes it stops meeting, dialling and listing the key of
   * before (who.ts, DevicesInOut.moved), which is in still for what it signed.
   */
  // TRANSITION(1040, until 0.40): said by a folder carried under the device's one key (carries/device-one-key.ts); the record itself is read for as long as records are.
  private async sayMoved(): Promise<void> {
    const before = this.keyBefore;
    if (!before) return;
    const was = before.publicKey.toString('hex');
    if ((await this.identity.records()).some((r) => r.kind === 'moved' && r.by === was && r.subject === this.myKey && r.workspace === this.ws.id)) return;
    await this.identity.takeRecords([signRecord({ kind: 'moved', workspace: this.ws.id, subject: this.myKey }, before)]);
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
    // A workspace new here is this device under its one key (1040), where its hub keeps one.
    if (this.o.deviceKeyFrom) await takeDeviceKey(this.o.stateDir, this.o.deviceKeyFrom, this.o.keys.file ?? null);
    this.identity.oneKey = !!this.o.deviceKeyFrom;
    const ws = await this.identity.workspace();
    const joinAs = this.o.joinAs;
    if (!ws && !found && !joinAs) throw new Error('This repository is not a workspace shared between devices yet');
    // Joining by a link without the secret: the workspace is known by its id until the welcome brings the secret.
    this.ws = ws ?? (joinAs ? { id: joinAs.id, secret: '', forkedFrom: joinAs.forkedFrom } : await this.identity.found());
    this.key = await this.identity.deviceKey();
    this.keyBefore = await this.identity.deviceKeyBefore();
    if (this.keyBefore?.publicKey.equals(this.key.publicKey)) this.keyBefore = null;
    // Named for every workspace at once (0332): this one takes it, if it had another (renamed while it was closed).
    if (this.o.deviceName && this.o.deviceName !== (await this.identity.deviceName())) await this.identity.setDeviceName(this.o.deviceName);
    this.name = await this.identity.deviceName();
    // Whose this device is: said in this workspace, with their signature. A computer with no identity yet is given one (0066).
    steps.begin('saying whose this device is');
    await this.membership.self.ensurePerson();
    await this.membership.self.syncPerson();
    await this.passPersonKey();
    steps.begin('writing the workspace’s policy down');
    // The policy written down, if there is none: a workspace made now has its own genesis. A device joining writes
    // none: it takes the workspace's.
    if (!ws && found && !joinAs) await this.membership.self.ensureGenesis(true);
    // What the records say, applied, in case a record was kept and this device stopped before applying it.
    steps.begin('reading the workspace’s policy: applying its records');
    await this.identity.reconcile();
    if (!joinAs && !this.o.joining) await this.sayMoved().catch((e: Error) => this.log(`peers: not said yet that this device is under its one key now: ${e.message}`));
    // A beginning of the log held and not gone on under yet, or a move under one that was cut short (1020).
    await this.identity.goOnIfBegun().catch((e: Error) => this.log(`peers: the workspace's log begun again: ${e.message}`));
    steps.begin('reading the workspace’s policy: its records');
    this.gossiping.told(await this.identity.records());
    await this.refresh(steps);
    // Out of the workspace already (removed, or its person taken out): it syncs nothing, as when it takes the record
    // of it (gossip.ts, changed). Every device that reads it as out turns it away (0138); but the removal it holds may
    // be one the others refuse, which only they can tell it, so it looks for them a while before it closes, at each
    // start (1039, 3: closed at once, here and there, it stayed out for good).
    if (!joinAs && !this.o.joining && (await this.identity.removed()).includes(this.myKey)) this.membership.listenOut(() => this.close());
    // The policy's order read, its next checkpoint written on its owner's device (0903): not waited for.
    this.orderChanged();
    if (!(await this.transport.start(steps))) return;
    this.o.log(`peers: this device is ${this.name} (${this.myKey.slice(0, 8)}…) in workspace ${this.ws.id.slice(0, 8)}…`);
    // Joined by a link carrying a key to the workspace's own history (0757): tried as it starts, not only as keys or
    // members change, since a join keeps every record it was given and the device may hear nothing new for a while.
    if (!this.o.joining) void this.history.historyFromLink().catch((e: Error) => this.logUnlessClosing(e));
    if (!this.o.joining) this.history.started();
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

  /** Told when the network can be reached again, or no longer (0985: nodeTransport.ts, onReachable). */
  set onReachable(fn: (() => void) | null) {
    this.transport.onReachable = fn;
  }

  /** The app says the network changed under it (0985): looked up in a moment (nodeTransport.ts, networkChanged). */
  networkChanged(): void {
    this.transport.networkChanged();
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

  /** The workspace's secret on file now (a removal carried it anew, 0916): the topics follow it. Each person in opens it with their own key, as the removal or a device in sealed it (1041): nothing is handed. */
  private async secretChanged(): Promise<void> {
    const ws = await this.identity.workspace();
    if (!ws || ws.secret === this.ws.secret) return;
    this.ws = ws;
    this.o.log('peers: the workspace\'s secret was made anew; finding the devices by the new one');
    await this.retopic();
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

  /** Where a device takes TCP connections (`host:port`), as it said here (a server's: hints.ts); none known, none. */
  tcpOf(key: string): string[] {
    return this.transport.hints.tcp[key] ?? [];
  }

  /** When a device was last connected here (ms since 1970), if ever (kept between runs). */
  lastSeen(key: string): number | null {
    return this.transport.hints.seen[key] ?? null;
  }

  /** When a device not connected since was last found on, with no connection got through to it (ms since 1970, 1157); null where it was not. */
  notReached(key: string): number | null {
    const at = this.transport.notReached.get(key);
    return at && at > (this.lastSeen(key) ?? 0) ? at : null;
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

  /** A joining node's tries to reach a device, and what it saw of the network as lines for Details (nodeTransport.ts). */
  joinSeen(): { tries: readonly Try[]; lines: string[]; here: string[] } {
    return { tries: this.transport.tries, lines: this.transport.seenLines(), here: this.transport.hereLines() };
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
    // A copy (0376) writes no checkpoint until it holds what the device it came from holds (holdsWhatItCameFrom).
    if (this.o.copying) this.membership.awaitRecordsOf([...this.links.values()].filter((l) => l.accepted && !l.closed).map((l) => l.key));
    // Copied, or joined, from a carrier of a sealed workspace alone: none of its history here yet, which comes from the
    // sealed packs (0757); what this device passes on of its person's revocations waits for it (0830, awaitHistory).
    // So too where the workspace's history is here but a space its person reads is not (0863): copied from a member,
    // who carries it sealed, a recovery's cutoff said before it came would void all the lost devices wrote in it.
    if (this.o.copying || this.o.joining) {
      const { policy, me } = await this.policy();
      if (policy.sealed) {
        const held = new Set((await this.o.git.refs(SPACES)).map((r) => spaceOfRef(r.name)));
        const spaces = me ? [...policy.spaces.keys()].filter((s) => policy.mayRead(me, s) && !held.has(s)) : [];
        if (!(await branchTips(this.o.git)).length || spaces.length) {
          this.membership.awaitHistory(() => void this.historyCame().catch((e: Error) => this.logUnlessClosing(e)), spaces);
        }
      }
    }
    Object.assign(this.o, o, { joining: false, copying: false, ticket: undefined });
    this.events = events;
    this.history.followSetting();
    await this.saysWhose();
    // The members the join learned of: just paired, so dialled.
    for (const m of await this.identity.members()) this.dial(m.key);
    // How it merges, and the records, which the join's hello did not carry.
    await this.membersChanged();
    // The key in the link it joined by, tried now as at a start (start): it may hear nothing new for a while.
    void this.history.historyFromLink().catch((e: Error) => this.logUnlessClosing(e));
    for (const link of [...this.links.values()]) {
      if (link.accepted) this.sayLetIn(link);
      else {
        // Heard in the link's turn (1000 S2), as any hello is: beside one it says meanwhile, each would let it in. One
        // whose first hello is being heard now, too, which may have found this device joining still: not waited for.
        const waiting = () => link.state.at === 'joining' || link.state.at === 'proving';
        const known = waiting();
        const heard = link.turn(async () => {
          if (waiting() && link.hello) await this.hearing.hello(link, link.hello);
        }, (e) => this.o.log(`peers: ${e.message}`));
        if (known) await heard;
      }
    }
    // Links made while it joined, not let in: given their while again from now (0970), as their first passed while it
    // joined, when none is closed (else kept open for as long as the other end kept them up).
    for (const link of [...this.links.values()]) if (!link.accepted && !link.closed) this.letInWithin(() => link);
    this.transport.reaching.tellPresence();
    await this.retopic();
    this.lookAgain();
  }

  /** The events each link was last told let in to (sayLetIn): a joining node's are replaced as it goes on (becomeMember). */
  private readonly toldLetIn = new WeakMap<PeerLink, NodeEvents>();

  /** A device let in, told to the events as they are now, once each: as it is let in, and to those a joining node goes on with. */
  private sayLetIn(link: PeerLink): void {
    if (this.toldLetIn.get(link) === this.events) return;
    this.toldLetIn.set(link, this.events);
    this.events.accepted?.(link);
  }

  /** A branch brought in (bringing.ts): a copy waiting for its history (awaitHistory) has some of it. */
  historyBrought(): void {
    this.membership.historyBrought();
  }

  /** A space's history brought in (bringing.ts): a copy waiting for the spaces its person reads (awaitHistory) has one. */
  spaceBrought(space: string): void {
    this.membership.spaceBrought(space);
  }

  /**
   * The wait for a copy's history over (awaitHistory): it holds the workspace now, and says what it held back, its
   * revocations with the commits it has (0830).
   */
  async historyCame(): Promise<void> {
    if (!this.membership.historyCame() || this.closing) return;
    if (await this.saysWhose()) await this.membersChanged();
    // And the revocations its person's other workspaces here have, held back until now (carry).
    this.o.whoseChanged?.();
  }

  /** Whose this device is said where that changed, and a join that waited for it made (welcomes.ts, joinAgain). Whether either was. */
  private async saysWhose(): Promise<boolean> {
    const said = await this.membership.self.syncPerson();
    return (await this.welcomes.joinAgain()) || said;
  }

  /** The commits this device's branches, and the spaces it holds, are at, apart: a cutoff's heads (0066, 1000 A1). */
  tipsApart(): Promise<TipsApart> {
    return tipsApart(this.o.git);
  }

  /**
   * A removal's cutoff made here (0066, 0959): the commits this device has, the spaces' apart (1000 A1), and the spaces of
   * `person`'s it holds nothing of (null: of no one's, a server's key). None from a copy that does not hold the
   * workspace yet (joining, copying, waiting for its history), as for revocations (self.ts, 0806): of the little it has,
   * its cutoff would void all the person did (1013, the review's 13). The removal is refused, to be made once it is here.
   */
  async cutoffFor(person: string | null): Promise<{ cutoff: string[]; inSpaces: string[]; open?: string[] }> {
    if (!this.membership.holdsWorkspace()) throw new HttpError(409, STILL_ARRIVING);
    return cutoffHere(this.o.git, (await this.policy()).policy, person);
  }

  /**
   * Say the cutoff of each space a removal left to its readers (0959) that this device holds and its person reads, where
   * no reader has yet: its tips here. Not while it does not hold the workspace yet (joining, copying), as for revocations.
   */
  private async sayCutoffs(): Promise<void> {
    if (this.closing || !this.membership.holdsWorkspace()) return;
    const { policy, me } = await this.policy();
    const say = cutoffsToSay(policy, me, await heldSpaces(this.o.git));
    if (!say.length) return;
    const key = await this.signingKeyNow();
    for (const c of say) await this.identity.makePolicy({ t: 'cutoff', ...c }, key);
    this.o.log(`peers: said what still counts of someone removed in ${say.length === 1 ? 'a space' : `${say.length} spaces`} they read`);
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
    if (await this.saysWhose()) void this.membersChanged().catch(() => undefined);
    return this.signingKeyNow();
  }

  /** Whether a device's person may change a file, as the gate will judge it, in the space it is in (access.ts, mayWrite). */
  mayWrite(device: string, path: string, space: string | null, beside?: boolean): boolean {
    return this.membership.access.mayWrite(device, path, space, beside);
  }

  /** The policy who may do what is asked of now (mayWrite): another once it has changed; null before it is first read. */
  get policyVersion(): string | null {
    return this.membership.access.policy?.version ?? null;
  }

  /** Whether a device (this one too) is a server's, as the policy said when the members last changed (0099). */
  isServerDevice(device: string): boolean {
    return this.membership.access.isServerDevice(device);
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
  serversLeftBehind(release: { protocol: number; min: number }): Promise<{ key: string; server: string | null; name: string; release: string | null }[]> {
    return this.serverWord.serversLeftBehind(release);
  }

  /** A round of keeping past versions now (0769: the versions opened lately let go of at once), done when it is. */
  pastVersionsRound(): Promise<void> {
    return this.history.pastVersionsRound();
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
   * Whether this device reads itself as out and listens still (nodeMembership.ts, listenOut): meanwhile nothing of its
   * own is served to any device (fetches), sent it (rooms' edits) or said to it (where its branches are).
   */
  listeningOut(): boolean {
    return this.membership.listensOut;
  }

  /**
   * Read the removed devices again (after a change), and tell git which keys sign for which devices (nodeMembership.ts,
   * refresh); then the history told the policy was read (what is sealed since, its chains begun: nodeHistory.ts, policyRead).
   */
  async refresh(steps?: StepTimer): Promise<void> {
    await this.membership.refresh(steps);
    this.history.policyRead();
  }

  /**
   * Whether a device asking for this workspace on a connection is told it is held here (1040's sixth decision;
   * asking.ts): a device in it, as the records say, or one that was (it is told it is out, as ever: what it asks by,
   * it knew); one showing the workspace's secret, its key of before, or an invite link that lets someone in. Joining, anyone: this device
   * knows no one yet. Anyone else hears nothing.
   */
  async mayAsk(key: string, shown: Shown | undefined): Promise<boolean> {
    if (this.closing) return false;
    if (this.joining) return true;
    if ((await this.identity.membersOfRecord()).some((m) => m.key === key) || (await this.identity.removed()).includes(key)) return true;
    // Or one that shows it knows the secret, as only a device in does (0136): its records may not have come yet.
    if (this.ws.secret && belongs(this.ws.secret, key, this.myKey, shown?.belongs)) return true;
    return (await this.hearing.wasInBy(key, shown?.was)) || this.membership.admission.holdsLink(key, shown ?? {});
  }

  /** This workspace's tag on a connection with a device (1040; link.ts, linkTag; asking.ts). */
  tags(key: string): string[] {
    return [linkTag(this.ws.id, this.myKey, key)];
  }

  /**
   * A link on a connection, to the device whose it is (`key`), on the channels of `tag`, as the two ends agreed on it
   * (asking.ts). `letGo`: called once the link is gone;
   * the connection is closed by whoever shares it out, once no workspace holds it (the device's swarm, deviceSwarm.ts;
   * one of this node's own, connections.ts). A Kuraa of before 1040 opens the channel by its name alone: answered so
   * (`before`), for the two to hear in their hellos why they do not sync.
   */
  private linkUp(conn: SwarmConnection, key: string, letGo: () => void, tag: string, before = false): void {
    // A new connection to a device replaces its link: what was going on the old one is cut (0901), said where it was.
    const old = this.links.get(key);
    if (old && !old.closed && old.accepted && old.openStreams > 0) this.o.log(`peers: ${old.remote ?? `${key.slice(0, 8)}…`} connected again; ${old.openStreams} stream${old.openStreams === 1 ? '' : 's'} on the connection before cut`);
    old?.close();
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
    // on a server, sooner. While this device joins, not: given its while again once it is in (becomeMember).
    // The timer reads `made.link`, not `link`: where making the link throws (a connection gone already), `link` is never
    // set, and reading it as the timer fires would throw in the timer, uncaught, and end the host.
    const made: { link?: PeerLink } = {};
    const helloTimer = this.letInWithin(() => made.link);
    const link: PeerLink = new PeerLink(conn, () => {
      clearTimeout(helloTimer);
      if (this.links.get(key) === link) this.links.delete(key);
      // Hyperswarm may connect to it again (its firewall refused it while this link was open).
      if (!this.closing && !this.live(key)) this.unban(key);
      // A link of this node's own gone (the local network, TCP, a tunnel), which kept it from the connection the device's
      // swarm has to that device, if it has one (deviceSwarm.ts): taken now, not at the next dial.
      if (!this.closing && !this.live(key) && this.transport.connections.isOwn(conn)) this.transport.swarm?.offer(key);
      if (!link.accepted || this.closing) return;
      this.transport.hints.seen[key] = Date.now();
      this.transport.hintsStore.save();
      this.events.closed?.(link);
      // Gone: the others hear it, and the workspace is looked up again in a moment (0985), then on the schedule. Where one
      // of the two told the other to go, on the schedule alone (1032): in a moment, it would be told so again.
      this.transport.reaching.tellPresence();
      if (link.refused) this.transport.reaching.lookOn(key);
      else this.transport.lookSoon();
    }, {
      // Joining: its welcome, and all its records, come from a device it has not let in yet (welcomed): as much as they
      // may be, and no more (0807); and only while it joins (0970), not on a link made then and still open after.
      beforeLetIn: () => (this.o.joining ? JOINING_BEFORE_LET_IN : BEFORE_LET_IN),
      log: (m) => this.o.log(m),
      budget: this.budget,
      traffic: this.trafficWith(key),
      tag: before ? '' : tag,
      release: () => {
        // The device is out of this workspace, and this workspace's pack logs were carried on the connection
        // (sealedPacks.ts): closed, as Corestore is taken off a connection only as it closes, so it is carried them no
        // longer. The other workspaces the two share connect again. Not for a link that closed otherwise (the other
        // end's node closing to go on as another, a link made again): its connection goes on as before.
        if (!this.closing && this.isOut(key) && this.history.sealedPacks.carriesOn(conn)) return void conn.destroy();
        letGo();
      },
    });
    made.link = link;
    this.links.set(key, link);
    // Joining: said in the join's report (0996), with the way it came.
    this.o.report?.saw(`${key.slice(0, 8)}… connected${link.way ? ` (${link.way})` : ''}`);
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
   * A link closed where it is not let in within a while (HELLO_MS; a server's, SERVER_HELLO_MS), unless this device is
   * joining then: the timer, cleared where the link closes first.
   */
  private letInWithin(link: () => PeerLink | undefined): NodeJS.Timeout {
    const timer = setTimeout(() => {
      const l = link();
      if (l && !l.accepted && !l.closed && !this.o.joining) l.close();
    }, this.can(this.myKey, 'exposed') ? SERVER_HELLO_MS : HELLO_MS);
    timer.unref();
    return timer;
  }

  /**
   * A hello for a device (hellos.ts, helloFor): as the node sends it at connecting, after a change and once the
   * network is known, and as the tests ask for it.
   */
  private helloFor(link: PeerLink, same?: { heads: Record<string, string>; spaces: Ref[]; data: Record<string, string>; digest: string; refsSeq: number } | null, proving = false): Promise<ControlMessage> {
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
    await this.membership.recordsTaken(link);
    this.orderChanged();
  }

  /** The policy's order read again, its next checkpoint written where this device may (0903): after records taken or made here. */
  private orderChanged(): void {
    this.membership.settle();
  }

  /**
   * The members changed: tell the other devices (not `except`, which told this
   * one) the records taken or made here since, and a new hello (gossip.ts, membersChanged).
   */
  membersChanged(except?: PeerLink): Promise<void> {
    this.orderChanged();
    this.history.membersChanged();
    this.passKeyOn();
    return this.gossiping.membersChanged(except);
  }

  /**
   * After a recovery with the backup key in hand (`backups`: 0806, 1041): the key this person had opened with it and kept
   * as one of before, so what was sealed for them (the workspace's secret, its sealed spaces' keys) opens here. Whether
   * it opened, as 1 or 0.
   */
  async reopenWith(backups: SigningKey[]): Promise<number> {
    if (!(await this.membership.self.recoverPersonKey(backups))) return 0;
    this.passKeyOn();
    return 1;
  }

  /** Whether this device waits for its person's own key (1041: self.ts). */
  ownKeyAwaited(): boolean {
    return this.membership.self.waits;
  }

  /** Whether this device's person's own key is still to be named, and where (1041: self.ts). */
  ownKeyOwed(): 'here' | 'elsewhere' | 'server' | null {
    return this.membership.self.owed;
  }

  /** What this workspace has of this device's person's devices (1041: Identity.saidOf), for their other workspaces here. */
  async yoursSaid(): Promise<MemberRecord[]> {
    const me = await this.membership.self.me();
    return me && !this.closing ? this.identity.saidOf(me.id) : [];
  }

  /** What this device's person's other workspaces here have of their devices, said in this one (1041: keyRecords.ts, carry), and told to the devices connected. */
  async carry(theirs: MemberRecord[]): Promise<void> {
    const me = await this.membership.self.me();
    if (me && !this.closing && (await this.identity.carry(me.id, theirs, this.membership.holdsWorkspace() ? () => this.tipsApart() : null))) await this.membersChanged();
  }

  /** The person's own key taken or passed on (passPersonKey), not waited for; what it made told to the devices connected. */
  private passKeyOn(): void {
    if (this.closing) return;
    this.o.whoseChanged?.();
    void this.passPersonKey().then((passed) => (passed && !this.closing ? this.gossiping.membersChanged() : undefined)).catch((e: Error) => this.logUnlessClosing(e));
  }

  /** The person's own key being passed on (passPersonKey), and whether the records changed meanwhile. */
  private passingKey: Promise<boolean> | null = null;
  private passKeyAgain = false;

  /**
   * This device's person's own sealing key (1041) taken here where the workspace has it sealed to this device, and sealed
   * to each device of theirs here that lacks it (self.ts): as this device starts in the workspace, and as its records
   * change. One at a time; whether any record was made.
   */
  private passPersonKey(): Promise<boolean> {
    if (this.passingKey) {
      this.passKeyAgain = true;
      return this.passingKey;
    }
    this.passingKey = (async () => {
      let passed = false;
      try {
        do {
          this.passKeyAgain = false;
          passed = (await this.membership.self.passPersonKey()) || passed;
          // What is sealed to that key opens from now on.
          await this.identity.openSecret();
          void this.spaceKeys.sealToNamed().catch((e: Error) => this.logUnlessClosing(e));
          if (this.membership.self.keyTaken()) this.history.keysChanged();
        } while (this.passKeyAgain && !this.closing);
      } catch (e) {
        this.o.log(`peers: your own key not passed on: ${(e as Error).message}`);
      } finally {
        this.passingKey = null;
      }
      return passed;
    })();
    return this.passingKey;
  }

  /**
   * This device leaves the workspace by its person's own word (Members.leave: Host.fork, goOnIn), and is closed by
   * whoever had it leave once those connected hold what it said (reached). Meanwhile its connections are kept: not cut
   * by making its swarm again under the secret its leaving made anew (nodeTransport.ts, rekey), nor by closing itself
   * as a record it takes says it is out (gossip.ts, changed). Either cut them as it waited, and what it had just said on them.
   * `on` false: its leaving was not said after all (Members.leave: refused), and it is not leaving.
   */
  leaving(on = true): void {
    this.left = on;
  }

  /** Whether this device is leaving the workspace by its person's own word (leaving). */
  private left = false;

  /** Whether the devices connected now hold `made`, records made here as this device leaves (gossip.ts, reached). */
  reached(made: MemberRecord[], ms: number): Promise<{ reached: string[]; not: string[] }> {
    return this.gossiping.reached(made, ms);
  }

  /** Let a paired device fetch (transfer.ts, serveGit): on its link, and as the tests ask for it. */
  private serveGit(link: PeerLink, service: string, protocol: string, stream: Duplex): void {
    this.history.serveGit(link, service, protocol, stream);
  }

  /** The devices keeping whole copies of the history this one can reach now (0756), to mend its own from (0826); null where none. */
  wholeCopySource(): WholeCopies | null {
    return this.history.transfer.versionSource();
  }

  /** The most one fetch brings from now on (0121: a server's node, its first copy made, back to the usual). */
  setMaxFetchBytes(bytes: number): void {
    this.history.transfer.setMaxFetchBytes(bytes);
  }

  /** Fetch a paired device's branches, and the spaces it lets this one fetch (transfer.ts, fetch). Returns whether it worked. */
  fetch(remote: string, o: { progress?: (said: string) => void } = {}): Promise<boolean> {
    return this.history.transfer.fetch(remote, o);
  }

  /** Fetch the device data a paired device has (transfer.ts, fetchData). */
  fetchData(remote: string): Promise<boolean> {
    return this.history.transfer.fetchData(remote);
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

  /** Tell every connected device where this one's branches and device data are, and the spaces each may read (nodeHistory.ts, broadcastRefs). */
  broadcastRefs(heads: Record<string, string>, data: Record<string, string>, refsSeq: number): Promise<void> {
    return this.history.broadcastRefs(heads, data, refsSeq);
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

  /** Before it closes: what this device did last given to a server connected now, or to anyone (nodeHistory.ts, handOver: 1132, 1140). */
  handOver(ms: number, anyone?: boolean): Promise<void> {
    return this.history.handOver(ms, anyone);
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
    // Each waited for CLOSE_STEP_MS at most (1035): one that never ended kept a copy started again from ever syncing.
    const timed = async (step: string, under: Promise<unknown>): Promise<void> => {
      const since = Date.now();
      let timer: NodeJS.Timeout | undefined;
      const ended = await Promise.race([under.then(() => true), new Promise<false>((r) => (timer = setTimeout(() => r(false), CLOSE_STEP_MS)))]);
      clearTimeout(timer);
      if (!ended) this.o.log(`peers: closing: ${step} not done after ${CLOSE_STEP_MS / 1000} s, gone on without`);
      o.took?.(step, Date.now() - since);
    };
    this.membership.close();
    this.history.stop();
    this.transport.reaching.close();
    this.transport.announcing.close();
    this.history.transfer.close();
    this.transport.connections.close();
    this.membership.checkpointing.close();
    await timed('pack logs', this.history.sealedPacks.close().catch((e: Error) => this.o.log(`peers: pack logs: ${e.message}`)));
    this.history.sealedRefs.close();
    if (this.key) this.transport.tunnels.unregister();
    await timed('the local network', this.transport.local?.close() ?? Promise.resolve());
    await this.transport.hintsStore.flush();
    for (const t of this.transport.dialling.values()) clearTimeout(t);
    for (const link of this.links.values()) link.close();
    // Fetches under way end with their links: waited for, so none goes on writing (a pack taken in, its quarantine
    // taken away) once this device is closed.
    await timed('transfers ending', this.history.transfer.settled());
    // And records that had come: written, not after.
    await timed('records being kept', this.identity.written());
    await timed('the relay', this.transport.net.release(this.quitting));
    await timed(this.quitting ? 'the DHT' : 'the DHT, its notices taken back', this.transport.closeSwarm());
    // What a link had brought as it closed is taken after those: waited for too, now that no link can bring more.
    await timed('the last records being kept', this.identity.written());
  }
}
