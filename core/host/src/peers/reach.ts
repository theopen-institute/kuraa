// Finding the workspace's devices again (0028, 0071, 0099): dialling a device for a while when there is reason to
// think it is there, looking the workspace up again on a schedule while a member is missing (away devices less
// often), telling the devices connected here whom this one is connected to, and reaching a member another device is
// connected to, directly or else through that device (a tunnel). Part of a workspace's node (node.ts), which it
// reaches through ReachContext.
import type { Discovery } from 'hyperswarm';
import type { Identity } from './identity.js';
import type { Hints } from './hints.js';
import type { PeerLink } from './link.js';

/**
 * How long a device is dialled for (Hyperswarm's own tries, backing off) when
 * there is reason to think it is there: this device just started, it was just
 * paired, or another device says it is connected to it. Then it is let be.
 */
const DIAL_MS = 60_000;

/**
 * While a member is missing, the workspace's topic is looked up again this long
 * after it went (or after this device started, or the network changed): one
 * lookup finds every device of the workspace that is online, however many are
 * missing. Each waits up to a quarter more at random, so two devices that lost
 * each other at once do not both look, and dial, at the same moment. After the
 * last, the last goes on (0071), for as long as anyone is missing: Hyperswarm's
 * own lookup every ten minutes does nothing for a device that reaches its
 * members only over TCP, nor for one whose members' topics changed meanwhile.
 */
const LOOKUPS_MS = [15_000, 60_000, 120_000, 240_000, 480_000];
/**
 * Joining by a link: sooner at first, as someone is waiting on it, and only the link's topic finds the members (0677:
 * they are not under the keys the link names), which a member announces a moment after making the link.
 */
const JOINING_LOOKUPS_MS = [3_000, 6_000, 15_000, 60_000];

/** A device not seen for this long is away: dialled every AWAY_DIAL_MS at most (lookup). */
const DAY_MS = 24 * 3600_000;
const AWAY_DIAL_MS = 6 * 3600_000;

/** A device that turned this one away longer ago than this does so anew: longer than the schedule's longest wait (lookOn). */
const REFUSED_ANEW_MS = 20 * 60_000;

/** How long a device another one reaches is dialled directly before this one goes through that one (a tunnel). */
const TUNNEL_AFTER_MS = 20_000;

/** The swarm, as dialling uses it. */
interface Dialler {
  joinPeer(key: Buffer): void;
  leavePeer(key: Buffer): void;
}

/** What finding the devices reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface ReachContext {
  /** The node's swarm, once there is one. */
  swarm(): Dialler | null;
  /** The keys a device may be under on the DHT (nodeTransport.ts, dhtKeysOf: a member's of the week, 0677). */
  dhtKeysOf(device: string): string[];
  closing(): boolean;
  /** Joining by a link (NodeOptions.joining): the members are not known yet, and the link's topic is looked up. */
  joining(): boolean;
  myKey(): string;
  /** The node's workspace's id. */
  workspace(): string;
  links(): Map<string, PeerLink>;
  readonly identity: Identity;
  hints(): Hints;
  log(m: string): void;
  /** NodeOptions.dialMs, lookupsMs, tunnelAfterMs: tests' shorter times. */
  dialMs(): number | undefined;
  lookupsMs(): number[] | undefined;
  tunnelAfterMs(): number | undefined;
  /** Members' servers this device knows take TCP (connections.ts, dialKnown). */
  dialKnown(): Promise<void>;
  /** Say where this device is on the local network, asking the others to (lan.ts). */
  sayOnLan(): void;
  /** A link to the device, not closed. */
  live(key: string): boolean;
  /** Go through `via` to a device (tunnels.ts). */
  tunnelTo(key: string, via: PeerLink): void;
  /** The topics this device is on (node.ts, retopic). */
  discoveries(): Map<string, { d: Discovery; client: boolean }>;
  retopic(): Promise<void>;
}

export class Reaching {
  private lookupTimer: NodeJS.Timeout | undefined;
  private lookupStep = 0;
  /** Devices being dialled, until they are let be (dial). */
  readonly dialling = new Map<string, NodeJS.Timeout>();
  private presenceTimer: NodeJS.Timeout | undefined;
  /** When to go through another device to one not reached directly (reach), by key. */
  private readonly tunnelTimers = new Map<string, NodeJS.Timeout>();
  /** When each away device was last dialled (lookup). */
  private readonly dialledAway = new Map<string, number>();
  /** When each device last turned this one away, or was turned away by it (lookOn). */
  private readonly refusedAt = new Map<string, number>();
  /** Whether the schedule's next look waits (nextLookup). */
  private lookWaits = false;
  /** When each device never seen here was first missed (lookup). */
  private readonly missingSince = new Map<string, number>();

  constructor(private readonly ctx: ReachContext) {}

