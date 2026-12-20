// Work sent to another device and offered to the others (0368), beside work.ts, which carries the asking and the
// answering: which devices of the workspace offer what (run code, render), a chunk run or a render asked of one of them
// in turn, what runs elsewhere stopped, runs waiting for a device that is offline (waiting.ts), and what this device
// offers, said in its hello. Peers' (peers.ts), which answers for it and hands on the work its links bring.
import type { SyncHost } from './sync-host.js';
import type { PeerNode } from './node.js';
import type { Offer } from './offers.js';
import { offersHere } from './offersHere.js';
import { runsMessage } from '../run-messages.js';
import { Work, type RenderAnswer, type RenderAsk, type WorkRun } from './work.js';
import { WaitingRuns } from './waiting.js';
import { join } from 'node:path';
import type { RunRecord } from '@kuraa-writer/run-kit';
import { paced, SAVING_BATTERY, type Paced } from '../base/paces.js';

/** A device that offers some work (0368, Peers.offering): who it is, whether it is connected now, and what it offers. */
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

/** Work asked of other devices, offered to them, and waiting for one (0368). */
export class WorkElsewhere {
  constructor(
    private readonly host: SyncHost,
    private readonly node: PeerNode,
    private readonly stateDir: string,
    private readonly port: WorkElsewherePort,
  ) {}

  /** Work asked of other devices, and asked of this one (0368, work.ts). */
  readonly work = new Work({
    runFor: () => this.host.runner?.runFor ?? 'nobody',
    myPerson: () => this.node.personOfDevice(this.node.myKey),
    asker: async (key) => {
      if (!(await this.node.identity.members()).some((m) => m.key === key)) return null;
      const person = this.node.personOfDevice(key);
      return { key, person, name: (await this.node.identity.personOf(key))?.name ?? key.slice(0, 8) };
    },
    mayRead: (key, path) => this.node.mayReadSpace(key, this.host.spaceOf(path)),
    mayWrite: (key, path) => this.node.mayWrite(key, path),
    run: (asker, run, anyPart) => this.host.runFor(asker, run, anyPart),
    renderFor: () => this.host.runner?.renderFor ?? 'nobody',
    render: (asker, ask, mayRunCode, progress, signal) => this.host.renderFor(asker, ask, mayRunCode, progress, signal),
    stop: (path) => {
      if (this.host.runner?.enabled) this.host.runner.interrupt(path);
    },
    log: (m) => this.host.log(m),
  });
  /** The device each document's runs were last taken by (0368): asked first again, as its session holds their state. */
  private readonly runsTakenBy = new Map<string, string>();

  /**
   * A chunk run asked of another device (0368): of those connected that offer to run its language for this one (a
   * server, then this person's own, then others'; the one already running the document's session first), each in
   * turn until one takes it. The run as it was queued there, named as that device's; or why none did.
   */
  async runElsewhere(run: WorkRun): Promise<{ record: RunRecord } | { why: string | null }> {
    const devices = (await this.runningFor(run.language, run.path)).filter((d) => d.online);
    const last = this.runsTakenBy.get(run.path);
    devices.sort((a, b) => Number(b.key === last) - Number(a.key === last));
    let why: string | null = null;
    for (const d of devices) {
      const link = this.node.links.get(d.key);
      if (!link?.accepted || link.closed) continue;
      const answer = await this.work.ask(link, run);
      if (answer.ok) {
        this.runsTakenBy.set(run.path, d.key);
        return { record: { ...(answer.record as unknown as RunRecord), device: d.name } };
      }
      why = `${d.name}: ${answer.why}`;
    }
    return { why };
  }

