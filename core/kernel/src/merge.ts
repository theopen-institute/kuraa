// Three-way merging, for any sequence: lines, words, a document's blocks.
//
// Given a common base and two versions made from it, a merge takes every change
// that only one side made, takes a change both sides made alike once, and
// reports a conflict where both changed the same part differently. Which side
// is "a" and which "b" matters only for the order of a conflict's two versions:
// callers that need the same result everywhere put the sides in a fixed order.
//
// Kuraa's own, not a library's (0247): node-diff3, measured over Kuraa's 591
// merges, matched repeated lines (a brace, a blank line, a table's bars)
// otherwise, and kept conflicts in five files this merged cleanly, two of them
// as the people who merged them did.

/** A stretch of the merged sequence: settled, or the two versions of a conflict (and their base). @since feature-kit 5.0 */
export type MergeChunk<T> = { ok: T[] } | { conflict: { base: T[]; a: T[]; b: T[] } };

/**
 * Above this many cells, the table of common subsequences (four bytes a cell)
 * would take too much memory and time: the middle is matched by Myers' method
 * instead, which needs time and memory in proportion to the edits.
 */
const TABLE_LIMIT = 4_000_000;
/** Beyond this many edits in a middle too large for the table, it is left unmatched (wholly changed). */
const MAX_EDITS = 2_000;

/** For each item of `base`, the index of the item it is matched with in `other` (a longest common subsequence), or -1. */
export function matches<T>(base: readonly T[], other: readonly T[], eq: (x: T, y: T) => boolean): number[] {
  const out = new Array<number>(base.length).fill(-1);
  // Equal ends need no table.
  let pre = 0;
  while (pre < base.length && pre < other.length && eq(base[pre]!, other[pre]!)) out[pre] = pre++;
  let suf = 0;
  while (suf < base.length - pre && suf < other.length - pre && eq(base[base.length - 1 - suf]!, other[other.length - 1 - suf]!)) {
    out[base.length - 1 - suf] = other.length - 1 - suf;
    suf++;
  }
  const n = base.length - pre - suf;
  const m = other.length - pre - suf;
  if (n === 0 || m === 0) return out;
  const same = (i: number, j: number) => eq(base[pre + i]!, other[pre + j]!);
  if (n * m > TABLE_LIMIT) {
    myers(n, m, same, (i, j) => (out[pre + i] = pre + j));
    return out;
  }
  // Lengths of common subsequences of the suffixes, row by row.
  const w = m + 1;
  const table = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * w + j] = same(i, j) ? table[(i + 1) * w + j + 1]! + 1 : Math.max(table[(i + 1) * w + j]!, table[i * w + j + 1]!);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (same(i, j)) {
      out[pre + i] = pre + j;
      i++;
      j++;
    } else if (table[(i + 1) * w + j]! >= table[i * w + j + 1]!) i++;
    else j++;
  }
  return out;
}

/**
 * A longest common subsequence of two sequences of lengths `n` and `m`, by
 * Myers' O((n+m)·D) method: `match` is called for each matched pair, from the
 * end. With more than MAX_EDITS edits, nothing is matched.
 */
function myers(n: number, m: number, eq: (i: number, j: number) => boolean, match: (i: number, j: number) => void): void {
  const max = Math.min(n + m, MAX_EDITS);
  const off = max + 1;
  // v[off + k]: the furthest x reached on diagonal k = x - y.
  const v = new Int32Array(2 * max + 3);
  // The diagonals before each round d, from -d to d: to walk back along.
  const trace: Int32Array[] = [];
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice(off - d, off + d + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1]! < v[off + k + 1]!) ? v[off + k + 1]! : v[off + k - 1]! + 1;
      let y = x - k;
      while (x < n && y < m && eq(x, y)) {
        x++;
        y++;
      }
      v[off + k] = x;
      if (x < n || y < m) continue;
      for (let e = d; e > 0; e--) {
        const at = (kk: number) => trace[e]![kk + e]!;
        const kk = x - y;
        const prev = kk === -e || (kk !== e && at(kk - 1) < at(kk + 1)) ? kk + 1 : kk - 1;
        const px = at(prev);
        const py = px - prev;
        while (x > px && y > py) match(--x, --y);
        x = px;
        y = py;
      }
      while (x > 0 && y > 0) match(--x, --y);
      return;
    }
  }
}

