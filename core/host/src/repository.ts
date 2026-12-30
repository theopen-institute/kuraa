// What the host asks of a workspace's git, said in Kuraa's terms (decision 0221,
// step 2): its objects (files, folders, commits), its refs, its history, its
// working tree and index, its settings, and the packs it sends and takes. The
// host asks through this and never builds a git command line, so another git
// can stand behind it: libgit2 in the host's process everywhere (repositoryLibgit.ts, 0346), the git program
// beside it on computers for what it does better (gitProgram.ts).
//
// Ids are git's object ids, as hex: SHA-1, the only kind libgit2 here opens (and every git, by default). A `rev` is
// anything git takes for a commit (an id, a ref, HEAD); object ids are what the repository hands back.
import type { AddressOrigin } from './sites.js';
import type { Readable, Writable } from 'node:stream';
import type { KeptOnly } from './housekeeping.js';
import type { GitProgram } from './gitProgram.js';

/** A file in a tree: its mode (100644, 100755, a link's 120000, a submodule's 160000) and object. */
export interface Entry { mode: string; oid: string }

/** An entry of a tree as listed: a file, a folder, or a submodule, with its path from the tree's top. */
export interface TreeEntry extends Entry {
  type: 'blob' | 'tree' | 'commit';
  path: string;
  /** A file's size in bytes, where asked for (`sizes`). */
  size?: number;
}

/** A path that differs between two trees: what it was and what it is (null: not there). */
export interface Change {
  path: string;
  old: Entry | null;
  new: Entry | null;
  /** Where git took it to be renamed from (only where renames were asked for). */
  from?: string;
}

/** Who made a commit, and when. */
export interface Signature { name: string; email: string; /** Seconds since 1970. */ time: number; /** As +0100. */ zone: string }

/** A commit as read. */
export interface Commit {
  oid: string;
  tree: string;
  parents: string[];
  author: Signature;
  committer: Signature;
  /** Its message, whole (subject, body and trailers). */
  message: string;
}

/** A ref and the object it points to. */
export interface Ref { name: string; oid: string }

/** A file as the working tree's status says it: its two letters (index, working tree), as git's short status. */
export interface Status { path: string; code: string }

/** A change to a ref, made with others (setRefs). */
export interface RefUpdate { name: string; oid: string | null; /** What it must be now; null: not there. Left out: whatever it is. */ expect?: string | null }

/** What asking the network said. */
export interface NetworkResult { ok: boolean; out: string; said: string }

export interface NetworkOptions {
  /** Stopped after this long, whatever it is doing. */
  timeoutMs?: number;
  /** Stopped once nothing has been said for this long. */
  idleMs?: number;
  /** What it says of its progress, as it comes. */
  onProgress?(said: string): void;
  /** For it: credentials, no prompts (git.ts, NON_INTERACTIVE), where remote helpers are. */
  env?: Record<string, string>;
  /**
   * A sign-in for an https remote: a token the person gave Kuraa for its site (its sync's credential by site, credentialed.ts: 0285, 0298). libgit2 signs in
   * with it; the git program after the person's own credential helper. Given only to the site it is for (0968): where
   * git or libgit2 asks another (an address rewritten, a redirect), not.
   */
  login?: SiteLogin;
  /**
   * For a server device's personal backup (0382): nothing of this computer's own (its owner's) git set-up is used, neither their
   * credential helpers, SSH keys and settings nor their git config (rewritten addresses, extra headers); https alone,
   * no redirect to another site, and only `login` to sign in with.
   */
  confined?: boolean;
}

/** A user name and password (a token) for a remote over https. */
export interface Login {
  username: string;
  password: string;
}

/** A sign-in, with where it may go (0968): the scheme and host of the address it was kept for (sites.ts, addressOrigin). */
export type SiteLogin = Login & AddressOrigin;

/** Where history is walked from, and what it leaves out. */
export interface LogOptions {
  /** Walked from these (refs or ids). */
  from: string[];
  /** Not what these hold. */
  not?: string[];
  /** Only commits that changed these paths (each by its name alone). */
  paths?: string[];
  /** At most this many. */
  max?: number;
  /** Only merges, or none. */
  merges?: 'only' | 'none';
  /** Only commits since this moment. */
  since?: Date;
  /** Only commits whose message has a line matching this (a regular expression, as git takes it). */
  grep?: string;
  /** Only commits that deleted one of `paths`. */
  deleted?: boolean;
  /** Only commits that added one of `paths`. */
  added?: boolean;
}

