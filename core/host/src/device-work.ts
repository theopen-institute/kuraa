// Runs and renders between this device and the workspace's others (0368; 1000 S4: out of host.ts): the kinds of work this
// host gives the peer layer (1000 M4: peers/work.ts, which says who may ask and carries what is between them, and knows
// neither). Asked of a device that would do them for this one, where this one cannot; and done here for one that asks, on
// this host's own copy of the document, once it holds what was asked about.
import { readFile } from 'node:fs/promises';
import type { PresenceUser, RoomMessage } from '@kuraa-writer/session/server';
import { STANDARD_FORMATS, type RunRecord } from '@kuraa-writer/run-kit';
import { hashing } from './base/crypto.js';
import { paced, SAVING_BATTERY } from './base/paces.js';
import type { HostPorts } from './host-ports.js';
import { chunkHolding, whoCould } from './offers.js';
import { offersForMe, type Asker, type OfferingDevice, type WorkAnswer, type WorkElsewhere, type WorkGiven, type WorkKind, type WorkMade } from './peers/index.js';
import type { PersonScope } from './person-scope.js';
import { formatsFor, RENDER, type RenderAsk, renderKind, rendersTo } from './render-work.js';
import { Comments, type RemoteRenders } from './renders.js';
import { extensionOf } from './run-environment.js';
import { runsMessage } from './run-messages.js';
import { newRunId } from './run-sessions.js';
import { enginesOf, RUN, runKind, runs, type WorkRun } from './run-work.js';
import type { Runner } from './runner.js';
import { WaitingRuns } from './waiting-runs.js';
import { inState } from './base/stateFolder.js';

/** How long a run asked by another device waits for the document as that device has it to reach this one (0368). */
const RUN_SYNC_MS = 20_000;
/** How long a render made for another device is kept for it, to give again from that version (0368, step 5). */
const SERVED_RENDER_MS = 3600_000;
/** How many of a document's runs asked of other devices are remembered as this host's (0368): the latest. */
const ASKED_KEPT = 200;

/** What the host gives of its own beside its ports. */
export interface DeviceWorkPort {
  /** A document's open room, if it has one, written to its file and committed, for the other device to have (or to be read here). */
  writeForRender(path: string): Promise<void>;
  /** Tell a document's open pages. */
  broadcastPath(path: string, message: RoomMessage): void;
}

export class DeviceWork implements WorkGiven {
  constructor(
    private readonly host: Pick<HostPorts, 'peers' | 'runner' | 'renders' | 'resolvePath' | 'readPathBytes' | 'typeFor' | 'log' | 'budget'> & { readonly person: PersonScope },
    private readonly port: DeviceWorkPort,
  ) {}

  /** The host's runner, once there is one. */
  private get runner(): Runner | undefined {
    return this.host.runner as Runner | undefined;
  }

  /** Chunk runs (run-work.ts). */
  private readonly runKind = runKind({ runner: () => this.runner, run: (asker, run, anyPart, signal) => this.runFor(asker, run, anyPart, signal) });

  /** Renders (render-work.ts). */
  private readonly renderKind = renderKind({ runner: () => this.runner, render: (asker, ask, mayRunCode, progress, signal) => this.renderFor(asker, ask, mayRunCode, progress, signal) });

  /** What this host does for the workspace's other devices, and asks of them. */
  readonly kinds: readonly WorkKind[] = [this.renderKind, this.runKind];

  /** What they offer may change as where code runs comes or goes. */
  onOffers(fn: () => void): () => void {
    return this.runner?.onAvailability(fn) ?? (() => undefined);
  }

  /** Runs waiting for a device that is offline (0368, step 5), while syncing runs. */
  private waitingRuns: WaitingRuns | null = null;

  /**
   * Syncing started (0368, step 5): the runs that wait for a device tried now, as devices come or say what they offer,
   * and each minute (their day up; every five while the device saves its battery: 0389). Asked by the peers given, not
   * the host's, which has them only once they have started.
   */
  started(elsewhere: WorkElsewhere, dir: string): ReturnType<WorkGiven['started']> {
    const waiting = new WaitingRuns(inState(dir, 'waiting-runs.json'), {
      send: (run) => this.askRun(elsewhere, run),
      tell: (path, record) => this.port.broadcastPath(path, runsMessage(path, { type: 'run', run: record })),
      log: (m) => this.host.log(m),
    });
    this.waitingRuns = waiting;
    void waiting.tryAll();
    const clock = paced(() => waiting.tryAll(), () => (this.host.budget.budget().battery === 'save' ? SAVING_BATTERY.waitingMs : 60_000), 60_000);
    return {
      devices: () => void waiting.tryAll(),
      again: () => clock.again(),
      stop: () => {
        clock.stop();
        if (this.waitingRuns === waiting) this.waitingRuns = null;
      },
    };
  }

