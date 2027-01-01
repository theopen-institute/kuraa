// Who may change what, applied where work comes in (docs/decisions/0066-permissions-without-a-centre.md, step 3).
//
// Bringing another copy's commits in, each commit that is new here is judged by
// who signed it (the person their signing key is) against the workspace's write
// rules (policy.ts). A file whose last change among them is by someone who may
// not change it keeps this side's version in the merge; the change is refused,
// and kept on record in the merge (`Kuraa-Refused`). A later change by someone who
// may takes the file up. A change by someone who may, coming in beneath the refused one, is brought in first
// (1039: GateResult.beneath), so the version kept holds it.
// Every device holding the same policy judges the same commits alike.
//
// Signed commits say which policy they were made under (`Kuraa-Policy`): a
// device that does not hold that much of the policy yet waits before bringing
// them in, so it never judges by less than their maker knew. It asks the device
// they came from, which holds every operation its commits name (it waited for
// them itself): one it says it does not hold is no one's, and is not waited for
// (peers.ts, knownFrom); the commits are judged by the policy held.
//
// Cutoffs (step 4; one record since 0712, cuts.ts): a commit signed by a key no longer its person's (revoked, or
// dropped when their identity was recovered), or by someone taken out of the
// workspace, counts only if it is among the commits that the revocation or
// removal named (what its maker had then); any other is refused, whatever the
// rules, every file it changes kept as it was here. So is any commit signed by a
// server's key (0099: a server changes nothing), now or after its drop; its
// merges, as anyone's, are judged only by what they hold beyond the merge.
// In a space the removal left open (0959: its maker held nothing of it), its
// readers' cutoffs of it count too; until one has come, such a commit waits,
// as for policy operations not here yet, and is not refused. A commit their cutoff names that is not here is
// waited for too, an hour (1000, A1); refused then by what is here, the merge says so (UNSURE_TRAILER), and the
// change is put back once that commit has come and it counts (1039: countsNow; bringing.ts, restoreCounted).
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
// A commit counts as its signer's only in the workspace it was made in (0975): a person signs with one key in every
// workspace they are in, so a commit of theirs from another, brought here by someone in both, would count as their
// change here. Each commit the host signs names its workspace (`Kuraa-Workspace`); one naming another counts as one no
// one known signed, the bringing device's. One made before commits named it counts as its signer's where the policy it
// names (`Kuraa-Policy`) is all held here: another workspace's operations never are. In a history judged whole (a
// space's or a branch's first, which its sender answers for, 0970), as before: the operations before a fresh start
// (0712) or a claim (0753), which no device holds, are named there by this workspace's own past, and cannot be told
// apart from another's.
//
// Merge commits are made again (step 4): what one holds beyond the merge of its
// parents as this device makes it is its own change, by whoever signed it (a
// merge is no one's: since 0077 none carries a live room's text), judged as any
// change is. A file it kept as one
// side had it, saying so, is no change of its own. A merge made by another
// version of merging is checked for what it holds that neither parent did, and
// for any change a side made that it does not hold (0112); one of more than two
// parents, which Kuraa never makes, for whatever differs from any of them.
import { renamesFollowed } from '../merging.js';
import type { Repository } from '../repository.js';
import { commitSigner } from '../signing.js';
import { companionShaped, documentsBeside, type Policy } from './policy.js';
import { cutOf, judgeUnder, type Cut } from './cuts.js';
import { ownerOf } from '@kuraa-writer/kernel/references';
import { isHexKey } from './shapes.js';
import { SPACES } from '../base/spaceRefs.js';
import { unnameable } from '../base/files.js';
import { FORMAT_FILE } from '../base/formatFile.js';

/**
 * Whether someone may change a path, as every device judges it (0975): as the policy's rules say, and the core's own.
 * What `.kuraa/format.json` requires (0208) pauses saving on every device whose Kuraa does not know it: a name no Kuraa
 * will ever know pauses it for good, so only the workspace's admins change the file, rules or none.
 */
export function mayChange(policy: Policy, by: string | null, path: string, space: string | null = null, beside?: boolean): boolean {
  if (path === FORMAT_FILE && policy.founded && !policy.isAdmin(by)) return false;
  return policy.mayWrite(by, path, space, beside);
}

/**
 * Whether a change in a commit that counts (attribute: not cut) is its maker's to make: as mayChange says, and, for
 * someone out of the workspace since, their own file (0082), theirs as it was. Asked as the policy stands now they
 * read nothing, and a device bringing their notes in for the first time after they were taken out refused them (the
 * reviews of 23 December). The one question for a commit (judgeOne) and for what a merge says it kept out
 * (wouldRefuse), or a merge could undo what the gate takes.
 */
function mayChangeCounted(policy: Policy, by: string | null, path: string, space: string | null, beside?: boolean): boolean {
  if (by && ownerOf(path) === by && policy.out.people.has(by) && (beside ?? companionShaped(path))) return true;
  return mayChange(policy, by, path, space, beside);
}

/**
 * Whether a commit is in the history a restriction's maker held (1055: Policy.stands), in the workspace's own or, in
 * a space's, among the spaces' tips: there, what the rules now refuse stands as that device had it, so a change taken
 * before its maker was restricted is not undone by a device that hears of both at once, and a refusal made before stays
 * a refusal (the merge that kept it out stands too). `absent`: where it is not, the tips not held here, in whose
 * history it may be. Never of someone's own file (0082) or the workspace's format, which no restriction's maker may
 * change for another.
 */