/**
 * A file's change in a commit (commitFiles): these bytes (`content`), this object as it is (`entry`), taken out (either
 * null), or, with neither, as the working tree has it now (a folder: the files under it; gone: taken out).
 */
export interface FileChange {
  path: string;
  content?: Buffer | string | null;
  entry?: Entry | null;
}

/**
 * A commit of files changed in a commit's tree (or a tree), made and stored and, where asked, a ref moved to it: the
 * one way the host writes a commit (0613 2B). Its rules, the same for every commit (commit-files.ts):
 * - a file from the working tree is taken as `stage` takes it, hashed once: into the repository's index where `ref`
 *   is HEAD (the branch checked out, its index brought up to date with it), else into an index of its own read from
 *   `base`, where a file named is taken though ignored (a space's are, from plain git: spaces.ts);
 * - a link there is never taken (0037, 0613 M3): the base's entry at its path stays as it is;
 * - a file's mode: from the working tree as git's `core.fileMode` says (where it is false, and on Windows, a file
 *   keeps the base's mode, a new one 100644); bytes given keep the base's mode for that path, else 100644; an entry
 *   given, as it is.
 */
export interface CommitFiles {
  /** The commit (or tree) whose files the rest of the commit's are; null: none (a commit with no files but these). */
  base: string | null;
  /** Its parents; left out: `base`'s commit, or none. */
  parents?: string[];
  /** Each in turn: a later change to a path over an earlier one. */
  changes: FileChange[];
  /** As it is to be stored, its last line ended. */
  message: string;
  author?: Signature;
  committer?: Signature;
  /** Given the commit's object, gives it back signed: written once, signed (never stored unsigned). */
  sign?: (raw: Buffer) => Buffer | Promise<Buffer>;
  /** False: never signed by git's own settings (commit.gpgSign). */
  gitSigns?: boolean;
  /** The ref moved to it, only where it is `expect` (null: not there; left out: whatever it is); none where left out. */
  ref?: string;
  expect?: string | null;
  /** The reflog's word for it; else `commit: <its first line>`. */
  reason?: string;
  /** Made even where its tree is the base's (a merge's, say); else none is (null). */
  always?: boolean;
  /** Asked of its tree before it is made: false, none is made (null). */
  accept?: (tree: string) => boolean | Promise<boolean>;
}

/** A process the repository started that something talks to (http-backend). */
export interface Served {
  readonly stdin: Writable;
  readonly stdout: Readable;
  readonly stderr: Readable;
  on(event: 'close', listener: (code: number | null, signal: NodeJS.Signals | null) => void): this;
  on(event: 'error', listener: (e: Error) => void): this;
  /** Stopped, and anything it started. */
  stop(): void;
}

export interface Repository {
  /** The working tree's folder. */
  readonly dir: string;
  /** The git program beside it, where this computer has one and it is wanted (0283); null where not, as on a phone (0260). */
  readonly program: GitProgram | null;

  // —— Where it is, and making one ——

  /** The repository's own folder (`.git`), absolute. */
  gitDir(): Promise<string>;
  /** Whether `dir` is in a repository's working tree. */
  isRepo(): Promise<boolean>;
  /** Whether `dir` is a repository's top: not only inside one. */
  isRepoTop(): Promise<boolean>;
  /** The top of the repository `dir` is in (as git says it), or null where it is in none. */
  topLevel(): Promise<string | null>;
  /** Make a repository here, its first branch named `branch` (else the settings' default). */
  init(branch?: string, o?: { bare?: boolean }): Promise<void>;
  /** Who commits made here are by, where not said otherwise. */
  setAuthor(who: { name: string; email: string }): void;
  /**
   * The same objects, asked as every device asks when merging (0025): none of
   * this computer's or this repository's settings or attributes.
   */
  forMerging(): Promise<Repository>;
  /** Anything it keeps running (a reader of objects), stopped. */
  close(): void;
  /**
   * Memory short (0401): what it keeps of the repository in memory (libgit2's cache of commits and trees) let go of,
   * opened again as it is next asked. Absent where it keeps nothing.
   */
  letGo?(): Promise<void>;

  // —— Settings ——

