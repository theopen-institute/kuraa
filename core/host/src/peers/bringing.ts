// Another device's work brought in (0025, 0038, 0066, 0071, 0077, 0099, 0112, 0121): each device's branches and spaces
// fetched once it says they moved (one fetch at a time per device, again if asked meanwhile), unless this device holds
// them already or a server it relies on does; brought into this device's own, a fast-forward or a merge, by one merger
// for each pair of devices; held back while the policy they name has not come, tried again backing off; and judged by
// the workspace's write rules as they come in (gate.ts), the policy and people they are judged by worked out once for
// each set of records. Device data fetched beside them, in a queue of its own. Peers' (peers.ts), which starts each
// sync as its links say what they hold.
import type { SyncHost } from './sync-host.js';
import type { Turn } from '../base/serial.js';
import { describeOutcome, NotBrought, WaitingForPolicy } from '../merging.js';
import { countsNow, gate, policyWaits, RESTORED_TRAILER, trailers, UNSURE_TRAILER, type GateResult } from './gate.js';
import { digestOf } from './gossip.js';
import { mergeTrailerValue } from '../merging.js';
import { PEER_SPACES } from './transfer.js';
import { SEALED_SPACES } from './sealedPacks.js';
import { spaceRef } from '../base/spaceRefs.js';
import type { PeerLink } from './link.js';
import type { PeerNode } from './node.js';
import type { PeerData } from './data.js';
import { isHexKey } from './shapes.js';
import { POLICY_WAIT_MS, PolicyWaiting, type PolicyWait } from './policyWaiting.js';
import { decodeLink } from './invite.js';
import { awaitingHistory } from '../base/historyAwaited.js';
import { PerDevice } from './perDevice.js';
import { policyEntry, type MemberRecord } from './records.js';

/** How long a server may not hold this device's work before it is no longer relied on to pass work on (0112). */
const SERVER_BEHIND_MS = 10 * 60_000;
/**
 * The policy operations on record held whole (rootedOps), each as judging reads it (policyEntry): a start from before
 * is a genesis, whole by itself (0915; 0819: what came before it a device may have let go of).
 */
export function wholeOps(records: readonly MemberRecord[]): Set<string> {
  return rootedOps(records.filter((r) => r.kind === 'policy').map((r) => ({ id: r.subject, parents: policyEntry(r).parents })));
}

/**
 * The policy operations held whole (0121): each whose parents are all held whole, back to one with none (a
 * genesis). One whose past is not all here counts as not held.
 */
export function rootedOps(ops: { id: string; parents: string[] }[]): Set<string> {
  const byId = new Map(ops.map((o) => [o.id, o]));
  const children = new Map<string, string[]>();
  const missing = new Map<string, number>();
  const ready: string[] = [];
  for (const o of byId.values()) {
    const parents = [...new Set(o.parents)];
    // A parent not here: never whole, nor anything after it.
    if (parents.some((p) => !byId.has(p))) continue;
    missing.set(o.id, parents.length);
    if (!parents.length) ready.push(o.id);
    for (const p of parents) {
      const list = children.get(p);
      if (list) list.push(o.id);
      else children.set(p, [o.id]);
    }
  }
  const whole = new Set<string>();
  for (let id = ready.pop(); id !== undefined; id = ready.pop()) {
    whole.add(id);
    for (const c of children.get(id) ?? []) {
      const left = missing.get(c)! - 1;
      missing.set(c, left);
      if (left === 0) ready.push(c);
    }
  }
  return whole;
}

/** How long work signed by someone not in the workspace waits for their join to come here (0121). */
const PERSON_WAIT_MS = 10 * 60_000;
/** The most that counts as waited between two asks (waitStill): longer, and the device was not asking (asleep, closed). */
const ASKING_GAP_MS = 5 * 60_000;
/** How long a server has to take in a member's latest, as they said it, before it is fetched from them directly (0121). */
const SERVER_CATCHUP_MS = 30_000;
/**
 * How long work left to the device that merges it (takesMergesOf, mergerHolds) waits for that device's merge before it
 * is merged here all the same (0866; HostTimings.mergerStallMs): a busy computer is slow, not stalled, as for a room's
 * holder (0246).
 */
const MERGER_STALL_MS = 60_000;

/** What bringing work in is given of Peers' own: whether it has closed, its device data, and which devices are behind. */
export interface BringingPort {
  closed(): boolean;
  data(): PeerData | null;
  /** Since when each device connected has not held this device's latest work (0112, 0551), by its device key. */
  behind: ReadonlyMap<string, number>;
}

/**
 * A device whose work is brought in: its key, what the log calls it, and its link where it is connected here (a space
 * from its sealed packs may come by another device, 0073).
 */
interface From {
  key: string;
  name: string;
  link: PeerLink | null;
  /** Bring its work in again (its sync, or its sealed packs): once work left to its merger has waited long enough (0866). */
  again?: () => void;
}

/** Other devices' work fetched, brought in and judged (0071). */
export class Bringing {
  constructor(
    private readonly host: SyncHost,
    private readonly node: PeerNode,
    private readonly port: BringingPort,
  ) {}

  /** Fetching from a device and bringing its work in, one at a time for each, again if asked meanwhile (1000 R9). */
  private readonly fetching = new PerDevice<string>({
    stopped: () => this.port.closed(),
    failed: (remote, e) => {
      this.host.log(`peers: syncing with ${remote} failed: ${e.message}`);
      this.retryLater(remote);
    },
  });
  /** Fetching device data from a device, beside its branches (0062); and asked again meanwhile. */
  private readonly fetchingData = new PerDevice<string>({
    stopped: () => this.port.closed(),
    failed: (remote, e) => this.host.log(`peers: taking ${remote}’s device data failed: ${e.message}`),
  });
  /** Work waiting on a device that merges differently, already logged: `remote/branch`. */
  private readonly waiting = new Set<string>();
  /**
   * Work left to the device that merges it (0866), by the same key: since when, the work it was then (its wait goes on
   * until that has come in, whatever came after it), and the timer that brings it in once it has waited long enough.
   */
  private readonly leftToMerger = new Map<string, { since: number; oid: string; timer?: NodeJS.Timeout }>();
  /**
   * A device's sync to try again (0071): a fetch failed, work waits for its
   * policy, or bringing something in failed. One timer per device, backing off
   * (to a minute), and at once when records come (the policy may be among them).
   */
  private readonly retries = new Map<string, NodeJS.Timeout>();
  private readonly retryMs = new Map<string, number>();
  /** The latest link to each device: a sync under way reads it each round (one that reconnected meanwhile said other heads). */
  private readonly linkTo = new Map<string, PeerLink>();
  /** Work from a device with a history of its own (0846, apart), already logged: `remote/branch/commit`. */
  private readonly apartSaid = new Set<string>();
  /** The tip of the link this device joined by (joinedTip), once read; and whether it joined by one. */
  private joinedTipRead: string | null | undefined;
  private joinedByLink = false;
  /** Spaces from a device not brought in as they were (NotBrought), already logged: `remote/ref` → commit. */
  private readonly notBrought = new Map<string, string>();
  /** The workspace's policy and what goes with it for judging work, as of a set of records (gate). */
  private gateCache: { digest: string; ctx: Promise<Omit<import('./gate.js').GateContext, 'remake' | 'mergeTrailer'> | null> } | null = null;

  /**
   * Changes merges of a branch kept out by what was here (UNSURE_TRAILER), not put back since: by `<commit> <path>`,
   * with the merge; as of the commit the branch's history was read to (restoreCounted).
   */
  private readonly unsure = new Map<string, { at: string; open: Map<string, { merge: string; commit: string; path: string }> }>();

