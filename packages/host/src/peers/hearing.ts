// A device's hello heard (0028, 0071, 0072, 0099, 0121, 0136, 0155, 0293, 0368, 0400, 0433): what it says of itself
// kept (its release, its offers, where it can be woken, a server's protocols), another protocol turned away, a device
// let in already heard again, and one not let in yet judged: a member, a fork's, one showing it is in, one let in a
// moment ago, or one bringing an invite link, let in one at a time; else turned away, saying why. Part of a
// workspace's node (node.ts), which it reaches through HearingContext.
import type { Capability } from './policy.js';
import type { KeyPair } from '../keys.js';
import type { Member, WorkspaceIdentity } from './config.js';
import type { Identity } from './identity.js';
import type { Access } from './access.js';
import type { Admission } from './admission.js';
import type { Gossip } from './gossip.js';
import type { Hints, HintsStore } from './hints.js';
import type { Saying } from './saying.js';
import type { NodeEvents } from './node.js';
import { MAX_PROOF } from './identity.js';
import { belongs } from './topics.js';
import { decodeLink, holderProven, linkProven } from './invite.js';
import { isVersion, heardNewerProtocol, heardRelease } from './versions.js';
import { MIN_PROTOCOL, PROTOCOL, protocolsMeet, readHeads, readData, type ControlMessage, type PeerLink } from './link.js';
import { saidByPeer } from './said.js';

/** The most devices of another kuraa version remembered (versions), so one that keeps connecting cannot grow it. */
const MAX_VERSIONS = 256;

/**
 * The most hellos taken from a device not let in yet (0225: a stranger's tens of thousands, each heard, in the moment
 * before its link closed): its first, the one with what shows it is in (prove), and what it says again as it learns
 * more meanwhile, twice over. Past them, the link is closed.
 */