async function stood(git: Repository, policy: Policy, c: string, path: string, space: string | null): Promise<{ is: boolean; absent: string[] }> {
  const heads = space ? policy.stands.inSpaces : policy.stands.commits;
  if (!heads.length || ownerOf(path) || path === FORMAT_FILE) return { is: false, absent: [] };
  const memo = stoodMemo.get(policy) ?? new Map<string, boolean>();
  stoodMemo.set(policy, memo);
  const key = `${space ?? ''}\0${c}`;
  const kept = memo.get(key);
  if (kept !== undefined) return { is: kept, absent: [] };
  const absent: string[] = [];
  let is = false;
  for (const h of heads) {
    if (h === c) is = true;
    else if (!(await git.has(h))) absent.push(h);
    else if (await git.isAncestor(c, h)) is = true;
    if (is) break;
  }
  // Kept while it rests on nothing not here; so many, the oldest let go of.
  if (is || !absent.length) {
    memo.set(key, is);
    if (memo.size > GATE_CACHE_MAX) memo.delete(memo.keys().next().value!);
  }
  return { is, absent: is ? [] : absent };
}
const stoodMemo = new WeakMap<Policy, Map<string, boolean>>();

/** Whether a change by `by` counts by the rules, or as one in a history that stands (stood): the one question, wherever the gate asks it. */
async function countsByRule(git: Repository, ctx: GateContext, c: string, by: string | null, path: string, beside?: boolean): Promise<boolean> {
  return mayChangeCounted(ctx.policy, by, path, ctx.space ?? null, beside) || (await stood(git, ctx.policy, c, path, ctx.space ?? null)).is;
}

/**
 * Whether someone may change a path here, before the commit is made (1000 R1): as the gate will judge it (mayChange),
 * where a policy counts; anyone, anything, where none does (a workspace not shared). The host asks it on every way of
 * its own to a commit (PathRules.mayChangeHere: the space the path is in, and whether a document is beside it, as the
 * gate looks), so that what is refused is refused as the person acts, not found after (FileAccess.notKept).
 */
export function mayChangeHere(policy: Policy, by: string | null, path: string, space: string | null = null, beside?: boolean): boolean {
  return !policy.founded || mayChange(policy, by, path, space, beside);
}

/** Whether a document a person's own file would be beside is there (documentsBeside): as besideDocument asks of a commit, of what `has` holds. */
export async function besideOne(path: string, has: (doc: string) => boolean | Promise<boolean>): Promise<boolean> {
  for (const doc of documentsBeside(path)) if (await has(doc)) return true;
  return false;
}

/** The trailer a signed commit names the policy it was made under with: the policy's heads. */
export const POLICY_TRAILER = 'Kuraa-Policy';
/** The trailer a signed commit names the workspace it was made in with: its ID (0975). */
export const WORKSPACE_TRAILER = 'Kuraa-Workspace';
/** How many commits' verdicts are kept (GateContext.cache). */
const GATE_CACHE_MAX = 50_000;

/** A merge's record of a change it refused: `<commit> <path>`. */
export const REFUSED_TRAILER = 'Kuraa-Refused';
/** The changes a merge says it refused (REFUSED_TRAILER), as it says them. The one place that reads it. */
export function refusalsIn(message: string): { commit: string; path: string }[] {
  return trailers(message, REFUSED_TRAILER).flatMap((v) => {
    const m = /^([0-9a-f]{40,64}) (.+)$/.exec(v);
    return m ? [{ commit: m[1]!, path: m[2]! }] : [];
  });
}
/** The merges that refused a change, asked of a log (Repository.log). */
export const REFUSING = { merges: 'only', max: 500, grep: `^${REFUSED_TRAILER}: ` } as const;
/**
 * A merge's record that a change it refused was refused by what was here (1039, the gate's 2; 1058): its maker out of
 * the workspace and a commit their cutoff names not held, their join not here, or policy it names not held, each
 * waited for no longer. `<commit> <path>`, as the refusal. Judged again as work comes in (countsNow), and the change
 * put back where it counts (bringing.ts, restoreCounted).
 */
export const UNSURE_TRAILER = 'Kuraa-Unsure';
/** A commit's record that it puts back a change refused so, which counts: `<commit> <path>`, as the refusal. */
export const RESTORED_TRAILER = 'Kuraa-Restored';

export interface GateResult {
  /** Files that keep this side's version: path → its blob here (null: not here). */
  keeps: Map<string, string | null>;
  /** The changes refused, for the merge to keep on record: the commit proposing each file's text, and whose it is. */
  refused: { commit: string; path: string; by: string | null; unsure?: true }[];
  /** Policy operations named by commits coming in that this device does not hold yet: wait for them. */
  waitFor: string[];
  /**
   * Commits coming in that hold a file as someone who may change it left it, beneath a change of it that is refused
   * (1039, the gate's 1): each is brought in first (merging.ts, mergeJudged), so that the file kept as it is here holds
   * the allowed change, and refusing what was made on top of it takes nothing else away.
   */
  beneath?: string[];
}

/** A merge's record of which version of merging made it. */
export const MERGE_TRAILER = 'Kuraa-Merge';