  /**
   * Put back what merges of a branch kept out by what was here, which counts now (1039, the gate's 2). Someone taken
   * out's change waits an hour for a commit their cutoff names (waitForCommit), then is judged by what is here and
   * refused, in a merge, for everyone; the commit come since, nothing judged it again, and a change made before the
   * cutoff stayed out on every device. Each such refusal is said in its merge; after work comes into the branch,
   * those not put back yet are judged again (countsNow): still resting on a commit not here, left; refused all the
   * same, forgotten; counting, put back by this device (SyncHost.restoreRefused), whoever may change the file: the
   * commit that does is no one's change (gate.ts, putBack). A branch of the workspace's own history, or of a space's.
   */
  private async restoreCounted(turn: Turn, branch: string, space: string | null = null): Promise<void> {
    const git = this.host.git;
    const head = await git.commitAt(space ? spaceRef(space, branch) : `refs/heads/${branch}`);
    if (!head || !this.host.restoreRefused) return;
    const of = `${space ?? ''}/${branch}`;
    const had = this.unsure.get(of);
    const from = had && (had.at === head || (await git.isAncestor(had.at, head))) ? had : null;
    const open = from?.open ?? new Map<string, { merge: string; commit: string; path: string }>();
    if (from?.at !== head) {
      const restored = new Set<string>();
      // Newest first: a change put back is said after the merge that kept it out.
      for (const c of await git.log({ from: [head], not: from ? [from.at] : [] })) {
        for (const r of trailers(c.message, RESTORED_TRAILER)) restored.add(r);
        if (c.parents.length !== 2) continue;
        for (const u of trailers(c.message, UNSURE_TRAILER)) {
          const [commit, ...path] = u.split(' ');
          if (commit && path.length && !restored.has(u)) open.set(u, { merge: c.oid, commit, path: path.join(' ') });
        }
      }
      for (const r of restored) open.delete(r);
      this.unsure.set(of, { at: head, open });
    }
    if (!open.size) return;
    const ctx = await this.gateContext();
    if (!ctx) return;
    const ws = this.node.ws;
    const back = new Map<string, { commit: string; path: string }[]>();
    for (const [key, u] of open) {
      const is = await countsNow(git, u.commit, u.path, { ...ctx, space, held: ctx.known, workspace: ws.id });
      if (is === 'unsure') continue;
      open.delete(key);
      if (is === 'counts') back.set(u.merge, [...(back.get(u.merge) ?? []), { commit: u.commit, path: u.path }]);
    }
    for (const [merge, changes] of back) await this.asOwnDevice(() => this.host.restoreRefused!(turn, branch, merge, changes, space));
  }

  /** The workspace's write rules, applied to the commits `y` brings to `x` (gate.ts). */
  async gate(x: string | null, y: string, space: string | null = null, ours = false, fromKey?: string): Promise<GateResult> {
    const ctx = await this.gateContext();
    // Its policy not here (its records damaged, or not come yet: 1012): not the same as none, so judged once it is.
    if (!ctx) return { keeps: new Map(), refused: [], waitFor: ours ? [] : await this.policyAwaited() };
    // Who the device bringing them is (0099): what no one known signed is its. Not for this device's own commits.
    const from = this.bringing && !ours ? await this.node.identity.whoIs(this.bringing) : undefined;
    // Verdicts kept by commit, with the records they were judged by (0099): each judged once, not at every merge.
    const cacheKey = `${this.gateCache?.digest ?? ''}\0${ctx.policy.version}\0${mergeTrailerValue(this.host.mergeSignature)}`;
    // Each commit counted as its signer's only where it was made in this workspace (0975: madeHere), by the operations held whole.
    // A commit a removal's cutoff names that is not here (1000, A1), and a reader's cutoff of a space a removal left
    // open (0959), are waited for an hour and no more (waitForCommit, waitForCutoff): with no limit (as it was for a day,
    // the review of 22 December's 12), one tip no device connected here will ever bring (the remover's, of a space
    // this device does not read) held back everything brought with it, for good (the reviews of 23 December).
    const ws = this.node.ws;
    return gate(this.host.git, x, y, { ...ctx, space, from, fromKey, cache: this.verdicts, cacheKey, known: this.knownFrom(ctx.known, this.bringing), held: ctx.known, workspace: ws.id, remake: (a, b) => this.host.remakeMergeTree(a, b), mergeTrailer: mergeTrailerValue(this.host.mergeSignature), waitForPerson: (p) => this.waitForPerson(p), waitForCutoff: (w) => this.waitForCutoff(w), waitForCommit: (c) => this.waitForCommit(c) });
  }

  /**
   * How long each thing work rests on has been waited for, by what it is: counted only while this device was asking
   * (at most ASKING_GAP_MS between two asks counts), so a phone asleep for an hour has waited for nothing, and does not
   * judge at once by what is here as it wakes. `said`: given up on, and said in the log, once.
   */
  private readonly waited = new Map<string, { ms: number; last: number; said: boolean }>();

  /** Whether to wait still for `what`, `limit` at most; `say`: the log's line as it is given up on. */
  private waitStill(what: string, limit: number, say?: string): boolean {
    const now = Date.now();
    const w = this.waited.get(what) ?? { ms: 0, last: now, said: false };
    w.ms += Math.max(0, Math.min(now - w.last, ASKING_GAP_MS));
    w.last = now;
    if (!this.waited.has(what) && this.waited.size >= 1000) this.waited.delete(this.waited.keys().next().value!);
    this.waited.set(what, w);
    if (w.ms < limit) return true;
    if (say && !w.said) this.host.log(say);
    w.said = true;
    return false;
  }

  /** Whether to wait still for someone's join before judging work they signed (0121): ten minutes at most. */
  private waitForPerson(person: string): boolean {
    return this.waitStill(`person:${person}`, PERSON_WAIT_MS);
  }

  /**
   * Whether to wait still for a reader's cutoff of a space a removal left open before judging what the removed person
   * did there (0959; `<person or key>/<space>`): an hour at most, as for policy operations (POLICY_WAIT_MS); then
   * judged by what is here, refused. A device that holds the space says the cutoff itself as it takes the removal in,
   * so only one bringing it waits.
   */
  private waitForCutoff(wait: string): boolean {
    return this.waitStill(`cutoff:${wait}`, POLICY_WAIT_MS, 'peers: work in a space has waited an hour for its readers to say what of someone removed still counts there: judged by what is here');
  }

  /**
   * Whether to wait still for a commit a removal's (or a key's) cutoff names that is not here, before judging what the
   * person removed did (1000, A1): whoever cut them had it, and it comes as their work does, by them or anyone holding
   * it; tried again as syncs are (retryLater). An hour at most: a commit no device connected here will bring (the
   * remover's tip of a space this device does not read, a branch let go of) is then judged without, by what is here.
   */
  private waitForCommit(commit: string): boolean {
    return this.waitStill(`commit:${commit}`, POLICY_WAIT_MS, `peers: work has waited an hour for a commit a removal named as what still counts (${commit.slice(0, 8)}): judged by what is here`);
  }

  /**
   * The policy operations commits from a device are judged knowing (gate.ts):
   * those held here, and those the device said it does not hold, though its
   * commits name them (node.ts, ops). A device holds every operation the commits
   * it has name (it waited for them itself, or made them): one that does not
   * named one that is no one's, and its commits are judged by the policy held,
   * not waited on for ever.
   */
  private knownFrom(known: Set<string>, device: string | null): Set<string> {
    const unheld = device ? this.unheld.get(device) : undefined;
    const givenUp = this.policyWaiting.givenUp;
    return unheld?.size || givenUp.size ? new Set([...known, ...(unheld ?? []), ...givenUp]) : known;
  }

