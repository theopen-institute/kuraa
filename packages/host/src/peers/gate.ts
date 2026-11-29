// Who may change what, applied where work comes in (docs/decisions/0066-permissions-without-a-centre.md, step 3).
//
// Bringing another copy's commits in, each commit that is new here is judged by
// who signed it (the person their signing key is) against the workspace's write
// rules (policy.ts). A file whose last change among them is by someone who may
// not change it keeps this side's version in the merge; the change is refused,
// and kept on record in the merge (`Kuraa-Refused`). A later change by someone who
// may takes the file up.
// Every device holding the same policy judges the same commits alike.
//
// Signed commits say which policy they were made under (`Kuraa-Policy`): a
// device that does not hold that much of the policy yet waits before bringing
// them in, so it never judges by less than their maker knew. It asks the device
// they came from, which holds every operation its commits name (it waited for
// them itself): one it says it does not hold is no one's, and is not waited for
// (peers.ts, knownFrom); the commits are judged by the policy held.
//
// Cutoffs (step 4): a commit signed by a key no longer its person's (revoked, or
// dropped when their identity was recovered), or by someone taken out of the
// workspace, counts only if it is among the commits that the revocation or
// removal named (what its maker had then); any other is refused, whatever the
// rules, every file it changes kept as it was here. So is any commit signed by a
// server's key (0099: a server changes nothing), now or after its drop; its
// merges, as anyone's, are judged only by what they hold beyond the merge.
//
// Whoever made it, a change that would put a link (a symlink) in the workspace,
// or a path that differs from another in it only by case or Unicode form (one
// file, on the disks of most Macs and of Windows: a way round a rule on the
// other) is refused the same way. What a device judges by is the commit
// itself, and the rules: every device judges it alike.
//
// Whose a commit is (0112): a key is someone's only if the policy has them in
// the workspace, or had them (their cutoff). A key an identity no one let in
// vouched for is no one's, its commits the bringing device's (refused from a
// server, or from a device no one in): else anyone could sign as a person of
// their own making, who may change anything no rule names.
//
// Merge commits are made again (step 4): what one holds beyond the merge of its
// parents as this device makes it is its own change, by whoever signed it (a
// merge is no one's: since 0077 none carries a live room's text), judged as any
// change is. A file it kept as one
// side had it, saying so, is no change of its own. A merge made by another
// version of merging is checked for what it holds that neither parent did, and
// for any change a side made that it does not hold (0112); one of more than two
// parents, which Kuraa never makes, for whatever differs from any of them.
import type { Git } from '../git.js';
import { commitSigner } from '../signing.js';
import { documentsBeside, type Policy } from './policy.js';
import { ownerOf } from '@kuraa/feature-kit';

/** The trailer a signed commit names the policy it was made under with: the policy's heads. */
export const POLICY_TRAILER = 'Kuraa-Policy';
/** How many commits' verdicts are kept (GateContext.cache). */
const GATE_CACHE_MAX = 50_000;

/** A merge's record of a change it refused: `<commit> <path>`. */
export const REFUSED_TRAILER = 'Kuraa-Refused';

export interface GateResult {
  /** Files that keep this side's version: path → its blob here (null: not here). */
  keeps: Map<string, string | null>;
  /** The changes refused, for the merge to keep on record: the commit proposing each file's text, and whose it is. */
  refused: { commit: string; path: string; by: string | null }[];
  /** Policy operations named by commits coming in that this device does not hold yet: wait for them. */
  waitFor: string[];
}

/** A merge's record of which version of merging made it. */
export const MERGE_TRAILER = 'Kuraa-Merge';

