// Who is in, passed on between devices (0071, 0072, 0099, 0136, 0225): each device says in its hello which records it
// holds, as one hash; a device holding others asks for what it lacks (want), or for the policy operations commits
// name (ops), and is sent them; records taken here are judged (records.ts) and passed on to the others with a new
// hello once the members changed. A link's asks are answered a few at once, then put together. Part of a workspace's
// node (node.ts), which it reaches through GossipContext.
import { hashing } from '../base/crypto.js';
import type { Ref, Repository } from '../repository.js';
import { SPACES } from '../base/spaceRefs.js';
import type { Identity } from './identity.js';
import { refsSeqNow, type ControlMessage, type PeerLink } from './link.js';
import { recordKey, shortKey, type MemberRecord } from './records.js';
import { isHexKey } from './shapes.js';

/** Which records a device holds, as one hash: the same records, the same hash, in any order (by what each says, recordKey: 0071). */
/** Records that say whose a device is and where to seal to it, or carry a person's own key (1041). */
const WHOSE = new Set<MemberRecord['kind']>(['vouch', 'xwing', 'backup-xwing', 'key-event', 'revoke-key', 'person-key', 'person-key-for']);

export function digestOf(records: MemberRecord[]): string {
  return hashing('sha256').update([...new Set(records.map(recordKey))].sort().join('\n')).digest('hex');
}

/** The most records taken from one message, and the most said to be held in a want (0071): a member cannot make every device do unbounded work. */
export const MAX_RECORDS = 5000;
export const MAX_HAVE = 100_000;

/**
 * How records are sent (0615): in messages of at most `most` records and about `bytes` bytes each, well under what a
 * connection carries (link.ts, MAX_FRAME). A welcome's own records (node.ts, welcome) are as many as fit in `welcome`
 * bytes, with no count: a device of a release before 0615 takes them whole, and needs them to tell whether the device
 * welcoming it is in; the rest follow it in parts.
 */
export interface RecordParts {
  most: number;
  bytes: number;
  welcome: number;
}

export const RECORD_PARTS: RecordParts = { most: MAX_RECORDS, bytes: 8 * 1024 * 1024, welcome: 12 * 1024 * 1024 };

/**
 * Records in parts (RecordParts), in the order given (a record's signer before it, as they were taken): each part at
 * most `most` records and `bytes` bytes as JSON, the first `first` bytes and `firstMost` records. One record larger
 * than a part is a part of its own. Always one part at least.
 */
export function inParts<T>(records: T[], o: { most: number; bytes: number; first?: number; firstMost?: number }): T[][] {
  const parts: T[][] = [];
  let part: T[] = [];
  let size = 0;
  let most = o.firstMost ?? o.most;
  let room = o.first ?? o.bytes;
  for (const r of records) {
    const n = Buffer.byteLength(JSON.stringify(r)) + 1;
    if (part.length && (part.length >= most || size + n > room)) {
      parts.push(part);
      part = [];
      size = 0;
      most = o.most;
      room = o.bytes;
    }
    part.push(r);
    size += n;
  }
  parts.push(part);
  return parts;
}

/**
 * Asking for records (want), or for policy operations (ops), has this device read every record it holds and send
 * what is asked; a hello saying other records than it holds has it ask in turn, listing all it holds (gossip). A
 * device asks a few times as it connects and after a change to the members; one asking again and again (a want
 * saying it holds nothing, answered with every record each time) would have this one do it without end (0225). So a
 * link's are answered at once ASKS_AT_ONCE at a time, then one each ASK_MS, what it asks meanwhile put together and
 * answered then: nothing asked is left unanswered, only answered once for many.
 */
const ASKS_AT_ONCE = 8;
const ASK_MS = 1000;
/** The most policy operations a link's asks put together wait for (each ops message asks for 100 at the most). */
const MAX_OPS_WAITING = 1000;


/** What a link asks (asked): records it lacks, saying which it has (want); operations (ops); this device's asking in turn (gossip). */
interface Ask {
  want?: { have: unknown[]; reply: boolean };
  ops?: string[];
  gossip?: boolean;
}

/** What a link asked lately: how many more may be answered at once (one more each ASK_MS), since when, and what waits. */
interface Asks {
  tokens: number;
  at: number;
  timer: NodeJS.Timeout | null;
  waiting: Ask & { ops: string[] };
}

