// A device let in by a link welcomed, and this device welcomed as it joins (0050, 0072, 0099, 0615): what a device let
// in needs to set itself up, with the workspace's secret, its records in parts; and, joining, the welcome checked
// (the device that sends it shown to be in, a server's secret one the workspace's people made), taken in parts, its
// records taken, and this device's join said in the policy. Part of a workspace's node (node.ts), which it reaches
// through WelcomesContext.
import type { WorkspaceIdentity } from './config.js';
import type { Identity } from './identity.js';
import type { ControlMessage, PeerLink } from './link.js';
import { MAX_RECORDS, inParts, type RecordParts } from './gossip.js';
import { decodeLink } from './invite.js';
import { LINK_KEYLESS } from './inviting.js';
import { BLOCKED_HERE, NOT_SAID_YET } from './policyMaking.js';
import { saidByPeer } from './said.js';
import { readRecord } from './records.js';
import type { SigningKey } from '../signer.js';
import type { LetIn } from './policyOps.js';
import { isHexKey, isSignature } from './shapes.js';

/**
 * The most parts of records a welcome is said to come in (0615: welcome, parts), each MAX_RECORDS at the most: more
 * than a workspace at its limits needs (60,000 records). Said more, the welcome is taken with this many.
 */
const MAX_WELCOME_PARTS = 24;

/** What welcoming reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface WelcomesContext {
  readonly identity: Identity;
  /** The node's workspace, and the one it goes on by once a welcome brings its secret. */
  ws(): WorkspaceIdentity;
  adopted(ws: WorkspaceIdentity): void;
  /** What this device is called. */
  name(): string;
  myKey(): string;
  /** NodeOptions.joining, ticket and branch, as they are now (becomeMember replaces them). */
  joining(): boolean;
  ticket(): string | undefined;
  branch(): Promise<string>;
  /** How records are sent in parts (gossip.ts). */
  parts(): RecordParts;
  /** Signed records taken (node.ts, takeRecords). */
  takeRecords(link: PeerLink, records: unknown[]): Promise<void>;
  /** Tell the devices connected here whom this one is connected to (reach.ts). */
  tellPresence(): void;
  retopic(): Promise<void>;
  /** Who this device is, said again, and its person's (self.ts). */
  sayAgain(): void;
  syncPerson(): Promise<boolean>;
  me(): Promise<{ id: string; name: string } | null>;
  signingKeyNow(): Promise<SigningKey>;
  membersChanged(): Promise<void>;
  close(): Promise<void>;
  /** NodeEvents.out and welcome. */
  out(why: string): void;
  welcomed(link: PeerLink, m: Extract<ControlMessage, { type: 'welcome' }>, fromServer: boolean): void;
  log(m: string): void;
}

export class Welcomes {
  /** Joining: let in, and in the workspace with its own join (welcomed); before, records saying it is out wait for that. */
  joinedIn = false;
  /** A welcome in parts (0615), with its records so far, and how many parts are still to come. */
  private readonly welcoming = new WeakMap<PeerLink, { m: Extract<ControlMessage, { type: 'welcome' }>; records: unknown[]; left: number }>();

  constructor(private readonly ctx: WelcomesContext) {}

  /**
   * The join that waited made, now that this device may have said whose it is (node.ts, after syncPerson): refused,
   * it was never made again, and its person held the workspace in no one's People. Whether it was made.
   */
  async joinAgain(): Promise<boolean> {
    // Kept on disk (Identity.joinWaiting; 1064): a restart goes on with it.
    const w = await this.ctx.identity.joinWaiting();
    if (!w) return false;
    const letGo = async (why: string): Promise<false> => {
      this.ctx.log(`peers: the join that waited can never be made, and is let go of: ${why}`);
      await this.ctx.identity.setJoinWaiting(null);
      return false;
    };
    let link: ReturnType<typeof decodeLink>;
    try {
      link = decodeLink(w.link);
    } catch (e) {
      return letGo((e as Error).message);
    }
    try {
      await this.ctx.identity.joinPolicy(link, await this.ctx.signingKeyNow(), w.letIn);
    } catch (e) {
      const why = (e as Error).message;
      // Let go of only where it can never be made (1065): the link without its key, or this device's key out for good.
      // Anything else (the disk full, the key store not answering) passes, and it waits.
      if (why === LINK_KEYLESS || why === BLOCKED_HERE) return letGo(why);
      if (why !== NOT_SAID_YET) this.ctx.log(`peers: the join that waits could not be made just now, and is tried again: ${why}`);
      return false;
    }
    await this.ctx.identity.setJoinWaiting(null);
    return true;
  }

