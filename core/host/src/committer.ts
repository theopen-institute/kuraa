// Committing (0025, 0066, 0136): the workspace's own files onto its branch, a space's into its own history, a file
// onto a branch not checked out by its ref alone; each signed where devices sync, with the trailers the host adds;
// and whoever listens told when a branch moved. Each commit made by the repository's one builder (commitFiles, 0613
// 2B); what follows it the same for every one (committed).
import type { PresenceUser } from '@kuraa-writer/session/server';
import type { HostFeatures } from './features.js';
import { type Peers, POLICY_TRAILER, sameName, WORKSPACE_TRAILER } from './peers/index.js';
import { PERSON_TRAILER } from './history.js';
import type { Repository } from './repository.js';
import { signCommitObject } from './signing.js';
import { lstat } from 'node:fs/promises';
import { isThereAsync } from './base/files.js';
import type { GitState } from './git-state.js';
import type { Turn } from './base/serial.js';
import type { Spaces } from './spaces.js';
import { ownWords, oneLine } from './messages.js';

/** What committing is given of the host (host.ts, which passes itself): its repository, spaces and devices, and whom it tells. */
export interface CommitterHost {
  readonly git: Repository;
  readonly spaces: Spaces;
  readonly peers: Peers | null;
  /** The space a file not in git yet goes into (0069); null for everyone's. */
  spaceForNewFile(path: string): Promise<string | null>;
  readonly features: Pick<HostFeatures, 'emit'>;
  /** Throw where nothing may be written: as `at` says, where given (git's state as just read), else as read now. */
  requireWritable(at?: GitState): Promise<void>;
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
  /** Commits made since housekeeping was last looked at: at the first here (1088), as a count begun again at each start seldom came to its end. */
  private untidied = TIDY_EVERY - 1;

  /** Told when a branch moves (a commit, a merge): the peer layer tells other devices. */
  private readonly refsListeners = new Set<() => void>();

  /**
   * The trailers a commit signed here carries for the gate (peers/gate.ts): the policy it is made under (0066; none where
   * there is none), and the workspace it is made in (0975), so that it counts as its maker's in no other; and the
   * identity of each it is credited to (`people`) whose name is one person's here (1156), for History to say who they
   * are now. None where no devices sync, as nothing is signed there.
   */
  async trailersHere(people: readonly PresenceUser[] = []): Promise<string[]> {
    if (!this.host.peers) return [];
    const { identity } = this.host.peers.node;
    const policy = await identity.policy();
    const known = people.length ? await identity.people() : [];
    const ids = people.flatMap((u) => {
      const named = known.filter((p) => p.name.trim() && sameName(p.name) === sameName(u.name));
      return named.length === 1 ? [`${PERSON_TRAILER}: ${named[0]!.key} ${creditName(u.name)}`] : [];
    });
    return [...ids, ...(policy.founded && policy.heads.length ? [`${POLICY_TRAILER}: ${policy.heads.join(' ')}`] : []), `${WORKSPACE_TRAILER}: ${this.host.peers.node.ws.id}`];
  }

  /** Sign a commit object with this device's signing key (spaces' commits; there are spaces only where devices sync). */
  async signRaw(raw: Buffer): Promise<Buffer> {
    if (!this.host.peers) throw new Error('Spaces are for a workspace shared with other devices');
    return signCommitObject(raw, await this.host.peers.node.signingKey());
  }

  /**
   * What follows every commit the host makes (0613 2B), once: said in the log, other devices told a branch moved
   * (refsChanged), housekeeping looked at, components told (the `commit` event), and the pages told of its files where
   * they are the folder's (the branch checked out) and were not told already (`told`).
   */
  private committed(commit: string, paths: string[], said: string, o: { checkedOut: boolean; told?: boolean }): void {
    this.host.log(`committed ${commit.slice(0, 7)} ${said}`);
    this.refsChanged();
    this.tidyNow();
    void this.host.features.emit('commit', { commit, paths });
    if (o.checkedOut && !o.told) this.host.filesChanged(paths);
  }

