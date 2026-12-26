// Who is in the workspace, as this device knows it, and what each may do (0028, 0072, 0433, 0504, 0670): whom this
// device is for and the key it signs with (self.ts), who may do what as the records said when the members last changed
// (access.ts), letting a device in by a link (admission.ts), the policy's checkpoints (checkpointing.ts); and the node's own
// reading of them: the devices out, those out only by their person's revocation, the devices that let this one in held
// back until another shows them in still, and a copy's wait for the records of the device it came from before it may
// make a base. The membership and policy part of a workspace's node (node.ts: PeerNode in three, 0792 R6), which it
// reaches through MembershipContext.
import { join } from 'node:path';
import { isThere } from '../base/files.js';
import { writeAllowedSigners } from '../signing.js';
import type { SigningKey } from '../signer.js';
import type { StepTimer } from '../slowSteps.js';
import type { Identity } from './identity.js';
import type { WorkspaceIdentity } from './config.js';
import type { PeerLink } from './link.js';
import { Access } from './access.js';
import { Admission } from './admission.js';
import { Checkpointing } from './checkpointing.js';
import { Self } from './self.js';
import { digestOf } from './gossip.js';
import type { MemberRecord } from './records.js';
import { tipsApart } from './tips.js';
import type { NodeEvents, NodeOptions } from './nodeTypes.js';

/** How long a device found out of the workspace is kept connected, so it hears so first, before it is let go of (letGo). */
const LET_GO_MS = 1000;
/**
 * How long a device that reads itself as out of the workspace goes on listening before it closes (1039, 3): the
 * removal it holds may be one the rest of the workspace refuses (made by an admin already taken out, whose own removal
 * this device has not heard of), and only the devices that read it as in still can send what says so.
 */
export const LISTEN_OUT_MS = 10 * 60_000;
/** How long a copy waits for the records of the device it came from before it may write a checkpoint (holdsWhatItCameFrom). */
const RECORDS_AWAITED_MS = 60_000;
/**
 * How long a copy of a sealed workspace from a carrier waits for its history before it passes its revocations on
 * (awaitHistory), at most; and how long nothing more brought in from the sealed packs says it has come: a log is read as
 * its blocks arrive, and brought in a part at a time.
 */
const HISTORY_AWAITED_MS = 10 * 60_000;
const HISTORY_QUIET_MS = 20_000;

/** What membership and policy reach of the node they are part of (node.ts builds it): each read when asked. */
export interface MembershipContext {
  readonly identity: Identity;
  /** The node's options, as they are when asked (a joining node's change as it goes on as a member: becomeMember). */
  options(): NodeOptions;
  myKey(): string;
  /** What this device is called to its peers. */
  name(): string;
  ws(): WorkspaceIdentity;
  closing(): boolean;
  links(): Map<string, PeerLink>;
  events(): NodeEvents;
  /** A link to the device, not closed (nodeTransport.ts, live). */
  live(key: string): boolean;
  /** Let Hyperswarm connect to a device again (nodeTransport.ts, unban). */
  unban(key: string): void;
  /** What this device remembers of the others (nodeTransport.ts, hints): those of devices out let go of. */
  forget(keys: Iterable<string>): void;
  /** A device that knows not the marker of a sealed workspace let go of (hearing.ts, turnAwayOlder). */
  turnAwayOlder(links: Iterable<PeerLink>): void;
  /** Who is in may have changed (gossip.ts, changed). */
  changed(before: Set<string>, taken: MemberRecord[]): Promise<void>;
  /** A record made here: the devices connected told of it (node.ts, membersChanged). */
  told(): Promise<void>;
  /** A server says how it stands (transfer.ts, sayHealth). */
  sayHealth(): Promise<void>;
  /** A device let in, told where this one's branches are now: what it fetched while held back was refused (node.ts, refsMissed). */
  refsMissed(link: PeerLink): void;
  /** A device's space keys and pack logs said (node.ts, sayKeys). */
  sayKeys(link: PeerLink): void;
  log(m: string): void;
  logUnlessClosing(e: Error): void;
}