  /**
   * A message from a device, as a welcome takes it (0615): the welcome, or one of the records messages of its parts
   * after it. True where the message was the welcome's, and nothing more is to be done with it.
   */
  async take(link: PeerLink, m: ControlMessage): Promise<boolean> {
    if (m.type === 'welcome') {
      // In parts (0615): its records, and as many messages of them after it, taken together.
      const parts = Math.min(MAX_WELCOME_PARTS, m.parts ?? 0);
      if (!parts || !this.ctx.joining() || link.accepted) {
        await this.welcomed(link, m);
        return true;
      }
      this.welcoming.set(link, { m, records: [...m.records], left: parts });
      return true;
    }
    const welcoming = this.welcoming.get(link);
    if (welcoming) {
      // The rest of its welcome's records; once all have come (or anything else does), the welcome is taken.
      if (m.type === 'records') welcoming.records.push(...m.records.slice(0, MAX_RECORDS));
      if (m.type === 'records' && --welcoming.left > 0) return true;
      this.welcoming.delete(link);
      await this.welcomed(link, { ...welcoming.m, records: welcoming.records });
      if (m.type === 'records') return true;
    }
    return false;
  }

  /**
   * Welcome a device let in by a link (heard): what it needs to set itself up, with the workspace's secret, which the
   * link no longer carries (0050), and this device's word that it let it in, for its join to carry (1054). Its records in parts (0615), the welcome holding as many as fit in one message
   * (a device of a release before takes those whole), the rest in records messages after it, which a device of this
   * release takes with the welcome, and one before takes as records from a device it has let in.
   */
  async welcome(link: PeerLink, letIn?: LetIn | null): Promise<void> {
    const members = (await this.ctx.identity.members()).filter((x) => x.key !== link.key);
    const welcome = { type: 'welcome' as const, name: this.ctx.name(), members: members.map((x) => ({ key: x.key, name: x.name })), branch: await this.ctx.branch(), secret: this.ctx.ws().secret, ...(letIn ? { letIn } : {}) };
    const room = Math.max(0, this.ctx.parts().welcome - Buffer.byteLength(JSON.stringify(welcome)));
    const [first = [], ...rest] = inParts(await this.ctx.identity.records(), { ...this.ctx.parts(), first: room, firstMost: Infinity });
    link.send({ ...welcome, records: first, ...(rest.length ? { parts: rest.length } : {}) });
    for (const records of rest) link.send({ type: 'records', records });
  }