  /** A document's runs waiting for a device, as its pages show them. */
  async waitingOf(path: string): Promise<RunRecord[]> {
    return (await this.waitingRuns?.of(path)) ?? [];
  }

  /** The devices that would run code for this one (0368), as WorkElsewhere.offeredForMe has them: of a language, where given; for a document, those whose person reads it. */
  async runningFor(language?: string, path?: string): Promise<OfferingDevice[]> {
    return (await this.host.peers?.elsewhere.offeredForMe(RUN, (o) => !language || enginesOf([o]).some((e) => e.handles.includes(language)), path)) ?? [];
  }

  /** The devices that would render a file of this extension (`.rmd`) to `format` for this one (0368, step 4), as runningFor. */
  async renderingFor(extension: string, format: string, path?: string): Promise<OfferingDevice[]> {
    return (await this.host.peers?.elsewhere.offeredForMe(RENDER, (o) => rendersTo([o], extension, format), path)) ?? [];
  }

  /** The formats the devices online would render a document to for this one, where their person reads it (0368, step 4; 0073, step 0). */
  private async renderFormatsFor(path: string): Promise<string[]> {
    const devices = (await this.host.peers?.elsewhere.offeredForMe(RENDER, undefined, path)) ?? [];
    return [...new Set(devices.filter((d) => d.online).flatMap((d) => formatsFor(offersForMe(d.offers, RENDER, d.own), extensionOf(path))))];
  }

  /** The device each document's runs were last taken by (0368): asked first again, as its session holds their state. */
  private readonly runsTakenBy = new Map<string, string>();

  /** A chunk run asked of the devices online that would run its language for this one, in turn: the run as it was queued there, named as that device's; or why none took it (`stopped`: a person here stopped it meanwhile). */
  private async askRun(elsewhere: WorkElsewhere, run: WorkRun): Promise<{ record: RunRecord } | { why: string | null; stopped?: true }> {
    const asked = await elsewhere.ask(RUN, run, (o) => enginesOf([o]).some((e) => e.handles.includes(run.language)), this.runsTakenBy.get(run.path));
    if (!('record' in asked)) return asked;
    this.runsTakenBy.set(run.path, asked.device.key);
    return { record: { ...(asked.record as unknown as RunRecord), device: asked.device.name } };
  }

  /** Stop what runs for a document on the devices this one asked to run it (0368), and what waits for one. */
  stopElsewhere(path: string): void {
    void this.waitingRuns?.drop(path);
    this.host.peers?.elsewhere.stopAsked(path);
  }

  /**
   * Which other device of the workspace runs code of these languages, where this one cannot (0368), in words; null:
   * none, or not syncing.
   */
  async whoRuns(languages: string[]): Promise<string | null> {
    if (!this.host.peers) return null;
    const devices = await this.host.peers.elsewhere.offering((o) => !languages.length ? o.some((x) => x.work === RUN) : languages.some((l) => runs(o, l)));
    const label = enginesOf(devices[0]?.offers ?? []).find((e) => !languages.length || e.handles.some((h) => languages.includes(h)))?.label;
    return whoCould(devices, label ? `run ${label}` : 'run this code');
  }

  /** Which other device of the workspace would render files of this extension to a format, where this one cannot, in words; null: none, or not syncing. */
  async whoRenders(extension: string, format: string): Promise<string | null> {
    const label = this.host.renders.formatInfo(`x${extension}`, format)?.label ?? STANDARD_FORMATS.find((f) => f.id === format)?.label ?? format.toUpperCase();
    return this.host.peers ? whoCould(await this.host.peers.elsewhere.offering((o) => rendersTo(o, extension, format)), `render this to ${label}`) : null;
  }

  /** Documents rendered on a device that would make them for this one, where this one cannot (0368, step 4). */
  readonly rendering: RemoteRenders = {
    can: async (path, format) => (await this.renderingFor(extensionOf(path), format, path)).some((d) => d.online),
    formats: (path) => this.renderFormatsFor(path),
    render: async (path, format, comments, progress, signal, author) => {
      if (!this.host.peers) return { why: null };
      const text = await this.host.readPathBytes(path);
      const ask = { path, format, hash: hashing('sha256').update(text).digest('hex'), ...(comments.length ? { comments: [...comments] } : {}), ...(author ? { author } : {}) };
      const got = await this.host.peers.elsewhere.askStream(RENDER, ask, (o) => rendersTo([o], extensionOf(path), format), { asking: (device) => progress(`Rendering on ${device}…`), progress, signal });
      return 'why' in got ? got : { device: got.device, ...got.answer };
    },
  };

