// A device's hello heard (0028, 0071, 0072, 0099, 0121, 0136, 0155, 0293, 0368, 0400, 0433, 0674): what it says of itself
// kept (its release, its offers, where it can be woken, a server's protocols), another protocol turned away, a device
// let in already heard again, and one not let in yet judged: a member, a fork's, one showing it is in, one let in a
// moment ago, or one bringing an invite link, let in one at a time; else turned away, saying why. Part of a
// workspace's node (node.ts), which it reaches through HearingContext.
import type { Capability } from './policy.js';
import type { Member, WorkspaceIdentity } from './config.js';
import type { Identity } from './identity.js';
import type { Access } from './access.js';
import type { Admission } from './admission.js';
import type { Gossip } from './gossip.js';
import type { Hints, HintsStore } from './hints.js';
import type { Saying } from './saying.js';
import type { NodeEvents } from './nodeTypes.js';
import { MAX_PROOF } from './identity.js';
import { belongs } from './topics.js';
import { wasShown } from './keyBefore.js';
import { isVersion, heardNewerProtocol, heardRelease } from './versions.js';
import { minProtocolFor, PROTOCOL, protocolsMeet, readHeads, type ControlMessage, type PeerLink, type RefusalCode } from './link.js';
import type { Awaited } from './linkState.js';
import { saidByPeer } from './said.js';
import { LET_IN_AGAIN, NOT_MINE_TO_LET_IN, POLICY_AWAITED, REMOVED, SERVER_ONE_PERSON } from './inviting.js';
import type { SigningKey } from '../signer.js';
import type { LetIn } from './policyOps.js';

/** The most devices of another kuraa version remembered (versions), so one that keeps connecting cannot grow it. */
const MAX_VERSIONS = 256;

/** The most lines an hour on devices turned away (turnAway): anyone who can connect is (0112). */
const TURNED_AWAY_LINES = 20;
/** The most devices turned away remembered, each with what was said of it. */
const MAX_TURNED_AWAY = 256;

/** A bye's reason to a device out of the workspace. */
/** A bye's reason where this device is older than the other: said from the sender's side, as it goes. */
const THEY_ARE_OLDER = 'the other device runs an older kuraa: update that one to sync';
/** Where the sender is the older. */
const I_AM_OLDER = 'this device runs an older kuraa: update it to sync';

/**
 * A bye's reason as the device that gets it says it: a bye says "this device" and "the other device" from its sender's
 * side, and shown as it came, a device joining by a link told "the other device runs an older kuraa" sought the update
 * on the device the link came from, not on itself. Any other reason is left as it came.
 */
export function byeHeardHere(reason: string): string {
  if (reason === THEY_ARE_OLDER) return 'this device runs an older Kuraa: update it to sync';
  if (reason === I_AM_OLDER) return 'the other device runs an older Kuraa: update that one to sync';
  return reason;
}

/** The code of a reason this device turns another away with: from its own words, as it sends them (bye). */
function codeOf(reason: string): RefusalCode | undefined {
  if (reason === THEY_ARE_OLDER || reason === I_AM_OLDER) return 'older';
  if (reason.includes(NOT_MINE_TO_LET_IN)) return 'others';
  if (reason.includes(SERVER_ONE_PERSON)) return 'server-one';
  if (reason.includes(LET_IN_AGAIN)) return 'again';
  if (reason.includes(POLICY_AWAITED)) return 'awaited';
  if (reason.includes(REMOVED)) return 'removed';
  return undefined;
}

/**
 * The most hellos taken from a device not let in yet (0225: a stranger's tens of thousands, each heard, in the moment
 * before its link closed): its first, the one with what shows it is in (prove), and what it says again as it learns
 * more meanwhile, twice over. Past them, the link is closed.
 */
const MAX_HELLOS_WAITING = 8;

type Hello = Extract<ControlMessage, { type: 'hello' }>;