  /**
   * A device let this one in (joining). The link's maker is paired already.
   * Any other must show, by the records it sends, that
   * the link's maker vouches for it (traced from the maker and the devices it
   * came in through, as the link says, signed): someone who only knows the
   * workspace's secret, from an old link, say, does not get to be the device
   * this one starts from. Then its records are taken, and the members it names
   * that are vouched for in the same way.
   */
  private async welcomed(link: PeerLink, m: Extract<ControlMessage, { type: 'welcome' }>): Promise<void> {
    if (!this.ctx.joining()) return;
    // Let in by a server (0099): what it hands over is checked.
    let fromServer = false;
    const records = m.records;
    let members = m.members;
    if (!link.accepted) {
      const t = this.ctx.ticket();
      if (!t || !link.hello || link.hello.workspace !== this.ctx.ws().id) return;
      const l = decodeLink(t);
      // In the workspace, as the policy the link's genesis roots says (0072): someone who only knows its secret is not.
      // In the workspace, a person's device or a server's (0099); a server's welcome is checked (its secret here, its
      // first copy as it is fetched: join.ts), as a person's need not be.
      const known = await this.ctx.identity.devicesIn(records, this.ctx.ws().id);
      known.add(l.issuer.key);
      const people = await this.ctx.identity.devicesIn(records, this.ctx.ws().id, { people: true });
      people.add(l.issuer.key);
      fromServer = !people.has(link.key);
      if (!known.has(link.key)) {
        this.ctx.log(`peers: ${saidByPeer(m.name ?? link.hello.name ?? 'a device')} (${link.key.slice(0, 8)}…) offered to let this device in, but the records it sent do not show it to be in the workspace; not joining through it`);
        link.close();
        return;
      }
      // Holding the link this device joins by (0659): its maker's record of it, which every member announces its topic
      // from. A device removed before the link was made, which may have come by its topic since, has none, and gives
      // a secret made before its removal; the device that made the link, and every member, has it.
      const linkRecord = (r: unknown) => {
        const raw = r as { kind?: unknown; subject?: unknown } | null;
        if (raw?.kind !== 'link' || raw.subject !== l.id) return false;
        return readRecord(r)?.workspace === this.ctx.ws().id;
      };
      if (!records.some(linkRecord)) {
        this.ctx.log(`peers: ${saidByPeer(m.name ?? link.hello.name ?? 'a device')} (${link.key.slice(0, 8)}…) offered to let this device in, but the records it sent do not hold the invite link; not joining through it`);
        link.close();
        return;
      }
      // By the name its welcome says: its hello says none to a device joining, which cannot show it knows the secret (0136).
      const name = await this.ctx.identity.addRemote(link.key, m.name || (link.hello.name ?? 'device'));
      if (!name) {
        // Removed, as this device's own records say: nothing joined through it, and said, not waited on in silence.
        this.ctx.log(`peers: ${saidByPeer(m.name ?? link.hello.name ?? 'a device')} (${link.key.slice(0, 8)}…) offered to let this device in, but it is out of the workspace; not joining through it`);
        link.close();
        return;
      }
      // Taken whole though its connection closed meanwhile: what it gives is the workspace's, not the link's.
      link.letIn();
      link.remote = name;
      members = members.filter((x) => known.has(x.key));
      this.ctx.tellPresence();
    }
    // The workspace's secret, from the device that let this one in (the link did not carry it, 0050).
    if (!this.ctx.ws().secret) {
      const secret = m.secret ?? null;
      // The one the last counted removal carries, as the records it sent say (0916); where none does, from a server
      // (0099), the one the link's maker had.
      const ticket = this.ctx.ticket() ? (() => { try { return decodeLink(this.ctx.ticket()!); } catch { return undefined; } })() : undefined;
      if (secret && !(await this.ctx.identity.secretMatches(records, this.ctx.ws().id, secret, ticket, fromServer))) {
        this.ctx.log(`peers: ${saidByPeer(link.hello?.name ?? link.key.slice(0, 8))}${fromServer ? ' (a server)' : ''} let this device in with a secret that is not the workspace's, as the records it sent say; not joining through it`);
        link.close();
        return;
      }
      if (!secret) {
        this.ctx.log(`peers: ${saidByPeer(link.hello?.name ?? link.key.slice(0, 8))} let this device in without the workspace's secret; not joining through it`);
        link.close();
        return;
      }
      await this.ctx.identity.adopt({ id: this.ctx.ws().id, secret, forkedFrom: this.ctx.ws().forkedFrom });
      this.ctx.adopted({ ...this.ctx.ws(), secret });
      void this.ctx.retopic();
      // Who this device is, said now that it is in a workspace (0072): nothing could be before it had the secret.
      this.ctx.sayAgain();
      await this.ctx.syncPerson();
    }
    await this.ctx.takeRecords(link, records);
    // Let in by a link that puts this person in a group: said in the policy (0066). A server (0099), by a link for one,
    // says so itself, with its key: no person's.
    const person = await this.ctx.me();
    const asServer = !person && !!this.ctx.ticket() && decodeLink(this.ctx.ticket()!).grant?.role === 'server';
    if ((person || asServer) && this.ctx.ticket()) {
      // Whose key this is, on record before the join, which names it: a second welcome came past the first's word of it.
      if (person) await this.ctx.syncPerson();
      const l = decodeLink(this.ctx.ticket()!);
      let failed: string | null = null;
      // The word of the device that let this one in (1054), where it is one: its join carries it.
      const letIn = isHexKey(m.letIn?.by) && isSignature(m.letIn?.sig) && Number.isSafeInteger(m.letIn?.at) && m.letIn.at >= 0 ? { by: m.letIn.by, at: m.letIn.at, sig: m.letIn.sig } : undefined;
      await this.ctx.identity.joinPolicy(l, await this.ctx.signingKeyNow(), letIn).catch(async (e: Error) => {
        // Not said yet whose this device is (its identity's key not here, no vouch kept): made once it is (joinAgain).
        // Kept on disk, so a restart makes it too (1064).
        if (e.message === NOT_SAID_YET) await this.ctx.identity.setJoinWaiting({ link: this.ctx.ticket()!, ...(letIn ? { letIn } : {}) });
        // Its key removed for good (BLOCKED_HERE): out, and said so below, in the words for that.
        else if (e.message !== BLOCKED_HERE) failed = e.message;
        this.ctx.log(`peers: could not join the workspace's policy: ${e.message}`);
      });
      // Not made for any other reason (it could not be written, the link lacks its key): not in. The join ended as
      // done, and its person held a copy that was in no one's People, with nothing saying so.
      if (failed !== null) {
        this.ctx.out(`this device could not say in the workspace that it joined (${failed})`);
        await this.ctx.close();
        return;
      }
    }
    // Out, its own join counted or not (0099): a key removed for good, or a link that did not let it back in.
    if ((await this.ctx.identity.removed()).includes(this.ctx.myKey())) {
      const key = (await this.ctx.signingKeyNow()).publicKey.toString('hex');
      const why = (await this.ctx.identity.policy()).out.keys.has(key)
        ? 'this computer’s key was removed from the workspace for good (lost or stolen), so it cannot join with it again'
        : 'this computer is out of the workspace, and the link did not let it back in';
      this.ctx.log(`peers: ${why}`);
      this.ctx.out(why);
      await this.ctx.close();
      return;
    }
    this.joinedIn = true;
    if ((person || asServer) && this.ctx.ticket()) void this.ctx.membersChanged().catch(() => undefined);
    this.ctx.welcomed(link, { ...m, members }, fromServer);
  }
}
