// The topics this device is on (0050, 0099, 0121): the workspace's, from its secret (this week's and last), the
// workspace it was forked from, and every invite link that still lets people in; joining by a link without the
// secret, only the link's. Chosen again at the next week, the next link expiring, and when the secret or the links
// change; with them, the local network's codes, and the key this device is under on the DHT (0677). Part of a
// workspace's node (node.ts), which it reaches through AnnouncingContext.
import type { Discovery } from 'hyperswarm';
import type { KeyPair } from '../keys.js';
import type { WorkspaceIdentity } from './config.js';
import type { Identity } from './identity.js';
import { TOPIC_WEEK, lanKeyFor, topicsFor, weekOf } from './topics.js';

/** The swarm, as announcing uses it. */
interface Announcer {
  join(topic: Buffer, o: { server: boolean; client: boolean }): Discovery;
  leave(topic: Buffer): Promise<void>;
}

/** What announcing reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface AnnouncingContext {
  /** The node's swarm, once there is one. */
  swarm(): Announcer | null;
  closing(): boolean;
  ws(): WorkspaceIdentity;
  /** Joining by a link without the secret (NodeOptions.joinAs): the link's topic. */
  joinTopic(): string | undefined;
  joining(): boolean;
  readonly identity: Identity;
  signingKeyNow(): Promise<KeyPair>;
  log(m: string): void;
  logUnlessClosing(e: Error): void;
  membersChanged(): Promise<void>;
  /** Say where this device is on the local network, asking the others to (lan.ts). */
  sayOnLan(): void;
  /**
   * Be on the DHT under the key this device should be under now (node.ts, rekey: a member's of the week, 0677), its
   * swarm made again where it is another: its topics then joined anew.
   */
  rekey(): Promise<void>;
}

export class Announcing {
  /** The topics this device is on (by hex): the workspace's, this week's and last; its origin's; the live invite links'. */
  readonly discoveries = new Map<string, { d: Discovery; client: boolean }>();
  /** When the topics change next: a new week, or a link expiring. */
  private topicTimer: NodeJS.Timeout | undefined;
  private topicsChanging: Promise<void> = Promise.resolve();
  /** The local network's codes (lan.ts), as said there. */
  lanKeys: Buffer[] = [];

  constructor(private readonly ctx: AnnouncingContext) {}

  /**
   * Be on the topics this device should be on, and on no others: the
   * workspace's (from its secret: this week's and last week's, topicsFor), the
   * workspace it was forked from (a fork still meets its devices, to fetch from
   * by hand), and every invite link that still lets people in, announced so its
   * holder finds a member (from the link records; this device need not have
   * made it). Joining by a link without the secret: only the link's topic,
   * looked up. Again at the next week, the next link expiring, and when the
   * secret or the links change.
   */
  retopic(): Promise<void> {
    this.topicsChanging = this.topicsChanging.then(() => this.retopicNow()).catch((e: Error) => this.ctx.log(`peers: topics: ${e.message}`));
    return this.topicsChanging;
  }

  private async retopicNow(): Promise<void> {
    await this.ctx.rekey();
    const swarm = this.ctx.swarm();
    if (!swarm || this.ctx.closing()) return;
    const want = new Map<string, { server: boolean; client: boolean }>();
    let next = (weekOf() + 1) * TOPIC_WEEK;
    if (!this.ctx.ws().secret) {
      const joinTopic = this.ctx.joinTopic();
      if (joinTopic !== undefined) want.set(joinTopic, { server: false, client: true });
    } else {
      for (const t of topicsFor(this.ctx.ws().secret)) want.set(t.toString('hex'), { server: true, client: true });
      const origin = await this.ctx.identity.originSecret();
      if (origin) for (const t of topicsFor(origin)) want.set(t.toString('hex'), { server: true, client: true });
      // A server too (0099): it lets people in by their links while every member is away, so it announces them.
      if (!this.ctx.joining()) {
        // The owner's device: the workspace judged by the rules this build knows (0121), where it is not yet.
        if (await this.ctx.identity.adoptRules(await this.ctx.signingKeyNow()).catch(() => false)) {
          this.ctx.log('peers: this workspace is judged by the latest rules of kuraa’s policy from now on (0121)');
          void this.ctx.membersChanged().catch((e: Error) => this.ctx.logUnlessClosing(e));
        }
        // The owner's device: the fresh start made where there is none (0712); every device: followed.
        if (await this.ctx.identity.freshStart(await this.ctx.signingKeyNow(), (m) => this.ctx.log(m)).catch((e: Error) => (this.ctx.log(`peers: fresh start: ${e.message}`), false))) {
          void this.ctx.membersChanged().catch((e: Error) => this.ctx.logUnlessClosing(e));
        }
        // A link from before that has expired since (its grant counts without anyone letting its holder in): unlinked.
        await this.ctx.identity.unlinkStale(await this.ctx.signingKeyNow()).catch((e: Error) => this.ctx.log(`peers: could not unlink old invite links: ${e.message}`));
        const links = await this.ctx.identity.linkTopics();
        for (const t of links.topics) if (!want.has(t)) want.set(t, { server: true, client: false });
        if (links.next && links.next < next) next = links.next;
      }
    }
    for (const [hex] of this.discoveries) {
      if (want.has(hex)) continue;
      this.discoveries.delete(hex);
      void swarm.leave(Buffer.from(hex, 'hex')).catch(() => undefined);
    }
    for (const [hex, o] of want) if (!this.discoveries.has(hex)) this.discoveries.set(hex, { d: swarm.join(Buffer.from(hex, 'hex'), o), client: o.client });
    // The local network's codes (lan.ts): the secret's, and each link's topic (a link's holder knows only that).
    const lanKeys = [...(this.ctx.ws().secret ? [lanKeyFor(this.ctx.ws().secret)] : []), ...[...want].filter(([, o]) => !o.client || !this.ctx.ws().secret).map(([hex]) => Buffer.from(hex, 'hex'))];
    const changed = lanKeys.map((k) => k.toString('hex')).join() !== this.lanKeys.map((k) => k.toString('hex')).join();
    this.lanKeys = lanKeys;
    if (changed) this.ctx.sayOnLan();
    clearTimeout(this.topicTimer);
    this.topicTimer = setTimeout(() => void this.retopic(), Math.min(Math.max(next - Date.now(), 0) + 1000, 2 ** 31 - 1));
    this.topicTimer.unref();
  }

  /** The node is closing: no more choosing topics on a timer. */
  close(): void {
    clearTimeout(this.topicTimer);
  }
}