/** What hearing a hello reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface HearingContext {
  readonly identity: Identity;
  /** Who may do what (access.ts), letting a device in (admission.ts), who is in passed on (gossip.ts). */
  readonly access: Access;
  readonly admission: Admission;
  readonly gossiping: Gossip;
  /** What this device remembers of the others (hints.ts), as it is now, and the store keeping it. */
  readonly hintsStore: HintsStore;
  hints(): Hints;
  /** What this device says of itself as it changes, and the phones it may wake (saying.ts). */
  readonly saying: Saying;
  ws(): WorkspaceIdentity;
  myKey(): string;
  events(): NodeEvents;
  /** NodeOptions.joining and ticket, as they are now (becomeMember replaces them). */
  joining(): boolean;
  ticket(): string | undefined;
  /** Whether a device is out of the workspace (node.ts, isOut), and out only by its own person's revocation (0433). */
  isOut(device: string): boolean;
  mayComeBack(device: string): boolean;
  /** A device removed was told so (nodeMembership.ts, toldOut): turned away unheard from then on. */
  outTold(device: string): void;
  /** What a device does by its kind, and whether it is a server's (access.ts). */
  can(device: string, cap: Capability): boolean;
  isServerDevice(device: string): boolean;
  /** A link of a device out of the workspace, closed in a moment (nodeMembership.ts, letGo). */
  letGo(link: PeerLink): void;
  /** What shows this device is in, said to a device that asked (hellos.ts, prove). */
  prove(link: PeerLink, h: Hello): Promise<void>;
  /** Signed records taken (node.ts, takeRecords). */
  takeRecords(link: PeerLink, records: unknown[]): Promise<void>;
  /** A device let in by a link, welcomed (welcomes.ts). */
  welcome(link: PeerLink, letIn?: LetIn | null): Promise<void>;
  /** The removed devices read again (node.ts, refresh). */
  refresh(): Promise<void>;
  membersChanged(except?: PeerLink): Promise<void>;
  /** Say what this device holds of the space keys its person reads (0073, spaceKeyring.ts). */
  sayKeys(link: PeerLink): void;
  signingKeyNow(): Promise<SigningKey>;
  /** A link let in: the listener counts it no longer (connections.ts, settle). */
  settle(conn: PeerLink['conn']): void;
  /** A device let in, told to the node's events: once on a link (node.ts, sayLetIn). */
  sayLetIn(link: PeerLink): void;
  /** A server's health said to a device let in (transfer.ts, sayHealth). */
  sayHealth(link: PeerLink): Promise<void>;
  /** Tell the devices connected here whom this one is connected to (reach.ts). */
  tellPresence(): void;
  /** Tell a device which of this computer's other workspaces it is in (tunnels.ts, sayAlso). */
  sayAlso(link: PeerLink): void;
  /** Where this device's branches are, told a device let in that missed their moving while it was not (nodeHistory.ts, refsMissed). */
  refsMissed(link: PeerLink): void;
  log(m: string): void;
  logUnlessClosing(e: Error): void;
}

export class Hearing {
  /** Devices met that speak another protocol (PROTOCOL), and which: they do not sync until updated. */
  readonly versions = new Map<string, number>();
  /**
   * The release of kuraa each member's device last said it runs (0155), as its hello said it: shown, never
   * acted on but as versionNews says. A member's alone (anyone can say hello), so it is as long as the members.
   */
  readonly releases = new Map<string, string>();
  /** Hellos taken from each link not let in yet (MAX_HELLOS_WAITING). */
  private readonly hellosWaiting = new WeakMap<PeerLink, number>();
  /** The protocol each link's hello said. */
  private readonly protocols = new WeakMap<PeerLink, number>();

  /**
   * The workspace sealed while devices that do not know the marker were linked (0073, *Decided* 15): each let go, with
   * a bye that says why; a hello from it again is turned away as it comes.
   */
  turnAwayOlder(links: Iterable<PeerLink>): void {
    // Reached by nothing while MIN_PROTOCOL is PROTOCOL (1000 S7, Not decided 2: the owner keeps the floor there for
    // now): a device under a workspace's floor was turned away at its hello. Kept for the day the floor is lowered again.
    // Or some of its spaces sealed (0938): an older device would send them to its servers plain.
    const policy = this.ctx.access.policy;
    if (!policy?.someSealed) return;
    for (const link of links) {
      const theirs = this.protocols.get(link);
      if (theirs === undefined || theirs >= minProtocolFor(policy.sealed, policy.sealedRefs, true) || link.state.at === 'turned-away' || link.closed) continue;
      this.ctx.log(`peers: ${link.key.slice(0, 8)}… runs an older kuraa, which a workspace with sealed files does not sync with until it is updated`);
      this.bye(link, THEY_ARE_OLDER);
    }
  }