  /**
   * The devices that would run code for this one (0368), in Peers.offering's order: those whose run offer is for the
   * members, or for their own person's devices and this is one; of a language only, where given; and where a
   * document is given, only those whose person reads it (0073, step 0), as the code, its path and what it makes go to
   * them.
   */
  async runningFor(language?: string, path?: string): Promise<OfferingDevice[]> {
    const forMe = (o: Offer, own: boolean) => o.work === 'run' && (o.for === 'members' || (o.for === 'own' && own)) && (!language || o.engines.some((e) => e.handles.includes(language)));
    return this.readersOf(path, (await this.offering((offers) => offers.some((o) => forMe(o, true)))).filter((d) => d.offers.some((o) => forMe(o, d.own))));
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

  /**
   * The devices that would render a file of this extension (`.rmd`) to `format` for this one (0368, step 4), in
   * Peers.offering's order: by an offer for the members, or for their own person's devices and this is one; where a
   * document is given, only those whose person reads it (0073, step 0).
   */
  async renderingFor(extension: string, format: string, path?: string): Promise<OfferingDevice[]> {
    const ext = extension.toLowerCase();
    const forMe = (o: Offer, own: boolean) => o.work === 'render' && (o.for === 'members' || (o.for === 'own' && own)) && o.extensions.includes(ext) && o.formats.includes(format);
    return this.readersOf(path, (await this.offering((offers) => offers.some((o) => forMe(o, true)))).filter((d) => d.offers.some((o) => forMe(o, d.own))));
  }

  /**
   * The formats the devices online would render a file of this extension to for this one (0368, step 4); where a
   * document is given, those whose person reads it (0073, step 0).
   */
  async renderFormatsFor(extension: string, path?: string): Promise<string[]> {
    const ext = extension.toLowerCase();
    const forMe = (o: Offer, own: boolean) => o.work === 'render' && (o.for === 'members' || (o.for === 'own' && own)) && o.extensions.includes(ext);
    const out = new Set<string>();
    for (const d of this.readersOf(path, await this.offering((offers) => offers.some((o) => forMe(o, true))))) {
      if (!d.online) continue;
      for (const o of d.offers) if (forMe(o, d.own) && o.work === 'render') for (const f of o.formats) out.add(f);
    }
    return [...out];
  }

  /**
   * A render asked of another device (0368, step 4): of those online that would render it for this one, each in turn
   * until one does not refuse. What it made (or why it could not), and which device; or why none would.
   */
  async renderElsewhere(extension: string, ask: RenderAsk, progress: (m: string) => void, signal: AbortSignal): Promise<{ device: string; answer: Exclude<RenderAnswer, { refused: string }> } | { why: string | null }> {
    const devices = (await this.renderingFor(extension, ask.format, ask.path)).filter((d) => d.online);
    let why: string | null = null;
    for (const d of devices) {
      const link = this.node.links.get(d.key);
      if (!link?.accepted || link.closed || signal.aborted) continue;
      progress(`Rendering on ${d.name}…`);
      const answer = await this.work.askRender(link, ask, progress, signal);
      if (!('refused' in answer)) return { device: d.name, answer };
      why = `${d.name}: ${answer.refused}`;
    }
    return { why };
  }

  /** Stop what runs for a document on the devices this one asked to run it (0368), and what waits for one. */
  stopElsewhere(path: string): void {
    void this.waitingRuns?.drop(path);
    this.work.stopAsked(path, (key) => {
      const l = this.node.links.get(key);
      return l?.accepted && !l.closed ? l : undefined;
    });
  }

  private offersClock: Paced | undefined;
  private waitingClock: Paced | undefined;
  /** Runs waiting for a device that is offline (0368, step 5). */
  waitingRuns: WaitingRuns | null = null;
  private stopOffers: (() => void) | undefined;

  /** What this device offers to do (0368), made from what its host can do now, said in its hello where it changed. */
  private async sayOffers(): Promise<void> {
    if (this.port.closed() || !this.host.runner) return;
    try {
      this.node.sayOffers(await offersHere(this.host.runner, { render: this.host.runner.renderFor, run: this.host.runner.runFor }));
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
      // Nor a device held back (0670: node.ts, heldBack): a run or a render would hand it the document.
      if (m.key === this.node.myKey || this.node.heldBack(m.key)) continue;
      const heard = this.node.offersOf(m.key);
      if (!heard || !test(heard.offers)) continue;
      const server = await id.isServerDevice(m.key);
      const own = !!me && (await id.personOf(m.key))?.key === me;
      out.push({ key: m.key, name: names.get(m.key) ?? m.name, server, own, online: heard.live, lastSeen: heard.live ? Date.now() : this.node.lastSeen(m.key) ?? heard.at, offers: heard.offers, rank: server ? 0 : own ? 1 : 2 });
    }
    return out
      .sort((a, b) => a.rank - b.rank || Number(b.online) - Number(a.online) || (b.lastSeen ?? 0) - (a.lastSeen ?? 0))
      .map(({ rank: _, ...d }) => d);
  }

  /** Start: what this device offers said, and runs waiting for a device tried (as Peers starts syncing). */
  start(): void {
    // What this device offers to do (0368): said in its hello, made again when where code runs comes or goes, and
    // every five minutes (a renderer's program fetched, say; every fifteen while the device saves its battery: 0389).
    void this.sayOffers();
    this.stopOffers = this.host.runner?.onAvailability(() => void this.sayOffers());
    this.offersClock = paced(() => this.sayOffers(), () => (this.port.savingBattery() ? SAVING_BATTERY.offersMs : 5 * 60_000), 5 * 60_000);
    // Runs waiting for a device that is offline (0368, step 5): tried as devices come, and each minute (their day up;
    // every five while the device saves its battery: 0389).
    this.waitingRuns = new WaitingRuns(join(this.stateDir, 'waiting-runs.json'), {
      send: (run) => this.runElsewhere(run),
      tell: (path, record) => this.host.broadcastPath(path, runsMessage(path, { type: 'run', run: record })),
      log: (m) => this.host.log(m),
    });
    void this.waitingRuns.tryAll();
    this.waitingClock = paced(() => this.waitingRuns?.tryAll(), () => (this.port.savingBattery() ? SAVING_BATTERY.waitingMs : 60_000), 60_000);
  }

  /** The budget changed: each clock's wait made anew, at its new pace. */
  again(): void {
    for (const c of [this.offersClock, this.waitingClock]) c?.again();
  }

  /** Stop the clocks, and listening for where code runs. */
  stop(): void {
    this.offersClock?.stop();
    this.waitingClock?.stop();
    this.stopOffers?.();
  }
}