export interface GateContext {
  policy: Policy;
  /** The space whose history is judged (null: the workspace's own): who reads what is in it, for a person's own files (0082). */
  space?: string | null;
  /** Signing keys no longer their person's: whose they were, and the commits that still count (Identity.cutKeys). */
  cutKeys?: Map<string, { person: string; heads: string[] }>;
  /** Servers' signing keys, now or before (0099): nothing they sign changes anything. */
  servers?: Set<string>;
  /**
   * Verdicts kept between calls (0099), by commit and `cacheKey` (what the
   * verdict depends on beside the commit: the records and the policy they make).
   * None: every commit judged each time.
   */
  cache?: Map<string, [string, { commit: string; by: string | null } | null][]>;
  cacheKey?: string;
  /**
   * Who the device the commits came from is (0099): a person, or a server's key;
   * null, no one in the workspace; undefined, from no device (this one's own, a
   * push). A commit no one known signed (unsigned, or by a key that is no one's
   * here) is that device's: else a server would change anything by not signing.
   */
  from?: string | null;
  /** The tree of the merge of two commits, as this device makes it; and what its merges' trailer says (merging.ts, mergeTrailerValue). */
  remake?: (a: string, b: string) => Promise<string>;
  mergeTrailer?: string;
  /** The policy operations this device holds. */
  known: Set<string>;
  /** The person (identity ID) a signing key is; null if no one's. */
  personOf(signingKey: string): string | null;
  /**
   * Whether to wait for someone whose key signed work but who is not in the
   * workspace yet (0121: their join may not have come here), rather than refuse
   * their work for good; asked once for each, it says no once waited on long
   * enough. None: never waited for.
   */
  waitForPerson?(person: string): boolean;
  /** As membersOnly found it: the person a key is, in the workspace or not (0121). */
  rawPersonOf?(signingKey: string): string | null;
  /** A person's name, to say whose a refused change is. */
  nameOf(id: string): string | null;
}

/** A commit's trailers of one kind, as `git interpret-trailers` would read them. */
export function trailers(message: string, key: string): string[] {
  const out: string[] = [];
  for (const line of message.split('\n')) {
    const m = new RegExp(`^${key}:\\s*(.+)$`).exec(line);
    if (m) out.push(m[1]!.trim());
  }
  return out;
}

/** The policy operations the commits in `theirs` that `ours` does not hold name and this device lacks (0071): cheap, to know before anything else is done. */
export async function policyWaits(git: Git, ours: string | null, theirs: string, known: Set<string>): Promise<string[]> {
  const log = (await git.run(['log', '--format=%B%x1e', ...(ours ? [`${ours}..${theirs}`] : [theirs])], { allowFail: true })).stdout;
  const out = new Set<string>();
  for (const named of trailers(log, POLICY_TRAILER)) for (const h of named.split(/\s+/)) if (/^[0-9a-f]{64}$/.test(h) && !known.has(h)) out.add(h);
  return [...out].sort();
}

/**
 * The context as the gate judges by (0112): a signing key is someone's, and a
 * device's person someone, only where the policy has them in the workspace or
 * had them (their cutoff); else no one, as a key no identity vouched for.
 */
function membersOnly(ctx: GateContext): GateContext {
  if (!ctx.policy.founded) return ctx;
  const counts = (p: string) => ctx.policy.role(p) !== null || ctx.policy.cutoffs.has(p);
  const from = ctx.from === undefined || ctx.from === null || ctx.servers?.has(ctx.from) || counts(ctx.from) ? ctx.from : null;
  const cutKeys = ctx.cutKeys && new Map([...ctx.cutKeys].filter(([, g]) => counts(g.person)));
  return {
    ...ctx,
    from,
    ...(cutKeys ? { cutKeys } : {}),
    personOf: (k) => {
      const p = ctx.personOf(k);
      return p && counts(p) ? p : null;
    },
    rawPersonOf: (k) => ctx.personOf(k),
  };
}

/** Whether a commit is one of `heads` or in their history. */
async function among(git: Git, c: string, heads: string[]): Promise<boolean> {
  for (const h of heads) if (h === c || (await git.run(['merge-base', '--is-ancestor', c, h], { allowFail: true })).code === 0) return true;
  return false;
}

