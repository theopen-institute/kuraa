// Work sent to another device and offered to the others (0368), beside work.ts, which carries the asking and the
// answering: which devices of the workspace offer what, work asked of them in turn, what is done elsewhere stopped, and
// what this device offers, said in its hello. Of whatever kinds its host gives (WorkGiven; 1000 M4: Kuraa's runs and
// renders, device-work.ts). Peers' (peers.ts), which hands on the work its links bring.
import type { SyncHost } from './sync-host.js';
import type { PeerLink } from './link.js';
import type { PeerNode } from './node.js';
import { offersForMe, readOffers, type Offer } from './offers.js';
import { Work, type WorkAsk, type WorkKind, type WorkMade } from './work.js';
import { paced, SAVING_BATTERY, type Paced } from '../base/paces.js';

/** The kinds of work a host gives the peer layer, to offer to the other devices, do for them and ask of them (0368; 1000 M4). */
export interface WorkGiven {
  readonly kinds: readonly WorkKind[];
  /** Told when what its kinds offer may have changed; the function stops it. */
  onOffers(fn: () => void): () => void;
  /** Syncing started: what waits for a device, looked after while it runs (`dir`: where the peers' state is kept). */
  started(elsewhere: WorkElsewhere, dir: string): WorkWaiting;
}

/** What a host has waiting for a device, as the peer layer tells it. */
export interface WorkWaiting {
  /** A device was let in, or said what it offers. */
  devices(): void;
  /** The device's budget changed (0389). */
  again(): void;
  /** Syncing stops. */
  stop(): void;
}

/** A device that offers some work (0368, WorkElsewhere.offering): who it is, whether it is connected now, and what it offers. */
export interface OfferingDevice {
  key: string;
  name: string;
  server: boolean;
  /** This device's person's own. */
  own: boolean;
  online: boolean;
  /** When it was last connected, or said what it offers (ms since 1970); now, while connected. */
  lastSeen: number | null;
  offers: Offer[];
}

/** What work elsewhere is given of Peers' own: whether it has closed, and whether the device saves its battery (0389). */
export interface WorkElsewherePort {
  closed(): boolean;
  savingBattery(): boolean;
}

/** Work asked of other devices, and offered to them (0368). */
export class WorkElsewhere {
  constructor(
    private readonly host: SyncHost,
    private readonly node: PeerNode,
    private readonly stateDir: string,
    private readonly port: WorkElsewherePort,
    /** What the host gives: none, nothing is offered, asked or done. */
    private readonly given: WorkGiven | null,
  ) {
    this.work = new Work({
      kinds: given?.kinds ?? [],
      myPerson: () => this.node.personOfDevice(this.node.myKey),
      asker: async (key) => {
        if (!(await this.node.identity.members()).some((m) => m.key === key)) return null;
        const person = this.node.personOfDevice(key);
        return { key, person, name: (await this.node.identity.personOf(key))?.name ?? key.slice(0, 8) };
      },
      mayRead: (key, path) => this.node.mayReadSpace(key, this.host.spaceOf(path)),
      mayWrite: (key, path) => this.node.mayWrite(key, path, this.host.spaceOf(path)),
      log: (m) => this.host.log(m),
    });
  }

  /** Work asked of other devices, and asked of this one (0368, work.ts). */
  readonly work: Work;

  /** The devices online that would do it for this one, each with its link, as it stands when its turn comes. */
  private async *inTurn(kind: string, ask: WorkAsk, test: (offer: Offer) => boolean, first?: string): AsyncGenerator<{ device: OfferingDevice; link: PeerLink }> {
    const devices = (await this.offeredForMe(kind, test, ask.path)).filter((d) => d.online);
    devices.sort((a, b) => Number(b.key === first) - Number(a.key === first));
    for (const device of devices) {
      const link = this.node.links.get(device.key);
      if (link?.accepted && !link.closed) yield { device, link };
    }
  }

  /**
   * Work asked of another device by message (0368): of those connected that offer it for this one (their offers as
   * `test` asks: a server, then this person's own, then others'; `first` before them, where it is one), each in turn
   * until one takes it. The record of it there, and which device; or why none did, `stopped` where a person stopped it
   * (stopAsked), and no other is asked.
   */
  async ask(kind: string, ask: WorkAsk, test: (offer: Offer) => boolean, first?: string): Promise<{ device: OfferingDevice; record: Record<string, unknown> } | { why: string | null; stopped?: true }> {
    let why: string | null = null;
    for await (const { device, link } of this.inTurn(kind, ask, test, first)) {
      const answer = await this.work.ask(link, kind, ask);
      if (answer.ok) return { device, record: answer.record };
      if (answer.stopped) return { why: answer.why, stopped: true };
      why = `${device.name}: ${answer.why}`;
    }
    return { why };
  }

  /**
   * Work asked of another device over a stream (0368, step 4), as `ask`, until one does not refuse: each named as it is
   * asked (`asking`). What it made (or why it could not), and which device; or why none would.
   */
  async askStream(kind: string, ask: WorkAsk, test: (offer: Offer) => boolean, o: { asking: (device: string) => void; progress: (m: string) => void; signal: AbortSignal }): Promise<{ device: string; answer: Exclude<WorkMade, { refused: string }> } | { why: string | null }> {
    let why: string | null = null;
    for await (const { device, link } of this.inTurn(kind, ask, test)) {
      if (o.signal.aborted) break;
      o.asking(device.name);
      const answer = await this.work.askStream(link, kind, ask, o.progress, o.signal);
      if (!('refused' in answer)) return { device: device.name, answer };
      why = `${device.name}: ${answer.refused}`;
    }
    return { why };
  }

