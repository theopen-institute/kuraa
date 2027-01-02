// Merging two commits without touching the working tree, the same way on every
// device (see docs/decisions/0025-merging.md, and 0222: Kuraa's own merges).
//
// Kuraa merges the trees itself, over git's objects: git only stores them and
// says what changed between two trees, which depends on nothing but the trees.
// A file changed on one side is taken from it; changed on both, it is merged by
// its document type (a document by blocks, then words) or the kernel's lines,
// which never fails: a conflict stays in the file with both versions. Files no
// type can merge as text (binary files) keep one version, with the other saved
// beside it. A file one side renamed (the same content under a new name, or a
// move the host recorded) and the other changed, is changed under its new name. The merge commit depends only on the two commits
// merged: its parents in a fixed order, a fixed author, the later of their
// dates, and a message made from them. So two devices merging the same commits
// make the same commit, whichever git they run, and nothing more needs merging.
import { isUtf8 } from 'node:buffer';
import { hashing } from './base/crypto.js';
import type { DocumentType } from '@kuraa-writer/kernel';
import { mergeLines, countMarkers, type MergeResult, type MergeSide } from '@kuraa-writer/kernel/merge';
import type { Entry, Repository } from './repository.js';
import type { GateResult } from './peers/index.js';
import { mergeFeatureFile } from './featureFiles.js';
import { FORMAT_FILE, mergeFormatFile } from './workspaceFormat.js';

export const MERGE_AUTHOR = { name: 'Kuraa', email: 'merge@kuraa.invalid' };

/**
 * Bumped whenever merging two commits can give another result than before:
 * here, or in the kernel's line and word merges. (A type's own merge is
 * covered by its version.) Before bumping it, `pnpm merge-history --against`
 * a run saved from the code before (0247): every merge in Kuraa's history made
 * again, each file held against what was committed.
 */
// 3: files someone may not change keep this side's version (0066, keeps).
// 4: a merge says which version made it (Kuraa-Merge), so others can make it again to check it (0066).
// 5: merges made with no settings or attributes of this computer's or repository's (Repository.forMerging).
// 6: .kuraa/features.json and .kuraa/companions.json merged as JSON (featureFiles.ts), not line by line.
// 7: .kuraa/format.json merged as the union of the names either side requires (workspaceFormat.ts, 0208).
// 8: Kuraa merges the trees itself (0222): every file both sides changed by its type or the kernel's lines, not git's
//    lines first; renames by the same content under a new name, not git's guess by likeness; which git, no matter.
//    A change kept out (0066) is not carried to where the other side moved the file (followRenames). Of types of the
//    same priority for a file, the first by id merges it, not the first registered; the signature names every type.
// 9: a conflict keeps what both started from (0247; lines: git's diff3 style; documents: an original in the
//    conflict block; YAML: a comment); a block one side moved and the other changed is changed where it was moved
//    to; prose rewrapped on one side merges by its words with words changed on the other.
// 10: two names one disk takes for one (the same but for case or Unicode form), one of them new on a side: the one
//    the first side has keeps its name, the other goes beside it (0832, sameOnSomeDisk).
// 11: words both sides put in at one place, one side with more beside them, put in once, not a conflict (0851).
// 12: words one side's version holds whole, with more of its own (more than half its words the other's), the longer's,
//    where there were words before too (0892); and in a document (Pandoc's merge 2), an emptied document deleted, not
//    changed, and blocks both sides put in at one place both kept, beside each other.
// 13: an item there more than once, which the base matched with each side apart takes as a different one on each, no
//    anchor: a change both made alike taken once, not twice (0894).
// 14: a file both sides moved to the same new name is merged from what it was at the old one (1141); a type may be told
//    when each side last changed the file (mergeByTime: a set's file merged by its settings, the later choice kept, 1087);
//    a file one side added in a folder the other moved goes where the folder went (1142).
// 15: a file both sides changed is merged from the latest version both had of it, where they had one alike since their
//    common ancestor, not from the ancestor's (1164, lastAlike).
// 16: a folder kept beside a file that moved goes with it though the move says nothing of it, none being there then (1165).
// 17: a file one side deleted, kept as the other changed it, is kept with what was beside it (1166).
export const MERGE_VERSION = 17;

/**
 * How this device merges, as a short text devices compare: the merge version,
 * and every type it reads files by when merging (`typeFor`), at the version of its
 * merge (`mergeVersion`, its `version` where it gives none: 0428 §8) and its priority, and whether it merges its own way. Not only those that do: a type
 * that claims a file merges it by lines where a type of lower priority would
 * merge it by its own (one device with a format for .md that another lacks).
 * Of types of the same priority the first by id takes a file (TypeRegistry),
 * whatever order they came in. Devices whose signatures differ could merge the
 * same commits differently, so between them only one makes merges (see
 * peers.ts, 0038). Which git a device runs is no part of it (0222): git only
 * stores the objects.
 */
export function mergeSignature(types: DocumentType[], reads?: Readonly<Record<string, string>>): string {
  // `reads` (0888): files a workspace has a type read whatever else claims them (extension → type id), which it then
  // merges as its own: said after that type.
  const also = (t: DocumentType) => {
    const exts = Object.entries(reads ?? {}).filter(([, id]) => id === t.id).map(([e]) => e).sort(byCodeUnit);
    return exts.length ? `+${exts.join('+')}` : '';
  };
  const said = (t: DocumentType) => `${t.id}@${t.mergeVersion ?? t.version}${t.priority ? `^${t.priority}` : ''}${t.merge ? '' : '-lines'}${also(t)}`;
  return [`merge@${MERGE_VERSION}`, ...types.map(said).sort(byCodeUnit)].join(' ');
}

/**
 * What a merge's `Kuraa-Merge` trailer says: the version of merging and, where
 * the signature is given, a short hash of it. Other versions of the types may
 * merge the same commits differently, so peers/gate.ts makes a merge again to
 * check it only where the trailer says what its own would.
 */
export function mergeTrailerValue(signature?: string): string {
  return signature ? `${MERGE_VERSION} ${hashing('sha256').update(signature).digest('hex').slice(0, 12)}` : String(MERGE_VERSION);
}

