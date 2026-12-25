// What a pack from another device brings, checked as git checks what a fetch brings (0136: fetch.fsckObjects,
// its errors), now that a device may take a pack in itself (packs.ts, 0227) rather than through git's fetch:
// a tree with an entry that would write outside its folder or into `.git` (`..`, `.git` however a file system
// spells it), a `.gitmodules` that would run a command, a tree or commit that is not what git writes. As 0136
// does, what old histories made by other programs hold and hosting sites take is let through: a file mode written
// with zeros before it, a time zone or a date written oddly.
//
// Checked is everything the new refs reach that the device did not have: their commits, and the trees and
// `.gitmodules` of each. A pack that fails is not taken: no ref is set to anything it brought.
import type { Repository } from '../repository.js';
import { unnameable } from '../base/files.js';
import { saidByPeer } from './said.js';

/** Code points HFS+ ignores in a name, so that `.g‌it` is `.git` there (git's is_hfs_dotgit). */
const HFS_IGNORED = /[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g;

/** Whether a tree entry's name is one some file system takes for `name` (`.git`, `.gitmodules`), as git's fsck asks. */
function isSpelledAs(entry: string, name: '.git' | '.gitmodules', short: RegExp): boolean {
  // HFS+: case and ignorable code points do not count.
  if (entry.replace(HFS_IGNORED, '').toLowerCase() === name) return true;
  // NTFS: a backslash parts a name; trailing spaces and dots, and an `::$INDEX_ALLOCATION` stream, do not count; and
  // the short 8.3 name (`git~1`, `gi7eba~1`).
  for (const part of entry.split('\\')) {
    const bare = part.replace(/::\$index_allocation$/i, '').replace(/[. ]+$/, '').toLowerCase();
    if (bare === name || short.test(part)) return true;
  }
  return false;
}

const isDotgit = (name: string) => isSpelledAs(name, '.git', /^git~[1-4]$/i);
const isDotgitmodules = (name: string) => isSpelledAs(name, '.gitmodules', /^(gi7eba|gitmod)~[1-4]$/i);

/** A mode as a tree writes one: octal digits. Which modes git writes is a warning in its fsck, not an error: not checked. */
const MODE = /^[0-7]{5,7}$/;

/**
 * Whether a mode says a folder, a link or a submodule as git writes one, or a file. Git reads a mode by its number, so
 * `0040000` or `40755` is a folder to it, and `0120000` a link; here each is known by how git writes it (a folder's with
 * the zero before it that old programs wrote, 0136), and one written otherwise would be taken for a file: what is in the
 * folder never looked at, the link let past the gate. Git writes none.
 */
function plainMode(mode: string): boolean {
  const type = parseInt(mode, 8) & 0o170000;
  if (type === 0o040000) return mode === '40000' || mode === '040000';
  if (type === 0o120000) return mode === '120000';
  return type !== 0o160000 || mode === '160000';
}

/**
 * An entry of a tree as stored. `bytes`: its name's own, where they are not UTF-8 (a name in an older encoding, from a
 * history made elsewhere), whose `name` is then only how it reads (U+FFFD for what is not): written back as they were
 * (1000 A16), never as the name reads.
 */
export interface StoredEntry { mode: string; name: string; oid: string; bytes?: Buffer }

/** A tree's entries, read from its object, or the problem with it. */
export function readTree(data: Buffer, idBytes = 20): StoredEntry[] | string {
  const out: StoredEntry[] = [];
  let i = 0;
  while (i < data.length) {
    const sp = data.indexOf(0x20, i);
    const nul = sp < 0 ? -1 : data.indexOf(0, sp);
    if (sp < 0 || nul < 0 || nul + 1 + idBytes > data.length) return 'a tree git cannot read';
    const name = data.toString('utf8', sp + 1, nul);
    const entry: StoredEntry = { mode: data.toString('latin1', i, sp), name, oid: data.toString('hex', nul + 1, nul + 1 + idBytes) };
    // A name that is not UTF-8 keeps its bytes (a copy: not the whole tree's held by it).
    if (name.includes('\uFFFD') && !Buffer.from(name, 'utf8').equals(data.subarray(sp + 1, nul))) entry.bytes = Buffer.from(data.subarray(sp + 1, nul));
    out.push(entry);
    i = nul + 1 + idBytes;
  }
  return out;
}

const isFolder = (e: StoredEntry) => e.mode === '40000' || e.mode === '040000';

/**
 * The order git keeps a tree's entries in: by the name's bytes, a folder's as if it ended in a slash. Its own bytes, for
 * a name that is not UTF-8 (1000 A16): as it reads (U+FFFD, `ef bf bd`), it could come elsewhere among the others, and a
 * tree git wrote was taken for one out of order.
 */
function sortKey(e: StoredEntry): Buffer {
  const name = e.bytes ?? Buffer.from(e.name, 'utf8');
  return isFolder(e) ? Buffer.concat([name, Buffer.from('/')]) : name;
}

/**
 * A name a tree from another device holds, as a problem says it (0966): in quotes, its control characters made spaces and
 * cut short (saidByPeer), so that a name never adds a line to the log, nor anything to what reads the log.
 */
const shown = (name: string) => `“${saidByPeer(name, 100)}”`;

/** What is wrong with a tree, or null (git's fsck_tree, its errors; a backslash as git's under core.protectNTFS). */
export function treeProblem(data: Buffer, idBytes = 20): string | null {
  const entries = readTree(data, idBytes);
  if (typeof entries === 'string') return entries;
  let before: StoredEntry | null = null;
  // Where a name is not UTF-8, two may read the same though git tells them apart: refused as one there twice, wherever
  // they stand, as the rules, the rooms and the pages know a file by its path as it reads, and would see one of the two.
  const read = entries.some((e) => e.bytes) ? new Set<string>() : null;
  for (const e of entries) {
    if (!e.name) return 'a tree with an entry without a name';
    if (e.name.includes('/')) return `a tree with an entry named with a slash (${shown(e.name)})`;
    if (e.name === '.' || e.name === '..') return `a tree with an entry named ${e.name}`;
    if (isDotgit(e.name)) return `a tree with an entry named as .git (${shown(e.name)})`;
    // A backslash or a control character (0966, base/files.ts unnameable): no file made in the app has one, Windows takes
    // a backslash for a folder's separator, and a new line would split a log line.
    if (unnameable(e.name)) return `a tree with an entry named with a backslash or a control character (${shown(e.name)})`;
    if (!MODE.test(e.mode)) return `a tree with an entry whose mode is not a number (${shown(e.name)})`;
    if (!plainMode(e.mode)) return `a tree with an entry whose mode is not as git writes it (${shown(e.name)})`;
    if (isDotgitmodules(e.name) && e.mode === '120000') return 'a .gitmodules that is a link';
    if (before) {
      if (before.name === e.name) return `a tree with ${shown(e.name)} twice`;
      if (Buffer.compare(sortKey(before), sortKey(e)) > 0) return 'a tree whose entries are out of order';
    }
    const reads = isFolder(e) ? `${e.name}/` : e.name;
    if (read?.has(reads)) return `a tree with ${shown(e.name)} twice`;
    read?.add(reads);
    before = e;
  }
  return null;
}

/** `Name <email> 1700000000 +0100`, as git's fsck takes one (a time zone written oddly, or no space before the date, let through: 0136). */
function identProblem(line: string, role: string): string | null {
  const lt = line.indexOf('<');
  const gt = line.indexOf('>');
  if (lt < 0 || gt < lt) return `a commit whose ${role} has no email`;
  if (line.slice(0, lt).includes('>') || line.slice(lt + 1, gt).includes('<')) return `a commit whose ${role} is not what git writes`;
  const when = line.slice(gt + 1).trim();
  const m = /^(\d+)/.exec(when);
  if (!m) return `a commit whose ${role} has no date`;
  if (m[1]!.length > 1 && m[1]!.startsWith('0')) return `a commit whose ${role}'s date is written with zeros before it`;
  return null;
}

/** What is wrong with a commit, or null (git's fsck_commit, its errors). */
export function commitProblem(data: Buffer, idBytes = 20): string | null {
  const text = data.toString('utf8');
  const end = text.indexOf('\n\n');
  const lines = (end < 0 ? text : text.slice(0, end)).split('\n');
  const id = new RegExp(`^[0-9a-f]{${idBytes * 2}}$`);
  let i = 0;
  if (!lines[i]?.startsWith('tree ') || !id.test(lines[i]!.slice(5))) return 'a commit without a tree';
  i++;
  while (lines[i]?.startsWith('parent ')) {
    if (!id.test(lines[i]!.slice(7))) return 'a commit with a parent that is not an id';
    i++;
  }
  if (!lines[i]?.startsWith('author ')) return 'a commit without an author';
  const author = identProblem(lines[i]!.slice(7), 'author');
  if (author) return author;
  i++;
  if (lines[i]?.startsWith('author ')) return 'a commit with two authors';
  if (!lines[i]?.startsWith('committer ')) return 'a commit without a committer';
  return identProblem(lines[i]!.slice(10), 'committer');
}

/**
 * What is wrong with a `.gitmodules`, or null (git's fsck_gitmodules): a URL or path starting with a dash (taken
 * for an option), an update that runs a command, a submodule named to reach outside `.git/modules`.
 */
export function gitmodulesProblem(data: Buffer): string | null {
  for (const raw of data.toString('utf8').split(/\r?\n/)) {
    const section = /^\s*\[\s*submodule\s+"(.*)"\s*\]/i.exec(raw);
    if (section && section[1]!.split(/[/\\]/).includes('..')) return 'a .gitmodules naming a submodule with ..';
    const m = /^\s*(url|path|update)\s*=\s*"?(.*?)"?\s*$/i.exec(raw);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!;
    if ((key === 'url' || key === 'path') && value.startsWith('-')) return `a .gitmodules whose ${key} starts with a dash`;
    if (key === 'update' && value.startsWith('!')) return 'a .gitmodules that runs a command on update';
  }
  return null;
}

/** Where a file was first seen: the commit whose snapshot holds it, and its path there. */
export interface FoundAt { commit: string; path: string }

/** What more `checkReached` checks, where asked (0804). */
export interface ReachedCheck {
  /**
   * Each file the new snapshots hold is here too: those that are not given to this, with where each was seen, which
   * says those of them that are not accounted for (left out by the pack and had otherwise, let go of here: 0756, 0769;
   * fetched from a whole copy now). Any it says is a problem.
   */
  blobs?: (absent: string[], where: (oid: string) => FoundAt | undefined) => Promise<string[]>;
  /**
   * Every object the pack holds (`ids`) is one the new tips reach, or was `here` before: a pack of objects nothing
   * reaches would be kept for nothing, fetch after fetch.
   */
  sent?: { ids: string[]; here: Repository };
  /**
   * Each file read whole too (libgit2 checks it against its id as it reads), not only looked for: one that cannot be read
   * is given to `blobs` as one not here (0826: this device's own history checked, where a file may be damaged).
   */
  readBlobs?: boolean;
}

/**
 * The ids of these that `repo` lacks or cannot read (0826): read a few at a time, and one at a time where a few
 * together cannot be, so that one damaged file is told from its neighbours.
 */
export async function unreadableOf(repo: Pick<Repository, 'readMany' | 'missing'>, ids: string[]): Promise<string[]> {
  const missing = new Set(await missingOf(repo, ids));
  const out = [...missing];
  const here = ids.filter((id) => !missing.has(id));
  const unread = async (batch: string[]): Promise<string[] | null> => {
    try {
      const got = await repo.readMany(batch);
      return batch.filter((id) => got.get(id)?.type !== 'blob');
    } catch {
      return null;
    }
  };
  for (let i = 0; i < here.length; i += 50) {
    const batch = here.slice(i, i + 50);
    const bad = await unread(batch);
    if (bad) out.push(...bad);
    else for (const id of batch) out.push(...((await unread([id])) ?? [id]));
  }
  return out;
}

/** The ids of these that `repo` lacks, asked a few thousand at a time. */
async function missingOf(repo: Pick<Repository, 'missing'>, ids: string[]): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < ids.length; i += 5000) out.push(...(await repo.missing(ids.slice(i, i + 5000))));
  return out;
}