export class NodeMembership {
  /** Whom this device is for, and the key it signs with (self.ts). */
  readonly self: Self;
  /** Letting a device in: by a link, one at a time; weighing what a stranger shows (admission.ts). */
  readonly admission: Admission;
  /** The policy's checkpoints (0903): written on the owner's devices, how far settled read on every one. */
  readonly checkpointing: Checkpointing;
  /** Who may do what, as the records said when the members last changed (access.ts). */
  readonly access: Access;
  // Kept for the firewall, which must answer at once; and for links let in before their device was out (isOut).
  removedKeys = new Set<string>();
  /**
   * Devices that let this one in by a link, not its maker nor a server, and not yet shown by another device to be in
   * still (0670: Identity.heldBack): nothing of this device's own is served or sent them meanwhile (heldBack).
   */
  held = new Set<string>();
  /**
   * Of those, devices out only because their own person revoked their key (0433: Identity.mayComeBack): not turned
   * away before their hello, which may show a new key their person vouched for, but out until it does.
   */
  private comingBack = new Set<string>();
  /** Links of devices out of the workspace, to be closed in a moment (letGo). */
  private readonly lettingGo = new WeakSet<PeerLink>();
  /**
   * The devices a copy came from (0376), whose records it waits for before it may make a base (0504), and until when.
   * The copy is made from the records your settings listed, which may be from before the workspace's `base` record; and
   * the device it came from sends its records only once the copy goes on as a member (becomeMember). An owner's device
   * making a base then made a second one, beside the base the workspace already had (seen on CI, yourWorkspaces.test).
   */
  private recordsAwaited: { keys: Set<string>; timer: NodeJS.Timeout } | null = null;
  /**
   * A copy of a sealed workspace from a carrier alone, which starts with none of its history (0757, join.ts), waiting
   * for it (0830): until what it brings in from the sealed packs has gone quiet a while, or long enough has passed, it
   * holds the workspace no more than a copy still copying does (Self, holdsWorkspace), so that the keys it revokes (a
   * recovery's, left behind) are cut after what they wrote, as far as the carrier holds it, not before all of it. So
   * too a copy that has the workspace's history but none of a space its person reads (0863: copied from a member, who
   * carries that space sealed): `spaces`, those still to come; the wait goes quiet only once each has.
   */
  private historyAwaited: { came: () => void; most: NodeJS.Timeout; quiet: NodeJS.Timeout | null; spaces: Set<string> } | null = null;

  /** Whether this device holds the workspace yet: not while it joins or copies it, nor waits for its history (historyAwaited). */
  holdsWorkspace(): boolean {
    const o = this.ctx.options();
    return !o.joining && !o.copying && !this.historyAwaited;
  }

  constructor(private readonly ctx: MembershipContext) {
    const o = () => ctx.options();
    // Whom this device is for and its signing key, and what they reach of this node (becomeMember replaces options).
    this.self = new Self({
      identity: ctx.identity,
      git: () => o().git,
      log: (m) => ctx.log(m),
      name: () => ctx.name(),
      person: () => o().person,
      personMade: () => o().personMade?.(),
      vouched: () => o().vouched,
      signing: () => o().signing,
      revokedFile: () => o().revokedFile,
      keys: () => o().keys,
      tipsApart: () => tipsApart(o().git),
      holdsWorkspace: () => this.holdsWorkspace(),
      unsealed: () => !!o().unsealed,
      sealedRefs: () => !!o().sealedRefs,
    });
    // Letting a device in, and what it reaches of this node.
    this.admission = new Admission({
      identity: ctx.identity,
      closing: () => ctx.closing(),
      myKey: () => ctx.myKey(),
      workspace: () => ctx.ws().id,
      can: (device, cap) => this.access.can(device, cap),
      signingKeyNow: () => this.signingKeyNow(),
      log: (m) => ctx.log(m),
      logUnlessClosing: (e) => ctx.logUnlessClosing(e),
    });
    this.checkpointing = new Checkpointing({
      identity: ctx.identity,
      self: () => ctx.myKey(),
      signing: () => this.signingKeyNow(),
      // Not while joining, nor copying: what this device holds is not the workspace's yet.
      mayWrite: () => !ctx.closing() && !o().joining && !o().copying && this.holdsWhatItCameFrom(),
      told: () => ctx.told(),
      log: (m) => ctx.log(m),
    });
    // Who may do what, and what it reaches of this node, read as it is when asked (becomeMember replaces options).
    this.access = new Access({
      git: () => o().git,
      myKey: () => ctx.myKey(),
      identity: ctx.identity,
      closing: () => ctx.closing(),
      sayHealth: () => ctx.sayHealth(),
      isThere: (path) => isThere(join(o().dir, path)),
    });
  }

  /** This computer's signing key, for its person (self.ts, signingKeyNow). */
  signingKeyNow(): Promise<SigningKey> {
    return this.self.signingKeyNow();
  }