/** How a merge tells items apart: by a key (a string or number), equal keys the same item. @since feature-kit 5.0 */
export type MergeKey<T> = (x: T) => unknown;
const itself = <T>(x: T): unknown => x;

/** For each item of `base`, the index of the item it is matched with in `other`, or -1, by key: as a merge matches them. */
export function matchesBy<T>(base: readonly T[], other: readonly T[], key: MergeKey<T> = itself): Int32Array {
  return Int32Array.from(matches(base.map(key), other.map(key), Object.is));
}

/** A stretch of `base` that `other` replaced: where in each it starts, and how long it is in each. @since feature-kit 5.0 */
export interface MergeHunk { base: [start: number, length: number]; other: [start: number, length: number] }

/** The stretches `other` changed of `base`, in order, by the merge's matching (`matchesBy`). @since feature-kit 5.0 */
export function hunksBy<T>(base: readonly T[], other: readonly T[], key: MergeKey<T> = itself): MergeHunk[] {
  const m = matchesBy(base, other, key);
  const out: MergeHunk[] = [];
  let io = 0;
  let ix = 0;
  for (let i = 0; i <= base.length; i++) {
    if (i < base.length && m[i]! < 0) continue;
    const j = i < base.length ? m[i]! : other.length;
    if (i > io || j > ix) out.push({ base: [io, i - io], other: [ix, j - ix] });
    io = i + 1;
    ix = j + 1;
  }
  return out;
}

/**
 * A stretch of a three-way merge, by where it is in each version: unchanged on
 * both sides (`same`), or changed on one or both, to be settled.
 */
interface Region { same: boolean; o: [number, number]; a: [number, number]; b: [number, number] }

/** The stretches of a merge (diff3): runs both sides left as they were, and what lies between them. */
function regions<T>(base: readonly T[], a: readonly T[], b: readonly T[], key: MergeKey<T>): Region[] {
  const ma = matchesBy(base, a, key);
  const mb = matchesBy(base, b, key);
  const out: Region[] = [];
  let io = 0;
  let ia = 0;
  let ib = 0;
  for (;;) {
    let i = io;
    while (i < base.length && !(ma[i]! >= ia && mb[i]! >= ib)) i++;
    if (i === base.length) {
      if (io < base.length || ia < a.length || ib < b.length) out.push({ same: false, o: [io, base.length], a: [ia, a.length], b: [ib, b.length] });
      break;
    }
    if (i > io || ma[i]! > ia || mb[i]! > ib) out.push({ same: false, o: [io, i], a: [ia, ma[i]!], b: [ib, mb[i]!] });
    let j = i;
    while (j < base.length && ma[j] === ma[i]! + (j - i) && mb[j] === mb[i]! + (j - i)) j++;
    out.push({ same: true, o: [i, j], a: [ma[i]!, ma[i]! + (j - i)], b: [mb[i]!, mb[i]! + (j - i)] });
    ia = ma[i]! + (j - i);
    ib = mb[i]! + (j - i);
    io = j;
  }
  return oneChangeOnce(out, base, a, b, key);
}

