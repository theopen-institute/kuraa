// The repository through the git program alone (repository.ts; decision 0221, step 2): each question asked of git
// itself, the same commands with the same flags the host asked before it had libgit2. Objects named by id are read
// through one git that keeps running (`cat-file --batch`), not a git started for each.
//
// Not the host's since 0346 (its git is libgit2, the program beside it for what it does better: gitProgram.ts): the
// tests' measure of libgit2, which answers as git does (repository-libgit.test.ts).
import { execFileSync } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomBytes } from '../src/base/crypto.js';
import { pipeline } from 'node:stream/promises';
import { killGroup } from '../src/git.js';
import { LITERAL_PATHS, TestGit } from './testGit.js';
import type { Program } from '../src/programs.js';
import {
  parseCommit, type Change, type Commit, type CommitFiles, type Entry, type LogOptions, type NetworkOptions, type NetworkResult, type Ref,
  type PackLeaving, type Quarantine, type RefUpdate, type Repository, type Served, type Signature, type Status, type TreeEntry,
} from '../src/repository.js';
import { quarantineOf } from '../src/quarantine.js';
import { allIds, dropObjects, keepOnly as keepOnlyObjects, type KeptOnly } from '../src/housekeeping.js';
import { commitFiles } from '../src/commit-files.js';
import { existsExactly, nestedRepos } from '../src/worktree-paths.js';
import { GitProgram } from '../src/gitProgram.js';

const ID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The log's own fields, one record a commit: what parseLogged reads. */
const LOG_FORMAT = '--format=%H%x1f%T%x1f%P%x1f%an%x1f%ae%x1f%ad%x1f%cn%x1f%ce%x1f%cd%x1f%B%x1e';

function rawSignature(name: string, email: string, raw: string): Signature {
  const [time = '0', zone = '+0000'] = raw.trim().split(' ');
  return { name, email, time: Number(time), zone };
}

function parseLogged(out: string): Commit[] {
  return out.split('\x1e').map((r) => r.replace(/^\n/, '')).filter((r) => r.trim()).map((r) => {
    const [oid = '', tree = '', parents = '', an = '', ae = '', ad = '', cn = '', ce = '', cd = '', ...rest] = r.split('\x1f');
    return { oid, tree, parents: parents.split(' ').filter(Boolean), author: rawSignature(an, ae, ad), committer: rawSignature(cn, ce, cd), message: rest.join('\x1f') };
  });
}

/** As LOG_FORMAT, each record begun by \x1e and its fields ended by \x1d, the names a commit changed after it. */
const FOLLOW_FORMAT = '--format=%x1e%H%x1f%T%x1f%P%x1f%an%x1f%ae%x1f%ad%x1f%cn%x1f%ce%x1f%cd%x1f%B%x1d';

/** Paths of a `-z` listing. */
const zList = (out: string) => out.split('\0').filter(Boolean);

/** `diff-tree --raw -z` (with renames where `-M`): each change. */
function parseRaw(fields: string[], start = 0): { changes: Change[]; next: number } {
  const changes: Change[] = [];
  let i = start;
  while (i < fields.length) {
    const m = /^:(\d{6}) (\d{6}) ([0-9a-f]+) ([0-9a-f]+) ([A-Z])\d*$/.exec(fields[i]!);
    if (!m) break;
    const entry = (mode: string, oid: string): Entry | null => (/^0+$/.test(mode) ? null : { mode, oid });
    const renamed = m[5] === 'R' || m[5] === 'C';
    const path = fields[i + (renamed ? 2 : 1)]!;
    const change: Change = { path, old: entry(m[1]!, m[3]!), new: entry(m[2]!, m[4]!) };
    if (renamed) change.from = fields[i + 1]!;
    changes.push(change);
    i += renamed ? 3 : 2;
  }
  return { changes, next: i };
}

/**
 * One git that keeps running, reading objects by id (`cat-file --batch`): each
 * ask a line, each answer its header and bytes, in order. Started when first
 * asked, started again if it stops; holds nothing open while nothing is asked,
 * so it never keeps the process from ending.
 */
class ObjectReader {
  private child: Program | null = null;
  private waiting: { name: string; done(v: { type: string; data: Buffer } | null): void; fail(e: Error): void }[] = [];
  private buf: Buffer = Buffer.alloc(0);

  constructor(private readonly git: TestGit) {}

  read(names: string[]): Promise<({ type: string; data: Buffer } | null)[]> {
    if (!names.length) return Promise.resolve([]);
    const child = this.started();
    const answers = names.map((name) => new Promise<{ type: string; data: Buffer } | null>((done, fail) => this.waiting.push({ name, done, fail })));
    this.hold(true);
    child.stdin.write(`${names.join('\n')}\n`);
    return Promise.all(answers);
  }

  private started(): Program {
    if (this.child) return this.child;
    const child = this.git.start(['cat-file', '--batch']);
    this.child = child;
    this.buf = Buffer.alloc(0);
    child.stdout.on('data', (d: Buffer) => this.take(d));
    child.stderr.resume();
    child.stdin.on('error', () => undefined);
    const gone = (why: Error) => {
      if (this.child !== child) return;
      this.child = null;
      for (const w of this.waiting.splice(0)) w.fail(why);
    };
    child.on('error', gone);
    child.on('close', () => gone(new Error('git cat-file stopped')));
    return child;
  }