  /**
   * A device told to go, and said in this device's log (1032): the other's says it was turned away, and this one, which
   * knows why, said nothing. Once for each device and reason, until it is let in; and so many an hour at most, as
   * strangers are turned away too.
   */
  private turnAway(link: PeerLink, h: Hello, reason: string): void {
    if (this.turnedAway.get(link.key) !== reason) {
      const now = Date.now();
      this.turnedAwaySaid = this.turnedAwaySaid.filter((t) => t > now - 3600_000);
      if (this.turnedAwaySaid.length < TURNED_AWAY_LINES) {
        this.turnedAwaySaid.push(now);
        this.turnedAway.delete(link.key);
        this.turnedAway.set(link.key, reason);
        if (this.turnedAway.size > MAX_TURNED_AWAY) this.turnedAway.delete(this.turnedAway.keys().next().value!);
        this.ctx.log(`peers: turned ${saidByPeer(h.name ?? 'a device')} (${link.key.slice(0, 8)}…) away: ${saidByPeer(reason)}`);
      }
    }
    this.bye(link, reason);
  }

  /** Why each device turned away was, as the log says it, until it is let in; and when each line was said (turnAway). */
  private readonly turnedAway = new Map<string, string>();
  private turnedAwaySaid: number[] = [];

  /** Told to go, and why, and closed in a moment: told nothing more (prove), and nothing more taken from it (inbox.ts). */
  private bye(link: PeerLink, reason: string): void {
    const code = codeOf(reason);
    link.send({ type: 'bye', reason, ...(code ? { code } : {}) });
    link.turnedAway();
    setTimeout(() => link.close(), 100);
  }

  /**
   * The proofs being weighed now, by device: a device connected twice at once (each end dialling the other) proves
   * itself on each link, and its second proof, within a second of the first (mayWeigh), was turned away as not in
   * while the first was still being weighed: a copy from this device (copyFromDevice) stopped at that bye for good.
   * The second waits for the first's weighing, and is judged by what it found.
   */
  private readonly weighing = new Map<string, Promise<void>>();

  constructor(private readonly ctx: HearingContext) {}

  /** A hello as it comes: from a device not let in yet, a few at the most, each heard costing what it does (MAX_HELLOS_WAITING). */
  async take(link: PeerLink, m: Hello): Promise<void> {
    if (!link.accepted) {
      const n = (this.hellosWaiting.get(link) ?? 0) + 1;
      this.hellosWaiting.set(link, n);
      if (n > MAX_HELLOS_WAITING) return link.close();
    }
    return this.hello(link, m);
  }

  async hello(link: PeerLink, h: Hello): Promise<void> {
    const ws = this.ctx.ws();
    // Shown to know the secret; or (1040) to hold the key its folder had before it took its device's one, a device in
    // the workspace: heard as that device, which may have missed a secret made anew (keyBefore.ts).
    const proven = belongs(ws.secret, link.key, this.ctx.myKey(), h.belongs) || (await this.wasIn(link, h));
    // Its workspace unsaid (0674), to a device it does not know: this one's, where it shows it knows the secret, or is
    // a member as this device's records say (its secret may be newer: this device let in by one out since, 0670); and,
    // joining (no secret to check it by), the one this device joins, which the welcome's records show or do not.
    // Or a device known here that may come back (1040): removed by its own person, it missed the secret made anew then.
    const ours = h.workspace === '' && (proven || this.ctx.joining() || this.ctx.mayComeBack(link.key) || (await this.ctx.identity.members()).some((m) => m.key === link.key));
    if (ours) h = { ...h, workspace: ws.id, forkedFrom: ws.forkedFrom };
    // Shown to know the workspace's secret, as only a device in it does (0136): it may be told who this one is.
    if (h.workspace === ws.id && proven) link.belongs = true;
    await this.heard(link, h);
    await this.ctx.prove(link, h);
  }

  /** Whether a hello shows its device holds the key of a device in the workspace, not out of it: its key before (keyBefore.ts). */
  // TRANSITION(1040, until 0.40): a device heard by the key its folder had before (keyBefore.ts).
  private wasIn(link: PeerLink, h: Hello): Promise<boolean> {
    return this.wasInBy(link.key, h.was);
  }

