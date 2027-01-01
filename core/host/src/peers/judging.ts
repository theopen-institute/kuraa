// How a workspace's policy is worked out from its operations (0066; docs/wiki/Policy-in-full.md): from the genesis it
// is pinned to, whose state it begins with (0915; 0712's one set of rules), in one order, the log's (1013: log.ts, what
// the checkpoints place, then the rest in logOrder's), each operation judged by everything before it
// (refusal), and applied if it counts (effect). What each operation is, and who may make it, is said in
// docs/wiki/Policy-in-full.md's table; the Policy this makes is policy.ts's.
import crypto from 'hypercore-crypto';
import TinyQueue from 'tinyqueue';
import { everyoneSpace, Policy, WORKSPACE, type Clash, type PassedOver, type Perm, type Publication, type Refusal, type Role } from './policy.js';
import { together, withCutoff, type Cut, type EndedCut } from './cuts.js';
import { boundGrantMessage, byIdentity, handoverMessage, letInMessage, linkProofMessage, spaceIdFor, type ForkedFrom, type GenesisState, type LetIn, type PolicyEntry, type PolicyOp, type SpaceEntry } from './policyOps.js';
import { originOf } from './origin.js';
import { verifyHex } from './keyKinds.js';

export interface PolicyContext {
  workspace: string;
  /** The genesis this workspace is pinned to; null: none (no policy yet). */
  pin: string | null;
  /**
   * The person (identity ID) a signing key is, or was, as the log stood at operation `e` (1013: log.ts); null if no
   * one's (a server's key is no one's: 0099). Asked of an operation's signer, and of a key it names (a link's granter,
   * a key dropped). A context that knows no order (a test's) answers as all it holds says.
   */
  personOf(signingKey: string, e: PolicyEntry): string | null;
  /**
   * Every identity that ever stated a key, where more than one did (the audit of 27 December): asked of a key an
   * operation names (a link's granter, the device that let someone in), so that a second identity's claim on it,
   * which only whoever holds the key can make, does not undo everyone that key let in.
   */
  personsOf?(key: string, e: PolicyEntry): string[] | undefined;
  /**
   * Whether a signing key's word had ended before operation `e` in the log, by its person (revoked, or left behind by
   * a change of their identity): it signs nothing that counts from there on, and no link it granted lets anyone in
   * (1012), as none by a key dropped does. None: no key's word ends (a test's context).
   */
  ended?(signingKey: string, e: PolicyEntry): boolean;
  /**
   * Whether `key` is the identity's key of `person` as their log stood at operation `e` (kel.ts, keyNow): what a
   * handover, their own act (0979), is signed with. None: no handover counts (a test's context).
   */
  identityKey?(person: string, key: string, e: PolicyEntry): boolean;
}

/**
 * The policy (see the top of this file, and docs/wiki/Policy-in-full.md), in one order (0504): each operation judged by everything
 * before it in `order` (the log's, the same on every device: 1013, log.ts), not by its own
 * past; none made at the same time as another, so no restrictive wins (0078) and nothing narrowed together: one not
 * allowed where it falls is refused (a clash, `refused`, won by no one). What anyone ever made an admin
 * and the rules' version are as far as the order has come, never what comes after: so nothing later
 * changes how one before it was judged, which is what settling needs. `order` must put each operation after its
 * parents (the log's does); one whose parents are not all before it is left out. Who is who is `ctx`'s, which
 * is given each operation it is asked about (1013: log.ts, policyByLog, asks the statement it names, and where the
 * order had come when it was made).
 */
export function evaluateInOrder(order: PolicyEntry[], ctx: PolicyContext): Policy {
  // What it is judged from: the genesis it is pinned to, and the state it carries (0915).
  const genesis = ctx.pin ? order.find((e) => e.id === ctx.pin && e.op.t === 'genesis') : undefined;
  if (!genesis || genesis.op.t !== 'genesis') return new Policy({ groups: new Map([[WORKSPACE, new Map()]]), geneses: [], applied: [], heads: [], workspace: ctx.workspace, awaits: ctx.pin });
  return judged(judgingFrom(genesis.id, genesis.op.state, ctx), order);
}

/**
 * The policy after a judging has taken `order`; refused where it would hold more operations than a policy may (the
 * genesis apart): those a state it was taken up from stands for, and those of `order`.
 */
function judged(j: Judging, order: PolicyEntry[]): Policy {
  for (const e of order) judgeNext(j, e);
  return policyNow(j);
}

/**
 * The judging as it goes (1013: the reader as one step): the policy's state (`s`: all the next entry is judged by, and
 * all a policy is made from), and what is said of the entries judged so far (`said`), which nothing is judged by.
 * judgingFrom begins it, from a genesis's state; judgeNext takes the next entry of the order; policyNow is the policy
 * as it then stands.
 */
export interface Judging {
  genesis: string;
  ctx: PolicyContext;
  s: State;
  env: Env;
  said: {
    judged: PolicyEntry[];
    passedOver: Map<string, PassedOver>;
    clashes: Clash[];
    /** By removal, the operations made knowing that whom it took out was back (1147): the one that put them back, and all after it. */
    back: Map<string, Set<string>>;
  };
}

/** The judging begun: at the genesis `id`, whose state is `state`. */
export function judgingFrom(id: string, state: GenesisState, ctx: PolicyContext): Judging {
  const s = firstStateOf(id, state);
  return { genesis: id, ctx, s, env: { ctx }, said: { judged: [], passedOver: new Map(), clashes: [], back: new Map() } };
}

/**
 * The next entry of the order, judged by the state as it stands and applied to it if it counts. One whose parents the
 * order has not all come to is passed over (the checkpoints' order has each after its parents), as is one by a key that
 * is no one's, or by a key whose word had ended before it.
 */