  private take(d: Buffer): void {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.waiting.length) {
      const nl = this.buf.indexOf(0x0a);
      if (nl < 0) return;
      const header = this.buf.subarray(0, nl).toString('utf8').split(' ');
      if (header.length < 3) {
        this.buf = this.buf.subarray(nl + 1);
        this.waiting.shift()!.done(null);
        continue;
      }
      const size = Number(header[2]);
      if (this.buf.length < nl + 1 + size + 1) return;
      const data = Buffer.from(this.buf.subarray(nl + 1, nl + 1 + size));
      this.buf = this.buf.subarray(nl + 1 + size + 1);
      this.waiting.shift()!.done({ type: header[1]!, data });
    }
    if (!this.waiting.length) this.hold(false);
  }

  /** The process kept running only while something is asked of it. */
  private hold(on: boolean): void {
    const c = this.child;
    if (!c) return;
    for (const h of [c, c.stdin, c.stdout, c.stderr] as unknown as { ref?(): void; unref?(): void }[]) {
      if (on) h.ref?.();
      else h.unref?.();
    }
  }

  close(): void {
    const c = this.child;
    this.child = null;
    if (c) killGroup(c);
    for (const w of this.waiting.splice(0)) w.fail(new Error('closed'));
  }
}

export class ProgramRepository implements Repository {
  private readonly reader: ObjectReader;
  /** The repository merges use (forMerging), made once: it keeps a reader running. */
  private merging: ProgramRepository | null = null;

  /** What the host's program does (fetching, pushing, serving, tidying), as it does it. */
  readonly program: GitProgram;

  constructor(readonly git: TestGit) {
    this.reader = new ObjectReader(git);
    this.program = new GitProgram(git);
  }

  get dir(): string {
    return this.git.dir;
  }

  /** A repository at `dir`, its commits by these (GIT_AUTHOR_NAME and the like). */
  static at(dir: string, env: Record<string, string> = {}): ProgramRepository {
    return new ProgramRepository(new TestGit(dir, env));
  }

  // —— Where it is, and making one ——

  gitDir(): Promise<string> {
    return this.git.gitDir();
  }

  isRepo(): Promise<boolean> {
    return this.git.isRepo();
  }

  isRepoTop(): Promise<boolean> {
    return this.git.isRepoTop();
  }

  async topLevel(): Promise<string | null> {
    const r = await this.git.run(['rev-parse', '--show-toplevel'], { allowFail: true });
    return r.code === 0 ? r.stdout.trim() || null : null;
  }

  async init(branch?: string): Promise<void> {
    await this.git.run(['init', '-q', ...(branch ? [`--initial-branch=${branch}`] : [])]);
  }

  async objectFormat(): Promise<string> {
    return (await this.git.run(['rev-parse', '--show-object-format'], { allowFail: true })).stdout.trim() || 'sha1';
  }

  setAuthor(who: { name: string; email: string }): void {
    this.git.setEnv({ GIT_AUTHOR_NAME: who.name, GIT_AUTHOR_EMAIL: who.email, GIT_COMMITTER_NAME: who.name, GIT_COMMITTER_EMAIL: who.email });
  }

  /** Where the program keeps what it is given by files: a temporary index, blobs to store, the git folder merges use. */
  private async tmpDir(): Promise<string> {
    return join(await this.gitDir(), 'kuraa', 'tmp');
  }

  async forMerging(): Promise<Repository> {
    // Made each time (it copies the repository's shallow list as it is now), kept once.
    const git = await this.git.forMerging(await this.tmpDir());
    let repo = this.merging;
    if (!repo) {
      repo = new ProgramRepository(git);
      this.merging = repo;
    }
    return repo;
  }

  close(): void {
    this.reader.close();
    this.merging?.close();
    this.merging = null;
  }

  // —— Settings ——

  async setting(key: string): Promise<string | null> {
    const r = await this.git.run(['config', '--get', key], { allowFail: true });
    return r.code === 0 ? r.stdout.trim() : null;
  }

  async settings(key: string): Promise<string[]> {
    const r = await this.git.run(['config', '--get-all', key], { allowFail: true });
    return r.code === 0 ? r.stdout.split('\n').map((l) => l.trim()).filter(Boolean) : [];
  }

  async settingsMatching(pattern: string): Promise<[string, string][]> {
    const r = await this.git.run(['config', '-z', '--get-regexp', pattern], { allowFail: true });
    return r.code === 0 ? zList(r.stdout).map((e) => {
      const at = e.indexOf('\n');
      return at < 0 ? [e, ''] : [e.slice(0, at), e.slice(at + 1)];
    }) : [];
  }

  async ownSettings(): Promise<[string, string][]> {
    const r = await this.git.run(['config', '--local', '--list', '-z'], { allowFail: true });
    return r.code === 0 ? zList(r.stdout).map((e) => {
      const at = e.indexOf('\n');
      return [(at < 0 ? e : e.slice(0, at)).toLowerCase(), at < 0 ? '' : e.slice(at + 1).trim()];
    }) : [];
  }