  /** The same, of a device by its key and what it shows (asked on a connection too: node.ts, mayAsk). */
  async wasInBy(device: string, said: unknown): Promise<boolean> {
    const was = wasShown(said, device, this.ctx.myKey());
    return !!was && !this.ctx.isOut(was) && (await this.ctx.identity.membersOfRecord()).some((m) => m.key === was);
  }

  /**
   * A hello taken in, a step at a time: what it says of itself kept, whether or not the two sync; another protocol turned
   * away; then, by where its link stands (linkState.ts), a device in already heard again (heardAgain), another judged.
   */
  private async heard(link: PeerLink, h: Hello): Promise<void> {
    // What a device says of its version is news only from one known to be in the workspace (0099: anyone can reach
    // a server's address and say anything), and once an hour at most, whatever it says.
    const inWorkspace = !!(await this.memberOf(link.key));
    const theirs = h.protocol ?? 1;
    const theirMin = h.minProtocol !== undefined && h.minProtocol <= theirs ? h.minProtocol : theirs;
    if (inWorkspace) this.saysOfItself(link, h, { protocol: theirs, min: theirMin });
    if (!this.meets(link, h, { protocol: theirs, min: theirMin }, inWorkspace)) return;
    // Closed since it said it (1000 S2): what it says of itself is kept, above, and nothing more is done for a link that
    // is gone. A device whose joining was under way is heard as it connects again.
    if (link.closed) return;
    return link.accepted ? this.heardAgain(link, h) : this.judged(link, h);
  }

  /** The member a device is, as the records here say now. */
  private async memberOf(key: string): Promise<Member | undefined> {
    return (await this.ctx.identity.members()).find((m) => m.key === key);
  }

  /** What a member's device says of itself, kept: its release; and, of this workspace, where it can be woken, its offers, a server's protocols. */
  private saysOfItself(link: PeerLink, h: Hello, theirs: { protocol: number; min: number }): void {
    // A device on a newer release: told, so this one may update sooner (speaking the same protocol, it need not).
    // Which release it runs, to show (0155): a member's, kept while this runs; one that says none (not a release) has none.
    if (h.version !== undefined && isVersion(h.version)) this.releases.set(link.key, h.version);
    else this.releases.delete(link.key);
    heardRelease(h.version);
    if (h.workspace !== this.ctx.ws().id) return;
    // Where it can be woken (0400), kept with the branches it says, from a hello to a device it is paired with (one
    // that says its branches); one that says none is not woken.
    // Its branches as it said them last where this hello was made before (1000 A6).
    if (h.heads !== undefined) this.ctx.saying.wakes.heard(link.key, h.wake, (link.refsOlder(h.refsSeq) ? link.heads : readHeads(h.heads)) ?? {});
    // What it offers to do (0368), kept to say who could do what this device cannot, while it is away. Only where it
    // says (a hello to a device it is paired with).
    if (h.offers !== undefined) {
      this.ctx.hintsStore.noteOffers(link.key, h.offers);
      // Told once the hello is taken in (work waiting for a device that offers it: 0368, step 5).
      setTimeout(() => this.ctx.events().offers?.(link), 0);
    }
    // A server of this workspace: what it runs, kept, whether or not the two sync (0293): an update of this device
    // that would leave it behind is warned of (serversLeftBehind).
    if (this.ctx.isServerDevice(link.key)) {
      const release = h.version !== undefined && isVersion(h.version) ? h.version : null;
      this.ctx.hintsStore.noteServer(link.key, { ...theirs, release, updatesItself: h.updatesItself === true });
    }
  }

