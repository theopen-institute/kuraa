// A hub's workspaces in one table (hub.ts; 0831 R6): its list, kept in its file and saved one save after another (0099),
// and by id what it knows of each: its host while open (told to whoever watches them, 0629), its opening (0103), why it
// could not open and whether a newer Kuraa wrote what it needs (0644), the cloud storage service keeping its folder
// (0103), its own id where it syncs (0394), and its host answering what is read from disk while it opens (hub-pass's
// EARLY). A host is closed one way (taken off the table first, so no request reaches it closing), and a workspace
// dropped one way: everything known of it forgotten, then the list saved. A workspace's opening runs after the list's
// turn that began it (0831 R10d): what is asked of that workspace in a turn of its own waits for it outside the turn
// (inTurnOnceOpen), so that a slow one holds no other change.
import { mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Host } from './host.js';
import type { SerialQueue, Turn } from './base/serial.js';
import type { KeptHost } from './host-start.js';
import { renameOver, writeAtomic } from './base/files.js';
import { OpenHosts } from './workspaces-here.js';
import { NEWER_DATA_SAID } from './base/newerData.js';
import type { Entry, HubWorkspace } from './hub-types.js';

/** Why a listed workspace is not open, where its folder is not where the list has it (0151; 0700 step 3: asked after). */
export const GONE = 'Its folder is gone';
/** Why one is not open, where its history is not on this computer (0700: hub-folders' repositoryChecked). */
export const NOWHERE = 'Its history is not on this computer';
/** Why one is not open, where another computer opened its folder, synced there by another service, and made it its own (1000 B8). */
export const ELSEWHERE = 'Its folder was opened on another computer';
/** Said with it: `takeBack`, its own history is here and whole, and records the folder, so it may be taken back (HubFolders.takeBack). */
export class TakenElsewhere extends Error {
  constructor(said: string, readonly takeBack: boolean) {
    super(`${ELSEWHERE}${said}`);
  }
}
/** Why one is not open, where its folder is a copy of another on the same history (hub-folders' repositoryChecked). */
export const DUPLICATE = 'Its folder is a copy of';

/**
 * Why a workspace is not open, as told to whoever is not the hub's owner (a person on a server device, one who reaches a
 * hub open to the network) or did not give its access code: the kind alone, in words that name no folder of this
 * computer. What it says in full names them (where the folder was, of which it is a copy, the paths git and the file
 * system name), as the owner's list and the log have it.
 */
export function errorKindOf(error: string, newer = false): string {
  if (newer) return NEWER_DATA_SAID;
  if (error.startsWith(GONE)) return GONE;
  if (error.startsWith(NOWHERE)) return NOWHERE;
  if (error.startsWith(ELSEWHERE)) return ELSEWHERE;
  if (error.startsWith(DUPLICATE)) return `${DUPLICATE} another workspace's folder`;
  return 'It could not be opened';
}

export interface WorkspaceTableOptions {
  /** The list's file; null where there is no list (a hub of one folder). */
  registry(): string | null;
  /** Told as a workspace's host opens or closes (0629: WorkspacesHere). */
  told(change: { kind: 'opened' | 'closed'; workspace: string }): void;
  /** Told as a workspace is taken off the table (drop): what is kept of it by its id elsewhere goes with it. */
  dropped?(id: string): void;
  log(m: string): void;
}

export class WorkspaceTable {
  private list: Entry[] = [];
  private readonly open: OpenHosts<KeptHost>;
  private readonly errors = new Map<string, string>();
  /** Those not open as a newer Kuraa wrote what they need (0644). */
  private readonly newer = new Set<string>();
  /** Those whose folder another computer took, which may be taken back (1000 B8: TakenElsewhere). */
  private readonly takeBacks = new Set<string>();
  /** Opening: what is asked of one waits for it (0103). */
  private readonly openings = new Map<string, Promise<void>>();
  /** The cloud storage service keeping its folder, where one does (0103). */
  private readonly clouds = new Map<string, string>();
  /** Its own id, where it syncs (0394), as last read (readOwnIds). */
  private readonly ownIds = new Map<string, string>();
  /** Its host answering what is read from disk while it opens (hub-pass's EARLY): until it has opened. */
  private readonly early = new Map<string, Host>();
  /** Those waiting for a workspace's host to answer early (whenEarly), by its id. */
  private readonly earlyWaits = new Map<string, (() => void)[]>();
  /** The list's saves, one after another (save). */
  private saving: Promise<void> = Promise.resolve();