  /**
   * The runs this host asked other devices for (0368), by document: its pages' to stop, as their own are, told with a
   * document's runs (`askedOf`), so that a page loaded again still shows Stop for them. Kept while the host runs, as
   * its means of stopping them are; the latest few hundred of each document.
   */
  private readonly asked = new Map<string, Set<string>>();

  private askedHere(path: string, record: RunRecord): RunRecord {
    let ids = this.asked.get(path);
    if (!ids) this.asked.set(path, (ids = new Set()));
    ids.add(record.id);
    if (ids.size > ASKED_KEPT) ids.delete(ids.values().next().value!);
    return record;
  }

  /**
   * Your server device opened for work waiting for it (0073, step 4b; its Decided, 7), where `device` is one: by this
   * device, as yours, for a while; it then takes what waits as it comes online. Said where it is not opened.
   */
  private async openServerDeviceFor(device: string): Promise<void> {
    const server = await this.host.peers?.node.identity.serverOfDevice(device).catch(() => null);
    if (!server || !this.host.person.openServerDevice) return;
    try {
      const { until } = await this.host.person.openServerDevice(server);
      this.host.log(`your server device opened for a run that waits for it, until ${new Date(until).toISOString()}`);
    } catch (e) {
      this.host.log(`your server device not opened for a run that waits for it: ${(e as Error).message}`);
    }
  }

  /** The ids of a document's runs this host asked other devices for (0368), as its pages are told them. */
  askedOf(path: string): string[] {
    return [...(this.asked.get(path) ?? [])];
  }

  /**
   * A chunk run where this host cannot run it (0368): asked of a device of the workspace that offers to run its
   * language for this one, the document first written and committed here so that device can have it. The run as it
   * was queued there (that device's, named), or why not, and who could once online.
   */
  async runElsewhere(run: WorkRun, by: { name: string; color: string } = { name: 'Anonymous', color: '#888888' }): Promise<{ record: RunRecord } | { why: string | null }> {
    if (!this.host.peers) return { why: null };
    await this.port.writeForRender(run.path).catch((e: Error) => this.host.log(`could not write ${run.path} before asking another device to run it: ${e.message}`));
    // Under an id of its own from the start: one that waits keeps it once taken (0368, step 5).
    const id = run.id ?? newRunId();
    const queuedAt = new Date().toISOString();
    const asked = await this.askRun(this.host.peers.elsewhere, { ...run, id });
    if ('record' in asked) return { record: this.askedHere(run.path, asked.record) };
    // Stopped here before any took it: cancelled, as a run stopped before its turn is here; not run here instead either.
    if (asked.stopped) return { record: { id, path: run.path, chunk: run.chunk, engine: run.language, state: 'cancelled', outputs: [], by, queuedAt, finishedAt: new Date().toISOString(), ms: null } };
    if (asked.why) return asked;
    // None online that would run it for this one: it waits here for the first that would, once online (step 5).
    const later = (await this.runningFor(run.language, run.path))[0];
    if (later && this.waitingRuns) {
      const engine = enginesOf(later.offers).find((e) => e.handles.includes(run.language));
      const record = await this.waitingRuns.add({ ...run, id: run.id ?? newRunId() }, by, engine?.id ?? run.language, later.name);
      // Your server device, shut while you are away (0073, step 4b): asked to open for it, which it does for this device.
      if (later.own) void this.openServerDeviceFor(later.key);
      return { record: this.askedHere(run.path, record) };
    }
    // None ever said it would: who could (one that runs it for others only), or that none does.
    return { why: (await this.whoRuns([run.language])) ?? `No device in this workspace runs ${run.language.toUpperCase()} code. A server or a computer that runs code can.` };
  }