  /** A setting's value (the last, where there are several), or null. */
  setting(key: string): Promise<string | null>;
  /** Every value a setting has. */
  settings(key: string): Promise<string[]>;
  /** The settings whose names match (a regular expression, as git takes it), with their values. */
  settingsMatching(pattern: string): Promise<[string, string][]>;
  /** The repository's own settings, every one, names in lower case. */
  ownSettings(): Promise<[string, string][]>;
  setSetting(key: string, value: string): Promise<void>;
  addSetting(key: string, value: string): Promise<void>;
  /** A setting taken away: every value, or those matching `value` (a regular expression). */
  unsetSetting(key: string, o?: { all?: boolean; value?: string }): Promise<void>;
  remotes(): Promise<string[]>;
  addRemote(name: string, url: string): Promise<void>;
  removeRemote(name: string): Promise<void>;

  // —— Refs ——

  /** What a rev names, or null: `rev`, `rev^{commit}`, `rev:path` as git takes them. */
  resolve(rev: string): Promise<string | null>;
  /** The commit a rev names, or null. */
  commitAt(rev: string): Promise<string | null>;
  /** The tree of a commit, or null. */
  treeAt(rev: string): Promise<string | null>;
  /** The object at `path` in a commit (or tree), or null where nothing is. */
  objectAt(rev: string, path: string): Promise<string | null>;
  /** The commits several revs name, in order (null where not one), at once. */
  commitsAt(revs: string[]): Promise<(string | null)[]>;
  /** The branch checked out (its short name), or null. */
  branch(): Promise<string | null>;
  /** The commit checked out, or null (no commit yet). */
  head(): Promise<string | null>;
  /** The refs under these prefixes (`refs/heads/`), with what they point to. */
  refs(...prefixes: string[]): Promise<Ref[]>;
  /**
   * A ref set to `oid`, where it is `expect` now (null: not there; left out:
   * whatever it is). False where it was not (and `mayFail`); else an error.
   */
  setRef(name: string, oid: string, o?: { expect?: string | null; reason?: string; mayFail?: boolean }): Promise<boolean>;
  deleteRef(name: string, o?: { mayFail?: boolean }): Promise<boolean>;
  /**
   * Several refs changed, each named once: all locked and looked at first, so that where one is not what it is expected
   * to be, is held by another, or would name what is not here, none is changed. Then written one after another, as git's
   * own files are: a write that fails (or a stop) part way leaves those before it changed and the rest as they were,
   * each ref whole. So whoever asks works out again what is left to change, from the refs as they are (1000 S5).
   */
  setRefs(updates: RefUpdate[], o?: { mayFail?: boolean }): Promise<boolean>;

  // —— Objects ——