  /** Commits' verdicts, kept between gates (gate.ts, GateContext.cache). */
  private readonly verdicts = new Map<string, [string, { commit: string; by: string | null } | null][]>();

  /** Operations a device said it does not hold, though commits it sent name them (knownFrom). */
  private readonly unheld = new Map<string, Set<string>>();
  /** The device whose work is being brought in (inside host.serial): whose commits the gate judges. */
  private bringing: string | null = null;

  /**
   * Bring in what came from this person's backup (0115, inside host.serial): as
   * work from one of their own devices, this one. Commits no one known signed
   * are theirs, judged by what they may change, as every device that takes the
   * work from here judges them too.
   */
  async asOwnDevice<T>(fn: () => Promise<T>): Promise<T> {
    this.bringing = this.node.myKey;
    try {
      return await fn();
    } finally {
      this.bringing = null;
    }
  }

  /**
   * Ask every device connected for the policy operations some work names that this device lacks (0899, R2: the policy
   * travels with the records, and any device holding them brings them); the one whose work it is says which it does
   * not hold (unheld). Whether any was asked.
   */
  private askFor(ops: string[]): boolean {
    let asked = false;
    for (const link of this.node.links.values()) {
      if (!link.accepted) continue;
      const unheld = this.unheld.get(link.key);
      // People waited for (0121) are not operations to ask for: their joins come with the records.
      const ask = ops.filter((id) => isHexKey(id) && !unheld?.has(id)).slice(0, 100);
      if (!ask.length) continue;
      link.send({ type: 'ops', ids: ask });
      asked = true;
    }
    return asked;
  }

  /**
   * Work from a device waits for policy operations (WaitingForPolicy): asked for from every device connected, noted
   * for Health (policyWaits), said once; and past the limit of waiting while some device was there to ask, given up
   * on, said so: the work is judged at its next try by the policy held here, refused where that policy does not allow
   * it (0899, R2).
   */
  private waitFor(key: string, what: string, from: { key: string; name: string }, ops: string[]): void {
    const asked = this.askFor(ops);
    // Where the workspace goes on as two copies (1050), what waits is the other copy's work: never given up on.
    const { first, gaveUp } = this.policyWaiting.waiting(key, what, from.key, ops, asked && !this.twoCopies);
    const work = what === 'space' ? 'work in a space' : `work on ${what}`;
    const short = (list: string[]) => list.map((o) => o.slice(0, 8)).join(', ');
    if (gaveUp.length) {
      this.host.log(`peers: ${from.name}'s ${work} has waited an hour for policy operations no device connected holds (${short(gaveUp)}): judged by the policy held here`);
      this.retryNow();
    } else if (first) this.host.log(`peers: ${from.name}'s ${work} is waiting for the workspace's policy (${short(ops)})`);
  }

  /** Whether this device knows the workspace to go on as two copies (gateContext), as it last read. */
  private twoCopies = false;

  /** The policy, people and cutoffs work is judged by, worked out once for each set of records (0071); null: no policy. */
  private async gateContext() {
    const id = this.node.identity;
    const records = await id.records();
    // With the beginning it is under: the same records are read otherwise once it goes on under another (1050).
    const digest = `${digestOf(records)}:${(await id.pin()) ?? ''}`;
    if (this.gateCache?.digest !== digest) {
      const ctx = (async () => {
        const policy = await id.policy(records);
        if (!policy.founded) return null;
        const people = await id.people();
        const byKey = new Map(people.flatMap((p) => p.keys.map((k) => [k, p.key] as const)));
        const names = new Map(people.map((p) => [p.key, p.name]));
        // Held whole (0121): an operation whose past is not all here is not known, so work naming it waits for the rest, and
        // is not judged by a policy short of someone's join.
        const known = wholeOps(records);
        // Not the beginnings of the workspace's other copy (1050), held to say it is there: work that names one, or what
        // was changed under one (never held here), is that copy's, and waits, not given up on (waitFor). The two may
        // differ on who may write, and a merge one makes without what it refuses would undo it in the other.
        const beside = await id.beginningsBeside();
        for (const g of beside) known.delete(g);
        this.twoCopies = beside.size > 0 || (await id.linesBeside()).length > 0;
        // Servers, now or before (0099): the keys whose joins as a server counted.
        const servers = await id.everServers(records);
        return { policy, known, servers, personOf: (k: string) => byKey.get(k) ?? null, nameOf: (p: string) => names.get(p) ?? (servers.has(p) ? 'a server' : null), cutKeys: await id.cutKeys() };
      })();
      this.gateCache = { digest, ctx };
      ctx.catch(() => {
        if (this.gateCache?.ctx === ctx) this.gateCache = null;
      });
    }
    return this.gateCache.ctx;
  }

  /** The policy operations the commits `theirs` brings to `ours` name and this device lacks (gate.ts, policyWaits). */
  private async lackedBy(ours: string | null, theirs: string, device: string): Promise<string[]> {
    const ctx = await this.gateContext();
    return ctx ? policyWaits(this.host.git, ours, theirs, this.knownFrom(ctx.known, device), ctx.policy) : this.policyAwaited();
  }

  /** The genesis this device is pinned to, where it does not hold it (Policy.awaits). */
  private async policyAwaited(): Promise<string[]> {
    const { awaits } = await this.node.identity.policy();
    return awaits ? [awaits] : [];
  }

  /** Try a device's sync again later, backing off (0071). */
  private retryLater(remote: string): void {
    if (this.port.closed() || this.retries.has(remote)) return;
    const ms = Math.min((this.retryMs.get(remote) ?? 1000) * 2, 60_000);
    this.retryMs.set(remote, ms);
    const timer = setTimeout(() => {
      this.retries.delete(remote);
      const link = this.linkTo.get(remote);
      if (link && link.accepted && !link.closed) void this.syncFrom(link);
    }, ms);
    timer.unref();
    this.retries.set(remote, timer);
  }

  /** Try every sync that waits now (records came). */
  retryNow(): void {
    for (const [remote, timer] of [...this.retries]) {
      clearTimeout(timer);
      this.retries.delete(remote);
      const link = this.linkTo.get(remote);
      if (link && link.accepted && !link.closed) void this.syncFrom(link);
    }
    for (const [k, timer] of [...this.sealedRetries]) {
      clearTimeout(timer);
      this.sealedRetries.delete(k);
      const [by, space] = k.split('/') as [string, string];
      void this.bringSealed(by, space);
    }
  }

  /** Work held back until the policy it names has come: tried again shortly (gate.ts), and given up on past a limit (0899, R2). */
  private readonly policyWaiting = new PolicyWaiting();

  /**
   * The devices whose work waits for the workspace's policy, by key: for a copy still waiting for its history, the
   * devices whose being online would bring it (the trial, 2026-12-18).
   */
  policyWaitsOn(): string[] {
    return this.policyWaiting.devices();
  }

  /** The work that waits for the workspace's policy, as it stands (0899, R2: said by Health). */
  policyWaits(): PolicyWait[] {
    return this.policyWaiting.list();
  }

