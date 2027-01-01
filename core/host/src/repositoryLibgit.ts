// The repository through libgit2 in the host's own process (0221, step 3): es-git's Node-API module with
// Kuraa's additions (@kuraa-writer/git-native). The host's git (0283, 0346; KURAA_GIT: repositoryAt.ts), the git program beside it (gitProgram.ts).
//
// What it answers itself: objects (read, listed, written: blobs, trees and commits made by Kuraa, through the
// object database), refs (set where they are what is expected, several at once in one transaction), history
// (walks, logs from and not, merge bases, ancestry) and what differs between trees. Kuraa writes trees and
// commits itself, as git writes them, so their ids are git's.
//
// The working tree and index too (status, staging, the index as a tree, checkouts, fast-forwards), as the git
// program does them with the settings the host runs it with (0253); and settings and remotes (0255).
//
// Fetching from and pushing to remotes too, where there is no git program (0257); where there is one, git's own
// (the person's credential helpers and SSH settings).
//
// And history limited to paths or by messages, a file's history through renames, renames found by likeness, a zip
// and the repository's size (0258).
//
// What it hands to the git program, where the computer has it (`program`), and says it cannot do (NotHere)
// where not: serving git itself by its protocol (`/git`, http-backend: servers' own, 0248).
import { type Zippable, zipSync, zlibSync } from 'fflate';
import { closeSync, existsSync, lstatSync, openSync, readSync, statSync } from 'node:fs';
import { chmod, mkdir, realpath, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve as resolvePath } from 'node:path';
import type { Config as EsConfig, Credential, Index as EsIndex, IndexEntry, RemoteCallbacks, IndexStage, Libgit, Odb as EsOdb, Repository as EsRepository, Status as EsStatus, StatusOptions } from '@kuraa-writer/git-native';
import {
  NotHere, parseCommit,
  type Change, type Commit, type CommitFiles, type Entry, type LogOptions, type SiteLogin, type NetworkOptions, type NetworkResult, type PackBounds, type Quarantine, type Ref,
  type RefUpdate, type PackLeaving, type Repository, type Served, type Signature, type Status, type TreeEntry,
} from './repository.js';
import type { GitProgram } from './gitProgram.js';
import { collectSoon } from './collect.js';
import { commitFiles } from './commit-files.js';
import { hashing } from './base/crypto.js';
import { absent, readIfThere, writeAtomic, isThereFollowing } from './base/files.js';
import { allIds, dropObjects, gather, keepOnly, type KeptOnly, LOOSE_LIMIT, looseBatches, looseBytes, looseIds, outweighsPacks, PACK_LIMIT, packedAgain, packLoose, packsIn, packsWithoutIndex, prunePacked, type Weighed } from './housekeeping.js';
import { letGoFile, unaccountedFor } from './peers/letGo.js';
import { checkReached, readTree, type StoredEntry } from './peers/objectCheck.js';
import { quarantineOf } from './quarantine.js';
import { addressOrigin } from './sites.js';
import { existsExactly, type Folder, nestedRepos } from './worktree-paths.js';
import { inState, stateDirIn } from './base/stateFolder.js';

const ID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;

/** A pattern no value matches (a setting added beside the others, not in place of one). */
const NOTHING = 'a^';
/** How long a change to settings that finds them locked is tried again for (as the program's: git.ts). */
const SETTINGS_LOCK_WAIT_MS = 2000;
const TYPES: Record<string, string> = { Blob: 'blob', Tree: 'tree', Commit: 'commit', Tag: 'tag' };

/** A tree's entry as stored: its mode as git writes it (40000 for a folder), its name and object. */
type Raw = StoredEntry;

/** Whether a change failed as another process holds the file it writes locked. */
const lockedOut = (e: unknown) => /\block|\.lock\b/i.test((e as Error).message);
const isTree = (mode: string) => mode === '40000' || mode === '040000';
const typeOf = (mode: string): TreeEntry['type'] => (isTree(mode) ? 'tree' : mode === '160000' ? 'commit' : 'blob');
/** As ls-tree and diff-tree say a mode: six digits. */
const sixDigits = (mode: string) => mode.padStart(6, '0');
/** The order of a tree's entries, as git sorts them: by name's bytes, a folder's name as if it ended in a slash. */
const sortKey = (name: string, mode: string) => Buffer.from(isTree(mode) ? `${name}/` : name, 'utf8');
const byKey = (a: Buffer, b: Buffer) => Buffer.compare(a, b);

/** Bytes from the module as a Buffer: under Bare, Node-API's buffers are plain Uint8Arrays (wrapped, not copied). */
const asBuffer = (b: Uint8Array): Buffer => (Buffer.isBuffer(b) ? b : Buffer.from(b.buffer, b.byteOffset, b.byteLength));

/** An entry's name as written: its own bytes where they are not UTF-8 (readTree), never as it reads (1000 A16). */
const nameBytes = (e: Raw): Buffer => e.bytes ?? Buffer.from(e.name, 'utf8');

function serializeTree(entries: Raw[]): Buffer {
  const key = (e: Raw) => (isTree(e.mode) ? Buffer.concat([nameBytes(e), Buffer.from('/')]) : nameBytes(e));
  const sorted = [...entries].sort((a, b) => byKey(key(a), key(b)));
  return Buffer.concat(sorted.flatMap((e) => [Buffer.from(`${isTree(e.mode) ? '40000' : e.mode} `), nameBytes(e), Buffer.from([0]), Buffer.from(e.oid, 'hex')]));
}

/**
 * Where a folder being written again keeps an entry: by its name, or, for a name that is not UTF-8, by its bytes,
 * apart from every name (no name holds a NUL): two that read the same are two, and none is taken for an edit's.
 */
const entryKey = (e: Raw): string => (e.bytes ? `\0${e.bytes.toString('hex')}` : e.name);

/** As git does with a name or an email in a commit: no delimiters in it, nothing but text at its ends (ident.c). */
function withoutCrud(s: string): string {
  const crud = (c: string) => c.charCodeAt(0) <= 32 || ',:;<>"\\\''.includes(c);
  let start = 0;
  let end = s.length;
  while (start < end && crud(s[start]!)) start++;
  while (end > start && crud(s[end - 1]!)) end--;
  return s.slice(start, end).replace(/[\n<>]/g, '');
}

const signatureLine = (s: Signature) => `${withoutCrud(s.name)} <${withoutCrud(s.email)}> ${s.time} ${s.zone}`;

/** This computer's offset from UTC now, as git writes it (+0100). */
function localZone(at: Date): string {
  const minutes = -at.getTimezoneOffset();
  const abs = Math.abs(minutes);
  return `${minutes < 0 ? '-' : '+'}${String(Math.floor(abs / 60)).padStart(2, '0')}${String(abs % 60).padStart(2, '0')}`;
}

/** `@1700000000 +0100` (git's raw date) or `1700000000 +0100`: a time and zone; anything else, null. */
function rawDate(s: string | undefined): { time: number; zone: string } | null {
  const m = s ? /^@?(\d+) ([+-]\d{4})$/.exec(s.trim()) : null;
  return m ? { time: Number(m[1]), zone: m[2]! } : null;
}

/** A path as git takes one into a tree: no empty part, no `.` or `..`, and no `.git` (verify_path). */
function checkPath(path: string): string[] {
  const parts = path.split('/');
  for (const p of parts) if (!p || p === '.' || p === '..' || p.toLowerCase() === '.git') throw new Error(`${path} is not a path git takes into a tree`);
  return parts;
}

/** Whether a ref's name is one of these, as for-each-ref takes them: the whole name, or a beginning up to a slash. */
function under(name: string, prefixes: string[]): boolean {
  if (!prefixes.length) return true;
  return prefixes.some((p) => name === p || name.startsWith(p.endsWith('/') ? p : `${p}/`));
}

/**
 * Whether a repository has the git program to hand (beside libgit2, here or on its thread): so it serves git
 * itself at `/git`, and fetches from online copies with the person's own credentials. libgit2 alone, as on a phone
 * (0260), does neither.
 */
export function hasGitProgram(repo: Repository): boolean {
  return repo.program !== null;
}

/**
 * The bounds on building a pack (0401, boundPacks): 64 MiB for the delta search's window, and no deltas looked for
 * among files over 16 MiB (photographs, recordings, PDFs, which seldom have any).
 */
const PACK_BOUNDS = { 'pack.windowMemory': '64m', 'pack.deltaCacheSize': '16m', 'core.bigFileThreshold': '16m' } as const;

/** A pack entry's kind, by libgit2's name for it. */
const PACK_TYPES: Record<string, number> = { Commit: 1, Tree: 2, Blob: 3, Tag: 4 };

/** A pack entry's head: its kind and its size, seven bits a byte after the first four. */
function packEntryHead(kind: number, size: number): Buffer {
  const out = [(kind << 4) | (size & 0x0f)];
  for (let rest = Math.floor(size / 16); rest > 0; rest = Math.floor(rest / 128)) {
    out[out.length - 1]! |= 0x80;
    out.push(rest & 0x7f);
  }
  return Buffer.from(out);
}

/** How often a repository's loose objects a pack holds too are taken away (tidy, 0956), at most. */
const PRUNE_PACKED_EVERY_MS = 60 * 60_000;
/** The fewest entries packs hold again before they are gathered into one (tidy, 0956). */
const GATHER_COPIES_LEAST = 1000;
/** How old a loose object not kept is before keepOnly takes it away, where not said (0956). */
const KEEP_GRACE_MS = 60 * 60_000;

/** Calls made of each repository opened (`repo()`), by whoever holds it: one for merging shares its repository's. */
const callsOf = new WeakMap<EsRepository, number>();

/** The last packing of what outweighs the packs, of any repository here (onePacking). */
let packings: Promise<unknown> = Promise.resolve();
/** Done once every packing asked for before it is (LibgitRepository.packSoon, 1088). */
function onePacking(run: () => Promise<void>): Promise<void> {
  const mine = packings.then(run);
  packings = mine.catch(() => undefined);
  return mine;
}

/**
 * Objects in the order they are written one by one (unpack, 1125): files and folders, then commits, each after its
 * parents. Whatever reads the history meanwhile finds a commit here only with all it stands on.
 */
export function heldFirst(objects: ReadonlyMap<string, { type: string; data: Buffer }>): string[] {
  const parents = new Map<string, string[]>();
  const out: string[] = [];
  const tags: string[] = [];
  for (const [id, o] of objects) {
    if (o.type === 'commit') {
      const head = o.data.toString('latin1').split('\n\n', 1)[0]!;
      parents.set(id, [...head.matchAll(/^parent ([0-9a-f]+)$/gm)].map((m) => m[1]!));
    } else (o.type === 'tag' ? tags : out).push(id);
  }
  const done = new Set<string>();
  for (const id of parents.keys()) {
    // Not by calling itself: a history is longer than the stack is deep.
    const waiting = [id];
    while (waiting.length) {
      const at = waiting.at(-1)!;
      const before = done.has(at) ? [] : parents.get(at)!.filter((p) => parents.has(p) && !done.has(p));
      if (before.length) {
        waiting.push(...before);
        continue;
      }
      waiting.pop();
      if (!done.has(at)) out.push(at);
      done.add(at);
    }
  }
  return [...out, ...tags];
}

export class LibgitRepository implements Repository {
  private opened: EsRepository | null = null;
  /** The object database of the repository opened, asked for once (odbOf). */
  private kept: { repo: EsRepository; odb: EsOdb } | null = null;
  /** Whether its settings were seen to say files are as they are stored (worktreeRepo). */
  private asStored = false;
  /** Who commits are by where not said: the environment's (GIT_AUTHOR_NAME and the like), or setAuthor's. */
  private who: Record<'AUTHOR' | 'COMMITTER', { name: string; email: string } | null>;
  private merging: LibgitRepository | null = null;

  constructor(
    private readonly lg: Libgit,
    readonly dir: string,
    private readonly env: Record<string, string> = {},
    /** The git program, where this computer has it: what libgit2 is not asked here is asked of it. */
    readonly program: GitProgram | null = null,
  ) {
    const named = (role: string) => (env[`GIT_${role}_NAME`] && env[`GIT_${role}_EMAIL`] ? { name: env[`GIT_${role}_NAME`]!, email: env[`GIT_${role}_EMAIL`]! } : null);
    this.who = { AUTHOR: named('AUTHOR'), COMMITTER: named('COMMITTER') };
  }

  /**
   * How many calls a repository opened answers before it is opened again (0446). Each es-git wrapper made from it (a
   * tree, an index, a reference, a walk…) leaves napi-rs a link in a chain that is run, one stack frame a link, only
   * when the repository is collected: some 150,000 overflowed a thread's stack, and the host died (signal 4). Opened
   * again, the old one goes with a chain this short. A call may make a few wrappers; tests lower it.
   */
  static reopenAfter = 5_000;

  /** The repository, opened once it is one, and again after `reopenAfter` calls of it. */
  private async repo(): Promise<EsRepository> {
    if (this.opened) {
      const n = (callsOf.get(this.opened) ?? 0) + 1;
      if (n > LibgitRepository.reopenAfter) this.dropOpened();
      else callsOf.set(this.opened, n);
    }
    if (!this.opened) this.opened = await this.lg.openRepository(this.dir);
    return this.opened;
  }

  /**
   * The repository opened let go of, to be opened again when next asked for, and garbage collected soon (0864): what
   * libgit2 keeps for it (its walks, its object cache, its files) is freed only when it is collected.
   */
  private dropOpened(): void {
    if (!this.opened) return;
    this.opened = null;
    this.kept = null;
    collectSoon();
  }

  /**
   * A repository's object database, asked of es-git once for the repository opened (0421): each `odb()` keeps about 24
   * bytes that are never freed, and the host reads objects all day.
   */
  private odbOf(repo: EsRepository): EsOdb {
    if (this.kept?.repo !== repo) this.kept = { repo, odb: repo.odb() };
    return this.kept.odb;
  }