export interface MergeOptions {
  /** How this device merges (mergeSignature), said in the merge's trailer. */
  signature?: string;
  /** The type that opens a file, to merge it as a document. */
  typeFor(path: string, head: string): DocumentType | undefined;
  /**
   * Who may change what (peers/gate.ts, 0066): files that keep this side's
   * (`x`'s) version, whatever the other side did (path → blob; null: not
   * there), and the changes refused, kept on record in the merge's message. A
   * merge is made even where `y` holds `x`, so the refusal is on record.
   */
  keeps?: Map<string, string | null>;
  refused?: { commit: string; path: string; by: string | null; unsure?: true }[];
}

export interface MergeOutcome {
  /** The commit to move to: one of the two if one contains the other, else the merge. */
  commit: string;
  kind: 'same' | 'fast-forward' | 'merge';
  /** Files that keep conflicts, and how many. */
  conflicts: { path: string; count: number }[];
  /** Copies saved beside files that could not be merged as text. */
  copies: string[];
}

/** A path that differs between two trees: what it was, and what it is (null: not there). */
interface Change { old: Entry | null; new: Entry | null }

/** By code unit, never by locale: orders reach commit messages and trees, which must be the same on every device. */
const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sameEntry = (a: Entry | null | undefined, b: Entry | null | undefined) => (!a && !b) || (!!a && !!b && a.mode === b.mode && a.oid === b.oid);
const isFile = (mode: string) => mode === '100644' || mode === '100755';

/** Not text the host can merge: a NUL early on, or not UTF-8 (a Latin-1 .bib would be corrupted as text). */
const isBinary = (b: Buffer) => b.subarray(0, 8000).includes(0) || !isUtf8(b);

/** A name beside `path` for the other version: notes.conflict-9a41d7b.pdf. */
export function besideName(path: string, commit: string): string {
  const slash = path.lastIndexOf('/');
  const dot = path.lastIndexOf('.');
  const short = commit.slice(0, 7);
  return dot > slash + 1 ? `${path.slice(0, dot)}.conflict-${short}${path.slice(dot)}` : `${path}.conflict-${short}`;
}

/** The files that differ between two trees, by path, no renames: this depends on the trees alone, whichever git says it. */
async function changes(git: Repository, from: string, to: string): Promise<Map<string, Change>> {
  const out = new Map<string, Change>();
  for (const c of await git.changes(from, to)) out.set(c.path, { old: c.old, new: c.new });
  return out;
}

const treeOf = async (git: Repository, commit: string) => {
  const tree = await git.treeAt(commit);
  if (!tree) throw new Error(`git has no commit ${commit}`);
  return tree;
};

/** The best common ancestors of the first commit and the others (all of them at once), in a fixed order. */
const mergeBases = (git: Repository, first: string, others: string[]) => git.mergeBases(first, others);

/** Past this many merges of merge bases inside one another, the first base stands for all of them. */
const MAX_BASE_DEPTH = 16;

/**
 * The tree both sides are merged from: their common ancestor's; where they
 * have several (each side merged the other's work at another point), those
 * merged together first, as git's own merges do, in order of their ids.
 */
async function baseTree(git: Repository, commits: string[], ctx: MergeContext, depth = 0): Promise<string> {
  if (!commits.length) return git.emptyTree();
  let tree = await treeOf(git, commits[0]!);
  if (depth > MAX_BASE_DEPTH) return tree;
  for (let i = 1; i < commits.length; i++) {
    const under = await baseTree(git, await mergeBases(git, commits[i]!, commits.slice(0, i)), ctx, depth + 1);
    const sides: [MergeSide, MergeSide] = [{ by: 'A merge base', commit: commits[0]! }, { by: 'A merge base', commit: commits[i]! }];
    const merged = await mergeTrees(git, under, tree, await treeOf(git, commits[i]!), { typeFor: ctx.typeFor, sides, keeps: new Map(), virtual: true });
    tree = await git.writeTree(merged.from, merged.edits);
  }
  return tree;
}

/**
 * Renames a side made: a file gone from one path and the same content come at
 * another, where that content went from just one path to just one other.
 * Never a guess by likeness: the same commits give the same renames whatever
 * merges them.
 */
function renamesIn(d: Map<string, Change>): Map<string, string> {
  const gone = new Map<string, string[]>();
  const come = new Map<string, string[]>();
  for (const [path, c] of d) {
    if (c.old && !c.new) gone.set(c.old.oid, [...(gone.get(c.old.oid) ?? []), path]);
    else if (!c.old && c.new) come.set(c.new.oid, [...(come.get(c.new.oid) ?? []), path]);
  }
  const out = new Map<string, string>();
  for (const [oid, from] of gone) {
    const to = come.get(oid);
    if (from.length === 1 && to?.length === 1) out.set(from[0]!, to[0]!);
  }
  return out;
}

/**
 * What a commit the host made says of a file or folder it moved (0222), the
 * old path and the new, each as JSON (so on one line, whatever the name):
 * a move that changed the file too (a new title, references rewritten) is
 * still known as a move when merging.
 */
export const MOVED_TRAILER = 'Kuraa-Moved';
export const movedTrailer = (from: string, to: string): string => `${MOVED_TRAILER}: ${JSON.stringify(from)} ${JSON.stringify(to)}`;

const MOVED = new RegExp(String.raw`^${MOVED_TRAILER}: ("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*")$`, 'gm');

/** Whether a commit the host made says it moved something. */
export const saysMoved = (message: string): boolean => message.search(MOVED) >= 0;

/** The moves the commits on one side since the bases say they made. */
async function recordedMoves(git: Repository, side: string, bases: string[]): Promise<[string, string][]> {
  const log = (await git.log({ from: [side], not: bases })).map((c) => c.message).join('\n');
  const out: [string, string][] = [];
  for (const m of log.matchAll(MOVED)) {
    try {
      const [from, to] = [JSON.parse(m[1]!) as unknown, JSON.parse(m[2]!) as unknown];
      if (typeof from === 'string' && typeof to === 'string' && from && to && from !== to) out.push([from, to]);
    } catch {
      // Not a move the host wrote: none.
    }
  }
  return out;
}