  async setSetting(key: string, value: string): Promise<void> {
    await this.git.run(['config', key, value]);
  }

  async addSetting(key: string, value: string): Promise<void> {
    await this.git.run(['config', '--add', key, value]);
  }

  async unsetSetting(key: string, o: { all?: boolean; value?: string } = {}): Promise<void> {
    await this.git.run(['config', o.all || o.value !== undefined ? '--unset-all' : '--unset', key, ...(o.value !== undefined ? [o.value] : [])], { allowFail: true });
  }

  async remotes(): Promise<string[]> {
    return (await this.git.out(['remote'])).split('\n').filter(Boolean);
  }

  async addRemote(name: string, url: string): Promise<void> {
    await this.git.run(['remote', 'add', name, url]);
  }

  async removeRemote(name: string): Promise<void> {
    await this.git.run(['remote', 'remove', name], { allowFail: true });
  }

  // —— Refs ——

  async resolve(rev: string): Promise<string | null> {
    const r = await this.git.run(['rev-parse', '-q', '--verify', rev], { allowFail: true, env: LITERAL_PATHS });
    return r.code === 0 ? r.stdout.trim() || null : null;
  }

  async commitAt(rev: string): Promise<string | null> {
    // An id: asked of the git kept running (a commit is its own; anything else is asked as git takes it).
    if (ID.test(rev)) {
      const [got] = await this.reader.read([rev]).catch(() => [null]);
      if (got?.type === 'commit') return rev;
    }
    return this.resolve(`${rev}^{commit}`);
  }

  async treeAt(rev: string): Promise<string | null> {
    if (ID.test(rev)) {
      const [got] = await this.reader.read([rev]).catch(() => [null]);
      if (got?.type === 'tree') return rev;
      if (got?.type === 'commit') return parseCommit(rev, got.data).tree;
    }
    return this.resolve(`${rev}^{tree}`);
  }

  objectAt(rev: string, path: string): Promise<string | null> {
    return this.resolve(`${rev}:${path}`);
  }

  async commitsAt(revs: string[]): Promise<(string | null)[]> {
    if (!revs.length) return [];
    // Ids that are commits are their own: asked of the git kept running, all at once.
    if (revs.every((r) => ID.test(r))) {
      const got = await this.reader.read(revs).catch(() => null);
      if (got?.every((g) => g?.type === 'commit')) return revs;
    }
    // One git for all where each names a commit; else one by one, to say which do not.
    const r = await this.git.run(['rev-parse', ...revs.map((x) => `${x}^{commit}`)], { allowFail: true });
    const lines = r.stdout.split('\n').map((l) => l.trim()).filter(Boolean);
    if (r.code === 0 && lines.length === revs.length) return lines;
    return Promise.all(revs.map((x) => this.commitAt(x)));
  }

  async branch(): Promise<string | null> {
    const b = await this.git.branch();
    return b === 'HEAD' ? null : b;
  }

  head(): Promise<string | null> {
    return this.git.head();
  }

  async refs(...prefixes: string[]): Promise<Ref[]> {
    const r = await this.git.run(['for-each-ref', '--format=%(refname)%00%(objectname)', ...prefixes], { allowFail: true });
    return r.stdout.split('\n').filter(Boolean).map((l) => {
      const [name = '', oid = ''] = l.split('\0');
      return { name, oid };
    });
  }

  async setRef(name: string, oid: string, o: { expect?: string | null; reason?: string; mayFail?: boolean } = {}): Promise<boolean> {
    const expect = o.expect === undefined ? [] : [o.expect ?? ''];
    const r = await this.git.run(['update-ref', ...(o.reason ? ['-m', o.reason] : []), name, oid, ...expect], { allowFail: o.mayFail });
    return r.code === 0;
  }

  async deleteRef(name: string, o: { mayFail?: boolean } = {}): Promise<boolean> {
    return (await this.git.run(['update-ref', '-d', name], { allowFail: o.mayFail })).code === 0;
  }

  async setRefs(updates: RefUpdate[], o: { mayFail?: boolean } = {}): Promise<boolean> {
    if (!updates.length) return true;
    const zero = '0'.repeat(updates.find((u) => u.oid)?.oid?.length ?? 40);
    const lines = updates.map((u) => {
      const expect = u.expect === undefined ? '' : ` ${u.expect ?? zero}`;
      return u.oid ? `update ${u.name} ${u.oid}${expect}\n` : `delete ${u.name}${expect}\n`;
    });
    return (await this.git.run(['update-ref', '--stdin'], { input: lines.join(''), allowFail: o.mayFail })).code === 0;
  }

  // —— Objects ——

  async has(rev: string): Promise<boolean> {
    return (await this.git.run(['cat-file', '-e', rev], { allowFail: true, env: LITERAL_PATHS })).code === 0;
  }

  async missing(oids: string[]): Promise<string[]> {
    if (!oids.length) return [];
    const out = await this.git.out(['cat-file', '--batch-check=%(objectname)'], { input: `${oids.join('\n')}\n` });
    return out.split('\n').filter((l) => l.endsWith(' missing')).map((l) => l.split(' ')[0]!);
  }