  /** The devices that let this one in held back, as this device last wrote them down (0670), read as the node starts. */
  async readHeld(): Promise<void> {
    this.held = new Set(await this.ctx.identity.heldBack());
  }

  /**
   * Whether a device is out of the workspace (0072: removed, its key dropped or revoked, or its person taken out), as
   * the records said when the members last changed (node.ts, isOut).
   */
  isOut(device: string): boolean {
    return this.removedKeys.has(device);
  }

  /**
   * Whether a device that let this one in is held back (0670: node.ts, heldBack); and every device, while this one
   * reads itself as out and listens (listenOut).
   */
  heldBack(device: string): boolean {
    return this.listening !== null || this.held.has(device);
  }

  /** This device reads itself as out and goes on listening (listenOut): the timer that closes it. */
  private listening: NodeJS.Timeout | null = null;

  /** Whether this device reads itself as out and is listening still (listenOut). */
  get listensOut(): boolean {
    return this.listening !== null;
  }

  /**
   * This device reads itself as out of the workspace (1039, 3). It does not close at once: the removal may be one the
   * others refuse, and a device closed never hears so (it closed again at every start, and stayed out for good). It
   * goes on listening for LISTEN_OUT_MS, every device held back meanwhile (heldBack: nothing of its work served,
   * sent or fetched), so the records that put it right can come from the devices that read it as in. Out in truth,
   * the others turn it away, and it closes then as it did (`close`). In again: backIn.
   */
  listenOut(close: () => Promise<void>): void {
    if (this.listening || this.ctx.closing()) return;
    this.ctx.log(`peers: this device is out of the workspace (removed, or its person taken out); not syncing. It listens ${LISTEN_OUT_MS / 60_000} minutes more, in case the others read otherwise`);
    this.listening = setTimeout(() => {
      this.listening = null;
      void (async () => {
        if (this.ctx.closing() || !(await this.ctx.identity.removed()).includes(this.ctx.myKey())) return;
        this.ctx.log('peers: this device is out of the workspace still; closed');
        await close();
      })().catch((e: Error) => this.ctx.logUnlessClosing(e));
    }, LISTEN_OUT_MS);
    this.listening.unref?.();
  }

  /**
   * This device reads itself as in (again): where it was listening as out (listenOut), it syncs again, and the
   * devices connected are told what they were not while it held them back, as one held back and shown in is
   * (confirmHeld). Asked as the members are read again (refresh).
   */
  private backIn(): void {
    if (!this.listening) return;
    clearTimeout(this.listening);
    this.listening = null;
    this.ctx.log('peers: this device is in the workspace, as the others read it: the removal it held counts for nothing; syncing again');
    for (const l of this.ctx.links().values()) {
      if (!l.accepted || l.closed || this.held.has(l.key) || this.removedKeys.has(l.key)) continue;
      this.ctx.refsMissed(l);
      this.ctx.sayKeys(l);
      this.ctx.events().heldIn?.(l);
    }
  }

  /** Whether a device is out only because its own person revoked its key (0433): it may show a new key. */
  mayComeBack(device: string): boolean {
    return this.comingBack.has(device);
  }

  /** Hold back a device that let this one in (welcomes.ts), until another shows it in still. */
  async holdBack(device: string): Promise<void> {
    if (this.held.has(device)) return;
    this.held.add(device);
    await this.ctx.identity.setHeldBack([...this.held]);
    this.ctx.log(`peers: ${device.slice(0, 8)}… let this device in; nothing of this device's is given it until another device of the workspace shows it is in still`);
  }

  /**
   * Another device of the workspace (`by`) said which records it holds (its hello's digest), and this one now holds
   * the same (its records taken, or the same already): the devices held back are in, as both now say, or out, and let
   * go of already (gossip.ts, changed).
   */
  async confirmHeld(by: PeerLink): Promise<void> {
    if (!this.held.size || !by.accepted || by.closed || this.held.has(by.key) || this.removedKeys.has(by.key)) return;
    const said = by.hello?.workspace === this.ctx.ws().id ? by.hello.digest : undefined;
    if (typeof said !== 'string' || said !== digestOf(await this.ctx.identity.records())) return;
    const out = new Set(await this.ctx.identity.removed());
    for (const k of [...this.held]) {
      this.held.delete(k);
      if (out.has(k)) {
        this.ctx.log(`peers: ${k.slice(0, 8)}…, which let this device in, is out of the workspace, as ${by.remote ?? by.key.slice(0, 8)} shows: nothing of this device's was given it`);
        continue;
      }
      this.ctx.log(`peers: ${k.slice(0, 8)}…, which let this device in, is in the workspace still, as ${by.remote ?? by.key.slice(0, 8)} shows`);
      // Told where this device's branches are now: what it fetched meanwhile was refused (transfer.ts).
      const l = this.ctx.links().get(k);
      if (l?.accepted && !l.closed) {
        this.ctx.refsMissed(l);
        // And, in a sealed workspace, the space keys and pack logs held from it meanwhile (sayKeys).
        this.ctx.sayKeys(l);
        this.ctx.events().heldIn?.(l);
      }
    }
    await this.ctx.identity.setHeldBack([...this.held]);
  }