/**
 * Where moves take a path: each move of it (or of a folder it is in) followed
 * to the next, in any order; none where two moves take it to different places,
 * so the same moves give the same answer however the history is walked.
 */
function followMoves(path: string, moves: [string, string][]): string | null {
  const seen = new Set([path]);
  let at = path;
  for (;;) {
    const next = new Set(moves.filter(([f]) => at === f || at.startsWith(`${f}/`)).map(([f, t]) => t + at.slice(f.length)));
    if (next.size === 0) return at === path ? null : at;
    if (next.size > 1) return null;
    at = [...next][0]!;
    if (seen.has(at)) return null;
    seen.add(at);
  }
}

/**
 * The renames one side (`s`) made that matter to the merge: the same content
 * under a new name, and, for a file the other side (`o`) changed, a move the
 * host recorded, to a path that side added. A move recorded where the file did
 * not go is no move.
 */
async function renamesOf(git: Repository, s: Map<string, Change>, o: Map<string, Change>, side: string | undefined, bases: string[] | undefined): Promise<Map<string, string>> {
  const renames = renamesIn(s);
  const wanted = [...s].filter(([p, c]) => c.old && !c.new && !renames.has(p) && o.get(p)?.old && o.get(p)?.new).map(([p]) => p);
  if (!wanted.length || !side || !bases) return renames;
  const moves = await recordedMoves(git, side, bases);
  if (!moves.length) return renames;
  const taken = new Set(renames.values());
  for (const p of wanted) {
    const to = followMoves(p, moves);
    const there = to ? s.get(to) : undefined;
    if (to && !taken.has(to) && there && !there.old && there.new) {
      renames.set(p, to);
      taken.add(to);
    }
  }
  return renames;
}

/**
 * Where one side (`s`) renamed a file and the other (`o`) changed it, and did
 * nothing at the new name: the change made under the new name instead, so the
 * merge has the file once, renamed and changed.
 *
 * Not a change kept out (0066: the file is kept, but not as `o` has it): kept
 * at the old name, it would come in at the new one, unseen, as no one's change,
 * since every device makes the merge alike. The file at the new name stays as
 * `s` has it, and is put in `kept` (new name → old), for the merge to say so.
 */
function followRenames(s: Map<string, Change>, o: Map<string, Change>, renames: Map<string, string>, keeps: Map<string, string | null>, kept: Map<string, string>): void {
  for (const [from, to] of renames) {
    const theirs = o.get(from);
    if (!theirs?.old || !theirs.new || o.has(to)) continue;
    if (keeps.has(from) && keeps.get(from) !== theirs.new.oid) {
      if (!keeps.has(to)) kept.set(to, from);
      continue;
    }
    o.delete(from);
    o.set(to, { old: theirs.old, new: theirs.new });
    s.set(to, { old: theirs.old, new: s.get(to)!.new });
  }
}

/**
 * Where merging `a` and `b` would carry a change `b` made to a file to where
 * `a` moved it (followRenames, when nothing is kept): old path → the new
 * paths, by the same rule as merging's (the same content under a new name, or
 * a move the host recorded), of files `b` changed and did nothing at the new
 * name of; and of files `b` added in a folder `a` moved (addedInMoved). For peers/gate.ts (0066): a change it refuses is refused where the
 * file went too, else a merge made without keeping it out there (by another
 * version of merging, or another program) would bring it in unseen. Where the
 * two have several merge bases (merged with each other first, when merging),
 * the renames against each, all of them. It depends on the commits alone, so
 * every device finds the same.
 */
export async function renamesFollowed(git: Repository, a: string, b: string): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const bases = await mergeBases(git, a, [b]);
  if (!bases.length) return out;
  const [ta, tb] = await Promise.all([treeOf(git, a), treeOf(git, b)]);
  for (const base of bases) {
    const tree = await treeOf(git, base);
    const [da, db] = await Promise.all([changes(git, tree, ta), changes(git, tree, tb)]);
    for (const [from, to] of await renamesOf(git, da, db, a, bases)) {
      const theirs = db.get(from);
      if (!theirs?.old || !theirs.new || db.has(to)) continue;
      const had = out.get(from) ?? [];
      if (!had.includes(to)) out.set(from, [...had, to].sort(byCodeUnit));
    }
    for (const [from, to] of await addedInMoved(git, da, db, a, bases)) if (!out.get(from)?.includes(to)) out.set(from, [...(out.get(from) ?? []), to].sort(byCodeUnit));
  }
  return out;
}

/**
 * Files both sides moved to the same new name (1141: a document named by its title on two devices apart), each with what
 * it was at the old one as what both started from there: else each is new on both sides, and two versions of one text
 * are merged as two texts, all they share kept twice. A move as either side's rename is known (renamesOf).
 */
async function movedAlike(git: Repository, d1: Map<string, Change>, d2: Map<string, Change>, ctx: MergeContext): Promise<[from: string, to: string][]> {
  const differ = [...d1].some(([p, c]) => !c.old && c.new && d2.get(p)?.new && !d2.get(p)!.old && !sameEntry(c.new, d2.get(p)!.new));
  const gone = differ ? [...d1].filter(([p, c]) => c.old && !c.new && d2.get(p)?.old && !d2.get(p)!.new).map(([p]) => p) : [];
  if (!gone.length) return [];
  const movesOf = async (d: Map<string, Change>, side: string | undefined) => {
    const same = renamesIn(d);
    const said = side && ctx.bases ? await recordedMoves(git, side, ctx.bases) : [];
    return (p: string) => same.get(p) ?? followMoves(p, said);
  };
  const [m1, m2] = [await movesOf(d1, ctx.commits?.[0]), await movesOf(d2, ctx.commits?.[1])];
  const from = new Map<string, string[]>();
  for (const p of gone) {
    const to = m1(p);
    if (to && to === m2(p)) from.set(to, [...(from.get(to) ?? []), p]);
  }
  const out: [string, string][] = [];
  for (const [to, [p, ...more]] of from) {
    const [x, y] = [d1.get(to), d2.get(to)];
    if (more.length || !x?.new || x.old || !y?.new || y.old) continue;
    const { old } = d1.get(p!)!;
    d1.set(to, { old, new: x.new });
    d2.set(to, { old, new: y.new });
    out.push([p!, to]);
  }
  return out;
}