  constructor(private readonly o: WorkspaceTableOptions) {
    this.open = new OpenHosts<KeptHost>().telling((change) => o.told(change));
  }

  // The list -------------------------------------------------------------------

  /** The workspaces on the list, in its order. */
  entries(): Entry[] {
    return this.list;
  }

  get(id: string): Entry | undefined {
    return this.list.find((e) => e.id === id);
  }

  /** Whether this entry is on the list still. */
  holds(e: Entry): boolean {
    return this.list.includes(e);
  }

  /** The list, as it is from now, saved. */
  setEntries(entries: Entry[]): Promise<void> {
    this.list = entries;
    return this.save();
  }

  /** A workspace put on the list, saved. */
  add(e: Entry): Promise<void> {
    this.list.push(e);
    return this.save();
  }

  /** A workspace's folder where it is now (found, followed, moved): why it was not open forgotten, the list saved. */
  relocate(id: string, dir: string): Promise<void> {
    const e = this.get(id);
    if (!e) return Promise.resolve();
    e.dir = dir;
    this.errors.delete(id);
    return this.save();
  }

  /**
   * A workspace taken off the table: its host closed (closeHost), everything known of it forgotten (why it was not
   * open, newer, its cloud, its own id, its early host, its opening), and the list saved. Rejects as its host's close
   * does, the workspace then still listed.
   */
  async drop(id: string): Promise<void> {
    await this.closeHost(id);
    this.forget(id);
    this.list = this.list.filter((e) => e.id !== id);
    this.o.dropped?.(id);
    await this.save();
  }

  private forget(id: string): void {
    this.errors.delete(id);
    this.newer.delete(id);
    this.takeBacks.delete(id);
    this.clouds.delete(id);
    this.ownIds.delete(id);
    this.early.delete(id);
    this.wakeEarly(id);
    this.openings.delete(id);
  }

  /**
   * Write the list. Saves come one after another, each writing the list as it is when its turn comes: one asked for
   * outside the list's turn (a workspace renamed, a server's sweep) never lands after a later one with what was then
   * older, leaving a workspace just added off the list once the hub starts again.
   */
  save(): Promise<void> {
    const registry = this.o.registry();
    if (!registry) return Promise.resolve(); // one folder, no list
    const next = this.saving.then(() => this.saveNow(registry));
    this.saving = next.catch(() => undefined);
    return next;
  }

  /** Once every save asked for so far is written (or could not be): the hub closing waits for it, as nothing is written after. */
  saved(): Promise<void> {
    return this.saving;
  }

  private async saveNow(registry: string): Promise<void> {
    await mkdir(dirname(registry), { recursive: true });
    // Its own temporary file, on the disk for sure before it takes the list's place, so the computer going off then
    // leaves the old list or the new (0099).
    await writeAtomic(registry, JSON.stringify(this.list, null, 2));
  }

  /**
   * The list read from its file. None yet only if there is no file: a list that cannot be read is never taken for an
   * empty one (and then written over). One that is not valid is set aside, beside it, and the hub starts with none.
   */
  async load(): Promise<void> {
    this.list = await this.read();
  }