  /**
   * Whether the two speak a protocol both do (0121): synced then, as the older speaks. Else no syncing, and each says why
   * (an older device, which does not know of this, sees only that it was turned away): the newer one's kuraa is the one
   * to have.
   */
  private meets(link: PeerLink, h: Hello, { protocol: theirs, min }: { protocol: number; min: number }, inWorkspace: boolean): boolean {
    this.protocols.set(link, theirs);
    // In a sealed workspace, only a device that knows the marker (0073, *Decided* 15): one that does not would judge it
    // without sealing's rules, and send plain git where a carrier is.
    const policy = this.ctx.access.policy;
    if (theirs === PROTOCOL || protocolsMeet({ protocol: PROTOCOL, min: minProtocolFor(policy?.sealed, policy?.sealedRefs, policy?.someSealed) }, { protocol: theirs, min })) {
      this.versions.delete(link.key);
      return true;
    }
    const known = this.versions.get(link.key);
    this.versions.delete(link.key);
    this.versions.set(link.key, theirs);
    // The oldest forgotten: any device can say hello.
    if (this.versions.size > MAX_VERSIONS) this.versions.delete(this.versions.keys().next().value!);
    if (known !== theirs) this.ctx.log(`peers: ${saidByPeer(h.name ?? 'a device')} (${link.key.slice(0, 8)}…) runs ${theirs > PROTOCOL ? 'a newer' : 'an older'} kuraa; the two do not sync until ${theirs > PROTOCOL ? 'this one is' : 'it is'} updated`);
    if (theirs > PROTOCOL && inWorkspace) heardNewerProtocol(theirs, this.ctx.ws().id);
    this.bye(link, theirs > PROTOCOL ? I_AM_OLDER : THEY_ARE_OLDER);
    return false;
  }

  /** Again, from a device let in already: what it now knows of the members, and where its refs are. */
  private async heardAgain(link: PeerLink, h: Hello): Promise<void> {
    // Out since it was let in: nothing it now says is taken, and it is let go of (letGo), whoever took it out.
    if (this.ctx.isOut(link.key)) return this.ctx.letGo(link);
    // A device is let in as one workspace's, or a related one's: it does not become another's (0071).
    if (h.workspace !== link.hello?.workspace) return link.close();
    const before = JSON.stringify([link.heads, link.spaces]);
    link.hello = h;
    // Its refs, unless it said newer since this hello was made (1000 A6: a hello made before they moved, come after).
    link.takeRefs(h);
    if (h.workspace === this.ctx.ws().id && this.ctx.access.hintsFrom(link.key)) this.ctx.hintsStore.noteHints(link.key, h);
    if (h.workspace === this.ctx.ws().id) await this.ctx.gossiping.asked(link, { gossip: true });
    if (link.closed) return;
    // Its branches or the spaces this device may read changed (it may have been let read one): fetched (0071).
    if (JSON.stringify([link.heads, link.spaces]) !== before) this.ctx.events().refs?.(link);
  }

  /**
   * A device not let in yet, judged: turned away, waited for (its welcome, as this device joins; its proof), or let in,
   * as the member it is known to be, shows it is, was a moment ago, or becomes by the invite link it brings.
   */
  private async judged(link: PeerLink, h: Hello): Promise<void> {
    const same = h.workspace === this.ctx.ws().id;
    // One that may come back (0433) is heard out: shown to know the secret, its proof may show a new key (shownIn).
    if (this.ctx.isOut(link.key) && !(this.ctx.mayComeBack(link.key) && same)) {
      // Told so, once (1040): its connection shows it holds the key removed, whatever secret it still has; with what
      // says its key was revoked, where that is why, which it can check for itself.
      if (same) {
        const told = await this.ctx.identity.revocationsOf(link.key);
        if (told.length) link.send({ type: 'records', records: told });
      }
      // Turned away unheard from now on, whatever workspace its hello named: one that names another is told as much
      // by its being turned away as removed, and would else be heard at every connection, for good.
      this.ctx.outTold(link.key);
      return this.turnAway(link, h, REMOVED);
    }
    // A fork and the workspace it came from may fetch from each other; neither brings the other's work in on its own.
    const related = (h.forkedFrom ?? '').startsWith(`${this.ctx.ws().id}@`) || (this.ctx.ws().forkedFrom ?? '').startsWith(`${h.workspace}@`);
    if (!same && !related) return this.turnAway(link, h, 'another workspace');
    let member = (await this.memberOf(link.key)) ?? (same ? undefined : await this.ofOrigin(link, h));
    if (!member && this.ctx.joining()) {
      // Joining: a device of the workspace may let this one in; it is paired with
      // once its welcome shows the link's maker vouches for it (welcomed).
      if (same && this.ctx.ticket()) return this.awaits(link, h, 'joining');
      return this.turnAway(link, h, 'not paired with this device');
    }
    if (!member && same) member = await this.shownIn(link, h);
    // One that may come back (0433), whose proof showed no new key: still out, and told so with the records that say
    // it (a device offline when its key was revoked never heard), so it says it was removed, and may sign in again.
    if (!member && same && this.ctx.mayComeBack(link.key) && h.proof) {
      const told = await this.ctx.identity.revocationsOf(link.key);
      if (told.length) link.send({ type: 'records', records: told });
      return this.turnAway(link, h, REMOVED);
    }
    if (member && same && h.link !== undefined && h.signer !== undefined && !(await this.inAlready(link, h, member))) return;
    if (!member && same) member = await this.justLetIn(link, h);
    if (!member) {
      // Shown to know the secret, but not yet what shows it is in (0136): that comes in a hello of its own, as this
      // device's said it did not know it (prove). Waited for, until let in or the time for that is over (connected).
      // A device that may come back (0433) shows the link it joined by, long used: its proof is waited for all the same.
      // One that may come back is waited for though it does not know the secret (1040): made anew as it was removed.
      // And one that joined, showing the link it joined by (the audit of 27 December): its link was tried at once,
      // which may be over since, or not this device's to let anyone in by (0711), and it was turned away before its
      // proof came, by every member that had not heard of it. Its link is tried once its proof shows nothing (below).
      if (same && (link.belongs || this.ctx.mayComeBack(link.key)) && !h.proof) return this.awaits(link, h, 'proving');
      if (!same || h.link === undefined) return this.turnAway(link, h, 'not in this workspace');
      member = await this.byLink(link, h);
      if (!member) return;
    }
    await this.letIn(link, h, member, same);
  }