  async fileAt(rev: string, path: string): Promise<Buffer | null> {
    const r = await this.git.run(['show', `${rev}:${path}`], { allowFail: true });
    return r.code === 0 ? r.bytes : null;
  }

  async read(oid: string): Promise<Buffer> {
    if (ID.test(oid)) {
      const [got] = await this.reader.read([oid]);
      if (got) return got.data;
    }
    return (await this.git.run(['cat-file', 'blob', oid])).bytes;
  }

  async readMany(names: string[]): Promise<Map<string, { type: string; data: Buffer } | null>> {
    const out = new Map<string, { type: string; data: Buffer } | null>();
    const wanted = [...new Set(names)];
    // By id, from the git kept running; a name with a ref or a path in it, from one started now (refs move).
    const ids = wanted.filter((n) => ID.test(n));
    const named = wanted.filter((n) => !ID.test(n) && !/[\n\r]/.test(n));
    const got = await this.reader.read(ids);
    ids.forEach((id, i) => out.set(id, got[i] ?? null));
    if (named.length) {
      const bytes = (await this.git.run(['cat-file', '--batch'], { input: `${named.join('\n')}\n`, allowFail: true })).bytes;
      let at = 0;
      for (const n of named) {
        const nl = bytes.indexOf(0x0a, at);
        if (nl < 0) {
          out.set(n, null);
          continue;
        }
        const header = bytes.subarray(at, nl).toString('utf8').split(' ');
        if (header.length < 3) {
          out.set(n, null);
          at = nl + 1;
          continue;
        }
        const size = Number(header[2]);
        out.set(n, { type: header[1]!, data: Buffer.from(bytes.subarray(nl + 1, nl + 1 + size)) });
        at = nl + 1 + size + 1;
      }
    }
    for (const n of wanted) if (!out.has(n)) out.set(n, null);
    return out;
  }

  async typesOf(oids: string[]): Promise<Map<string, string | null>> {
    const out = new Map<string, string | null>();
    const wanted = [...new Set(oids)].filter((o) => !/[\n\r]/.test(o));
    if (!wanted.length) return out;
    const r = await this.git.run(['cat-file', '--batch-check'], { input: `${wanted.join('\n')}\n`, allowFail: true });
    const lines = r.stdout.split('\n');
    wanted.forEach((oid, i) => {
      const parts = (lines[i] ?? '').split(' ');
      out.set(oid, parts.length >= 3 ? parts[1]! : null);
    });
    return out;
  }

  async commit(rev: string): Promise<Commit | null> {
    const oid = ID.test(rev) ? rev : await this.commitAt(rev);
    if (!oid) return null;
    const raw = await this.rawCommit(oid);
    return raw ? parseCommit(oid, raw) : null;
  }

  async rawCommit(oid: string): Promise<Buffer | null> {
    if (ID.test(oid)) {
      const [got] = await this.reader.read([oid]).catch(() => [null]);
      if (got) return got.type === 'commit' ? got.data : null;
    }
    const r = await this.git.run(['cat-file', 'commit', oid], { allowFail: true });
    return r.code === 0 ? r.bytes : null;
  }

  async commits(revs: string[]): Promise<Commit[]> {
    const oids = revs.every((r) => ID.test(r)) ? revs : (await this.commitsAt(revs)).map((o, i) => o ?? revs[i]!);
    const got = await this.reader.read(oids.filter((o) => ID.test(o)));
    const byId = new Map(oids.filter((o) => ID.test(o)).map((o, i) => [o, got[i]]));
    return oids.flatMap((o) => {
      const g = byId.get(o);
      return g && g.type === 'commit' ? [parseCommit(o, g.data)] : [];
    });
  }

  async list(rev: string, o: { recursive?: boolean; paths?: string[]; sizes?: boolean; mayFail?: boolean } = {}): Promise<TreeEntry[]> {
    const out: TreeEntry[] = [];
    const ask = async (paths: string[]) => {
      const r = await this.git.run(['-c', 'core.precomposeunicode=false', 'ls-tree', '-z', '--full-tree', ...(o.recursive ? ['-r'] : []), ...(o.sizes ? ['--long'] : []), rev, ...(paths.length ? ['--', ...paths] : [])], {
        allowFail: true,
        env: LITERAL_PATHS,
      });
      if (r.code !== 0) {
        if (o.mayFail) return;
        throw new Error(`git ls-tree ${rev} failed: ${r.stderr.trim()}`);
      }
      for (const line of zList(r.stdout)) {
        const m = /^(\d{6}) (\w+) ([0-9a-f]+)(?: +(-|\d+))?\t(.*)$/s.exec(line);
        if (!m) continue;
        const e: TreeEntry = { mode: m[1]!, type: m[2] as TreeEntry['type'], oid: m[3]!, path: m[5]! };
        if (m[4] && m[4] !== '-') e.size = Number(m[4]);
        out.push(e);
      }
    };
    // In batches: a command line has its limits.
    if (o.paths?.length) for (let i = 0; i < o.paths.length; i += 500) await ask(o.paths.slice(i, i + 500));
    else if (!o.paths) await ask([]);
    return out;
  }