/**
 * The two sides, each with when it last changed a file since what both started from (1087): its commits', merges left
 * out, not its newest commit's, which may have changed something else. Not said in a merge of merge bases.
 */
async function changedAt(git: Repository, paths: string[], ctx: MergeContext): Promise<[MergeSide, MergeSide]> {
  const { commits, bases } = ctx;
  if (!commits || !bases) return ctx.sides;
  const at = async (i: 0 | 1): Promise<MergeSide> => {
    const times = (await git.log({ from: [commits[i]], not: bases, paths, merges: 'none' })).map((c) => c.committer.time);
    return times.length ? { ...ctx.sides[i], changed: Math.max(...times) } : ctx.sides[i];
  };
  return [await at(0), await at(1)];
}

/**
 * A side's commits since the merge bases that hold all of them, each with how many commits it is past them at most: an
 * order of their history alone, whatever their clocks said.
 */
async function pastBases(git: Repository, side: string, bases: string[]): Promise<Map<string, number>> {
  const parents = new Map((await git.log({ from: [side], not: bases })).map((c) => [c.oid, c.parents]));
  const seen = new Map<string, { far: number; holds: Set<string> }>(bases.map((b) => [b, { far: 0, holds: new Set([b]) }]));
  const todo = [...parents.keys()];
  while (todo.length) {
    const at = todo.at(-1)!;
    const before = (parents.get(at) ?? []).filter((p) => parents.has(p) || seen.has(p));
    const first = seen.has(at) ? [] : before.filter((p) => !seen.has(p));
    if (first.length) {
      todo.push(...first);
      continue;
    }
    todo.pop();
    if (seen.has(at)) continue;
    const known = before.map((p) => seen.get(p)!);
    seen.set(at, { far: 1 + Math.max(0, ...known.map((k) => k.far)), holds: new Set(known.flatMap((k) => [...k.holds])) });
  }
  return new Map([...parents.keys()].filter((c) => seen.get(c)!.holds.size === bases.length).map((c) => [c, seen.get(c)!.far]));
}

/**
 * The latest version of a file that both sides had alike since the merge bases (1164): what was written in one session
 * is committed by more than one device, each in a commit of its own, and each side goes on from there. Merged from the
 * bases, that is put in on both sides, and what one of them then took out of it comes back. Of several, the one
 * furthest into both histories. A version a merge did not take (one refused, 0066) is none of its side's: `log` walks
 * past it. Null where they had none, and in a merge of merge bases. The same on every device, as all it reads is.
 */
function lastAlike(git: Repository, ctx: MergeContext): (names: string[]) => Promise<Entry | null> {
  const { commits, bases } = ctx;
  if (!commits || !bases?.length) return async () => null;
  const past = new Map<string, Promise<Map<string, number>>>();
  const had = async (side: string, names: string[]) => {
    if (!past.has(side)) past.set(side, pastBases(git, side, bases));
    const far = await past.get(side)!;
    const out = new Map<string, { far: number; commit: string; path: string }>();
    for (const c of await git.log({ from: [side], not: bases, paths: names })) {
      const n = far.get(c.oid);
      if (n === undefined) continue;
      for (const path of names) {
        const oid = await git.objectAt(c.oid, path);
        if (!oid) continue;
        if (n > (out.get(oid)?.far ?? 0)) out.set(oid, { far: n, commit: c.oid, path });
        break;
      }
    }
    return out;
  };
  return async (names) => {
    const one = await had(commits[0], names);
    const two = one.size ? await had(commits[1], names) : one;
    const alike = [...one].flatMap(([oid, v]) => (two.has(oid) ? [{ oid, ...v, far: Math.min(v.far, two.get(oid)!.far) }] : []));
    const last = alike.sort((a, b) => b.far - a.far || byCodeUnit(a.oid, b.oid))[0];
    const entry = last && (await git.list(last.commit, { paths: [last.path], mayFail: true })).find((e) => e.path === last.path && e.oid === last.oid);
    return entry && isFile(entry.mode) ? { mode: entry.mode, oid: entry.oid } : null;
  };
}

/**
 * Files one side (`o`) added in a folder the other (`s`) moved, by the moves its commits say, each with where the folder
 * went (1142): a reply made as its document is renamed, whose comments' folder went with it. The folder one of the
 * base's, or beside a file of it (its comments', none there before, and so perhaps not said: 1165), gone from where it was; and nothing at the new name.
 */
async function addedInMoved(git: Repository, s: Map<string, Change>, o: Map<string, Change>, side: string | undefined, bases: string[] | undefined): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const gone = [...s].filter(([, c]) => c.old && !c.new).map(([p]) => p);
  const added = [...o].filter(([p, c]) => !c.old && c.new && !s.has(p)).map(([p]) => p);
  if (!side || !bases || !gone.length || !added.length) return out;
  const said = await recordedMoves(git, side, bases);
  const moves = said.filter(([f]) => gone.some((p) => p.startsWith(`${f}/`) || f.startsWith(`${p}.`)));
  // And what is kept beside a file that went, where there was none of it yet for the move to say (1165): named after it.
  for (const f of gone) {
    const to = added.some((p) => p.startsWith(`${f}.`)) ? followMoves(f, said) : null;
    for (const folder of to ? new Set(added.filter((p) => p.startsWith(`${f}.`) && p.includes('/', f.length)).map((p) => p.slice(0, p.indexOf('/', f.length)))) : []) {
      if (!moves.some(([m]) => m === folder)) moves.push([folder, `${to}${folder.slice(f.length)}`]);
    }
  }
  const there = async (path: string) => (await git.list(side, { paths: [path], mayFail: true })).length > 0;
  for (const p of added) {
    const folders = moves.filter(([f]) => p.startsWith(`${f}/`));
    const to = folders.length ? followMoves(p, moves) : null;
    if (!to || o.has(to) || (await Promise.all(folders.map(([f]) => there(f)))).some(Boolean)) continue;
    // Both have one of that name there: merged as two made apart are. One there from before stays, and this where it is.
    if (s.get(to)?.old || (!s.has(to) && (await there(to)))) continue;
    out.set(p, to);
  }
  return out;
}
/** Those files put where their folder went; not one kept out (0066), which comes in nowhere. */
function followFolders(o: Map<string, Change>, moved: Map<string, string>, keeps: Map<string, string | null>): void {
  for (const [from, to] of moved) {
    if (keeps.has(from) || keeps.has(to)) continue;
    const added = o.get(from)!.new;
    o.set(from, { old: null, new: null });
    o.set(to, { old: null, new: added });
  }
}