  /**
   * A link of a device out of the workspace: closed in a moment (LET_GO_MS), so it
   * hears first that it is out (one reached only through this device would never
   * hear otherwise); once only, however often its removal is said.
   */
  letGo(link: PeerLink): void {
    if (this.lettingGo.has(link)) return;
    this.lettingGo.add(link);
    setTimeout(() => link.close(), LET_GO_MS).unref();
  }

  /** Read the removed devices again (after a change), and tell git which keys sign for which devices. */
  async refresh(steps?: StepTimer): Promise<void> {
    // Its parts timed where it is a part of starting (0726: a phone's start, 0.4–0.95 s in this, said by part).
    steps?.begin('reading the workspace’s policy: who is out');
    this.removedKeys = new Set(await this.ctx.identity.removed());
    // In, where this device had read itself as out and was listening (1039, 3): it syncs again.
    if (!this.removedKeys.has(this.ctx.myKey())) this.backIn();
    // Out only by their own person's revocation (0433): Hyperswarm may connect to them again, which it banned while
    // its firewall refused them, so a device that signs with a new key now can show it.
    const before = this.comingBack;
    this.comingBack = await this.ctx.identity.mayComeBack();
    for (const k of this.comingBack) if (!before.has(k) && !this.ctx.live(k)) this.ctx.unban(k);
    // What is remembered of removed devices: let go of.
    this.ctx.forget(this.removedKeys);
    steps?.begin('reading the workspace’s policy: what each may do');
    await this.access.update().catch((e: Error) => this.ctx.log(`peers: could not read the workspace's policy: ${e.message}`));
    // Sealed since (0073, *Decided* 15): a device linked that does not know the marker let go.
    this.ctx.turnAwayOlder(this.ctx.links().values());
    // A server of a sealed workspace (0073, step 4): a carrier, which lets go of every space it held.
    if (this.readsNoSpace()) this.ctx.events().carrying?.();
    // A server of a workspace not sealed, some of whose spaces are (0938): those it held let go of.
    else if (this.access.policy?.someSealed && this.access.isServerDevice(this.ctx.myKey())) this.ctx.events().carryingSome?.();
    steps?.begin('reading the workspace’s policy: who signs commits');
    // The keys commits here are signed with, named by their person (or device), as git checks them.
    const signers: { name: string; key: string }[] = [];
    for (const d of [{ key: this.ctx.myKey(), name: this.ctx.name() }, ...(await this.ctx.identity.membersOfRecord())]) {
      const key = await this.ctx.identity.signingKeyOf(d.key);
      if (key) signers.push({ name: (await this.ctx.identity.personOf(key))?.name || d.name, key });
    }
    const o = this.ctx.options();
    await writeAllowedSigners(o.git, join(o.stateDir, 'allowed_signers'), signers).catch((e: Error) => this.ctx.log(`peers: allowed signers: ${e.message}`));
  }

  /**
   * Whether to turn a device away before it says anything: a removed one. Only
   * devices that know the workspace's secret find it at all; any other device
   * not paired is turned away after its hello, unless it brings an invite link,
   * or shows it knows the secret and then what shows it is in (0136: prove).
   * Not one out only because its own person revoked its key (0433): it may show
   * a new key, as a device not known to be in does (hello).
   */
  refuse(key: string): boolean {
    // One removed is heard once more, to be told so (1040: toldOut), then turned away unheard.
    return this.ctx.closing() || (this.removedKeys.has(key) && !this.comingBack.has(key) && this.toldOut.has(key));
  }

  /**
   * The devices removed that this one has told so since it started (1040). A device is under its own key on the DHT,
   * so one removed while it was off reaches the others still, and its connection shows it holds that key: it is told
   * it was removed, with the records that say its key was revoked where that is why (hearing.ts, judged), and from
   * then on turned away before its hello, as before.
   */
  private readonly toldOut = new Set<string>();