const MAX_HELLOS_WAITING = 8;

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
  /** What a device does by its kind, and whether it is a server's (access.ts). */
  can(device: string, cap: Capability): boolean;
  isServerDevice(device: string): boolean;
  /** A link of a device out of the workspace, closed in a moment (node.ts, letGo). */
  letGo(link: PeerLink): void;
  /** What shows this device is in, said to a device that asked (hellos.ts, prove). */
  prove(link: PeerLink, h: Extract<ControlMessage, { type: 'hello' }>): Promise<void>;
  /** Signed records taken (node.ts, takeRecords). */
  takeRecords(link: PeerLink, records: unknown[]): Promise<void>;
  /** A device let in by a link, welcomed (welcomes.ts). */
  welcome(link: PeerLink): Promise<void>;
  /** The removed devices read again (node.ts, refresh). */
  refresh(): Promise<void>;
  membersChanged(except?: PeerLink): Promise<void>;
  signingKeyNow(): Promise<KeyPair>;
  /** A link let in: the listener counts it no longer (connections.ts, settle). */
  settle(conn: PeerLink['conn']): void;
  /** The workspace's base carried over a link let in (baseKeeper.ts, carry). */
  carry(link: PeerLink): void;
  /** A server's health said to a device let in (transfer.ts, sayHealth). */
  sayHealth(link: PeerLink): Promise<void>;
  /** Tell the devices connected here whom this one is connected to (reach.ts). */
  tellPresence(): void;
  /** Tell a device which of this computer's other workspaces it is in (tunnels.ts, sayAlso). */
  sayAlso(link: PeerLink): void;
  /** Where this device's branches are, told a device let in that missed their moving while it was not (node.ts, refsMissed). */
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
  /** Links this device said bye on: told nothing more (prove), and nothing more taken from (message). */
  readonly turnedAway = new WeakSet<PeerLink>();
  /** Hellos taken from each link not let in yet (MAX_HELLOS_WAITING). */
  private readonly hellosWaiting = new WeakMap<PeerLink, number>();

  constructor(private readonly ctx: HearingContext) {}

  /** A hello as it comes: from a device not let in yet, a few at the most, each heard costing what it does (MAX_HELLOS_WAITING). */
  async take(link: PeerLink, m: Extract<ControlMessage, { type: 'hello' }>): Promise<void> {
    if (!link.accepted) {
      const n = (this.hellosWaiting.get(link) ?? 0) + 1;
      this.hellosWaiting.set(link, n);
      if (n > MAX_HELLOS_WAITING) return link.close();
    }
    return this.hello(link, m);
  }

  async hello(link: PeerLink, h: Extract<ControlMessage, { type: 'hello' }>): Promise<void> {
    // Shown to know the workspace's secret, as only a device in it does (0136): it may be told who this one is.
    if (h.workspace === this.ctx.ws().id && belongs(this.ctx.ws().secret, link.key, this.ctx.myKey(), h.belongs)) link.belongs = true;
    await this.heard(link, h);
    await this.ctx.prove(link, h);
  }

  private async heard(link: PeerLink, h: Extract<ControlMessage, { type: 'hello' }>): Promise<void> {
    // Another version of what devices say: no syncing, and each says why (an older device, which
    // does not know of this, sees only that it was turned away). The newer one's kuraa is the one to have.
    // What a device says of its version is news only from one known to be in the workspace (0099: anyone can reach
    // a server's address and say anything), and once an hour at most, whatever it says.
    const inWorkspace = (await this.ctx.identity.members()).some((m) => m.key === link.key);
    // A device on a newer release: told, so this one may update sooner (speaking the same protocol, it need not).
    // Which release it runs, to show (0155): a member's, kept while this runs; one that says none (not a release) has none.
    if (inWorkspace) {
      if (h.version !== undefined && isVersion(h.version)) this.releases.set(link.key, h.version);
      else this.releases.delete(link.key);
    }
    if (inWorkspace) heardRelease(h.version);
    // What it offers to do (0368), kept to say who could do what this device cannot, while it is away. Only where it
    // says (a hello to a device it is paired with).
    // Where it can be woken (0400), kept with the branches it says, from a hello to a device it is paired with (one
    // that says its branches); one that says none is not woken.
    if (inWorkspace && h.workspace === this.ctx.ws().id && h.heads !== undefined) this.ctx.saying.wakes.heard(link.key, h.wake, readHeads(h.heads) ?? {});
    if (inWorkspace && h.workspace === this.ctx.ws().id && h.offers !== undefined) {
      this.ctx.hintsStore.noteOffers(link.key, h.offers);
      // Told once the hello is taken in (work waiting for a device that offers it: 0368, step 5).
      setTimeout(() => this.ctx.events().offers?.(link), 0);
    }
    const theirs = h.protocol ?? 1;
    const theirMin = h.minProtocol !== undefined && h.minProtocol <= theirs ? h.minProtocol : theirs;
    // A server of this workspace: what it runs, kept, whether or not the two sync (0293): an update of this device
    // that would leave it behind is warned of (serversLeftBehind).
    if (inWorkspace && h.workspace === this.ctx.ws().id && this.ctx.isServerDevice(link.key)) {
      const release = h.version !== undefined && isVersion(h.version) ? h.version : null;
      this.ctx.hintsStore.noteServer(link.key, { protocol: theirs, min: theirMin, release, updatesItself: h.updatesItself === true });
    }
    // Another protocol, but one both speak, for rules this workspace is judged by (0121): synced, as the older speaks.
    const rules = this.ctx.access.policy?.rulesVersion ?? 12;
    if (theirs !== PROTOCOL && !protocolsMeet({ protocol: PROTOCOL, min: MIN_PROTOCOL }, { protocol: theirs, min: theirMin }, rules)) {
      const known = this.versions.get(link.key);
      this.versions.delete(link.key);
      this.versions.set(link.key, theirs);
      // The oldest forgotten: any device can say hello.
      if (this.versions.size > MAX_VERSIONS) this.versions.delete(this.versions.keys().next().value!);
      if (known !== theirs) this.ctx.log(`peers: ${saidByPeer(h.name ?? 'a device')} (${link.key.slice(0, 8)}…) runs ${theirs > PROTOCOL ? 'a newer' : 'an older'} kuraa; the two do not sync until ${theirs > PROTOCOL ? 'this one is' : 'it is'} updated`);
      if (theirs > PROTOCOL && inWorkspace) heardNewerProtocol(theirs, this.ctx.ws().id);
      link.send({ type: 'bye', reason: theirs > PROTOCOL ? 'this device runs an older kuraa: update it to sync' : 'the other device runs an older kuraa: update that one to sync' });
      this.turnedAway.add(link);
      setTimeout(() => link.close(), 100);
      return;
    }
    this.versions.delete(link.key);
    // Again, from a device already accepted: what it now knows of the members.
    if (link.accepted) {
      // Out since it was let in: nothing it now says is taken, and it is let go of (letGo), whoever took it out.
      if (this.ctx.isOut(link.key)) return this.ctx.letGo(link);
      // A device is let in as one workspace's, or a related one's: it does not become another's (0071).
      if (h.workspace !== link.hello?.workspace) return link.close();
      const before = JSON.stringify([link.heads, link.spaces, link.hello?.servesGit]);
      link.hello = h;
      link.heads = readHeads(h.heads);
      link.spaces = readHeads(h.spaces);
      link.data = readData(h.data);
      if (h.workspace === this.ctx.ws().id && this.ctx.access.hintsFrom(link.key)) this.ctx.hintsStore.noteHints(link.key, h);
      if (h.workspace === this.ctx.ws().id) await this.ctx.gossiping.asked(link, { gossip: true });
      // Its branches or the spaces this device may read changed (it may have been let read one): fetched (0071). And
      // where it now says it serves no git (0263): a fetch refused by git's protocol is made again by packs, at once.
      if (JSON.stringify([link.heads, link.spaces, h.servesGit]) !== before) this.ctx.events().refs?.(link);
      return;
    }
    const bye = (reason: string) => {
      link.send({ type: 'bye', reason });
      this.turnedAway.add(link);
      setTimeout(() => link.close(), 100);
    };
    // One that may come back (0433) is heard out: shown to know the secret, its proof may show a new key (below).
    if (this.ctx.isOut(link.key) && !(this.ctx.mayComeBack(link.key) && h.workspace === this.ctx.ws().id)) return bye('this device was removed from the workspace');
    const same = h.workspace === this.ctx.ws().id;
    // A fork and the workspace it came from may fetch from each other; neither brings the other's work in on its own.
    const related = (h.forkedFrom ?? '').startsWith(`${this.ctx.ws().id}@`) || (this.ctx.ws().forkedFrom ?? '').startsWith(`${h.workspace}@`);
    if (!same && !related) return bye('another workspace');
    let member: Member | undefined = (await this.ctx.identity.members()).find((x) => x.key === link.key);
    // A fork meeting a device of the workspace it was forked from: in that one, as the records of it here say (0072).
    if (!member && !same && (this.ctx.ws().forkedFrom ?? '').startsWith(`${h.workspace}@`) && (await this.ctx.identity.devicesOf(h.workspace)).has(link.key)) {
      const name = h.name ?? 'device';
      member = (await this.ctx.identity.remotes()).find((x) => x.key === link.key) ?? { key: link.key, name: (await this.ctx.identity.addRemote(link.key, name)) ?? name };
    }
    if (!member && this.ctx.joining()) {
      // Joining: a device of the workspace may let this one in; it is paired with
      // once its welcome shows the link's maker vouches for it (welcomed).
      if (same && this.ctx.ticket()) {
        link.hello = h;
        return;
      }
      return bye('not paired with this device');
    }
    // A device this one does not know to be in, showing it is (0072): of its records, those about it, taken only if
    // they show it is in, and it is judged again. Nothing else a stranger sends is kept, or passed on.
    // Only from one that has shown it knows the workspace's secret (0136): weighing costs, and no other sends any.
    if (!member && same && link.belongs && h.proof?.length && this.ctx.admission.mayWeigh(link.key)) {
      const proven = await this.ctx.identity.proven(link.key, h.proof.slice(0, MAX_PROOF));
      if (proven.length) await this.ctx.takeRecords(link, proven);
      member = (await this.ctx.identity.members()).find((x) => x.key === link.key);
    }
    // One that may come back (0433), whose proof showed no new key: still out, and told so with the records that say
    // it (a device offline when its key was revoked never heard), so it says it was removed, and may sign in again.
    if (!member && same && this.ctx.mayComeBack(link.key) && h.proof) {
      const told = await this.ctx.identity.revocationsOf(link.key);
      if (told.length) link.send({ type: 'records', records: told });
      return bye('this device was removed from the workspace');
    }
    // A device in already, joining again by a link (0099: a server whose join got as far as its join, then stopped,
    // tried again as the same device): welcomed as one let in is, so its join goes on, rather than waiting for ever.
    if (member && same && h.link !== undefined && h.signer !== undefined && !link.accepted) await this.ctx.welcome(link);
    // Let in by a link here a moment ago, connecting again before its join came (0072). Not one out since (0433: its
    // key revoked a moment after it joined, it is heard out above, and not let in by the link it no longer counts by).
    const recently = this.ctx.admission.letIn.get(link.key);
    if (!member && same && recently && recently.until > Date.now() && !this.ctx.isOut(link.key)) {
      member = { key: link.key, name: recently.name };
      // Still joining (it shows the link and its signing key, and knows no secret yet): its welcome went to the
      // connection it had, replaced meanwhile, so it is welcomed on this one, or it would wait for it in vain (0225).
      if (h.link !== undefined && h.signer !== undefined && !link.belongs) await this.ctx.welcome(link);
    }
    if (!member) {
      // Shown to know the secret, but not yet what shows it is in (0136): that comes in a hello of its own, as this
      // device's said it did not know it (prove). Waited for, until let in or the time for that is over (connected).
      // A device that may come back (0433) shows the link it joined by, long used: its proof is waited for all the same.
      if (same && link.belongs && !h.proof && (h.link === undefined || this.ctx.mayComeBack(link.key))) {
        link.hello = h;
        return;
      }
      if (!same || h.link === undefined) return bye('not in this workspace');
      const code = h.link;
      // One device let in by a link at a time here (0071): two at once by a link for one person would both
      // pass the check before either used it up.
      const admitted = await this.ctx.admission.oneAtATime(async (): Promise<{ why: string } | { l: ReturnType<typeof decodeLink>; name: string }> => {
        const why = await this.ctx.admission.refuseLink(code);
        if (why) return { why: `not paired with this device, and ${why}` };
        const l = decodeLink(code);
        // A server lets people in by a link for one person only (0112): its admit counts for no other (policy.ts), and
        // by a link for anyone, a stranger with fresh keys could be let in, and fetch everything, over and over.
        if (this.ctx.can(this.ctx.myKey(), 'exposed') && !l.once) return { why: 'a server lets people in only by a link for one person' };
        // Its holder, not a device it was shown to (0121): the link's key signed the device's signing key. A server lets
        // no one in by a link from before, which has no key: whoever saw one could be let in by it.
        if (!linkProven(l, h.signer, h.linkProof)) return { why: 'the device did not show it holds the link (it may have been shown it by another)' };
        // And that the signing key the link's key named joins from this very device (0654): the link's key's word is
        // shown to whomever a joining device reaches (a device removed, a stranger on the link's topic), and from a key
        // of its own one of them could show it again and be let in, given the workspace's secret.
        if (h.linkProof !== undefined && h.holderProof === undefined && l.grant?.linkKey) return { why: 'the device’s Kuraa is older than this one’s: update it to join by this link' };
        if (!holderProven(l, h.signer, link.key, h.holderProof)) return { why: 'the device did not show it holds the link (it may have been shown it by another)' };
        if (this.ctx.can(this.ctx.myKey(), 'exposed') && l.grant && !l.grant.linkKey) return { why: 'the link was made by an older kuraa, and a server lets no one in by one: ask for a new link' };
        // Its connection gone meanwhile (replaced by another, say): nothing used up for it, nor anyone let in; it is,
        // as it says hello on the one it has now (0225: its link for one person used up, and no welcome sent).
        if (link.closed) return { why: 'its connection closed' };
        const name = await this.ctx.admission.admit(link.key, h.name ?? 'device');
        if (!name) return { why: 'this device was removed from the workspace' };
        // A link for one person lets one device in: used up, on record, so no other device lets anyone else in by it.
        if (l.once) await this.ctx.identity.useLink(l.id);
        // Let in by it, in the policy (admit): its holder's join counts, the link checked here, by this device's clock.
        if (h.signer !== undefined) await this.ctx.identity.admit(l.id, h.signer, await this.ctx.signingKeyNow()).catch((e: Error) => this.ctx.log(`peers: could not say in the policy who was let in: ${e.message}`));
        return { l, name };
      });
      if ('why' in admitted) return bye(admitted.why);
      const { l, name } = admitted;
      const how = `by invite link ${l.id}${l.once ? ', now used' : ''}`;
      member = { key: link.key, name };
      await this.ctx.refresh();
      this.ctx.log(`peers: paired with ${name} (${link.key.slice(0, 8)}…), ${how}`);
      await this.ctx.welcome(link);
      // Not waited for, and so caught: it may still be going when this device closes (its folder gone, say).
      void this.ctx.membersChanged(link).catch((e: Error) => this.ctx.logUnlessClosing(e));
    }
    // Its connection closed while it was being let in: not let in on it (it would be counted connected, and never
    // gone, as its closing came first); a device let in by a link is welcomed on the one it has now (letIn).
    if (link.closed) return;
    link.accepted = true;
    // Let in: the listener counts it no longer (0121).
    this.ctx.settle(link.conn);
    link.remote = member.name;
    link.hello = h;
    link.heads = readHeads(h.heads);
    link.spaces = readHeads(h.spaces);
    link.data = readData(h.data);
    if (same) await this.ctx.gossiping.asked(link, { gossip: true });
    if (same) this.ctx.carry(link);
    // Where to reach others (relays, DHT nodes, addresses): only from a device that is someone here, a person's or a
    // server's (0099), not from one let in by a link a moment ago.
    if (same && this.ctx.access.hintsFrom(link.key)) this.ctx.hintsStore.noteHints(link.key, h);
    this.ctx.hints().seen[link.key] = Date.now();
    // A server says how it stands to each member let in, and every few minutes after (0121).
    if (this.ctx.can(this.ctx.myKey(), 'exposed')) void this.ctx.sayHealth(link).catch(() => undefined);
    this.ctx.events().accepted?.(link);
    this.ctx.tellPresence();
    this.ctx.sayAlso(link);
    // Its hello said what this device offered before its offers were made (it was let in after they changed, 0368): said again.
    this.ctx.saying.letIn(link);
    // Its hello said where this device's branches were before they moved, and their moving was said only to devices let
    // in: said now, or it would think itself up to date with this one until they moved again.
    this.ctx.refsMissed(link);
  }
}
