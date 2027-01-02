// The notes app's host (0601): one notes workspace (Markdown alone, `kuraa-notes`), synced with its devices by the sync
// core, and nothing else. The app owns the folder: it reads the notes itself, and saves them through this host
// (`save`), which never writes over what came meanwhile; this host commits what changed there as Kuraa commits files
// changed outside it (outside-files.ts: settled, and never the computer's own files, links, files too large, names
// another computer cannot keep, or files its person may not change), brings in what other devices made, merged as
// every device merges (merging.ts: mergeJudged), and says what came. No rooms (no live editing), no components, no
// runner, no port, no spaces (a history of a space is not brought in). What it gives the peer layer is SyncHost's.
//
// Kuraa's host (host.ts) is the other host of the same core; the two meet in a notes workspace as two devices, and Kuraa
// opens one with the same types (workspaceFormat.ts: NOTES_TYPES), so that both make merges alike.
import { realpathSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { DocumentType } from '@kuraa-writer/kernel';
import { mergeLines, type MergeSide } from '@kuraa-writer/kernel/merge';
import { TypeRegistry } from '@kuraa-writer/kernel/registry';
import type { Budget } from '@kuraa-writer/feature-kit';
import { bringByRef, commitInTheWay } from './bring-in.js';
import { Committer, needed, type CommitterHost } from './committer.js';
import { exists, writeAtomic } from './base/files.js';
import { pausedBecause, readGitState, type GitState } from './git-state.js';
import { mergeJudged, mergeSignature, NotBrought, remakeMergeTree, type JudgedMerge, type MergeGate, type MergeOutcome } from './merging.js';
import { NotKeptLately, type NotKeptLate } from './not-kept.js';
import { OutsideFiles, type OutsideFilesHost } from './outside-files.js';
import { WorkspaceFolder } from './workspace-folder.js';
import { IncomingDeletions } from './incoming-deletions.js';
import { putAway, sweepKept } from './putAway.js';
import type { Carried } from './carries/index.js';
import { loadApprovals, loadHolder, loadPairing, loadPeers, loadPerson, type PeerOptions, type Peers, personFile, PersonKeys, type SyncHost } from './peers/index.js';
import type { Repository } from './repository.js';
import { repositoryAt } from './repositoryAt.js';
import { holdFolder } from './processLock.js';
import { LET_GO_MS } from './base/paces.js';
import type { DeviceMemory, MemoryLevel } from './memory.js';
import { serialQueue, type Turn } from './base/serial.js';
import { Spaces } from './spaces.js';
import { watchTree, type TreeWatcher } from './watch.js';
import { WorkspacePaths } from './workspace-paths.js';
import { coreKnows, isNotesWorkspace, NOTES, WORKSPACE_KINDS } from './workspaceFormat.js';
import { parametersOf, readWorkspaceInfo } from './workspace.js';
import { inState, makeStateFolders, stateDirIn } from './base/stateFolder.js';
import { stateDirOf } from './stateDir.js';

export interface NotesHostOptions {
  /** The notes' folder: a git working tree, a notes workspace. */
  dir: string;
  /** The types a notes workspace holds (NOTES_TYPES), given by whoever starts it: the core holds no format (0601 §2). */
  types: DocumentType[];
  /** Syncing: the device's person and signing key, the DHT to start from (Peers). */
  peers: PeerOptions;
  /** Whose device this is: their keys (PersonKeys, 0719). Default: those of the one person this app keeps (personFile). */
  keys?: PersonKeys;
  /** Who its commits are by (git's author): its person. */
  identity?: { name: string; email: string };
  /** How long a change on the disk rests before it is committed, in ms (Kuraa's `outsideCommitMs`). */
  commitMs?: number;
  log?: (m: string) => void;
  /** Files this host changed in the folder with what came from other devices: the app reads them again. */
  changed?: (paths: string[] | null) => void;
  /** Saving paused (why, in words for the app), or going again (null): nothing is committed or synced meanwhile. */
  paused?: (why: string | null) => void;
  /**
   * What the device says of its memory (0401: its start's, deviceStart.ts, 1000 S1): short, what can be made again let
   * go of, as Kuraa's host does (libgit2's cache: it has no rooms or components).
   */
  memory?: DeviceMemory;
}

/** A device spends what it likes: the notes host has no budget of its own (Kuraa's hub keeps one: budget.ts). */
const SPENDING: Budget = { battery: 'spend', data: 'spend', online: true };

/** The two sides of a note the app saved over one that changed meanwhile, as its merge's conflicts name them. */
const SAVED_SIDES: [MergeSide, MergeSide] = [{ by: 'This device' }, { by: 'Another device' }];

export class NotesHost implements SyncHost, CommitterHost, OutsideFilesHost {
  readonly dir: string;
  private folderSeen: WorkspaceFolder | null = null;
  /** Whether its folder is the notes' now (0821). */
  get folder(): WorkspaceFolder {
    return (this.folderSeen ??= new WorkspaceFolder(this.dir));
  }
  readonly git: Repository;
  /** How it merges (merging.ts): its types, and the files the workspace has read by one (0888), as it started. */
  mergeSignature: string;
  readonly serial = serialQueue();
  readonly options = {};
  readonly keys: PersonKeys;
  readonly spaces: Spaces;
  readonly features = { emit: async () => undefined };
  readonly budget = { budget: () => SPENDING, onBudget: () => () => undefined };
  readonly timings: { readonly outsideCommitMs: number; readonly mergerStallMs?: number };
  gate: MergeGate = null;
  peers: Peers | null = null;
  /** What the workspace's carries came to as it started (0754): each that was needed, carried or not. */
  carried: Promise<Carried[]> = Promise.resolve([]);
  private readonly registry = new TypeRegistry();
  private readonly commits: Committer;
  private readonly paths: WorkspacePaths;
  /** What changed in the folder, committed as Kuraa commits what changed outside it (outside-files.ts). */
  private readonly outside: OutsideFiles;
  private gitDirPath = '';
  private watcher: TreeWatcher | null = null;
  private pausedWhy: string | null = null;
  private closed = false;
  /** Its device's memory no longer heard (close). */
  private stopMemory: () => void = () => undefined;

  constructor(private readonly o: NotesHostOptions) {
    this.keys = o.keys ?? new PersonKeys(personFile());
    this.dir = resolve(o.dir);
    this.git = repositoryAt(this.dir);
    if (o.identity) this.git.setAuthor(o.identity);
    for (const t of o.types) this.registry.register(t);
    this.mergeSignature = mergeSignature(o.types);
    this.timings = { outsideCommitMs: o.commitMs ?? 2000 };
    this.paths = new WorkspacePaths(this.dir);
    this.spaces = new Spaces(this.git, this.dir);
    this.commits = new Committer(this);
    // No room holds a file here: the app writes them all.
    this.outside = new OutsideFiles(this, { held: () => false });
    if (o.memory) this.stopMemory = o.memory.onShort((level) => this.memoryShort(level));
  }

  /** Memory short on the device (0401): libgit2's cache let go of, as Kuraa's host lets go of it. */
  private memoryShort(level: MemoryLevel): void {
    if (this.closed) return;
    this.log(`memory is ${level === 'critical' ? 'very ' : ''}short on this device: letting go of what can be made again`);
    void this.git.letGo?.().catch(() => undefined);
  }

  log(msg: string): void {
    this.o.log?.(msg);
  }

  /** Notes another device deletes, kept here a while, never removed outright (0822, 0823). */
  private readonly deletedElsewhere = new IncomingDeletions({
    dir: () => inState(stateDirIn(this.gitDirPath || join(this.dir, '.git')), 'deleted-elsewhere'),
    resolve: (p) => this.resolvePath(p, { link: 'self' }),
    away: async (folder) => {
      const kept = inState(stateDirIn(this.gitDirPath || join(this.dir, '.git')), 'deleted-kept');
      await sweepKept(kept, { log: (m) => this.log(m) });
      return putAway(folder, { trash: null, kept, log: (m) => this.log(m) });
    },
    name: () => basename(this.dir),
    log: (m) => this.log(m),
  });

  /** A path in the notes: never outside them, in .git, or through a link (workspace-paths.ts, 0037). */
  resolvePath(path: string, o: { link?: 'self' } = {}): string {
    return this.paths.resolve(path, o);
  }

  /**
   * What this host's own commits tell: nothing, as the app made what they commit. What came from other devices is told
   * as it is written (bringBranch), and only that.
   */
  filesChanged(): void {}

  /** Saving paused, or going again: said to the app as it changes (paused). */
  async readGitState(): Promise<GitState> {
    const state = await readGitState(this.gitDirPath, (p) => this.resolvePath(p), (n) => coreKnows(n, NOTES));
    const why = pausedBecause(state);
    if (why !== this.pausedWhy) {
      this.pausedWhy = why;
      if (why) this.log(why);
      this.o.paused?.(why);
    }
    return state;
  }

  async requireWritable(at?: GitState): Promise<void> {
    const paused = pausedBecause(at ?? (await this.readGitState()));
    if (paused) throw new Error(paused);
  }

  // ---------------------------------------------------------------------------
  // Starting and closing

  /**
   * Start: its repository looked at, syncing started, then what is on the disk committed and the folder watched, as
   * Kuraa's host starts: so that every commit is signed (committer.ts signs once the peer layer is there), and other
   * devices take it as this device's.
   */
  async start(): Promise<void> {
    this.gitDirPath = await this.git.gitDir();
    // No host in another process in the same folder (0613 L8): Kuraa's, say, given the notes app's folder.
    this.letGoOfFolder = await holdFolder(this.gitDirPath);
    try {
      await this.starting();
    } catch (e) {
      await this.letGoOfFolder();
      throw e;
    }
  }

  /** The folder held by this process (holdFolder), let go of as the host closes. */
  private letGoOfFolder: (() => Promise<void>) | undefined;

  private async starting(): Promise<void> {
    this.paths.realDir = realpathSync(this.dir);
    // The files the workspace has read by a given type (0888), as Kuraa takes them in a notes workspace: the kind's
    // preset, under what its own file sets; as it starts, before anything is merged, so that both merge alike.
    const { reads } = parametersOf(WORKSPACE_KINDS[NOTES]?.parameters, (await readWorkspaceInfo(this.dir)).parameters);
    this.registry.readAs(reads);
    this.mergeSignature = mergeSignature(this.o.types, this.registry.readsInForce());
    const stateDir = await stateDirOf(this.git, (m) => this.log(m));
    await makeStateFolders(stateDir);
    await this.spaces.refresh(await this.branchName());
    const { Peers } = await loadPeers();
    const peers = new Peers(this, this.o.peers, stateDir);
    try {
      await peers.start();
    } catch (e) {
      await peers.close().catch(() => undefined);
      throw e;
    }
    this.peers = peers;
    // What carries the workspace to how this version has it (0754), where its peer layer starts, as Kuraa's host does:
    // the workspace's carries change what the peer layer reads (its pin, the base's order, the checkpoints), here as
    // there (1000 A2, R8). Not waited for.
    const { carriedFromSaid, carryWhereSyncing } = await import('./carries/index.js');
    this.log(carriedFromSaid());
    this.carried = carryWhereSyncing('workspace', { dir: this.dir, host: this, log: (m) => this.log(m), server: false });
    this.watcher = watchTree(this.dir, (rel) => this.heard(rel), (e) => this.log(`watching the notes failed: ${e.message}`), {
      skip: (rel) => rel === '.git' || rel.startsWith('.git/'),
    });
    // What changed while the app was not running: committed as the watcher would have, a moment after.
    this.outside.soon(null);
  }

  /** Close: what changed and has settled committed, syncing stopped. */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.stopMemory();
    await this.watcher?.close();
    await this.commitChanged();
    this.outside.close();
    await this.peers?.close();
    this.peers = null;
    await this.letGoOfFolder?.();
  }

  /**
   * The app going to the background (a phone's: the system is about to stop it): what changed committed now, then its
   * devices let go of and its DHT node quiet (PeerNode.suspend), as Kuraa's hub does on a phone.
   */
  async suspend(): Promise<void> {
    this.away = true;
    let saved = 0;
    let done = false;
    const suspending = (async () => {
      await this.commitChanged();
      saved = Date.now();
      // Back meanwhile: its devices kept.
      if (!this.away || this.closed) return;
      await this.peers?.node.suspend().catch((e: Error) => this.log(`could not let its devices go: ${e.message}`));
      done = true;
    })();
    this.suspending = suspending;
    // What changed committed is waited for, however long; its devices let go of, only so long, as Kuraa's hub does
    // (Hub.suspend, 0984): leaving the DHT waits on answers that may not come, and the system stops an app that has not
    // said it is done (1000 B6). Coming back still waits for all of it.
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([suspending, new Promise<void>((r) => { timer = setTimeout(r, LET_GO_MS); })]);
    clearTimeout(timer);
    if (!saved) await suspending;
    else if (!done && this.away && !this.closed) this.log(`going away: its devices not let go of after ${Date.now() - saved} ms: said to be done all the same`);
  }

  /** What changed in the folder and has settled, committed now (going away, closing, after an error nothing caught). */
  async commitChanged(): Promise<void> {
    await this.serial((turn) => this.outside.commit(turn, null)).catch((e: Error) => this.log(`could not commit what changed: ${e.message}`));
  }

  /** Whether the app is away (suspend, and not since back: resume); the last suspend, which coming back waits for. */
  private away = false;
  private suspending: Promise<void> = Promise.resolve();

  /** Back from the background: its devices reached again, once a suspend under way is done. */
  async resume(): Promise<void> {
    this.away = false;
    await this.suspending.catch(() => undefined);
    if (this.away || this.closed) return;
    await this.peers?.node.resume().catch((e: Error) => this.log(`could not reach its devices again: ${e.message}`));
  }

  /**
   * The network changed under the device, as its app says (0985: its start's, deviceStart.ts, 1000 S1): its devices
   * looked up in a moment (PeerNode.networkChanged), not at the schedule's first wait, as Kuraa's hub does; not while away.
   */
  networkChanged(): void {
    if (this.away || this.closed) return;
    this.peers?.node.networkChanged();
  }

  /**
   * A round in the background (a phone woken by the system to sync, 0327): its devices reached again, as coming back
   * does, and waited on until it has taken their work and they its (PeerNode.settle), or `within` ms have gone. Going
   * away again is the caller's (suspend), unless the app has come back meanwhile.
   */
  async round(within: number): Promise<{ met: number; settled: boolean; ms: number }> {
    const started = Date.now();
    await this.resume();
    const node = this.peers?.node;
    if (!node) return { met: 0, settled: false, ms: 0 };
    const r = await node.settle(started + within).catch(() => ({ met: 0, settled: false }));
    return { met: r.met, settled: r.settled, ms: Date.now() - started };
  }

  /** A path changed on the disk: committed once it settles. */
  private heard(rel: string): void {
    if (this.closed || rel === '.git' || rel.startsWith('.git/')) return;
    this.outside.soon(rel || null);
  }

  // ---------------------------------------------------------------------------
  // Saving what the app wrote

  /**
   * Write a note the app saved, never over what came meanwhile (0037): where the file is no longer what the app last
   * read of it (`base`, null for a note it made), what the app wrote is merged with what is there now, by the note's
   * type, as every device merges it, and the merge written (with conflicts kept, each with both versions, where both
   * changed the same words). Returns what was written, for the app to show where it differs from what it saved.
   */
  save(path: string, base: string | null, text: string): Promise<string> {
    return this.serial(async () => {
      const abs = this.resolvePath(path);
      const there = (await exists(abs)) ? await readFile(abs, 'utf8') : null;
      let out = text;
      if (there !== null && there !== base && there !== text) {
        const type = this.typeFor(path);
        const from = base ?? '';
        out = (type?.merge ? type.merge(from, text, there, SAVED_SIDES) : mergeLines(from, text, there, SAVED_SIDES)).text;
        this.log(`${path} changed while it was being edited here: what was saved merged with it`);
      }
      await mkdir(dirname(abs), { recursive: true });
      await writeAtomic(abs, out);
      return out;
    });
  }

  // ---------------------------------------------------------------------------
  // What committing what changed asks of it (OutsideFilesHost, CommitterHost)

  textAt(rev: string, path: string): Promise<string | null> {
    return this.commits.textAt(rev, path);
  }

  /** A notes workspace has no spaces: everything is on its branch. */
  refFor(): string {
    return 'HEAD';
  }

  commitPaths(turn: Turn, paths: string[], message: string, coAuthors: [] = [], extra: string[] = [], o: { told?: boolean } = {}): Promise<string | null> {
    return this.commits.commitPaths(turn, paths, message, coAuthors, extra, o);
  }

  commitIntoSpace(_turn: Turn, id: string): Promise<string | null> {
    return Promise.reject(new Error(`A notes workspace has no spaces (${id})`));
  }

  /** No arranged folders here: the app orders the notes itself. */
  placeNew(): Promise<void> {
    return Promise.resolve();
  }

  // ---------------------------------------------------------------------------
  // What the sync core asks of it (SyncHost)

  branchName(): Promise<string | null> {
    return this.commits.branchName();
  }

  onRefsChanged(fn: () => void): () => void {
    return this.commits.onRefsChanged(fn);
  }

  async committedAt(path: string): Promise<string | null> {
    const commit = await this.git.commitAt('HEAD');
    return commit && (await this.git.objectAt(commit, path)) ? commit : null;
  }

  private lately: NotKeptLately | null = null;

  notKeptLately(): Promise<NotKeptLate[]> {
    this.lately ??= new NotKeptLately(this.git);
    return this.lately.in(['HEAD']);
  }

  /**
   * This person's notes with a change of theirs not kept (1084, 1154), the latest first: each note's latest, its text as
   * they wrote it, for the app to show and give back.
   */
  async yoursNotKept(): Promise<{ path: string; commit: string; at: number; text: string }[]> {
    const out: { path: string; commit: string; at: number; text: string }[] = [];
    for (const f of (await this.peers?.notKept()) ?? []) {
      const commit = f.commits[0]!;
      const text = await this.git.fileAt(commit, f.file);
      if (text) out.push({ path: f.path, commit, at: Date.parse(f.date), text: text.toString('utf8') });
    }
    return out;
  }

  private judged(): JudgedMerge {
    return { git: this.git, gate: this.gate, typeFor: (path, head) => this.registry.resolve(path, head), signature: this.mergeSignature };
  }

  remakeMergeTree(a: string, b: string): Promise<string> {
    return remakeMergeTree(this.judged(), a, b);
  }

  /**
   * Bring a commit into a branch, as every device merges: the checked-out one through the working tree, what the app
   * changed in its way committed first; others by their ref alone.
   */
  async bringBranch(turn: Turn, branch: string, ref: string): Promise<MergeOutcome> {
    const theirs = needed(await this.git.commitAt(ref), ref);
    if (branch !== (await this.branchName())) return bringByRef(this.git, branch, theirs, (mine, t) => mergeJudged(this.judged(), mine, t), () => this.commits.refsChanged());
    // Not into the middle of someone's git operation, nor into a workspace it may not change (0208).
    await this.requireWritable();
    let head = await this.git.head();
    // What the app wrote is anyone's work: committed, and merged with what comes (0037: never written over), as Kuraa's
    // host commits it (bring-in.ts); the rest waits to settle, as ever.
    if (head) {
      await commitInTheWay(turn, this, head, theirs, { told: true });
      head = await this.git.head();
    }
    const outcome = head ? await mergeJudged(this.judged(), head, theirs) : { commit: theirs, kind: 'fast-forward' as const, conflicts: [], copies: [] };
    if (outcome.commit === head) return outcome;
    // What it deletes, linked aside first and kept a while once the notes are updated (0822, 0823): the notes app has no
    // Trash, so kept in the workspace's own folder for thirty days, never removed outright.
    const deleting = head ? (await this.git.changes(head, outcome.commit, { renames: true }).catch(() => [])).filter((c) => c.old && !c.new).map((c) => c.path) : [];
    const aside = deleting.length ? await this.deletedElsewhere.keep(deleting) : null;
    const r = await this.git.fastForward(outcome.commit);
    if (!r.ok) {
      await aside?.drop();
      throw new Error(`Could not update the notes to ${outcome.commit.slice(0, 7)}: ${r.said}`);
    }
    if (head) await aside?.done({ by: [], files: 0, from: head }).catch((e) => this.log(`could not keep what another device deleted: ${(e as Error).message}`));
    this.log(`${outcome.kind === 'merge' ? 'merged' : 'moved to'} ${outcome.commit.slice(0, 7)}${outcome.conflicts.length ? ` (conflicts kept in ${outcome.conflicts.map((c) => c.path).join(', ')})` : ''}`);
    this.commits.refsChanged();
    // What came, told to the app, which reads those notes again.
    const diff = head ? (await this.git.changes(head, outcome.commit).catch(() => [])).map((c) => c.path) : null;
    this.o.changed?.(diff);
    return outcome;
  }

  /** A space's history (0066): a notes workspace has none, so it is not brought in, nor tried again until it changes. */
  bringSpace(_turn: Turn, id: string): Promise<MergeOutcome> {
    return Promise.reject(new NotBrought(`the space ${id}: a notes host holds no spaces`));
  }

  moveToSpace(): Promise<void> {
    return Promise.reject(new Error('A notes workspace has no spaces'));
  }

  /** None held (a notes workspace has no spaces). */
  dropSpaces(): Promise<number> {
    return Promise.resolve(0);
  }

  /** None let go of: a notes workspace is no server's (0601). */
  dropBranches(): Promise<number> {
    return Promise.resolve(0);
  }

  /** Nothing let go of: a notes workspace is no server's (0601). */
  dropUnreached(): Promise<number> {
    return Promise.resolve(0);
  }

  /** The space a file not in git yet goes into (0069): as its folder says; null for everyone's. */
  async spaceForNewFile(path: string): Promise<string | null> {
    return this.peers ? this.peers.spaceForNew(path) : null;
  }

  spaceOf(path: string): string | null {
    return this.spaces.spaceOf(path);
  }

  typeFor(path: string): DocumentType | undefined {
    return this.registry.resolve(path);
  }

  /** No sessions to tell: nothing is open here but in the app. */
  broadcastPath(): void {}
}