  writeBlob(bytes: Buffer | string): Promise<string> {
    return this.git.out(['hash-object', '-w', '--stdin'], { input: bytes });
  }

  writeObject(type: 'blob' | 'tree' | 'commit' | 'tag', data: Buffer): Promise<string> {
    return this.git.out(['hash-object', '-w', '--literally', '-t', type, '--stdin'], { input: data });
  }

  async writeBlobs(contents: (Buffer | string)[]): Promise<string[]> {
    if (!contents.length) return [];
    const tmpDir = await this.tmpDir();
    await mkdir(tmpDir, { recursive: true });
    const dir = join(tmpDir, `blobs-${process.pid}-${randomBytes(4).toString('hex')}`);
    await mkdir(dir);
    try {
      const paths = contents.map((_, i) => join(dir, String(i)));
      await Promise.all(contents.map((t, i) => writeFile(paths[i]!, t)));
      // --no-filters: the bytes as they are, whatever attributes say.
      const ids = (await this.git.out(['hash-object', '-w', '--no-filters', '--stdin-paths'], { input: `${paths.join('\n')}\n` })).split('\n');
      if (ids.length !== contents.length) throw new Error('git stored fewer files than it was given');
      return ids;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  async hashFiles(paths: string[]): Promise<(string | null)[]> {
    if (!paths.length) return [];
    const r = await this.git.run(['hash-object', '--no-filters', '--stdin-paths'], { input: `${paths.join('\n')}\n`, allowFail: true });
    const ids = r.stdout.split('\n');
    return paths.map((_, i) => (ID.test(ids[i]?.trim() ?? '') ? ids[i]!.trim() : null));
  }

  async writeTree(from: string | null, edits: Map<string, Entry | null>): Promise<string> {
    if (from && !edits.size) return from;
    const sorted = [...edits].sort(([a], [b]) => byCodeUnit(a, b));
    const zero = '0'.repeat(from?.length ?? (await this.emptyTree()).length);
    // Taken out first, so a file may become a folder or one a file.
    const lines = [
      ...sorted.filter(([, e]) => !e).map(([path]) => `0 ${zero}\t${path}`),
      ...sorted.filter(([, e]) => e).map(([path, e]) => `${e!.mode} ${e!.oid} 0\t${path}`),
    ];
    const tmpDir = await this.tmpDir();
    await mkdir(tmpDir, { recursive: true });
    const index = join(tmpDir, `index-${process.pid}-${randomBytes(4).toString('hex')}`);
    const env = { GIT_INDEX_FILE: index };
    try {
      if (from) await this.git.run(['read-tree', from], { env });
      else await this.git.run(['read-tree', '--empty'], { env });
      // NUL-separated: a path may hold a newline.
      if (lines.length) await this.git.run(['update-index', '-z', '--add', '--index-info'], { env, input: `${lines.join('\0')}\0` });
      return await this.git.out(['write-tree'], { env });
    } finally {
      await rm(index, { force: true });
    }
  }

  emptyTree(): Promise<string> {
    return this.git.out(['hash-object', '-t', 'tree', '-w', '--stdin'], { input: '' });
  }

  async writeCommit(o: { tree: string; parents: string[]; message: string; author?: Signature; committer?: Signature; sign?: (raw: Buffer) => Buffer | Promise<Buffer>; gitSigns?: boolean }): Promise<string> {
    const who = (s: Signature | undefined, role: 'AUTHOR' | 'COMMITTER'): Record<string, string> => (s ? {
      [`GIT_${role}_NAME`]: s.name, [`GIT_${role}_EMAIL`]: s.email, [`GIT_${role}_DATE`]: `@${s.time} ${s.zone}`,
    } : {});
    const unsigned = await this.git.out(['commit-tree', ...(o.gitSigns === false ? ['--no-gpg-sign'] : []), o.tree, ...o.parents.flatMap((p) => ['-p', p]), '-F', '-'], {
      input: o.message,
      env: { ...who(o.author, 'AUTHOR'), ...who(o.committer, 'COMMITTER') },
    });
    if (!o.sign) return unsigned;
    const raw = await this.rawCommit(unsigned);
    if (!raw) throw new Error(`git has no commit ${unsigned}`);
    return this.writeRawCommit(await o.sign(raw));
  }

  writeRawCommit(raw: Buffer): Promise<string> {
    return this.git.out(['hash-object', '-t', 'commit', '-w', '--stdin'], { input: raw });
  }

  async commitFiles(o: CommitFiles): Promise<{ commit: string; tree: string } | null> {
    return commitFiles(this, (paths, s) => this.stagedFiles(paths, s), o);
  }

  /** commitFiles' staging (commit-files.ts, Stager), by git's own: `add -A` into the index, or into one of its own read from `base` (forced, where ignored). */
  private async stagedFiles(paths: string[], o: { own: boolean; base: string | null }): Promise<Map<string, Entry>> {
    const listed = async (env: Record<string, string>) => {
      const out = new Map<string, Entry>();
      const whole = paths.some((p) => !p || p === '.');
      const r = await this.git.run(['ls-files', '-s', '-z', ...(whole ? [] : ['--', ...paths])], { env: { ...env, ...LITERAL_PATHS } });
      for (const line of zList(r.stdout)) {
        const m = /^(\d{6}) ([0-9a-f]+) (\d)\t(.*)$/s.exec(line);
        if (m && m[3] === '0') out.set(m[4]!, { mode: m[1]!, oid: m[2]! });
      }
      return out;
    };
    if (o.own) {
      await this.git.stage(paths);
      return listed({});
    }
    const tmpDir = await this.tmpDir();
    await mkdir(tmpDir, { recursive: true });
    const index = join(tmpDir, `files-index-${process.pid}-${randomBytes(4).toString('hex')}`);
    const env = { GIT_INDEX_FILE: index };
    try {
      await this.git.run(o.base ? ['read-tree', o.base] : ['read-tree', '--empty'], { env });
      const present = paths.filter((p) => existsExactly(resolve(this.dir, p)));
      const gone = paths.filter((p) => !present.includes(p));
      if (gone.length) await this.git.run(['rm', '-r', '-q', '--cached', '--ignore-unmatch', '--', ...gone], { env: { ...env, ...LITERAL_PATHS } });
      const nested = nestedRepos(this.dir, present);
      const mine = present.filter((p) => !nested.includes(p.replace(/\/+$/, '')));
      if (mine.length) await this.git.run(['add', '-A', '-f', '--', ...mine.map((p) => `:(literal)${p}`), ...nested.map((n) => `:(exclude,literal)${n}`)], { env });
      return await listed(env);
    } finally {
      await rm(index, { force: true });
    }
  }

  async zip(tree: string, prefix: string): Promise<Buffer> {
    return (await this.git.run(['archive', '--format=zip', `--prefix=${prefix}/`, tree])).bytes;
  }

  async size(): Promise<number | null> {
    const r = await this.git.run(['count-objects', '-v'], { allowFail: true });
    if (r.code !== 0) return null;
    const kib = (key: string) => Number(new RegExp(`^${key}: (\\d+)$`, 'm').exec(r.stdout)?.[1] ?? 0);
    return (kib('size') + kib('size-pack')) * 1024;
  }

  // —— History ——

  async isAncestor(a: string, b: string): Promise<boolean> {
    return (await this.git.run(['merge-base', '--is-ancestor', a, b], { allowFail: true })).code === 0;
  }

  async mergeBases(first: string, others: string[]): Promise<string[]> {
    const r = await this.git.run(['merge-base', '--all', first, ...others], { allowFail: true });
    return r.stdout.split('\n').map((s) => s.trim()).filter(Boolean).sort(byCodeUnit);
  }

  async mergeBase(a: string, b: string): Promise<string | null> {
    return (await this.git.run(['merge-base', a, b], { allowFail: true })).stdout.trim() || null;
  }

  private logArgs(o: LogOptions): string[] {
    return [
      ...(o.max !== undefined ? ['-n', String(o.max)] : []),
      ...(o.merges === 'only' ? ['--merges'] : o.merges === 'none' ? ['--no-merges'] : []),
      ...(o.since ? [`--since=${o.since.toISOString()}`] : []),
      ...(o.grep ? [`--grep=${o.grep}`] : []),
      ...(o.deleted ? ['--diff-filter=D'] : []),
      ...(o.added ? ['--diff-filter=A'] : []),
      ...o.from,
      ...(o.not?.length ? ['--not', ...o.not] : []),
      '--',
      ...(o.paths ?? []),
    ];
  }

  async log(o: LogOptions): Promise<Commit[]> {
    const r = await this.git.run(['log', '--date=raw', LOG_FORMAT, ...this.logArgs(o)], { allowFail: true, env: LITERAL_PATHS });
    return r.code === 0 ? parseLogged(r.stdout) : [];
  }

  async fileLog(rev: string, path: string, o: { max?: number } = {}): Promise<(Commit & { path: string })[]> {
    // --follow crosses renames; the path each commit had the file at follows its record (--name-only).
    const r = await this.git.run(['log', rev, '--follow', ...(o.max !== undefined ? ['-n', String(o.max)] : []), '--name-only', '--date=raw', FOLLOW_FORMAT, '--', path], {
      allowFail: true,
      env: LITERAL_PATHS,
    });
    if (r.code !== 0) return [];
    return r.stdout.split('\x1e').filter((x) => x.trim()).flatMap((entry) => {
      const end = entry.lastIndexOf('\x1d');
      const [c] = parseLogged(end < 0 ? entry : entry.slice(0, end));
      if (!c) return [];
      const names = end < 0 ? [] : entry.slice(end + 1).split('\n').map((n) => n.trim()).filter(Boolean);
      return [{ ...c, path: names.pop() ?? path }];
    });
  }

  async walk(from: string[], not: string[] = []): Promise<{ oid: string; parents: string[] }[]> {
    const r = await this.git.run(['rev-list', '--topo-order', '--reverse', '--parents', ...from, ...(not.length ? ['--not', ...not] : [])], { allowFail: true });
    return r.stdout.split('\n').filter(Boolean).map((l) => {
      const [oid = '', ...parents] = l.split(' ');
      return { oid, parents };
    });
  }

  async count(o: LogOptions): Promise<number> {
    const r = await this.git.run(['rev-list', '--count', ...this.logArgs(o)], { allowFail: true, env: LITERAL_PATHS });
    return r.code === 0 ? Number(r.stdout.trim()) || 0 : 0;
  }

  async roots(): Promise<string[]> {
    const r = await this.git.run(['rev-list', '--max-parents=0', 'HEAD'], { allowFail: true });
    return r.code === 0 ? r.stdout.split('\n').map((l) => l.trim()).filter(Boolean) : [];
  }

  async changes(from: string | null, to: string, o: { renames?: boolean } = {}): Promise<Change[]> {
    if (from === to) return [];
    const r = await this.git.run(['diff-tree', '-r', '-z', '--raw', '--no-abbrev', o.renames ? '-M' : '--no-renames', from ?? (await this.emptyTree()), to]);
    return parseRaw(r.stdout.split('\0')).changes;
  }

  async changesOf(commits: string[], o: { renames?: boolean } = {}): Promise<Map<string, Change[]>> {
    const out = new Map<string, Change[]>();
    const ids = [...new Set(commits)].filter((c) => ID.test(c));
    if (!ids.length) return out;
    const r = await this.git.run(['diff-tree', '-r', '-z', '--raw', '--no-abbrev', '--root', o.renames ? '-M' : '--no-renames', '--stdin'], { input: `${ids.join('\n')}\n`, allowFail: true });
    const fields = r.stdout.split('\0');
    let i = 0;
    while (i < fields.length) {
      const id = fields[i]!.trim();
      if (!ID.test(id)) {
        i++;
        continue;
      }
      const { changes, next } = parseRaw(fields, i + 1);
      out.set(id, [...(out.get(id) ?? []), ...changes]);
      i = next;
    }
    for (const id of ids) if (!out.has(id)) out.set(id, []);
    return out;
  }

  // —— Working tree and index ——

  async files(o: { tracked?: boolean; others?: boolean; paths?: string[]; pattern?: string } = {}): Promise<string[]> {
    if (o.paths && !o.paths.length) return [];
    const r = await this.git.run([
      'ls-files', ...(o.tracked !== false ? ['--cached'] : []), ...(o.others ? ['--others', '--exclude-standard'] : []), '-z',
      ...(o.paths ? ['--', ...o.paths] : o.pattern ? ['--', o.pattern] : []),
    ], { allowFail: true, env: o.paths ? LITERAL_PATHS : {} });
    return r.code === 0 ? zList(r.stdout) : [];
  }

  async status(o: { quiet?: boolean; paths?: string[] } = {}): Promise<Status[]> {
    if (o.paths && !o.paths.length) return [];
    const paths = o.paths && !o.paths.includes('') ? ['--', ...o.paths] : [];
    const r = await this.git.run([...(o.quiet ? ['--no-optional-locks'] : []), 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames', ...paths], { allowFail: true, env: paths.length ? LITERAL_PATHS : {} });
    if (r.code !== 0) throw new Error(`git status failed: ${r.stderr}`);
    return zList(r.stdout).map((e) => ({ code: e.slice(0, 2), path: e.slice(3) }));
  }

  stage(paths: string[]): Promise<void> {
    return this.git.stage(paths);
  }

  async unstage(paths: string[]): Promise<void> {
    if (!paths.length) return;
    await this.git.run(['rm', '--cached', '-r', '-q', '--ignore-unmatch', '--', ...paths], { allowFail: true, env: LITERAL_PATHS });
  }

  async ignoredOf(paths: string[]): Promise<string[]> {
    if (!paths.length) return [];
    // As libgit2's isPathIgnored: by the ignore files alone, whatever the index holds.
    const r = await this.git.run(['check-ignore', '-z', '--stdin', '--no-index'], { input: paths.join('\0') + '\0', allowFail: true, env: LITERAL_PATHS });
    return r.stdout.split('\0').filter(Boolean);
  }

  indexTree(): Promise<string> {
    return this.git.out(['write-tree']);
  }

  async checkoutFiles(rev: string, paths: string[]): Promise<void> {
    if (!paths.length) return;
    await this.git.run(['checkout', rev, '--', ...paths], { allowFail: true, env: LITERAL_PATHS });
  }

  async checkoutBranch(branch: string, start: string): Promise<void> {
    await this.git.run(['checkout', '-q', '-B', branch, start]);
  }

  async fastForward(commit: string): Promise<{ ok: boolean; said: string }> {
    const r = await this.git.run(['merge', '--ff-only', '-q', commit], { allowFail: true });
    return { ok: r.code === 0, said: (r.stderr || r.stdout).trim() };
  }

  async commitAll(message: string): Promise<void> {
    await this.git.stage(['.']);
    await this.git.run(['commit', '-q', '--allow-empty', '-m', message]);
  }

  // —— Other computers ——

  fetch(remote: string, refspecs: string[], o: NetworkOptions & { prune?: boolean; checkObjects?: boolean } = {}): Promise<NetworkResult> {
    return this.program.fetch(remote, refspecs, o);
  }

  push(remote: string, refspecs: string[], o: NetworkOptions = {}): Promise<NetworkResult> {
    return this.program.push(remote, refspecs, o);
  }

  writePackLeaving(): Promise<PackLeaving> {
    return Promise.reject(new Error('git pack-objects names no file it leaves out (0769): the libgit2 repository alone writes such a pack'));
  }

  /** None: the git program's packs are written whole, binary files with the rest (the libgit2 repository alone leaves them out, 0868). */
  binaryFiles(): Promise<{ oid: string; path: string; size: number }[]> {
    return Promise.resolve([]);
  }

  async writePack(want: string[], have: string[], file: string, o: { thin?: boolean; leave?: string[] } = {}): Promise<number> {
    // None left out: its binaryFiles names none (the libgit2 repository alone leaves them out, 0868, 1000 S3).
    if (o.leave?.length) throw new Error('git pack-objects leaves out no object named: the libgit2 repository alone writes such a pack');
    // --revs: what the wants reach, less what the haves do; thin where there are haves (a file changed sent as a delta
    // of the version they have), as libgit2's writes one (0073's spike). Into the file as git writes it.
    const child = this.git.start(['pack-objects', '--revs', '--stdout', '--delta-base-offset', ...(have.length && o.thin !== false ? ['--thin'] : []), '-q']);
    let said = '';
    child.stderr.on('data', (d: Buffer) => (said += d.toString()));
    const out = createWriteStream(file);
    const written = pipeline(child.stdout, out);
    const exited = new Promise<number | null>((ok, fail) => {
      child.on('error', fail);
      child.on('close', ok);
    });
    child.stdin.end(`${[...want, ...have.map((h) => `^${h}`)].join('\n')}\n`);
    const [code] = await Promise.all([exited, written]);
    if (code !== 0) throw new Error(`git pack-objects failed (${code}): ${said.trim()}`);
    return (await stat(file)).size;
  }

  async takePack(chunks: AsyncIterable<Uint8Array>): Promise<void> {
    // A thin pack's bases taken from this repository's objects (a quarantine's, through its alternates) and written
    // into the pack, as libgit2's indexer does: the pack then holds all it needs.
    const child = this.git.start(['index-pack', '--stdin', '--fix-thin']);
    let said = '';
    child.stderr.on('data', (d: Buffer) => (said += d.toString()));
    child.stdout.resume();
    const done = new Promise<number | null>((ok, fail) => {
      child.on('error', fail);
      child.on('close', ok);
    });
    // It may stop reading (a pack it refuses): what is left is not written.
    child.stdin.on('error', () => undefined);
    try {
      for await (const chunk of chunks) {
        if (!child.stdin.write(chunk)) await new Promise<void>((ok) => child.stdin.once('drain', ok).once('close', ok));
        if (child.stdin.destroyed) break;
      }
      child.stdin.end();
    } catch (e) {
      // Stopped, and waited for: it writes nothing more where the pack was to go once this says it failed.
      child.kill();
      await done.catch(() => undefined);
      throw e;
    }
    const code = await done;
    if (code !== 0) throw new Error(`git index-pack refused the pack: ${said.trim()}`);
  }

  quarantine(o?: { alone?: boolean }): Promise<Quarantine> {
    return quarantineOf(this, (dir) => ProgramRepository.at(dir), o);
  }

  async unpack(ids: string[], from: Repository): Promise<void> {
    // By git's own: packed again from the quarantine, whole, and unpacked here.
    const pack = execFileSync('git', ['--git-dir', await from.gitDir(), 'pack-objects', '--stdout', '-q'], { input: `${ids.join('\n')}\n`, maxBuffer: 1 << 30 });
    await this.git.run(['unpack-objects', '-q'], { input: pack });
  }

  async stopTidying(): Promise<void> {
    this.program.stopTidying();
  }

  tidy(): Promise<boolean> {
    return this.program.tidy();
  }

  async keepOnly(keep: string[], o: { graceMs?: number } = {}): Promise<KeptOnly> {
    // As Kuraa's own housekeeping does it (0956), with git's pack-objects.
    const objects = join(await this.gitDir(), 'objects');
    const dir = this.dir;
    return keepOnlyObjects({
      objects,
      keep: new Set(keep),
      graceMs: o.graceMs ?? 60 * 60_000,
      write: (some) => some.length
        ? `pack-${execFileSync('git', ['pack-objects', '-q', join(objects, 'pack', 'pack')], { cwd: dir, input: `${some.join('\n')}\n`, encoding: 'utf8' }).trim()}`
        : null,
    });
  }

  async objectIds(): Promise<string[]> {
    return allIds(join(await this.gitDir(), 'objects'));
  }

  async dropVersions(ids: string[]): Promise<number> {
    // As Kuraa's own housekeeping does it (0756), with git's pack-objects and index-pack.
    const objects = join(await this.gitDir(), 'objects');
    const dir = this.dir;
    return dropObjects({
      objects,
      drop: new Set(ids),
      write: (some) => some.length
        ? `pack-${execFileSync('git', ['pack-objects', '-q', join(objects, 'pack', 'pack')], { cwd: dir, input: `${some.join('\n')}\n`, encoding: 'utf8' }).trim()}`
        : null,
    }).dropped;
  }

  serveHttp(env: Record<string, string>, o: { hooks: string }): Served {
    return this.program.serveHttp(env, o);
  }
}