/**
 * Whose a commit is, and whether it is refused whatever the rules (`cut`): by
 * its signer's person; past their cutoff, or a server's (now or before), cut;
 * signed by no one known, the device it came from's (0099), cut where that is a
 * server or no one in the workspace. The same for every commit judged, and for
 * the changes a merge says it kept out (mergeChanges).
 */
async function attribute(git: Git, c: string, ctx: GateContext): Promise<{ by: string | null; cut: boolean; stranger: string | null }> {
  const signer = await commitSigner(git, c);
  let by = signer ? ctx.personOf(signer) : null;
  // Someone the records say the key is, but not in the workspace, at least not yet (0121).
  const raw = signer && !by ? ctx.rawPersonOf?.(signer) ?? null : null;
  const stranger = raw && !ctx.cutKeys?.has(signer!) ? raw : null;
  let cut = false;
  const gone = signer ? ctx.cutKeys?.get(signer) : undefined;
  if (gone) {
    if (await among(git, c, gone.heads)) by = gone.person;
    else cut = true;
  } else if (by && ctx.policy.cutoffs.has(by) && !(await among(git, c, ctx.policy.cutoffs.get(by)!))) cut = true;
  // A server's (0099): no change of its counts, whatever the rules.
  if (signer && ctx.servers?.has(signer)) {
    cut = true;
    by = signer;
  }
  // Signed by no one known here: as the device it came from made it (0099). From a server, or from a device that is no
  // one in the workspace, refused, whatever the rules; from a person's, judged as theirs.
  if (!cut && !by && !gone && ctx.from !== undefined) {
    if (ctx.from === null || ctx.servers?.has(ctx.from)) cut = true;
    if (ctx.from !== null) by = ctx.from;
  }
  return { by, cut, stranger };
}