/**
 * Whether what the new tips reach, beyond what was here (`known`), is what git would take: null, or the
 * problem. Each commit is read, and each tree its snapshot holds once (a tree seen is not read again), with
 * every `.gitmodules` in them. An object that is not here, or not of its kind, is a problem too: the pack
 * was not whole; and, where asked (`o`), a file not here, or an object sent that nothing reaches.
 */
export async function checkReached(repo: Repository, tips: string[], known: string[], o: ReachedCheck = {}): Promise<string | null> {
  const types = await repo.typesOf(tips);
  for (const t of tips) if (types.get(t) !== 'commit') return `${t} is not a commit here`;
  const commits = await repo.walk(tips, known);
  // Each tree and file seen, with where it first was: a tree, its commit and path; a file, its tree and name in it.
  const seenTrees = new Map<string, FoundAt>();
  const blobs = new Map<string, { tree: string; name: string }>();
  for (let i = 0; i < commits.length; i += 200) {
    const batch = commits.slice(i, i + 200).map((c) => c.oid);
    const read = await repo.readMany(batch);
    let level: string[] = [];
    for (const oid of batch) {
      const got = read.get(oid);
      if (got?.type !== 'commit') return `the commit ${oid} is not here`;
      const problem = commitProblem(got.data);
      if (problem) return `${problem} (${oid})`;
      const root = got.data.toString('latin1', 5, 45);
      if (seenTrees.has(root)) continue;
      seenTrees.set(root, { commit: oid, path: '' });
      level.push(root);
    }
    // The trees, a level at a time, read together.
    while (level.length) {
      const trees = await repo.readMany(level);
      const next: string[] = [];
      const modules: string[] = [];
      for (const oid of level) {
        const got = trees.get(oid);
        if (got?.type !== 'tree') return `the tree ${oid} is not here`;
        const problem = treeProblem(got.data);
        if (problem) return `${problem} (${oid})`;
        const at = seenTrees.get(oid)!;
        for (const e of readTree(got.data) as StoredEntry[]) {
          if (e.mode === '40000' || e.mode === '040000') {
            if (seenTrees.has(e.oid)) continue;
            seenTrees.set(e.oid, { commit: at.commit, path: at.path ? `${at.path}/${e.name}` : e.name });
            next.push(e.oid);
          } else if (e.mode !== '160000') {
            if (!blobs.has(e.oid)) blobs.set(e.oid, { tree: oid, name: e.name });
            if (isDotgitmodules(e.name)) modules.push(e.oid);
          }
        }
      }
      if (modules.length) {
        const files = await repo.readMany(modules);
        for (const oid of modules) {
          const got = files.get(oid);
          if (!got) return `the .gitmodules ${oid} is not here`;
          const problem = gitmodulesProblem(got.data);
          if (problem) return `${problem} (${oid})`;
        }
      }
      level = next;
    }
  }
  if (o.blobs && blobs.size) {
    const absent = o.readBlobs ? await unreadableOf(repo, [...blobs.keys()]) : await missingOf(repo, [...blobs.keys()]);
    const where = (id: string): FoundAt | undefined => {
      const b = blobs.get(id);
      const t = b && seenTrees.get(b.tree);
      return t && { commit: t.commit, path: t.path ? `${t.path}/${b.name}` : b.name };
    };
    const unaccounted = absent.length ? await o.blobs(absent, where) : [];
    if (unaccounted.length) return `the file ${unaccounted[0]} is not here${unaccounted.length > 1 ? `, nor ${unaccounted.length - 1} more` : ''}`;
  }
  if (o.sent) {
    const reached = (id: string) => blobs.has(id) || seenTrees.has(id);
    const walked = new Set(commits.map((c) => c.oid));
    const extra = o.sent.ids.filter((id) => !walked.has(id) && !reached(id));
    const unknown = extra.length ? await missingOf(o.sent.here, extra) : [];
    if (unknown.length) return `${unknown.length} object${unknown.length > 1 ? 's' : ''} sent that nothing it sent reaches (${unknown[0]})`;
  }
  return null;
}