/**
 * Start the notes host on a notes workspace: one whose format file requires `kuraa-notes` (initWorkspace with
 * `{ notes: true }` makes one). Refused on any other, which Kuraa reads by all its types, so the two would not merge
 * alike (0601 §2): a notes app holds notes workspaces alone.
 */
export async function startNotesHost(o: NotesHostOptions): Promise<NotesHost> {
  if (!(await isNotesWorkspace(resolve(o.dir)))) {
    throw new Error(`${o.dir} is not a notes workspace: it is a Kuraa workspace of any kind, which the notes app does not hold (a notes workspace holds Markdown alone, and says so)`);
  }
  const { startLibgitThread } = await import('./repositoryThreaded.js');
  startLibgitThread();
  const h = new NotesHost(o);
  await h.start();
  return h;
}

/**
 * This notes app asking to be one of its person's devices (0454, as any device of theirs: Kuraa's Add a device…): it
 * shows four words (`words`), typed on the device holding their identity, which answers with its vouch for a signing
 * key made here. The identity the notes app made for itself (it starts with one, to make and sync its notes at once)
 * hands what it owns to theirs first, while its key is still here: the workspace's owner's role (`makeOwner`), so that no
 * workspace is left owned by an identity no device keeps. So their identity must be in the workspace already (Kuraa
 * joined it by the notes app's invite link); where it is not, the words are refused, and nothing changes. Kept then: the
 * vouch and the identity's public half (keepVouched), the notes app's own identity put aside (person.json.replaced-…);
 * the host is to start again (its signing key is new), as signing in again does.
 */