/** Judge the commits in `theirs` that `ours` does not hold (null: none, a history arriving for the first time). */
export async function gate(git: Git, ours: string | null, theirs: string, given: GateContext): Promise<GateResult> {
  const ctx = membersOnly(given);
  const none: GateResult = { keeps: new Map(), refused: [], waitFor: [] };
  const range = ours ? [`${ours}..${theirs}`] : [theirs];
  // The policy operations they name, all at once first (0071): if one has not come, nothing else is judged yet.
  const messages = new Map<string, string>();
  const log = (await git.run(['log', '--format=%H%x00%B%x1e', ...range], { allowFail: true })).stdout;
  for (const entry of log.split('\x1e')) {
    const at = entry.indexOf('\0');
    if (at < 0) continue;
    messages.set(entry.slice(0, at).trim(), entry.slice(at + 1));
  }
  const waitFor = new Set<string>();
  for (const message of messages.values()) for (const named of trailers(message, POLICY_TRAILER)) for (const h of named.split(/\s+/)) if (/^[0-9a-f]{64}$/.test(h) && !ctx.known.has(h)) waitFor.add(h);
  if (waitFor.size) return { ...none, waitFor: [...waitFor].sort() };
  const list = (await git.run(['rev-list', '--topo-order', '--reverse', '--parents', ...range], { allowFail: true })).stdout.split('\n').filter(Boolean).map((l) => l.split(' '));
  if (!list.length) return none;
  const cutKeys = ctx.cutKeys ?? new Map<string, { person: string; heads: string[] }>();
  // Last refused change of each file (null once someone who may change it has), and the commit that proposes its text:
  // as it stands at each commit, from the commits before it (0135), and at the last, what is refused of the whole.
  let tainted = new Map<string, { commit: string; by: string | null } | null>();
  const states = new Map<string, typeof tainted>();
  const blobAt = async (commit: string, path: string) => (await git.run(['rev-parse', '-q', '--verify', `${commit}:${path}`], { allowFail: true })).stdout.trim();
  /**
   * What stands refused as a commit begins: what did at its parent. A change by someone who may takes up a refused one
   * only where it was made on top of it, not beside it (0135: judged in the order the commits are listed, a refused
   * change merged with an allowed one to the same file passed whenever the allowed one was listed last, which the
   * merge's maker chooses by the order of its parents). At a merge, what was refused on one side still is, unless the
   * merge has the file as it is on a side where nothing of it is refused: then the refused change is not in it.
   */
  const inherited = async (c: string, parents: string[]): Promise<typeof tainted> => {
    // A parent before these commits: nothing refused there.
    const sides = parents.map((p) => states.get(p));
    if (parents.length < 2) return new Map(sides[0] ?? []);
    const state: typeof tainted = new Map();
    for (const path of new Set(sides.flatMap((side) => (side ? [...side.keys()] : [])))) {
      const refusedOn = sides.map((side) => side?.get(path) ?? null);
      const t = refusedOn.find((r) => r) ?? null;
      let stands = !!t;
      if (t) {
        const here = await blobAt(c, path);
        for (let i = 0; i < parents.length && stands; i++) if (!refusedOn[i] && (await blobAt(parents[i]!, path)) === here) stands = false;
      }
      state.set(path, stands ? t : null);
    }
    return state;
  };
  // Write rules, or cutoffs, to judge by; else only what no one brings in this way (unsafePaths).
  // From a server or a device no one in (0099), every commit is looked at: one no one known signed is refused.
  const judging = ctx.policy.rules.size > 0 || cutKeys.size > 0 || ctx.policy.cutoffs.size > 0 || !!ctx.servers?.size || ctx.from === null;
  type Taint = { commit: string; by: string | null } | null;
  // What each commit says of each file it changes, judged once (0099): a commit never changes, so with the same records,
  // the same space and the same device bringing it, the same; asked again for every merge and both sides of it, else.
  // People whose keys signed work here but who are not in the workspace yet, waited for (0121).
  const waitPeople = new Set<string>();
  for (const [c, ...parents] of list as [string, ...string[]][]) {
    const key = ctx.cache && ctx.cacheKey ? `${c}\0${ctx.cacheKey}\0${ctx.space ?? ''}\0${ctx.from === undefined ? '-' : ctx.from ?? 'none'}` : null;
    const known = key ? ctx.cache!.get(key) : undefined;
    tainted = await inherited(c, parents);
    states.set(c, tainted);
    if (known) {
      for (const [path, t] of known) tainted.set(path, t);
      continue;
    }
    const said: [string, Taint][] = [];
    const strangerBefore = waitPeople.size;
    await judgeOne(c, parents, (path, t) => {
      tainted.set(path, t);
      said.push([path, t]);
    });
    // Not kept where it is waited on (0121): judged again once the person's join has come, or the wait is over.
    if (key && waitPeople.size === strangerBefore) {
      ctx.cache!.set(key, said);
      // The oldest let go of, past so many.
      if (ctx.cache!.size > GATE_CACHE_MAX) ctx.cache!.delete(ctx.cache!.keys().next().value!);
    }
  }
  async function judgeOne(c: string, parents: string[], set: (path: string, t: Taint) => void): Promise<void> {
    // A commit touching anyone's own files (0082) is judged, rules or none: they are their owners' alone.
    const quick = judging ? null : (await git.run(['diff-tree', '-r', '--no-commit-id', '--name-only', '-z', '--no-renames', '--root', ...(parents.length >= 2 ? [parents[0]!] : []), c])).stdout.split('\0').filter(Boolean);
    if (quick && (!ctx.policy.founded || !quick.some((p) => ownerOf(p)))) {
      const changed = quick;
      const unsafe = await unsafePaths(git, c, parents, changed, ctx.policy);
      if (!unsafe.size) {
        for (const path of changed) set(path, null);
        return;
      }
      const signer = await commitSigner(git, c);
      const by = signer ? ctx.personOf(signer) : null;
      for (const path of changed) set(path, unsafe.has(path) ? { commit: c, by } : null);
      return;
    }
    const message = messages.get(c) ?? await git.out(['show', '-s', '--format=%B', c]);
    const { by, cut, stranger } = await attribute(git, c, ctx);
    // Signed by someone not in the workspace, at least not here yet (0121): waited for, not refused for good (merged, a
    // refusal is in the history for ever), while their join may still come; then judged as any.
    if (stranger && ctx.waitForPerson?.(stranger)) {
      waitPeople.add(stranger);
      return;
    }
    // A merge a server made (0099) is made again here whatever version of merging it names: else, naming another, it
    // could take one side's version of a file and so undo the other side's change unseen.
    const serverMade = !!by && !!ctx.servers?.has(by);
    const changed = parents.length >= 2
      ? await mergeChanges(git, c, parents, message, ctx, serverMade)
      : (await git.run(['diff-tree', '-r', '--no-commit-id', '--name-only', '-z', '--no-renames', '--root', c])).stdout.split('\0').filter(Boolean);
    const unsafe = await unsafePaths(git, c, parents, changed, ctx.policy);
    // Someone's own files moved unchanged with their document (0082): anyone may.
    const moved = parents.length >= 2 ? new Set<string>() : await ownMoves(git, c);
    for (const path of changed) {
      // Someone's own file counts as theirs only beside a document that is there (in the commit, or before it: one deleted).
      const beside = ownerOf(path) ? await besideDocument(git, c, parents[0] ?? null, path) : undefined;
      // By someone who may: taken, and whatever was refused before it with it.
      if (!cut && !unsafe.has(path) && (ctx.policy.mayWrite(by, path, ctx.space ?? null, beside) || moved.has(path))) set(path, null);
      else set(path, { commit: c, by });
    }
  }
  // Waiting for someone's join (0121): said as waiting, as for policy operations not here yet.
  if (waitPeople.size) return { ...none, waitFor: [...waitPeople].sort().map((p) => `person:${p}`) };
  const keeps = new Map<string, string | null>();
  const refused: GateResult['refused'] = [];
  for (const [path, t] of [...tainted].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!t) continue;
    const here = ours ? (await git.run(['ls-tree', '-z', ours, '--', path])).stdout.split('\0').filter(Boolean)[0] : undefined;
    keeps.set(path, here ? here.split(/\s+/)[2]! : null);
    refused.push({ commit: t.commit, path, by: t.by ? ctx.nameOf(t.by) ?? null : null });
  }
  return { keeps, refused, waitFor: [] };
}

