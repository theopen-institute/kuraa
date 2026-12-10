// The notes app's host (0601): one notes workspace (Markdown alone, `kuraa-notes`), synced with its devices by the sync
// core, and nothing else. The app owns the folder: it reads and writes the notes itself; this host commits what changed
// there (a watcher, then `outsideCommitMs`), brings in what other devices made, merged as every device merges
// (merging.ts: mergeJudged), and says what changed. No rooms (no live editing), no components, no runner, no port, no
// spaces (a history of a space is not brought in). What it gives the peer layer is SyncHost's, its own.
//
// Kuraa's host (host.ts) is the other host of the same core; the two meet in a notes workspace as two devices, and Kuraa
// opens one with the same types (workspaceFormat.ts: NOTES_TYPES), so that both make merges alike.
import { isUtf8 } from 'node:buffer';
import { existsSync, lstatSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import type { DocumentType } from '@kuraa-writer/kernel';
import { TypeRegistry } from '@kuraa-writer/kernel/registry';
import type { Budget } from '@kuraa-writer/feature-kit';
import { Committer, needed, type CommitterHost } from './committer.js';
import { readNoFollow, TREE_READ_MOST } from './files.js';
import { pausedBecause, readGitState, type GitState } from './git-state.js';
import { mergeJudged, mergeSignature, NotBrought, remakeMergeTree, type JudgedMerge, type MergeGate, type MergeOutcome } from './merging.js';
import { describeEdit } from './messages.js';
import { notKeptAt } from './not-kept.js';
import type { Peers, PeerOptions } from './peers/peers.js';
import type { SyncHost } from './peers/sync-host.js';
import type { Repository } from './repository.js';
import { repositoryAt } from './repositoryAt.js';
import { serialQueue } from './serial.js';
import { Spaces } from './spaces.js';
import { watchTree, type TreeWatcher } from './watch.js';
import { coreKnows, FORMAT_FILE } from './workspaceFormat.js';

export interface NotesHostOptions {
  /** The notes' folder: a git working tree, a notes workspace. */
  dir: string;
  /** The types a notes workspace holds (NOTES_TYPES), given by whoever starts it: the core holds no format (0601 §2). */
  types: DocumentType[];
  /** Syncing: the device's person and signing key, the DHT to start from (Peers). */
  peers: PeerOptions;
  /** Who its commits are by (git's author): its person. */
  identity?: { name: string; email: string };
  /** How long a change on the disk rests before it is committed, in ms (Kuraa's `outsideCommitMs`). */
  commitMs?: number;
  log?: (m: string) => void;
  /** Files changed in the folder by this host (what came from other devices): the app reads them again. */
  changed?: (paths: string[] | null) => void;
}

/** A device spends what it likes: the notes host has no budget of its own (Kuraa's hub keeps one: budget.ts). */
const SPENDING: Budget = { battery: 'spend', data: 'spend', online: true };

export class NotesHost implements SyncHost, CommitterHost {
  readonly dir: string;
  readonly git: Repository;
  readonly mergeSignature: string;
  readonly serial = serialQueue();
  readonly options = {};
  readonly spaces: Spaces;
  readonly features = { emit: async () => undefined };
  readonly budget = { budget: () => SPENDING, onBudget: () => () => undefined };
  gate: MergeGate = null;
  peers: Peers | null = null;
  private readonly registry = new TypeRegistry();
  private readonly commits: Committer;
  private gitDirPath = '';
  private watcher: TreeWatcher | null = null;
  private commitTimer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;

  constructor(private readonly o: NotesHostOptions) {
    this.dir = resolve(o.dir);
    this.git = repositoryAt(this.dir);
    if (o.identity) this.git.setAuthor(o.identity);
    for (const t of o.types) this.registry.register(t);
    this.mergeSignature = mergeSignature(o.types);
    this.spaces = new Spaces(this.git, this.dir, this.tmpDir);
    this.commits = new Committer(this);
  }

  log(msg: string): void {
    this.o.log?.(msg);
  }

  get tmpDir(): string {
    return join(this.gitDirPath || join(this.dir, '.git'), 'kuraa', 'tmp');
  }

  resolvePath(path: string): string {
    const abs = resolve(this.dir, path);
    if (abs !== this.dir && !abs.startsWith(this.dir + sep)) throw new Error(`${path} is not in the workspace`);
    return abs;
  }

  /** What this host was told it changed: nothing to tell but the app, which reads the files again. */
  filesChanged(paths: readonly string[] | null): void {
    this.o.changed?.(paths ? [...paths] : null);
  }

  readGitState(): Promise<GitState> {
    return readGitState(this.gitDirPath, (p) => this.resolvePath(p), (n) => coreKnows(n, true));
  }

  async requireWritable(): Promise<void> {
    const paused = pausedBecause(await this.readGitState());
    if (paused) throw new Error(paused);
  }

  // ---------------------------------------------------------------------------
  // Starting and closing

  /** Start: its repository looked at, what is on the disk committed, the folder watched, and syncing. */
  async start(): Promise<void> {
    this.gitDirPath = await this.git.gitDir();
    await mkdir(this.tmpDir, { recursive: true });
    await this.spaces.refresh(await this.branchName());
    await this.serial(() => this.commitChanged()).catch((e: Error) => this.log(`could not commit what changed: ${e.message}`));
    this.watcher = watchTree(this.dir, (rel) => this.heard(rel), (e) => this.log(`watching the notes failed: ${e.message}`));
    const { Peers } = await import('./peers/peers.js');
    const peers = new Peers(this, this.o.peers, join(this.gitDirPath, 'kuraa'));
    await peers.start();
    this.peers = peers;
  }

  /** Close: what changed committed, syncing stopped. */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.commitTimer);
    await this.watcher?.close();
    await this.serial(() => this.commitChanged()).catch((e: Error) => this.log(`could not commit what changed: ${e.message}`));
    await this.peers?.close();
    this.peers = null;
  }

  /** A path changed on the disk: committed once changes rest (git's own files and Kuraa's are not the app's). */
  private heard(rel: string): void {
    if (this.closed || rel === '.git' || rel.startsWith(`.git${sep}`) || rel.startsWith('.git/')) return;
    clearTimeout(this.commitTimer);
    this.commitTimer = setTimeout(() => {
      void this.serial(() => this.commitChanged()).catch((e: Error) => this.log(`could not commit what changed: ${e.message}`));
    }, this.o.commitMs ?? 2000);
  }

  // ---------------------------------------------------------------------------
  // Committing what the app wrote

  /** Commit every change in the working tree: one commit, named for its note where it is one. Call inside serial(). */
  async commitChanged(): Promise<string | null> {
    if (pausedBecause(await this.readGitState())) return null;
    const paths = [...new Set((await this.git.status()).map((s) => s.path).filter((p) => !!p))];
    if (!paths.length) return null;
    return this.commits.commitPaths(paths, await this.messageFor(paths));
  }

  private async messageFor(paths: string[]): Promise<string> {
    if (paths.length > 1) return `Edit ${paths.length} notes`;
    const path = paths[0]!;
    const abs = this.resolvePath(path);
    const bytes = existsSync(abs) && lstatSync(abs).isFile() && lstatSync(abs).size <= TREE_READ_MOST ? await readNoFollow(abs) : null;
    const text = bytes && isUtf8(bytes) ? bytes.toString('utf8') : null;
    const was = await this.commits.textAt('HEAD', path);
    if (text === null) return `${existsSync(abs) ? 'Edit' : 'Delete'} ${path.slice(path.lastIndexOf('/') + 1)}`;
    return describeEdit(this.typeFor(path), path, was, text, []);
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

  async notKept(path: string): Promise<{ commit: string; merge: string }[]> {
    const tip = await this.git.commitAt('HEAD');
    return tip ? notKeptAt(this.git, tip, path) : [];
  }

  private judged(): JudgedMerge {
    return { git: this.git, gate: this.gate, typeFor: (path, head) => this.registry.resolve(path, head), tmpDir: this.tmpDir, signature: this.mergeSignature };
  }

  remakeMergeTree(a: string, b: string): Promise<string> {
    return remakeMergeTree(this.judged(), a, b);
  }

  /**
   * Bring a commit into a branch, as every device merges: the checked-out one through the working tree, its changes
   * committed first; others by their ref alone. Call inside serial().
   */
  async bringBranch(branch: string, ref: string): Promise<MergeOutcome> {
    const theirs = needed(await this.git.commitAt(ref), ref);
    if (branch !== (await this.branchName())) {
      const mine = await this.git.resolve(`refs/heads/${branch}`);
      if (!mine) {
        await this.git.setRef(`refs/heads/${branch}`, theirs, { expect: null });
        this.commits.refsChanged();
        return { commit: theirs, kind: 'fast-forward', conflicts: [], copies: [] };
      }
      const outcome = await mergeJudged(this.judged(), mine, theirs);
      if (outcome.commit !== mine) {
        await this.git.setRef(`refs/heads/${branch}`, outcome.commit, { expect: mine });
        this.commits.refsChanged();
      }
      return outcome;
    }
    // Not into the middle of someone's git operation, nor into a workspace it may not change (0208).
    await this.requireWritable();
    // What the app wrote is anyone's work: committed, and merged with what comes (0037: never written over).
    await this.commitChanged();
    const head = await this.git.head();
    const outcome = head ? await mergeJudged(this.judged(), head, theirs) : { commit: theirs, kind: 'fast-forward' as const, conflicts: [], copies: [] };
    if (outcome.commit === head) return outcome;
    const r = await this.git.fastForward(outcome.commit);
    if (!r.ok) throw new Error(`Could not update the notes to ${outcome.commit.slice(0, 7)}: ${r.said}`);
    this.log(`${outcome.kind === 'merge' ? 'merged' : 'moved to'} ${outcome.commit.slice(0, 7)}${outcome.conflicts.length ? ` (conflicts kept in ${outcome.conflicts.map((c) => c.path).join(', ')})` : ''}`);
    this.commits.refsChanged();
    const diff = head ? (await this.git.changes(head, outcome.commit).catch(() => [])).map((c) => c.path) : null;
    this.filesChanged(diff);
    return outcome;
  }

  /** A space's history (0066): a notes workspace has none, so it is not brought in, nor tried again until it changes. */
  bringSpace(id: string): Promise<MergeOutcome> {
    return Promise.reject(new NotBrought(`the space ${id}: a notes host holds no spaces`));
  }

  moveToSpace(): Promise<void> {
    return Promise.reject(new Error('A notes workspace has no spaces'));
  }

  spaceOf(path: string): string | null {
    return this.spaces.spaceOf(path);
  }

  typeFor(path: string): DocumentType | undefined {
    return this.registry.resolve(path);
  }

  /** No sessions to tell: nothing is open here but in the app. */
  broadcastPath(): void {}

  runFor(): Promise<{ ok: false; why: string }> {
    return Promise.resolve({ ok: false, why: 'This device runs nothing.' });
  }

  renderFor(): Promise<{ refused: string }> {
    return Promise.resolve({ refused: 'This device renders nothing.' });
  }
}

/** Start the notes host on a notes workspace (FORMAT_FILE requires `kuraa-notes`; initWorkspace makes one). */
export async function startNotesHost(o: NotesHostOptions): Promise<NotesHost> {
  const { startLibgitThread } = await import('./repositoryThreaded.js');
  startLibgitThread();
  if (!existsSync(join(resolve(o.dir), FORMAT_FILE))) o.log?.(`${FORMAT_FILE} is missing: this is not a notes workspace yet`);
  const h = new NotesHost(o);
  await h.start();
  return h;
}

// What the notes app needs beside, from this entry (`@kuraa-writer/host/notes`), not the host package's, which is Kuraa's.
/** Make a folder a workspace (with `{ notes: true }`, a notes workspace) and join one by an invite link. */
export { initWorkspace } from './workspace.js';
export { joinWorkspace } from './peers/join.js';
/** The device's person and signing key, kept in the app's own folder (KURAA_PERSON). */
export { createPerson, personFile, readPerson, signingFile, signingKey, type Person } from './peers/person.js';