interface MergeContext {
  typeFor: MergeOptions['typeFor'];
  sides: [MergeSide, MergeSide];
  /** Files left as they are in the first tree, to be set afterwards (0066). */
  keeps: Map<string, string | null>;
  /** A merge of merge bases, only to merge from: no copies saved beside, and no moves read. */
  virtual?: boolean;
  /** The two sides' commits and their merge bases, to read the moves they record. */
  commits?: [string, string];
  bases?: string[];
}

interface TreeMerge {
  /** The first side's tree, and the files to set in it to make the merge. */
  from: string;
  edits: Map<string, Entry | null>;
  conflicts: { path: string; count: number }[];
  copies: string[];
  /** Files one side renamed, left as it has them, where the other's change to them was kept out (followRenames): new name → old. */
  keptMoved: Map<string, string>;
}

/** How a text both sides changed is merged: the core's own files as what they are, a document by its type, else by lines. */
function mergeText(path: string, base: string, a: string, b: string, ctx: MergeContext, sides = ctx.sides): MergeResult {
  const type = ctx.typeFor(path, a.slice(0, 256));
  // The core's files about features, and what a Kuraa must know (0208), as JSON, which a line's conflict would leave not JSON at all.
  return mergeFeatureFile(path, base, a, b)
    ?? (path === FORMAT_FILE ? mergeFormatFile(base, a, b) : null)
    ?? (type?.merge ? type.merge(base, a, b, sides) : mergeLines(base, a, b, sides));
}

/**
 * Two versions of a file both made from `base` merged as a merge of commits merges them (null `base`: not known): the
 * text, or null where they cannot be merged as text.
 */
export function mergeFile(path: string, base: Buffer | null, a: Buffer, b: Buffer, typeFor: MergeOptions['typeFor'], sides: [MergeSide, MergeSide]): Buffer | null {
  if (a.equals(b) || base?.equals(b)) return a;
  if (base?.equals(a)) return b;
  if (!base || isBinary(base) || isBinary(a) || isBinary(b)) return null;
  return Buffer.from(mergeText(path, base.toString('utf8'), a.toString('utf8'), b.toString('utf8'), { typeFor, sides, keeps: new Map() }).text, 'utf8');
}

/**
 * Merge `t1` and `t2`, both made from `base`: what to set in `t1` to make the
 * merge. Each file is decided on its own, from its three versions.
 */