/** Whether a file is beside a document that is there: in the commit, or (a document deleted with it) in its first parent. */
async function besideDocument(git: Git, commit: string, parent: string | null, path: string): Promise<boolean> {
  for (const doc of documentsBeside(path)) {
    for (const at of [commit, parent]) {
      if (at && (await git.run(['cat-file', '-e', `${at}:${doc}`], { allowFail: true })).code === 0) return true;
    }
  }
  return false;
}

/**
 * The paths of a commit (not a merge) that move people's own files unchanged
 * with their documents (0082): one taken away and the same content put under the
 * same name elsewhere, where the document its folder was beside was taken away
 * and the document the new one is beside was put there, in the same commit. A
 * document renamed carries the files kept beside it this way, everyone's:
 * moving them changes nothing of theirs. A move of them anywhere else is not one.
 */
async function ownMoves(git: Git, commit: string): Promise<Set<string>> {
  const out = new Set<string>();
  const raw = (await git.run(['diff-tree', '-r', '-z', '--no-commit-id', '--no-renames', '--root', commit], { allowFail: true })).stdout.split('\0');
  const deleted = new Set<string>();
  const addedAll = new Set<string>();
  const gone = new Map<string, string[]>();
  const added: { path: string; key: string }[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const m = /^:\d+ \d+ ([0-9a-f]+) ([0-9a-f]+) ([ADM])/.exec(raw[i]!);
    const path = raw[i + 1]!;
    if (!m) continue;
    if (m[3] === 'D') deleted.add(path);
    if (m[3] === 'A') addedAll.add(path);
    if (!ownerOf(path)) continue;
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (m[3] === 'D') gone.set(`${name}\0${m[1]}`, [...(gone.get(`${name}\0${m[1]}`) ?? []), path]);
    else if (m[3] === 'A') added.push({ path, key: `${name}\0${m[2]}` });
  }
  // Whether `from` and `to` are beside documents moved in this commit, by the same ending (`.annotations`).
  const withDocument = (from: string, to: string) => documentsBeside(from).some((d1) => {
    const ending = from.slice(d1.length, from.lastIndexOf('/'));
    const d2 = to.slice(0, to.lastIndexOf('/') - ending.length);
    return deleted.has(d1) && addedAll.has(d2) && to.slice(d2.length, to.lastIndexOf('/')) === ending;
  });
  for (const a of added) {
    const from = gone.get(a.key);
    const i = from?.findIndex((f) => withDocument(f, a.path)) ?? -1;
    if (i < 0) continue;
    out.add(a.path);
    out.add(from!.splice(i, 1)[0]!);
  }
  return out;
}