  private async read(): Promise<Entry[]> {
    const registry = this.o.registry();
    if (!registry) return [];
    let text: string;
    try {
      text = await readFile(registry, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw new Error(`Could not read the list of workspaces (${registry}): ${(e as Error).message}`, { cause: e });
    }
    try {
      const list = JSON.parse(text) as Entry[];
      if (!Array.isArray(list)) throw new Error('not a list');
      return list.map(({ id, name, dir, added, repository, bookmark, follows, sealedRefs }) => ({
        id, name, dir, added,
        ...(typeof repository === 'string' ? { repository } : {}),
        ...(typeof bookmark === 'string' ? { bookmark } : {}),
        ...(typeof follows === 'boolean' ? { follows } : {}),
        ...(sealedRefs === true ? { sealedRefs } : {}),
      }));
    } catch (e) {
      const aside = `${registry}.unreadable-${new Date().toISOString().replace(/[:.]/g, '-')}`;
      await renameOver(registry, aside);
      this.o.log(`the list of workspaces could not be read (${(e as Error).message}): kept as ${aside}, starting with none`);
      return [];
    }
  }

  // Hosts ----------------------------------------------------------------------

  /** The hosts open now, by id. */
  get hosts(): ReadonlyMap<string, KeptHost> {
    return this.open;
  }

  hostOf(id: string): KeptHost | undefined {
    return this.open.get(id);
  }

  /** A workspace's host open: its early host, why it was not open and its being newer forgotten, then told as open. */
  opened(id: string, h: KeptHost): void {
    this.early.delete(id);
    this.wakeEarly(id);
    this.errors.delete(id);
    this.newer.delete(id);
    this.takeBacks.delete(id);
    this.open.set(id, h);
  }

  /** A workspace that could not open, and why; `newer`: a newer Kuraa wrote what it needs (0644); `takeBack`: its folder may be taken back (1000 B8). */
  failed(id: string, why: string, newer: boolean, takeBack = false): void {
    this.early.delete(id);
    this.wakeEarly(id);
    this.errors.set(id, why);
    if (newer) this.newer.add(id);
    else this.newer.delete(id);
    if (takeBack) this.takeBacks.add(id);
    else this.takeBacks.delete(id);
  }

  /**
   * A workspace's host closed: taken off the table first, so that no request reaches it closing, then closed (its
   * edits written and committed). Rejects as its close does: the workspace then said not open, and why, until it opens
   * again (1000 B10), never listed with no host and nothing said.
   */
  async closeHost(id: string): Promise<void> {
    const h = this.open.get(id);
    this.open.delete(id);
    try {
      await h?.close();
    } catch (e) {
      this.errors.set(id, `It could not be closed: ${(e as Error).message}`);
      throw e;
    }
  }

  /** Every host taken off the table at once (settings applied: each opened again after), and handed back to be closed. */
  takeHosts(): [string, KeptHost][] {
    const running = [...this.open.entries()];
    this.open.clear();
    return running;
  }

  /** Every host forgotten, once each is closed (the hub closing). */
  clearHosts(): void {
    this.open.clear();
  }

  // What is known of each ------------------------------------------------------

  /** Why a listed workspace is not open, where it could not. */
  errorOf(id: string): string | undefined {
    return this.errors.get(id);
  }

  /** The same, as told to whoever is not the hub's owner (errorKindOf): no folder of this computer named. */
  errorKind(id: string): string | undefined {
    const error = this.errors.get(id);
    return error === undefined ? undefined : errorKindOf(error, this.newer.has(id));
  }

  /** Its host answering what is read from disk as it opens (hub-pass's EARLY), until it has opened. */
  answersEarly(id: string, host: Host): void {
    this.early.set(id, host);
    this.wakeEarly(id);
  }

  /**
   * Once workspace `id`'s host answers early, or it has opened, or could not, or is off the list: whichever first
   * (0917: a request waiting for one that had not begun to open is answered as soon as it can be).
   */
  whenEarly(id: string): Promise<void> {
    if (this.early.has(id)) return Promise.resolve();
    return new Promise((r) => this.earlyWaits.set(id, [...(this.earlyWaits.get(id) ?? []), r]));
  }

  private wakeEarly(id: string): void {
    const waits = this.earlyWaits.get(id);
    this.earlyWaits.delete(id);
    for (const r of waits ?? []) r();
  }

  earlyOf(id: string): Host | undefined {
    return this.early.get(id);
  }

  /** The cloud storage service keeping its folder, or none (0103). */
  noteCloud(id: string, service: string | null): void {
    if (service) this.clouds.set(id, service);
    else this.clouds.delete(id);
  }

  /** Its own id where it syncs (0394), as noted; undefined where none is. */
  ownIdOf(id: string): string | undefined {
    return this.ownIds.get(id);
  }

  /** Its own id where it syncs (0394), or none. */
  noteOwnId(id: string, own: string | null): void {
    if (own) this.ownIds.set(id, own);
    else this.ownIds.delete(id);
  }

  // Opening --------------------------------------------------------------------

  /** Whether a workspace is opening (or waiting to be opened again). */
  opening(id: string): boolean {
    return this.openings.has(id);
  }

  /** Its opening, to wait for; none where it is not opening. */
  waitFor(id: string): Promise<void> | undefined {
    return this.openings.get(id);
  }

  /** Listed as opening until `until` settles, unless another opening takes its place meanwhile. `until` handed back. */
  openingUntil(id: string, until: Promise<void>): Promise<void> {
    this.openings.set(id, until);
    void until.then(
      () => this.over(id, until),
      () => this.over(id, until),
    );
    return until;
  }

  private over(id: string, until: Promise<void>): void {
    if (this.openings.get(id) === until) this.openings.delete(id);
  }

  /**
   * Once workspace `id` is not opening (an opening begun meanwhile waited for too), outside the list's turn (0831 R10d):
   * whether it is on the list still.
   */
  async settled(id: string): Promise<boolean> {
    for (let w = this.openings.get(id); w; w = this.openings.get(id)) await w.catch(() => undefined);
    return !!this.get(id);
  }

  /**
   * `step` in the list's turn (`serial`) once workspace `id` is not opening (0831 R10d): its opening waited for outside
   * the turn, so that a slow one (a folder a cloud storage service keeps) holds no other change of the list, nor the
   * settings; and waited for again where another began before the turn came.
   */
  async inTurnOnceOpen<T>(serial: SerialQueue, id: string, step: (turn: Turn) => Promise<T>): Promise<T> {
    for (;;) {
      await this.settled(id);
      const done = await serial(async (turn) => (this.openings.has(id) ? null : { value: await step(turn) }));
      if (done) return done.value;
    }
  }

  /** Once every workspace that was opening has opened (or could not). */
  async allOpened(): Promise<void> {
    while (this.openings.size) await Promise.all(this.openings.values());
  }

  /** The workspaces on the list as told to whoever asks (before what the hub hides of them). */
  rows(): HubWorkspace[] {
    return this.list.map((e) => ({
      id: e.id, name: e.name, path: e.dir, peers: !!this.open.get(e.id)?.host.peers,
      ...(this.errors.has(e.id) ? { error: this.errors.get(e.id) } : {}),
      ...(this.newer.has(e.id) ? { newer: true as const } : {}),
      ...(this.errors.get(e.id)?.startsWith(GONE) ? { gone: true as const } : {}),
      ...(this.takeBacks.has(e.id) ? { takeBack: true as const } : {}),
      ...(this.openings.has(e.id) ? { opening: true } : {}),
      ...(this.clouds.has(e.id) ? { cloud: this.clouds.get(e.id) } : {}),
      ...awaiting(this.open.get(e.id)?.host),
      ...(this.ownIds.has(e.id) ? { workspace: this.ownIds.get(e.id) } : {}),
    }));
  }
}

/** A copy still waiting for its history (0846), and why, as its row says it. */
function awaiting(host: Host | undefined): Pick<HubWorkspace, 'awaiting' | 'waits'> {
  if (!host?.awaitingHistory) return {};
  const waits = host.historyWait;
  return { awaiting: true, ...(waits ? { waits } : {}) };
}
