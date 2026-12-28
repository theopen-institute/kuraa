// What this device says to another (0071, 0072, 0099, 0112, 0121, 0136): its hello, which tells a device paired with
// it, or one that has shown it knows the workspace's secret, who it is, which records it holds, its branches, the
// spaces that device's person may read and how to reach it, and tells anyone else not even which workspace (0674); the
// link a device joining, or joined, shows, with its key's word; and what shows it is in, to a device that does not
// know it. Part of a workspace's node (node.ts), which it reaches through HellosContext.
import type { Ref, Repository } from '../repository.js';
import type { WorkspaceIdentity } from './config.js';
import { digestOf } from './gossip.js';
import type { Identity } from './identity.js';
import type { Shown } from './asking.js';
import { decodeLink, holderProofFor, linkProofFor, withoutSecret } from './invite.js';
import { minProtocolFor, PROTOCOL, refsSeqNow, ROOM_PROTOCOL, type ControlMessage, type PeerLink } from './link.js';
import type { Offer } from './offers.js';
import type { WakeAddress } from './wake.js';
import { isRelayKey } from './relay.js';
import { belongsFor } from './topics.js';
import { kuraaVersion, updatesItself } from './versions.js';
import type { SigningKey } from '../signer.js';

/** What saying hello reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface HellosContext {
  readonly identity: Identity;
  ws(): WorkspaceIdentity;
  myKey(): string;
  /** The key this folder had before the device's one, as said to a device (keyBefore.ts); none where it had none. */
  was(to: string): { key: string; signature: string } | undefined;
  /** What this device is called to its peers. */
  name(): string;
  git(): Repository;
  /** NodeOptions: joining, the invite link to show while joining, how this device merges, relays named. */
  joining(): boolean;
  ticket(): string | undefined;
  merges(): string | undefined;
  /** Whether it edits live with others (NodeOptions.rooms): its hello says room protocol 0 where not. */
  rooms(): boolean;
  /** Where its components' data is: none where it keeps none (NodeOptions.data). */
  dataRefs(): Promise<Record<string, string>>;
  relays(): string[] | undefined;
  /** Whether the workspace is sealed (0073, *Decided* 15), as the policy said when the members last changed. */
  sealed(): boolean;
  /** Whether its sealed work is carried on refs of its own (0868), as the policy said when the members last changed. */
  sealedRefs(): boolean;
  /** Whether anything in it is sealed (0938: Policy.someSealed), as the policy said when the members last changed. */
  someSealed(): boolean;
  /** The sealed refs a device is said (0868, `<space>/<device key>` → commit); null where nothing is sealed. */
  sealedSaid(device: string): Promise<Record<string, string> | null>;
  /** The spaces a device's person may read, and whether to tell it where to reach others (access.ts). */
  spaceHeads(device: string, listed?: Ref[]): Promise<Record<string, string>>;
  /** Whether a device is told none of the workspace's branches (0757: a server of a sealed workspace). */
  withholdsBranches(device: string): boolean;
  hintsFrom(device: string): boolean;
  /** How to reach this device (network.ts). */
  relayOffered(): string | null;
  relayPublic(): boolean;
  publicAddress(): string | null;
  dhtAddress(): string | null;
  heads(): Promise<Record<string, string>>;
  signingKeyNow(): Promise<SigningKey>;
  /** What this device offers to do (0368, offers.ts), as it stands now. */
  offers(): Offer[];
  /** Where this device can be woken (0400, wake.ts), where it can. */
  wake(): WakeAddress | null;
}

export class Hellos {
  constructor(private readonly ctx: HellosContext) {}