/** What gossip reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface GossipContext {
  closing(): boolean;
  /** Leaving the workspace by its person's own word (node.ts, leaving): closed by whoever had it leave, not as it finds itself out (changed). */
  leaving(): boolean;
  myKey(): string;
  /** The node's workspace's id. */
  workspace(): string;
  links(): Map<string, PeerLink>;
  readonly identity: Identity;
  git(): Repository;
  /** Where its components' data is: none where it keeps none (NodeOptions.data). */
  dataRefs(): Promise<Record<string, string>>;
  log(m: string): void;
  logUnlessClosing(e: Error): void;
  /** Out of the workspace since it was let in (node.ts, isOut). */
  isOut(key: string): boolean;
  /** Joining, and whether this device is in with its own join yet (node.ts, welcomed). */
  joining(): boolean;
  joinedIn(): boolean;
  /** This device reads itself as out: it listens a while before it closes (nodeMembership.ts, listenOut). */
  listenOut(): void;
  dial(key: string): void;
  letGo(link: PeerLink): void;
  secretChanged(): Promise<void>;
  /** Say the cutoffs of spaces removals left to their readers that this device holds (0959: node.ts, sayCutoffs). */
  sayCutoffs(): Promise<void>;
  /** An identity's events taken (0454): this device's person's log may go on from its own (a move, a recovery). */
  keyEvents(): Promise<void>;
  /** A key revoked as lost or stolen (0454), as the record says: said in each workspace, its links closed (members.ts, lostHere). */
  lost(r: MemberRecord): void;
  /** Records taken: who reads a space may have changed (0073: space keys and sealed pack logs said again). */
  readersChanged(): void;
  /** Records of whose the devices are, or of a person's own key, were taken: that key taken here, or passed on (1041: node.ts, passKeyOn). */
  whoseChanged(): void;
  refresh(): Promise<void>;
  retopic(): Promise<void>;
  heads(): Promise<Record<string, string>>;
  helloFor(link: PeerLink, same: { heads: Record<string, string>; spaces: Ref[]; data: Record<string, string>; digest: string; refsSeq: number }): Promise<ControlMessage>;
  /** The members changed (NodeEvents.members). */
  members(): void;
  /** A device said it holds the records this one holds (0670: nodeMembership.ts, confirmHeld), or holds none that this one lacks. */
  sameRecords(link: PeerLink): Promise<void>;
}

export class Gossip {
  constructor(private readonly ctx: GossipContext) {}

  /** How records are sent (RECORD_PARTS); smaller in tests. */
  parts: RecordParts = RECORD_PARTS;

  /** Records sent to a device, in parts (0615), none if there are none; `unheld` (answerOps) with the last. */
  sendRecords(link: PeerLink, records: unknown[], unheld?: string[]): void {
    if (!records.length && !unheld) return;
    const parts = inParts(records, this.parts);
    parts.forEach((p, i) => link.send({ type: 'records', records: p, ...(unheld && i === parts.length - 1 ? { unheld } : {}) }));
  }

  /**
   * Whether the devices of the workspace connected now hold `made`, records this device made just before it leaves
   * (Host.fork, goOnIn: a claim's notice, its leaving), waited on until each does, its link closes, or `ms` passes.
   * Each is sent them again and asked for them back, by a want saying this device holds all it holds but them: a
   * device sends what it holds that the want leaves out (answerWant), and asks nothing in turn (`reply`), so it sends
   * them back once it holds them, and not before (its messages taken one at a time, in order: those sent it first). A
   * device on an older version answers alike. The keys of those that hold them, and of those that did not show it.
   */
  async reached(made: MemberRecord[], ms: number): Promise<{ reached: string[]; not: string[] }> {
    const ws = this.ctx.workspace();
    const links = [...this.ctx.links().values()].filter((l) => l.accepted && !l.closed && l.hello?.workspace === ws);
    if (!made.length || !links.length) return { reached: [], not: [] };
    const wanted = new Set(made.map(shortKey));
    const have = [...new Set((await this.ctx.identity.records()).map(shortKey))].filter((k) => !wanted.has(k));
    const left = new Map(links.map((l) => [l, new Set(wanted)]));
    const offs = links.map((link) => link.onMessage((m) => {
      if (m.type !== 'records') return;
      const still = left.get(link)!;
      // Checked as any record is where it is taken (records.ts); here only which it is, a record not one of these ignored.
      for (const r of m.records) {
        try {
          still.delete(shortKey(r as MemberRecord));
        } catch {
          // Not a record of a shape a key is made of: not one of these.
        }
      }
    }));
    for (const link of links) {
      this.sendRecords(link, made);
      link.send({ type: 'want', have, reply: true });
    }
    const until = Date.now() + ms;
    const open = () => links.filter((l) => left.get(l)!.size && !l.closed);
    try {
      while (open().length && Date.now() < until && !this.ctx.closing()) await new Promise((r) => setTimeout(r, 50));
    } finally {
      for (const off of offs) off();
    }
    return { reached: links.filter((l) => !left.get(l)!.size).map((l) => l.key), not: links.filter((l) => left.get(l)!.size).map((l) => l.key) };
  }