/**
 * Where an item is there more than once, the base matched with each side apart can take one copy as the one kept on
 * one side and another on the other: the same change then lies before it on one side and after it on the other, and
 * would be taken twice (`counted the` to `counted counted the` and to `new0 counted counted the`: three `counted`; and
 * `out out out the` to `out out the` and `new0 out out the`: one `out` taken out on each side, two in all). That can
 * only be where the stretch changed before a run both left alone holds a copy of its first item and the one after it a
 * copy of its last: there the run could be matched with another copy. Where it is, and one side's version of the
 * three holds the other's whole with only new items of its own (heldWhole), they are one stretch both sides changed:
 * it settles as the longer version in words, as a conflict in lines, never with the change twice (0894). Changes on
 * either side of a run that are not one in another (`x` to `y x` and to `x z`), or with no copy of it, stay apart,
 * each taken.
 */
function oneChangeOnce<T>(rs: Region[], base: readonly T[], a: readonly T[], b: readonly T[], key: MergeKey<T>): Region[] {
  const holds = (r: Region, k: unknown) => [base.slice(...r.o), a.slice(...r.a), b.slice(...r.b)].some((xs) => xs.some((x) => key(x) === k));
  const out: Region[] = [];
  for (const r of rs) {
    const kept = out[out.length - 1];
    const before = out[out.length - 2];
    if (!r.same && kept?.same && before && !before.same && holds(before, key(base[kept.o[0]]!)) && holds(r, key(base[kept.o[1] - 1]!))) {
      const joined: Region = { same: false, o: [before.o[0], r.o[1]], a: [before.a[0], r.a[1]], b: [before.b[0], r.b[1]] };
      if (heldWhole(base.slice(...joined.o), a.slice(...joined.a), b.slice(...joined.b), key)) {
        out.splice(out.length - 2, 2, joined);
        continue;
      }
    }
    out.push(r);
  }
  return out;
}

/** Which version a changed stretch settles to: the one side that changed it, either where both came to the same; or none. */
function settled<T>(o: readonly T[], x: readonly T[], y: readonly T[], key: MergeKey<T>): 'a' | 'b' | null {
  const same = (p: readonly T[], q: readonly T[]) => p.length === q.length && p.every((v, i) => key(v) === key(q[i]!));
  if (same(x, o)) return 'b';
  if (same(y, o) || same(x, y)) return 'a';
  return null;
}

/** The longer of two versions and the shorter, the first side's where they are as long. */
const longFirst = <T>(x: readonly T[], y: readonly T[]): [readonly T[], readonly T[]] => (x.length >= y.length ? [x, y] : [y, x]);

/**
 * Whether one side's version holds the other's whole, in its order, with more of its own, and the shorter is at least
 * half the longer: the two came to mostly the same, one with more (0851, widened in 0892). The same words committed on
 * both sides of a fork (two devices that each committed what a session typed), one typing on beside or between them.
 * Of the whole text merged, not of each stretch: a word or two met by chance in two different rewritings does not make
 * one hold the other.
 */
function holdsTheOther<T>(x: readonly T[], y: readonly T[], key: MergeKey<T>): boolean {
  const [long, short] = longFirst(x, y);
  return short.length > 0 && short.length < long.length && short.length * 2 >= long.length && matchesBy(short, long, key).every((j) => j >= 0);
}

/**
 * Where one side's version holds the other's (`holdsTheOther`), a stretch both changed is the longer's there, so long as
 * what the longer adds is new: a word of the base there that the longer kept and the shorter took away is a deletion
 * against a keeping, which clashes as before. So a list rewritten alike on both sides, one with a box added to each
 * item, is the one with the boxes; words put in alike at one place, one side with more beside them, come in once; and
 * words one side took away and the other put others in place of are the other's, as a document keeps a block deleted
 * on one side and changed on the other, changed.
 * Null otherwise: each side has words of its own there, which clash rather than interleave.
 */
function heldWhole<T>(o: readonly T[], x: readonly T[], y: readonly T[], key: MergeKey<T>): T[] | null {
  const [long, short] = longFirst(x, y);
  if (short.length === long.length) return null;
  const m = matchesBy(short, long, key);
  if (m.some((j) => j < 0)) return null;
  const held = new Set(m);
  const before = new Set(o.map(key));
  for (let j = 0; j < long.length; j++) if (!held.has(j) && before.has(key(long[j]!))) return null;
  return [...long];
}