async function mergeTrees(git: Repository, base: string, t1: string, t2: string, ctx: MergeContext): Promise<TreeMerge> {
  const [d1, d2] = await Promise.all([changes(git, base, t1), changes(git, base, t2)]);
  // What the first tree has at a path either side changed: its change, or the base's.
  const inFirst = new Map<string, Entry | null>();
  for (const [path, c] of d1) inFirst.set(path, c.new);
  for (const [path, c] of d2) if (!inFirst.has(path)) inFirst.set(path, c.old);
  const [r1, r2] = await Promise.all([renamesOf(git, d1, d2, ctx.commits?.[0], ctx.bases), renamesOf(git, d2, d1, ctx.commits?.[1], ctx.bases)]);
  const keptMoved = new Map<string, string>();
  followRenames(d1, d2, r1, ctx.keeps, keptMoved);
  followRenames(d2, d1, r2, ctx.keeps, keptMoved);
  const alike = await movedAlike(git, d1, d2, ctx);
  const [f1, f2] = [await addedInMoved(git, d1, d2, ctx.commits?.[0], ctx.bases), await addedInMoved(git, d2, d1, ctx.commits?.[1], ctx.bases)];
  followFolders(d2, f1, ctx.keeps);
  followFolders(d1, f2, ctx.keeps);
  // What each file was called before a side moved it.
  const before = new Map([...r1, ...r2, ...alike].map(([from, to]) => [to, from]));

  const alikeLast = lastAlike(git, ctx);
  const result = new Map<string, Entry | null>();
  const toMerge: { path: string; old: Entry | null; a: Entry; b: Entry; mode: string }[] = [];
  for (const path of [...new Set([...d1.keys(), ...d2.keys()])].sort(byCodeUnit)) {
    if (ctx.keeps.has(path)) continue;
    const a = d1.get(path);
    const b = d2.get(path);
    if (!a || !b) {
      result.set(path, (a ?? b)!.new);
      continue;
    }
    const [x, y] = [a.new, b.new];
    const atBase = a.old ?? b.old;
    // Changed on both sides, each its own way: from the latest version both had, where they had one since.
    const apart = !sameEntry(x, y) && !sameEntry(x, atBase) && !sameEntry(y, atBase);
    const old = (apart ? await alikeLast([path, ...(before.has(path) ? [before.get(path)!] : [])]) : null) ?? atBase;
    if (sameEntry(x, y) || sameEntry(y, old)) result.set(path, x);
    else if (sameEntry(x, old)) result.set(path, y);
    // Changed on one side, deleted on the other: kept, changed.
    else if (!x || !y) result.set(path, x ?? y);
    else {
      // A mode only one side changed (made a script, say) is that side's.
      const mode = old && x.mode === old.mode ? y.mode : x.mode;
      // A link or submodule on either side: the first side's.
      if (x.oid === y.oid || !isFile(x.mode) || !isFile(y.mode) || (old && !isFile(old.mode))) result.set(path, { mode, oid: x.oid });
      else toMerge.push({ path, old, a: x, b: y, mode });
    }
  }

  // A file kept though one side deleted it, the other having changed it, is kept with what was beside it (1166: a
  // document's comments, in folders named after it), which that side deleted with it and no one else touched.
  for (const [mine, other] of [[d1, d2], [d2, d1]] as const) {
    const kept = [...mine].filter(([path, c]) => c.old && !c.new && other.get(path)?.new && result.get(path)).map(([path]) => path);
    if (!kept.length) continue;
    for (const [path, c] of mine) {
      if (!c.old || c.new || result.get(path) || ctx.keeps.has(path) || (other.has(path) && !other.get(path)!.new)) continue;
      if (kept.some((k) => path.startsWith(`${k}.`) && path.includes('/', k.length))) result.set(path, c.old);
    }
  }

  const conflicts: TreeMerge['conflicts'] = [];
  const copies: string[] = [];
  const blobs = new Map<string, Buffer>();
  const readInto = async (oids: string[]) => {
    for (const [oid, o] of await git.readMany(oids)) {
      if (!o) throw new Error(`git has no object ${oid}`);
      blobs.set(oid, o.data);
    }
  };
  // The two sides first. What both started from is read only where both are text: for a binary file it decides
  // nothing the sides do not, and a device may have let it go, to be fetched from another (0756).
  await readInto(toMerge.flatMap((m) => [m.a.oid, m.b.oid]));
  const bothText = new Set(toMerge.filter((m) => !isBinary(blobs.get(m.a.oid)!) && !isBinary(blobs.get(m.b.oid)!)).map((m) => m.path));
  await readInto(toMerge.flatMap((m) => (m.old && bothText.has(m.path) ? [m.old.oid] : [])));
  const texts: { path: string; mode: string; text: string }[] = [];
  for (const m of toMerge) {
    const [b1, b2] = [blobs.get(m.a.oid)!, blobs.get(m.b.oid)!];
    const b0 = m.old && bothText.has(m.path) ? blobs.get(m.old.oid)! : null;
    if (!bothText.has(m.path) || (b0 && isBinary(b0))) {
      result.set(m.path, { mode: m.mode, oid: m.a.oid });
      if (!ctx.virtual) {
        const beside = besideName(m.path, ctx.sides[1].commit ?? '');
        result.set(beside, { mode: m.b.mode, oid: m.b.oid });
        copies.push(beside);
      }
      continue;
    }
    const [was, one, two] = [b0?.toString('utf8') ?? '', b1.toString('utf8'), b2.toString('utf8')];
    const timed = ctx.typeFor(m.path, one.slice(0, 256))?.mergeByTime ? await changedAt(git, [m.path, ...(before.has(m.path) ? [before.get(m.path)!] : [])], ctx) : undefined;
    const merged = mergeText(m.path, was, one, two, ctx, timed);
    if (merged.conflicts > 0) conflicts.push({ path: m.path, count: merged.conflicts });
    texts.push({ path: m.path, mode: m.mode, text: merged.text });
  }
  const ids = await git.writeBlobs(texts.map((t) => t.text));
  texts.forEach((t, i) => result.set(t.path, { mode: t.mode, oid: ids[i]! }));

  // A file where the other side has a folder (or a file under it): the folder stays, and the file goes beside it. Only
  // among the paths a side changed: a file neither changed is in all three trees, so nothing in any is under it, nor it
  // under anything there that is a file.
  const folders = new Set<string>();
  for (const [path, e] of result) if (e) for (let i = path.indexOf('/'); i > 0; i = path.indexOf('/', i + 1)) folders.add(path.slice(0, i));
  if (folders.size) {
    for (const [path, e] of [...result].sort(([p], [q]) => byCodeUnit(p, q))) {
      if (!e || !folders.has(path)) continue;
      // Named after the side whose file it is.
      const beside = besideName(path, (sameEntry(inFirst.get(path), e) ? ctx.sides[0] : ctx.sides[1]).commit ?? '');
      result.set(path, null);
      result.set(beside, e);
      copies.push(beside);
    }
  }

  if (!ctx.virtual) await apartOnEveryDisk(git, t1, result, inFirst, ctx, copies);

  // Only what differs from the first tree.
  const edits = new Map<string, Entry | null>();
  for (const [path, e] of result) {
    const had = inFirst.has(path) ? inFirst.get(path) : undefined;
    if (had === undefined ? e !== null : !sameEntry(had, e)) edits.set(path, e);
  }
  return { from: t1, edits, conflicts, copies: copies.sort(byCodeUnit), keptMoved };
}

/**
 * A path as a disk that does not tell case or Unicode form apart takes it (macOS's and Windows', by default): two whose
 * keys are the same are one file there. Lower case of the composed form, as JavaScript makes it everywhere alike.
 */
export const sameOnSomeDisk = (path: string): string => path.normalize('NFC').toLowerCase();

/**
 * Two files of the merge that a disk which does not tell case or Unicode form apart would take for one (`Notes.md` and
 * `notes.md`, or `café.md` composed and decomposed), one of them new to the first tree (0832): checked out there, one
 * would be written over the other, and the next commit from that disk would take it away. The one the first tree has
 * keeps its name (else the first by its name); every other goes beside it, as a file in the way of a folder does
 * (`notes.conflict-<commit>.md`), named after the second side, whose it is. Only among names a side added: those of the
 * first tree alone were together on its disk already, or on one that tells them apart. The same on every device.
 */