export function judgeNext(j: Judging, e: PolicyEntry): void {
  const { s, ctx, said } = j;
  const op = e.op;
  if (op.t === 'genesis' || s.known.has(e.id) || said.passedOver.get(e.id) === 'parents') return;
  if (!e.parents.length || !e.parents.every((p) => s.known.has(p))) {
    said.passedOver.set(e.id, 'parents');
    return;
  }
  s.known.add(e.id);
  // Its maker: the person its signing key was just before it, and the one it names, where it names one (0918).
  const whose = ctx.personOf(e.signer, e);
  const person = e.person === undefined || whose === e.person ? whose : null;
  const who = person ?? ((op.t === 'join' && op.role === 'server') || op.t === 'admit' || (op.t === 'drop' && op.key === e.signer) ? e.signer : null);
  if (!who) {
    said.passedOver.set(e.id, 'maker');
    return;
  }
  // A key whose word had ended before this entry (revoked, or left behind by its identity) signs nothing that counts.
  if (ctx.ended?.(e.signer, e)) {
    said.passedOver.set(e.id, 'cut');
    return;
  }
  said.judged.push(e);
  for (const back of said.back.values()) if (e.parents.some((p) => back.has(p))) back.add(e.id);
  const refused = refusal(e, who, s, j.env);
  // The heads, what a new operation names: of the operations judged alone (0941). One passed over (a key no one's, a
  // key cut) was a head too, so anyone's junk was named by every operation made after it, as many parents as there
  // were tips of it. Nor is one refused of a key that is no one's here (anyone makes such keys, and as many admits
  // and joins as they like, 1020: no share of them is counted).
  if (!refused || person || s.servers.has(who)) {
    for (const p of e.parents) s.heads.delete(p);
    s.heads.add(e.id);
  }
  if (refused) {
    said.clashes.push({ lost: e.id, refused });
    return;
  }
  s.applied.push(e.id);
  const line = (op.t === 'perm' || op.t === 'grant' || (op.t === 'revoke' && op.group !== WORKSPACE)) && op.cutoff && s.groups.get(WORKSPACE)!.get(who) === 'admin' ? { cutoff: op.cutoff, inSpaces: op.inSpaces } : null;
  if (!effect(e, who, s)) return;
  const comes = op.t === 'join' ? who : op.t === 'grant' && op.group === WORKSPACE ? op.who : null;
  if (comes) for (const r of s.removals) if (r.who === comes) said.back.set(r.id, (said.back.get(r.id) ?? new Set()).add(e.id));
  // What a removal said still counts of whom it took out, and which key a drop cut: kept as they come, for those
  // out of the workspace as it stands (policyNow).
  if (op.t === 'drop') s.drops.push({ key: op.key, id: e.id });
  // What the maker of a restriction held (1055), an admin of the workspace's as they made it: its history stands.
  if (line) {
    for (const c of line.cutoff) s.stands.add(c);
    for (const c of line.inSpaces ?? line.cutoff) s.standsIn.add(c);
  }
  if (op.t === 'revoke' && op.group === WORKSPACE) s.removals.push({ who: op.who, id: e.id, ...(op.cutoff ? { cutoff: op.cutoff } : {}), ...(op.inSpaces ? { inSpaces: op.inSpaces } : {}) });
}

const byKey = (a: [string, unknown], b: [string, unknown]) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
/** A value of the state said one way: a map as its entries by key, a set as its members in order, an object's fields by name. */
export const canonical = (v: unknown): unknown => {
  if (v instanceof Map) return { $map: [...v].map(([k, x]) => [k, canonical(x)] as [string, unknown]).sort(byKey) };
  if (v instanceof Set) return { $set: [...v].sort() };
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(byKey).map(([k, x]) => [k, canonical(x)]));
  return v;
};
const read = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(read);
  if (!v || typeof v !== 'object') return v;
  const o = v as Record<string, unknown>;
  if (Array.isArray(o.$map)) return new Map((o.$map as [string, unknown][]).map(([k, x]) => [k, read(x)]));
  if (Array.isArray(o.$set)) return new Set(o.$set as string[]);
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, read(x)]));
};

/**
 * The judging's state said in full, one way (1013: what a checkpoint says the hash of, log.ts, logState, and every
 * device holding the log up to it works out the same): all the entries after it are judged by. Not in it: what is said of the entries judged so far
 * (which counted, which were refused and why), which nothing is judged by. (But one thing: an entry passed
 * over for its parents is not judged again if the order holds it a second time, after them. No order of the log's
 * repeats an entry.)
 */
export const stateSaid = (j: Judging): string => JSON.stringify(canonical(j.s));

/**
 * The judging taken up from a state said in full (stateSaid), at the genesis `id`: the entries after it judged as if
 * all before had been. No device reads so (every one reads the log from the top); it is what shows that the state
 * holds all the next entry is judged by (policy-properties.test.ts), which is what two devices saying the same state
 * agree on.
 */
export function judgingAt(id: string, state: string, ctx: PolicyContext): Judging {
  return { genesis: id, ctx, s: read(JSON.parse(state)) as State, env: { ctx }, said: { judged: [], passedOver: new Map(), clashes: [], back: new Map() } };
}