  /**
   * Commit files of spaces (0066), each in its own space's history: those of
   * `paths` in a space, and those in a space under a folder of them. Returns
   * the paths left for the workspace's own commit, and the last commit made.
   */
  private async commitSpaces(paths: string[], message: string, o: { told?: boolean; at?: GitState; always?: boolean }): Promise<{ rest: string[]; commit: string | null }> {
    if (!this.host.spaces?.ids().length) return { rest: paths, commit: null };
    // Never a space file left for the workspace's own commit for want of a branch.
    const branch = o.at ? o.at.branch : await this.branchName();
    if (!branch) throw new Error('No branch is checked out');
    // Each path where it is on the branch checked out (0613 2A), whether or not its files are laid out for it yet.
    const { inSpaces, rest } = await this.host.spaces.spacesOf(paths, branch);
    const bySpace = new Map<string, string[]>();
    for (const [f, id] of inSpaces) bySpace.set(id, [...(bySpace.get(id) ?? []), f]);
    const made: [string, string[]][] = [];
    for (const [id, files] of bySpace) {
      const commit = await this.host.spaces.commit(id, branch, files.map((path) => ({ path })), message, (raw) => this.signRaw(raw), o.always ? { always: true } : {});
      if (commit) made.push([commit, files]);
    }
    for (const [commit, files] of made) this.committed(commit, files, `${message.split('\n')[0]} (in a space)`, { checkedOut: true, told: o.told });
    return { rest, commit: made.at(-1)?.[0] ?? null };
  }

  /**
   * Commit those of `paths` (a folder: what is in it) in no commit yet that fewer are to read into their space (1163), as
   * their folder says; what `moved` and was in none where it was, as that folder says first. Returns as commitSpaces does.
   */
  private async commitNew(paths: string[], message: string, o: { told?: boolean; at?: GitState; always?: boolean; moved?: readonly (readonly [string, string])[] }): Promise<{ rest: string[]; commit: string | null }> {
    if (!this.host.peers) return { rest: paths, commit: null };
    const files: string[] = [];
    for (const path of paths) {
      const abs = this.host.resolvePath(path, { link: 'self' });
      // eslint-disable-next-line kuraa/read-not-absent -- gone: nothing of it to commit here (commitPaths looks again)
      const st = await lstat(abs).catch(() => null);
      if (st?.isDirectory()) files.push(...(await this.host.git.files({ others: true, paths: [path] })));
      else if (st) files.push(path);
    }
    // Where each was before the move it is committed with.
    const before = (f: string) => {
      const pair = o.moved?.find(([, to]) => f === to || f.startsWith(`${to}/`));
      return pair ? `${pair[0]}${f.slice(pair[1].length)}` : f;
    };
    const asked = [...new Set(files.flatMap((f) => [f, before(f)]))];
    const held = new Set(asked.length ? (await this.host.git.list('HEAD', { recursive: true, paths: asked, mayFail: true })).map((e) => e.path) : []);
    const bySpace = new Map<string, string[]>();
    for (const f of files) {
      const was = before(f);
      if (held.has(f) || held.has(was)) continue;
      const space = (was === f ? null : await this.host.spaceForNewFile(was)) ?? (await this.host.spaceForNewFile(f));
      if (space) bySpace.set(space, [...(bySpace.get(space) ?? []), f]);
    }
    let commit: string | null = null;
    for (const [id, own] of bySpace) {
      const branch = o.at ? o.at.branch : await this.branchName();
      if (!branch) throw new Error('No branch is checked out');
      const made = await this.host.spaces.commit(id, branch, own.map((path) => ({ path })), message, (raw) => this.signRaw(raw), o.always ? { always: true } : {});
      if (!made) continue;
      commit = made;
      this.committed(made, own, `${message.split('\n')[0]} (in a space)`, { checkedOut: true, told: o.told });
    }
    const gone = new Set([...bySpace.values()].flat());
    return { rest: paths.filter((p) => !gone.has(p)), commit };
  }

