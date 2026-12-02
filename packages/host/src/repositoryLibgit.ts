// The repository through libgit2 in the host's own process (0221, step 3): es-git's Node-API module with
// Kuraa's additions (@kuraa/git-native). Chosen by KURAA_GIT=libgit2.
//
// What it answers itself: objects (read, listed, written: blobs, trees and commits made by Kuraa, through the
// object database), refs (set where they are what is expected, several at once in one transaction), history
// (walks, logs from and not, merge bases, ancestry) and what differs between trees. Kuraa writes trees and
// commits itself, as git writes them, so their ids are git's.
//
// What it hands to the git program, where the computer has it (`program`), and says it cannot do (NotHere)
// where not: settings, the working tree and index, a log limited to paths or by its messages, renames found by
// likeness, a zip, the network, and serving other devices. Each is for a later step (a phone's own, 0221).
import { realpath } from 'node:fs/promises';
import { isAbsolute, join, resolve as resolvePath } from 'node:path';
import type { Duplex } from 'node:stream';
import type { Libgit, Repository as EsRepository } from '@kuraa/git-native';
import {
  NotHere, parseCommit,
  type Change, type Commit, type Entry, type LogOptions, type NetworkOptions, type NetworkResult, type Quarantine, type Ref, type RefUpdate,
  type Repository, type Served, type Signature, type Status, type TreeEntry,
} from './repository.js';
import type { ProgramRepository } from './repositoryProgram.js';
import { quarantineOf } from './quarantine.js';

const ID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
const TYPES: Record<string, string> = { Blob: 'blob', Tree: 'tree', Commit: 'commit', Tag: 'tag' };

/** A tree's entry as stored: its mode as git writes it (40000 for a folder), its name and object. */
interface Raw { mode: string; name: string; oid: string }

const isTree = (mode: string) => mode === '40000' || mode === '040000';
const typeOf = (mode: string): TreeEntry['type'] => (isTree(mode) ? 'tree' : mode === '160000' ? 'commit' : 'blob');
/** As ls-tree and diff-tree say a mode: six digits. */
const sixDigits = (mode: string) => mode.padStart(6, '0');
/** The order of a tree's entries, as git sorts them: by name's bytes, a folder's name as if it ended in a slash. */
const sortKey = (name: string, mode: string) => Buffer.from(isTree(mode) ? `${name}/` : name, 'utf8');
const byKey = (a: Buffer, b: Buffer) => Buffer.compare(a, b);

/** Bytes from the module as a Buffer: under Bare, Node-API's buffers are plain Uint8Arrays (wrapped, not copied). */
const asBuffer = (b: Uint8Array): Buffer => (Buffer.isBuffer(b) ? b : Buffer.from(b.buffer, b.byteOffset, b.byteLength));

function parseTree(data: Buffer, idBytes: number): Raw[] {
  const out: Raw[] = [];
  let i = 0;
  while (i < data.length) {
    const sp = data.indexOf(0x20, i);
    const nul = data.indexOf(0, sp);
    if (sp < 0 || nul < 0) throw new Error('a tree git cannot read');
    out.push({ mode: data.toString('latin1', i, sp), name: data.toString('utf8', sp + 1, nul), oid: data.toString('hex', nul + 1, nul + 1 + idBytes) });
    i = nul + 1 + idBytes;
  }
  return out;
}

function serializeTree(entries: Raw[]): Buffer {
  const sorted = [...entries].sort((a, b) => byKey(sortKey(a.name, a.mode), sortKey(b.name, b.mode)));
  return Buffer.concat(sorted.flatMap((e) => [Buffer.from(`${isTree(e.mode) ? '40000' : e.mode} ${e.name}\0`, 'utf8'), Buffer.from(e.oid, 'hex')]));
}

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

export class LibgitRepository implements Repository {
  private opened: EsRepository | null = null;
  /** Who commits are by where not said: the environment's (GIT_AUTHOR_NAME and the like), or setAuthor's. */
  private who: Record<'AUTHOR' | 'COMMITTER', { name: string; email: string } | null>;
  private readonly merging = new Map<string, LibgitRepository>();

  constructor(
    private readonly lg: Libgit,
    readonly dir: string,
    private readonly env: Record<string, string> = {},
    /** The git program, where this computer has it: what libgit2 is not asked here is asked of it. */
    readonly program: ProgramRepository | null = null,
  ) {
    const named = (role: string) => (env[`GIT_${role}_NAME`] && env[`GIT_${role}_EMAIL`] ? { name: env[`GIT_${role}_NAME`]!, email: env[`GIT_${role}_EMAIL`]! } : null);
    this.who = { AUTHOR: named('AUTHOR'), COMMITTER: named('COMMITTER') };
  }