/** The policy as the judging stands: made from its state alone, with what is said of the entries judged so far. */
export function policyNow(j: Judging): Policy {
  const { s, ctx, said } = j;
  const clashes = [...said.clashes].sort((a, b) => (a.lost < b.lost ? -1 : a.lost > b.lost ? 1 : 0));
  // Those out of the workspace now (0712, 4.2: cuts.ts): what each removal of theirs said still counts, together; taken
  // out by someone else, or gone by themselves, as the last of them has it.
  const people = new Map<string, Cut>();
  // The spaces a removal left to their readers (0959): each with their cutoffs together, or waiting for one, owed.
  const owed: { of: string; space: string }[] = [];
  const readersSaid = (removal: string | null, cut: Cut, ended = false): Cut => {
    const open = removal ? s.opens.get(removal) : undefined;
    if (!open) return cut;
    const spaces = new Map(cut.spaces ?? []);
    const waiting = new Set(cut.waiting ?? []);
    for (const space of open) {
      const heads = s.spaceCuts.get(removal!)?.get(space);
      if (heads) spaces.set(space, together(spaces.get(space), heads));
      else {
        waiting.add(space);
        if (!ended) owed.push({ of: removal!, space });
      }
    }
    return { ...cut, ...(spaces.size ? { spaces } : {}), ...(waiting.size ? { waiting: [...waiting].sort() } : {}) };
  };
  const out = (who: string, said: { cutoff?: readonly string[]; inSpaces?: readonly string[] }, removal: string | null) => {
    const had = people.get(who);
    people.set(who, readersSaid(removal, { ...had, person: who, ...withCutoff(had, said.cutoff, said.inSpaces), ops: null, why: s.takenOut.has(who) ? 'takenOut' : 'left' }));
  };
  for (const [who, commits] of s.cutoffs) if (!s.groups.get(WORKSPACE)!.has(who)) out(who, { cutoff: commits }, null);
  const keys = new Map(s.dropped);
  for (const d of s.drops) if (keys.has(d.key)) keys.set(d.key, readersSaid(d.id, keys.get(d.key)!));
  for (const r of s.removals) if (!s.groups.get(WORKSPACE)!.has(r.who) && !s.servers.has(r.who)) out(r.who, r, r.id);
  const ended = new Map<string, EndedCut[]>();
  for (const r of s.removals) {
    const back = said.back.get(r.id);
    if (back) ended.set(r.who, [...(ended.get(r.who) ?? []), { cut: readersSaid(r.id, { person: r.who, ...withCutoff(undefined, r.cutoff, r.inSpaces), ops: null, why: 'takenOut' }, true), back: new Set(back) }]);
  }
  return new Policy({
    groups: s.groups, geneses: [j.genesis], applied: s.applied, heads: [...s.heads].sort(), usedBy: new Map(s.usedLinks), perms: s.perms, clashes, out: { keys, people }, ended, cutoffsOwed: owed,
    spaces: s.spaces, owner: s.owner, sealed: s.sealed, unsealed: s.unsealed, ownerReads: s.ownerReads, sealedRefs: s.sealedRefs, privateSealed: s.privateSealed, forks: s.forks, judged: said.judged.map((e) => e.id), passedOver: said.passedOver,
    unlinked: new Set([...s.unlinked].filter((u) => !u.includes(' '))), unlinkedIn: new Set([...s.unlinked].filter((u) => u.includes(' '))), workspace: ctx.workspace, servers: s.servers,
    publications: s.publications, unpublished: s.unpublished, handovers: s.handed, stands: { commits: [...s.stands], inSpaces: [...s.standsIn] },
    // Asked of the policy as it stands at the end: the same rules each entry was judged by.
    refuses: (op, by, signer) => refusal({ id: '', op, parents: [], signer, proof: '' }, by, s, j.env),
    said: () => stateSaid(j),
    state: (after) => stateOf(s, after),
  });
}


/**
 * The operations in one order, parents first, then by ID (0616): what the log's tail puts its operations in (log.ts,
 * logOrder).
 */
export const linearOrder = (entries: PolicyEntry[]): PolicyEntry[] => linearize(new Map(entries.map((e) => [e.id, e])));