  /**
   * Dial a device for a while (DIAL_MS): Hyperswarm tries, and tries again
   * backing off, until it connects or the time is up, and then lets it be.
   * Dialling every member for good would cost each device a lookup for each
   * member missing, again and again, for as long as it is gone.
   */
  dial(key: string): void {
    const swarm = this.ctx.swarm();
    if (!swarm || this.ctx.closing() || key === this.ctx.myKey() || this.ctx.links().has(key) || this.dialling.has(key)) return;
    // Under its key of the week, a member (0677): this week's and last, as clocks may disagree near a week's end.
    const pks = this.ctx.dhtKeysOf(key).map((k) => Buffer.from(k, 'hex'));
    for (const pk of pks) swarm.joinPeer(pk);
    const t = setTimeout(() => {
      this.dialling.delete(key);
      for (const pk of pks) swarm.leavePeer(pk);
    }, this.ctx.dialMs() ?? DIAL_MS);
    t.unref();
    this.dialling.set(key, t);
  }

  /**
   * Every dial let go of (the app going to the background, 0327): Hyperswarm forgets whom it was dialling as it
   * suspends, and a dial still in its time here would keep the one made on coming back from being made at all; the
   * device would then be found only by the schedule's first lookup, 15 s on (a round in the background has 20).
   */
  letGo(): void {
    const swarm = this.ctx.swarm();
    for (const [key, t] of this.dialling) {
      clearTimeout(t);
      for (const k of this.ctx.dhtKeysOf(key)) swarm?.leavePeer(Buffer.from(k, 'hex'));
    }
    this.dialling.clear();
  }

  /**
   * No look while the app is away: one due in a moment would dial on a swarm let go of, and keep the device from being
   * dialled on coming back (lookAgain starts the schedule then).
   */
  stopLooking(): void {
    clearTimeout(this.lookupTimer);
    this.lookWaits = false;
    this.soonDue = null;
  }

  /** Whether a member has no connection here that it was let in on. */
  private async missing(): Promise<boolean> {
    // Joining: every device of the workspace is missing, found only by the link's topic since members are under keys
    // of the week (0677), so looked up again on the schedule until one lets this one in.
    if (this.ctx.joining()) return true;
    return (await this.ctx.identity.members()).some((m) => !this.ctx.links().get(m.key)?.accepted);
  }

  /** Look the workspace up again on the schedule (LOOKUPS_MS), from its start: a member went, this device started, the network changed. */
  lookAgain(): void {
    // One due in a moment (lookSoon) is sooner than the schedule's first, and goes on with the schedule.
    if (this.soonDue !== null) return;
    clearTimeout(this.lookupTimer);
    this.lookupStep = 0;
    this.nextLookup();
  }

  /**
   * Look the workspace up at once, then on the schedule from its start: the network back. Offline a while, the schedule
   * has reached its longest wait (8 minutes), and the devices and servers waited that long to be reached again,
   * the page warning that it does not sync meanwhile.
   */
  lookNow(): void {
    clearTimeout(this.lookupTimer);
    this.soonDue = null;
    this.lookupStep = 0;
    void this.lookup().catch((e: Error) => {
      this.ctx.log(`peers: looking for the workspace's devices: ${e.message}`);
      this.nextLookup();
    });
  }

  /**
   * Look the workspace up in a moment (`ms`, and up to a half more at random), then on the schedule from its start
   * (0985): a device that was just here went, or the network changed under this one. The schedule's first wait is for
   * a device that may be gone for long; one lost while both are in use is most often back at once, on another network
   * or after a moment's gap. Asked again before it is due, it waits no longer than it did.
   */
  lookSoon(ms: number): void {
    if (this.ctx.closing()) return;
    const due = Date.now() + ms;
    if (this.soonDue !== null && this.soonDue <= due) return;
    clearTimeout(this.lookupTimer);
    this.lookWaits = false;
    this.lookupStep = 0;
    this.soonDue = due;
    this.lookupTimer = setTimeout(() => {
      this.soonDue = null;
      void this.lookup().catch((e: Error) => {
        this.ctx.log(`peers: looking for the workspace's devices: ${e.message}`);
        this.nextLookup();
      });
    }, ms + Math.random() * (ms / 2));
    this.lookupTimer.unref();
  }

  /**
   * A device was here and one of the two told the other to go (1032): looked for on the schedule, from its start the first
   * time, and from then on where the schedule stands, so less and less often for as long as it goes on. As a device lost
   * (lookSoon), it was met and told to go again every two or three seconds, for as long as both ran. What may change its
   * mind (either of them started again or updated, the network back) looks at once by itself.
   */
  lookOn(key: string): void {
    const now = Date.now();
    const before = this.refusedAt.get(key);
    this.refusedAt.set(key, now);
    if (before === undefined || now - before > REFUSED_ANEW_MS) return this.lookAgain();
    if (!this.lookWaits) this.nextLookup();
  }

  /** When a look in a moment (lookSoon) is due, while one waits. */
  private soonDue: number | null = null;