  /**
   * Whether this device has every branch the device says it has, as far as it
   * goes or further: then fetching its branches would bring nothing. Its
   * tracking branches (`<device>/<branch>`) are moved to what it said, as a
   * fetch would. (Device data is fetched apart: syncData.)
   */
  private async upToDate(link: PeerLink): Promise<boolean> {
    const theirs = link.heads;
    if (!theirs) return false;
    const mine = await this.node.heads();
    for (const [branch, oid] of Object.entries(theirs)) {
      const here = mine[branch];
      if (here === oid) continue;
      if (!here || !(await this.host.git.isAncestor(oid, here))) return false;
    }
    const remote = link.remote!;
    // Its spaces this person may read, likewise (0066): each held here as far, in this device's history of it.
    for (const [name, oid] of Object.entries(link.spaces ?? {})) {
      const m = /^([0-9a-f]{32})\/(.+)$/.exec(name);
      if (!m) continue;
      const here = (await this.host.git.commitAt(spaceRef(m[1]!, m[2]!))) ?? '';
      if (here !== oid && (!here || !(await this.host.git.isAncestor(oid, here)))) return false;
    }
    const tracking = new Map((await this.branchesOf(remote)).map((b) => [b.branch, b.oid]));
    // Each from what it was (0071): a fetch under way meanwhile is not moved back.
    const moves = Object.entries(theirs).filter(([b, oid]) => tracking.get(b) !== oid).map(([b, oid]) => ({ name: `refs/remotes/${remote}/${b}`, oid, expect: tracking.get(b) ?? null }));
    if (moves.length) await this.host.git.setRefs(moves, { mayFail: true });
    return true;
  }

  /**
   * Whether a member reached through a tunnel syncs through a server instead
   * (0099, as the owner chose: "Live editing only"): a server connected here that
   * the member is connected to too holds both their work and merges it, so the two
   * need not fetch from each other through it; the tunnel carries their live rooms.
   */
  private syncsThroughServer(link: PeerLink): boolean {
    const n = this.node;
    if (n.can(n.myKey, 'relay') || n.can(link.key, 'relay') || n.via(link.key) !== 'tunnel') return false;
    // Not a server that has kept not taking this device's work in (0112): it may be broken, or withholding it.
    const now = Date.now();
    const relied = (key: string) => {
      const since = this.port.behind.get(key);
      return since === undefined || now - since < SERVER_BEHIND_MS;
    };
    const servers = new Set([...n.links.values()].filter((l) => l.accepted && !l.closed && n.can(l.key, 'relay') && relied(l.key)).map((l) => l.key));
    // The member is connected to one of them, as that server says (it told this device whom it is connected to).
    return [...n.links.values()].some((l) => servers.has(l.key) && l.present.has(link.key));
  }

  /**
   * Whether a server this device relies on to pass a member's work on holds it
   * (0121): its branch, as fetched from it here, holds the member's latest, as the
   * member said it. Not as the server says its branch (0243): a server's word alone
   * changes nothing, and a member whose work no server's fetched branch has is
   * fetched from directly (a server showing each member only that member's work,
   * or saying it holds what it does not).
   */
  private async serverHoldsTheirs(link: PeerLink): Promise<boolean> {
    const n = this.node;
    const git = this.host.git;
    const branch = await this.host.branchName().catch(() => null);
    const theirs = branch ? link.heads?.[branch] : undefined;
    if (!branch || !theirs) return true;
    for (const l of n.links.values()) {
      if (!l.accepted || l.closed || !l.remote || !n.can(l.key, 'relay') || !l.present.has(link.key)) continue;
      const fetched = await git.commitAt(`refs/remotes/${l.remote}/${branch}`);
      if (fetched && (fetched === theirs || (await git.isAncestor(theirs, fetched)))) return true;
    }
    return false;
  }

  /** When work from another device was last brought in here (0112: a server's status says it); null, not since starting. */
  lastBrought: number | null = null;

  /** Fetch from a device and bring its work in; one at a time per device, again if asked meanwhile. */
  syncFrom(link: PeerLink): Promise<void> {
    if (this.port.closed()) return Promise.resolve();
    // Through a server (0121): nothing to fetch from the member while it holds their latest; one that has not taken it
    // in a while after they said it (it fetches too), fetched from the member after all.
    if (this.syncsThroughServer(link)) return this.serverHoldsTheirs(link).then((held) => (held ? undefined : this.unlessServerCatchesUp(link)));
    return this.syncNow(link);
  }

  /** Members' work a server lacked when they said it, looked at again once it has had time to take it in (0121). */
  private readonly catchingUp = new Map<string, NodeJS.Timeout>();

  private unlessServerCatchesUp(link: PeerLink): void {
    if (this.catchingUp.has(link.key)) return;
    const t = setTimeout(() => {
      this.catchingUp.delete(link.key);
      if (this.port.closed() || link.closed) return;
      const through = this.syncsThroughServer(link);
      void (through ? this.serverHoldsTheirs(link) : Promise.resolve(false))
        .then((held) => (held ? undefined : this.syncNow(link)))
        .catch(() => undefined);
    }, SERVER_CATCHUP_MS);
    t.unref();
    this.catchingUp.set(link.key, t);
  }

  private syncNow(link: PeerLink): Promise<void> {
    if (this.port.closed()) return Promise.resolve();
    const remote = link.remote!;
    // The newest link to it counts, whichever started the sync under way.
    if (!link.closed || !this.linkTo.has(remote)) this.linkTo.set(remote, link);
    return this.fetching.run(remote, () => this.syncRound(remote, link));
  }

  /** One round of a device's sync, by the newest link to it. */
  private async syncRound(remote: string, link: PeerLink): Promise<void> {
    const l = this.linkTo.get(remote) ?? link;
    if (l.closed) return;
    if (await this.upToDate(l)) {
      this.retryMs.delete(remote);
      return;
    }
    const asked = Date.now();
    // Not fetched (the network, the device busy): tried again, and anything asked meanwhile still is.
    if (!(await this.node.fetch(remote))) {
      this.retryLater(remote);
      return;
    }
    this.timing(`fetched branches from ${remote} in ${Date.now() - asked} ms`);
    if (l.hello?.workspace !== this.node.ws.id) return; // a fork: fetched, never merged on its own
    if (this.port.closed()) return;
    if (await this.bringIn(l)) this.retryLater(remote);
    else this.retryMs.delete(remote);
  }

  /**
   * Fetch the device data a device has that this one lacks (run outputs), and take it: in a
   * queue of its own (0062), so it never waits on its branches being
   * brought in (a merge, rooms settling). One at a time per device, again if
   * asked meanwhile.
   */
  syncData(link: PeerLink): Promise<void> {
    if (this.port.closed() || !this.port.data() || link.hello?.workspace !== this.node.ws.id) return Promise.resolve();
    const remote = link.remote!;
    // The newest link to it counts, as for its branches (syncNow): a device that reconnected meanwhile says its data
    // on the new one (1000 A16).
    if (!link.closed || !this.linkTo.has(remote)) this.linkTo.set(remote, link);
    return this.fetchingData.run(remote, async () => {
      const l = this.linkTo.get(remote) ?? link;
      const data = this.port.data();
      if (l.closed || !data || !(await data.lacks(l.data))) return;
      const asked = Date.now();
      if (!(await this.node.fetchData(remote))) return;
      this.timing(`fetched device data from ${remote} in ${Date.now() - asked} ms`);
      await data.adopt(remote, l.key);
    });
  }

  /** A step's timing, logged when asked for (KURAA_TIMINGS). */
  private timing(m: string): void {
    if (process.env.KURAA_TIMINGS) this.host.log(`peers timing: ${m}`);
  }

  /** Sync with every connected device now. */
  async syncAll(): Promise<string> {
    const links = [...this.node.links.values()].filter((l) => l.accepted);
    await Promise.all(links.flatMap((l) => [this.syncFrom(l), this.syncData(l)]));
    return links.length ? `Synced with ${links.map((l) => l.remote).join(', ')}` : 'No other device is connected';
  }