  /** Records already passed on: those this device held as it started (node.ts, start). */
  told(records: MemberRecord[]): void {
    for (const r of records) this.toldSigs.add(r.sig);
  }

  /** Records this device has passed on to the devices connected (membersChanged); a device connecting later asks (want). */
  private readonly toldSigs = new Set<string>();

  /** What each link has asked lately (want, ops, gossip), and what waits to be answered (asked). */
  private readonly asks = new WeakMap<PeerLink, Asks>();

  /**
   * A link asked for records (want) or operations (ops), or said other records than this device holds (gossip):
   * answered at once if it has asked little lately, or else put together with what it asks meanwhile, and answered
   * once it may (ASKS_AT_ONCE, ASK_MS), in turn with its messages.
   */
  asked(link: PeerLink, ask: Ask): Promise<void> {
    const now = Date.now();
    let a = this.asks.get(link);
    if (!a) this.asks.set(link, (a = { tokens: ASKS_AT_ONCE, at: now, timer: null, waiting: { ops: [] } }));
    a.tokens = Math.min(ASKS_AT_ONCE, a.tokens + (now - a.at) / ASK_MS);
    a.at = now;
    if (!a.timer && a.tokens >= 1) {
      a.tokens--;
      return this.answer(link, ask);
    }
    const w = a.waiting;
    // The latest list of what it holds; asked to ask in turn unless every want put together was itself an answer.
    if (ask.want) w.want = { have: ask.want.have, reply: (w.want?.reply ?? true) && ask.want.reply };
    if (ask.ops) w.ops = [...new Set([...w.ops, ...ask.ops])].slice(0, MAX_OPS_WAITING);
    if (ask.gossip) w.gossip = true;
    if (!a.timer) {
      const asks = a;
      asks.timer = setTimeout(() => {
        asks.timer = null;
        const waiting = asks.waiting;
        asks.waiting = { ops: [] };
        if (this.ctx.closing() || link.closed) return;
        link.queue(() => {
          const at = Date.now();
          asks.tokens = Math.max(0, Math.min(ASKS_AT_ONCE, asks.tokens + (at - asks.at) / ASK_MS) - 1);
          asks.at = at;
          return this.answer(link, waiting);
        }, (e) => this.ctx.logUnlessClosing(e));
      }, Math.ceil((1 - a.tokens) * ASK_MS));
      asks.timer.unref();
    }
    return Promise.resolve();
  }

  /** What a link asked, answered (asked). */
  private async answer(link: PeerLink, ask: Ask): Promise<void> {
    // Out of the workspace: only its asking for records answered (message), so it learns it is out.
    const out = this.ctx.isOut(link.key);
    if (ask.gossip && !out && link.hello) await this.gossip(link, link.hello);
    if (ask.want) await this.answerWant(link, ask.want.have, ask.want.reply);
    if (ask.ops?.length && !out) await this.answerOps(link, ask.ops);
  }

  /**
   * A member said which records it holds (as a hash): if they are not the ones
   * this device holds, ask for what this one lacks, saying what it has (want).
   */
  private async gossip(link: PeerLink, h: Extract<ControlMessage, { type: 'hello' }>): Promise<void> {
    const mine = await this.ctx.identity.records();
    if (typeof h.digest !== 'string') return;
    if (h.digest !== digestOf(mine)) link.send({ type: 'want', have: [...new Set(mine.map(shortKey))] });
    else await this.ctx.sameRecords(link);
  }

  /**
   * A member asked for the records it lacks: send them. If it has some this one
   * lacks, ask for those in turn, once (`reply`: this want answers one of this
   * device's, and is not answered with another, 0071). Records one end takes
   * and the other never does (a signer one of them does not know yet) are then
   * asked for again at the next hello, not back and forth for ever.
   */
  private async answerWant(link: PeerLink, have: unknown[], reply: boolean): Promise<void> {
    const theirs = new Set(have.filter((x): x is string => typeof x === 'string'));
    const mine = await this.ctx.identity.records();
    const lacking = mine.filter((r) => !theirs.has(shortKey(r)));
    this.sendRecords(link, lacking);
    if (reply) return;
    const known = new Set(mine.map(shortKey));
    if ([...theirs].some((x) => !known.has(x))) link.send({ type: 'want', have: [...known], reply: true });
    // All it holds is here already: compared, as much as where it holds the same (nodeMembership.ts, compared).
    else await this.ctx.sameRecords(link);
  }