  private nextLookup(): void {
    // A look due in a moment goes on with the schedule itself; and one timer only, whichever lookup ends here: two
    // under way together (a look now, and one a moment on) each started a schedule of its own, for good.
    if (this.soonDue !== null) return;
    clearTimeout(this.lookupTimer);
    const delays = this.ctx.lookupsMs() ?? (this.ctx.joining() ? JOINING_LOOKUPS_MS : LOOKUPS_MS);
    if (this.ctx.closing() || !delays.length) return;
    // After the last, the last again: lookup stops the schedule once no one is missing.
    const ms = delays[Math.min(this.lookupStep++, delays.length - 1)]!;
    this.lookWaits = true;
    this.lookupTimer = setTimeout(() => void this.lookup().catch((e: Error) => this.ctx.log(`peers: looking for the workspace's devices: ${e.message}`)), ms + Math.random() * (ms / 4));
    this.lookupTimer.unref();
  }

  /**
   * One lookup of the workspace's topics (Hyperswarm dials whom it finds), while
   * anyone is missing; the schedule stops once no one is. The members missing
   * are dialled too, by key (0071): if the workspace's secret was made anew while
   * some were away, those and the others are on different topics, and only
   * dialling brings them together again. Members reached only through another
   * device are tunnelled to again (reach).
   */
  private async lookup(): Promise<void> {
    this.lookWaits = false;
    if (this.ctx.closing() || !(await this.missing())) return;
    // A device not seen for a day (or never: one left by a join that did not finish) is dialled every six hours at
    // most, not at every look (0099: a server's members are laptops, mostly away, and it held hundreds of such).
    const now = Date.now();
    for (const m of await this.ctx.identity.members()) {
      if (this.ctx.links().get(m.key)?.accepted) continue;
      // Never seen here: away once it has been missing a day (a device that joined a moment ago is not).
      if (!this.missingSince.has(m.key)) this.missingSince.set(m.key, now);
      const seen = this.ctx.hints().seen[m.key] ?? this.missingSince.get(m.key)!;
      if (now - seen > DAY_MS && now - (this.dialledAway.get(m.key) ?? 0) < AWAY_DIAL_MS) continue;
      if (now - seen > DAY_MS) this.dialledAway.set(m.key, now);
      this.dial(m.key);
    }
    await this.ctx.dialKnown();
    this.ctx.sayOnLan();
    await this.reach();
    for (const [hex, { d, client }] of [...this.ctx.discoveries()]) {
      if (!client) continue;
      // A topic Hyperswarm let go of (it does, when its DHT node cannot announce): joined again.
      await d.refresh().catch(() => {
        this.ctx.discoveries().delete(hex);
        void this.ctx.retopic();
      });
    }
    this.nextLookup();
  }

  /** The devices of this workspace connected here, let in. */
  private connectedHere(): PeerLink[] {
    return [...this.ctx.links().values()].filter((l) => l.accepted && l.hello?.workspace === this.ctx.workspace());
  }

  /** Tell the devices connected here whom this one is connected to (soon, once for a burst of changes). */
  tellPresence(): void {
    clearTimeout(this.presenceTimer);
    this.presenceTimer = setTimeout(() => {
      const here = this.connectedHere();
      for (const l of here) l.send({ type: 'present', keys: here.map((x) => x.key).filter((k) => k !== l.key) });
    }, 200);
    this.presenceTimer.unref();
  }

  /**
   * Members another device is connected to and this one is not: dialled, for a
   * while. Of the two, only the one with the lower key dials, so they do not
   * both spend the few tries a hard router allows at the same moment (each hears
   * of the other through the same device).
   */
  async reach(): Promise<void> {
    const members = new Set((await this.ctx.identity.members()).map((m) => m.key));
    for (const l of this.connectedHere()) {
      for (const k of l.present) {
        if (!members.has(k) || this.ctx.myKey() > k || this.ctx.live(k)) continue;
        this.dial(k);
        // Not reached directly in a while (both on hard networks, or one where the DHT cannot go): through a device that is.
        if (this.tunnelTimers.has(k)) continue;
        const t = setTimeout(() => {
          this.tunnelTimers.delete(k);
          const via = this.through(k)[0];
          if (via && !this.ctx.live(k)) this.ctx.tunnelTo(k, via);
        }, this.ctx.tunnelAfterMs() ?? TUNNEL_AFTER_MS);
        t.unref();
        this.tunnelTimers.set(k, t);
      }
    }
  }

  /** Members not connected here that a device connected here says it is connected to. */
  through(key: string): PeerLink[] {
    return this.ctx.links().get(key)?.accepted ? [] : this.connectedHere().filter((l) => l.present.has(key));
  }

  /** The node is closing: no more looking, telling, or going through another (the dialling is let be by the node). */
  close(): void {
    clearTimeout(this.lookupTimer);
    clearTimeout(this.presenceTimer);
    for (const t of this.tunnelTimers.values()) clearTimeout(t);
  }
}
