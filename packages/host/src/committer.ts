// Committing (0025, 0066, 0136): the workspace's own files onto its branch, a space's into its own history, a file
// onto a branch not checked out by its ref alone; each signed where devices sync, with the trailers the host adds;
// and whoever listens told when a branch moved.
import type { PresenceUser } from '@kuraa-writer/session/server';
import { existsSync } from 'node:fs';
import type { HostFeatures } from './features.js';
import type { Peers } from './peers/peers.js';
import { POLICY_TRAILER } from './peers/gate.js';
import type { Entry, Repository } from './repository.js';
import { commitSigned, signCommitObject, stageAfter } from './signing.js';
import type { GitState } from './git-state.js';
import type { Spaces } from './spaces.js';
import { ownWords, oneLine } from './messages.js';

/** What committing is given of the host (host.ts, which passes itself): its repository, spaces and devices, and whom it tells. */
export interface CommitterHost {
  readonly git: Repository;
  readonly spaces: Spaces;
  readonly peers: Peers | null;
  /** Where merges and commits keep their temporary index. */
  readonly tmpDir: string;
  readonly features: Pick<HostFeatures, 'emit'>;
  requireWritable(): Promise<void>;
  /** Where git is: the branch checked out, read from git's own files (git-state.ts). */
  readGitState(): Promise<GitState>;
  resolvePath(path: string, o?: { link?: 'self' }): string;
  filesChanged(paths: readonly string[] | null, o?: { rooms?: boolean }): void;
  log(msg: string): void;
}

/** The host's commits. */
/** Commits between looks at whether housekeeping is due (git's own `commit` looks each time: `gc --auto`). */
const TIDY_EVERY = 50;

export class Committer {
  constructor(private readonly host: CommitterHost) {}
  /** Commits made since housekeeping was last looked at. */
  private untidied = 0;

  /** Told when a branch moves (a commit, a merge): the peer layer tells other devices. */
  private readonly refsListeners = new Set<() => void>();

  /** The policy a commit made here is made under (0066: peers/gate.ts), as a trailer: none where there is no policy. */
  async policyTrailer(): Promise<string[]> {
    if (!this.host.peers) return [];
    const policy = await this.host.peers.node.identity.policy();
    return policy.founded && policy.heads.length ? [`${POLICY_TRAILER}: ${policy.heads.join(' ')}`] : [];
  }

  /** Sign a commit object with this device's signing key (spaces' commits; there are spaces only where devices sync). */
  async signRaw(raw: Buffer): Promise<Buffer> {
    if (!this.host.peers) throw new Error('Spaces are for a workspace shared with other devices');
    return signCommitObject(raw, await this.host.peers.node.signingKey());
  }

  /**
   * Commit files of spaces (0066), each in its own space's history: those of
   * `paths` in a space, and those in a space under a folder of them. Returns
   * the paths left for the workspace's own commit, and the last commit made.
   */
  private async commitSpaces(paths: string[], message: string): Promise<{ rest: string[]; commit: string | null }> {
    if (!this.host.spaces?.ids().length) return { rest: paths, commit: null };
    // Never a space file left for the workspace's own commit for want of a branch.
    const branch = await this.branchName();
    if (!branch) throw new Error('No branch is checked out');
    // Each path where it is on the branch checked out (0613 2A), whether or not its files are laid out for it yet.
    const { inSpaces, rest } = await this.host.spaces.spacesOf(paths, branch);
    const bySpace = new Map<string, string[]>();
    for (const [f, id] of inSpaces) bySpace.set(id, [...(bySpace.get(id) ?? []), f]);
    let commit: string | null = null;
    for (const [id, files] of bySpace) commit = (await this.host.spaces.commit(id, branch, files.map((path) => ({ path })), message, (raw) => this.signRaw(raw))) ?? commit;
    if (bySpace.size) {
      await this.host.spaces.reread();
      if (commit) this.host.log(`committed ${commit.slice(0, 7)} ${message.split('\n')[0]} (in a space)`);
    }
    return { rest, commit };
  }