  /** The branches a device has, from what was fetched. */
  private async branchesOf(remote: string): Promise<{ branch: string; oid: string }[]> {
    return (await this.host.git.refs(`refs/remotes/${remote}/`))
      .map(({ name, oid }) => ({ branch: name.slice(`refs/remotes/${remote}/`.length), oid }))
      .filter((b) => b.branch !== 'HEAD');
  }

  /**
   * Bring a device's branches in. Of two devices, the one with the lower key
   * makes the merges, and the other only fast-forwards (0077): two devices that
   * merge differently would each make their own merge of the same work, and
   * their histories would part; and devices that each merged the others' merges
   * at once would each make a new one, and could go on so for ever.
   */
  private async bringIn(link: PeerLink): Promise<boolean> {
    const remote = link.remote!;
    const forwardOnly = this.takesMergesOf(link.key);
    const again = () => {
      const l = this.linkTo.get(remote);
      if (l && l.accepted && !l.closed) void this.syncFrom(l);
    };
    const from: From = { key: link.key, name: remote, link, again };
    let retry = false;
    // Each on its own (0071): one that fails (a file in the way, the policy not here yet) holds up none of the others.
    // None on a server of a sealed workspace, withheld them (0757): it carries them sealed.
    const branches = this.node.withholdsBranches(this.node.myKey) ? [] : await this.branchesOf(remote);
    for (const { branch, oid } of branches) {
      try {
        if (await this.bringBranch(branch, oid, { key: link.key, name: link.remote ?? branch, link, again }, forwardOnly)) retry = true;
      } catch (e) {
        this.host.log(`peers: bringing in ${branch} from ${remote} failed: ${(e as Error).message}`);
        retry = true;
      }
    }
    // Its spaces this person may read (0066): node.ts serves only those; taken only if this device's person and the
    // sender's both read the space by the policy here (0071), so no one plants a made-up space in others' folders.
    for (const { name: ref, oid } of await this.host.git.refs(`${PEER_SPACES}${remote}/`)) {
      const m = new RegExp(`^${PEER_SPACES}${remote}/([0-9a-f]{32})/heads/(.+)$`).exec(ref);
      if (!m) continue;
      const [, id, branch] = m as unknown as [string, string, string];
      const key = `${remote}/${ref}`;
      const mineAccess = this.node.spaceAccess(this.node.myKey, id);
      const theirsAccess = this.node.spaceAccess(link.key, id);
      // Its operation not here yet: tried again once it may have come.
      if (mineAccess === 'unknown' || theirsAccess === 'unknown') {
        retry = true;
        continue;
      }
      if (mineAccess === 'no' || theirsAccess === 'no') continue;
      try {
        if (await this.bringSpace(id, branch, oid, from, forwardOnly, key)) retry = true;
      } catch (e) {
        if (!this.spaceFailed(e as Error, from, branch, key, oid)) retry = true;
      }
    }
    return retry;
  }

  /** A space not brought in: said once where its history is refused (NotBrought, not tried again), else each time. */
  private spaceFailed(e: Error, from: From, branch: string, key: string, oid: string): boolean {
    if (e instanceof NotBrought) {
      if (this.notBrought.get(key) !== oid) this.host.log(`peers: ${from.name}'s history of a space ${e.message}`);
      this.notBrought.set(key, oid);
      return true;
    }
    this.host.log(`peers: bringing in a space's ${branch} from ${from.name} failed: ${e.message}`);
    return false;
  }

  /**
   * Whether this device only takes a device's merges, that one making the merges of the two (0077). A server makes the
   * merges (0099: it brings together work made apart, members never online at once), and a member takes its merges;
   * between two others, people or servers, the lower key, as ever. Still one merger for each pair. Between two servers
   * (0112), as between two people: the lower key, else both would merge each other's merges for ever. In a sealed
   * workspace a server merges nothing (0757): it holds no branches, and members merge as people do.
   */
  private takesMergesOf(device: string): boolean {
    const sealed = this.node.sealed;
    const meServer = !sealed && this.node.can(this.node.myKey, 'merge');
    const themServer = !sealed && this.node.can(device, 'merge');
    return meServer === themServer ? device < this.node.myKey : themServer;
  }

  /**
   * Whether work a device has (`oid`) is held already by another device connected here whose merges this one takes
   * (takesMergesOf), as it said or as it was fetched (`tips`): that one merges this device's work with it, and this one
   * takes its merge then, rather than making one of its own (0077). One merger for each pair was not enough: of three
   * devices, the middle one merged the lowest's merges as they came to it from the highest, which took them as they
   * were, and the lowest merged the middle one's merges; each made a merge the other lacked, and went on so for ever.
   */
  private async mergerHolds(device: string, oid: string, tips: (l: PeerLink, remote: string) => Promise<(string | null | undefined)[]>): Promise<string | null> {
    for (const l of this.node.links.values()) {
      if (l.key === device || !l.accepted || l.closed || !l.remote || l.hello?.workspace !== this.node.ws.id || !this.takesMergesOf(l.key)) continue;
      for (const tip of new Set(await tips(l, l.remote))) {
        // A commit said and not fetched yet is not here: not its ancestor, as far as git can tell.
        if (tip && (tip === oid || (await this.host.git.isAncestor(oid, tip)))) return l.remote;
      }
    }
    return null;
  }

  /**
   * Whether work left to the device that merges it (`merger`: the device itself, takesMergesOf, or another that holds
   * it, mergerHolds) has waited for its merge long enough to be merged here all the same (0866), as a room's holder that
   * writes nothing is passed over (0246). A key made to sort first would be every device's merger, and one that never
   * merged would hold everyone's work apart. Its wait is counted from when the work was first left to it, until that
   * work has come in (by the merger's merge, or another way): a merger merging, slowly or while more comes, is waited
   * for; one that merges nothing is passed over. Passed over, it makes at most one merge more than was needed, which
   * the merger, merging again, takes in (0229's merges each way for ever needed both to merge at once, without end).
   */
  private async passOver(key: string, oid: string, mine: string, from: From, merger: string): Promise<boolean> {
    const now = Date.now();
    let w = this.leftToMerger.get(key);
    if (!w || (await this.holds(mine, w.oid))) {
      if (w?.timer) clearTimeout(w.timer);
      w = { since: now, oid };
      this.leftToMerger.set(key, w);
    }
    const left = w.since + this.mergerStallMs - now;
    if (left <= 0) {
      this.host.log(`peers: ${from.name}'s work waited ${Math.round((now - w.since) / 1000)} s for ${merger} to merge it; merged here`);
      this.leftToMerger.delete(key);
      return true;
    }
    if (!w.timer && from.again) {
      const again = from.again;
      const entry = w;
      entry.timer = setTimeout(() => {
        entry.timer = undefined;
        if (!this.port.closed()) again();
      }, left + 50);
      entry.timer.unref();
    }
    return false;
  }

  /** Work no longer left to its merger (0866): come in, or merged here. */
  private notLeft(key: string): void {
    const w = this.leftToMerger.get(key);
    if (w?.timer) clearTimeout(w.timer);
    this.leftToMerger.delete(key);
  }

  private get mergerStallMs(): number {
    return this.host.timings?.mergerStallMs ?? MERGER_STALL_MS;
  }

  /** Whether `mine` holds `theirs` already (nothing to bring in), or the commit is not here. */
  private async holds(mine: string, theirs: string): Promise<boolean> {
    return !!mine && (mine === theirs || (await this.host.git.isAncestor(theirs, mine)));
  }