  /** The repository, opened once it is one. */
  private async repo(): Promise<EsRepository> {
    if (!this.opened) this.opened = await this.lg.openRepository(this.dir);
    return this.opened;
  }

  /** The git program, for what is not asked of libgit2 here. */
  private other(what: string): Repository {
    if (!this.program) throw new NotHere(what);
    return this.program;
  }

  private idBytes(): number {
    return 20;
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

  async init(branch?: string): Promise<void> {
    await this.other('Making a repository').init(branch);
    this.opened = null;
  }

  async objectFormat(): Promise<string> {
    // libgit2 as built opens only SHA-1 repositories.
    return 'sha1';
  }

  setAuthor(who: { name: string; email: string }): void {
    this.who = { AUTHOR: who, COMMITTER: who };
    this.program?.setAuthor(who);
  }

  async forMerging(tmpDir: string): Promise<Repository> {
    // Objects, refs and history do not depend on settings or attributes; what goes to the git program goes to
    // its repository for merging.
    const program = this.program ? ((await this.program.forMerging(tmpDir)) as ProgramRepository) : null;
    let repo = this.merging.get(tmpDir);
    if (!repo) {
      repo = new LibgitRepository(this.lg, this.dir, this.env, program);
      repo.opened = this.opened;
      repo.who = { ...this.who };
      this.merging.set(tmpDir, repo);
    }
    return repo;
  }

  close(): void {
    this.program?.close();
    for (const r of this.merging.values()) r.close();
    this.merging.clear();
    this.opened = null;
  }

  // —— Settings: the git program's, here ——

  async setting(key: string): Promise<string | null> {
    return this.other('Reading settings').setting(key);
  }

  async settings(key: string): Promise<string[]> {
    return this.other('Reading settings').settings(key);
  }

  async settingsMatching(pattern: string): Promise<[string, string][]> {
    return this.other('Reading settings').settingsMatching(pattern);
  }

  async ownSettings(): Promise<[string, string][]> {
    return this.other('Reading settings').ownSettings();
  }

  async setSetting(key: string, value: string): Promise<void> {
    return this.other('Changing settings').setSetting(key, value);
  }

  async addSetting(key: string, value: string): Promise<void> {
    return this.other('Changing settings').addSetting(key, value);
  }

  async unsetSetting(key: string, o?: { all?: boolean; value?: string }): Promise<void> {
    return this.other('Changing settings').unsetSetting(key, o);
  }

  async remotes(): Promise<string[]> {
    return this.other('Listing remotes').remotes();
  }

  async addRemote(name: string, url: string): Promise<void> {
    return this.other('Adding a remote').addRemote(name, url);
  }

  async removeRemote(name: string): Promise<void> {
    return this.other('Removing a remote').removeRemote(name);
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
    const got = (await this.repo()).odb().find(oid);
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
      const h = (await this.repo()).odb().readHeader(oid);
      return TYPES[h.type] ?? h.type.toLowerCase();
    } catch {
      return null;
    }
  }