  private async odb(): Promise<EsOdb> {
    return this.odbOf(await this.repo());
  }

  /** The git program, for what is not asked of libgit2 here. */
  private other(what: string): GitProgram {
    if (!this.program) throw new NotHere(what);
    return this.program;
  }

  // —— Where it is, and making one ——

  async gitDir(): Promise<string> {
    return (await this.repo()).path().replace(/\/$/, '');
  }

  async isRepo(): Promise<boolean> {
    try {
      await this.repo();
      return true;
    } catch {
      return false;
    }
  }

  async isRepoTop(): Promise<boolean> {
    const top = await this.topLevel();
    if (!top) return false;
    const real = async (p: string) => realpath(p).catch(() => resolvePath(p));
    return (await real(top)) === (await real(this.dir));
  }

  async topLevel(): Promise<string | null> {
    try {
      return (await this.repo()).workdir()?.replace(/\/$/, '') ?? null;
    } catch {
      return null;
    }
  }

  async init(branch?: string, o: { bare?: boolean } = {}): Promise<void> {
    // As `git init`: the branch named, else as the settings say (init.defaultBranch), else git's; again over one
    // already here, nothing lost. libgit2 sets what git sets (whether file modes hold here, names' case). Bare: no
    // working tree, the folder itself the repository (the sealed repository, 0868).
    this.opened = await this.lg.initRepository(this.dir, { ...(branch ? { initialHead: branch } : {}), ...(o.bare ? { bare: true } : {}) });
    this.asStored = false;
  }

  setAuthor(who: { name: string; email: string }): void {
    this.who = { AUTHOR: who, COMMITTER: who };
    this.program?.setAuthor(who);
  }

  async forMerging(): Promise<Repository> {
    // Objects, refs and history do not depend on settings or attributes; a merge asks nothing of the git program, so the
    // repository for merging has none beside it.
    let repo = this.merging;
    if (!repo) {
      repo = new LibgitRepository(this.lg, this.dir, this.env, null);
      repo.opened = this.opened;
      repo.asStored = this.asStored;
      repo.who = { ...this.who };
      this.merging = repo;
    }
    return repo;
  }

  close(): void {
    this.program?.close();
    this.merging?.close();
    this.merging = null;
    this.dropOpened();
  }

  /** Whether the bounds on building a pack are in the repository's settings (boundPacks), as asked once. */
  private packsBounded = false;

  /**
   * What building a pack may hold in memory, bounded (0401), in the repository's own settings where nothing says
   * otherwise (the computer's, the person's or the repository's): libgit2 looks for deltas with no limit on memory
   * (`pack.windowMemory`, none by default) and among files of up to 512 MiB (read from `pack.deltaCacheSize`), so a
   * folder of photographs was compared image by image in memory; the git program beside it reads the same, and
   * `core.bigFileThreshold`. Once, before the first pack is built; a repository whose settings cannot be written is
   * left as it is.
   */
  private async boundPacks(): Promise<void> {
    if (this.packsBounded) return;
    this.packsBounded = true;
    for (const [key, value] of Object.entries(PACK_BOUNDS)) {
      try {
        if ((await this.setting(key)) === null) await this.changeSettings(key, (config) => config.setString(key, value));
      } catch {
        // Left as it is: packs are built as they were.
      }
    }
  }

  // —— Settings ——
  // As `git config` reads them (the computer's, the person's, the repository's own, and what they include) and
  // writes them (to the repository's own).

  /**
   * The settings read here: the repository's, with the person's and the computer's; where this is no repository (a
   * home folder, asked who the person is), the person's and the computer's alone, as `git config` reads them outside
   * one. Without this, libgit2 knew no name outside a repository, and a desktop app joining a host suggested none.
   */
  private async readConfig(): Promise<EsConfig> {
    try {
      return (await this.repo()).config();
    } catch {
      return this.lg.openDefaultConfig();
    }
  }

  async setting(key: string): Promise<string | null> {
    try {
      const e = (await this.readConfig()).findEntry(key);
      return e ? (e.value ?? '') : null;
    } catch {
      return null;
    }
  }

  async settings(key: string): Promise<string[]> {
    try {
      return [...(await this.readConfig()).multivar(key)].map((e) => e.value ?? '').filter(Boolean);
    } catch {
      return [];
    }
  }

  async settingsMatching(pattern: string): Promise<[string, string][]> {
    try {
      return [...(await this.readConfig()).entries(pattern)].map((e) => [e.name, e.value ?? '']);
    } catch {
      return [];
    }
  }

  async ownSettings(): Promise<[string, string][]> {
    try {
      const own = this.lg.openConfig(join(await this.gitDir(), 'config'));
      return [...own.entries()].map((e) => [e.name.toLowerCase(), (e.value ?? '').trim()]);
    } catch {
      return [];
    }
  }

  async setSetting(key: string, value: string): Promise<void> {
    await this.changeSettings(key, (config) => config.setString(key, value));
  }

  async addSetting(key: string, value: string): Promise<void> {
    // Every value that matches a pattern nothing matches replaced: none, and this one added.
    await this.changeSettings(key, (config) => config.setMultivar(key, NOTHING, value));
  }

  async unsetSetting(key: string, o: { all?: boolean; value?: string } = {}): Promise<void> {
    // As the program's: nothing said where there was nothing to take away, or (one alone) several were there.
    await this.changeSettings(key, (config) => {
      // Read first: libgit2 reads a config another program changed again as it is read, and not as something is taken out
      // of it, where what that program added was not found, and stayed.
      config.findEntry(key);
      if (o.all || o.value !== undefined) config.removeMultivar(key, o.value ?? '.*');
      else config.remove(key);
    }).catch(() => undefined);
  }

  /**
   * A change that writes the repository's own settings, its config keeping its mode, as git keeps it: libgit2 writes the
   * file anew (a lock file renamed over it) with the default mode, which would open again to every user of the computer
   * a config closed to them for the workspace's secret it holds (0136, peers/config.ts closeConfig). Not on Windows,
   * which has no modes.
   */
  private async keepingConfigMode<T>(change: () => T | Promise<T>): Promise<T> {
    if (process.platform === 'win32') return change();
    const file = join(await this.gitDir(), 'config');
    // No mode only where there is no config (0832): one that could not be looked at refuses the change, never leaving the
    // config open to every user of the computer.
    const modeOf = () => stat(file).then((s) => s.mode & 0o777, (e) => absent(e, null));
    const before = await modeOf();
    try {
      return await change();
    } finally {
      const after = before === null ? null : await modeOf();
      if (before !== null && after !== null && after !== before) await chmod(file, before).catch(() => undefined);
    }
  }

  /**
   * A change that writes the repository's settings (one of them, or a remote's). One that finds them locked (another
   * process writing them at that moment) tried again a little later, for up to two seconds, as the program's (git.ts, run).
   */
  private async writingSettings(change: () => void | Promise<void>): Promise<void> {
    const until = Date.now() + SETTINGS_LOCK_WAIT_MS;
    await this.keepingConfigMode(async () => {
      for (;;) {
        try {
          await change();
          return;
        } catch (e) {
          if (Date.now() >= until || !lockedOut(e)) throw e;
          await new Promise((res) => setTimeout(res, 25 + Math.random() * 50));
        }
      }
    });
  }

  /**
   * A change to the repository's settings. After one to git's own (`core.…`) the repository is opened again: libgit2 keeps
   * what those said as it first read them.
   */
  private async changeSettings(key: string, change: (config: EsConfig) => void): Promise<void> {
    await this.writingSettings(async () => change((await this.repo()).config()));
    if (/^core\./i.test(key)) {
      this.dropOpened();
      this.asStored = false;
    }
  }

  async remotes(): Promise<string[]> {
    return (await this.repo()).remoteNames();
  }

  async addRemote(name: string, url: string): Promise<void> {
    const repo = await this.repo();
    let tried = false;
    await this.writingSettings(() => {
      // Its address and what it fetches are two writes: one locked out of the second left the first.
      if (tried && repo.remoteNames().includes(name)) repo.deleteRemote(name);
      tried = true;
      repo.createRemote(name, url);
    });
  }

  async removeRemote(name: string): Promise<void> {
    // With its remote-tracking refs and its settings, as `git remote remove`; nothing said where there is none.
    const repo = await this.repo();
    await this.writingSettings(() => {
      try {
        repo.deleteRemote(name);
      } catch (e) {
        if (lockedOut(e)) throw e;
        // Else none.
      }
    });
  }

  // —— Refs ——

  async resolve(rev: string): Promise<string | null> {
    if (!rev || /[\n\r]/.test(rev)) return null;
    try {
      return (await this.repo()).revparseSingle(rev);
    } catch {
      return null;
    }
  }

  /** An object's type and content, by id; null where it is not here. */
  private async object(oid: string): Promise<{ type: string; data: Buffer } | null> {
    const got = (await this.odb()).find(oid);
    return got ? { type: TYPES[got.type] ?? got.type.toLowerCase(), data: asBuffer(got.data) } : null;
  }

  async commitAt(rev: string): Promise<string | null> {
    const id = ID.test(rev) ? rev : await this.resolve(rev);
    const type = id ? await this.typeOf(id) : null;
    if (type === 'commit') return id;
    // A tag: what it points to.
    return type === 'tag' ? this.resolve(`${id}^{commit}`) : null;
  }

  /** The tree a rev names: a tree's own, a commit's, a tag's; `rev:folder` too. */
  async treeAt(rev: string): Promise<string | null> {
    const id = ID.test(rev) ? rev : await this.resolve(rev);
    const got = id ? await this.object(id) : null;
    if (got?.type === 'tree') return id;
    if (got?.type === 'commit') return parseCommit(id!, got.data).tree;
    return got?.type === 'tag' ? this.resolve(`${id}^{tree}`) : null;
  }

  objectAt(rev: string, path: string): Promise<string | null> {
    return this.resolve(`${rev}:${path}`);
  }

  async commitsAt(revs: string[]): Promise<(string | null)[]> {
    const out: (string | null)[] = [];
    for (const r of revs) out.push(await this.commitAt(r));
    return out;
  }

  async branch(): Promise<string | null> {
    const head = (await this.repo()).findReference('HEAD');
    const target = head?.symbolicTarget() ?? null;
    return target?.startsWith('refs/heads/') ? target.slice('refs/heads/'.length) : null;
  }

  head(): Promise<string | null> {
    return this.resolve('HEAD');
  }

  async refs(...prefixes: string[]): Promise<Ref[]> {
    const all = (await this.repo()).listReferences();
    return all
      .filter((r): r is { name: string; target: string } => !!r.target && under(r.name, prefixes))
      .map((r) => ({ name: r.name, oid: r.target }))
      .sort((a, b) => byKey(Buffer.from(a.name), Buffer.from(b.name)));
  }

  /** The ref a name changes: HEAD's branch where HEAD is one (as update-ref takes HEAD), else the name. */
  private async refName(name: string): Promise<string> {
    if (name !== 'HEAD') return name;
    return (await this.repo()).findReference('HEAD')?.symbolicTarget() ?? 'HEAD';
  }

  async setRef(name: string, oid: string, o: { expect?: string | null; reason?: string; mayFail?: boolean } = {}): Promise<boolean> {
    try {
      const repo = await this.repo();
      const ref = await this.refName(name);
      const logMessage = o.reason ?? '';
      if (o.expect === undefined) repo.createReference(ref, oid, { force: true, logMessage });
      else if (o.expect === null) repo.createReference(ref, oid, { force: false, logMessage });
      else repo.createReference(ref, oid, { currentId: o.expect, logMessage });
      return true;
    } catch (e) {
      if (o.mayFail) return false;
      throw new Error(`Could not set ${name} to ${oid}: ${(e as Error).message}`, { cause: e });
    }
  }

  async deleteRef(name: string, o: { mayFail?: boolean } = {}): Promise<boolean> {
    try {
      const ref = (await this.repo()).findReference(await this.refName(name));
      ref?.delete();
      return true;
    } catch (e) {
      if (o.mayFail) return false;
      throw new Error(`Could not delete ${name}: ${(e as Error).message}`, { cause: e });
    }
  }

  async setRefs(updates: RefUpdate[], o: { mayFail?: boolean } = {}): Promise<boolean> {
    if (!updates.length) return true;
    const repo = await this.repo();
    const tx = repo.transaction();
    try {
      // A ref never names what is not here (0832): setRef's createReference asks this of libgit2; a transaction's
      // setTarget does not.
      const gone = await this.missing(updates.flatMap((u) => (u.oid ? [u.oid] : [])));
      if (gone.length) throw new Error(`${gone.join(', ')} not in this history`);
      const named = await Promise.all(updates.map(async (u) => ({ ...u, ref: await this.refName(u.name) })));
      for (const u of named) tx.lockRef(u.ref);
      // Each as expected, now that nothing else may change it.
      for (const u of named) {
        if (u.expect === undefined) continue;
        const now = repo.findReference(u.ref)?.target() ?? null;
        if (now !== u.expect) throw new Error(`${u.name} is ${now ?? 'not there'}, not ${u.expect ?? 'not there'}`);
      }
      for (const u of named) {
        if (u.oid) tx.setTarget(u.ref, u.oid, '');
        else if (repo.findReference(u.ref)) tx.remove(u.ref);
      }
      tx.commit();
      return true;
    } catch (e) {
      tx.abort();
      if (o.mayFail) return false;
      throw new Error(`Could not change ${updates.map((u) => u.name).join(', ')}: ${(e as Error).message}`, { cause: e });
    }
  }

  // —— Objects ——

  private async typeOf(oid: string): Promise<string | null> {
    try {
      const h = (await this.odb()).readHeader(oid);
      return TYPES[h.type] ?? h.type.toLowerCase();
    } catch {
      return null;
    }
  }

  async has(rev: string): Promise<boolean> {
    if (ID.test(rev)) return (await this.odb()).exists(rev);
    return (await this.resolve(rev)) !== null;
  }