/**
 * Merge two versions of `base`, chunk by chunk (diff3), items told apart by
 * `key`. Changes that touch, with nothing unchanged between them, are one
 * conflict, as git has them; a conflict where both sides came to the same is
 * no conflict.
 * @since feature-kit 5.0
 */
export function diff3<T>(base: readonly T[], a: readonly T[], b: readonly T[], key: MergeKey<T> = itself): MergeChunk<T>[] {
  const out: MergeChunk<T>[] = [];
  const push = (items: T[]) => {
    if (!items.length) return;
    const last = out[out.length - 1];
    // Item by item: spreading a long run as arguments would overflow the stack.
    if (last && 'ok' in last) for (const x of items) last.ok.push(x);
    else out.push({ ok: items });
  };
  for (const r of regions(base, a, b, key)) {
    const o = base.slice(...r.o);
    if (r.same) {
      push(o);
      continue;
    }
    const x = a.slice(...r.a);
    const y = b.slice(...r.b);
    const side = settled(o, x, y, key);
    if (side) push(side === 'a' ? x : y);
    else out.push({ conflict: { base: o, a: x, b: y } });
  }
  return out;
}

/** Who made a version, to label it in a conflict. */
export interface MergeSide {
  /** A name: a person, or a device. */
  by: string;
  /** The commit it came from, if any. */
  commit?: string;
  /**
   * When it last changed the file, in seconds, since what both started from: told to a type that asks
   * (`DocumentType.mergeByTime`), where it is known. @since kuraa.format 4.17
   */
  changed?: number;
}

export interface MergeResult {
  text: string;
  /** How many conflicts the text keeps (each with both versions). */
  conflicts: number;
}

const splitLines = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];

const label = (s: MergeSide) => (s.commit ? `${s.by} (${s.commit.slice(0, 7)})` : s.by);

/** How a conflict names what both versions started from. */
export const ORIGINAL = 'original';

/**
 * Merge text line by line, as git does: a conflict keeps both versions between
 * markers, for files people read as code, and what both started from between
 * them, as git's diff3 style has it (<<<<<<< ||||||| ======= >>>>>>>).
 * @since feature-kit 5.0
 */
export function mergeLines(base: string, a: string, b: string, sides: [MergeSide, MergeSide]): MergeResult {
  let conflicts = 0;
  let text = '';
  const ensureEol = (s: string) => (s && !s.endsWith('\n') ? `${s}\n` : s);
  // Each line as a number, the same for the same line: compared as numbers, which is quicker than as text, and alike.
  const lines: string[] = [];
  const ids = new Map<string, number>();
  const id = (line: string) => {
    let n = ids.get(line);
    if (n === undefined) {
      n = lines.push(line) - 1;
      ids.set(line, n);
    }
    return n;
  };
  const join = (xs: number[]) => xs.map((n) => lines[n]).join('');
  for (const chunk of diff3(splitLines(base).map(id), splitLines(a).map(id), splitLines(b).map(id))) {
    if ('ok' in chunk) text += join(chunk.ok);
    else {
      conflicts++;
      const { a: x, base: o, b: y } = chunk.conflict;
      text += `${text && !text.endsWith('\n') ? '\n' : ''}<<<<<<< ${label(sides[0])}\n${ensureEol(join(x))}||||||| ${ORIGINAL}\n${ensureEol(join(o))}=======\n${ensureEol(join(y))}>>>>>>> ${label(sides[1])}\n`;
    }
  }
  return { text, conflicts };
}

/** How many conflicts git-style markers mark in a text. @since feature-kit 5.0 */
export const countMarkers = (text: string): number => (text.match(/^<<<<<<< /gm) ?? []).length;