  /** Its hello kept, and what is to come before it is let in waited for. */
  private awaits(link: PeerLink, h: Hello, what: Awaited): void {
    link.hello = h;
    link.awaits(what);
  }

  /** A fork meeting a device of the workspace it was forked from: in that one, as the records of it here say (0072). */
  private async ofOrigin(link: PeerLink, h: Hello): Promise<Member | undefined> {
    if (!(this.ctx.ws().forkedFrom ?? '').startsWith(`${h.workspace}@`) || !(await this.ctx.identity.devicesOf(h.workspace)).has(link.key)) return undefined;
    const name = h.name ?? 'device';
    return (await this.ctx.identity.remotes()).find((x) => x.key === link.key) ?? { key: link.key, name: (await this.ctx.identity.addRemote(link.key, name)) ?? name };
  }

  /**
   * A device this one does not know to be in, showing it is (0072): of its records, those about it, taken only if
   * they show it is in, and it is judged again. Nothing else a stranger sends is kept, or passed on.
   * Only from one that has shown it knows the workspace's secret (0136): weighing costs, and no other sends any.
   */
  private async shownIn(link: PeerLink, h: Hello): Promise<Member | undefined> {
    // Or, without the secret, a device known here that may come back (1040): its connection shows it holds that
    // device's key, and it missed the secret made anew as it was removed.
    if (!(link.belongs || this.ctx.mayComeBack(link.key)) || !h.proof?.length) return undefined;
    const under = this.weighing.get(link.key);
    if (under) {
      await under.catch(() => undefined);
      return this.memberOf(link.key);
    }
    if (!this.ctx.admission.mayWeigh(link.key)) return undefined;
    const proof = h.proof.slice(0, MAX_PROOF);
    const weighed = (async () => {
      const proven = await this.ctx.identity.proven(link.key, proof);
      if (proven.length) await this.ctx.takeRecords(link, proven);
    })();
    this.weighing.set(link.key, weighed);
    try {
      await weighed;
    } finally {
      if (this.weighing.get(link.key) === weighed) this.weighing.delete(link.key);
    }
    return this.memberOf(link.key);
  }