async function apartOnEveryDisk(git: Repository, t1: string, result: Map<string, Entry | null>, inFirst: Map<string, Entry | null>, ctx: MergeContext, copies: string[]): Promise<void> {
  const added = [...result].filter(([path, e]) => e && !inFirst.get(path)).map(([path]) => path);
  if (!added.length) return;
  const asked = new Set(added.map(sameOnSomeDisk));
  // The merge's files whose key is one an added file has: the first tree's (but those the merge takes away), and its own.
  const byKey = new Map<string, string[]>();
  const note = (path: string) => {
    const key = sameOnSomeDisk(path);
    if (asked.has(key)) byKey.set(key, [...(byKey.get(key) ?? []), path]);
  };
  for (const e of await git.list(t1, { recursive: true })) if (!result.has(e.path)) note(e.path);
  for (const [path, e] of result) if (e) note(path);
  for (const paths of byKey.values()) {
    if (paths.length < 2) continue;
    const inTree1 = (p: string) => !result.has(p) || !!inFirst.get(p);
    const keep = [...paths].sort((p, q) => Number(inTree1(q)) - Number(inTree1(p)) || byCodeUnit(p, q))[0]!;
    for (const path of paths.sort(byCodeUnit)) {
      if (path === keep || inTree1(path)) continue;
      const beside = besideName(path, ctx.sides[1].commit ?? '');
      result.set(beside, result.get(path)!);
      result.set(path, null);
      copies.push(beside);
    }
  }
}

/**
 * Merge commits `x` and `y`, without touching the working tree or any branch.
 * Kuraa merges the trees itself (0222), reading and writing objects through the
 * repository for merging (Repository.forMerging), which no settings or
 * attributes of this computer's or repository's reach: the same merge on every
 * device (0025), whichever git it has.
 */
export async function mergeCommits(repo: Repository, x: string, y: string, opts: MergeOptions): Promise<MergeOutcome> {
  const none = { conflicts: [], copies: [] };
  if (x === y) return { commit: x, kind: 'same', ...none };
  // By id: merging's git has no branches of its own.
  const named = await repo.commitsAt([x, y]);
  if (!named[0] || !named[1]) throw new Error(`git has no commit ${named[0] ? y : x}`);
  [x, y] = named as [string, string];
  const git = await repo.forMerging();
  if (x === y) return { commit: x, kind: 'same', ...none };
  // Their common ancestors: the one itself, where it holds the other.
  const bases = await mergeBases(git, x, [y]);
  const holds = (c: string) => bases.length === 1 && bases[0] === c;
  if (holds(y)) return { commit: x, kind: 'same', ...none };
  const keeps = opts.keeps ?? new Map<string, string | null>();
  const forward = holds(x);
  if (forward && !keeps.size) return { commit: y, kind: 'fast-forward', ...none };
  // The same order everywhere: the first side is the lower commit id.
  const [c1, c2] = [x, y].sort() as [string, string];

  // Each side's tree, who made it and when, and the base's tree: one git for all.
  const shown = await git.commits([c1, c2, ...(bases.length === 1 ? bases : [])]);
  if (shown.length < 2) throw new Error(`git has no commit ${shown[0]?.oid === c1 ? c2 : c1}`);
  const [{ tree: tree1, author: { name: by1 }, committer: { time: t1 } }, { tree: tree2, author: { name: by2 }, committer: { time: t2 } }] = shown as [typeof shown[0], typeof shown[0]];
  const sides: [MergeSide, MergeSide] = [{ by: by1, commit: c1 }, { by: by2, commit: c2 }];

  // Where `y` holds `x`, its tree is the merge (but for what is kept).
  let merged: TreeMerge;
  if (forward) merged = { from: y === c1 ? tree1 : tree2, edits: new Map(), ...none, keptMoved: new Map() };
  else {
    const ctx: MergeContext = { typeFor: opts.typeFor, sides, keeps, commits: [c1, c2], bases };
    const base = bases.length === 1 ? shown[2]!.tree : await baseTree(git, bases, { ...ctx, keeps: new Map() });
    merged = await mergeTrees(git, base, tree1, tree2, ctx);
  }
  const { conflicts, copies } = merged;

  // What is kept: this side's version, or none. Its mode the side's that has it (1000 A16), never the caller's own: a
  // refused change's mode (made executable, a link) is not kept with the other side's text, and every device makes the
  // same tree. Where both sides have it (a refused change of its mode alone), as the base has it.
  const modeOf = async (c: string, path: string, oid: string) => (await git.list(c, { paths: [path], mayFail: true })).find((e) => e.path === path && e.oid === oid)?.mode;
  for (const [path, oid] of [...keeps].sort(([a], [b]) => byCodeUnit(a, b))) {
    if (oid) {
      const [m1, m2] = [await modeOf(c1, path, oid), await modeOf(c2, path, oid)];
      const atBase = m1 && m2 && m1 !== m2 && bases.length === 1 ? await modeOf(bases[0]!, path, oid) : undefined;
      const mode = atBase ?? m1 ?? m2 ?? (bases.length === 1 ? await modeOf(bases[0]!, path, oid) : undefined) ?? '100644';
      merged.edits.set(path, { mode, oid });
    } else {
      merged.edits.set(path, null);
    }
  }
  const at = Math.max(t1, t2);
  const lines = [`Merge ${c1.slice(0, 7)} and ${c2.slice(0, 7)}`];
  // A file kept where it was moved to is said as kept too: a device making the merge again (plainly: peers/gate.ts) has
  // the change there, and takes the merge's word only for a file it says it kept.
  const kept = [...keeps.keys(), ...merged.keptMoved.keys()].sort(byCodeUnit);
  if (conflicts.length || copies.length || kept.length) {
    lines.push('');
    for (const c of conflicts) lines.push(`Conflict kept in ${c.path} (${c.count})`);
    for (const c of copies) lines.push(`Other version saved as ${c}`);
    for (const path of kept) {
      const r = opts.refused?.find((x) => x.path === (merged.keptMoved.get(path) ?? path));
      lines.push(`Kept ${path} as it was: not ${r?.by ?? 'theirs'} to change`);
    }
  }
  // Trailers: which version of merging made it (to make it again: peers/gate.ts), and the changes it refused.
  lines.push('', `Kuraa-Merge: ${mergeTrailerValue(opts.signature)}`);
  for (const x of (opts.refused ?? []).filter((r) => keeps.has(r.path))) lines.push(`Kuraa-Refused: ${x.commit} ${x.path}`);
  // Those refused by what was here, a commit their maker's cutoff names not held (1039: peers/gate.ts, UNSURE_TRAILER).
  for (const x of (opts.refused ?? []).filter((r) => r.unsure && keeps.has(r.path))) lines.push(`Kuraa-Unsure: ${x.commit} ${x.path}`);
  const by = { ...MERGE_AUTHOR, time: at, zone: '+0000' };
  // By the repository's one builder (0613 2B): the first side's tree with the merge's files set, never signed (every
  // device makes the same one), no ref moved (its caller moves its branch).
  const made = await git.commitFiles({
    base: merged.from, parents: [c1, c2], changes: [...merged.edits].map(([path, entry]) => ({ path, entry })),
    message: `${lines.join('\n')}\n`, author: by, committer: by, always: true,
  });
  return { commit: made!.commit, kind: 'merge', conflicts, copies };
}