  /**
   * Stage and commit the given paths. Returns the commit, or null if nothing changed. `told`: the pages were told of
   * them as they changed on the disk (0373), and are not told again: a PDF shown would be drawn afresh, its bytes the same.
   */
  async commitPaths(paths: string[], message: string, coAuthors: PresenceUser[] = [], extra: string[] = [], o: { told?: boolean } = {}): Promise<string | null> {
    // Never in the middle of a git operation, or with no branch checked out.
    await this.host.requireWritable();
    // A space's files, in its own history (0066); the rest, the workspace's own.
    const all = paths;
    const spaced = await this.commitSpaces(paths, withTrailers(message, coAuthors, [...extra, ...(await this.policyTrailer())]));
    if (spaced.commit) {
      this.refsChanged();
      void this.host.features.emit('commit', { commit: spaced.commit, paths: all.filter((p) => !spaced.rest.includes(p)) });
      if (!o.told) this.host.filesChanged(all.filter((p) => !spaced.rest.includes(p)));
    }
    paths = spaced.rest;
    if (!paths.length) return spaced.commit;
    // A path neither here nor in git (a merge took it away while its room was open) has nothing to commit, and git would refuse it.
    // Git is asked only about paths gone from the working tree (a move's old path, a deleted file): most commits have none.
    const here = (p: string) => existsSync(this.host.resolvePath(p, { link: 'self' }));
    const gone = paths.filter((p) => !here(p));
    // A folder (a folder moved) is known by the files in it.
    const known = (p: string, set: Set<string>) => set.has(p) || [...set].some((x) => x.startsWith(`${p}/`));
    const inHead = new Set(gone.length ? (await this.host.git.list('HEAD', { recursive: true, paths: gone, mayFail: true })).map((e) => e.path) : []);
    const inIndex = new Set(gone.length ? await this.host.git.files({ paths: gone }) : []);
    paths = paths.filter((p) => here(p) || known(p, inIndex) || known(p, inHead));
    if (!paths.length) return spaced.commit;
    await this.host.git.stage(paths);
    if (!(await this.host.git.staged(paths))) return spaced.commit;
    const full = withTrailers(message, coAuthors, [...extra, ...(await this.policyTrailer())]);
    // Syncing with other devices: signed, so they can tell whose it is (signing.ts).
    // Signed with this host's person's key if it keeps one, else its device's (0034).
    if (this.host.peers) await commitSigned(this.host.git, paths, full, await this.host.peers.node.signingKey(), this.host.tmpDir, (m) => this.host.log(m));
    // Else from the index, as a tree (0136): `git commit` would run this computer's hooks and sign with
    // its key (one that fails or waits would stop every save), and look into a repository inside the workspace.
    else await this.commitFromIndex(paths, full);
    const head = await this.host.git.head();
    this.host.log(`committed ${head?.slice(0, 7)} ${message}`);
    this.refsChanged();
    this.tidyNow();
    if (head) void this.host.features.emit('commit', { commit: head, paths });
    // Every page told (0204): a file made, renamed or deleted here, or by whoever asked the API, or a room's edits.
    if (!o.told) this.host.filesChanged(paths);
    return head;
  }

  /**
   * Housekeeping where due, every so many commits: else a workspace no other device fetches from would only ever
   * gather loose objects (a fetch looks too: peers/packs.ts). Nothing is waited for; where it fails, it is looked
   * at again later.
   */
  private tidyNow(): void {
    if (++this.untidied < TIDY_EVERY) return;
    this.untidied = 0;
    void this.host.git.tidy().catch((e: unknown) => this.host.log(`housekeeping failed: ${(e as Error).message}`));
  }

  /**
   * Commit these paths as they are in the working tree, from an index of their
   * own (as commitSigned, unsigned): no hook of this computer's runs, nothing
   * is signed with its key, and a rename in case alone, which
   * `git commit -- <paths>` cannot make on a file system that ignores case, is made (0136).
   */
  private async commitFromIndex(paths: string[], message: string): Promise<void> {
    const head = await this.host.git.head();
    const tree = await this.host.git.treeWithFiles(head, paths, this.host.tmpDir);
    const text = `${message.trimEnd()}\n`;
    const commit = await this.host.git.writeCommit({ tree, parents: head ? [head] : [], message: text });
    await this.host.git.setRef('HEAD', commit, { expect: head, reason: `commit: ${text.split('\n')[0]}` });
    await stageAfter(this.host.git, paths, (m) => this.host.log(m));
  }

  /**
   * Commit a file's text onto a branch that is not checked out, by its ref alone:
   * the branch's tree with this file changed, a commit on top (signed, when
   * syncing with devices), and the ref moved only if it is still where it was.
   * The working tree and the checked-out branch are not touched. `space`: the space the room was opened for (0066),
   * never committed for more readers than that.
   */
  async commitToBranch(branch: string, path: string, text: string, message: string, o: { space?: string | null } = {}): Promise<string | null> {
    // A space's file, in its space's history on that branch (0066), as that branch has it (0613 M1), not the branch
    // checked out: the spaces are read for the new branch before the old one's rooms are committed onto it.
    const space = o.space ?? (this.host.spaces?.ids().length ? (await this.host.spaces.historyOf(path, branch)).space : null);
    if (space) {
      const commit = await this.host.spaces.commit(space, branch, [{ path, content: Buffer.from(text, 'utf8') }], message, (raw) => this.signRaw(raw));
      if (commit) {
        await this.host.spaces.reread();
        this.refsChanged();
      }
      return commit;
    }
    const ref = `refs/heads/${branch}`;
    const tip = await this.host.git.commitAt(ref);
    if (!tip) throw new Error(`The branch ${branch} is gone: the edits to ${path} are kept in its room`);
    const before = (await this.host.git.list(tip, { paths: [path], mayFail: true })).find((e) => e.type === 'blob');
    const blob = await this.host.git.writeBlob(text);
    if (before?.oid === blob) return null;
    const tree = await this.host.git.writeTree(tip, new Map<string, Entry | null>([[path, { mode: before?.mode ?? '100644', oid: blob }]]), this.host.tmpDir);
    const key = this.host.peers ? await this.host.peers.node.signingKey() : null;
    const commit = await this.host.git.writeCommit({ tree, parents: [tip], message: `${message.trimEnd()}\n`, ...(key ? { sign: (raw: Buffer) => signCommitObject(raw, key) } : {}) });
    await this.host.git.setRef(ref, commit, { expect: tip, reason: `commit: ${message.split('\n')[0]}` });
    this.host.log(`committed ${commit.slice(0, 7)} onto ${branch} (not checked out): ${message.split('\n')[0]}`);
    this.refsChanged();
    return commit;
  }