export interface GateContext {
  policy: Policy;
  /** The space whose history is judged (null: the workspace's own): who reads what is in it, for a person's own files (0082). */
  space?: string | null;
  /** Signing keys out (dropped, or no longer their person's), each its cut: whose they were, and the commits that still count (Identity.cutKeys). */
  cutKeys?: Map<string, Cut>;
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
  /**
   * The signing key, out, of the device the commits came from, where it is no one's now (0970 mended: a first history
   * its person's recovery left behind). What no one known signed is judged as that key's: its person's, only among the
   * commits its cut keeps, as what it signed is.
   */
  fromKey?: string;
  /** The tree of the merge of two commits, as this device makes it; and what its merges' trailer says (merging.ts, mergeTrailerValue). */
  remake?: (a: string, b: string) => Promise<string>;
  mergeTrailer?: string;
  /** The policy operations this device holds; and waits for no more (bringing.ts, knownFrom). */
  known: Set<string>;
  /** The policy operations this device holds whole (bringing.ts, wholeOps): those a commit's policy line names, for it to count as made here (0975). None: `known`. */
  held?: Set<string>;
  /**
   * This workspace's ID, for what a commit says it was made in (0975): here, or in one it was forked from (1069:
   * Policy.forks), whose work it goes on from. None: not asked (a commit counts as its signer's wherever it was made,
   * as before).
   */
  workspace?: string;
  /** Set by the gate: whether the history is judged whole (a first history, `ours` null). */
  whole?: boolean;
  /** The person (identity ID) a signing key is; null if no one's. */
  personOf(signingKey: string): string | null;
  /**
   * Whether to wait for someone whose key signed work but who is not in the
   * workspace yet (0121: their join may not have come here), rather than refuse
   * their work for good; asked once for each, it says no once waited on long
   * enough. None: never waited for.
   */
  waitForPerson?(person: string): boolean;
  /**
   * Whether to wait still for a reader's cutoff of a space a removal left open (0959), rather than refuse what the
   * removed person did there (`<person or key>/<space>`). Bringing work in waits an hour (bringing.ts), as for a commit
   * below. None: never waited for, refused.
   */
  waitForCutoff?(wait: string): boolean;
  /**
   * Whether to wait for a commit a cut names that is not here (1000, A1: its remover had it; it comes as their work
   * does), rather than judge what the person did by what is here. Bringing work in waits an hour (bringing.ts: a
   * refusal resting on a commit not here is written into a merge, for everyone; but a commit no device connected here
   * will bring would hold everything back for good). None: never waited for, judged by what is here (cut, unless a
   * commit held here keeps it), for who writes no refusal by it (a join's first copy, join.ts).
   */
  waitForCommit?(commit: string): boolean;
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
export async function policyWaits(git: Repository, ours: string | null, theirs: string, known: Set<string>, policy: Policy): Promise<string[]> {
  return unheldNamed((await git.log({ from: [theirs], not: await heldTips(git, ours) })).filter((c) => !madeBefore(c.message, policy)), known);
}

/**
 * What this device holds already, to wait for nothing a commit of it names (0935): `ours`, and the tips of its own
 * branches and spaces. Each was taken here (judged then) or made here. A branch this device holds none of by its name,
 * merged long since into one it holds, was otherwise read from its first commit, and waited for operations named before
 * a fresh start (0712) that no device holds (Field Notes on the iPhone, 2026-12-19).
 */
async function heldTips(git: Repository, ours: string | null): Promise<string[]> {
  return [...new Set([...(ours ? [ours] : []), ...(await git.refs('refs/heads/', SPACES)).map((r) => r.oid)])];
}

/**
 * The policy operations these commits name and this device lacks (0071), save those named only by commits that later
 * work was built on, a commit whose own policy line this device holds whole (0898). That commit's maker judged them
 * with the policy it names, which holds all an honest maker held; what they name that it does not is an operation no
 * device holds, as those before a fresh start (0712) are: never coming, and never to be waited for.
 */
function unheldNamed(commits: { oid: string; parents: string[]; message: string }[], known: Set<string>): string[] {
  const named = (message: string) => trailers(message, POLICY_TRAILER).flatMap((n) => n.split(/\s+/)).filter(isHexKey);
  const byOid = new Map(commits.map((c) => [c.oid, c]));
  const builtOn = new Set<string>();
  const stack = commits.filter((c) => {
    const n = named(c.message);
    return n.length > 0 && n.every((h) => known.has(h));
  }).flatMap((c) => c.parents);
  for (let oid = stack.pop(); oid !== undefined; oid = stack.pop()) {
    const c = byOid.get(oid);
    if (!c || builtOn.has(oid)) continue;
    builtOn.add(oid);
    stack.push(...c.parents);
  }
  const out = new Set<string>();
  for (const c of commits) if (!builtOn.has(c.oid)) for (const h of named(c.message)) if (!known.has(h)) out.add(h);
  return [...out].sort();
}

/**
 * The context as the gate judges by (0112): a signing key is someone's, and a
 * device's person someone, only where the policy has them in the workspace or
 * had them (their cutoff); else no one, as a key no identity vouched for.
 */
function membersOnly(ctx: GateContext): GateContext {
  if (!ctx.policy.founded) return ctx;
  const counts = (p: string | null) => !!p && (ctx.policy.role(p) !== null || ctx.policy.out.people.has(p));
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

/** Whether a workspace is one this one was forked from (1069). */
const cameFrom = (policy: Policy, workspace: string): boolean => policy.forks.some((f) => f.workspace === workspace);

/** Whether a commit was made in a workspace this one was forked from alone (1069): the policy it names is that one's, which never comes here. */
const madeBefore = (message: string, policy: Policy): boolean => {
  const names = trailers(message, WORKSPACE_TRAILER).flatMap((n) => n.split(/\s+/)).filter((n) => n);
  return names.length > 0 && names.every((n) => cameFrom(policy, n));
};

/**
 * Whether a signed commit was made in this workspace (0975), so counts as its signer's here. One naming its workspace,
 * where every name is this one's, or one it was forked from (1069: its past, and what was written there and not brought
 * together yet as it was forked); and, unless the history is judged whole, every policy operation it names held here whole. A commit made in another workspace names
 * that one, or (made before commits named one) that workspace's operations, which are never this one's. An honest
 * commit of this workspace names operations its maker held: here too, once they come, as they are waited for.
 */
function madeHere(message: string, ctx: GateContext): boolean {
  if (!ctx.workspace) return true;
  const names = trailers(message, WORKSPACE_TRAILER).flatMap((n) => n.split(/\s+/)).filter((n) => n);
  if (!names.every((n) => n === ctx.workspace || cameFrom(ctx.policy, n))) return false;
  // Its signer's own word that it was made here (1039, the gate's 3): enough, whatever policy it names. An operation
  // waited for an hour and given up on would else make it the bringing device's: refused from a server, taken from
  // its maker's own device.
  if (ctx.whole || names.length) return true;
  const held = ctx.held ?? ctx.known;
  return trailers(message, POLICY_TRAILER).flatMap((n) => n.split(/\s+/)).filter(isHexKey).every((h) => held.has(h));
}

/**
 * Whether a commit is judged without something it rests on, waited for no longer (1058): signed by someone the records
 * know and the policy has not in yet (their join given up on after ten minutes), or naming policy operations not held
 * (given up on after the hour). A refusal of it is by what is here: said so in its merge (UNSURE_TRAILER), judged
 * again as work comes in (countsNow), and put back once it counts. Before, such a refusal was for good, on every
 * device, and only a refusal resting on a cutoff's commit could be put back.
 */
function gaveUpOn(message: string, stranger: string | null, ctx: GateContext): boolean {
  if (stranger) return true;
  if (madeBefore(message, ctx.policy)) return false;
  const held = ctx.held ?? ctx.known;
  return trailers(message, POLICY_TRAILER).flatMap((n) => n.split(/\s+/)).filter(isHexKey).some((h) => !held.has(h));
}

/**
 * Whose a commit is, and whether it is refused whatever the rules (`cut`): by
 * its signer's person; past their cutoff, or a server's (now or before), cut;
 * signed by no one known, the device it came from's (0099), cut where that is a
 * server or no one in the workspace. The same for every commit judged, and for
 * the changes a merge says it kept out (mergeChanges).
 */
async function attribute(git: Repository, c: string, ctx: GateContext, message?: string): Promise<{ by: string | null; cut: boolean; stranger: string | null; waits: string | null; heads: string[]; unsure: boolean }> {
  const signed = await commitSigner(git, c);
  // Made in another workspace (0975): as no one known signed it.
  const signer = signed && madeHere(message ?? (await git.commit(c))?.message ?? '', ctx) ? signed : null;
  // Signed by no one known, from a device whose key is out (fromKey): as that key signed it, under its cut.
  const as = signer ?? (ctx.fromKey && ctx.cutKeys?.has(ctx.fromKey) ? ctx.fromKey : null);
  let by = signer ? ctx.personOf(signer) : null;
  // Someone the records say the key is, but not in the workspace, at least not yet (0121).
  const raw = signer && !by ? ctx.rawPersonOf?.(signer) ?? null : null;
  const stranger = raw && !ctx.cutKeys?.has(signer!) ? raw : null;
  let cut = false;
  let waits: string | null = null;
  let heads: string[] = [];
  // Its key out, else its person (0712, 4.2: cuts.ts): it counts, as theirs, only among the commits its cut keeps; where
  // one of those is not here yet, it waits for it (1000, A1); in a space its removal left open, waiting for its readers'
  // cutoff, it waits (0959); and is cut where it waits no longer.
  const gone = as ? ctx.cutKeys?.get(as) : undefined;
  const out = cutOf(ctx.cutKeys, ctx.policy.out.people, as, by);
  let under = out ? await judgeUnder(git, c, out, ctx.space ?? null) : null;
  // Its key out and its person too: under both. A key's cut alone, said after its person was taken out and naming
  // more, would else count what their removal does not (the review of 23 December, last).
  const theirs = gone?.person ? ctx.policy.out.people.get(gone.person) : undefined;
  if (under && theirs && theirs !== out) {
    const too = await judgeUnder(git, c, theirs, ctx.space ?? null);
    const is = under.is === 'cut' || too.is === 'cut' ? 'cut' : under.is === 'waits' || too.is === 'waits' ? 'waits' : 'counts';
    under = { is, absent: [...new Set([...under.absent, ...too.absent])], open: under.open || too.open };
  }
  if (under?.is === 'waits') {
    heads = under.absent.filter((h) => ctx.waitForCommit?.(h));
    if (!heads.length && under.open && ctx.waitForCutoff?.(`${gone ? as : by}/${ctx.space}`)) waits = `${gone ? as : by}/${ctx.space}`;
  }
  // A verdict resting on what is not here (a cut's commit not held, waited on no longer) is not kept: judged again.
  const unsure = !!under?.absent.length;
  if (under && under.is !== 'counts') cut = true;
  else if (gone) by = gone.person;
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
  return { by, cut, stranger, waits, heads, unsure };
}

/**
 * Whether a commit was made by someone out of the workspace who has come back since (1147): their removal did not keep
 * it, and it names no policy made knowing of the return. It counts now, as their work does, but a merge that kept it
 * out while they were out was right to, and stays so: judged as if it had not been, such a merge was its maker's own
 * change to files no one else may change (their comments), and no one joining later could take the history that holds
 * it, unless a device that still had them put them back. By the commit's own word, its maker's, of the policy it was made under: what they make once
 * back is no one's to keep out.
 */
async function madeWhileOut(git: Repository, c: string, by: string, ctx: GateContext): Promise<boolean> {
  const ended = ctx.policy.ended.get(by);
  if (!ended) return false;
  const named = trailers((await git.commit(c))?.message ?? '', POLICY_TRAILER).flatMap((n) => n.split(/\s+/)).filter(isHexKey);
  const held = ctx.held ?? ctx.known;
  if (!named.length || !named.every((h) => held.has(h))) return false;
  for (const { cut, back } of ended) {
    if (named.some((h) => back.has(h))) continue;
    const under = await judgeUnder(git, c, cut, ctx.space ?? null);
    if (under.is !== 'counts' && !under.absent.length) return true;
  }
  return false;
}

/**
 * Whether what the gate says of a commit rests on a commit its maker's cut names that is not here (1000, A1): refused by
 * what is here, it may count once that comes. For who refuses more than the change by it (a join: join.ts).
 */
export async function restsOnAbsent(git: Repository, commit: string, ours: string | null, given: GateContext): Promise<boolean> {
  return (await attribute(git, commit, { ...membersOnly(given), whole: ours === null })).unsure;
}

/**
 * What a change refused by what was here (UNSURE_TRAILER) is now: its maker's to make (`counts`), by what has come
 * since (a commit their cutoff names, their join, the policy it names); `refused`, with all of that here; or `unsure`
 * still, something not here yet.
 */
export async function countsNow(git: Repository, commit: string, path: string, given: GateContext): Promise<'counts' | 'refused' | 'unsure'> {
  const ctx: GateContext = { ...membersOnly(given), whole: false };
  const made = await git.commit(commit);
  if (!made) return 'unsure';
  const a = await attribute(git, commit, ctx, made.message);
  if (a.unsure || gaveUpOn(made.message, a.stranger, ctx)) return 'unsure';
  if (a.cut || a.waits) return 'refused';
  const beside = ownerOf(path) ? await besideDocument(git, commit, made.parents[0] ?? null, path) : undefined;
  return (await countsByRule(git, ctx, commit, a.by, path, beside)) ? 'counts' : 'refused';
}

/** Judge the commits in `theirs` that `ours` does not hold (null: none, a history arriving for the first time). */
export async function gate(git: Repository, ours: string | null, theirs: string, given: GateContext): Promise<GateResult> {
  const ctx: GateContext = { ...membersOnly(given), whole: ours === null };
  const none: GateResult = { keeps: new Map(), refused: [], waitFor: [] };
  const not = ours ? [ours] : [];
  // The policy operations they name, all at once first (0071): if one has not come, nothing else is judged yet; save
  // those that later work built on says no device holds (0898: unheldNamed).
  const logged = await git.log({ from: [theirs], not });
  const messages = new Map<string, string>(logged.map((c) => [c.oid, c.message]));
  // Waited for only as named by commits not held here already (heldTips); judged, below, as ever.
  const fresh = new Set((await git.log({ from: [theirs], not: await heldTips(git, ours) })).map((c) => c.oid));
  const waitFor = unheldNamed(logged.filter((c) => fresh.has(c.oid) && !madeBefore(c.message, ctx.policy)), ctx.known);
  if (waitFor.length) return { ...none, waitFor };
  const list = (await git.walk([theirs], not)).map((c) => [c.oid, ...c.parents]);
  if (!list.length) return none;
  const cutKeys = ctx.cutKeys ?? new Map<string, Cut>();
  // Last refused change of each file (null once someone who may change it has), and the commit that proposes its text:
  // as it stands at each commit, from the commits before it (0136), and at the last, what is refused of the whole. A
  // refusal carried to where the other side of a merge moved the file says the mover's version there (`moved`), to keep
  // on a device without the file at that name.
  // Where someone who may had changed the file, among these commits, beneath the refused change: the commit that holds
  // it as they left it (`beneath`: the refused commit's parent), brought in first (GateResult.beneath). Not part of a
  // commit's verdict kept (it is the parents', as `carried` is).
  // `unsure`: refused as its maker is out, by what is here, a commit their cutoff names not held (UNSURE_TRAILER).
  type Taint = { commit: string; by: string | null; moved?: string | null; beneath?: string; unsure?: true } | null;
  let tainted = new Map<string, Taint>();
  const states = new Map<string, typeof tainted>();
  const blobAt = async (commit: string, path: string) => (await git.objectAt(commit, path)) ?? '';
  /**
   * What stands refused as a commit begins: what did at its parent. A change by someone who may takes up a refused one
   * only where it was made on top of it, not beside it (0136: judged in the order the commits are listed, a refused
   * change merged with an allowed one to the same file passed whenever the allowed one was listed last, which the
   * merge's maker chooses by the order of its parents). At a merge, what was refused on one side still is, unless the
   * merge has the file as it is on a side where nothing of it is refused: then the refused change is not in it.
   *
   * And where the other side moved the file (0222, merging's rule: the same content under a new name, or a recorded
   * move), the refusal goes with it (`carried`): merging keeps the file there as the mover has it (followRenames), but a
   * merge made otherwise (by version 7's git, or a program of its own) carries the refused change there, and making it
   * again plainly carries it too, so nothing else would see it. It stands unless the merge has the file there as the
   * mover has it.
   */
  const inherited = async (c: string, parents: string[]): Promise<{ state: typeof tainted; carried: Map<string, Taint> }> => {
    const carried = new Map<string, Taint>();
    // A parent before these commits: nothing refused there.
    const sides = parents.map((p) => states.get(p));
    if (parents.length < 2) return { state: new Map(sides[0] ?? []), carried };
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
    // Merges of two only: Kuraa makes no other, and one of more is judged by what differs from any parent (mergeChanges).
    if (parents.length === 2) {
      for (const i of [0, 1]) {
        const refused = [...(sides[i] ?? [])].filter(([, t]) => t);
        if (!refused.length) continue;
        const mover = parents[1 - i]!;
        const renames = await renamesFollowed(git, mover, parents[i]!);
        for (const [from, t] of refused) {
          for (const to of renames.get(from) ?? []) {
            if (state.get(to) || carried.has(to)) continue;
            const [here, theirs] = [await blobAt(c, to), await blobAt(mover, to)];
            if (here && here !== theirs) carried.set(to, { commit: t!.commit, by: t!.by, moved: theirs || null });
          }
        }
      }
    }
    for (const [path, t] of carried) state.set(path, t);
    return { state, carried };
  };
  // Write rules, or cutoffs, to judge by; else only what no one brings in this way (unsafePaths).
  // From a server or a device no one in (0099), every commit is looked at: one no one known signed is refused.
  const judging = ctx.policy.rules.size > 0 || cutKeys.size > 0 || ctx.policy.out.people.size > 0 || !!ctx.servers?.size || ctx.from === null;
  // What each commit says of each file it changes, judged once (0099): a commit never changes, so with the same records,
  // the same space and the same device bringing it, the same; asked again for every merge and both sides of it, else.
  // People whose keys signed work here but who are not in the workspace yet, waited for (0121).
  const waitPeople = new Set<string>();
  // Spaces' cutoffs waited for (0959), as `<person or key>/<space>`.
  const waitCutoffs = new Set<string>();
  // Cuts' commits not here waited for (1000, A1).
  const waitHeads = new Set<string>();
  for (const [c, ...parents] of list as [string, ...string[]][]) {
    const key = ctx.cache && ctx.cacheKey ? `${c}\0${ctx.cacheKey}\0${ctx.space ?? ''}\0${ctx.from === undefined ? '-' : ctx.from ?? 'none'}${ctx.fromKey ? `\0${ctx.fromKey}` : ''}${ctx.whole ? '\0whole' : ''}` : null;
    const known = key ? ctx.cache!.get(key) : undefined;
    const { state, carried } = await inherited(c, parents);
    tainted = state;
    states.set(c, tainted);
    // A refused change of a file takes with it where the allowed one beneath it is: where one before it was refused
    // too, that one's; else its parent, where these commits changed the file before it (a merge's own change: none).
    const say = (path: string, t: Taint) => {
      const before = tainted.get(path);
      // A merge's own change refused: the side of it that holds the file as someone who may left it.
      const beneath = !t ? undefined : before ? before.beneath : !tainted.has(path) ? undefined : parents.length === 1 ? parents[0] : parents.find((p) => states.get(p)?.has(path) && states.get(p)!.get(path) === null);
      tainted.set(path, t && beneath ? { ...t, beneath } : t);
    };
    if (known) {
      for (const [path, t] of known) say(path, t);
    } else {
      const said: [string, Taint][] = [];
      const strangerBefore = waitPeople.size + waitCutoffs.size + waitHeads.size;
      const sure = await judgeOne(c, parents, (path, t) => {
        say(path, t);
        said.push([path, t]);
      });
      // Not kept where it is waited on (0121): judged again once the person's join has come, or the wait is over; nor
      // where it rests on a cut's commit not here (1000, A1), judged again once that has come.
      if (key && sure && waitPeople.size + waitCutoffs.size + waitHeads.size === strangerBefore) {
        ctx.cache!.set(key, said);
        // The oldest let go of, past so many.
        if (ctx.cache!.size > GATE_CACHE_MAX) ctx.cache!.delete(ctx.cache!.keys().next().value!);
      }
    }
    // A refusal carried to where the file was moved stands whoever made the merge: what it holds there beside the
    // mover's version is the refused change (a merge made by another version holds it as a change of its own, by
    // whoever signed it, who may change the file at its new name). Not part of the verdict kept: it is the parents'.
    for (const [path, t] of carried) tainted.set(path, t);
  }
  /** Judge one commit, each file it changes; whether the verdict may be kept (it rests on nothing not here). */
  async function judgeOne(c: string, parents: string[], set: (path: string, t: Taint) => void): Promise<boolean> {
    // A commit touching anyone's own files (0082) is judged, rules or none: they are their owners' alone. A merge's, as
    // it differs from any of its parents (0975): from its first alone, which its maker chooses, a merge that keeps the
    // other side's older file would undo its owner's change unjudged.
    // What it takes is what it changes from its first parent, as before: the rest is a side's, judged there.
    const quick = judging ? null : (await git.changes(parents[0] ?? null, c)).map((x) => x.path);
    // And `.kuraa/format.json`, its admins' alone (mayChange).
    const ownTouched = async () => (parents.length < 2 ? quick! : await changedFromAny(git, c, parents)).some((p) => !!ownerOf(p) || p === FORMAT_FILE);
    if (quick && (!ctx.policy.founded || !(await ownTouched()))) {
      const changed = quick;
      const unsafe = await unsafePaths(git, c, parents, changed, ctx.policy);
      if (!unsafe.size) {
        for (const path of changed) set(path, null);
        return true;
      }
      const signer = await commitSigner(git, c);
      const by = signer ? ctx.personOf(signer) : null;
      for (const path of changed) set(path, unsafe.has(path) ? { commit: c, by } : null);
      return true;
    }
    const message = messages.get(c) ?? (await git.commit(c))?.message ?? '';
    const { by, cut, stranger, waits, heads, unsure } = await attribute(git, c, ctx, message);
    // What it rests on waited for no longer (below, and the policy it names: gaveUpOn): judged by what is here.
    const gaveUp = gaveUpOn(message, stranger, ctx);
    let sure = !unsure && !gaveUp;
    // Signed by someone not in the workspace, at least not here yet (0121): waited for, not refused for good (merged, a
    // refusal is in the history for ever), while their join may still come; then judged as any.
    if (stranger && ctx.waitForPerson?.(stranger)) {
      waitPeople.add(stranger);
      return false;
    }
    // By someone removed, where a commit their cut names is not here (1000, A1): waited for, as policy a commit names is.
    if (heads.length) {
      for (const h of heads) waitHeads.add(h);
      return false;
    }
    // By someone removed, in a space whose readers have not said its cutoff yet (0959): waited for, as a join is.
    if (waits) {
      waitCutoffs.add(waits);
      return false;
    }
    // A merge a server made (0099) is made again here whatever version of merging it names: else, naming another, it
    // could take one side's version of a file and so undo the other side's change unseen.
    const serverMade = !!by && !!ctx.servers?.has(by);
    const changed = parents.length >= 2
      ? await mergeChanges(git, c, parents, message, ctx, serverMade, (a) => {
        for (const h of a.heads) waitHeads.add(h);
        if (a.unsure) sure = false;
      })
      : (await git.changes(parents[0] ?? null, c)).map((x) => x.path);
    const unsafe = await unsafePaths(git, c, parents, changed, ctx.policy);
    // Someone's own files moved unchanged with their document (0082): anyone may.
    // Only with a document its maker may move, at both names (1039, the gate's 4): else the document stays and the
    // files would end beside none, no one's own.
    const moves = parents.length >= 2 ? new Map<string, [string, string]>() : await ownMoves(git, c);
    const movable = new Set<string>();
    for (const d of new Set([...moves.values()].flat())) if (!unsafe.has(d) && (await countsByRule(git, ctx, c, by, d))) movable.add(d);
    const moved = new Set([...moves].flatMap(([path, docs]) => (docs.every((d) => movable.has(d)) ? [path] : [])));
    // Changes it puts back that a merge kept out by what was there then (1039): no one's change, whoever made it.
    const back = await putBack(c, parents, message, changed);
    if (back.heads.length) {
      for (const h of back.heads) waitHeads.add(h);
      return false;
    }
    for (const path of changed) {
      if (back.paths.has(path) && !unsafe.has(path)) {
        set(path, null);
        continue;
      }
      // Someone's own file counts as theirs only beside a document that is there (in the commit, or before it: one deleted).
      const beside = ownerOf(path) ? await besideDocument(git, c, parents[0] ?? null, path) : undefined;
      // By someone who may: taken, and whatever was refused before it with it.
      if (!cut && !unsafe.has(path) && (mayChangeCounted(ctx.policy, by, path, ctx.space ?? null, beside) || moved.has(path))) set(path, null);
      else {
        // Refused by the rules alone: taken all the same where it is in a history that stands (1055); waited for where
        // that cannot be told yet, a commit a restriction's maker held not here.
        const stands = cut || unsafe.has(path) ? null : await stood(git, ctx.policy, c, path, ctx.space ?? null);
        if (stands?.is) {
          set(path, null);
          continue;
        }
        const wait = (stands?.absent ?? []).filter((h) => ctx.waitForCommit?.(h));
        if (wait.length) {
          for (const h of wait) waitHeads.add(h);
          return false;
        }
        if (stands?.absent.length) sure = false;
        set(path, { commit: c, by, ...((cut && unsure) || gaveUp ? { unsure: true as const } : {}) });
      }
    }
    return sure;
  }
  /**
   * The files a commit puts back (RESTORED_TRAILER) as this device would itself (1039, the gate's 2), so no one's
   * change, whoever signed it: else what no one left may change (the own notes of whoever was taken out) could be put
   * back by no one. Each on these terms, which leave its maker nothing to choose. The commit is made on a merge of
   * two that says it kept that change out by what was there (UNSURE_TRAILER). The change is the last to the file on a
   * side of that merge whose version the merge does not hold: one beneath a later change the merge kept out for
   * another reason would bring that one back with it. It counts here (attribute, and the rules); where that rests
   * on a commit not here, it is waited for as any is (`heads`), then judged as its signer's change. And the commit
   * has the file as the plain merge of the two sides does, made again here.
   */
  async function putBack(c: string, parents: string[], message: string, changed: string[]): Promise<{ paths: Set<string>; heads: string[] }> {
    const paths = new Set<string>();
    const heads: string[] = [];
    const said = trailers(message, RESTORED_TRAILER);
    if (parents.length !== 1 || !said.length || !ctx.remake) return { paths, heads };
    const merge = await git.commit(parents[0]!);
    if (!merge || merge.parents.length !== 2) return { paths, heads };
    const kept = new Set(trailers(merge.message, UNSURE_TRAILER));
    let plain: Set<string> | null = null;
    let parted: string | null | undefined;
    for (const line of said) {
      const at = line.indexOf(' ');
      const [commit, path] = [line.slice(0, at), line.slice(at + 1)];
      if (at < 0 || !kept.has(line) || !changed.includes(path)) continue;
      if (parted === undefined) parted = await git.mergeBase(merge.parents[0]!, merge.parents[1]!);
      const mine = await blobAt(merge.oid, path);
      let last = false;
      for (const p of merge.parents) {
        if ((await blobAt(p, path)) === mine) continue;
        if ((await git.log({ from: [p], not: parted ? [parted] : [], paths: [path], max: 1 }))[0]?.oid === commit) last = true;
      }
      if (!last) continue;
      const made = await git.commit(commit);
      if (!made) continue;
      const a = await attribute(git, commit, ctx, made.message);
      if (a.unsure) heads.push(...a.heads);
      if (a.unsure || a.cut || a.waits || a.stranger) continue;
      const beside = ownerOf(path) ? await besideDocument(git, commit, made.parents[0] ?? null, path) : undefined;
      if (!(await countsByRule(git, ctx, commit, a.by, path, beside))) continue;
      plain ??= new Set((await git.changes(await ctx.remake(merge.parents[0]!, merge.parents[1]!), c)).map((x) => x.path));
      if (!plain.has(path)) paths.add(path);
    }
    return { paths, heads };
  }
  // Waiting for someone's join (0121), or a cut's commit (1000, A1): said as waiting, as for policy operations not here yet.
  if (waitPeople.size || waitCutoffs.size || waitHeads.size) return { ...none, waitFor: [...[...waitPeople].map((p) => `person:${p}`), ...[...waitCutoffs].map((w) => `cutoff:${w}`), ...[...waitHeads].map((h) => `commit:${h}`)].sort() };
  const keeps = new Map<string, string | null>();
  const refused: GateResult['refused'] = [];
  const beneath = new Set<string>();
  for (const [path, t] of [...tainted].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!t) continue;
    const here = ours ? (await git.list(ours, { paths: [path] }))[0] : undefined;
    // An allowed change beneath the refused one, which this side does not hold as it is: brought in first.
    if (ours && t.beneath && (await git.objectAt(t.beneath, path)) !== (here?.oid ?? null)) beneath.add(t.beneath);
    // A refusal carried to where the file was moved, on a device without the file at that name: the mover's version.
    keeps.set(path, here ? here.oid : t.moved ?? null);
    refused.push({ commit: t.commit, path, by: t.by ? ctx.nameOf(t.by) ?? null : null, ...(t.unsure ? { unsure: true as const } : {}) });
  }
  return { keeps, refused, waitFor: [], ...(beneath.size ? { beneath: [...beneath].sort() } : {}) };
}

/** The paths where a merge differs from any of its parents, each once. */
async function changedFromAny(git: Repository, commit: string, parents: string[]): Promise<string[]> {
  const sets = await Promise.all(parents.map(async (p) => (await git.changes(p, commit)).map((x) => x.path)));
  return [...new Set(sets.flat())].sort();
}

/** Whether a file is beside a document that is there: in the commit, or (a document deleted with it) in its first parent. */
async function besideDocument(git: Repository, commit: string, parent: string | null, path: string): Promise<boolean> {
  return besideOne(path, async (doc) => {
    for (const at of [commit, parent]) {
      if (at && (await git.has(`${at}:${doc}`))) return true;
    }
    return false;
  });
}

/**
 * The paths of a commit (not a merge) that move people's own files unchanged
 * with their documents (0082): one taken away and the same content put under the
 * same name elsewhere, where the document its folder was beside was taken away
 * and the document the new one is beside was put there, in the same commit. A
 * document renamed carries the files kept beside it this way, everyone's:
 * moving them changes nothing of theirs. A move of them anywhere else is not one.
 * Each path with the two names of the document it moved with.
 */
async function ownMoves(git: Repository, commit: string): Promise<Map<string, [string, string]>> {
  const out = new Map<string, [string, string]>();
  const parent = (await git.commit(commit))?.parents[0] ?? null;
  const changed = await git.changes(parent, commit).catch(() => []);
  const deleted = new Set<string>();
  const addedAll = new Set<string>();
  const gone = new Map<string, string[]>();
  const added: { path: string; key: string }[] = [];
  for (const c of changed) {
    // A file taken away, or put there (a change of kind, a file becoming a link, is neither).
    const kind = !c.new ? 'D' : !c.old ? 'A' : 'M';
    const path = c.path;
    if (kind === 'D') deleted.add(path);
    if (kind === 'A') addedAll.add(path);
    if (!ownerOf(path)) continue;
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (kind === 'D') gone.set(`${name}\0${c.old!.oid}`, [...(gone.get(`${name}\0${c.old!.oid}`) ?? []), path]);
    else if (kind === 'A') added.push({ path, key: `${name}\0${c.new!.oid}` });
  }
  // Whether `from` and `to` are beside documents moved in this commit, by the same ending (`.annotations`).
  // The documents `from` and `to` are beside, moved in this commit, by the same ending (`.annotations`); or none.
  const withDocument = (from: string, to: string): [string, string] | null => {
    for (const d1 of documentsBeside(from)) {
      const ending = from.slice(d1.length, from.lastIndexOf('/'));
      const d2 = to.slice(0, to.lastIndexOf('/') - ending.length);
      if (deleted.has(d1) && addedAll.has(d2) && to.slice(d2.length, to.lastIndexOf('/')) === ending) return [d1, d2];
    }
    return null;
  };
  for (const a of added) {
    const from = gone.get(a.key) ?? [];
    for (let i = 0; i < from.length; i++) {
      const docs = withDocument(from[i]!, a.path);
      if (!docs) continue;
      out.set(a.path, docs);
      out.set(from.splice(i, 1)[0]!, docs);
      break;
    }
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
 * form (on a disk that tells them apart by neither, the same file); or one with
 * a backslash or a control character in it (0966: Windows, and the host's own
 * paths, take a backslash for a folder's separator, so the rules would judge
 * another file than the one written; refused as the pack comes too).
 */
async function unsafePaths(git: Repository, commit: string, parents: string[], changed: string[], policy: Policy): Promise<Set<string>> {
  const out = new Set<string>();
  for (const p of changed) if (unnameable(p)) out.add(p);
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
  const tree = (await git.list(commit, { recursive: true })).map((e) => e.path);
  for (const p of tree) for (const q of prefixes(p)) note(q);
  for (const key of policy.perms.keys()) if (key && !key.startsWith('h:')) note(key);
  for (const p of added) if (prefixes(p).some((q) => [...(spellings.get(foldPath(q)) ?? [])].some((x) => x !== q))) out.add(p);
  return out;
}

/** The entries for some paths in a commit: path → mode (none for a path it has not). */
async function entries(git: Repository, commit: string, paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  // The paths as they are spelt in the commits (git on a Mac would otherwise compose them, and find another).
  for (const e of await git.list(commit, { paths, mayFail: true })) out.set(e.path, e.mode);
  return out;
}

/** A file's blob in a commit; null if it has none. */
async function blobAt(git: Repository, commit: string, path: string): Promise<string | null> {
  return git.objectAt(commit, path);
}

/**
 * What a merge holds of its own: the files where it differs from the merge of
 * its parents as this device makes it (where it was made by the same version
 * of merging; else, where it differs from both parents), but for those it kept
 * as one side had them, saying so.
 */
async function mergeChanges(git: Repository, merge: string, parents: string[], message: string, ctx: GateContext, strict = false, attributed?: (a: Awaited<ReturnType<typeof attribute>>) => void): Promise<string[]> {
  const files = async (a: string, b: string) => (await git.changes(a, b)).map((c) => c.path);
  // Where the two sides parted (null: no common history, or not two sides).
  let base: string | null | undefined;
  const mergeBase = async () => {
    if (base === undefined) base = parents.length === 2 ? await git.mergeBase(parents[0]!, parents[1]!) : null;
    return base;
  };
  let differs: string[];
  const version = trailers(message, MERGE_TRAILER)[0];
  if (parents.length === 2 && ctx.remake && (strict || version === ctx.mergeTrailer)) {
    differs = await files(await ctx.remake(parents[0]!, parents[1]!), merge);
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
   *
   * And nothing beneath that change that counts is dropped with it (1039): where someone who may had changed the
   * file on that side, under the changes kept out, the merge holds the file as the plain merge of its other side
   * with that commit does (made again here; a device makes two merges for it, mergeJudged, and the second has no
   * such commit on the side it keeps out). Else the last change alone was looked at, and a merge by a device not
   * updated, or a changed app, took an allowed change away with a refused one made on top of it, unseen.
   */
  const wouldRefuse = async (path: string, mine: string | null): Promise<boolean> => {
    const parted = await mergeBase();
    for (const p of parents) {
      if ((await blobAt(git, p, path)) === mine) continue;
      const changes = (await git.log({ from: [p], not: parted ? [parted] : [], paths: [path] })).map((c) => c.oid);
      // Whose each is as the gate would judge it (attribute): one this device would take is not kept out.
      // Where that rests on a cut's commit not here (1000, A1), the merge waits for it as a commit would (attributed).
      const counts = async (c: string) => {
        const a = await attribute(git, c, ctx);
        attributed?.(a);
        return !a.cut && !!a.by && !(await madeWhileOut(git, c, a.by, ctx)) && (await countsByRule(git, ctx, c, a.by, path));
      };
      if (!changes.length) continue;
      if (await counts(changes[0]!)) return false;
      // The latest beneath it that counts: the merge is to hold the file as the plain merge with that commit does.
      for (const c of changes.slice(1)) {
        if (!(await counts(c))) continue;
        const other = parents.length === 2 ? parents.find((x) => x !== p) : undefined;
        if (!other || !ctx.remake || (await files(await ctx.remake(other, c), merge)).includes(path)) return false;
        break;
      }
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
