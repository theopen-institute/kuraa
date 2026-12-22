// What this device says of itself in its hellos as it changes, and what the others said of theirs: what it offers to do
// (0368), said again to each device it is paired with when it differs, and where it can be woken (0400), with the
// phones this one may wake. Part of a workspace's node (node.ts), which it reaches through SayingContext.
import type { ControlMessage, PeerLink } from './link.js';
import type { Hints } from './hints.js';
import { heardOffers, sameOffers, type Offer } from './offers.js';
import { readWake, Wakes, type WakeAddress } from './wake.js';

/** What saying it reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface SayingContext {
  links(): Map<string, PeerLink>;
  /** A hello for a device (node.ts, helloFor). */
  helloFor(link: PeerLink): Promise<ControlMessage>;
  /** What this device remembers of the others (hints.ts), and keeping it. */
  hints(): Hints;
  saveHints(): void;
  logUnlessClosing(e: Error): void;
}

export class Saying {
  /** What this device offers to do (0368), as its hello says: set by its host's peers (sayOffers). */
  offered: Offer[] = [];
  /** What each link's device was last told this one offers, in a hello. */
  private readonly offersSent = new WeakMap<PeerLink, unknown>();
  /** Where this device can be woken (0400), as its hello says: as it was when these peers started, then set by its hub (sayWake). */
  wakeAt: WakeAddress | null;
  /** The phones this device may wake (0400), as their hellos said. */
  readonly wakes: Wakes;

  constructor(private readonly ctx: SayingContext, wake: WakeAddress | null) {
    this.wakeAt = readWake(wake);
    this.wakes = new Wakes({
      kept: () => this.ctx.hints().wakes,
      save: () => this.ctx.saveHints(),
      log: (m) => this.ctx.logUnlessClosing(new Error(m)),
    });
  }

  /** A hello for a link's device, sent, noting what it said this device offers. */
  sendHello(link: PeerLink): Promise<void> {
    return this.ctx.helloFor(link).then((h) => {
      this.offersSent.set(link, (h as { offers?: unknown }).offers);
      link.send(h);
    });
  }

  /**
   * Where this device can be woken changed (0400): said again to every device it is paired with. Null: woken no more
   * (0402: its person signing out), which each forgets as it hears. Settles once each hello is sent.
   */
  sayWake(wake: WakeAddress | null): Promise<void> {
    const w = wake && readWake(wake);
    if (JSON.stringify(w) === JSON.stringify(this.wakeAt)) return Promise.resolve();
    this.wakeAt = w;
    const sent = [...this.ctx.links().values()].filter((l) => l.accepted && !l.closed).map((l) => this.sendHello(l).catch((e: Error) => this.ctx.logUnlessClosing(e)));
    return Promise.all(sent).then(() => undefined);
  }

  /** What this device offers changed (0368): said again to every device it is paired with, if it differs. */
  sayOffers(offers: Offer[]): void {
    if (sameOffers(this.offered, offers)) return;
    this.offered = offers;
    for (const l of this.ctx.links().values()) if (l.accepted && !l.closed) void this.sendHello(l).catch((e: Error) => this.ctx.logUnlessClosing(e));
  }

  /**
   * What another device of the workspace offers to do (0368): as its hello says, connected; else as it last said,
   * with when; null where it never said.
   */
  offersOf(key: string): { offers: Offer[]; at: number; live: boolean } | null {
    const link = this.ctx.links().get(key);
    if (link?.accepted && !link.closed && Array.isArray(link.hello?.offers)) return { offers: heardOffers(link.hello.offers), at: Date.now(), live: true };
    const heard = this.ctx.hints().offers[key];
    return heard ? { ...heard, live: false } : null;
  }

  /** A device let in: its hello said what this device offered before its offers were made (it was let in after they changed, 0368): said again. */
  letIn(link: PeerLink): void {
    void link.said.then(() => {
      const sent = this.offersSent.get(link);
      if (!link.closed && sent !== undefined && !sameOffers(heardOffers(sent), this.offered)) return this.sendHello(link);
    }).catch((e: Error) => this.ctx.logUnlessClosing(e));
  }
}