  /**
   * Stage and commit the given paths. Returns the commit, or null if nothing changed. `told`: the pages were told of
   * them as they changed on the disk (0373), and are not told again: a PDF shown would be drawn afresh, its bytes the same.
   * `at`: where git is, as the caller has just read it (a room's save: read once for its write and commit, 0613 2H).
   * `always`: made even where nothing changed since the last commit (a named version, 0922), so it is in the history.
   * `onBase`: what the workspace's own commit says instead, message and trailers, where `message` and `extra` name what
   * some of its readers may not read (a move of a file in a space, 0960); the spaces' commits say `message`.
   * A file in no commit yet goes where its folder says (1163), whoever asks: one made a moment ago in a folder fewer read
   * is in no space yet, and what is once on the workspace's own branch everyone has for good. Not where its caller has
   * said who reads it (`placed`: given to everyone); what `moved` was in a commit where it was stays with who read it.
   */
  async commitPaths(_turn: Turn, paths: string[], message: string, coAuthors: PresenceUser[] = [], extra: string[] = [], o: { told?: boolean; at?: GitState; always?: boolean; onBase?: OnBase; placed?: boolean; moved?: readonly (readonly [string, string])[] } = {}): Promise<string | null> {
    // Never in the middle of a git operation, or with no branch checked out.
    await this.host.requireWritable(o.at);
    // A space's files, in its own history (0066); the rest, the workspace's own.
    const full = withTrailers(message, coAuthors, [...extra, ...(await this.trailersHere(coAuthors))]);
    const spaced = await this.commitSpaces(paths, full, o);
    paths = spaced.rest;
    if (!o.placed) {
      const fresh = await this.commitNew(paths, full, o);
      paths = fresh.rest;
      spaced.commit = fresh.commit ?? spaced.commit;
    }
    if (!paths.length) return spaced.commit;
    const said = o.onBase ? withTrailers(o.onBase.message, coAuthors, [...o.onBase.extra, ...(await this.trailersHere(coAuthors))]) : full;
    // A path neither here nor in git (a merge took it away while its room was open) has nothing to commit, and git would refuse it.
    // Git is asked only about paths gone from the working tree (a move's old path, a deleted file): most commits have none.
    // Each looked at without stopping the host: resolved first, in order (as a refused one is said), then looked at together.
    const here = async (ps: string[]) => {
      const there = await Promise.all(ps.map((p) => this.host.resolvePath(p, { link: 'self' })).map((abs) => isThereAsync(abs)));
      return new Set(ps.filter((_, i) => there[i]));
    };
    const hereFirst = await here(paths);
    const gone = paths.filter((p) => !hereFirst.has(p));
    // A folder (a folder moved) is known by the files in it.
    const known = (p: string, set: Set<string>) => set.has(p) || [...set].some((x) => x.startsWith(`${p}/`));
    const inHead = new Set(gone.length ? (await this.host.git.list('HEAD', { recursive: true, paths: gone, mayFail: true })).map((e) => e.path) : []);
    const inIndex = new Set(gone.length ? await this.host.git.files({ paths: gone }) : []);
    const hereNow = await here(paths);
    paths = paths.filter((p) => hereNow.has(p) || known(p, inIndex) || known(p, inHead));
    if (!paths.length) return spaced.commit;
    // As `git commit -- <paths>`: these as the working tree has them, staged once (the index brought up to date with
    // them), the rest as HEAD has it; none where nothing changed. Made as a tree (0136): `git commit` would run this
    // computer's hooks and sign with its key (one that fails or waits would stop every save), and look into a repository
    // inside the workspace. Syncing with other devices: signed, so they can tell whose it is (signing.ts), with this
    // host's person's key if it keeps one, else its device's (0034).
    const head = await this.host.git.head();
    const key = this.host.peers ? await this.host.peers.node.signingKey() : null;
    const made = await this.host.git.commitFiles({
      base: head, changes: paths.map((path) => ({ path })), message: `${said.trimEnd()}\n`, ref: 'HEAD', expect: head,
      ...(key ? { sign: (raw: Buffer) => signCommitObject(raw, key) } : {}), ...(o.always ? { always: true } : {}),
    });
    if (!made) return spaced.commit;
    // Every page told (0204): a file made, renamed or deleted here, or by whoever asked the API, or a room's edits.
    this.committed(made.commit, paths, o.onBase?.message ?? message, { checkedOut: true, told: o.told });
    return made.commit;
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
   * Commit a file's text onto a branch that is not checked out, by its ref alone:
   * the branch's tree with this file changed, a commit on top (signed, when
   * syncing with devices), and the ref moved only if it is still where it was.
   * The working tree and the checked-out branch are not touched. `space`: the space the room was opened for (0066),
   * never committed for more readers than that.
   */
  async commitToBranch(branch: string, path: string, text: string, message: string, o: { space?: string | null; at?: GitState; always?: boolean } = {}): Promise<string | null> {
    // A space's file, in its space's history on that branch (0066), as that branch has it (0613 M1), not the branch
    // checked out: the spaces are read for the new branch before the old one's rooms are committed onto it.
    const space = o.space ?? (this.host.spaces?.ids().length ? (await this.host.spaces.historyOf(path, branch)).space : null);
    const checkedOut = branch === (o.at ? o.at.branch : await this.branchName());
    if (space) {
      const commit = await this.host.spaces.commit(space, branch, [{ path, content: Buffer.from(text, 'utf8') }], message, (raw) => this.signRaw(raw), o.always ? { always: true } : {});
      if (commit) this.committed(commit, [path], `onto ${branch} (in a space): ${message.split('\n')[0]}`, { checkedOut });
      return commit;
    }
    const ref = `refs/heads/${branch}`;
    const tip = await this.host.git.commitAt(ref);
    if (!tip) throw new Error(`The branch ${branch} is gone: the edits to ${path} are kept in its room`);
    const key = this.host.peers ? await this.host.peers.node.signingKey() : null;
    const made = await this.host.git.commitFiles({
      base: tip, changes: [{ path, content: text }], message: `${message.trimEnd()}\n`, ref, expect: tip,
      ...(key ? { sign: (raw: Buffer) => signCommitObject(raw, key) } : {}), ...(o.always ? { always: true } : {}),
    });
    if (!made) return null;
    this.committed(made.commit, [path], `onto ${branch} (not checked out): ${message.split('\n')[0]}`, { checkedOut });
    return made.commit;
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

  /** Commit new files into a space (0069: made in a folder fewer read), never onto the workspace's own branch. */
  async commitIntoSpace(_turn: Turn, id: string, paths: string[], message: string, coAuthors: PresenceUser[] = [], extra: string[] = [], o: { at?: GitState; always?: boolean } = {}): Promise<string | null> {
    await this.host.requireWritable(o.at);
    const branch = o.at ? o.at.branch : await this.branchName();
    if (!branch) throw new Error('No branch is checked out');
    const commit = await this.host.spaces.commit(id, branch, paths.map((path) => ({ path })), withTrailers(message, coAuthors, [...extra, ...(await this.trailersHere(coAuthors))]), (raw) => this.signRaw(raw), o.always ? { always: true } : {});
    if (commit) this.committed(commit, paths, `${message} (in a space)`, { checkedOut: true });
    return commit;
  }

  /**
   * Commit files of a space, as the working tree has them, onto a branch's history of it, which need not be the one
   * checked out (FollowGit: what was changed in them on the branch switched from). The spaces are not read again.
   */
  async commitSpaceOn(id: string, branch: string, paths: string[], message: string): Promise<string | null> {
    const commit = await this.host.spaces.commit(id, branch, paths.map((path) => ({ path })), withTrailers(message, [], await this.trailersHere()), (raw) => this.signRaw(raw), { keepIndex: true });
    if (commit) this.committed(commit, paths, `onto ${branch} (in a space): ${message.split('\n')[0]}`, { checkedOut: false });
    return commit;
  }

  /**
   * Take a file out of the workspace's own branch, as a signed commit, leaving it in the working tree (for a space to
   * take). Its caller tells the pages, and its rooms (space-moves.ts).
   */
  async commitRemoval(path: string, message: string): Promise<void> {
    const head = await this.host.git.head();
    if (!head) return;
    const made = await this.host.git.commitFiles({
      base: head, changes: [{ path, content: null }], message: `${message.trimEnd()}\n`, sign: (raw) => this.signRaw(raw),
      ref: 'HEAD', expect: head,
    });
    if (!made) return;
    // Out of the index too, as far as it can be: the commit is made, and is told of (0613 L6).
    await this.host.git.unstage([path]).catch((e: unknown) => this.host.log(`committed, but git's index could not be brought up to date for ${path}: ${(e as Error).message}`));
    this.committed(made.commit, [path], message.split('\n')[0]!, { checkedOut: true, told: true });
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

/** A name as a commit's trailer has it: one line, without what an address is written in. */
const creditName = (name: string): string => oneLine(name.replace(/[<>]/g, '')).trim();

/** A commit message with its trailers: co-authors (those with a name or an email; `<>` where there is none), then any others, each once. */
/** What the workspace's own commit says in place of a commit's message and trailers (committer.commitPaths, `onBase`). */
export interface OnBase {
  message: string;
  extra: string[];
}

export function withTrailers(message: string, coAuthors: PresenceUser[], extra: string[]): string {
  // Only the host's own trailers are trailers (0136): a name is one line, and no line of the message's own
  // words (a named version's, a file's name) reads as one.
  const trailers = coAuthors
    .map((u) => ({ name: creditName(u.name), email: u.email.replace(/[<>\s\p{Cc}\p{Zl}\p{Zp}]/gu, '') }))
    .filter((u) => u.name || u.email)
    .map((u) => `Co-authored-by: ${u.name || u.email} <${u.email}>`);
  const unique = [...new Set([...trailers, ...extra])];
  const words = ownWords(message);
  return unique.length ? `${words}\n\n${unique.join('\n')}` : words;
}