  /**
   * A chunk run asked of this host by another device of the workspace (0368; peers/work.ts has checked that this host
   * works for it and that its person may read the document): run as a person here would run it, but only where
   * this host's own copy of the document holds the code (a chunk of it, or for a line or selection, whole lines of one,
   * or any piece of one where `anyPart`: chunkHolding), and only sandboxed. Waits a while for the document to reach it
   * (the asking device committed it just before). No longer wanted there (`signal`), it is not run, or stopped (1000 A11).
   */
  private async runFor(asker: Asker, run: WorkRun, anyPart: boolean, signal: AbortSignal): Promise<WorkAnswer> {
    let abs: string;
    try {
      abs = this.host.resolvePath(run.path);
    } catch {
      return { ok: false, why: 'There is no such document.' };
    }
    if (!this.host.runner.enabled) return { ok: false, why: 'Running code is off on this device.' };
    const engine = this.host.runner.engineFor(run.language);
    if (!engine) return { ok: false, why: `Nothing on this device runs ${run.language} chunks.` };
    const { environment } = await this.host.runner.describe();
    if (!environment?.available) return { ok: false, why: environment?.message ?? 'Code cannot run on this device now.' };
    if (!environment.sandboxed) return { ok: false, why: 'This device runs code for other devices only sandboxed.' };
    const end = Date.now() + RUN_SYNC_MS;
    let header: string | null = null;
    for (;;) {
      await this.port.writeForRender(run.path).catch(() => undefined);
      // eslint-disable-next-line kuraa/read-not-absent -- retried, then refused
      const text = await readFile(abs, 'utf8').catch(() => null);
      const type = this.host.typeFor(run.path);
      if (text !== null && type) header = chunkHolding(type, text, run.language, run.code, !!run.chunk.partial, anyPart);
      if (signal.aborted) return { ok: false, why: 'No longer wanted.' };
      if (header !== null || Date.now() > end) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    if (header === null) return { ok: false, why: `${run.path} has not synced that code to this device yet. Try again soon.` };
    const record = this.host.runner.run(run.path, { engine, code: run.code, header, chunk: run.chunk, by: { name: asker.name, email: '', color: run.color ?? '#888888' }, askedFrom: asker.key, ...(run.id ? { id: run.id } : {}) });
    signal.addEventListener('abort', () => this.host.runner.dropRun(run.path, record.id), { once: true });
    return { ok: true, record: { ...record } };
  }

  /** Renders made for other devices in the last hour (0368, step 5), by what was asked: what was said, and the file's hash. */
  private readonly servedRenders = new Map<string, { at: number; message: string; log: string; output: string }>();

  /**
   * A render asked of this host by another device of the workspace (0368, step 4; peers/work.ts has checked that this
   * host renders for it and that its person may read the document): made as a person here would have it made, by this
   * host's own renderers, once this host's copy of the document is the one the asker committed; with code only where
   * `mayRunCode`. Its progress told as it goes; what it made, or why not. Waits a while for the document to reach it.
   * No longer wanted there (`signal`: its stream closed), the render is stopped, unless one here wants it too.
   */
  private async renderFor(asker: Asker, ask: RenderAsk, mayRunCode: boolean, progress: (m: string) => void, signal: AbortSignal): Promise<WorkMade> {
    let abs: string;
    try {
      abs = this.host.resolvePath(ask.path);
    } catch {
      return { refused: 'There is no such document.' };
    }
    if (!this.host.typeFor(ask.path)) return { refused: 'There is no such document.' };
    const comments = Comments.safeParse(ask.comments);
    if (!comments.success) return { refused: 'Those comments could not be read.' };
    const end = Date.now() + RUN_SYNC_MS;
    for (;;) {
      if (signal.aborted) return { refused: 'No longer wanted.' };
      await this.port.writeForRender(ask.path).catch(() => undefined);
      // eslint-disable-next-line kuraa/read-not-absent -- retried, then refused
      const text = await readFile(abs).catch(() => null);
      if (text && hashing('sha256').update(text).digest('hex') === ask.hash) break;
      if (Date.now() > end) return { refused: `${ask.path} has not finished syncing to this device. Try again soon.` };
      await new Promise((r) => setTimeout(r, 500));
    }
    // Made for a device already, from this very version, within the hour (0368, step 5: an asker that went away asks
    // again on its return): given as it was, where what this host keeps of it is still that.
    const key = `${ask.path}\0${ask.format}\0${ask.hash}\0${comments.data?.length ? hashing('sha256').update(JSON.stringify(comments.data)).digest('hex') : ''}\0${ask.author ?? ''}`;
    const kept = this.servedRenders.get(key);
    if (kept && Date.now() - kept.at < SERVED_RENDER_MS) {
      const output = await this.host.renders.output(ask.path, ask.format);
      if (output && hashing('sha256').update(output).digest('hex') === kept.output) return { ok: true, message: kept.message, log: kept.log, output };
    }
    const { state, done } = await this.host.renders.render(ask.path, ask.format, { name: asker.name, email: '', color: '#888888' } as PresenceUser, undefined, comments.data, { mayRunCode, signal }, ask.author);
    // Its progress, as it goes, to the device that asked.
    let said = '';
    const tell = setInterval(() => {
      const now = state.progress ?? state.message;
      if (now && now !== said) progress((said = now));
    }, 500);
    try {
      const final = await done;
      if (final.state !== 'done') return { ok: false, message: final.message, log: final.log, output: null };
      const output = await this.host.renders.output(ask.path, ask.format);
      if (output) {
        for (const [k, v] of this.servedRenders) if (Date.now() - v.at >= SERVED_RENDER_MS) this.servedRenders.delete(k);
        this.servedRenders.set(key, { at: Date.now(), message: final.message, log: final.log, output: hashing('sha256').update(output).digest('hex') });
      }
      return { ok: true, message: final.message, log: final.log, output };
    } finally {
      clearInterval(tell);
    }
  }
}