  /**
   * A hello for a device. `same`: what is the same in every device's (branches,
   * spaces listed, device data, the records' hash), read once for all of them (0099:
   * three git processes a device, a device each, on every change, made a server
   * of many members spend its time on hellos).
   */
  async helloFor(link: PeerLink, same?: { heads: Record<string, string>; spaces: Ref[]; data: Record<string, string>; digest: string; refsSeq: number } | null, proving = false): Promise<ControlMessage> {
    // Its number taken before any of its refs is read (1000 A6): `same`'s, read once for every device's.
    const refsSeq = same?.refsSeq ?? refsSeqNow();
    const shown = await this.linkToShow();
    const paired = link.accepted || (await this.ctx.identity.members()).some((m) => m.key === link.key);
    // Who it is, only to a device paired with or that has shown it knows the secret (0136): anyone who knows this
    // device's key (on the local network, from the DHT, a member once) can connect, and this hello goes before
    // anything is heard. A device joining says it, asking to be let in.
    const told = paired || link.belongs || !!this.ctx.joining();
    // Its workspace, and the one it was forked from, to the same and to a device of the workspace it was forked from,
    // which meets this one as a fork's (0674): to anyone else, a name that never changes would tie this workspace's
    // devices together, week after week, whatever its topics. A device of the same workspace knows it by `belongs`.
    const named = told || (await this.ofOrigin(link.key));
    const version = kuraaVersion();
    const sealed = paired ? await this.ctx.sealedSaid(link.key) : null;
    return {
      type: 'hello',
      protocol: PROTOCOL,
      // The oldest it syncs in: in a sealed workspace, one that knows the marker (0073, *Decided* 15); on sealed refs,
      // one that knows them (0868).
      // one that knows them (0868); where some spaces are sealed, one that knows a space sealed on its own (0938).
      minProtocol: minProtocolFor(this.ctx.sealed(), this.ctx.sealedRefs(), this.ctx.someSealed()),
      ...(version && told ? { version } : {}),
      // That it updates itself to each release (0284): a device about to update need not warn of it (0293).
      ...(version && told && updatesItself() ? { updatesItself: true } : {}),
      // Unsaid, '' (a device of a release before takes it as another workspace's, and says bye; it meets this one once it
      // knows it, from the records another member passes on).
      workspace: named ? this.ctx.ws().id : '',
      ...(named ? { forkedFrom: this.ctx.ws().forkedFrom } : {}),
      ...(told ? { name: this.ctx.name() } : {}),
      ...(this.ctx.ws().secret && !this.ctx.joining() ? { belongs: belongsFor(this.ctx.ws().secret, this.ctx.myKey(), link.key) } : {}),
      // The key it had before the device's one (1040), until the other end has let it in under this one.
      ...(!link.accepted && !this.ctx.joining() ? (() => { const was = this.ctx.was(link.key); return was ? { was } : {}; })() : {}),
      // Which records it holds (who is in, and who people are), as a hash: a device that holds
      // others asks for what it lacks (want). Nothing for a device not known yet (it may never be let in).
      digest: paired ? same?.digest ?? digestOf(await this.ctx.identity.records()) : '',
      merges: this.ctx.merges() ?? '',
      // Room protocol 0 where it edits nothing live (the notes host's, 0601): no device sends it a room's changes.
      rooms: this.ctx.rooms() ? ROOM_PROTOCOL : 0,
      // Its branches, only to a device it is paired with (0071): anyone on the local network can connect.
      // None to a server of a sealed workspace, which carries them sealed (0757).
      ...(paired ? { heads: this.ctx.withholdsBranches(link.key) ? {} : (same?.heads ?? (await this.ctx.heads())) } : {}),
      // And the number on what it says of its refs, so that a hello made before they moved, sent after a `refs`, is
      // passed over for them (1000 A6).
      ...(paired ? { refsSeq } : {}),
      // That it serves packs of its own (packs.ts, 0227).
      ...(paired ? { packs: 1 } : {}),
      // What it offers to do, and for whom (0368): to a device it is paired with, as it stands now.
      ...(paired ? { offers: this.ctx.offers() } : {}),
      // Where it can be woken (0400): a phone's, to a device it is paired with.
      ...(paired && this.ctx.wake() ? { wake: this.ctx.wake()! } : {}),
      // The spaces its person may read, as this device has them (0066): fetched when they differ.
      ...(paired ? { spaces: await this.ctx.spaceHeads(link.key, same?.spaces) } : {}),
      // Nor its shelves, which it carries sealed too (0757).
      ...(paired ? { data: this.ctx.withholdsBranches(link.key) ? {} : (same?.data ?? (await this.ctx.dataRefs())) } : {}),
      // The sealed refs it holds (0868): to a device it is paired with, of the spaces whose chains that one holds.
      ...(sealed ? { sealed } : {}),
      // For members only: how to reach this device besides the DHT (a device not known yet learns
      // nothing of it): the relay it offers and whether it is on a public address, the relays named in
      // its settings, where it takes TCP (a server), and its DHT node to start from.
      // The relay this device runs: only to someone here (0112), not to a device let in by a link a moment ago.
      ...(paired && this.ctx.relayOffered() && this.ctx.hintsFrom(link.key) ? { relay: this.ctx.relayOffered()!, relayPublic: this.ctx.relayPublic() } : {}),
      ...(paired && this.ctx.relays()?.length ? { relays: this.ctx.relays()!.filter(isRelayKey).slice(0, 4) } : {}),
      ...(paired ? { tcp: this.ctx.publicAddress() ? [this.ctx.publicAddress()!] : [] } : {}),
      ...(paired && this.ctx.dhtAddress() ? { dht: this.ctx.dhtAddress()! } : {}),
      // A device joining shows its link to whomever it reaches; one that came in by a link, only to members
      // that may not know it yet (0071): a device not paired must not get a link that may still let people in.
      // Never with the secret half of its key (0121): only this device, its holder, proves it holds it (linkProof).
      ...(shown && (this.ctx.ticket() || paired) ? { link: withoutSecret(shown) } : {}),
      // To a device that may not know this one is in (0072): what shows it is. Only once it has shown it knows the
      // workspace's secret, and said it does not know this one (0136: prove).
      ...(proving ? { proof: await this.ctx.identity.proof() } : {}),
      // Joining: the key its join will be signed with, for the device letting it in to give its word for (1054: the
      // join carries that word; nothing is said in the policy by the device letting in).
      // Joined, to a member that may not have heard (0136): the same, as it holds the link still, so that member lets
      // it in as the one it joined through did.
      ...(this.ctx.joining() && this.ctx.ticket() ? await this.joiningProof(this.ctx.ticket()!) : shown && paired && !link.accepted ? await this.joinedProof(shown, link.key) : {}),
    };
  }