  async missing(oids: string[]): Promise<string[]> {
    const odb = await this.odb();
    return oids.filter((o) => !odb.exists(o));
  }

  async fileAt(rev: string, path: string): Promise<Buffer | null> {
    const oid = await this.resolve(`${rev}:${path}`);
    if (!oid) return null;
    const got = await this.object(oid);
    return got?.type === 'blob' ? got.data : null;
  }

  async read(oid: string): Promise<Buffer> {
    const id = ID.test(oid) ? oid : await this.resolve(oid);
    const got = id ? await this.object(id) : null;
    if (!got) throw new Error(`git has no object ${oid}`);
    return got.data;
  }

  async readMany(names: string[]): Promise<Map<string, { type: string; data: Buffer } | null>> {
    const out = new Map<string, { type: string; data: Buffer } | null>();
    for (const n of new Set(names)) {
      const id = ID.test(n) ? n : await this.resolve(n);
      out.set(n, id ? await this.object(id) : null);
    }
    return out;
  }

  async typesOf(oids: string[]): Promise<Map<string, string | null>> {
    const out = new Map<string, string | null>();
    for (const o of new Set(oids)) {
      const id = ID.test(o) ? o : await this.resolve(o);
      out.set(o, id ? await this.typeOf(id) : null);
    }
    return out;
  }

  async commit(rev: string): Promise<Commit | null> {
    const oid = ID.test(rev) ? rev : await this.commitAt(rev);
    if (!oid) return null;
    const raw = await this.rawCommit(oid);
    return raw ? parseCommit(oid, raw) : null;
  }

  async rawCommit(oid: string): Promise<Buffer | null> {
    const id = ID.test(oid) ? oid : await this.commitAt(oid);
    const got = id ? await this.object(id) : null;
    return got?.type === 'commit' ? got.data : null;
  }

  async commits(revs: string[]): Promise<Commit[]> {
    const out: Commit[] = [];
    for (const r of revs) {
      const c = await this.commit(r);
      if (c) out.push(c);
    }
    return out;
  }

  /** A tree's entries, as stored. */
  private async tree(oid: string): Promise<Raw[]> {
    const got = await this.object(oid);
    if (got?.type !== 'tree') throw new Error(`git has no tree ${oid}`);
    // Read as what a pack brings is (objectCheck.ts): one reading of git's trees.
    const entries = readTree(got.data);
    if (typeof entries === 'string') throw new Error(`${entries} (${oid})`);
    return entries;
  }

  async list(rev: string, o: { recursive?: boolean; paths?: string[]; sizes?: boolean; mayFail?: boolean } = {}): Promise<TreeEntry[]> {
    if (o.paths && !o.paths.length) return [];
    const top = await this.treeAt(rev);
    if (!top) {
      if (o.mayFail) return [];
      throw new Error(`git has no tree at ${rev}`);
    }
    const out: TreeEntry[] = [];
    const entry = (e: Raw, path: string): TreeEntry => ({ mode: sixDigits(e.mode), type: typeOf(e.mode), oid: e.oid, path });
    // Everything under a tree: its files (and, not recursive, its folders too).
    const all = async (oid: string, prefix: string, deep: boolean) => {
      for (const e of await this.tree(oid)) {
        const path = prefix + e.name;
        if (isTree(e.mode) && deep) await all(e.oid, `${path}/`, deep);
        else out.push(entry(e, path));
      }
    };
    if (!o.paths) await all(top, '', !!o.recursive);
    else {
      for (const asked of new Set(o.paths)) {
        const inside = asked.endsWith('/');
        const parts = asked.split('/').filter(Boolean);
        let at = top;
        let found: Raw | null = null;
        for (const [i, name] of parts.entries()) {
          const e = (await this.tree(at)).find((x) => x.name === name) ?? null;
          if (!e || (i < parts.length - 1 && !isTree(e.mode))) {
            found = null;
            break;
          }
          found = e;
          at = e.oid;
        }
        if (!found) continue;
        const path = parts.join('/');
        if (isTree(found.mode) && (o.recursive || inside)) await all(found.oid, `${path}/`, !!o.recursive);
        else out.push(entry(found, path));
      }
      // As git lists them: once each, in the tree's order.
      const seen = new Map(out.map((e) => [e.path, e]));
      out.length = 0;
      out.push(...[...seen.values()].sort((a, b) => byKey(sortKey(a.path, a.mode), sortKey(b.path, b.mode))));
    }
    if (o.sizes) {
      const odb = await this.odb();
      // A version not on this device has no size here: its device's list says it (letGo.ts, 0756).
      for (const e of out) if (e.type === 'blob' && odb.exists(e.oid)) e.size = odb.readHeader(e.oid).size;
    }
    return out;
  }