  async has(rev: string): Promise<boolean> {
    if (ID.test(rev)) return (await this.repo()).odb().exists(rev);
    return (await this.resolve(rev)) !== null;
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
    return parseTree(got.data, this.idBytes());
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
      const odb = (await this.repo()).odb();
      for (const e of out) if (e.type === 'blob') e.size = odb.readHeader(e.oid).size;
    }
    return out;
  }

  async writeBlob(bytes: Buffer | string): Promise<string> {
    return (await this.repo()).odb().write('Blob', Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes, 'utf8'));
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
    const read = async (oid: string | null): Promise<Folder> => ({ entries: new Map((oid ? await this.tree(oid) : []).map((e) => [e.name, e])), folders: new Map() });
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
    const odb = (await this.repo()).odb();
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
    return (await this.repo()).odb().write('Tree', Buffer.alloc(0));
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

  async writeCommit(o: { tree: string; parents: string[]; message: string; author?: Signature; committer?: Signature; sign?: (raw: Buffer) => Buffer | Promise<Buffer>; gitSigns?: boolean }): Promise<string> {
    // Signed by git's own settings (commit.gpgSign): only the git program does that.
    if (!o.sign && o.gitSigns !== false && this.program && (await this.program.setting('commit.gpgsign'))?.toLowerCase() === 'true') {
      return this.program.writeCommit(o);
    }
    const author = o.author ?? (await this.identity('AUTHOR'));
    const committer = o.committer ?? (await this.identity('COMMITTER'));
    const head = [`tree ${o.tree}`, ...o.parents.map((p) => `parent ${p}`), `author ${signatureLine(author)}`, `committer ${signatureLine(committer)}`];
    const raw = Buffer.from(`${head.join('\n')}\n\n${o.message}`, 'utf8');
    return this.writeRawCommit(o.sign ? await o.sign(raw) : raw);
  }

  async writeRawCommit(raw: Buffer): Promise<string> {
    return (await this.repo()).odb().write('Commit', raw);
  }

  async writeSnapshot(files: { path: string; content?: Buffer; oid?: string }[], o: { message: string; committer: string; time: number }): Promise<string> {
    const edits = new Map<string, Entry | null>();
    for (const f of files) edits.set(f.path, { mode: '100644', oid: f.oid ?? (await this.writeBlob(f.content!)) });
    const tree = await this.writeTree(null, edits);
    // As fast-import makes it: the committer its author too, at UTC.
    const who = `${o.committer} ${o.time} +0000`;
    return this.writeRawCommit(Buffer.from(`tree ${tree}\nauthor ${who}\ncommitter ${who}\n\n${o.message}`, 'utf8'));
  }

  async zip(tree: string, prefix: string): Promise<Buffer> {
    return this.other('Making a zip').zip(tree, prefix);
  }

  async size(): Promise<number | null> {
    return this.program ? this.program.size() : null;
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

  /** Whether a log is libgit2's here: not limited to paths, nor by its messages. */
  private plain(o: LogOptions): boolean {
    return !o.paths?.length && !o.grep && !o.deleted && !o.added;
  }

  async log(o: LogOptions): Promise<Commit[]> {
    if (!this.plain(o)) return this.other('A log of some paths, or by its messages').log(o);
    const out: Commit[] = [];
    if (o.max === 0) return out;
    await this.walkCommits(o, (c) => {
      out.push(c);
      return o.max === undefined || out.length < o.max;
    });
    return out;
  }

  async fileLog(rev: string, path: string, o?: { max?: number }): Promise<(Commit & { path: string })[]> {
    return this.other('A file\'s history through renames').fileLog(rev, path, o);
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
    if (!this.plain(o)) return this.other('Counting the commits of some paths').count(o);
    let n = 0;
    if (o.max === 0) return 0;
    await this.walkCommits(o, () => {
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
    if (o.renames) return this.other('Finding renames by likeness').changes(from, to, o);
    const a = from ? await this.treeAt(from) : null;
    const b = await this.treeAt(to);
    if ((from && !a) || !b) throw new Error(`git has no tree at ${!b ? to : from}`);
    const out: Change[] = [];
    await this.diff(a, b, '', out);
    return out;
  }

  /** What differs between two trees, file by file, in the trees' order (as diff-tree -r says it). */
  private async diff(a: string | null, b: string | null, prefix: string, out: Change[]): Promise<void> {
    if (a === b) return;
    const keyed = (entries: Raw[]) => new Map(entries.map((e) => [sortKey(e.name, e.mode).toString('latin1'), e]));
    const ea = keyed(a ? await this.tree(a) : []);
    const eb = keyed(b ? await this.tree(b) : []);
    const keys = [...new Set([...ea.keys(), ...eb.keys()])].sort((x, y) => byKey(Buffer.from(x, 'latin1'), Buffer.from(y, 'latin1')));
    for (const k of keys) {
      const x = ea.get(k);
      const y = eb.get(k);
      const path = prefix + (x ?? y)!.name;
      if ((x && isTree(x.mode)) || (y && isTree(y.mode))) {
        // Both folders (a key ends in a slash for a folder alone).
        if (x?.oid !== y?.oid) await this.diff(x?.oid ?? null, y?.oid ?? null, `${path}/`, out);
        continue;
      }
      if (x && y && x.oid === y.oid && x.mode === y.mode) continue;
      out.push({ path, old: x ? { mode: sixDigits(x.mode), oid: x.oid } : null, new: y ? { mode: sixDigits(y.mode), oid: y.oid } : null });
    }
  }

  async changesOf(commits: string[], o: { renames?: boolean } = {}): Promise<Map<string, Change[]>> {
    if (o.renames) return this.other('Finding renames by likeness').changesOf(commits, o);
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
      else if (!c.parents.length) out.set(id, await this.changes(null, c.tree));
      else {
        const parent = await this.treeAt(c.parents[0]!);
        out.set(id, parent ? await this.changes(parent, c.tree) : []);
      }
    }
    return out;
  }

  // —— Working tree and index: the git program's, here ——

  async files(o?: { tracked?: boolean; others?: boolean; paths?: string[]; pattern?: string; index?: string }): Promise<string[]> {
    return this.other('Listing the working tree').files(o);
  }

  async status(o?: { quiet?: boolean }): Promise<Status[]> {
    return this.other('Status').status(o);
  }

  async stage(paths: string[], o?: { index?: string }): Promise<void> {
    return this.other('Staging').stage(paths, o);
  }

  async unstage(paths: string[], o?: { index?: string }): Promise<void> {
    return this.other('Unstaging').unstage(paths, o);
  }

  async staged(paths: string[]): Promise<boolean> {
    return this.other('The index').staged(paths);
  }

  async indexTree(o?: { index?: string }): Promise<string> {
    return this.other('The index').indexTree(o);
  }

  async treeWithFiles(base: string | null, paths: string[], tmpDir: string): Promise<string> {
    return this.other('A tree of the working tree\'s files').treeWithFiles(base, paths, tmpDir);
  }

  async checkoutFiles(rev: string, paths: string[]): Promise<void> {
    return this.other('Checking out files').checkoutFiles(rev, paths);
  }

  async checkoutBranch(branch: string, start: string): Promise<void> {
    return this.other('Checking out a branch').checkoutBranch(branch, start);
  }

  async fastForward(commit: string): Promise<{ ok: boolean; said: string }> {
    return this.other('Moving the working tree on').fastForward(commit);
  }

  async commitAll(message: string): Promise<void> {
    return this.other('A first commit of the working tree').commitAll(message);
  }

  // —— Other computers: the git program's ——

  async packFor(want: string[], have: string[]): Promise<Buffer> {
    const repo = await this.repo();
    const walk = repo.revwalk();
    for (const w of want) walk.push(w);
    for (const h of have) walk.hide(h);
    const pb = repo.packBuilder();
    // What the walk reaches, each tree and file with its path (deltas looked for among files of like names).
    pb.insertWalk(walk);
    return asBuffer(pb.writeBuffer());
  }

  async takePack(chunks: AsyncIterable<Uint8Array>): Promise<void> {
    const writer = (await this.repo()).odb().packwriter();
    for await (const chunk of chunks) writer.append(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
    writer.commit();
  }

  quarantine(): Promise<Quarantine> {
    return quarantineOf(this, (dir) => new LibgitRepository(this.lg, dir));
  }

  async unpack(_packFile: string, ids: string[], from: Repository): Promise<void> {
    // Each read from the quarantine's pack and written here, where libgit2 writes an object of its own.
    const odb = (await this.repo()).odb();
    const kinds: Record<string, 'Blob' | 'Tree' | 'Commit' | 'Tag'> = { blob: 'Blob', tree: 'Tree', commit: 'Commit', tag: 'Tag' };
    const got = await from.readMany(ids);
    for (const id of ids) {
      const o = got.get(id);
      const kind = o ? kinds[o.type] : undefined;
      if (!o || !kind) throw new Error(`The pack's ${id} could not be read`);
      if (odb.write(kind, o.data) !== id) throw new Error(`The pack's ${id} is not what it says`);
    }
  }

  async tidy(): Promise<void> {
    // libgit2 does not repack: the git program, where there is one. A phone's packs gathered by Kuraa: still to do.
    await this.program?.tidy();
  }

  async fetch(remote: string, refspecs: string[], o?: NetworkOptions & { prune?: boolean; checkObjects?: boolean }): Promise<NetworkResult> {
    return this.other('Fetching').fetch(remote, refspecs, o);
  }

  async push(remote: string, refspecs: string[], o?: NetworkOptions): Promise<NetworkResult> {
    return this.other('Pushing').push(remote, refspecs, o);
  }

  async serveFetch(stream: Duplex, o: { hidden: string[] }): Promise<void> {
    return this.other('Serving a fetch').serveFetch(stream, o);
  }

  serveHttp(env: Record<string, string>, o: { hooks: string }): Served {
    return this.other('Serving git over HTTP').serveHttp(env, o);
  }
}