  /**
   * What this device shows a device it asks for the workspace on a connection (1040's sixth decision; asking.ts):
   * that it knows the workspace's secret, its key of before, and the link it joins by, or joined by, with the words
   * that show it holds it, as a hello shows them. Joined, only to a device in the workspace as this one's records say, as its hello does. Nothing where its
   * key is all it has to show.
   */
  async shows(to: string): Promise<Shown | undefined> {
    const joining = this.ctx.joining();
    const was = joining ? null : this.ctx.was(to);
    const link = await this.linkToShow();
    const by = !link ? {} : joining && this.ctx.ticket() ? await this.joiningProof(this.ctx.ticket()!) : (await this.ctx.identity.members()).some((m) => m.key === to) ? await this.joinedProof(link, to) : {};
    const secret = joining ? '' : this.ctx.ws().secret;
    const shown = { ...(secret ? { belongs: belongsFor(secret, this.ctx.myKey(), to) } : {}), ...(was ? { was } : {}), ...(link && by.linkProof ? { link: withoutSecret(link), ...by } : {}) };
    return Object.keys(shown).length ? shown : undefined;
  }

  /**
   * Having joined by a link, for a member that has not said it holds this device's join (0136): what a device joining
   * shows, the key it signs with and the link's key's word for it. Since 0121 a link is shown without its key's secret
   * half and let in only with that word, which was sent only while joining: a member that had not heard of this
   * device from the one that let it in (gone offline first) turned it away. Not once the member has acknowledged the
   * join (a device shown both, already in, is sent the whole of the records again: hello); nothing for a link from
   * before, which has no key.
   */
  private async joinedProof(shown: string, device: string): Promise<{ signer?: string; linkProof?: string; holderProof?: string }> {
    let l: ReturnType<typeof decodeLink>;
    try {
      l = decodeLink(shown);
    } catch {
      return {};
    }
    if (!(l.linkSecret || l.bound) || !l.grant?.linkKey) return {};
    const signing = await this.ctx.signingKeyNow();
    const signer = signing.publicKey.toString('hex');
    if (await this.ctx.identity.holdsJoin(device, l.id, signer)) return {};
    const proof = linkProofFor(l, signer);
    const holder = holderProofFor(l, signing, this.ctx.myKey());
    return proof && holder ? { signer, linkProof: proof, holderProof: holder } : {};
  }

  /**
   * Joining by a link: the signing key its join is signed with, the link's key's word that it is its holder's (0121),
   * and that key's word that it joins from this device (0654).
   */
  private async joiningProof(ticket: string): Promise<{ signer: string; linkProof?: string; holderProof?: string }> {
    const signing = await this.ctx.signingKeyNow();
    const signer = signing.publicKey.toString('hex');
    const l = decodeLink(ticket);
    const proof = linkProofFor(l, signer);
    const holder = proof ? holderProofFor(l, signing, this.ctx.myKey()) : null;
    return { signer, ...(proof ? { linkProof: proof } : {}), ...(holder ? { holderProof: holder } : {}) };
  }

  /** Whether a device is in the workspace this one was forked from, as its records say (0072): it meets this one as a fork's. */
  private async ofOrigin(device: string): Promise<boolean> {
    const origin = this.ctx.ws().forkedFrom?.split('@')[0];
    return !!origin && (await this.ctx.identity.devicesOf(origin)).has(device);
  }

  /**
   * The link to show: the one this device is joining by, else the one it joined by, where it can still be read. One kept
   * from long ago, of a form no longer read (0761), is not shown, or no hello could be said at all: the device's records
   * show that it is in (the Mac of 21 December: online to no one, syncing with no one).
   */
  private async linkToShow(): Promise<string | null> {
    const ticket = this.ctx.ticket();
    if (ticket) return ticket;
    const joined = await this.ctx.identity.joinedLink();
    if (!joined) return null;
    try {
      decodeLink(joined);
      return joined;
    } catch {
      return null;
    }
  }

  /**
   * A device that does not know this one (its hello's digest empty) and has shown it knows the workspace's secret
   * (0136): sent, once, a hello saying who this device is, with what shows it is in (proof). Never in the first
   * hello, which goes before anything is heard, to whoever connects; not to a device turned away, nor while joining
   * (a device joining shows its link instead). The other, not knowing this one, waits for it (heard).
   */
  async prove(link: PeerLink, h: Extract<ControlMessage, { type: 'hello' }>): Promise<void> {
    if (link.proved || h.digest !== '' || this.ctx.joining() || link.closed || link.state.at === 'turned-away') return;
    // Or, where it showed no secret this device knows, a device in the workspace by this one's records (1040): its
    // connection shows it holds that device's key, and the secret was made anew while this one was away or removed.
    if (!link.belongs && !(await this.ctx.identity.members()).some((m) => m.key === link.key)) return;
    if (link.proved || link.closed) return;
    link.proved = true;
    link.send(await this.helloFor(link, null, true));
  }
}