  /** Bring a device's history of a space in (Host.bringSpace), as a branch is (bringBranch). Whether it waits for the policy. */
  private async bringSpace(id: string, branch: string, oid: string, from: From, forwardOnly: boolean, key: string): Promise<boolean> {
    const own = spaceRef(id, branch);
    const mineNow = async () => (await this.host.git.commitAt(own)) ?? '';
    if (await this.holds(await mineNow(), oid)) return false;
    return this.host.serial(async (turn) => {
      // Closing: brought in no more (the write rules are let go of once syncs have stopped).
      if (this.port.closed()) return false;
      const mine = await mineNow();
      if (await this.holds(mine, oid)) return (this.notLeft(key), false);
      // Merging differently (0071): as for branches, only the other makes the merges.
      // What it said, fetched, or sealed (0073): its sealed packs' refs, by the key it signs with.
      const merger = async (l: PeerLink, remote: string) => {
        const signs = await this.node.identity.signingKeyOf(l.key);
        const sealed = signs ? await this.host.git.commitAt(`${SEALED_SPACES}${signs}/${id}/heads/${branch}`) : null;
        return [l.spaces?.[`${id}/${branch}`], await this.host.git.commitAt(`${PEER_SPACES}${remote}/${id}/heads/${branch}`), sealed];
      };
      const leftTo = mine && !(await this.host.git.isAncestor(mine, oid)) ? (forwardOnly ? from.name : await this.mergerHolds(from.key, oid, merger)) : null;
      if (leftTo && !(await this.passOver(key, oid, mine, from, leftTo))) {
        if (forwardOnly && !this.waiting.has(key) && this.node.mergesDiffer(from.key)) this.host.log(`peers: ${from.name} merges differently from this device (another version of kuraa?); its work in a space comes in once it has merged this device's`);
        this.waiting.add(key);
        return false;
      }
      this.waiting.delete(key);
      this.notLeft(key);
      const waits = await this.lackedBy(mine || null, oid, from.key);
      try {
        if (waits.length) throw new WaitingForPolicy(waits);
        this.bringing = from.key;
        const outcome = await this.host.bringSpace(turn, id, branch, oid).finally(() => void (this.bringing = null));
        this.policyWaiting.done(key);
        this.notBrought.delete(key);
        // A copy waiting for the spaces its person reads (0863): this one come.
        this.node.spaceBrought(id);
        if (outcome.kind !== 'same') {
          this.lastBrought = Date.now();
          this.host.log(`peers: brought in a space's ${branch} from ${from.name}${describeOutcome(outcome)}`);
        }
        // What was kept out by what was here before this came, and counts now (1039): put back.
        await this.restoreCounted(turn, branch, id).catch((e) => this.host.log(`peers: could not look again at what was kept out of a space's ${branch}: ${(e as Error).message}`));
        return false;
      } catch (e) {
        if (!(e instanceof WaitingForPolicy)) throw e;
        this.waitFor(key, 'space', from, e.heads);
        return true;
      }
    });
  }

  /** Spaces from devices' sealed pack logs being brought in (0073 step 3b), by `<signing key>/<space>`; asked again meanwhile. */
  private readonly sealing = new PerDevice<string>({
    stopped: () => this.port.closed(),
    failed: (k, e) => {
      this.host.log(`peers: bringing in a space from sealed packs failed: ${e.message}`);
      const [by, space] = k.split('/');
      this.retrySealedLater(by!, space!);
    },
  });
  /** Those tried again later (the policy their work names not here yet, or who signs with the log's key), backing off. */
  private readonly sealedRetries = new Map<string, NodeJS.Timeout>();
  private readonly sealedRetryMs = new Map<string, number>();
  /** What each device's sealed packs of a space named when housekeeping was last asked for after them, by the same (bringSealed). */
  private readonly sealedTidied = new Map<string, string>();

  /**
   * Bring in a space as a device's sealed packs left it (`refs/kuraa/sealed-spaces/<its signing key>/<space>/…`, 0073
   * step 3b): as its fetched spaces are (bringSpace), judged by the same rules, merged by the same one of the two, whether
   * or not the device is connected here. Taken only if this device's person and the device's both read the space by the
   * policy here, as a fetched space is; the pack logs pass among readers alone already. One device and space at a time.
   */
  bringSealed(by: string, space: string): Promise<void> {
    if (this.port.closed()) return Promise.resolve();
    const k = `${by}/${space}`;
    return this.sealing.run(k, async () => {
      if (await this.bringSealedNow(by, space)) this.retrySealedLater(by, space);
      else this.sealedRetryMs.delete(k);
      // Housekeeping where due, as after a fetch (1088): a device that takes in only sealed work, making no commits of its
      // own, never came to it. Not waited for; and not where nothing came (one tried again waits for a policy).
      const named = JSON.stringify(await this.host.git.refs(`${SEALED_SPACES}${k}/`));
      if (this.port.closed() || this.sealedTidied.get(k) === named) return;
      this.sealedTidied.set(k, named);
      void this.host.git.tidy().catch((e: Error) => this.host.log(`housekeeping failed: ${e.message}`));
    });
  }

  /** Every space sealed packs have left here, brought in: at the start, for packs taken in before. */
  async bringAllSealed(): Promise<void> {
    const seen = new Set<string>();
    for (const { name } of await this.host.git.refs(SEALED_SPACES)) {
      const m = /^([0-9a-f]{64})\/([0-9a-f]{32})\/heads\//.exec(name.slice(SEALED_SPACES.length));
      if (!m || seen.has(`${m[1]}/${m[2]}`)) continue;
      seen.add(`${m[1]}/${m[2]}`);
      void this.bringSealed(m[1]!, m[2]!);
    }
  }

  /** Whether to try again: the device or the policy not known here yet, or bringing a branch failed. */
  private async bringSealedNow(by: string, space: string): Promise<boolean> {
    // The log's device: the one of this workspace that signs with the key its binding names.
    const devices = await this.node.identity.devicesSigningWith(by);
    if (!devices.length) return true;
    const access = devices.map((d) => ({ d, a: this.node.spaceAccess(d, space) }));
    const device = (access.find((x) => x.a === 'read') ?? access.find((x) => x.a === 'unknown') ?? access[0]!).d;
    const mine = this.node.spaceAccess(this.node.myKey, space);
    let theirs = this.node.spaceAccess(device, space);
    let out = false;
    // Its key cut since (revoked, or left behind in a recovery) while its person still reads the space (0830, as the
    // packs were taken: SealedPacks.signerReads): what it wrote while theirs brought in, each commit judged by its cut
    // (cuts.ts), so that a recovery that let go of every device that wrote it finds their work.
    if (theirs === 'no') {
      const once = (await this.node.identity.sealing()).onceOfKey.get(by);
      if (once && (await this.node.identity.policy()).audienceReaders(space).has(once)) [theirs, out] = ['read', true];
    }
    if (mine === 'unknown' || theirs === 'unknown') return true;
    if (mine === 'no' || theirs === 'no') return false;
    const link = [...this.node.links.values()].find((l) => l.key === device && l.accepted && !l.closed && l.hello?.workspace === this.node.ws.id) ?? null;
    const own = device === this.node.myKey;
    const from: From = { key: device, name: own ? 'this device’s own sealed packs' : `${link?.remote ?? `${device.slice(0, 8)}…`}’s sealed packs`, link, again: () => void this.bringSealed(by, space) };
    // Its device out, it merges nothing more: never waited for to merge this one's work (0830).
    // Nor waited for where it is this one: its own work of before a backup of it was put back, read back (0868, item 8).
    const forwardOnly = !out && !own && this.takesMergesOf(device);
    let retry = false;
    const prefix = `${SEALED_SPACES}${by}/${space}/heads/`;
    // The workspace's own history, sealed as a space (0757): its packs brought into the workspace's branches, as a
    // device's fetched branches are.
    const everyone = (await this.node.identity.policy()).everyone === space;
    // Its device's shelves, packed beside them (0757): taken as a fetch's are, checked by who signed them.
    if (everyone && this.port.data()) {
      await this.port.data()!.adopt(from.name, device, `${SEALED_SPACES}${by}/${space}/data/`).catch((e: Error) => this.host.log(`peers: ${from.name}’s device data not taken: ${e.message}`));
    }
    for (const { name, oid } of await this.host.git.refs(prefix)) {
      const branch = name.slice(prefix.length);
      try {
        if (everyone) {
          if (await this.bringBranch(branch, oid, from, forwardOnly)) retry = true;
        } else if (await this.bringSpace(space, branch, oid, from, forwardOnly, `sealed/${name}`)) retry = true;
      } catch (e) {
        if (everyone) {
          this.host.log(`peers: ${from.name}’s work on ${branch} not brought in: ${(e as Error).message}`);
          retry = true;
        } else if (!this.spaceFailed(e as Error, from, branch, `sealed/${name}`, oid)) retry = true;
      }
    }
    return retry;
  }