  /** Whether an object is here (an id, or `rev:path`). */
  has(rev: string): Promise<boolean>;
  /** Of these object ids, those not here, in order: each looked up, none read. */
  missing(oids: string[]): Promise<string[]>;
  /** A file's bytes at `path` in a commit, or null. */
  fileAt(rev: string, path: string): Promise<Buffer | null>;
  /** An object's bytes (a blob's contents), by id. */
  read(oid: string): Promise<Buffer>;
  /** Objects' bytes, by id or `rev:path`, all at once: null where there is none. */
  readMany(names: string[]): Promise<Map<string, { type: string; data: Buffer } | null>>;
  /** What kind each object is (null: not here), all at once. */
  typesOf(oids: string[]): Promise<Map<string, string | null>>;
  /** A commit, read; null where there is none. */
  commit(rev: string): Promise<Commit | null>;
  /** A commit's object, as stored (to sign, or check a signature). */
  rawCommit(oid: string): Promise<Buffer | null>;
  /** Several commits, read at once, in order. */
  commits(revs: string[]): Promise<Commit[]>;
  /**
   * What is in a tree (a commit's, or `rev:folder`): its top only, or every
   * file in it (`recursive`), or only these paths (each by its name alone).
   * An error where there is no such tree, unless `mayFail` (then none).
   */
  list(rev: string, o?: { recursive?: boolean; paths?: string[]; sizes?: boolean; mayFail?: boolean }): Promise<TreeEntry[]>;
  /** A blob stored, its id. */
  writeBlob(bytes: Buffer | string): Promise<string>;
  /** An object of any kind written as these bytes (0860: a damaged commit or tree written again): its id. */
  writeObject(type: 'blob' | 'tree' | 'commit' | 'tag', data: Buffer): Promise<string>;
  /** Blobs stored, their ids in order (one write for all). */
  writeBlobs(contents: (Buffer | string)[]): Promise<string[]>;
  /** What files' ids would be, as they are on disk (`paths` from the working tree), byte for byte. */
  hashFiles(paths: string[]): Promise<(string | null)[]>;
  /** A tree: `from`'s (null: an empty one) with these files set (null: taken out). */
  writeTree(from: string | null, edits: Map<string, Entry | null>): Promise<string>;
  /** The empty tree's id. */
  emptyTree(): Promise<string>;
  /**
   * A commit made and stored: of `tree`, on `parents`, with this message; by
   * the repository's author unless said; signed by `sign` (given the commit's
   * object, it gives it back signed). Its id.
   */
  writeCommit(o: {
    tree: string;
    parents: string[];
    /** As it is to be stored, its last line ended. */
    message: string;
    author?: Signature;
    committer?: Signature;
    sign?: (raw: Buffer) => Buffer | Promise<Buffer>;
    /** False: never signed by git's own settings (commit.gpgSign), whoever's they are. */
    gitSigns?: boolean;
  }): Promise<string>;
  /** A commit's object stored as it is (made and signed elsewhere): its id. */
  writeRawCommit(raw: Buffer): Promise<string>;
  /**
   * A commit of files changed (CommitFiles, whose rules are every commit's), its ref moved where asked: the commit and
   * its tree; null where none was made (its tree the base's, or not accepted).
   */
  commitFiles(o: CommitFiles): Promise<{ commit: string; tree: string } | null>;
  /** A tree as a zip, its files under `prefix/`. */
  zip(tree: string, prefix: string): Promise<Buffer>;
  /** How much the repository takes on disk, in bytes (null where it cannot say). */
  size(): Promise<number | null>;

  // —— History ——

  isAncestor(a: string, b: string): Promise<boolean>;
  /** The best common ancestors of `first` and the others (all at once), in order of their ids. */
  mergeBases(first: string, others: string[]): Promise<string[]>;
  /** One best common ancestor of two, or null. */
  mergeBase(a: string, b: string): Promise<string | null>;
  /** Commits, newest first. */
  log(o: LogOptions): Promise<Commit[]>;
  /**
   * A file's history from `rev`, newest first, followed back through renames
   * (as git finds them, by likeness): each commit with the path the file had in it.
   */
  fileLog(rev: string, path: string, o?: { max?: number }): Promise<(Commit & { path: string })[]>;
  /** Commits' ids and parents, oldest first, each after its parents. */
  walk(from: string[], not?: string[]): Promise<{ oid: string; parents: string[] }[]>;
  /** How many commits, as a log would list them. */
  count(o: LogOptions): Promise<number>;
  /** The commits with no parent that HEAD holds. */
  roots(): Promise<string[]>;
  /**
   * What differs between two trees (or commits), each file: `from` null is the
   * empty tree. Renames found by git's likeness only where asked (`renames`).
   * An error where either is not here.
   */
  changes(from: string | null, to: string, o?: { renames?: boolean }): Promise<Change[]>;
  /** What each commit changed against its parent (all of it for a first commit; nothing for a merge), several at once. */
  changesOf(commits: string[], o?: { renames?: boolean }): Promise<Map<string, Change[]>>;

  // —— Working tree and index ——

  /**
   * The working tree's files as git sees them: tracked, and (`others`) untracked
   * ones not ignored; only those at `paths` (each by its name alone, a folder's
   * files under it), or matching `pattern`.
   */
  files(o?: { tracked?: boolean; others?: boolean; paths?: string[]; pattern?: string }): Promise<string[]>;
  /**
   * Files that differ from HEAD, in the index or the working tree, untracked ones each; only those at `paths` (each by
   * its name alone, a folder's files under it), where given, which git then looks at alone.
   */
  status(o?: { quiet?: boolean; paths?: string[] }): Promise<Status[]>;
  /** Those of `paths` that git ignores (.gitignore, info/exclude, the user's own), each by its name alone. */
  ignoredOf(paths: string[]): Promise<string[]>;
  /** These paths put in the index as they are in the working tree. */
  stage(paths: string[]): Promise<void>;
  /** These paths taken out of the index, left in the working tree. */
  unstage(paths: string[]): Promise<void>;
  /** The index written as a tree. */
  indexTree(): Promise<string>;
  /** These paths as they are in a commit, written in the working tree and index. */
  checkoutFiles(rev: string, paths: string[]): Promise<void>;
  /** A branch made (or moved) at `start` and checked out. */
  checkoutBranch(branch: string, start: string): Promise<void>;
  /** The branch checked out moved on to `commit`, the working tree with it, where that is only forward. */
  fastForward(commit: string): Promise<{ ok: boolean; said: string }>;
  /** A first commit of the working tree as it is (making a workspace). */
  commitAll(message: string): Promise<void>;