  /**
   * The branch checked out, or null where none is (an earlier commit checked out alone): read from git's own files,
   * as what may be written is (readGitState), the one notion of it (0243). A key that needs a name says `?? 'HEAD'`.
   */
  async branchName(): Promise<string | null> {
    return (await this.host.readGitState()).branch;
  }

  /** A file's text as committed at `rev`, or null where it is not there. */
  async textAt(rev: string, path: string): Promise<string | null> {
    const bytes = await this.host.git.fileAt(rev, path);
    return bytes ? bytes.toString('utf8') : null;
  }

  onRefsChanged(fn: () => void): () => void {
    this.refsListeners.add(fn);
    return () => this.refsListeners.delete(fn);
  }

  refsChanged(): void {
    for (const fn of this.refsListeners) fn();
  }

  /** Commit new files into a space (0069: made in a folder fewer read), never onto the workspace's own branch. Call inside serial(). */
  async commitIntoSpace(id: string, paths: string[], message: string, coAuthors: PresenceUser[] = [], extra: string[] = []): Promise<string | null> {
    await this.host.requireWritable();
    const branch = await this.branchName();
    if (!branch) throw new Error('No branch is checked out');
    const commit = await this.host.spaces.commit(id, branch, paths.map((path) => ({ path })), withTrailers(message, coAuthors, [...extra, ...(await this.policyTrailer())]), (raw) => this.signRaw(raw));
    await this.host.spaces.reread();
    this.refsChanged();
    if (commit) this.host.filesChanged(paths);
    if (commit) this.host.log(`committed ${commit.slice(0, 7)} ${message} (in a space)`);
    return commit;
  }

  /**
   * Commit files of a space, as the working tree has them, onto a branch's history of it, which need not be the one
   * checked out (FollowGit: what was changed in them on the branch switched from). The spaces are not read again.
   */
  async commitSpaceOn(id: string, branch: string, paths: string[], message: string): Promise<string | null> {
    const commit = await this.host.spaces.commit(id, branch, paths.map((path) => ({ path })), withTrailers(message, [], await this.policyTrailer()), (raw) => this.signRaw(raw));
    if (commit) {
      this.host.log(`committed ${commit.slice(0, 7)} onto ${branch} (in a space): ${message.split('\n')[0]}`);
      this.refsChanged();
    }
    return commit;
  }

  /** Take a file out of the workspace's own branch, as a signed commit, leaving it in the working tree (for a space to take). */
  async commitRemoval(path: string, message: string): Promise<void> {
    const head = await this.host.git.head();
    if (!head) return;
    const tree = await this.host.git.writeTree(head, new Map([[path, null]]), this.host.tmpDir);
    if (tree === (await this.host.git.treeAt(head))) return;
    const commit = await this.host.git.writeCommit({ tree, parents: [head], message: `${message.trimEnd()}\n`, sign: (raw) => this.signRaw(raw) });
    await this.host.git.setRef('HEAD', commit, { expect: head, reason: `commit: ${message.split('\n')[0]}` });
    await this.host.git.unstage([path]);
    this.host.log(`committed ${commit.slice(0, 7)} ${message.split('\n')[0]}`);
  }
}

/** What git found (a commit a ref names, say), or an error saying what it did not find. */
export function needed<T>(found: T | null, what: string): T {
  if (found === null) throw new Error(`git has no ${what}`);
  return found;
}

/**
 * Who a change is credited to, as its commit's co-author: whoever made it, by name or email. One with a name and no
 * email (a phone's, a browser's, whose settings say none) is credited still: left out, the change read as the
 * device's own, its git author's (a set's Created by, 0166).
 */
export function creditFor<P extends { name: string; email: string }>(by: P | null | undefined): P[] {
  return by && (by.name.trim() || by.email.trim()) ? [by] : [];
}

/** A commit message with its trailers: co-authors (those with a name or an email; `<>` where there is none), then any others, each once. */
export function withTrailers(message: string, coAuthors: PresenceUser[], extra: string[]): string {
  // Only the host's own trailers are trailers (0136): a name is one line, and no line of the message's own
  // words (a named version's, a file's name) reads as one.
  const trailers = coAuthors
    .map((u) => ({ name: oneLine(u.name.replace(/[<>]/g, '')).trim(), email: u.email.replace(/[<>\s\p{Cc}\p{Zl}\p{Zp}]/gu, '') }))
    .filter((u) => u.name || u.email)
    .map((u) => `Co-authored-by: ${u.name || u.email} <${u.email}>`);
  const unique = [...new Set([...trailers, ...extra])];
  const words = ownWords(message);
  return unique.length ? `${words}\n\n${unique.join('\n')}` : words;
}