/** Parents first, then by hash; operations whose parents are not all known wait (left out). */
function linearize(byId: Map<string, PolicyEntry>): PolicyEntry[] {
  // How many of each one's parents are not in the order yet, and which name each as a parent.
  const missing = new Map<PolicyEntry, number>();
  const children = new Map<string, PolicyEntry[]>();
  // The least ID on top: so the one order takes time growing with its length, not its square. IDs are each one's
  // own (byId), so which is least never depends on how the queue holds them.
  const ready = new TinyQueue<PolicyEntry>([], (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const e of byId.values()) {
    if ((e.op.t === 'genesis') !== (e.parents.length === 0)) continue;
    const parents = [...new Set(e.parents)];
    missing.set(e, parents.length);
    if (!parents.length) ready.push(e);
    for (const p of parents) {
      const list = children.get(p);
      if (list) list.push(e);
      else children.set(p, [e]);
    }
  }
  const out: PolicyEntry[] = [];
  // One at a time, the lowest of those ready first: an operation that becomes ready meanwhile is sorted with the rest.
  for (let next = ready.pop(); next; next = ready.pop()) {
    out.push(next);
    for (const c of children.get(next.id) ?? []) {
      const left = missing.get(c)! - 1;
      missing.set(c, left);
      if (left === 0) ready.push(c);
    }
  }
  return out;
}

/** What a policy is made of, as operations are applied to it. */
interface State {
  groups: Map<string, Map<string, Role>>;
  perms: Map<string, Perm>;
  /** `agreed`, in a sealed workspace: the audience the space's readers last agreed to (0073, step 2b); `sealed`, 0938. */
  spaces: Map<string, SpaceEntry>;
  owner: string;
  /** Sealed by the owner's word (0073, *Decided* 15). */
  sealed: boolean;
  /** Founded unsealed by its owner's choice (0914), and not sealed since: its start says `sealed: false`. */
  unsealed: boolean;
  /** The owner reads everything, as the sealed workspace's rule (0073, step 5). */
  ownerReads: boolean;
  /** Its sealed work carried on refs of its own (0868): as its start says, and never changed after. */
  sealedRefs: boolean;
  /** The workspaces it was forked from (1069), as its beginning says: no operation changes them. */
  forks: readonly ForkedFrom[];
  /** In a workspace not sealed, each space made sealed (0938): the owner's setting. */
  privateSealed: boolean;
  /** Links for one person used: whom each let in. */
  usedLinks: Map<string, string>;
  /** The operations that counted (refused by nothing where they fell), in the order, the genesis first: what was done under them is asked of this (a server's join, a removal's secret). */
  applied: string[];
  /** Signing keys dropped (0072), each its cut (cuts.ts): the commits it signed that still count. */
  dropped: Map<string, Cut>;
  /** Invite links unlinked: as `<link> <group>` by an admin of that group, as `<link>` alone by an admin of the workspace, for every group (0931). */
  unlinked: Set<string>;
  // TRANSITION(1054, until 0.41): whom an `admit` of before let in by a link, as `<link> <signing key>`, and who did.
  admitters: Map<string, Set<string>>;
  /** The words that let someone in by a link (1054) that a join has used up, by their signatures. */
  wordsUsed: Set<string>;
  /** What the makers of restrictions held (1055): the commits, and the spaces' tips, whose histories stand as they had them. */
  stands: Set<string>;
  standsIn: Set<string>;
  /** Servers' signing keys (0099); and every key that has been one. */
  servers: Set<string>;
  /** How many handovers have counted (0979): the number the next one's identity signs. */
  handed: number;
  wasServer: Set<string>;
  /** Pages published (0268), and the IDs unpublished, gone for good. */
  publications: Map<string, Publication>;
  unpublished: Set<string>;
  /** People taken out of the workspace by someone else, and not put back since (0702, M13). */
  takenOut: Set<string>;
  /** Removals (a `revoke` of the workspace, a `drop`) whose cutoff left spaces to their readers, by ID: those spaces (0959). */
  opens: Map<string, string[]>;
  /** Readers' cutoffs of those spaces (0959): by removal, each space's heads, every reader's together. */
  spaceCuts: Map<string, Map<string, string[]>>;
  /** The operations judged that none judged after names as a parent, the genesis at first: what a new one names (0941). */
  heads: Set<string>;
  /** The people the genesis says are out, with what of theirs still counts (0915). */
  cutoffs: [string, string[]][];
  /** The removals from the workspace that applied, in the order: whom, by which operation, and what it said still counts of theirs. */
  removals: { who: string; id: string; cutoff?: string[]; inSpaces?: string[] }[];
  /** The drops of keys that applied, in the order. */
  drops: { key: string; id: string }[];
  /**
   * Every operation the order has come to with all it names before it, the genesis too (1013): what a later one may
   * name as a parent. One naming any other is passed over.
   */
  known: Set<string>;
}

/** A key dropped, out from where its dropper's commits end (0072): whose it was is who is who's (Identity.cutKeys). */
const droppedCut = (commits: readonly string[], inSpaces?: readonly string[]): Cut => ({ person: null, commits: [...commits], ...(inSpaces ? { inSpaces: [...inSpaces] } : {}), ops: null, why: 'dropped' });

/** No operations: what a view says counted, which nothing asks of it. */
const NONE: Set<string> = new Set();

/**
 * A view of a state to judge by. Given `counted`, as a Policy with none copies all that is applied: one made for each
 * operation judged, the reading took time growing with the square of the log's length (the seventh audit).
 */
const view = (s: State, workspace: string) => new Policy({ counted: NONE, groups: s.groups, geneses: ['-'], applied: s.applied, heads: [], perms: s.perms, spaces: s.spaces, owner: s.owner, workspace, servers: s.servers, sealed: s.sealed, ownerReads: s.ownerReads, privateSealed: s.privateSealed, forks: s.forks });

/** The state a genesis says (0915; 0712's start), to judge what comes after it by. */
function firstStateOf(id: string, st: GenesisState): State {
  const groups = new Map<string, Map<string, Role>>(st.groups.map(([g, list]) => [g, new Map(list)]));
  if (!groups.has(WORKSPACE)) groups.set(WORKSPACE, new Map());
  const inSpaces = new Map(st.droppedIn ?? []);
  return {
    groups, perms: new Map(st.perms), spaces: new Map(st.spaces.map(([sid, x]) => [sid, { audience: [...x.audience], by: x.by, ...(x.agreed ? { agreed: [...x.agreed] } : {}), ...(x.sealed && st.sealed !== true ? { sealed: true as const } : {}) }])), owner: st.owner, sealed: st.sealed === true, unsealed: st.sealed === false, ownerReads: st.sealed === true && st.ownerReads === true,
    sealedRefs: st.sealed === true && st.sealedRefs === true, privateSealed: st.sealed !== true && st.privateSealed === true, forks: st.forks ?? [],
    usedLinks: new Map(), applied: [id], dropped: new Map(st.dropped.map(([key, commits]) => [key, droppedCut(commits, inSpaces.get(key))])), unlinked: new Set(),
    admitters: new Map(), wordsUsed: new Set(), stands: new Set(st.stands ?? []), standsIn: new Set(st.standsIn ?? []), servers: new Set(st.servers), wasServer: new Set([...st.servers, ...(st.wasServer ?? [])]),
    publications: new Map(st.publications.map((p) => [p.id, { ...p }])), unpublished: new Set(st.unpublished), takenOut: new Set(st.takenOut),
    opens: new Map((st.opens ?? []).map(([of, spaces]) => [of, [...spaces]])), spaceCuts: new Map((st.spaceCuts ?? []).map(([of, said]) => [of, new Map(said.map(([space, heads]) => [space, [...heads]]))])), handed: st.handed ?? 0,
    heads: new Set([id]), cutoffs: st.cutoffs.map(([who, commits]) => [who, [...commits]]),
    removals: (st.removals ?? []).map((r) => ({ who: r.who, id: r.id, ...(r.cutoff ? { cutoff: [...r.cutoff] } : {}), ...(r.inSpaces ? { inSpaces: [...r.inSpaces] } : {}) })), drops: (st.drops ?? []).map((d) => ({ ...d })), known: new Set([id]),
  };
}

/**
 * The state a genesis would carry for the log to begin again from the judging as it stands (1020): all the entries
 * after are judged by that outlives a genesis's links. Not in it: the links used and ended and who let whom in (each
 * link names its genesis, and ends with it), and which operations there were (those after name the new genesis).
 * `after`: the genesis it goes on from. firstStateOf reads it back: a judging begun from it stands as this one does.
 */
export function stateOf(s: State, after: string): GenesisState {
  const byFirst = <T>(a: [string, T], b: [string, T]) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const pairs = <T, U>(m: Map<string, T>, to: (v: T) => U): [string, U][] => [...m].map(([k, v]): [string, U] => [k, to(v)]).sort(byFirst);
  const droppedIn = pairs(new Map([...s.dropped].filter(([, c]) => c.inSpaces)), (c) => [...c.inSpaces!]);
  const wasServer = [...s.wasServer].filter((k) => !s.servers.has(k)).sort();
  const opens = pairs(s.opens, (spaces) => [...spaces].sort());
  const spaceCuts = pairs(s.spaceCuts, (said) => pairs(said, (heads) => [...heads]));
  return {
    owner: s.owner!,
    groups: pairs(s.groups, (g) => pairs(g, (role) => role)),
    perms: pairs(s.perms, (p) => ({ ...(p.write ? { write: [...p.write] } : {}), ...(p.read ? { read: [...p.read] } : {}), ...(p.space ? { space: p.space } : {}) })),
    spaces: pairs(s.spaces, (x) => ({ audience: [...x.audience], by: x.by, ...(x.agreed ? { agreed: [...x.agreed] } : {}), ...(x.sealed ? { sealed: true as const } : {}) })),
    servers: [...s.servers].sort(),
    dropped: pairs(s.dropped, (c) => [...(c.commits ?? [])]),
    cutoffs: s.cutoffs.map(([who, commits]): [string, string[]] => [who, [...commits]]),
    takenOut: [...s.takenOut].sort(),
    publications: [...s.publications.values()].map((p) => ({ ...p })).sort((a, b) => (a.id < b.id ? -1 : 1)),
    unpublished: [...s.unpublished].sort(),
    ...(s.sealed ? { sealed: true } : s.unsealed ? { sealed: false } : {}),
    ...(s.sealed && s.ownerReads ? { ownerReads: true as const } : {}),
    ...(s.sealed && s.sealedRefs ? { sealedRefs: true as const } : {}),
    ...(s.privateSealed ? { privateSealed: true as const } : {}),
    ...(s.forks.length ? { forks: s.forks.map((f) => ({ ...f })) } : {}),
    after,
    ...(droppedIn.length ? { droppedIn } : {}),
    ...(s.stands.size ? { stands: [...s.stands].sort() } : {}),
    ...(s.standsIn.size ? { standsIn: [...s.standsIn].sort() } : {}),
    ...(s.removals.length ? { removals: s.removals.map((r) => ({ who: r.who, id: r.id, ...(r.cutoff ? { cutoff: [...r.cutoff] } : {}), ...(r.inSpaces ? { inSpaces: [...r.inSpaces] } : {}) })) } : {}),
    ...(s.drops.length ? { drops: s.drops.map((d) => ({ ...d })) } : {}),
    ...(opens.length ? { opens } : {}),
    ...(spaceCuts.length ? { spaceCuts } : {}),
    ...(s.handed ? { handed: s.handed } : {}),
    ...(wasServer.length ? { wasServer } : {}),
  };
}


/** What judging operations needs, as far as the order has come. */
interface Env {
  ctx: PolicyContext;
}

/** Whether a join's grant is signed (asked once for each join, as it is judged): as a link of its own key (0121); one of no key of its own lets no one in (0712). */
/**
 * Who let a join's maker in, by the word it carries (1054): the person whose key signed it, or the key itself where
 * it is no one's (a server's, 0099); no one where the word is not that key's for this join's signing key, a join
 * before it used it up, or the key was dropped or signed out by then.
 */
function letInOf(e: PolicyEntry, word: LetIn, s: State, env: Pick<Env, 'ctx'>): string[] {
  const op = e.op;
  if (op.t !== 'join') return [];
  if (s.wordsUsed.has(word.sig) || s.dropped.has(word.by) || env.ctx.ended?.(word.by, e)) return [];
  if (!verifyHex(word.by, letInMessage(env.ctx.workspace, env.ctx.pin, op.link, e.signer, word.at), word.sig)) return [];
  return env.ctx.personsOf?.(word.by, e) ?? [env.ctx.personOf(word.by, e) ?? word.by];
}

function grantOf(e: PolicyEntry, env: Pick<Env, 'ctx'>): boolean {
  const op = e.op;
  if (op.t !== 'join') return false;
  const ctx = env.ctx;
  const signed = (m: Buffer) => crypto.verify(m, Buffer.from(op.grant, 'hex'), Buffer.from(op.granter, 'hex'));
  // A link of its own key (0121): its grant names the key, and the key signed this join's signing key; else nothing.
  return !!op.linkKey
    && signed(boundGrantMessage(ctx.workspace, ctx.pin, op.link, op.group, op.role, op.once, op.expires, op.issuer, op.linkKey, op.reads ?? ''))
    && crypto.verify(linkProofMessage(ctx.workspace, op.link, e.signer), Buffer.from(op.linkProof!, 'hex'), Buffer.from(op.linkKey, 'hex'));
}

/** Whether an operation names the owner by the word `owner`, in a space's audience or a permission. */
const namesOwner = (op: PolicyOp): boolean =>
  op.t === 'space' ? op.audience.includes('owner') : op.t === 'perm' ? !!(op.write?.includes('owner') || op.read?.includes('owner')) : false;

/**
 * Why `by` may not make operation `e`, with the policy as `s` (all before it in the order) has it; null where they may. Where several
 * reasons hold, the one most telling to whoever made it (a removal of someone already out says so, before whether
 * its maker could have made it).
 */
function refusal(e: PolicyEntry, by: string, s: State, env: Env): Refusal | null {
  const now = view(s, env.ctx.workspace);
  const ws = s.groups.get(WORKSPACE)!;
  const op = e.op;
  /** Not an admin where it needed one: not one, or not in the workspace at all. */
  const notAdmin = (): Refusal => (now.role(by) ? 'notAdmin' : 'notIn');
  // Signed by a key dropped before it: no one's word (0072).
  if (s.dropped.has(e.signer)) return 'droppedKey';
  // The owner as an audience or rule (`owner`, 0073 step 5): only in a sealed workspace, which no older device judges.
  if (!s.sealed && namesOwner(op)) return 'other';
  switch (op.t) {
    case 'grant': {
      const nested = op.who.startsWith('group:');
      // A server is no person: in no group (0099).
      if (s.servers.has(op.who)) return 'aServer';
      if (nested && (op.group === WORKSPACE || op.role !== 'member' || op.who.slice(6) === op.group)) return 'other';
      // A new group is the workspace's admins' to make.
      const may = s.groups.has(op.group) ? now.isAdmin(by, op.group) : now.isAdmin(by);
      // Admins are the owner's to make and unmake; the owner is not made a member (0070).
      if (op.group === WORKSPACE && (op.role === 'admin' || ws.get(op.who) === 'admin') && !now.mayAssignAdmins(by)) return 'ownersOnly';
      if (op.group === WORKSPACE && op.who === s.owner && op.role !== 'admin') return 'theOwner';
      if (!may) return notAdmin();
      // Into another group, only someone in the workspace.
      return op.group === WORKSPACE || nested || ws.has(op.who) ? null : 'notMember';
    }
    case 'revoke': {
      // A server (0099): taken out of the workspace by the owner, to be invited back if they choose.
      if (s.servers.has(op.who)) return op.group !== WORKSPACE ? 'aServer' : now.isOwner(by) ? null : 'ownersOnly';
      const may = now.isAdmin(by, op.group) || op.who === by;
      // The owner does not leave, nor is taken out (they give the role first); an admin is taken out by the owner, or leaves (0070).
      if (op.group === WORKSPACE && op.who === s.owner) return 'theOwner';
      if (op.group === WORKSPACE && ws.get(op.who) === 'admin' && op.who !== by && !now.mayAssignAdmins(by)) return 'ownersOnly';
      if (!s.groups.get(op.group)?.has(op.who)) return 'alreadyOut';
      return may ? null : notAdmin();
    }
    case 'join': {
      // Not by a link unlinked before it.
      if (s.unlinked.has(op.link) || s.unlinked.has(`${op.link} ${op.group}`)) return 'unlinked';
      if (!grantOf(e, env)) return 'badLink';
      // Granted by a key dropped before it (0072; 0702, M12): no link of its admits anyone now.
      // Or by one its own person had revoked by then (1012): honest devices let no one in by it, a server's key could.
      if (s.dropped.has(op.granter) || env.ctx.ended?.(op.granter, e)) return 'droppedKey';
      // Someone taken out comes back by a link for them alone, or an admin's adding them, not by any link for anyone
      // (0702, M13): their removal's cutoff stays until someone who may decides they are back.
      if (op.role !== 'server' && !op.once && s.takenOut.has(by)) return 'takenOut';
      // Only for whom a device let in by the link: its word in the join (1054), signed for this join's key, by a key
      // not dropped or signed out by then.
      // TRANSITION(1054, until 0.41): or, in a join made before, an `admit` before it.
      const letInBy = op.letIn ? letInOf(e, op.letIn, s, env) : [...(s.admitters.get(`${op.link} ${e.signer}`) ?? [])];
      if (!letInBy.length) return 'notLetIn';
      // By the rules of 0711: let in by someone who could have made the link, as they are here, or by a server for a
      // link for one person alone (0112: its admit would otherwise let anyone in by any link for anyone's grant, which
      // every join by it carries, expired or not). A link's expiry is the clock of whoever let them in, which no rule reads: only those who
      // could make a new link anyway are taken at their word.
      if (!letInBy.some((a) =>
        s.servers.has(a) ? op.once : op.role === 'server' ? now.isOwner(a) : op.group === WORKSPACE && op.role === 'admin' ? now.mayAssignAdmins(a) : now.isAdmin(a, op.group))) return 'notLetIn';
      // Of several identities that state the granter's key, the one that could have made the link.
      const could = (a: string) => (op.role === 'server' ? now.isOwner(a) : op.group === WORKSPACE && op.role === 'admin' ? now.mayAssignAdmins(a) : now.isAdmin(a, op.group));
      const claim = env.ctx.personsOf?.(op.granter, e);
      const granter = claim?.find(could) ?? claim?.[0] ?? env.ctx.personOf(op.granter, e);
      const used = op.once && s.usedLinks.has(op.link);
      // A server (0099): by the owner's link for one server, let in by a device in the workspace, signed by a key no
      // one's (made by the key itself: by), not one already.
      if (op.role === 'server') {
        if (op.group === WORKSPACE && op.once && by === e.signer && now.isOwner(granter) && !s.servers.has(e.signer) && !used && (op.reads ?? 'all') === 'all') return null;
        return used ? 'linkUsed' : now.isOwner(granter) ? 'other' : 'linkMaker';
      }
      // A link that makes admins of the workspace, only the owner's (0070).
      if (op.group === WORKSPACE && op.role === 'admin' && !now.mayAssignAdmins(granter)) return 'linkMaker';
      if (!granter || !now.isAdmin(granter, op.group)) return 'linkMaker';
      // A link to a group not made yet where the join falls in the order (0923: said as such, not as anything else).
      if (!s.groups.has(op.group)) return 'noGroup';
      // A group's link, from an admin of the group alone, admits to the group only someone in the workspace (0702, M14).
      if (op.group !== WORKSPACE && !ws.has(by) && !now.isAdmin(granter)) return 'groupLink';
      return used ? 'linkUsed' : null;
    }
    case 'sealed':
      // The owner's word alone (0073, *Decided* 15).
      return by !== s.owner ? 'ownersOnly' : s.sealed ? 'alreadyDone' : null;
    case 'sealed-refs':
      // The owner's word alone, in a sealed workspace, once (0868, *Tried first* 6).
      if (by !== s.owner) return 'ownersOnly';
      return !s.sealed ? 'other' : s.sealedRefs ? 'alreadyDone' : null;
    case 'owner-reads':
      // The owner's word alone, in a sealed workspace (0073, step 5), and only where it changes the rule.
      if (by !== s.owner) return 'ownersOnly';
      return !s.sealed ? 'other' : op.on === s.ownerReads ? 'alreadyDone' : null;
    case 'private-sealed':
      // The owner's word alone, in a workspace not sealed (0938), and only where it changes the setting.
      if (by !== s.owner) return 'ownersOnly';
      return s.sealed ? 'other' : op.on === s.privateSealed ? 'alreadyDone' : null;
    case 'owner':
      // The owner gives the role to someone in the workspace.
      if (by !== s.owner) return 'ownersOnly';
      if (op.who === by) return 'other';
      if (!ws.has(op.who)) return 'notMember';
      // By the owner's identity's own act (0979): signed by its key, for this workspace and genesis, the next
      // handover, made with this operation's signing key; by a link for one person, only to whom it let in.
      if (byIdentity(op)) {
        if (op.n !== s.handed + 1 || !env.ctx.identityKey?.(by, op.personKey, e) || !env.ctx.pin) return 'other';
        if (op.link && s.usedLinks.get(op.link) !== op.who) return 'other';
        return verifyHex(op.personKey, handoverMessage(env.ctx.workspace, env.ctx.pin, op, op.n, e.signer), op.given) ? null : 'other';
      }
      // By a device's key alone, as before 0979: for nothing (since 0.37; the audit of 22 December, 2: a lost device's
      // key handed the workspace on). The workspaces that hold one are handed over again by their giver's identity.
      return 'other';
    case 'drop': {
      // A server blocking its own key (0112: given a new one, kuraa server new-key), in every workspace at once.
      if (op.key === by && by === e.signer && (s.servers.has(by) || s.wasServer.has(by))) return null;
      // One's own computer; or an admin, a member's (the owner, anyone's: 0070).
      if (s.dropped.has(op.key)) return 'alreadyDone';
      if (!now.role(by)) return 'notIn';
      // A server's key, now or once (0099): the owner's to drop, taken out or not.
      if (s.servers.has(op.key) || s.wasServer.has(op.key)) return now.isOwner(by) ? null : 'ownersOnly';
      const whose = env.ctx.personOf(op.key, e);
      if (whose === by) return null;
      const ofAdmin = !!whose && (ws.get(whose) === 'admin' || whose === s.owner);
      if (!now.isAdmin(by)) return 'notAdmin';
      return !ofAdmin || now.mayAssignAdmins(by) ? null : 'ownersOnly';
    }
    case 'cutoff': {
      // A space's cutoff (0959): by someone in the workspace who reads the space, for a removal that left it open.
      if (!now.role(by)) return 'notIn';
      if (!s.opens.get(op.of)?.includes(op.space)) return 'other';
      return now.mayRead(by, op.space) ? null : 'notTheirs';
    }
    case 'unlink':
      return now.isAdmin(by, op.group) ? null : notAdmin();
    case 'admit':
      // TRANSITION(1054, until 0.41): read for the joins made before, which count by one before them.
      return now.role(by) || s.servers.has(by) ? null : 'notIn';
    case 'perm':
      return now.isAdmin(by) ? null : notAdmin();
    case 'space': {
      // Made by anyone in the workspace who is in it themselves; changed by whoever made it, or the owner (0110: before,
      // or any admin, who could so read any space by adding themselves).
      const had = s.spaces.get(op.id);
      if (!now.role(by)) return 'notIn';
      // The workspace's own history's ID, sealed (0757): no space takes it, whose readers it would then say.
      if (s.sealed && op.id === everyoneSpace(originOf(env.ctx.workspace, s.forks))) return 'other';
      const holdsMaker = op.audience.some((w) => w === by || (w === 'admins' && now.isAdmin(by)) || (w === 'owner' && now.isOwner(by)) || (w.startsWith('group:') && now.role(by, w.slice(6)) !== null));
      if (had) {
        if (had.by === by || now.isOwner(by)) return null;
        // Sealed (0073, step 2b): a reader agrees to the audience as it is, saying it again, whoever made the space; or
        // says no to whom it proposes (step 5), saying the one agreed to again.
        const said = [...new Set(op.audience)].sort().join();
        const same = said === had.audience.join() || (!!had.agreed && said === had.agreed.join());
        return s.sealed && same && now.spaceHolds(op.id, by) ? null : 'notTheirs';
      }
      // Made only with a nonce (0121, 0932): its ID must be its maker's, so no one makes a space of an ID they saw in
      // another's operation, theirs ground to fall before it in the order.
      return !!op.nonce && holdsMaker && op.id === spaceIdFor(env.ctx.workspace, by, op.nonce) ? null : 'other';
    }
    case 'publish':
    case 'unpublish': {
      // Whoever may say who reads the file (0268), as all before it has it.
      if (!now.role(by)) return 'notIn';
      const had = s.publications.get(op.id);
      const may = (space: string | null) => (space ? now.mayChangeSpace(by, space) : now.isAdmin(by));
      if (op.t === 'unpublish') return !had ? 'alreadyDone' : may(had.space) ? null : 'notTheirs';
      // An update names the same file, in the same space; an ID unpublished is not published again.
      if (s.unpublished.has(op.id)) return 'alreadyDone';
      if (had && (had.path !== op.path || had.space !== (op.space ?? null))) return 'other';
      return may(op.space ?? null) ? null : 'notTheirs';
    }
    case 'genesis':
      return 'other';
  }
}

/** Apply an operation that counts to a policy, at its place in the one order; whether it changed anything it could. */
function effect(e: PolicyEntry, by: string, s: State): boolean {
  const op = e.op;
  const group = (name: string) => {
    let g = s.groups.get(name);
    if (!g) s.groups.set(name, (g = new Map()));
    return g;
  };
  const ws = group(WORKSPACE);
  switch (op.t) {
    case 'grant':
      // Into another group, only someone (still) in the workspace; never a server (0099).
      if (op.group !== WORKSPACE && !op.who.startsWith('group:') && !ws.has(op.who)) return false;
      if (s.servers.has(op.who)) return false;
      group(op.group).set(op.who, op.role);
      if (op.group === WORKSPACE) s.takenOut.delete(op.who);
      return true;
    case 'revoke':
      // A server taken out (0099): no longer one of the servers; a join by a new link puts it back.
      if (op.group === WORKSPACE && s.servers.has(op.who)) {
        s.servers.delete(op.who);
        return true;
      }
      if (!s.groups.get(op.group)?.has(op.who)) return false;
      s.groups.get(op.group)!.delete(op.who);
      if (op.group === WORKSPACE && op.open?.length) s.opens.set(e.id, op.open);
      // Out of the workspace: out of every group; taken out by someone else, kept out of links for anyone (M13).
      if (op.group === WORKSPACE) {
        for (const g of s.groups.values()) g.delete(op.who);
        if (op.who === by) s.takenOut.delete(op.who);
        else s.takenOut.add(op.who);
      }
      return true;
    case 'join': {
      // The word that let this key in by the link is used up by the join it lets count: taken out of the group after,
      // the same join made again counts for nothing until a device that may lets them in again (the second full
      // audit; a link for anyone was a way back for whoever had once joined by it).
      if (op.letIn) s.wordsUsed.add(op.letIn.sig);
      // TRANSITION(1054, until 0.41): so too an `admit` of before.
      s.admitters.delete(`${op.link} ${e.signer}`);
      // A link for one person puts one in: the first in the order (one after it is refused, linkUsed).
      if (op.once) s.usedLinks.set(op.link, by);
      // A server (0099): one of the servers, in no group; not a key dropped before.
      if (op.role === 'server') {
        s.servers.add(by);
        s.wasServer.add(by);
        // Named in a group by a grant before this join: in none, as a server.
        for (const g of s.groups.values()) g.delete(by);
        return true;
      }
      if (op.group !== WORKSPACE && !ws.has(by)) ws.set(by, 'member');
      s.takenOut.delete(by);
      // Never less than they are already.
      if (group(op.group).get(by) !== 'admin') group(op.group).set(by, op.role);
      return true;
    }
    case 'owner':
      s.owner = op.who;
      ws.set(op.who, 'admin');
      s.handed++;
      return true;
    case 'perm': {
      // It says instead of what was.
      const perm: Perm = { ...(op.write ? { write: op.write } : {}), ...(op.read ? { read: op.read } : {}), ...(op.space ? { space: op.space } : {}) };
      if (perm.write || perm.read) s.perms.set(op.path, perm);
      else s.perms.delete(op.path);
      return true;
    }
    case 'space': {
      // Its audience the latest said; its maker whoever made it first.
      const had = s.spaces.get(op.id);
      // Made while the owner reads everything (0073, step 5): the owner among its readers at once.
      const audience = [...new Set([...op.audience, ...(!had && s.ownerReads ? ['owner'] : [])])].sort();
      // Sealed (0073, step 2b): agreed to where its maker, or one who read it as it was, said it. Else what it takes away
      // goes from the agreed audience too, and whom it adds waits for a reader's word (Policy.spaceHolds): someone taken
      // out and put back by one who does not read it waits too.
      const agreed = !s.sealed || !had || view(s, '').spaceHolds(op.id, by) ? undefined : (had.agreed ?? had.audience).filter((e) => audience.includes(e));
      // Sealed on its own (0938): once so, for good; made so where the owner's setting says, in a workspace not sealed.
      const sealed = !s.sealed && (had ? had.sealed === true : s.privateSealed);
      s.spaces.set(op.id, { audience, by: had?.by ?? by, ...(agreed && agreed.join() !== audience.join() ? { agreed } : {}), ...(sealed ? { sealed: true as const } : {}) });
      return true;
    }
    case 'sealed':
      if (s.sealed) return false;
      s.sealed = true;
      s.unsealed = false;
      // Every space sealed with it (0938's marks said by the workspace's own now).
      s.privateSealed = false;
      for (const [id, x] of s.spaces) if (x.sealed) s.spaces.set(id, { audience: x.audience, by: x.by, ...(x.agreed ? { agreed: x.agreed } : {}) });
      return true;
    case 'private-sealed':
      // On (0938): every space there sealed from now on, and each made after it from its making. Off: those sealed stay so.
      if (s.sealed || op.on === s.privateSealed) return false;
      s.privateSealed = op.on;
      if (op.on) for (const [id, x] of s.spaces) if (!x.sealed) s.spaces.set(id, { ...x, sealed: true });
      return true;
    case 'sealed-refs':
      if (s.sealedRefs || !s.sealed) return false;
      s.sealedRefs = true;
      return true;
    case 'owner-reads': {
      // On (0073, step 5): the owner proposed to every space that does not name them yet, waiting for one of its
      // readers' yes (Policy.spaceHolds). Off: taken from every space at once, from what was agreed to as well.
      if (op.on === s.ownerReads) return false;
      s.ownerReads = op.on;
      for (const [id, x] of s.spaces) {
        if (op.on && !x.audience.includes('owner')) s.spaces.set(id, { ...x, audience: [...x.audience, 'owner'].sort(), agreed: x.agreed ?? x.audience });
        if (!op.on && x.audience.includes('owner')) {
          const audience = x.audience.filter((e) => e !== 'owner');
          const agreed = x.agreed?.filter((e) => e !== 'owner');
          // An audience of the owner alone stays theirs, by name.
          if (!audience.length) s.spaces.set(id, { audience: [s.owner], by: x.by });
          else s.spaces.set(id, { audience, by: x.by, ...(agreed && agreed.join() !== audience.join() ? { agreed } : {}) });
        }
      }
      return true;
    }
    case 'drop':
      s.dropped.set(op.key, droppedCut(op.cutoff ?? [], op.inSpaces));
      s.servers.delete(op.key);
      if (op.open?.length) s.opens.set(e.id, op.open);
      return true;
    case 'cutoff': {
      // Every reader's together (0959).
      const said = s.spaceCuts.get(op.of) ?? new Map<string, string[]>();
      said.set(op.space, together(said.get(op.space), op.heads));
      s.spaceCuts.set(op.of, said);
      return true;
    }
    case 'unlink':
      // An admin of the workspace's shuts the link whatever group it names (0931): the group says only who may, and a
      // device unlinking a link it did not make can only guess it.
      s.unlinked.add(ws.get(by) === 'admin' ? op.link : `${op.link} ${op.group}`);
      return true;
    case 'admit': {
      const at = `${op.link} ${op.key}`;
      const who = s.admitters.get(at) ?? new Set<string>();
      who.add(by);
      s.admitters.set(at, who);
      return true;
    }
    case 'publish': {
      // Unpublished before, or another file under the same ID: what was there stays (0268; refusal says so first).
      const had = s.publications.get(op.id);
      if (s.unpublished.has(op.id) || (had && (had.path !== op.path || had.space !== (op.space ?? null)))) return false;
      s.publications.set(op.id, { id: op.id, path: op.path, space: op.space ?? null, version: op.version, kind: op.kind, by, op: e.id });
      return true;
    }
    case 'unpublish':
      s.unpublished.add(op.id);
      s.publications.delete(op.id);
      return true;
    case 'genesis':
      return false;
  }
}