/** A path as a disk that tells neither case nor Unicode forms apart takes it (most Macs', Windows'). */
export const foldPath = (path: string) => path.normalize('NFC').toLowerCase();

/** A path and each folder it is in: `a/b/c` → `a/`, `a/b/`, `a/b/c`. */
const prefixes = (path: string) => path.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/') + (i < parts.length - 1 ? '/' : ''));

/**
 * The paths a commit changes that no one may bring in this way: a link (a
 * symlink: git checks it out as one, and it can point anywhere), or a path new
 * in it that is another in it, or one a rule names, but for case or Unicode
 * form (on a disk that tells them apart by neither, the same file).
 */
async function unsafePaths(git: Git, commit: string, parents: string[], changed: string[], policy: Policy): Promise<Set<string>> {
  const out = new Set<string>();
  if (!changed.length) return out;
  const modes = await entries(git, commit, changed);
  for (const [path, mode] of modes) if (mode === '120000') out.add(path);
  // New here: in the commit, and not in its first parent (as it is spelled).
  const before = parents[0] ? await entries(git, parents[0], changed) : new Map<string, string>();
  const added = changed.filter((p) => modes.has(p) && !before.has(p));
  if (!added.length) return out;
  // Each spelling of each path and folder in the commit, and in the rules, by how a disk folds it.
  const spellings = new Map<string, Set<string>>();
  const note = (p: string) => {
    const f = foldPath(p);
    const had = spellings.get(f);
    if (had) had.add(p);
    else spellings.set(f, new Set([p]));
  };
  const tree = (await git.run(['ls-tree', '-r', '-z', '--name-only', commit])).stdout.split('\0').filter(Boolean);
  for (const p of tree) for (const q of prefixes(p)) note(q);
  for (const key of policy.perms.keys()) if (key && !key.startsWith('h:')) note(key);
  for (const p of added) if (prefixes(p).some((q) => [...(spellings.get(foldPath(q)) ?? [])].some((x) => x !== q))) out.add(p);
  return out;
}

/** The entries for some paths in a commit: path → mode (none for a path it has not). */
async function entries(git: Git, commit: string, paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < paths.length; i += 500) {
    // The paths as they are spelt in the commits (git on a Mac would otherwise compose them, and find another).
    const listed = (await git.run(['-c', 'core.precomposeunicode=false', '--literal-pathspecs', 'ls-tree', '-z', '--full-tree', commit, '--', ...paths.slice(i, i + 500)], { allowFail: true })).stdout;
    for (const entry of listed.split('\0').filter(Boolean)) {
      const tab = entry.indexOf('\t');
      if (tab > 0) out.set(entry.slice(tab + 1), entry.split(' ')[0]!);
    }
  }
  return out;
}

/** A file's blob in a commit; null if it has none. */
async function blobAt(git: Git, commit: string, path: string): Promise<string | null> {
  const r = await git.run(['rev-parse', '-q', '--verify', `${commit}:${path}`], { allowFail: true });
  return r.code === 0 ? r.stdout.trim() : null;
}