  /** Try a device's sealed space again later, backing off as a sync is (retryLater). */
  private retrySealedLater(by: string, space: string): void {
    const k = `${by}/${space}`;
    if (this.port.closed() || this.sealedRetries.has(k)) return;
    const ms = Math.min((this.sealedRetryMs.get(k) ?? 1000) * 2, 60_000);
    this.sealedRetryMs.set(k, ms);
    const timer = setTimeout(() => {
      this.sealedRetries.delete(k);
      void this.bringSealed(by, space);
    }, ms);
    timer.unref();
    this.sealedRetries.set(k, timer);
  }

  /**
   * Bring a device's commit into a branch (Host.bringBranch). `forwardOnly`: only
   * if no merge is needed (the other device will make it, and this one take it then).
   * The commit as checked, not its ref again (a fetch may move that meanwhile).
   * Whether it waits for the workspace's policy (tried again). From a link, or from
   * the device's sealed packs of the workspace's own history (0757), its link or none.
   */
  private async bringBranch(branch: string, oid: string, source: From, forwardOnly: boolean): Promise<boolean> {
    const mineNow = async () => (await this.host.git.resolve(`refs/heads/${branch}`)) ?? '';
    // Held already: nothing to do, and nothing waits in the queue for it (0071).
    if (await this.holds(await mineNow(), oid)) return false;
    return this.host.serial(async (turn) => {
      if (this.port.closed()) return false;
      const current = await this.host.branchName();
      const mine = await mineNow();
      const from = source.name;
      if (await this.holds(mine, oid)) return (this.notLeft(`${from}/${branch}`), false);
      // A copy waiting for its history (0846): its first from a device of someone in the workspace, or the sealed packs;
      // never a server's plain copy, unjudged, which a join judges (firstCopyRefused) and a fast-forward would not.
      if (!mine && this.node.isServerDevice(source.key) && !this.node.sealed && (await awaitingHistory(await this.host.git.gitDir(), branch))) return true;
      // Two histories with no commit in common (0846): a copy that began one of its own before the workspace's came.
      if (mine && !(await this.host.git.mergeBase(mine, oid))) {
        const apart = await this.apart(turn, branch, current, mine, oid, source);
        if (apart !== null) return apart;
      }
      // Or held by a device that merges this one's work (mergerHolds): its merge taken, once made; what it said, fetched,
      // or sealed (0757: its packs of the workspace's own history, by the key it signs with).
      const everyone = (await this.node.identity.policy()).everyone;
      const merger = async (l: PeerLink, remote: string) => {
        const signs = await this.node.identity.signingKeyOf(l.key);
        const sealed = signs ? await this.host.git.commitAt(`${SEALED_SPACES}${signs}/${everyone}/heads/${branch}`) : null;
        return [l.heads?.[branch], await this.host.git.commitAt(`refs/remotes/${remote}/${branch}`), sealed];
      };
      const leftTo = mine && !(await this.host.git.isAncestor(mine, oid)) ? (forwardOnly ? from : await this.mergerHolds(source.key, oid, merger)) : null;
      if (leftTo && !(await this.passOver(`${from}/${branch}`, oid, mine, source, leftTo))) {
        if (forwardOnly && !this.waiting.has(`${from}/${branch}`) && this.node.mergesDiffer(source.key)) this.host.log(`peers: ${from} merges differently from this device (another version of kuraa?); its work on ${branch} comes in once it has merged this device's`);
        this.waiting.add(`${from}/${branch}`);
        return false;
      }
      this.waiting.delete(`${from}/${branch}`);
      this.notLeft(`${from}/${branch}`);
      let outcome;
      try {
        // Waiting for the policy is known before the room's edits are committed for it (0071).
        const waits = await this.lackedBy(mine || null, oid, source.key);
        if (waits.length) throw new WaitingForPolicy(waits);
        this.bringing = source.key;
        try {
          // A first history of the branch here (0970): judged before it is taken, as a space's first is.
          const refused = mine ? null : await this.firstHistoryRefused(oid, source);
          if (refused) throw new NotBrought(refused);
          outcome = await this.host.bringBranch(turn, branch, oid);
        } finally {
          this.bringing = null;
        }
      } catch (e) {
        if (e instanceof NotBrought) {
          // Not taken from this device; said once for each tip of it, and judged again when it has another.
          if (this.notBrought.get(`branch/${from}/${branch}`) !== oid) this.host.log(`peers: ${from}'s history of ${branch} ${e.message}: not brought in`);
          this.notBrought.set(`branch/${from}/${branch}`, oid);
          return false;
        }
        if (!(e instanceof WaitingForPolicy)) throw e;
        // The policy travels with the records, which come with every hello: soon (retryLater, retryNow).
        this.waitFor(`${from}/${branch}`, branch, { key: source.key, name: from }, e.heads);
        return true;
      }
      this.policyWaiting.done(`${from}/${branch}`);
      // A copy waiting for its history (0830): some of it come.
      this.node.historyBrought();
      if (branch === current && outcome.kind !== 'same') {
        this.lastBrought = Date.now();
        this.host.log(`peers: brought in ${branch} from ${from}${describeOutcome(outcome)}`);
      }
      // What was kept out by what was here before this came, and counts now (1039): put back.
      await this.restoreCounted(turn, branch).catch((e) => this.host.log(`peers: could not look again at what was kept out of ${branch}: ${(e as Error).message}`));
      return false;
    });
  }