/** How many conflicts a file's text keeps, as its type counts them. */
export function conflictsIn(text: string, type: DocumentType | undefined): number {
  return type?.conflicts ? type.conflicts(text) : countMarkers(text);
}

/** Work names a policy this device does not hold yet (peers/gate.ts): it is brought in once the policy has come. */
export class WaitingForPolicy extends Error {
  constructor(readonly heads: string[]) {
    super(`waiting for the workspace's policy (${heads.map((h) => h.slice(0, 8)).join(', ')}) before bringing this work in`);
  }
}

/** Work another device has that is not brought in as it is, nor tried again until it changes (0071): a space's history whose first commits are refused. */
export class NotBrought extends Error {}

/** What a merge kept, for a message: "; 1 conflict kept in notes.md, …". Empty if it kept none. */
export function describeOutcome(outcome: MergeOutcome): string {
  let kept = '';
  const n = outcome.conflicts.reduce((sum, c) => sum + c.count, 0);
  if (n) kept = `; ${n} conflict${n === 1 ? '' : 's'} kept in ${outcome.conflicts.map((c) => c.path).join(', ')}, to choose between in the document`;
  if (outcome.copies.length) kept += `; the other version of ${outcome.copies.length === 1 ? 'a file' : 'some files'} saved as ${outcome.copies.join(', ')}`;
  return kept;
}

/** Who may change what where work comes in (peers/gate.ts, 0066), as a host has it while it syncs: null where none judges. */
export type MergeGate = ((x: string | null, y: string, space?: string | null, o?: { ours?: boolean }) => Promise<GateResult>) | null;

/** What a merge as every device makes it is given: the repository, the gate, the types, and how this device merges. */
export interface JudgedMerge {
  git: Repository;
  gate: MergeGate;
  /** The type a file is read by when merging (every type the host has, on or not). */
  typeFor(path: string, head: string): DocumentType | undefined;
  /** How this device merges (mergeSignature). */
  signature: string;
}

/**
 * Merge two commits as every device does (0025): the new commits on both sides judged by the gate where there is one
 * (gate.ts judges those one side brings the other), whichever side this device is on, so that every device merging
 * the same two commits keeps out the same changes and makes the same merge; then merged by the types (mergeCommits).
 * Every host that brings work in merges by this: Kuraa's (integrate.ts) and the notes host (0601).
 */
export async function mergeJudged(m: JudgedMerge, x: string, y: string, space: string | null = null): Promise<MergeOutcome> {
  const g = m.gate ? await judgeBoth(m, m.gate, x, y, space) : null;
  if (g?.waitFor.length) throw new WaitingForPolicy(g.waitFor);
  // A refused change made on top of an allowed one to the same file (1039, the gate's 1): the commit that holds the
  // allowed one is merged with the other side first, then what was made on top of it with that merge, where the file
  // is kept as that merge has it. Two merges as any device makes and checks them, and the same two whichever side a
  // device is on (the lowest such commit first). It ends: each such commit is in the history of what is merged next.
  if (g?.first) {
    const [beneath, side, other] = g.first;
    const under = await mergeJudged(m, other, beneath, space);
    const rest = await mergeJudged(m, under.commit, side, space);
    return { ...rest, conflicts: [...under.conflicts, ...rest.conflicts], copies: [...new Set([...under.copies, ...rest.copies])] };
  }
  return mergeCommits(m.git, x, y, { typeFor: m.typeFor, keeps: g?.keeps, refused: g?.refused, signature: m.signature });
}

/**
 * A file kept as it was keeps the side whose change was not refused; where both sides' were, it keeps its version
 * where they meet.
 */
async function judgeBoth(m: JudgedMerge, gate: NonNullable<MergeGate>, x: string, y: string, space: string | null): Promise<GateResult & { first?: [beneath: string, side: string, other: string] }> {
  const [theirs, ours] = await Promise.all([gate(x, y, space), gate(y, x, space, { ours: true })]);
  const waitFor = [...new Set([...theirs.waitFor, ...ours.waitFor])].sort();
  if (waitFor.length) return { keeps: new Map(), refused: [], waitFor };
  const keeps = new Map([...theirs.keeps, ...ours.keeps]);
  const both = [...theirs.keeps.keys()].filter((p) => ours.keeps.has(p));
  if (both.length) {
    const base = await m.git.mergeBase(x, y);
    for (const path of both) keeps.set(path, base ? await m.git.objectAt(base, path) : null);
  }
  const refused = [...theirs.refused, ...ours.refused].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.commit < b.commit ? -1 : a.commit > b.commit ? 1 : 0));
  // A commit to bring in first (GateResult.beneath): the lowest of both sides', with the side it is of and the other.
  const firsts = [...(theirs.beneath ?? []).map((c): [string, string, string] => [c, y, x]), ...(ours.beneath ?? []).map((c): [string, string, string] => [c, x, y])].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return { keeps, refused, waitFor: [], ...(firsts[0] ? { first: firsts[0] } : {}) };
}

/** The tree of the merge of two commits as this device makes it, plainly (to check another's merge: peers/gate.ts). */
export async function remakeMergeTree(m: Pick<JudgedMerge, 'git' | 'typeFor'>, a: string, b: string): Promise<string> {
  const outcome = await mergeCommits(m.git, a, b, { typeFor: m.typeFor });
  const tree = await m.git.treeAt(outcome.commit);
  if (tree === null) throw new Error(`git has no ${outcome.commit}`);
  return tree;
}