  // —— Other computers ——

  fetch(remote: string, refspecs: string[], o?: NetworkOptions & { prune?: boolean }): Promise<NetworkResult>;
  push(remote: string, refspecs: string[], o?: NetworkOptions): Promise<NetworkResult>;
  /**
   * A pack of what the commits `want` hold that the commits `have` do not (packs.ts, 0227): objects stored as deltas
   * where smaller, thin where there are haves (a file changed a delta of the version the receiver has, which its
   * `takePack` writes into the pack as it takes it: 0073's spike). Each `have` must be here, and wholly there. Written
   * to `file` as it is made, never whole in memory (a server sends a first copy of a large workspace so); how many
   * bytes it has. `thin: false`: no delta of a version the receiver has, each sent whole or as a delta of one in the
   * pack, for a receiver that let go of the version a delta would name (0756). `leave`: objects not put in it, nor any
   * change of them (1000 S3: a sealed pack's binary files, each sealed on its own); such a pack is never thin.
   */
  writePack(want: string[], have: string[], file: string, o?: { thin?: boolean; leave?: string[] }): Promise<number>;
  /**
   * A pack as `writePack`'s, whole (no thin deltas), that leaves out past versions (0769): each file the commits
   * `want` no longer have that is not here (let go of, 0756), and, given `minBytes`, each of that size or more. Each
   * left out is named, with a commit that has it, its path there, and its size (null where it is not here); of those
   * here, `most` at the most, the rest sent. A file the commits `want` have that is not here fails it, as `writePack`
   * does.
   */
  writePackLeaving(want: string[], have: string[], file: string, o?: { minBytes?: number; most?: number }): Promise<PackLeaving>;
  /**
   * The binary files the commits `want` hold that the commits `have` do not, of `minBytes` or more (0868, item 6), with
   * a path one of them has it at: binary as git takes one (a zero byte in its first 8000), but where the repository's
   * attributes say otherwise for that path (`binary`, `-text` or `-diff`: binary; `text`: not). Each here only.
   */
  binaryFiles(want: string[], have: string[], minBytes: number): Promise<{ oid: string; path: string; size: number }[]>;
  /**
   * A pack taken in as it comes: its objects stored and indexed, not checked (the caller checks what it reaches). Held
   * to `bounds` as it comes, before any object is made (a pack that says more is refused, nothing of it kept): a delta
   * is made whole in memory, and a few megabytes of pack can say gigabytes.
   */
  takePack(chunks: AsyncIterable<Uint8Array>, bounds?: PackBounds): Promise<void>;
  /**
   * A repository of its own to take a pack into and check it, seeing this one's objects too; kept, or dropped whole
   * (quarantine.ts). `alone`: seeing none of this one's (0860: a whole pack to read copies of damaged objects from, never
   * this repository's damaged ones), to be dropped, not kept.
   */
  quarantine(o?: { alone?: boolean }): Promise<Quarantine>;
  /**
   * git's housekeeping where it is due (packs gathered into one, loose objects packed), as a fetch does after it brings
   * objects. Whether packs were taken away: a repository opened elsewhere on this one still holds them (letGo).
   */
  tidy(): Promise<boolean>;
  /**
   * No housekeeping from now on, and what is under way ended by the time this resolves (1088): asked as its folder is
   * closed, which may be moved or deleted next, and nothing may write in it then. (But git's own where thousands of
   * objects are due, which it does in the background by itself.)
   */
  stopTidying(): Promise<void>;
  /**
   * Past versions let go of (0756): taken out of the history's objects, loose and packed, and nothing else with them
   * (housekeeping.ts, `dropObjects`); how many are no longer here. Only versions a whole copy has confirmed, put in the
   * device's list first (letGo.ts).
   */
  dropVersions(ids: string[]): Promise<number>;
  /**
   * Only these objects kept, every other taken away (0956: the sealed repository's collection, by what Kuraa keeps of its
   * chains, where git's reachability keeps every whole pack a chain ever named): packs holding one not kept written again
   * without it, kept loose objects packed, loose ones not kept taken away once older than `graceMs` (an hour where not
   * said: a fetch writes each as it comes, before a ref names it). Never in the history people read.
   */
  keepOnly(keep: string[], o?: { graceMs?: number }): Promise<KeptOnly>;
  /** Every object in its folder, loose or in a pack its index lists, whether it can be read or not (peers/sealedDamage.ts). */
  objectIds(): Promise<string[]>;
  /**
   * A pack's objects (`ids`, as its index lists them) stored here each as its own (loose), as git's fetch keeps a small
   * one (quarantine.ts): the pack is in `from`, a quarantine of this repository's.
   */
  unpack(ids: string[], from: Repository): Promise<void>;
  /** git's smart HTTP, for one request (http-backend): pushes run the hooks in `hooks`. */
  serveHttp(env: Record<string, string>, o: { hooks: string }): Served;
}