/**
 * What a merge holds of its own: the files where it differs from the merge of
 * its parents as this device makes it (where it was made by the same version
 * of merging; else, where it differs from both parents), but for those it kept
 * as one side had them, saying so.
 */
async function mergeChanges(git: Git, merge: string, parents: string[], message: string, ctx: GateContext, strict = false): Promise<string[]> {
  const files = async (a: string, b: string) => (await git.run(['diff-tree', '-r', '--name-only', '-z', '--no-renames', a, b])).stdout.split('\0').filter(Boolean);
  // Where the two sides parted (null: no common history, or not two sides).
  let base: string | null | undefined;
  const mergeBase = async () => {
    if (base === undefined) base = parents.length === 2 ? ((await git.run(['merge-base', parents[0]!, parents[1]!], { allowFail: true })).stdout.trim() || null) : null;
    return base;
  };
  let differs: string[];
  const version = trailers(message, MERGE_TRAILER)[0];
  if (parents.length === 2 && ctx.remake && (strict || version === ctx.mergeTrailer)) {
    differs = await files(await ctx.remake(parents[0]!, parents[1]!), `${merge}^{tree}`);
  } else if (parents.length > 2) {
    // Kuraa makes no merge of more than two (0112): what one holds differing from any parent is its maker's own change,
    // else it could take the history's oldest version of a file, which no one parent differs from, unseen.
    const sets = await Promise.all(parents.map((p) => files(p, merge)));
    differs = [...new Set(sets.flat())].sort();
  } else {
    const sets = await Promise.all(parents.map((p) => files(p, merge)));
    differs = sets[0]!.filter((p) => sets.every((s) => s.includes(p)));
    // Made by another version of merging, so not made again (0112): a change one side made since they parted that the
    // merge does not hold is its maker's own change too, else a merge could undo it by taking the other side's file.
    const parted = await mergeBase();
    if (parted && parents.length === 2) {
      const mine = new Set(differs);
      for (const p of parents) {
        for (const path of await files(parted, p)) {
          if (mine.has(path)) continue;
          if ((await blobAt(git, merge, path)) !== (await blobAt(git, p, path))) mine.add(path);
        }
      }
      differs = [...mine].sort();
    }
  }
  const kept = new Set(message.split('\n').map((l) => /^Kept (.+) as it was: not .+ to change$/.exec(l)?.[1]).filter((x): x is string => !!x));
  const out: string[] = [];
  // Where both sides' changes were kept out, the merge keeps the file as it was where they parted (host.ts, judgeBoth).
  /**
   * Whether this device would itself keep out the change a merge says it kept out
   * (0099): the last change to the path on each side whose version the merge does
   * not hold was made by someone who may not change it here (or by a server, or no
   * one known). A merge's word alone would let whoever made it undo anyone's change.
   */
  const wouldRefuse = async (path: string, mine: string | null): Promise<boolean> => {
    const parted = await mergeBase();
    for (const p of parents) {
      if ((await blobAt(git, p, path)) === mine) continue;
      const last = (await git.run(['log', '-1', '--format=%H', ...(parted ? [`${parted}..${p}`] : [p]), '--', path], { allowFail: true })).stdout.trim();
      if (!last) continue;
      // Whose it is as the gate would judge it (attribute): a change this device would take, not kept out.
      const { by: who, cut } = await attribute(git, last, ctx);
      if (cut || !who) continue;
      if (ctx.policy.mayWrite(who, path, ctx.space ?? null)) return false;
    }
    return true;
  };
  for (const path of differs) {
    if (kept.has(path)) {
      const mine = await blobAt(git, merge, path);
      let fromSide = false;
      for (const p of parents) if ((await blobAt(git, p, path)) === mine) fromSide = true;
      const parted = fromSide ? null : await mergeBase();
      if (!fromSide && parted && (await blobAt(git, parted, path)) === mine) fromSide = true;
      if (fromSide && (await wouldRefuse(path, mine))) continue;
    }
    out.push(path);
  }
  return out;
}
