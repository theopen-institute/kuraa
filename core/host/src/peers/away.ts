// The app going to the background and coming back (a phone's, 0221's step 8, 0360), one turn at a time (0613 L13),
// and a round in the background (a phone woken to sync, 0327): done once the devices it meets and this one have taken
// each other's work. Part of a workspace's node (node.ts), which it reaches through AwayContext.
import type { Member } from './config.js';
import type { PeerLink } from './link.js';
import type { Transport } from './transport.js';

/** What going away and coming back reach of the node they are part of (node.ts builds it): each read as it is when asked. */
export interface AwayContext {
  closing(): boolean;
  myKey(): string;
  links(): Map<string, PeerLink>;
  /** The ways devices reach this one (0249, 0360): the local network first, as it comes back at once. */
  transports(): Transport[];
  /** Every dial let go of (reach.ts, letGo). */
  letGoDials(): void;
  /** The devices to meet, the one seen here last first (nodeTransport.ts, devicesToDial). */
  devicesToDial(): Promise<Member[]>;
  /** The devices this one has to meet (identity.ts, devicesToMeet). */
  devicesToMeet(): Promise<Member[]>;
  dial(key: string): void;
  /** Members' servers this device knows take TCP (connections.ts, dialKnown). */
  dialKnown(): Promise<void>;
  /** Look the workspace up again on the schedule, from its start (reach.ts, lookAgain). */
  lookAgain(): void;
  /** Whether anything is being fetched or served (transfer.ts, busy). */
  busy(): boolean;
  log(m: string): void;
}

export class Away {
  /** Whether the app is away (suspend): no links, its DHT node quiet, until it is back. */
  suspended = false;
  /** What was asked last: away (suspend) or back (resume). Each turn looks at it again after its waits (0613 L13). */
  private wantAway = false;
  /** Suspending and resuming, one turn at a time, in the order asked (0613 L13): never a transport resumed under a suspend. */
  private turning: Promise<void> = Promise.resolve();

  constructor(private readonly ctx: AwayContext) {}

  private turn(fn: () => Promise<void>): Promise<void> {
    const run = this.turning.then(fn);
    this.turning = run.catch(() => undefined);
    return run;
  }

  /**
   * The app going to the background (a phone's, 0221's step 8): every link closed, and Hyperswarm's connections, its
   * discovery and the DHT node suspended (as it asks, before the system stops the process): nothing is left seeming
   * open that the other end has already given up on. resume undoes it.
   */
  suspend(): Promise<void> {
    this.wantAway = true;
    return this.turn(async () => {
      // Back meanwhile (resume asked after this): nothing to undo.
      if (this.ctx.closing() || this.suspended || !this.wantAway) return;
      this.suspended = true;
      this.ctx.letGoDials();
      for (const link of this.ctx.links().values()) link.close();
      // Each transport let go of (0360): the DHT's, and the TCP listener and the local network's socket, which a phone's
      // system may take from a process in the background, so they would not be listening on its return.
      for (const t of this.ctx.transports()) {
        const began = Date.now();
        await t.suspend().catch((e: Error) => this.ctx.log(`peers: could not let go of ${t.name}: ${e.message}`));
        if (Date.now() - began >= 300) this.ctx.log(`peers: going away: letting go of ${t.name} took ${Date.now() - began} ms`);
      }
    });
  }

  /** Back from the background: each transport again, the workspace's devices dialled as at the start. */
  resume(): Promise<void> {
    this.wantAway = false;
    return this.turn(async () => {
      if (this.ctx.closing() || !this.suspended || this.wantAway) return;
      this.suspended = false;
      // Each stage of it said, with how long it has taken: reaching devices again waits for all of it (0327).
      for (const t of this.ctx.transports()) {
        if (this.ctx.closing()) return;
        await t.resume().catch((e: Error) => this.ctx.log(`peers: could not take up ${t.name} again: ${e.message}`));
      }
      // Away again meanwhile (0613 L13): no device dialled, as that suspend comes next.
      if (this.ctx.closing() || this.wantAway) return;
      for (const m of await this.ctx.devicesToDial()) this.ctx.dial(m.key);
      if (this.ctx.closing() || this.wantAway) return;
      await this.ctx.dialKnown();
      this.ctx.lookAgain();
    });
  }

  /**
   * A round in the background (a phone woken to sync, 0327), once resumed: done when this workspace's devices and this
   * one have, as far as can be told, taken each other's work: one of those it has to meet let in (or none to meet), and
   * nothing fetched or served, and no device let in or gone, for `quiet` ms. At `deadline` (ms since 1970), done
   * whatever stands. Says how many devices it was linked with at the end, and whether it was done before the deadline.
   */
  async settle(deadline: number, quiet = 2000): Promise<{ met: number; settled: boolean; metMs: number | null; busyMs: number }> {
    const started = Date.now();
    const toMeet = (await this.ctx.devicesToMeet()).filter((m) => m.key !== this.ctx.myKey()).length;
    let met = -1;
    let still = started;
    // How long until a device was first let in, and for how long something was fetched or served (what a round's
    // time went on: 0327).
    let metMs: number | null = null;
    let busyMs = 0;
    let last = started;
    for (;;) {
      const now = [...this.ctx.links().values()].filter((l) => l.accepted).length;
      const busy = this.ctx.busy();
      if (busy) busyMs += Date.now() - last;
      last = Date.now();
      if (now > 0 && metMs === null) metMs = Date.now() - started;
      if (now !== met || busy) {
        met = now;
        still = Date.now();
      }
      if ((toMeet === 0 || met > 0) && Date.now() - still >= quiet) return { met, settled: true, metMs, busyMs };
      if (this.ctx.closing() || this.suspended || Date.now() >= deadline) return { met, settled: false, metMs, busyMs };
      await new Promise((r) => setTimeout(r, Math.max(0, Math.min(250, deadline - Date.now()))));
    }
  }
}