/** What a pack taken in may make (takePack): each in bytes, none where left out. */
export interface PackBounds {
  /** The most one delta may make, or have as its base: both held whole in memory as it is made. */
  maxDeltaBytes?: number;
  /** The most one whole object may make (the room on the disk). Not all together: a long history makes far more. */
  maxInflatedBytes?: number;
}

/** A pack that left past versions out (writePackLeaving): its bytes, and each left out, where a commit has it. */
export interface PackLeaving {
  bytes: number;
  left: [string, { commit: string; path: string; size: number | null }][];
}

/** Objects taken in, held apart until checked (quarantine.ts): its repository, then the objects kept among the workspace's, or dropped. */
export interface Quarantine {
  readonly repo: Repository;
  /** The id of every object its packs hold. */
  ids(): Promise<string[]>;
  /** Its objects moved among the workspace's, and it is done. */
  keep(): Promise<void>;
  /** It and every object in it taken away. */
  drop(): Promise<void>;
}

/** What a repository cannot do here (a phone's git has no network program, say). */
export class NotHere extends Error {
  constructor(what: string) {
    super(`${what} is not something this device's git does`);
  }
}

/** A commit's object read: its headers and message. Signatures (gpgsig) are left in the raw object, not here. */
export function parseCommit(oid: string, raw: Buffer | string): Commit {
  const text = typeof raw === 'string' ? raw : raw.toString('utf8');
  const end = text.indexOf('\n\n');
  const head = end < 0 ? text : text.slice(0, end);
  const message = end < 0 ? '' : text.slice(end + 2);
  let tree = '';
  const parents: string[] = [];
  let author: Signature = { name: '', email: '', time: 0, zone: '+0000' };
  let committer = author;
  for (const line of head.split('\n')) {
    if (line.startsWith(' ')) continue; // a header's next line (gpgsig)
    const sp = line.indexOf(' ');
    const key = line.slice(0, sp);
    const value = line.slice(sp + 1);
    if (key === 'tree') tree = value;
    else if (key === 'parent') parents.push(value);
    else if (key === 'author') author = parseSignature(value);
    else if (key === 'committer') committer = parseSignature(value);
  }
  return { oid, tree, parents, author, committer, message };
}

/** `Name <email> 1700000000 +0100`. */
export function parseSignature(s: string): Signature {
  const m = /^(.*?) ?<([^>]*)> (\d+) ([+-]\d{4})$/.exec(s);
  return m ? { name: m[1]!, email: m[2]!, time: Number(m[3]), zone: m[4]! } : { name: s, email: '', time: 0, zone: '+0000' };
}

/** A signature's time as ISO 8601 with its own offset, as git's `%aI` says it. */
export function isoTime(s: Signature): string {
  const sign = s.zone[0] === '-' ? -1 : 1;
  const offset = sign * (Number(s.zone.slice(1, 3)) * 60 + Number(s.zone.slice(3, 5)));
  const local = new Date((s.time + offset * 60) * 1000).toISOString().slice(0, 19);
  // As git writes it (%aI): no offset is Z.
  return /^[+-]0000$/.test(s.zone) ? `${local}Z` : `${local}${s.zone.slice(0, 3)}:${s.zone.slice(3)}`;
}