export async function askToBeYours(h: NotesHost, o: { file: string; name: string; bootstrap?: string[]; words: (code: string) => void }): Promise<{ name: string }> {
  const peers = h.peers;
  if (!peers) throw new Error('Not syncing yet');
  const { readPerson } = await loadPerson();
  const { deviceRequest, keepVouched, keepXwingAnswered, keptSaid, keyAnswered, requestKey } = await loadHolder();
  const { readVouched } = await loadApprovals();
  const mine = await readPerson(o.file);
  const others = async () => (await peers.node.identity.people()).filter((p) => p.key !== mine?.id);
  if (!(await others()).length) {
    throw new Error('Invite Kuraa to these notes first (Sync › Invite a Device…).');
  }
  const offered = await requestKey(o.file);
  // The key it has already, unless the notes say it was removed (keptToSay, person-acts.ts).
  const kept = (await peers.mayComeBack()) ? undefined : keptSaid(offered);
  const { offerPairing } = await loadPairing();
  return new Promise((resolve, reject) => {
    let made: { name: string } | null = null;
    // With its X-Wing key and its word for it (0779), so the holder names it as it adds this app, as for any device.
    const offer = offerPairing('device', deviceRequest(offered.key.publicKey.toString('hex'), o.name, offered.box, offered.xwing, kept), {
      bootstrap: o.bootstrap,
      answer: async (reply) => {
        const r = JSON.parse(reply) as { vouched?: unknown; xwing?: unknown };
        // The key this app had already, where their identity vouched for that one (1040).
        const asked = keyAnswered(r.vouched, offered);
        const vouched = readVouched(r.vouched, asked.key.publicKey.toString('hex'), asked.box);
        if (!vouched) throw new Error('That answer does not vouch for this device’s key');
        if (!(await others()).some((p) => p.key === vouched.id)) throw new Error(`${vouched.name} is not in these notes: invite Kuraa to them first`);
        // What the notes app's own identity owns, handed to theirs while its key is here.
        const { policy, me } = await peers.node.policy();
        if (me && policy.founded && policy.isOwner(me)) await peers.makeOwner(vouched.id);
        await keepVouched(r.vouched, asked, o.file);
        // Its X-Wing key as their identity named it in the same act; none from a holder from before 0755.
        await keepXwingAnswered(r.xwing, asked, o.file).catch((e: Error) => h.log(`this app’s X-Wing key: ${e.message}`));
        made = { name: vouched.name };
        h.log(`this app is one of ${vouched.name}’s devices now, vouched for by their identity’s holder (0454)`);
        return JSON.stringify({ ok: true });
      },
    });
    // Shown once findable by them: typed sooner, they would find no one.
    void offer.ready.then(() => o.words(offer.code), () => undefined);
    void offer.done.then((end) => {
      if (made) resolve(made);
      else reject(new Error(end === 'expired' ? 'The words were not typed in time: ask for new ones' : end === 'refused' ? 'The words were typed wrong too often: ask for new ones' : 'Stopped'));
    });
  });
}

// What the notes app needs beside, from this entry (`@kuraa-writer/host/notes`), not the host package's, which is Kuraa's.
/** Make a folder a workspace (with `{ kind: NOTES }`, a notes workspace) and join one by an invite link. */
export { initWorkspace } from './workspace.js';
export { NOTES } from './workspaceFormat.js';
export { joinWorkspace } from './peers/index.js';
/** The device's person and signing key, kept in the app's own folder (KURAA_PERSON). */
export { createPerson, personFile, readPerson, signingFile, signingKey, vouchedHere, type Person } from './peers/index.js';
export { PersonKeys } from './peers/index.js';