  /** A device removed was told so (toldOut). */
  outTold(key: string): void {
    this.toldOut.add(key);
  }

  /** Whether this device reads no space: a server of a sealed workspace (0073, step 4), a carrier of their packs. */
  readsNoSpace(): boolean {
    return !!this.access.policy?.sealed && this.access.isServerDevice(this.ctx.myKey());
  }

  /** The records a device sent taken: a copy waiting for them (awaitRecordsOf) waits no more once it holds the same. */
  async recordsTaken(link: PeerLink): Promise<void> {
    if (this.recordsAwaited && this.recordsAwaited.keys.has(link.key) && typeof link.hello?.digest === 'string' && link.hello.digest === digestOf(await this.ctx.identity.records())) this.recordsAwaited.keys.clear();
  }

  /**
   * Records compared with a device in the workspace: it holds the same, or none this device lacks (gossip.ts,
   * sameRecords; not after each part of the records it sends, as a large log comes in several: the second full
   * audit). Whom a log from before protocol 34 has met is noted (Identity.metAll).
   */
  async compared(link: PeerLink): Promise<void> {
    if (!link.accepted || link.closed || link.hello?.workspace !== this.ctx.ws().id) return;
    await this.ctx.identity.metNow(link.key);
  }

  /** The policy's order read again, and its next checkpoint written where this device may (0903): after records taken or made here. */
  settle(): void {
    if (!this.ctx.closing()) this.checkpointing.changed();
  }

  /** A copy (0376) writes no checkpoint until it holds what these devices, the ones it came from, hold (holdsWhatItCameFrom). */
  awaitRecordsOf(keys: string[]): void {
    if (!keys.length) return;
    const timer = setTimeout(() => {
      this.recordsAwaited = null;
      this.settle();
    }, RECORDS_AWAITED_MS);
    timer.unref?.();
    this.recordsAwaited = { keys: new Set(keys), timer };
  }

  /**
   * Whether a checkpoint may be written here: not by a copy until it holds the records of a device it came from (its
   * hello's digest the same as this one's), unless all of them have gone, or a while has passed: then as any device of
   * the owner's. Else a copy made from records listed before the chain began would begin a chain of its own beside it.
   */
  private holdsWhatItCameFrom(): boolean {
    const w = this.recordsAwaited;
    if (!w) return true;
    if (w.keys.size && [...w.keys].some((k) => { const l = this.ctx.links().get(k); return !!l && l.accepted && !l.closed; })) return false;
    clearTimeout(w.timer);
    this.recordsAwaited = null;
    return true;
  }

  /**
   * A copy that starts with none of its history, or none of the spaces its person reads (`spaces`), waits for it
   * (historyAwaited); `came`, called when it comes or the wait ends. With the workspace's history here already and only
   * spaces to come, it goes quiet as the last of them comes.
   */
  awaitHistory(came: () => void, spaces: Iterable<string> = []): void {
    this.historyCame();
    const most = setTimeout(came, HISTORY_AWAITED_MS);
    most.unref?.();
    this.historyAwaited = { came, most, quiet: null, spaces: new Set(spaces) };
  }

  /** Some of its history brought in: come once nothing more is, a while, and no space it waits for is still to come. */
  historyBrought(): void {
    const w = this.historyAwaited;
    if (!w || w.spaces.size) return;
    if (w.quiet) clearTimeout(w.quiet);
    w.quiet = setTimeout(w.came, HISTORY_QUIET_MS);
    w.quiet.unref?.();
  }

  /** A space's history brought in (0863): one the wait was for no longer to come; the last, and it goes quiet. */
  spaceBrought(space: string): void {
    const w = this.historyAwaited;
    if (!w || !w.spaces.delete(space)) return;
    this.historyBrought();
  }

  /** Its history come, or the wait over: whether it was waited for. */
  historyCame(): boolean {
    const w = this.historyAwaited;
    if (!w) return false;
    clearTimeout(w.most);
    if (w.quiet) clearTimeout(w.quiet);
    this.historyAwaited = null;
    return true;
  }

  /** The node closing: no checkpoint written when the wait for a copy's records ends; no wait for history. */
  close(): void {
    if (this.listening) clearTimeout(this.listening);
    this.listening = null;
    if (this.recordsAwaited) clearTimeout(this.recordsAwaited.timer);
    this.historyCame();
  }
}