  /**
   * A device asked for policy operations that commits this one sent name
   * (gate.ts): those held are sent, and the rest said not to be held here, so
   * it does not wait for them for ever (peers.ts, knownFrom).
   */
  private async answerOps(link: PeerLink, ids: unknown[]): Promise<void> {
    const asked = new Set(ids.filter((x): x is string => isHexKey(x)));
    if (!asked.size) return;
    const all = (await this.ctx.identity.records()).filter((r) => r.kind === 'policy');
    const byId = new Map(all.map((r) => [r.subject, r]));
    const held = all.filter((r) => asked.has(r.subject));
    const unheld = [...asked].filter((id) => !byId.has(id));
    // With their pasts (0121): the device asking counts an operation as held only with all it descends from.
    const sent = new Map(held.map((r) => [r.subject, r]));
    for (let todo = held.flatMap((r) => r.parents ?? []); todo.length && sent.size < 2000;) {
      const id = todo.pop()!;
      if (sent.has(id)) continue;
      const r = byId.get(id);
      if (!r) continue;
      sent.set(id, r);
      todo.push(...(r.parents ?? []));
    }
    this.sendRecords(link, [...sent.values()], unheld);
  }

  /** Signed records (records.ts): each taken if its signer may make it, whoever passed it on. */
  async takeRecords(link: PeerLink, records: unknown[]): Promise<void> {
    const before = new Set((await this.ctx.identity.members()).map((m) => m.key));
    const stood = this.ctx.identity.tooLarge;
    const taken = await this.ctx.identity.takeRecords(records);
    // Said once (0136): the records offered were not kept.
    if (this.ctx.identity.tooLarge && !stood) this.ctx.log(`peers: ${this.ctx.identity.tooLarge}`);
    if (!taken.length) return;
    await this.changed(before, taken, link);
  }

  /**
   * Who is in may have changed: records taken (`taken`, from `link`). `before`: the devices in before. Those now in are met, those now out told and let go of.
   */
  async changed(before: Set<string>, taken: MemberRecord[], link?: PeerLink): Promise<void> {
    // Out (0072): dropped, its key revoked, or its person taken out.
    const removed = new Set(await this.ctx.identity.removed());
    // Joining: the records first say what was (a server taken out, someone invited back), before its own join is
    // made; whether it is out is said once it is (welcomed).
    if (removed.has(this.ctx.myKey()) && this.ctx.joining() && !this.ctx.joinedIn()) return;
    // Out by its person's own leaving: closed once those connected hold what it said (Peers.reachedSince), not now.
    if (removed.has(this.ctx.myKey()) && this.ctx.leaving()) return;
    if (removed.has(this.ctx.myKey())) {
      // The others told first what this device made or took that they lack (its own key dropped here, 0138: found
      // out by a record taken before the change itself had gone out).
      await this.membersChanged(link).catch(() => undefined);
      // Not closed at once (1039, 3): it listens a while, in case the others refuse the removal it holds.
      this.ctx.listenOut();
      return;
    }
    for (const m of await this.ctx.identity.members()) {
      if (before.has(m.key)) continue;
      this.ctx.log(`peers: ${m.name} (${m.key.slice(0, 8)}…) is in the workspace`);
      this.ctx.dial(m.key);
    }
    for (const k of before) {
      if (!removed.has(k)) continue;
      // Told first, as the device that removed it does (Peers.removeDevice): one reached only through this
      // device would otherwise never hear it is out. Then let go of.
      const l = this.ctx.links().get(k);
      if (l?.accepted) this.sendRecords(l, taken);
      if (l) this.ctx.letGo(l);
      this.ctx.log(`peers: ${k.slice(0, 8)}… is out of the workspace`);
    }
    for (const r of taken) {
      const who = (await this.ctx.identity.members()).find((m) => m.key === r.by)?.name ?? (r.by === this.ctx.myKey() ? 'this device' : `${r.by.slice(0, 8)}…`);
      if (r.kind === 'revoke-link') this.ctx.log(`peers: ${who} ${r.name === 'used' ? 'let someone in by' : 'revoked'} invite link ${r.subject}`);
      else if (r.kind === 'link') this.ctx.log(`peers: ${who} made invite link ${r.subject}`);
    }
    // A removal, which carries the secret (0916), or a checkpoint, which orders them: the one that counts may have changed.
    if (taken.some((r) => r.kind === 'policy' || r.kind === 'revoke-key' || r.kind === 'checkpoint')) await this.ctx.secretChanged();
    for (const r of taken) if (r.kind === 'revoke-key' && r.lost) this.ctx.lost(r);
    if (taken.some((r) => r.kind === 'key-event')) await this.ctx.keyEvents().catch((e: Error) => this.ctx.log(`peers: your identity’s log: ${e.message}`));
    this.ctx.readersChanged();
    if (taken.some((r) => WHOSE.has(r.kind))) this.ctx.whoseChanged();
    await this.membersChanged(link);
  }