/**
 * Scripts written without spaces between words (0158): Chinese, Japanese, Yi;
 * Thai, Lao, Khmer, Burmese and the other scripts of South-East Asia that put no
 * space between words. (Korean, Tibetan and Ethiopic mark their words.) With
 * Japanese's long-vowel mark, which is in no script of its own.
 */
const UNSPACED = String.raw`\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Bopomofo}\p{Script=Yi}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tai_Le}\p{Script=New_Tai_Lue}\p{Script=Tai_Tham}\p{Script=Tai_Viet}\p{Script=Balinese}\p{Script=Javanese}ーｰ`;
/** Burmese's, Khmer's and Tai Tham's signs that stack the next consonant under the one before. */
const STACK = '္្᩠';
/**
 * A character of a script without spaces, with its marks (vowel signs, tone
 * marks, a consonant stacked under it): never a mark parted from its letter. A
 * word of a script with spaces, its marks in it. Or a single other character.
 * No dictionary, so the same on every device whatever its ICU (0025).
 */
const TOKEN = new RegExp(String.raw`^\s+|[${UNSPACED}](?:[${STACK}]\p{L}|\p{M})*\s*|(?:(?![${UNSPACED}])[\p{L}\p{N}\p{M}_'’-])+\s*|[^\s]\s*`, 'gu');

/**
 * Words and single other characters, each with the space after it: what prose
 * is merged by. Keeping the space with the word puts two insertions at the same
 * place in the same gap, so they meet as a conflict instead of interleaving. In
 * scripts written without spaces, each character (with its marks) is one.
 */
export const wordTokens = (text: string): string[] => text.match(TOKEN) ?? [];

/**
 * A word with the space after it as one space, a blank line (a paragraph's end)
 * as one: prose rewrapped (its line breaks moved) is the same words, and no word
 * is matched across a paragraph's end.
 */
const loose = (token: string): string => token.replace(/\s+$/u, (sp) => (/\n[^\S\n]*\n/u.test(sp) ? '\n\n' : ' '));

export interface WordMergeOptions {
  /**
   * Prose, where the space between words is only a space: a line break or two
   * spaces count as one, so text rewrapped on one side (its line breaks moved,
   * hard-wrapped Markdown) merges with words changed on the other, not as a
   * conflict. Each space is that of the side that changed it (the first side's
   * where both did), each changed word comes with its own.
   */
  looseSpaces?: boolean;
}

/** Merge text word by word; null if both sides changed the same words differently. */
export function mergeWords(base: string, a: string, b: string, options: WordMergeOptions = {}): string | null {
  const o = wordTokens(base);
  const x = wordTokens(a);
  const y = wordTokens(b);
  const key = options.looseSpaces ? loose : itself;
  // Whether one holds the other is asked of the words without the space after them (a paragraph's end still one), so
  // that a word typed after the last, which then has a space, is the same word.
  const bare = (t: string) => t.replace(/\s+$/u, (sp) => (/\n[^\S\n]*\n/u.test(sp) ? '\n\n' : ''));
  const held = holdsTheOther(x, y, bare);
  let out = '';
  for (const r of regions(o, x, y, key)) {
    if (r.same) {
      // Words neither side changed, each with its space from the side that changed that (the first's where both did).
      for (let k = 0; k < r.o[1] - r.o[0]; k++) {
        const t = o[r.o[0] + k]!;
        const fromA = x[r.a[0] + k]!;
        out += fromA !== t ? fromA : y[r.b[0] + k]!;
      }
      continue;
    }
    const xs = x.slice(...r.a);
    const ys = y.slice(...r.b);
    const side = settled(o.slice(...r.o), xs, ys, key);
    if (side) {
      out += (side === 'a' ? xs : ys).join('');
      continue;
    }
    const longer = held ? heldWhole(o.slice(...r.o), xs, ys, bare) : null;
    if (!longer) return null;
    out += longer.join('');
  }
  return out;
}