  /**
   * A device in already, joining again by a link: a server whose join got as far as its join, then stopped, tried
   * again as the same device (0099); or a device of someone in the workspace joining by a link into a group (0883:
   * every link for someone who may change is one, 0729), its copy going on in place (hub-joins.ts). Welcomed as one
   * let in is, so its join goes on, rather than waiting for ever; with this device's word that it let its holder in by
   * the link, the link checked, as a stranger's is (1054), else its join would count for nothing (notLetIn); not by a
   * device that may not (0711), which leaves it to one that may, as for a stranger. Only one
   * joining anew, which knows no secret yet (belongs): a member showing the link it came in by (joinedProof) is
   * welcomed as before. Whether it was: not one turned away.
   */
  private async inAlready(link: PeerLink, h: Hello, member: Member): Promise<boolean> {
    if (!link.belongs) {
      const again = await this.ctx.admission.again(link, h);
      if ('why' in again) {
        this.turnAway(link, h, again.why);
        return false;
      }
      this.ctx.log(`peers: let ${member.name} (${link.key.slice(0, 8)}…), in already, in by invite link ${again.l.id}`);
      await this.ctx.welcome(link, again.letIn);
      return true;
    }
    await this.ctx.welcome(link);
    return true;
  }

  /**
   * Let in by a link here a moment ago, connecting again before its join came (0072). Not one out since (0433: its
   * key revoked a moment after it joined, it is heard out above, and not let in by the link it no longer counts by).
   */
  private async justLetIn(link: PeerLink, h: Hello): Promise<Member | undefined> {
    const recently = this.ctx.admission.letIn.get(link.key);
    if (!recently || recently.until <= Date.now() || this.ctx.isOut(link.key)) return undefined;
    // Still joining (it shows the link and its signing key, and knows no secret yet): its welcome went to the
    // connection it had, replaced meanwhile, so it is let in by its link again on this one, the link checked as at
    // first (byLink: nothing was used up), or it would wait for its welcome in vain (0225).
    if (h.link !== undefined && h.signer !== undefined && !link.belongs) return undefined;
    return { key: link.key, name: recently.name };
  }

  /** A device bringing an invite link, let in by it and welcomed; or turned away, saying why. */
  private async byLink(link: PeerLink, h: Hello): Promise<Member | undefined> {
    const admitted = await this.ctx.admission.byLink(link, h);
    if ('why' in admitted) {
      this.turnAway(link, h, admitted.why);
      return undefined;
    }
    const { l, name, letIn } = admitted;
    await this.ctx.refresh();
    this.ctx.log(`peers: paired with ${name} (${link.key.slice(0, 8)}…), by invite link ${l.id}`);
    await this.ctx.welcome(link, letIn);
    // Not waited for, and so caught: it may still be going when this device closes (its folder gone, say).
    void this.ctx.membersChanged(link).catch((e: Error) => this.ctx.logUnlessClosing(e));
    return { key: link.key, name };
  }

  /** Let in: what it said of its refs and the ways to others taken, and what it is to know as it comes in said to it. */
  private async letIn(link: PeerLink, h: Hello, member: Member, same: boolean): Promise<void> {
    // Its connection closed while it was being let in: not let in on it (it would be counted connected, and never
    // gone, as its closing came first); a device let in by a link is welcomed on the one it has now (justLetIn).
    if (!link.letIn()) return;
    this.turnedAway.delete(link.key);
    // Let in: the listener counts it no longer (0121).
    this.ctx.settle(link.conn);
    link.remote = member.name;
    link.hello = h;
    link.takeRefs(h);
    if (same) await this.ctx.gossiping.asked(link, { gossip: true });
    // Closed meanwhile (1000 S2): told gone already, so not told let in after it.
    if (link.closed) return;
    // Where to reach others (relays, DHT nodes, addresses): only from a device that is someone here, a person's or a
    // server's (0099), not from one let in by a link a moment ago.
    if (same && this.ctx.access.hintsFrom(link.key)) this.ctx.hintsStore.noteHints(link.key, h);
    this.ctx.hints().seen[link.key] = Date.now();
    // A server says how it stands to each member let in, and every few minutes after (0121).
    if (this.ctx.can(this.ctx.myKey(), 'exposed')) void this.ctx.sayHealth(link).catch(() => undefined);
    this.ctx.sayLetIn(link);
    this.ctx.tellPresence();
    this.ctx.sayAlso(link);
    // Its hello said what this device offered before its offers were made (it was let in after they changed, 0368): said again.
    this.ctx.saying.letIn(link);
    // Its hello said where this device's branches were before they moved, and their moving was said only to devices let
    // in: said now, or it would think itself up to date with this one until they moved again.
    this.ctx.refsMissed(link);
    if (same) this.ctx.sayKeys(link);
  }
}