  /**
   * Why a device's history of a branch this device has no commit of is not to be taken, or null (0970). It was taken
   * unjudged, from any member's device: a person who may change little could so hand a device that joined, or that waited
   * for its history (0846), files they may not change, which its next edit there would take up as its own. Judged now as
   * a space's first history is (space-moves.ts), with what no one known signed as the sending device's person's:
   * against what this device holds of the workspace's (its checked-out branch), where it holds some; else from the tip
   * of the link it joined by, signed by the link's maker, who vouched for all before it (a join judges a server's copy
   * so: join.ts, firstCopyRefused), and a history that does not hold that tip is not taken from this device; else, where
   * it joined by no link that says one (a copy of its own person's, 0376, or a link from before links said their tip),
   * from a device of its own person taken as its own (as a backup's is: integrate.ts, bringInFrom), and from anyone
   * else's judged whole. A refused change counts where the tip still has the file as the change left it.
   *
   * A device whose key is out (left behind by its person's recovery, or revoked) is no one's now, but what it sends comes
   * from what it wrote while it was its person's (0830, step 5: a carrier's copy of its packs): what no one known signed
   * there is judged as the key's own, its person's only among the commits its cut keeps (gate.ts, fromKey), so nothing
   * written after the key went out counts, signed or not. Else a
   * recovery on a computer with nothing of yours refused the whole history its lost devices wrote, whose first commits
   * no one signs (*Initialise workspace*, a folder's history from before Kuraa).
   */
  private async firstHistoryRefused(oid: string, source: From): Promise<string | null> {
    const git = this.host.git;
    const held = await git.head();
    const tip = held ? null : await this.joinedTip();
    if (tip && oid !== tip && !(await git.isAncestor(tip, oid))) return 'does not hold what the link this device joined by had';
    const base = held ?? tip;
    const id = this.node.identity;
    const them = await id.whoIs(source.key);
    if (!base) {
      const me = await id.whoIs(this.node.myKey);
      if (me && me === them) return null;
    }
    // No one's now: its signing key, if out, judges what no one signed there, under its cut (gate.ts, fromKey).
    const signs = them ? null : await id.signingKeyOf(source.key);
    const g = await this.gate(base, oid, null, false, signs ?? undefined);
    if (g.waitFor.length) throw new WaitingForPolicy(g.waitFor);
    for (const r of g.refused) {
      if ((await git.objectAt(oid, r.path)) === (await git.objectAt(r.commit, r.path))) return `holds a change no one who may made (${r.path})`;
    }
    return null;
  }

  /**
   * Work from a device whose history shares no commit with this one's (0846). Which is the workspace's is told by the
   * tip of the link this device joined by, which the link's maker signed; where it joined by none (the founder's device,
   * or one copied from another of its person's), by the links it made: each made from its own history, which no device
   * let in by one began apart from. Where this device's is the workspace's, the other's is not brought in (said once):
   * that device carries its work onto this history as it takes it. Where the other's holds the tip, and the other is a
   * device of someone in the workspace, this device's own work is carried onto it (carryOnto), whichever of the two
   * merges. Not told (no link either way, or one with no tip, or neither history holding it): null, and the two merged
   * as any two histories are. Whether to try again.
   */
  private async apart(turn: Turn, branch: string, current: string | null, mine: string, oid: string, source: From): Promise<boolean | null> {
    const said = `${source.name}/${branch}/${oid}`;
    if (await this.workspaces(mine)) {
      if (!this.apartSaid.has(said)) this.host.log(`peers: ${source.name}'s history of ${branch} has none of this workspace's: not brought in. It began a history of its own before the workspace's came to it, and carries its work onto the workspace's once it has it`);
      this.apartSaid.add(said);
      return false;
    }
    if (!this.host.carryOnto || branch !== current || this.node.isServerDevice(source.key) || !(await this.holdsTip(oid))) return null;
    const { carried, beside } = await this.host.carryOnto(turn, oid);
    this.node.historyBrought();
    this.lastBrought = Date.now();
    const n = carried.length + beside.length;
    this.host.log(`peers: the workspace's history came from ${source.name}, and what was written here before it came carried onto it (${n} file${n === 1 ? '' : 's'}${beside.length ? `, ${beside.length} kept beside the workspace's of the same name` : ''})`);
    return false;
  }

  /** Whether a history holds the commit the link this device joined by was made at (joinedTip), where it joined by one that says it. */
  private async holdsTip(c: string): Promise<boolean> {
    const tip = await this.joinedTip();
    return !!tip && (c === tip || (await this.host.git.isAncestor(tip, c)));
  }

  /** Whether this device's history, at `mine`, is the workspace's (apart): it holds its link's tip, or it let others in and joined by none. */
  private async workspaces(mine: string): Promise<boolean> {
    return (await this.joinedTip()) ? this.holdsTip(mine) : !this.joinedByLink && (await this.node.identity.links()).length > 0;
  }

  /**
   * The devices not in step with this one (0962), by their keys: their history of the branch, as it last came from them,
   * has no commit in common with this one's, the workspace's. Read from the refs it came to, as fetched and as their
   * sealed packs have it, so that one not heard of since a restart is said too (1154).
   */
  async apartFrom(): Promise<string[]> {
    const branch = await this.host.branchName();
    const git = this.host.git;
    const mine = branch ? await git.resolve(`refs/heads/${branch}`) : null;
    if (!branch || !mine || !(await this.workspaces(mine))) return [];
    const id = this.node.identity;
    const everyone = (await id.policy()).everyone;
    const keys: string[] = [];
    for (const d of await id.remotes()) {
      const signs = await id.signingKeyOf(d.key);
      for (const ref of [`refs/remotes/${d.name}/${branch}`, ...(signs ? [`${SEALED_SPACES}${signs}/${everyone}/heads/${branch}`] : [])]) {
        const theirs = await git.commitAt(ref);
        // (Not told, its history not whole here: not said.)
        if (!theirs || (await git.mergeBase(mine, theirs).catch(() => mine))) continue;
        keys.push(d.key);
        break;
      }
    }
    return keys;
  }

  /** The tip of the link this device joined by (0846), which the link's maker signed; null where it joined by none, or it has none. */
  private async joinedTip(): Promise<string | null> {
    if (this.joinedTipRead === undefined) {
      const code = await this.node.identity.joinedLink().catch(() => null);
      this.joinedByLink = !!code;
      try {
        this.joinedTipRead = (code ? decodeLink(code).tip : undefined) ?? null;
      } catch {
        this.joinedTipRead = null;
      }
    }
    return this.joinedTipRead;
  }

  /** A link closed: no longer the latest to its device, whose sync is not tried again by it. */
  gone(link: PeerLink): void {
    const remote = link.remote;
    if (remote && this.linkTo.get(remote) === link) {
      this.linkTo.delete(remote);
      clearTimeout(this.retries.get(remote));
      this.retries.delete(remote);
    }
  }

  /**
   * Operations its commits name that it does not hold: not waited for (knownFrom). Not a server's word (0121): it could
   * so have work judged by less of the policy than there is, its makers' joins left out.
   */
  noteUnheld(link: PeerLink, ids: string[]): void {
    if (this.node.can(link.key, 'relay')) return;
    const had = this.unheld.get(link.key) ?? new Set<string>();
    for (const id of ids) had.add(id);
    this.unheld.set(link.key, had);
    this.retryNow();
  }

  /** Stop: nothing waits to be tried again. */
  stop(): void {
    for (const t of this.catchingUp.values()) clearTimeout(t);
    for (const t of this.retries.values()) clearTimeout(t);
    this.retries.clear();
    for (const t of this.sealedRetries.values()) clearTimeout(t);
    this.sealedRetries.clear();
    for (const w of this.leftToMerger.values()) if (w.timer) clearTimeout(w.timer);
    this.leftToMerger.clear();
  }

  /**
   * Whether other devices' work is still coming in (1156): being fetched or brought in, waiting to be tried again, or
   * left to the device that merges it. A file a text names and this device lacks may be in it.
   */
  get arriving(): boolean {
    return this.fetching.all().length > 0 || this.sealing.all().length > 0 || this.retries.size > 0 || this.sealedRetries.size > 0 || this.leftToMerger.size > 0;
  }

  /** The fetches under way, of branches and of device data. */
  underWay(): Promise<void>[] {
    return [...this.fetching.all(), ...this.fetchingData.all(), ...this.sealing.all()];
  }
}