  /**
   * The devices that would do work of a kind for this one (0368), in `offering`'s order: those whose offer of it, as
   * `test` asks, is for the members, or for their own person's devices and this is one; and where a document is given,
   * only those whose person reads it (0073, step 0), as what is asked and what it makes go to them.
   */
  async offeredForMe(kind: string, test: (offer: Offer) => boolean = () => true, path?: string): Promise<OfferingDevice[]> {
    const forMe = (offers: readonly Offer[], own: boolean) => offersForMe(offers, kind, own).some(test);
    return this.readersOf(path, (await this.offering((offers) => forMe(offers, true))).filter((d) => forMe(d.offers, d.own)));
  }

  /**
   * Of these devices, those whose person reads the document (0073, step 0): work about it is sent to no other, as the
   * device asked refuses it anyway (work.ts) and the asking would have handed over its code, path and comments
   * first. Before 0073, servers and the owner read every space, so only a member's own device could be left out;
   * once they read only what they are readers of, this is what keeps a space's code and comments with its readers.
   * All of them, where no document is given.
   */
  private readersOf(path: string | undefined, devices: OfferingDevice[]): OfferingDevice[] {
    if (path === undefined) return devices;
    const space = this.host.spaceOf(path);
    return devices.filter((d) => this.node.mayReadSpace(d.key, space));
  }

  /** Stop what is done for a document on the devices this one asked (0368). */
  stopAsked(path: string): void {
    this.work.stopAsked(path, (key) => {
      const l = this.node.links.get(key);
      return l?.accepted && !l.closed ? l : undefined;
    });
  }

  /** What another device of the workspace offers to do, live or as it last said (0368), each offer read by its kind here. */
  offersOf(key: string): { offers: Offer[]; at: number; live: boolean } | null {
    const heard = this.node.offersOf(key);
    return heard && { ...heard, offers: readOffers(heard.offers, this.given?.kinds ?? []) };
  }

  /** A device was let in, or said what it offers: what waits for one tried. */
  devices(): void {
    this.waiting?.devices();
  }

  private offersClock: Paced | undefined;
  private waiting: WorkWaiting | undefined;
  private stopOffers: (() => void) | undefined;

  /** What this device offers to do (0368), made from what its host can do now, said in its hello where it changed. */
  private async sayOffers(): Promise<void> {
    if (this.port.closed() || !this.given) return;
    try {
      this.node.sayOffers((await Promise.all(this.given.kinds.map((k) => k.offers()))).flat());
    } catch (e) {
      this.host.log(`peers: what this device offers could not be worked out: ${(e as Error).message}`);
    }
  }

  /**
   * The workspace's other devices that offer what `test` asks (0368), as this device knows them now: connected, or as
   * each last said, with when. In the order work would go to them: servers, then this person's own devices, then
   * others'; connected before not; the one heard from most recently first.
   */
  async offering(test: (offers: Offer[]) => boolean): Promise<OfferingDevice[]> {
    const id = this.node.identity;
    const me = (await id.personOf(this.node.myKey))?.key ?? null;
    const out: (OfferingDevice & { rank: number })[] = [];
    const names = await id.deviceNames();
    for (const m of await id.devicesToMeet()) {
      // Nor any while this device reads itself as out and listens (node.ts, listeningOut): a run or a render would hand it the document.
      if (m.key === this.node.myKey || this.node.listeningOut()) continue;
      const heard = this.offersOf(m.key);
      if (!heard || !test(heard.offers)) continue;
      const server = await id.isServerDevice(m.key);
      const own = !!me && (await id.personOf(m.key))?.key === me;
      out.push({ key: m.key, name: names.get(m.key) ?? m.name, server, own, online: heard.live, lastSeen: heard.live ? Date.now() : this.node.lastSeen(m.key) ?? heard.at, offers: heard.offers, rank: server ? 0 : own ? 1 : 2 });
    }
    return out
      .sort((a, b) => a.rank - b.rank || Number(b.online) - Number(a.online) || (b.lastSeen ?? 0) - (a.lastSeen ?? 0))
      .map(({ rank: _, ...d }) => d);
  }

  /** Start: what this device offers said, and what waits for a device tried (as Peers starts syncing). */
  start(): void {
    // What this device offers to do (0368): said in its hello, made again when its host says it may have changed (where
    // code runs comes or goes), and every five minutes (a renderer's program fetched, say; every fifteen while the
    // device saves its battery: 0389).
    void this.sayOffers();
    this.stopOffers = this.given?.onOffers(() => void this.sayOffers());
    this.offersClock = paced(() => this.sayOffers(), () => (this.port.savingBattery() ? SAVING_BATTERY.offersMs : 5 * 60_000), 5 * 60_000);
    this.waiting = this.given?.started(this, this.stateDir);
  }

  /** The budget changed: the clock's wait made anew, at its new pace, and what waits told. */
  again(): void {
    this.offersClock?.again();
    this.waiting?.again();
  }

  /** Stop the clock, listening for what is offered, and what waits. */
  stop(): void {
    this.offersClock?.stop();
    this.waiting?.stop();
    this.stopOffers?.();
  }
}