  /**
   * The members changed: tell the other devices (not `except`, which told this
   * one): the records taken or made here since this device last told them, and
   * a new hello (which says which records this device holds, so a device still
   * missing one asks for it).
   */
  async membersChanged(except?: PeerLink): Promise<void> {
    // One run at a time, and one waiting at most: a call while one waits joins it (0099: each member's acknowledgement
    // of a change comes on its own, and each would have every device told again, M times M hellos). The run waited
    // for begins after the call, so it holds what the caller changed.
    if (this.changeWaiting) {
      if (this.changeWaitingExcept !== except) this.changeWaitingExcept = undefined;
      return this.changeWaiting;
    }
    this.changeWaitingExcept = except;
    const run = this.changeRunning.catch(() => undefined).then(() => {
      this.changeWaiting = null;
      const now = this.changeNow(this.changeWaitingExcept);
      this.changeRunning = now;
      return now;
    });
    this.changeWaiting = run;
    return run;
  }

  private changeWaiting: Promise<void> | null = null;
  private changeWaitingExcept: PeerLink | undefined;
  private changeRunning: Promise<void> = Promise.resolve();

  private async changeNow(except?: PeerLink): Promise<void> {
    await this.ctx.refresh();
    // How much of the policy this device holds, if that changed (0072): its person confirms the removals in it.
    await this.ctx.identity.acknowledge().catch((e: Error) => this.ctx.log(`peers: could not acknowledge the policy: ${e.message}`));
    // A removal that left a space this device holds to its readers (0959): its cutoff said, with what it holds of it.
    await this.ctx.sayCutoffs().catch((e: Error) => this.ctx.log(`peers: could not say what still counts in a space of someone removed: ${e.message}`));
    // The secret that counts may be another's now, its maker out (0136).
    await this.ctx.secretChanged();
    // Links made, revoked or used: announced, or no longer.
    await this.ctx.retopic();
    const all = await this.ctx.identity.records();
    const fresh = all.filter((r) => !this.toldSigs.has(r.sig));
    for (const r of fresh) this.toldSigs.add(r.sig);
    const removed = new Set(await this.ctx.identity.removed());
    // What every device's hello says alike, read once.
    const same = {
      // Its number taken before they are read (1000 A6): a `refs` sent while the hellos below go is newer.
      refsSeq: refsSeqNow(),
      heads: await this.ctx.heads(),
      spaces: await this.ctx.git().refs(SPACES),
      data: await this.ctx.dataRefs(),
      digest: digestOf(all),
    };
    // Those made here, which no link brought: sent to `except` too. Made while a pass of what a link brought was under
    // way, a record went to the others in that pass, not to that link, and in no pass after (toldSigs): a claim's notice
    // reached the device whose records were being passed on only through a third, if one was connected (0869).
    const mine = fresh.filter((r) => r.by === this.ctx.myKey());
    for (const l of this.ctx.links().values()) {
      if (!l.accepted) continue;
      // Not sent back the records it brought; but told, by a new hello, which this device holds now: else it would know
      // only the digest of before, and never see that both hold the same (0670: a device held back there would stay
      // held, node.ts confirmHeld). Holding the same, it asks nothing more; lacking some, it asks for them (want).
      if (l.hello?.workspace === this.ctx.workspace()) this.sendRecords(l, l === except ? mine : fresh);
      l.send(await this.ctx.helloFor(l, same));
    }
    // A device out now, taken out here (Peers.removePerson, setRole, a redo) or by records taken: told first, above,
    // then let go of. Else its link, let in before, stayed open, and it went on fetching and hearing rooms (0072).
    for (const l of this.ctx.links().values()) if (l.accepted && removed.has(l.key)) this.ctx.letGo(l);
    this.ctx.members();
  }
}