  async writeBlob(bytes: Buffer | string): Promise<string> {
    return (await this.odb()).write('Blob', Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes, 'utf8'));
  }

  async writeObject(type: 'blob' | 'tree' | 'commit' | 'tag', data: Buffer): Promise<string> {
    const kinds = { blob: 'Blob', tree: 'Tree', commit: 'Commit', tag: 'Tag' } as const;
    return (await this.odb()).write(kinds[type], data);
  }

  async writeBlobs(contents: (Buffer | string)[]): Promise<string[]> {
    const out: string[] = [];
    for (const c of contents) out.push(await this.writeBlob(c));
    return out;
  }

  async hashFiles(paths: string[]): Promise<(string | null)[]> {
    return paths.map((p) => {
      try {
        return this.lg.hashFileOid('Blob', isAbsolute(p) ? p : join(this.dir, p));
      } catch {
        return null;
      }
    });
  }

  async writeTree(from: string | null, edits: Map<string, Entry | null>): Promise<string> {
    if (from && !edits.size) return from;
    const base = from ? await this.treeAt(from) : null;
    if (from && !base) throw new Error(`git has no tree at ${from}`);
    // The trees edits reach, read as they are reached and changed in memory; as an index takes them, every path
    // taken out first and then every one set, so a file may become a folder or one a file.
    interface Folder { entries: Map<string, Raw>; folders: Map<string, Folder> }
    const read = async (oid: string | null): Promise<Folder> => ({ entries: new Map((oid ? await this.tree(oid) : []).map((e) => [entryKey(e), e])), folders: new Map() });
    const root = await read(base);
    /** The folder at these names, read or made (`make`), or null where there is none (nothing to take out). */
    const folderAt = async (names: string[], make: boolean): Promise<Folder | null> => {
      let at = root;
      for (const name of names) {
        let next = at.folders.get(name);
        if (!next) {
          const e = at.entries.get(name);
          if (e && isTree(e.mode)) next = await read(e.oid);
          else if (make) next = await read(null);
          else return null;
          at.folders.set(name, next);
          at.entries.set(name, { mode: '40000', name, oid: '' });
        }
        at = next;
      }
      return at;
    };
    const parts = [...edits].map(([path, e]) => [checkPath(path), e] as const);
    for (const [names, e] of parts) {
      if (e) continue;
      const folder = await folderAt(names.slice(0, -1), false);
      folder?.entries.delete(names.at(-1)!);
      folder?.folders.delete(names.at(-1)!);
    }
    for (const [names, e] of parts) {
      if (!e) continue;
      const folder = (await folderAt(names.slice(0, -1), true))!;
      const name = names.at(-1)!;
      folder.entries.set(name, { mode: e.mode, name, oid: e.oid });
      folder.folders.delete(name);
    }
    const odb = await this.odb();
    // Written from the bottom: a folder left empty is no longer there.
    const write = (folder: Folder): string | null => {
      for (const [name, sub] of folder.folders) {
        const oid = write(sub);
        if (oid) folder.entries.set(name, { mode: '40000', name, oid });
        else folder.entries.delete(name);
      }
      return folder.entries.size ? odb.write('Tree', serializeTree([...folder.entries.values()])) : null;
    };
    return write(root) ?? (await this.emptyTree());
  }

  async emptyTree(): Promise<string> {
    return (await this.odb()).write('Tree', Buffer.alloc(0));
  }

  /** Who a commit is by where not said: as the git program would take it (its environment, else the settings). */
  private async identity(role: 'AUTHOR' | 'COMMITTER'): Promise<Signature> {
    let who = this.who[role];
    if (!who) {
      const config = (await this.repo()).config();
      const name = config.findString('user.name');
      const email = config.findString('user.email');
      if (name === null || email === null) throw new Error('git does not know who commits here (user.name and user.email)');
      who = { name, email };
    }
    const date = rawDate(this.env[`GIT_${role}_DATE`] ?? process.env[`GIT_${role}_DATE`]);
    const now = new Date();
    return { ...who, time: date?.time ?? Math.floor(now.getTime() / 1000), zone: date?.zone ?? localZone(now) };
  }

  async writeCommit(o: { tree: string; parents: string[]; message: string; author?: Signature; committer?: Signature; sign?: (raw: Buffer) => Buffer | Promise<Buffer> }): Promise<string> {
    const author = o.author ?? (await this.identity('AUTHOR'));
    const committer = o.committer ?? (await this.identity('COMMITTER'));
    const head = [`tree ${o.tree}`, ...o.parents.map((p) => `parent ${p}`), `author ${signatureLine(author)}`, `committer ${signatureLine(committer)}`];
    const raw = Buffer.from(`${head.join('\n')}\n\n${o.message}`, 'utf8');
    return this.writeRawCommit(o.sign ? await o.sign(raw) : raw);
  }

  async writeRawCommit(raw: Buffer): Promise<string> {
    return (await this.odb()).write('Commit', raw);
  }

  commitFiles(o: CommitFiles): Promise<{ commit: string; tree: string } | null> {
    return commitFiles(this, (paths, s) => this.stagedFiles(paths, s), o);
  }

  async zip(tree: string, prefix: string): Promise<Buffer> {
    // As `git archive --format=zip --prefix=<prefix>/`: each file under the prefix, with its mode (a script runs, a
    // link is a link), deflated; a submodule's entry left out, as git archive leaves it.
    const files: Zippable = {};
    const when = new Date();
    for (const e of await this.list(tree, { recursive: true })) {
      if (e.type !== 'blob') continue;
      const mode = Number.parseInt(e.mode, 8);
      files[`${prefix}/${e.path}`] = [new Uint8Array(await this.read(e.oid)), { os: 3, attrs: (mode << 16) >>> 0, mtime: when }];
    }
    return Buffer.from(zipSync(files, { level: 6 }));
  }

  async size(): Promise<number | null> {
    // As `git count-objects -v` counts: loose objects by the disk they take, packs and their indexes by their size,
    // each in whole KiB.
    try {
      const objects = join(await this.gitDir(), 'objects');
      let loose = 0;
      for (const id of looseIds(objects)) {
        const s = statSync(join(objects, id.slice(0, 2), id.slice(2)));
        loose += s.blocks ? s.blocks * 512 : s.size;
      }
      let packs = 0;
      for (const p of packsIn(objects)) packs += p.size + statSync(join(objects, 'pack', `${p.name}.idx`)).size;
      return (Math.floor(loose / 1024) + Math.floor(packs / 1024)) * 1024;
      // eslint-disable-next-line kuraa/read-not-absent -- only shown
    } catch {
      return null;
    }
  }

  // —— History ——

  async isAncestor(a: string, b: string): Promise<boolean> {
    const [ca, cb] = [await this.commitAt(a), await this.commitAt(b)];
    if (!ca || !cb) return false;
    if (ca === cb) return true;
    return (await this.repo()).graphDescendantOf(cb, ca);
  }

  async mergeBases(first: string, others: string[]): Promise<string[]> {
    try {
      const ids = await this.commitsAt([first, ...others]);
      if (ids.some((i) => !i)) return [];
      return (await this.repo()).getMergeBasesMany(ids as string[]).sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
    } catch {
      return [];
    }
  }

  async mergeBase(a: string, b: string): Promise<string | null> {
    try {
      const [ca, cb] = await this.commitsAt([a, b]);
      return ca && cb ? (await this.repo()).getMergeBase(ca, cb) : null;
    } catch {
      return null;
    }
  }

  /** Commits walked from and not, newest first (by commit time, as git log), each read; null where a start is not here. */
  private async walkCommits(o: LogOptions, each: (c: Commit) => boolean | void): Promise<void> {
    const repo = await this.repo();
    const walk = repo.revwalk();
    walk.setSorting(2); // by time
    let any = false;
    for (const f of o.from) {
      const c = await this.commitAt(f);
      if (c) {
        walk.push(c);
        any = true;
      }
    }
    if (!any) return;
    for (const n of o.not ?? []) {
      const c = await this.commitAt(n);
      if (c) walk.hide(c);
    }
    const since = o.since ? Math.floor(o.since.getTime() / 1000) : null;
    for (let oid = walk.next(); oid; oid = walk.next()) {
      const c = await this.commit(oid);
      if (!c) continue;
      if (o.merges === 'only' && c.parents.length < 2) continue;
      if (o.merges === 'none' && c.parents.length > 1) continue;
      if (since !== null && c.committer.time < since) continue;
      if (each(c) === false) return;
    }
  }

  /** Whether a log is libgit2's plain walk: not limited to paths, nor by what changed. */
  private plain(o: LogOptions): boolean {
    return !o.paths?.length && !o.deleted && !o.added;
  }

  async log(o: LogOptions): Promise<Commit[]> {
    const out: Commit[] = [];
    if (o.max === 0) return out;
    await this.anyWalk(o, (c) => {
      out.push(c);
      return o.max === undefined || out.length < o.max;
    });
    return out;
  }

  /** A log's commits, each given in turn until `each` says stop: libgit2's walk, or one limited to paths as git's is. */
  private async anyWalk(o: LogOptions, each: (c: Commit) => boolean | void): Promise<void> {
    const grep = o.grep !== undefined ? messageMatcher(o.grep) : null;
    if (grep === false) return;
    const wanted = (c: Commit) => !grep || grep(c.message);
    if (this.plain(o)) return this.walkCommits(o, (c) => (wanted(c) ? each(c) : true));
    if (!o.paths?.length) throw new NotHere('A log of what was added or deleted anywhere');
    await this.pathWalk(o, o.paths.map((p) => p.replace(/\/+$/, '')), (c) => (wanted(c) ? each(c) : true));
  }

  /**
   * Commits that changed these paths, newest first, as `git log -- <paths>` finds them with its default history
   * simplification: walked by commit time; a commit the same at the paths as one of its parents (the first such)
   * walked through to that parent alone and not said; one that differs from all said (a first commit, where it
   * has any of them), and all its parents walked. `deleted`, `added`: only a path's taking away (or adding) counts
   * as a difference, as `--diff-filter=D` (A). Commits reachable from `not` are left out, as git leaves them; one the
   * same as such a parent is not said either, its other parents walked.
   */
  private async pathWalk(o: LogOptions, paths: string[], each: (c: Commit) => boolean | void, onPath?: (c: Commit, parent: string | null) => Promise<string[] | null>): Promise<void> {
    const hidden = new Set<string>();
    if (o.not?.length) {
      const w = (await this.repo()).revwalk();
      let any = false;
      for (const n of o.not) {
        const c = await this.commitAt(n);
        if (c) {
          w.push(c);
          any = true;
        }
      }
      if (any) for (let id = w.next(); id; id = w.next()) hidden.add(id);
    }
    const since = o.since ? Math.floor(o.since.getTime() / 1000) : null;
    // What each commit has at the paths: the object at each, '' where none.
    const at = async (commit: string, ps: string[]) => Promise.all(ps.map(async (p) => (await this.objectAt(commit, p)) ?? ''));
    const differs = (mine: string[], theirs: string[]) => mine.some((m, i) => {
      const t = theirs[i]!;
      if (o.deleted) return !m && !!t;
      if (o.added) return !!m && !t;
      return m !== t;
    });
    // Newest first, by commit time; of two at one time, the one queued first.
    const queue: Commit[] = [];
    const queued = new Set<string>();
    const add = async (id: string) => {
      if (queued.has(id) || hidden.has(id)) return;
      queued.add(id);
      const c = await this.commit(id);
      if (!c) return;
      let i = queue.length;
      while (i > 0 && queue[i - 1]!.committer.time < c.committer.time) i--;
      queue.splice(i, 0, c);
    };
    for (const f of o.from) {
      const c = await this.commitAt(f);
      if (c) await add(c);
    }
    let current = paths;
    while (queue.length) {
      const c = queue.shift()!;
      const mine = await at(c.oid, current);
      // The same as a parent left out (`not`) too: not said, as git leaves it, but its other parents walked.
      let same: string | null = null;
      let sameAsAny = false;
      for (const p of c.parents) {
        if (differs(mine, await at(p, current))) continue;
        sameAsAny = true;
        if (!hidden.has(p)) {
          same = p;
          break;
        }
      }
      if (same) {
        await add(same);
        continue;
      }
      for (const p of c.parents) await add(p);
      const shown = c.parents.length ? !sameAsAny : differs(mine, current.map(() => ''));
      if (!shown) continue;
      if (o.merges === 'only' && c.parents.length < 2) continue;
      if (o.merges === 'none' && c.parents.length > 1) continue;
      if (since !== null && c.committer.time < since) continue;
      if (each(c) === false) return;
      // Followed across a rename, where the caller follows one (fileLog).
      if (onPath) current = (await onPath(c, c.parents[0] ?? null)) ?? current;
    }
  }

  async fileLog(rev: string, path: string, o: { max?: number } = {}): Promise<(Commit & { path: string })[]> {
    // As `git log --follow -- <path>`: the path's history, and where a commit brought the file in under this name
    // from another (a rename, by likeness), on under that name.
    const out: (Commit & { path: string })[] = [];
    if (o.max === 0) return out;
    let name = path.replace(/\/+$/, '');
    await this.pathWalk({ from: [rev] }, [name], (c) => {
      out.push({ ...c, path: name });
      return o.max === undefined || out.length < o.max;
    }, async (c, parent) => {
      if (!parent || c.parents.length > 1 || (await this.objectAt(parent, name))) return null;
      const renamed = (await this.changes(parent, c.oid, { renames: true })).find((x) => x.path === name && x.from);
      if (!renamed?.from) return null;
      name = renamed.from;
      return [name];
    });
    return out;
  }

  async walk(from: string[], not: string[] = []): Promise<{ oid: string; parents: string[] }[]> {
    const repo = await this.repo();
    const w = repo.revwalk();
    w.setSorting(1 | 4); // topological, oldest first
    let any = false;
    for (const f of from) {
      const c = await this.commitAt(f);
      if (c) {
        w.push(c);
        any = true;
      }
    }
    if (!any) return [];
    for (const n of not) {
      const c = await this.commitAt(n);
      if (c) w.hide(c);
    }
    const out: { oid: string; parents: string[] }[] = [];
    for (let oid = w.next(); oid; oid = w.next()) out.push({ oid, parents: (await this.commit(oid))?.parents ?? [] });
    return out;
  }

  async count(o: LogOptions): Promise<number> {
    let n = 0;
    if (o.max === 0) return 0;
    await this.anyWalk(o, () => {
      n++;
      return o.max === undefined || n < o.max;
    });
    return n;
  }

  async roots(): Promise<string[]> {
    const out: string[] = [];
    await this.walkCommits({ from: ['HEAD'] }, (c) => {
      if (!c.parents.length) out.push(c.oid);
    });
    return out;
  }

  async changes(from: string | null, to: string, o: { renames?: boolean } = {}): Promise<Change[]> {
    if (from === to) return [];
    const a = from ? await this.treeAt(from) : null;
    const b = await this.treeAt(to);
    if ((from && !a) || !b) throw new Error(`git has no tree at ${!b ? to : from}`);
    const out = await this.treeChanges(a, b);
    return o.renames ? this.withRenames(a, b, out) : out;
  }

  /**
   * What differs between two trees, file by file, in the trees' order (as diff-tree -r says it): libgit2's diff of
   * them, in its own code (0834: es-git's `diffTreeEntries`, Kuraa's addition), which reads only trees, makes no
   * object of es-git's, and gives each side's mode as its tree stores it.
   */
  private async treeChanges(a: string | null, b: string): Promise<Change[]> {
    const repo = await this.repo();
    const side = (s: { mode: string; id: string } | null | undefined) => (s ? { mode: s.mode, oid: s.id } : null);
    return repo.diffTreeEntries(a, b).map((e) => ({ path: e.path, old: side(e.old), new: side(e.new) }));
  }

  /**
   * Changes with the files taken away and those added that are one file renamed made one change each (`from`, as
   * `diff-tree -M` says it): paired by libgit2's likeness (half the same or more, as git's default), its own measure
   * of it, not git's; the entries each side has, as they are. Likeness reads both versions: where one is not on this
   * device, the commit's renames are by the same content only, rather than a version fetched (or a list that fails)
   * to say what a list of changes says (0756).
   */
  private async withRenames(a: string | null, b: string, changes: Change[]): Promise<Change[]> {
    const gone = new Map(changes.filter((c) => c.old && !c.new).map((c) => [c.path, c]));
    const come = new Map(changes.filter((c) => !c.old && c.new).map((c) => [c.path, c]));
    if (!gone.size || !come.size) return changes;
    const repo = await this.repo();
    const odb = await this.odb();
    const here = [...gone.values()].every((c) => odb.exists(c.old!.oid)) && [...come.values()].every((c) => odb.exists(c.new!.oid));
    const diff = repo.diffTreeToTree(a ? repo.getTree(a) : null, repo.getTree(b));
    diff.findSimilar({ renames: true, ...(here ? {} : { exactMatchOnly: true }) });
    const pairs = new Map<string, string>();
    for (const d of diff.deltas()) {
      if (d.status() !== 'Renamed') continue;
      const [was, now] = [d.oldFile().path(), d.newFile().path()];
      if (was && now && gone.has(was) && come.has(now)) pairs.set(was, now);
    }
    if (!pairs.size) return changes;
    const into = new Map([...pairs].map(([was, now]) => [now, was]));
    const out: Change[] = [];
    for (const c of changes) {
      if (pairs.has(c.path) && gone.get(c.path) === c) continue;
      const was = into.get(c.path);
      out.push(was && come.get(c.path) === c ? { path: c.path, from: was, old: gone.get(was)!.old, new: c.new } : c);
    }
    return out;
  }

  async changesOf(commits: string[], o: { renames?: boolean } = {}): Promise<Map<string, Change[]>> {
    const out = new Map<string, Change[]>();
    for (const id of new Set(commits)) {
      if (!ID.test(id)) continue;
      const c = await this.commit(id);
      if (!c) {
        out.set(id, []);
        continue;
      }
      // A merge's changes are not said (diff-tree without -m); a first commit's are all of it.
      if (c.parents.length > 1) out.set(id, []);
      else if (!c.parents.length) out.set(id, await this.changes(null, c.tree, o));
      else {
        const parent = await this.treeAt(c.parents[0]!);
        out.set(id, parent ? await this.changes(parent, c.tree, o) : []);
      }
    }
    return out;
  }

  // —— Working tree and index ——
  // As the git program's are, with its settings as the host runs it (git.ts): files as they are stored, whatever
  // line endings anyone's settings ask for (asStored), a repository inside the workspace never looked into or
  // staged (0136), each path by its name alone.

  /**
   * The repository, with its own settings saying files are as they are stored (`core.autocrlf` false, `core.eol`
   * lf), where what it reads would otherwise say not: the git program is told so on each command (git.ts,
   * AS_STORED); libgit2 takes only what the settings say. In the repository's own settings, so a person's own git
   * takes the files as the host does too. Once, as the repository is first asked about its working tree.
   */
  private async worktreeRepo(): Promise<EsRepository> {
    const repo = await this.repo();
    if (this.asStored) return repo;
    const config = repo.config();
    const crlf = config.findString('core.autocrlf');
    const eol = config.findString('core.eol');
    const setCrlf = crlf !== null && crlf.toLowerCase() !== 'false';
    // Not said: the platform's own, which is crlf on Windows.
    const setEol = eol === null ? process.platform === 'win32' : eol.toLowerCase() !== 'lf';
    const changed = setCrlf || setEol;
    if (changed) {
      await this.keepingConfigMode(() => {
        if (setCrlf) config.setString('core.autocrlf', 'false');
        if (setEol) config.setString('core.eol', 'lf');
      });
    }
    this.asStored = true;
    if (!changed) return repo;
    // Opened again: libgit2 keeps what the settings said, as it first read them.
    this.opened = await this.lg.openRepository(this.dir);
    return this.opened;
  }

  /** The repository's index as it is on disk now (the git program, or another process, may have written it). */
  private async index(): Promise<{ repo: EsRepository; index: EsIndex }> {
    const repo = await this.worktreeRepo();
    const index = repo.index();
    index.read(true);
    return { repo, index };
  }

  /**
   * What libgit2 does to the index or working tree, where a lock is held (another program using git here, or
   * one that stopped midway) said as git says it, naming the lock: the host tells that apart from other
   * failures by it (saving.ts), whichever git it asks.
   */
  private locked<T>(act: () => T): T {
    try {
      return act();
    } catch (e) {
      const said = (e as Error).message ?? String(e);
      if (!/\bis locked\b|\.lock\b/i.test(said)) throw e;
      const file = /\.lock\b/.test(said) ? (/'([^']+\.lock)'/.exec(said)?.[1] ?? 'index.lock') : join(this.opened?.path() ?? '.git', 'index.lock');
      throw new Error(`Unable to create '${file}': File exists. Another git process seems to be running in this repository (${said})`, { cause: e });
    }
  }

  async files(o: { tracked?: boolean; others?: boolean; paths?: string[]; pattern?: string } = {}): Promise<string[]> {
    if (o.paths && !o.paths.length) return [];
    const wanted = o.paths ? within(o.paths) : o.pattern ? matching(o.pattern) : () => true;
    const { repo, index } = await this.index();
    const out: string[] = [];
    // As ls-files says them: untracked first, then the index's, each once.
    if (o.others) {
      // libgit2 finds what is untracked only by comparing every tracked file too: cheap where the index's record of
      // each file's time and size is current, a read of every file where it is not (a workspace copied, restored, or
      // synced by a cloud service), on each listing, as long as nothing brings it up to date. So brought up to date
      // here, as `git status` does (0323: a write in a copied workspace of 5,000 files 0.37 s, else 0.05 s); not where
      // the index is locked (another git writing it), listed all the same.
      let statuses;
      try {
        statuses = statusList(repo, { ...UNTRACKED, ...limitedTo(o.paths), updateIndex: true });
      } catch {
        statuses = statusList(repo, { ...UNTRACKED, ...limitedTo(o.paths) });
      }
      for (const { path, status } of statuses) if (status.wtNew && wanted(path)) out.push(path);
    }
    if (o.tracked !== false) {
      const seen = new Set<string>();
      for (const e of index.entries()) {
        const path = entryPath(e);
        if (!seen.has(path) && wanted(path)) out.push(path);
        seen.add(path);
      }
    }
    return out;
  }

  async status(o: { quiet?: boolean; paths?: string[] } = {}): Promise<Status[]> {
    if (o.paths && !o.paths.length) return [];
    const repo = await this.worktreeRepo();
    // As `git status` does, the index's record of each file's time and size brought up to date where it could
    // be (not when quiet: no lock taken, as --no-optional-locks).
    const listed = statusList(repo, { ...UNTRACKED, ...limitedTo(o.paths), updateIndex: !o.quiet });
    const wanted = o.paths ? within(o.paths) : () => true;
    return listed.filter(({ path }) => wanted(path)).map(({ path, status }) => ({ code: porcelain(status), path }));
  }

  async ignoredOf(paths: string[]): Promise<string[]> {
    if (!paths.length) return [];
    const repo = await this.worktreeRepo();
    return paths.filter((p) => repo.isPathIgnored(p));
  }

  async stage(paths: string[]): Promise<void> {
    if (!paths.length) return;
    const { repo, index } = await this.index();
    this.stageInto(repo, index, paths);
    this.locked(() => index.write());
  }

  /**
   * The files at these paths staged (commit-files.ts, Stager): into the repository's index (`own`), written, or into
   * one in memory read from `base`, in a repository opened for it alone (the repository's own is not touched), a file
   * named taken there though ignored. Each as the index has it then, hashed once.
   */
  private async stagedFiles(paths: string[], o: { own: boolean; base: string | null }): Promise<Map<string, Entry>> {
    let repo: EsRepository;
    let index: EsIndex;
    if (o.own) {
      ({ repo, index } = await this.index());
      this.stageInto(repo, index, paths);
      this.locked(() => index.write());
    } else {
      await this.worktreeRepo();
      repo = await this.lg.openRepository(this.dir);
      // Let go of as this call ends: collected soon, as one let go of is (0864, 1000 B10), not left with what libgit2
      // keeps for it (its pack indexes mapped) until a collection comes of itself.
      collectSoon();
      index = this.lg.Index.inMemory();
      if (o.base) index.readTree(repo.getTree(o.base));
      repo.setIndex(index);
      this.stageInto(repo, index, paths, { ignored: true });
    }
    const all = paths.map(workspacePath);
    const out = new Map<string, Entry>();
    const take = (e: IndexEntry | null) => {
      if (e && stageOf(e) === 0) out.set(entryPath(e), { mode: e.mode.toString(8).padStart(6, '0'), oid: e.id });
    };
    // A file by its path; a folder's by looking at each entry (only where one is a folder here).
    const folders = all.filter((p) => !p || isFolder(join(this.dir, p)));
    for (const p of all) {
      if (folders.includes(p)) continue;
      const e = index.getByPath(p);
      if (e && entryPath(e) === p) take(e);
    }
    if (folders.length) {
      const under = within(folders);
      for (const e of index.entries()) if (under(entryPath(e))) take(e);
    }
    return out;
  }

  /**
   * These paths into an index as `git add -A` takes them, each by its name alone (git.ts, stage): those gone
   * taken out first (after a rename in case alone, on a file system that ignores case, the new name's entries
   * would go with the old one's), then those here added, a folder's files under it, its files gone taken out.
   * A repository inside the workspace is left out (0136), and what is ignored. And a link (0037), never committed: one
   * the history has stays as it has it there, one new is not taken (0613 M3: every other device refuses a commit that
   * has one, as the outside sweep and the spaces leave them out); one gone is taken out, as any file gone is.
   */
  private stageInto(repo: EsRepository, index: EsIndex, paths: string[], o: { ignored?: boolean } = {}): void {
    const all = paths.map(workspacePath);
    const listed = new Map<string, Folder | null>();
    const present = all.filter((p) => !p || existsExactly(resolvePath(this.dir, p), listed));
    const here = new Set(present);
    const gone = all.filter((p) => !here.has(p));
    if (gone.length) removeNamed(index, gone);
    if (!present.length) return;
    const nested = nestedRepos(this.dir, present.map((p) => p || '.'));
    const inNested = within(nested);
    const mine = present.filter((p) => !nested.includes(p));
    if (!mine.length) return;
    // A file named, read by itself, as `add -A` takes it: one already tracked, or one not ignored. (Asked of addAll,
    // libgit2 walks the whole working tree to find it, and the index's every entry was looked at for what is gone
    // under it: 0.4 s a commit in a workspace of 5,000 files, 0323.) Where it was not tracked, a folder of its name
    // may have been, or a file where one of its folders is: taken out, as `add -A` does (looked for only where the
    // index holds one: libgit2 walked all its entries for each new file, 0.95 s of a first commit of 5,000, 0370).
    const folders: string[] = [];
    const holds = holding(index);
    for (const p of mine) {
      const st = p ? lstatSync(join(this.dir, p)) : null;
      if (st?.isSymbolicLink()) continue;
      if (st && !st.isDirectory()) {
        const tracked = index.getByPath(p);
        if (!tracked || entryPath(tracked) !== p) {
          for (let at = p.indexOf('/'); at > 0; at = p.indexOf('/', at + 1)) if (holds(p.slice(0, at), 'file')) removeExactly(index, p.slice(0, at));
          if (holds(p, 'folder')) removeUnder(index, p);
        }
        if (tracked || o.ignored || !repo.isPathIgnored(p)) index.addPath(p);
      } else folders.push(p);
    }
    if (!folders.length) return;
    // The whole workspace, or a folder whose name libgit2 reads as no path or a negation, matching on or not (asItself):
    // every path, as `*`, those under the folders kept by onMatch.
    const everything = folders.some((f) => f === '' || /^[#!]/.test(f));
    // A folder: under it, the files no longer there taken out; then each of its files, as its name alone (no
    // pattern), never into a repository inside, nor a folder as one. The whole workspace as `*` (any path, as a
    // pattern), not as no paths: git2-rs reads the pattern a path matched as it calls onMatch, and with none it reads
    // nothing there and the process falls over.
    const under = within(folders);
    removeFrom(index, (path) => under(path) && !inNested(path) && !existsExactly(join(this.dir, path), listed));
    index.addAll(everything ? ['*'] : folders, {
      disablePathspecMatch: !everything,
      onMatch: ({ path }) => (path.endsWith('/') || inNested(path) || !under(path) || isLink(join(this.dir, path)) ? 1 : 0),
    });
  }

  async unstage(paths: string[]): Promise<void> {
    if (!paths.length) return;
    const { index } = await this.index();
    if (removeFrom(index, within(paths.map(workspacePath)))) this.locked(() => index.write());
  }

  async indexTree(): Promise<string> {
    return (await this.index()).index.writeTree();
  }

  async checkoutFiles(rev: string, paths: string[]): Promise<void> {
    if (!paths.length) return;
    const commit = await this.commitAt(rev);
    if (!commit) return;
    const { repo } = await this.index();
    const target = repo.findObject(commit)!;
    // Each as it is there, over what is here, index too; one not there is left (git checkout refuses it).
    for (const path of paths.map(workspacePath)) {
      if (!path || !(await this.objectAt(commit, path))) continue;
      try {
        repo.checkoutTree(target, { force: true, path, disablePathspecMatch: true });
      } catch { /* as git: nothing done for it */ }
    }
  }

  /**
   * Every version a whole-tree checkout of `commit` will write, on this device before it starts, else refused with
   * nothing written. libgit2's checkout is not all or nothing: one that stops at a version it cannot read leaves the
   * files before it changed, under a HEAD and an index that are not, which would then be taken for edits and committed
   * (0756). Where a device lets past versions go, this is where they will be fetched first.
   */
  private async allToWrite(commit: string): Promise<void> {
    const tree = await this.treeAt(commit);
    if (!tree) return;
    const odb = await this.odb();
    for (const c of await this.changes(await this.treeAt('HEAD'), tree)) {
      if (c.new && !c.new.mode.startsWith('160') && !odb.exists(c.new.oid)) throw new Error(`git has no object ${c.new.oid} for ${c.path}: nothing checked out`);
    }
  }

  async checkoutBranch(branch: string, start: string): Promise<void> {
    const commit = await this.commitAt(start);
    if (!commit) throw new Error(`git has no commit at ${start}`);
    const { repo } = await this.index();
    // As `git checkout -B`: the files first (refused where they would overwrite a change here, or a file git ignores:
    // 0832), then the branch.
    await this.allToWrite(commit);
    this.locked(() => repo.checkoutTree(repo.findObject(commit)!, { safe: true, overwriteIgnored: false }));
    await this.setRef(`refs/heads/${branch}`, commit, { reason: `branch: Reset to ${start}` });
    repo.setHead(`refs/heads/${branch}`);
  }

  async fastForward(commit: string): Promise<{ ok: boolean; said: string }> {
    const target = await this.commitAt(commit);
    if (!target) return { ok: false, said: `merge: ${commit} - not something we can merge` };
    const head = await this.head();
    if (head && (head === target || (await this.isAncestor(target, head)))) return { ok: true, said: 'Already up to date.' };
    if (head && !(await this.isAncestor(head, target))) return { ok: false, said: 'fatal: Not possible to fast-forward, aborting.' };
    const { repo } = await this.index();
    try {
      // The files as the commit has them, refused (nothing changed) where that would overwrite a change here, or a file
      // git ignores (0832: git's own checkout writes over one; its caller puts it away first, integrate).
      await this.allToWrite(target);
      this.locked(() => repo.checkoutTree(repo.findObject(target)!, { safe: true, overwriteIgnored: false }));
    } catch (e) {
      return { ok: false, said: (e as Error).message };
    }
    const moved = await this.setRef('HEAD', target, { expect: head, reason: `merge ${commit}: Fast-forward`, mayFail: true });
    return moved ? { ok: true, said: '' } : { ok: false, said: `HEAD moved from ${head?.slice(0, 7) ?? 'nothing'} while it was fast-forwarded` };
  }

  async commitAll(message: string): Promise<void> {
    // What changed, as status says (its index of times and sizes spares reading each file), staged by name: the whole
    // workspace staged as `.` read every file of it and asked JavaScript of each (230 ms for 3,000, where git's add -A
    // took 36: 0266).
    const changed = [...new Set((await this.status()).map((s) => s.path))];
    const head = await this.head();
    await this.commitFiles({
      base: head, changes: changed.map((path) => ({ path })), message: cleanMessage(message), always: true,
      ref: 'HEAD', expect: head, reason: `commit${head ? '' : ' (initial)'}: ${message.split('\n')[0]}`,
    });
  }

  // —— Other computers: the git program's ——

  async writePack(want: string[], have: string[], file: string, o: { thin?: boolean; leave?: string[] } = {}): Promise<number> {
    await this.boundPacks();
    // Built without the objects `leave` (1000 S3: a sealed pack's binary files, sealed on their own), by insertion as
    // writePackLeaving's is: never thin, as libgit2's pack builder writes none, and Kuraa's thin one leaves nothing out.
    if (o.leave?.length) return (await this.packInserting(want, have, file, { leave: new Set(o.leave) })).bytes;
    const repo = await this.repo();
    // Thin where the receiver has commits (0073's spike): each file and tree changed sent as a delta of the version it
    // has, not whole again, as libgit2's pack builder cannot (Kuraa's addition, es-git's writeThinPack, with libgit2's
    // own delta encoder). Not where this device let go of a version a delta would be made from (0756: its builder reads
    // each), nor where asked for none.
    if (have.length && o.thin !== false) {
      try {
        return await repo.writeThinPack(want, have, file);
      } catch (e) {
        if (!/not found|no match/i.test((e as Error).message)) throw e;
      }
    }
    const walk = repo.revwalk();
    for (const w of want) walk.push(w);
    for (const h of have) walk.hide(h);
    const pb = repo.packBuilder();
    // What the walk reaches, each tree and file with its path (deltas looked for among files of like names); written
    // to the file in the pieces libgit2 makes it in.
    pb.insertWalk(walk);
    return pb.writeFile(file);
  }

  async writePackLeaving(want: string[], have: string[], file: string, o: { minBytes?: number; most?: number } = {}): Promise<PackLeaving> {
    await this.boundPacks();
    return this.packInserting(want, have, file, { ...o, pastGone: true });
  }

  /**
   * A pack of what the commits `want` hold that `have` do not, each object inserted (writePackLeaving, and writePack
   * where it leaves objects out): `leave`'s never; past versions not here (or of `minBytes`) left out and named where
   * `pastGone`, else one not here fails it.
   */
  private async packInserting(want: string[], have: string[], file: string, o: { minBytes?: number; most?: number; leave?: Set<string>; pastGone?: boolean }): Promise<PackLeaving> {
    const repo = await this.repo();
    const odb = await this.odb();
    const commits = await this.walk(want, have);
    const walked = new Set(commits.map((c) => c.oid));
    // What the receiver has: the trees of the commits it said it has, and of those the walk stopped at.
    const known = new Set<string>();
    const edges = new Set([...have, ...commits.flatMap((c) => c.parents.filter((p) => !walked.has(p)))]);
    const roots = async (oids: Iterable<string>) => (await Promise.all([...oids].map((c) => this.treeAt(c)))).filter((t): t is string => !!t);
    await this.eachInTrees(await roots(edges), known, () => true);
    // What the commits sent have now: never left out.
    const current = new Set<string>();
    await this.eachInTrees(await roots(want), new Set(), (e) => {
      if (!isTree(e.mode)) current.add(e.oid);
      return true;
    });
    const pb = repo.packBuilder();
    for (const c of commits) pb.insert(c.oid);
    const seen = new Set(known);
    const left: PackLeaving['left'] = [];
    for (const c of [...commits].reverse()) {
      const root = await this.treeAt(c.oid);
      if (!root || seen.has(root)) continue;
      seen.add(root);
      pb.insert(root);
      await this.eachInTrees([root], seen, (e, path) => {
        if (e.mode === '160000') return false;
        if (isTree(e.mode)) {
          pb.insert(e.oid, path);
          return true;
        }
        if (o.leave?.has(e.oid)) return false;
        const here = odb.exists(e.oid);
        const size = here ? Number(odb.readHeader(e.oid).size) : null;
        // A past version not here (let go of), or one as large as asked (but `most` of those), is left out and named;
        // any other sent.
        const large = o.minBytes !== undefined && size! >= o.minBytes && left.length < (o.most ?? Infinity);
        if (o.pastGone && !current.has(e.oid) && (!here || large)) left.push([e.oid, { commit: c.oid, path, size }]);
        else if (!here) throw new Error(`git has no object ${e.oid} (${path})`);
        else pb.insert(e.oid, path);
        return false;
      });
    }
    return { bytes: pb.writeFile(file), left };
  }

  async binaryFiles(want: string[], have: string[], minBytes: number): Promise<{ oid: string; path: string; size: number }[]> {
    const repo = await this.repo();
    const odb = await this.odb();
    const commits = await this.walk(want, have);
    const walked = new Set(commits.map((c) => c.oid));
    // What the commits `have` hold (and those the walk stopped at): not new.
    const seen = new Set<string>();
    const edges = new Set([...have, ...commits.flatMap((c) => c.parents.filter((p) => !walked.has(p)))]);
    const roots = async (oids: Iterable<string>) => (await Promise.all([...oids].map((c) => this.treeAt(c)))).filter((t): t is string => !!t);
    await this.eachInTrees(await roots(edges), seen, () => true);
    const large: { oid: string; path: string; size: number }[] = [];
    for (const c of [...commits].reverse()) {
      const root = await this.treeAt(c.oid);
      if (!root || seen.has(root)) continue;
      await this.eachInTrees([root], seen, (e, path) => {
        if (e.mode === '160000') return false;
        if (isTree(e.mode)) return true;
        if (odb.exists(e.oid)) {
          const size = Number(odb.readHeader(e.oid).size);
          if (size >= minBytes) large.push({ oid: e.oid, path, size });
        }
        return false;
      });
    }
    const said = (path: string): boolean | null => {
      try {
        const attr = (name: string) => repo.getAttr(path, name, { checkIndexOnly: true });
        const text = attr('text');
        if (text === false || attr('diff') === false) return true;
        return text === true ? false : null;
      } catch {
        return null;
      }
    };
    const out: typeof large = [];
    for (const f of large) {
      const binary = said(f.path) ?? (await this.object(f.oid))?.data.subarray(0, 8000).includes(0) ?? false;
      if (binary) out.push(f);
    }
    return out;
  }

  /**
   * Each entry of the trees `roots` and the trees under them, a level at a time, but those in `seen` (to which each is
   * added), with its path; `into` says whether to go into a tree.
   */
  private async eachInTrees(roots: string[], seen: Set<string>, into: (e: StoredEntry, path: string) => boolean): Promise<void> {
    let level = roots.map((oid) => ({ oid, path: '' }));
    for (const r of roots) seen.add(r);
    while (level.length) {
      const next: { oid: string; path: string }[] = [];
      for (const t of level) {
        for (const e of await this.tree(t.oid)) {
          if (seen.has(e.oid)) continue;
          seen.add(e.oid);
          const path = t.path ? `${t.path}/${e.name}` : e.name;
          if (into(e, path) && isTree(e.mode)) next.push({ oid: e.oid, path });
        }
      }
      level = next;
    }
  }

  async takePack(chunks: AsyncIterable<Uint8Array>, bounds: PackBounds = {}): Promise<void> {
    const writer = (await this.odb()).packwriter(bounds);
    try {
      for await (const chunk of chunks) writer.append(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
      writer.commit();
    } catch (e) {
      // Given up: its file let go of now, not once the repository is collected (on Windows, till then its folder could
      // not be taken away).
      writer.abort();
      throw e;
    }
  }

  quarantine(o?: { alone?: boolean }): Promise<Quarantine> {
    return quarantineOf(this, (dir) => new LibgitRepository(this.lg, dir), o);
  }

  async unpack(ids: string[], from: Repository): Promise<void> {
    // Each read from the quarantine's pack and written here, where libgit2 writes an object of its own.
    const odb = await this.odb();
    const kinds: Record<string, 'Blob' | 'Tree' | 'Commit' | 'Tag'> = { blob: 'Blob', tree: 'Tree', commit: 'Commit', tag: 'Tag' };
    const got = await from.readMany(ids);
    const read = new Map<string, { type: string; data: Buffer }>();
    for (const id of ids) {
      const o = got.get(id);
      if (!o || !kinds[o.type]) throw new Error(`The pack's ${id} could not be read`);
      read.set(id, o);
    }
    for (const id of heldFirst(read)) {
      const o = read.get(id)!;
      const kind = kinds[o.type]!;
      if (odb.write(kind, o.data) !== id) throw new Error(`The pack's ${id} is not what it says`);
    }
  }

  /** When loose objects a pack holds too were last taken away here (tidy, 0956). */
  private prunedAt = 0;
  /** What the last packing of what outweighed the packs left loose, in bytes (packOutweighed, 1088). */
  private leftLoose = 0;
  /** What each folder of loose objects was last weighed at (looseBytes). */
  private readonly weighed: Weighed = new Map();
  /** What outweighs the packs being packed, or waiting to be (packSoon). */
  private packingLoose: Promise<void> | null = null;
  private tidying: Promise<boolean> | null = null;
  /** The last of what writes the packs again, done one after another (inTurn). */
  private turn: Promise<unknown> = Promise.resolve();

  /**
   * Housekeeping, and what takes objects away for good, one after another: a pack being made of loose objects would
   * bring back a version let go of meanwhile (1088).
   */
  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const mine = this.turn.then(run);
    this.turn = mine.catch(() => undefined);
    return mine;
  }

  /** One at a time: a fetch and a commit may both ask. */
  tidy(): Promise<boolean> {
    if (this.tidiedLast) return Promise.resolve(false);
    // Being packed already, or waiting to be, in the background: nothing more to do, and a fetch does not wait for it.
    if (this.packingLoose) return Promise.resolve(false);
    return (this.tidying ??= this.inTurn(() => this.tidyNow()).finally(() => {
      this.tidying = null;
    }));
  }

  /** Closing: no more housekeeping (stopTidying). */
  private tidiedLast = false;

  async stopTidying(): Promise<void> {
    this.tidiedLast = true;
    this.program?.stopTidying();
    // What has its turn now ends; a pack waiting for another workspace's (packSoon) never begins, and is not waited for.
    await this.turn;
  }

  /**
   * What outweighs the packs packed (1088), one repository at a time in all of Kuraa (0099: a server's own, each opened
   * after an update, would all be packed at once). In the background: a fetch may be waiting for what asked. Where it
   * fails, said, and tried again once as much more has come, or the next time Kuraa starts.
   */
  private packSoon(objects: string): void {
    this.packingLoose ??= onePacking(async () => {
      if (!this.tidiedLast) await this.inTurn(() => this.packOutweighed(objects));
    }).catch((e: Error) => {
      if (!this.tidiedLast) console.warn(`[kuraa] ${this.dir}: its history could not be packed smaller: ${e.message}`);
    }).finally(() => {
      this.packingLoose = null;
    });
  }

  private async packOutweighed(objects: string): Promise<void> {
    // Packed or taken away while it waited.
    if (this.tidiedLast || !outweighsPacks(objects, (await looseBytes(objects, this.weighed)) - this.leftLoose)) return;
    try {
      if (this.program && !isThereFollowing(letGoFile(await this.gitDir()))) {
        try {
          return await this.program.packLoose();
        } catch (e) {
          // git stops at the first object it cannot read, or lacks: Kuraa's own packs the others (1093).
          if (this.tidiedLast) return;
          console.warn(`[kuraa] ${this.dir}: git could not pack its history, so Kuraa does: ${(e as Error).message}`);
        }
      }
      const { write } = await this.packing();
      for (const ids of await looseBatches(objects)) {
        if (this.tidiedLast) return;
        packLoose(objects, ids, write);
        // What waits for this thread, between one and the next: another workspace's fetch.
        await new Promise((r) => setTimeout(r, 0));
      }
    } finally {
      this.leftLoose = await looseBytes(objects, this.weighed);
    }
  }

  private async tidyNow(): Promise<boolean> {
    if (this.tidiedLast) return false;
    // libgit2 does not repack: git's own housekeeping where there is a git program (0248), Kuraa's where not (0256),
    // nor where this device let go of past versions (0756: git's repack stops at the first it lacks).
    await this.boundPacks();
    // A pack whose index was lost, indexed again (0832): read from now on.
    if (packsWithoutIndex(join(await this.gitDir(), 'objects'), (await this.packing()).index)) this.reopen();
    // Loose objects a pack holds too taken away, now and then (0956): neither git's housekeeping nor Kuraa's does until
    // there are thousands, and a pack taken in often holds what was written here loose (App Testing's: 1,336 of 1,610).
    // And packs that hold again what others do (another device's whole sealed pack taken in, the history entire: five
    // copies of it in App Testing's) gathered into one, where more than half their entries are copies.
    let gathered = false;
    if (Date.now() - this.prunedAt > PRUNE_PACKED_EVERY_MS) {
      this.prunedAt = Date.now();
      const objects = join(await this.gitDir(), 'objects');
      prunePacked(objects);
      const { again, entries } = packedAgain(objects);
      if (again >= GATHER_COPIES_LEAST && again * 2 > entries) {
        gathered = !!gather({ objects, looseLimit: 0, all: true, ...(await this.packing()) })?.packsRemoved;
        if (gathered) this.reopen();
      }
    }
    const limit = async (key: string, otherwise: number) => {
      const n = Number.parseInt((await this.setting(key)) ?? '', 10);
      return Number.isFinite(n) && n >= 0 ? n : otherwise;
    };
    const objects = join(await this.gitDir(), 'objects');
    const looseLimit = await limit('gc.auto', LOOSE_LIMIT);
    // By what they weigh too (1088), not by how many alone; never where the repository says no housekeeping (`gc.auto` 0).
    if (looseLimit > 0) {
      // Less is left loose than was: packed since by others (a fetch's pack, prunePacked), or let go of.
      const loose = await looseBytes(objects, this.weighed);
      this.leftLoose = Math.min(this.leftLoose, loose);
      if (!this.tidiedLast && outweighsPacks(objects, loose - this.leftLoose)) {
        this.packSoon(objects);
        return gathered;
      }
    }
    if (this.tidiedLast) return gathered;
    if (this.program && !isThereFollowing(letGoFile(await this.gitDir()))) {
      // Opened again where packs were taken away: libgit2 keeps the packs it found open (0613 L21).
      const gone = await this.program.tidy();
      if (gone) this.reopen();
      return gone || gathered;
    }
    const done = gather({
      objects,
      looseLimit,
      packLimit: await limit('gc.autoPackLimit', PACK_LIMIT),
      ...(await this.packing()),
    });
    // Opened again where packs were taken away: libgit2 keeps the packs it found open.
    if (done?.packsRemoved) this.reopen();
    return !!done?.packsRemoved || gathered;
  }

  keepOnly(keep: string[], o: { graceMs?: number } = {}): Promise<KeptOnly> {
    return this.inTurn(() => this.keepOnlyNow(keep, o));
  }

  private async keepOnlyNow(keep: string[], o: { graceMs?: number }): Promise<KeptOnly> {
    await this.boundPacks();
    const done = keepOnly({ objects: join(await this.gitDir(), 'objects'), keep: new Set(keep), graceMs: o.graceMs ?? KEEP_GRACE_MS, index: (await this.packing()).index, write: await this.storedPacking() });
    // Opened again where packs were taken away or written: libgit2 keeps the packs it found open.
    if (done.packsRemoved || done.packed) this.reopen();
    return done;
  }

  async objectIds(): Promise<string[]> {
    return allIds(join(await this.gitDir(), 'objects'));
  }

  dropVersions(ids: string[]): Promise<number> {
    return ids.length ? this.inTurn(() => this.dropVersionsNow(ids)) : Promise.resolve(0);
  }

  private async dropVersionsNow(ids: string[]): Promise<number> {
    await this.boundPacks();
    const objects = join(await this.gitDir(), 'objects');
    const done = dropObjects({ objects, drop: new Set(ids), ...(await this.packing()) });
    // Opened again where packs were written again: libgit2 keeps the packs it found open. On Windows the old ones it
    // read to write the new are held open till collected, and left: taken away by a later round (dropObjects).
    if (done.packsRewritten || done.held.length) this.reopen();
    return done.dropped;
  }

  /**
   * Housekeeping's pack made of objects (0256), written with its index straight into the pack folder, as it is made:
   * never whole in memory (a folder of recordings packed was gigabytes in one buffer). Its name, by its writer.
   */
  private async packing(): Promise<{ write(ids: string[]): string | null; index(packFile: string): boolean }> {
    const repo = await this.repo();
    const folder = join(await this.gitDir(), 'objects', 'pack');
    return {
      // A pack whose index was lost (0832): read through libgit2's indexer, as a fetched one is, a piece at a time, so
      // its index is written beside it (the same name: a pack is named by what it holds). Thrown where one is damaged.
      index: (packFile) => {
        const writer = this.odbOf(repo).packwriter();
        const fd = openSync(packFile, 'r');
        try {
          const piece = Buffer.alloc(8 * 1024 * 1024);
          for (let n; (n = readSync(fd, piece, 0, piece.length, null)) > 0;) writer.append(Buffer.from(piece.subarray(0, n)));
        } finally {
          closeSync(fd);
        }
        writer.commit();
        return true;
      },
      write: (ids) => {
        const build = (some: string[]) => {
          const builder = repo.packBuilder();
          for (const id of some) {
            try {
              builder.insert(id);
            } catch { /* not to be read (a file cut short): left as it is */ }
          }
          return builder.writeInto(folder);
        };
        let name: string | null;
        try {
          name = build(ids);
        } catch (e) {
          // One whose header alone can be read (1093: its file cut short after it): left as it is, the others packed.
          const odb = this.odbOf(repo);
          const damaged = ids.filter((id) => {
            try {
              odb.read(id);
              return false;
            } catch {
              return true;
            }
          });
          if (!damaged.length) throw e;
          console.warn(`[kuraa] ${this.dir}: left out of a pack, as they can’t be read: ${damaged.slice(0, 5).join(', ')}${damaged.length > 5 ? ` and ${damaged.length - 5} more` : ''}`);
          const left = new Set(damaged);
          const others = ids.filter((id) => !left.has(id));
          name = others.length ? build(others) : null;
        }
        return name ? `pack-${name}` : null;
      },
    };
  }

  /**
   * A pack of these objects each as it is, whole and stored, not compressed (0956: keepOnly's, for the sealed
   * repository, whose objects are sealed, so that neither a delta nor deflate finds anything in them, and looking took
   * 8 s of 9 for App Testing's 91 MB). Taken in through libgit2's indexer, as a fetched pack is, an object at a time.
   * Its name, or null where none was written (none here, or one as it already is).
   */
  private async storedPacking(): Promise<(ids: string[]) => string | null> {
    const repo = await this.repo();
    const objects = join(await this.gitDir(), 'objects');
    return (ids) => {
      const odb = this.odbOf(repo);
      const here = ids.filter((id) => odb.exists(id));
      if (!here.length) return null;
      const before = new Set(packsIn(objects).map((p) => p.name));
      const writer = odb.packwriter();
      const sum = hashing('sha1');
      const put = (b: Buffer) => {
        sum.update(b);
        writer.append(b);
      };
      const head = Buffer.alloc(12);
      head.write('PACK', 0, 'latin1');
      head.writeUInt32BE(2, 4);
      head.writeUInt32BE(here.length, 8);
      put(head);
      for (const id of here) {
        const got = odb.find(id);
        const code = got ? PACK_TYPES[got.type] : undefined;
        if (!got || !code) throw new Error(`${id} could not be read to be packed`);
        const data = asBuffer(got.data);
        put(Buffer.concat([packEntryHead(code, data.length), zlibSync(data, { level: 0 })]));
      }
      writer.append(sum.digest());
      writer.commit();
      return packsIn(objects).find((p) => !before.has(p.name))?.name ?? null;
    };
  }

  async letGo(): Promise<void> {
    // What libgit2 keeps of it (up to 256 MB of commits and trees) goes with the repository it was opened as.
    this.reopen();
  }

  /** The repository opened again, here and in the repository for merging made from this one. */
  private reopen(): void {
    this.dropOpened();
    this.merging?.dropOpened();
  }

  async fetch(remote: string, refspecs: string[], o: NetworkOptions & { prune?: boolean } = {}): Promise<NetworkResult> {
    // What it brings checked as what a device's pack brings is (objectCheck.ts, 0804): the refs it set are those it was
    // asked for, each where it was where what they reach is not sound, and the fetch said to have failed.
    const into = refspecs.map((s) => s.slice(s.indexOf(':') + 1).replace(/\*$/, '')).filter(Boolean);
    const gitDir = await this.gitDir();
    // A fetch from this remote no longer waited for, its libgit2 call still going (1000 A10): none other started until
    // it has ended and what it brought is checked, as two would set the same refs, each from a "before" of its own.
    const going = `${gitDir}\0${remote}`;
    if (FETCHES_GOING.has(going)) return { ok: false, out: '', said: `A fetch from ${remote} that took too long is still going: fetched again once it has ended.` };
    // The refs it began from noted until the check is done (0809): a host stopped between the fetch setting them and
    // the check leaves the note, and the next fetch from this copy checks from where that one began, not from refs
    // nothing checked.
    const note = inState(stateDirIn(gitDir), 'fetch-checking', `${hashing('sha1').update(`${remote}\0${into.join('\0')}`).digest('hex').slice(0, 16)}.json`);
    // A note that cannot be read refuses the fetch (0832): checking from the refs as they are would pass refs nothing checked.
    const text = await readIfThere(note);
    let noted: { name: string; oid: string }[] | null = null;
    if (text !== null) {
      try {
        noted = JSON.parse(text) as { name: string; oid: string }[];
      } catch (e) {
        throw new Error(`What a fetch began from (${note}) could not be read (${(e as Error).message}): not fetched`, { cause: e });
      }
    }
    const before = noted ?? (into.length ? await this.refs(...into) : []);
    if (into.length && !noted) {
      await mkdir(dirname(note), { recursive: true });
      await writeAtomic(note, JSON.stringify(before));
    }
    const letGo: { still?: Promise<void> } = {};
    const r = await this.fetchUnchecked(remote, refspecs, o, (still) => (letGo.still = still));
    if (letGo.still) {
      // No longer waited for (its time up), its libgit2 call goes on (1000 A10: under Bare nothing can stop it; under
      // Node, not where it is not looking) and may set the refs yet: the note kept, and what it set checked once it has
      // ended, from where it began, as a fetch waited for is. Said to have failed meanwhile, as it has for the caller.
      const ended = letGo.still
        .then(async () => {
          if (!into.length) return;
          const { putBack } = await this.checkFetched(remote, into, before, r);
          if (putBack) await rm(note, { force: true });
        })
        // The note kept where the check could not be made: the next fetch checks from it (0809).
        .catch(() => undefined)
        .finally(() => FETCHES_GOING.delete(going));
      FETCHES_GOING.set(going, ended);
      return r;
    }
    if (!into.length) return r;
    const { checked, putBack } = await this.checkFetched(remote, into, before, r);
    // Kept where its refs could not be put back (0832): the next fetch checks from where this one began, not from refs
    // that reach what was refused.
    if (putBack) await rm(note, { force: true });
    return checked;
  }

  /**
   * What a fetch brought checked (fetch), from the refs it began with: put back where it is not sound. Whether its refs
   * are as they should be now (`putBack`: sound, or put back), so that what it began from need be noted no longer.
   */
  private async checkFetched(remote: string, into: string[], before: { name: string; oid: string }[], r: NetworkResult): Promise<{ checked: NetworkResult; putBack: boolean }> {
    const after = await this.refs(...into);
    const was = new Map(before.map((x) => [x.name, x.oid]));
    // A fetch that failed may have set some of its refs before it did: checked all the same.
    const tips = [...new Set(after.filter((x) => was.get(x.name) !== x.oid).map((x) => x.oid))];
    if (!tips.length) return { checked: r, putBack: true };
    // A version's tag with a message of its own is not a commit but names one (1155): that is what is checked, and begun from.
    const commits = async (ids: string[]) => [...new Set(await Promise.all(ids.map(async (id) => (await this.commitAt(id)) ?? id)))];
    const problem = await Promise.all([commits(tips), commits(before.map((x) => x.oid))])
      .then(async ([brought, known]) => checkReached(this, brought, known, { blobs: unaccountedFor(await this.gitDir()) }))
      .catch((e: Error) => e.message);
    if (!problem) return { checked: r, putBack: true };
    const now = new Map(after.map((x) => [x.name, x.oid]));
    const putBack = await this.setRefs([
      ...after.filter((x) => was.get(x.name) !== x.oid).map((x) => ({ name: x.name, oid: was.get(x.name) ?? null })),
      ...before.filter((x) => !now.has(x.name)).map((x) => ({ name: x.name, oid: x.oid })),
    ], { mayFail: true });
    const said = `refused what ${remote} sent: ${problem}${putBack ? '' : ' (its refs not yet put back: put back at the next fetch)'}`;
    return { checked: { ok: false, out: r.out, said }, putBack };
  }

  /** `letGo`: told of libgit2's call where it is no longer waited for but goes on, with what settles once it has ended. */
  private async fetchUnchecked(remote: string, refspecs: string[], o: NetworkOptions & { prune?: boolean }, letGo?: (still: Promise<void>) => void): Promise<NetworkResult> {
    // Git's own where there is a git program: the person's credential helpers and SSH settings (0248). Its housekeeping
    // not started by the fetch where this device let go of past versions (0756): git's repack stops at the first it
    // lacks, and would fail at every fetch (Kuraa's own does it here: tidy).
    if (this.program) return this.program.fetch(remote, refspecs, { ...o, autoGc: !isThereFollowing(letGoFile(await this.gitDir())) });
    const repo = await this.repo();
    const r = repo.getRemote(remote);
    const outOfBounds = await this.unconfined(remote, r.url(), o);
    if (outOfBounds) return outOfBounds;
    return this.network(o, async (signal, callbacks) => {
      // As `git fetch --prune --no-write-fetch-head`: refs the remote no longer has taken away where the refspecs put
      // them, FETCH_HEAD not written (two fetches at once would contend for it).
      await r.fetch(refspecs, { fetch: { callbacks, credential: credentialFor(r.url(), o.login, o.confined), prune: o.prune !== false ? 'On' : 'Off', updateFetchhead: false, proxy: { auto: true }, ...(o.confined || o.login ? { followRedirects: 'None' as const } : {}) } }, signal);
      return '';
    }, letGo);
  }

  async push(remote: string, refspecs: string[], o: NetworkOptions = {}): Promise<NetworkResult> {
    if (this.program) return this.program.push(remote, refspecs, o);
    const repo = await this.repo();
    const r = repo.getRemote(remote);
    const outOfBounds = await this.unconfined(remote, r.url(), o);
    if (outOfBounds) return outOfBounds;
    // What the remote said of each ref (null: taken), said as `git push --porcelain` says it: online copies read it.
    const answers = new Map<string, string | null>();
    const result = await this.network(o, async (signal, callbacks) => {
      await r.push(refspecs, {
        callbacks: UNDER_BARE ? {} : { ...callbacks, pushUpdateReference: (ref, status) => answers.set(ref, status) },
        credential: credentialFor(r.url(), o.login, o.confined),
        proxy: { auto: true },
        ...(o.confined || o.login ? { followRedirects: 'None' as const } : {}),
      }, signal);
      // Under Bare, with no callback to say so (UNDER_BARE): a branch pushed is one whose remote-tracking ref libgit2
      // moved to what was pushed, as it does for each ref the remote took; a branch not moved said not pushed, which
      // online copies answer by fetching, merging and pushing again. Every other ref (a space's, refs/spaces/*, 0757)
      // has no remote-tracking ref to read: taken, as the push came back without an error (1000 A9; it was said not
      // pushed, and a backup with spaces failed at every sync). A ref the remote has moved since is refused by libgit2
      // before anything is sent (not a fast-forward, or not here: the push fails, below), so what goes unsaid is a
      // remote refusing one ref alone (a hook of its own), which the next sync's fetch, merge and push meets.
      if (UNDER_BARE) {
        for (const spec of refspecs) {
          const [src, dst] = spec.replace(/^\+/, '').split(':') as [string, string];
          if (!dst.startsWith('refs/heads/')) {
            answers.set(dst, null);
            continue;
          }
          const pushed = /^[0-9a-f]{40}$/.test(src) ? src : (() => { try { return repo.revparseSingle(src); } catch { return null; } })();
          if (pushed && repo.findReference(`refs/remotes/${remote}/${dst.slice('refs/heads/'.length)}`)?.target() === pushed) answers.set(dst, null);
        }
        return '';
      }
      // What the remote said of each ref reaches this thread queued (es-git's callbacks do not wait to be run), and
      // may come after the push itself has: a ref pushed then looked refused, now and then on a busy computer. Said
      // before the push ended, so here after a turn or two of the event loop; not waited for long where none comes.
      const dsts = refspecs.map((spec) => spec.slice(spec.lastIndexOf(':') + 1));
      for (let turn = 0; turn < 40 && dsts.some((d) => !answers.has(d)); turn++) await new Promise((next) => setTimeout(next, turn < 20 ? 0 : 10));
      return '';
    });
    // libgit2 refuses a push that is not a fast-forward before sending anything (where it knows what the remote has),
    // as one whole: each ref said refused, as git says it of the refs it would not move.
    const notForward = !result.ok && /non-?fast-?forward|not present locally|fetch first/i.test(result.said);
    const lines = refspecs.map((spec) => {
      const dst = spec.slice(spec.lastIndexOf(':') + 1);
      const said = answers.get(dst);
      if (notForward) return `!\t${spec.replace(/^\+/, '')}\t[rejected] (non-fast-forward)`;
      if (said) return `!\t${spec.replace(/^\+/, '')}\t[remote rejected] (${said})`;
      return `${result.ok && answers.has(dst) ? ' ' : '!'}\t${spec.replace(/^\+/, '')}\t${result.ok && answers.has(dst) ? 'pushed' : '[rejected] (not pushed)'}`;
    });
    const out = `To ${shownRemote(r.url())}\n${lines.join('\n')}\nDone\n`;
    const refused = lines.some((l) => l.startsWith('!'));
    return { ok: result.ok && !refused, out, said: result.ok ? (refused ? lines.filter((l) => l.startsWith('!')).join('\n') : '') : result.said };
  }

  /**
   * Where a fetch or push must keep to a server device's bounds (NetworkOptions.confined, 0382), why it may not: an address not
   * https, or one this computer's own git config rewrites (libgit2 reads the global config: an owner's insteadOf). Null
   * where it may go.
   */
  private async unconfined(remote: string, url: string, o: NetworkOptions): Promise<NetworkResult | null> {
    if (!o.confined) return null;
    const own = (await this.setting(`remote.${remote}.url`).catch(() => null)) ?? remote;
    if (!/^https:\/\//i.test(url)) return { ok: false, out: '', said: 'Only an https address is synced with here.' };
    if (url !== own) return { ok: false, out: '', said: 'This computer’s own git settings change that address, so it is not synced with here.' };
    return null;
  }

  /**
   * A fetch or push by libgit2, given what lets it be stopped and what it says as it goes: stopped (and said to have
   * failed) past `timeoutMs`, or once it has said nothing for `idleMs`. A failure is said, not thrown, as the
   * program's network calls say theirs.
   */
  private async network(o: NetworkOptions, run: (signal: AbortSignal | undefined, callbacks: RemoteCallbacks) => Promise<string>, letGo?: (still: Promise<void>) => void): Promise<NetworkResult> {
    const stop = new AbortController();
    let idle: ReturnType<typeof setTimeout> | undefined;
    const going = () => {
      if (!o.idleMs) return;
      clearTimeout(idle);
      idle = setTimeout(() => stop.abort(new Error(`It said nothing for ${Math.round(o.idleMs! / 1000)} s, and was stopped.`)), o.idleMs);
    };
    const total = o.timeoutMs ? setTimeout(() => stop.abort(new Error(`It took longer than ${Math.round(o.timeoutMs! / 1000)} s, and was stopped.`)), o.timeoutMs) : undefined;
    going();
    const say = (what: string) => {
      going();
      o.onProgress?.(what);
    };
    const callbacks: RemoteCallbacks = {
      sidebandProgress: (data) => {
        const last = Buffer.from(data).toString('utf8').split(/[\r\n]/).map((l) => l.trim()).filter(Boolean).at(-1);
        if (last) say(last);
        else going();
      },
      transferProgress: (p) => say(`Receiving objects: ${p.receivedObjects}/${p.totalObjects}`),
      pushTransferProgress: (current, all) => say(`Writing objects: ${current}/${all}`),
      packProgress: () => going(),
    };
    // Where libgit2 does not stop when asked (in a call that does not look), it is no longer waited for.
    const stopped = new Promise<never>((_, reject) => stop.signal.addEventListener('abort', () => reject(stop.signal.reason as Error), { once: true }));
    let ended = false;
    try {
      // Under Bare, neither (UNDER_BARE): a call too long is no longer waited for, and says nothing as it goes.
      const going = run(UNDER_BARE ? undefined : stop.signal, UNDER_BARE ? {} : callbacks).finally(() => (ended = true));
      try {
        return { ok: true, out: await Promise.race([going, stopped]), said: '' };
      } finally {
        // Let go of while it goes on (1000 A10): said, with what settles once it has ended, to whoever must wait for that.
        if (!ended) letGo?.(going.then(() => undefined, () => undefined));
      }
    } catch (e) {
      return { ok: false, out: '', said: (e as Error).message ?? String(e) };
    } finally {
      clearTimeout(idle);
      clearTimeout(total);
      stopped.catch(() => undefined);
      stop.abort();
    }
  }

  serveHttp(env: Record<string, string>, o: { hooks: string }): Promise<Served> {
    return this.other('Serving git over HTTP').serveHttp(env, o);
  }
}

// —— The working tree and index's helpers ——

/** Status as the working tree is asked about: untracked files each (not their folder), no renames, a repository inside never looked into. */
const UNTRACKED: StatusOptions = { includeUntracked: true, recurseUntrackedDirs: true, excludeSubmodules: true };

/**
 * Status asked of `paths` alone (each a file, or a folder's files; 0613 2H): libgit2 then walks only them, not the whole
 * working tree, nor matches every untracked file elsewhere against the exclude file. Each as written, never a pattern;
 * and none where one is not taken as itself (asItself: a pattern's characters, a name starting with # or !, the whole
 * workspace). What is asked is kept to them after (within) either way.
 */
function limitedTo(paths: string[] | undefined): Pick<StatusOptions, 'pathspecs' | 'disablePathspecMatch'> {
  if (!paths?.length || !paths.every(asItself)) return {};
  return { pathspecs: paths, disablePathspecMatch: true };
}

/**
 * Each file's path and status, libgit2's list of them freed before this returns (0404): `statusList`, Kuraa's addition
 * to es-git. Not `statuses`, whose list (two diffs, 32 KB or more however few the files) waits for its `Statuses` to be
 * collected, and in the host's libgit2 thread was found never to be: about 35 MB an hour kept, a list each few seconds.
 * A file whose name is not UTF-8 (an old zip's, on Linux) is left out, as no path here opens it: neither listed nor
 * committed, and said once (1000 B7).
 */
function statusList(repo: EsRepository, options: StatusOptions): { path: string; status: EsStatus }[] {
  return repo.statusList(options).filter(({ path, lossy }) => {
    if (!lossy) return true;
    const at = join(repo.workdir() ?? '', path);
    if (!saidUnreadable.has(at)) console.warn(`${at}: its name is not UTF-8, so it is not listed or kept in the history; rename it to have it`);
    saidUnreadable.add(at);
    return false;
  });
}

/** The files left out of a status for their names, said already (statusList). */
const saidUnreadable = new Set<string>();

/** A path as the workspace names it: `/`-separated, no `./` before nor `/` after; the whole workspace ''. */
const workspacePath = (p: string): string => p.replace(/\\/g, '/').replace(/^(\.\/)+|\/+$/g, '').replace(/^\.$/, '');

/**
 * Whether a folder is at a path (itself: not a link to one). A failure to look but "no such file" is thrown (0832): a
 * folder taken for none has none of its files staged, and its whole deletion committed.
 */
function isFolder(abs: string): boolean {
  try {
    return lstatSync(abs).isDirectory();
  } catch (e) {
    return absent(e, false);
  }
}

/** Whether a link is at a path (itself, not what it points to); not where nothing is. */
function isLink(abs: string): boolean {
  try {
    return lstatSync(abs).isSymbolicLink();
    // eslint-disable-next-line kuraa/read-not-absent -- a link is never committed (commit-files skips it)
  } catch {
    return false;
  }
}

/** Whether a path is one of these, or under one ('' is the whole workspace). */
function within(paths: string[]): (path: string) => boolean {
  const set = new Set(paths);
  if (set.has('')) return () => true;
  return (path) => {
    for (let at = path.length; at > 0; at = path.lastIndexOf('/', at - 1)) if (set.has(path.slice(0, at))) return true;
    return false;
  };
}

/** A pattern as git takes one: `*` any characters, `/` too; `?` one; `[…]` one of them. */
function matching(pattern: string): (path: string) => boolean {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === '*') re += '.*';
    else if (c === '?') re += '.';
    else if (c === '[' && pattern.indexOf(']', i + 2) > 0) {
      const end = pattern.indexOf(']', i + 2);
      re += `[${pattern.slice(i + 1, end).replace(/^!/, '^').replace(/\\/g, '\\\\')}]`;
      i = end;
    } else re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  const r = new RegExp(`^${re}$`, 'su');
  return (path) => r.test(path);
}

/** An index entry's path, as text. */
const entryPath = (e: IndexEntry): string => asBuffer(e.path).toString('utf8');

/** An index entry's stage: 0 for a file, 1–3 for the sides of one being merged. */
const stageOf = (e: IndexEntry): number => (e.flags >> 12) & 3;

const STAGES: IndexStage[] = ['Normal', 'Ancestor', 'Ours', 'Theirs'];

/** The index's entries at these paths taken out, every stage; whether there were any. */
function removeFrom(index: EsIndex, wanted: (path: string) => boolean): boolean {
  const gone: [string, number][] = [];
  for (const e of index.entries()) {
    const path = entryPath(e);
    if (wanted(path)) gone.push([path, stageOf(e)]);
  }
  for (const [path, stage] of gone) index.removePath(path, { stage: STAGES[stage]! });
  return gone.length > 0;
}

/**
 * The index's entries at these paths taken out, every stage: a file's found by its path (a file's entry has none
 * under it); a folder's, or a name the index holds only in another case (as a file system that ignores case finds
 * it), by looking at each entry.
 */
function removeNamed(index: EsIndex, paths: string[]): void {
  const rest: string[] = [];
  for (const p of paths) {
    const found = p ? STAGES.map((stage) => index.getByPath(p, stage)) : [];
    if (found.some(Boolean) && found.every((e) => !e || entryPath(e) === p)) found.forEach((e, i) => e && index.removePath(p, { stage: STAGES[i]! }));
    else rest.push(p);
  }
  if (rest.length) removeFrom(index, within(rest));
}

/**
 * Whether the index holds a file at a path, or files under it as a folder (exactly, in this case), as it held them
 * when first asked. Nothing for an empty index; for the first few asked, yes, to be looked for by libgit2 at each
 * path; past those, from its entries, read once. (A file staged meanwhile is neither: a file there on disk cannot be
 * where another's folder is, nor have files under it.)
 */
function holding(index: EsIndex): (path: string, as: 'file' | 'folder') => boolean {
  if (index.isEmpty()) return () => false;
  let asked = 0;
  let held: { file: Set<string>; folder: Set<string> } | null = null;
  return (path, as) => {
    if (!held && ++asked <= 64) return true;
    if (!held) {
      held = { file: new Set(), folder: new Set() };
      for (const e of index.entries()) {
        const p = entryPath(e);
        held.file.add(p);
        for (let at = p.indexOf('/'); at > 0; at = p.indexOf('/', at + 1)) held.folder.add(p.slice(0, at));
      }
    }
    return held[as].has(path);
  };
}

/** The index's entries at exactly this path taken out, every stage (none of another case, nor under it). */
function removeExactly(index: EsIndex, path: string): void {
  STAGES.forEach((stage) => {
    const e = index.getByPath(path, stage);
    if (e && entryPath(e) === path) index.removePath(path, { stage });
  });
}

/**
 * The index's entries under a folder's path taken out: found by libgit2 where the path, as a pathspec, means itself
 * (asItself); else by looking at each entry.
 */
function removeUnder(index: EsIndex, folder: string): void {
  const inside = (path: string) => path.startsWith(`${folder}/`);
  if (!asItself(folder)) removeFrom(index, inside);
  else index.removeAll([folder], { onMatch: ({ path }) => (inside(path) ? 0 : 1) });
}

/**
 * Whether libgit2 takes this path, given as a pathspec, as itself: not the whole workspace (''), none of a pattern's
 * characters (* ? [ \), and not starting with # (a comment, as in .gitignore: no pathspec at all, so that one alone
 * matches every path, and git2-rs, reading the pattern matched as it calls onMatch, reads none and the process falls
 * over: Kuraa Notes, staging a note named "#ideas.txt") or ! (a negation, matching nothing).
 */
function asItself(path: string): boolean {
  return path !== '' && !/[*?[\\]/.test(path) && !/^[#!]/.test(path);
}

/** A file's state as `git status --porcelain` says it: the index against HEAD, then the working tree against the index. */
function porcelain(s: EsStatus): string {
  if (s.conflicted) return 'UU';
  if (s.wtNew && !s.indexNew) return '??';
  const x = s.indexNew ? 'A' : s.indexDeleted ? 'D' : s.indexTypechange ? 'T' : s.indexRenamed ? 'R' : s.indexModified ? 'M' : ' ';
  const y = s.wtDeleted ? 'D' : s.wtTypechange ? 'T' : s.wtModified ? 'M' : ' ';
  return `${x}${y}`;
}

/** A commit message as `git commit -m` keeps it: lines without trailing spaces, no blank lines at either end nor two together. */
function cleanMessage(message: string): string {
  const lines = message.split('\n').map((l) => l.trimEnd());
  const out: string[] = [];
  for (const l of lines) if (l || (out.length && out.at(-1))) out.push(l);
  while (out.length && !out.at(-1)) out.pop();
  return out.length ? `${out.join('\n')}\n` : '';
}

// —— The network's helpers ——

/**
 * Under Bare (a phone, 0383), libgit2's network calls are given no callbacks and no AbortSignal: Bare's napi crashes
 * (SIGSEGV in napi-rs's thread_finalize_cb) as it lets go of a callback's thread-safe function, and its AbortSignal
 * (bare-abort-controller) is not one napi-rs can wrap ("Object is not wrapped").
 */
const UNDER_BARE = typeof (globalThis as { Bare?: unknown }).Bare !== 'undefined';

/**
 * The fetches no longer waited for whose libgit2 call goes on (1000 A10), by git folder and remote: each until it has
 * ended and what it brought is checked. Of this thread's repositories, which are all a folder's on this thread.
 */
const FETCHES_GOING = new Map<string, Promise<void>>();

/** An address as it may be said: no user:password@ in it. */
const shownRemote = (url: string): string => url.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^@/]*@/i, '$1');

/**
 * What libgit2 offers a remote that asks who this is, where there is no git program and so no credential helper.
 * Over SSH: the SSH agent where one runs, else the person's own key (as ssh would try it). Over https: nothing
 * offered here; a user and password (a token) in the remote's address is used by libgit2 itself.
 */
export function credentialFor(url: string, login?: SiteLogin, confined = false): Credential | undefined {
  // Over https, the token the person gave Kuraa for the site (0285); else what the address carries, as git takes it.
  // The token only where libgit2 connects to the site it is for (0968): libgit2 offers what is given here to whoever
  // asks (es-git's callback is not told the address), so it is given only where the remote's address, as libgit2 has
  // it (rewritten by any `insteadOf`), leads there, and no redirect to another site is followed (fetch, push).
  if (/^https?:\/\//i.test(url)) {
    const at = addressOrigin(url);
    return login && at && at.protocol === login.protocol && at.host === login.host ? { type: 'Plain', username: login.username, password: login.password } : undefined;
  }
  // A server device's (0382): never this computer's SSH agent or keys, which are its owner's.
  if (confined) return undefined;
  const ssh = /^ssh:\/\//i.exec(url) ? /^ssh:\/\/(?:([^@/]+)@)?/i.exec(url) : /^(?:([^@/:]+)@)?[^/:]+:(?!\/\/)/.exec(url);
  if (!ssh || /^[a-z]:[\\/]/i.test(url)) return undefined;
  const username = ssh[1] ?? 'git';
  if (process.env.SSH_AUTH_SOCK) return { type: 'SSHKeyFromAgent', username };
  // eslint-disable-next-line kuraa/read-not-absent -- a key looked for: none offered
  const key = ['id_ed25519', 'id_ecdsa', 'id_rsa'].map((k) => join(homedir(), '.ssh', k)).find((k) => existsSync(k));
  // eslint-disable-next-line kuraa/read-not-absent -- its public half looked for: none offered
  return key ? { type: 'SSHKeyFromPath', username, privateKeyPath: key, ...(existsSync(`${key}.pub`) ? { publicKeyPath: `${key}.pub` } : {}) } : undefined;
}

/**
 * A matcher of commit messages as `git log --grep` takes the pattern: any line of the message matching it. false
 * where it is no pattern at all (git says so, and finds nothing).
 */
function messageMatcher(pattern: string): ((message: string) => boolean) | false {
  let re: RegExp;
  try {
    re = new RegExp(pattern, 'mu');
  } catch {
    return false;
  }
  return (message) => re.test(message);
}
