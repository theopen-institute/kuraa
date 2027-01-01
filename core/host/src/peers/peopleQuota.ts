// Records of who people are, each maker's share (0793; 0473 M2, 0136): which of those a device holds it keeps. Pure: a
// function of the records alone (and of who is in the workspace, where those of people not in it are many), never of
// the order they came in, so every device holding the same records keeps the same of them.
//
// Anyone may make these (records.ts, selfProven), before anything shows its maker to be in: one cap for the whole
// workspace let one member, or a stolen device, fill it, and then nobody's vouch, new device or key event (a
// recovery's rotation) was taken anywhere. So each maker has a share of its own, sized far past what a person makes:
//
// - an identity: its key events (KEY_EVENTS_MOST), and what its keys say of signing keys and X-Wing keys (vouch, xwing:
//   PERSON_MOST), only its keys can sign, with what a backup key says of its X-Wing half (backup-xwing, 0806: anyone can
//   make a backup key, so the one its log names now ranks first, the rest last);
// - a signing key: the devices that say they sign with it (signs) and what it said of where the workspace went on
//   (continues, founded, joined): KEY_MOST, only it can sign (no identity is needed to make one).
//
// Past a share, those ranked last are not kept. Within an identity, its inception first; then its rotations and the
// events each goes on from, then those that go on from a rotation (since 0801), then its other moves (a thief
// holding the identity's key can make moves, never a rotation: 0454), each by its place in the log; what
// its keys said, those of the key its latest rotation revealed first, then the inception's, then those of keys a move
// gave it in the order of the log: so what a thief floods under the key they hold never outranks a recovery's word.
// Anyone can sign a rotation of anyone's identity by a key of their own, which recovers nothing: one the event it goes on
// from shows to be made up ranks last (1011, 1); one whose event before is not here may be true, come first, and is kept
// ahead of moves, but no more of those than half the share.
// Revocations (revoke-key) are not counted at all: every one is taken (judge says by whom).
//
// Checkpoints (0903) too, each signing key's (a device's, for one from before naming none) apart (CHECKPOINTS_MOST, 0974):
// only a device of someone who could own the workspace writes one that is taken (records.ts, judge), and far fewer than
// this, as each places at least one record of the order; past it, those of the chain this device reads kept first.
//
// The people in the workspace are as many as its policy lets in; a maker that is not
// one of them (an identity made by anyone, a signing key no one in vouched for) is one of as many as anyone can make. Those
// together, past OUTSIDERS_MOST, are kept only as far as they rank first: a flood of made-up makers can hold up someone
// joining (whose vouch comes before the policy has them in), never anyone in the workspace.
import { eventHash, nextDigest, resolveAll, vouchCounts, type IdentityState, type KeyEvent, type Move, type Rotation } from './kel.js';
import { aboutOf, type MemberRecord, type RecordKind } from './records.js';
import { saidKey } from './recordIndex.js';
import { backupNamed } from './backupKey.js';
import { personKeyPlace } from './personKey.js';

/** The records a maker's share counts (revoke-key never: 0793): of who people are, and checkpoints (0974). */
export const PEOPLE_KINDS = new Set<RecordKind>(['key-event', 'vouch', 'signs', 'continues', 'founded', 'joined', 'fork', 'handed', 'xwing', 'backup-xwing', 'person-key', 'checkpoint']);

/**
 * Checkpoints said with one signing key (0974): far more than a chain places, as each places at least one of the order's
 * records, and a device says each once.
 */
export const CHECKPOINTS_MOST = 100_000;

/** How much of each a device keeps (0793): each far more than people make. */
export interface PeopleMost {
  /** Key events of one identity: a person makes one at first, one at each recovery, one each time the identity moves. */
  keyEvents: number;
  /** What one identity's keys said of keys (vouch, xwing): a person has a few devices, each a vouch and an X-Wing key for each of the identity's keys. */
  person: number;
  /** Records made under one signing key (signs, continues, founded, joined), or forks told of by one device: the copies of a workspace on one computer sign with its key, each saying so once. */
  key: number;
  /** Records of makers not in the workspace, together: those of people coming in, and of people only passing through. */
  outsiders: number;
  /** Checkpoints of one signing key (CHECKPOINTS_MOST where not said). */
  checkpoints?: number;
}

export const PEOPLE_MOST: PeopleMost = { keyEvents: 1_000, person: 2_000, key: 32, outsiders: 50_000 };

/** Whose share a record counts in: an identity's (`i:`), a signing key's (`k:`), or a device's (`d:`). */
export function makerOf(r: MemberRecord): string | null {
  if (r.kind === 'key-event' || r.kind === 'vouch' || r.kind === 'xwing' || r.kind === 'person-key') return `i:${r.kind === 'key-event' ? r.subject : r.person}`;
  // A backup key's word for its X-Wing half (0806): in its identity's share, as what its keys say is.
  if (r.kind === 'backup-xwing') return `i:${r.subject}`;
  if (r.kind === 'signs') return `k:${r.subject}`;
  if (r.kind === 'continues' || r.kind === 'founded' || r.kind === 'joined') return `k:${r.signer}`;
  // The forks a device told of (1070), and those handed back (1152): in a share of the device's own, so they push out nothing said of people.
  if (r.kind === 'fork' || r.kind === 'handed') return `d:${r.by}`;
  return null;
}

const pad = (n: number) => String(Math.max(0, Math.min(n, 1e12))).padStart(13, '0');

/** Where an event ranks among others of its identity: by kind, then place. */
function eventRank(e: KeyEvent): string {
  const cls = e.t === 'icp' ? 0 : e.t === 'rot' ? 1 : 2;
  return `${cls}${pad(e.t === 'icp' ? 0 : e.seq)}${eventHash(e)}`;
}

/**
 * What is known of an event from those held (1011, 1). `real`: it goes on, event by event, from the identity's
 * inception, each made by a key the one before it names, so only whoever holds the identity's key or its recovery key
 * made it. `madeUp`: an event before it is held that does not let it go on: it is followed by no one, whatever comes.
 * `unknown`: an event before it is not held. Holding more only ever settles one that is unknown.
 */
type Known = 'real' | 'madeUp' | 'unknown';

/** Whether an event's key, and place, are those the one before it names (kel.ts, follow). */
function goesOn(e: Rotation | Move, before: KeyEvent): boolean {
  if (e.seq !== (before.t === 'icp' ? 1 : before.seq + 1)) return false;
  return e.t === 'rot' ? nextDigest(e.key) === before.next : e.from === before.key && e.next === before.next;
}

function knownOf(byHash: ReadonlyMap<string, KeyEvent>): Map<string, Known> {
  const known = new Map<string, Known>();
  for (const start of byHash.keys()) {
    // Back to one known already, the inception, or one not held; then told of each from there on.
    const line: string[] = [];
    let h = start;
    for (let e = byHash.get(h); e && !known.has(h); e = byHash.get(h)) {
      line.push(h);
      if (e.t === 'icp') break;
      h = e.prior;
    }
    for (const at of line.reverse()) {
      const e = byHash.get(at)!;
      if (e.t === 'icp') known.set(at, 'real');
      else {
        const before = byHash.get(e.prior);
        known.set(at, !before ? 'unknown' : goesOn(e, before) ? known.get(e.prior)! : 'madeUp');
      }
    }
  }
  return known;
}

/** Where each of one identity's events ranks in its share of `most`, by hash (the head of this file says the order). */
function eventRanks(events: readonly KeyEvent[], most: number): Map<string, string> {
  const byHash = new Map(events.map((e) => [eventHash(e), e]));
  const known = knownOf(byHash);
  const lines = linesOf(new Map([...byHash].filter(([h]) => known.get(h) !== 'madeUp')));
  const ranks = new Map<string, string>();
  const early: string[] = [];
  for (const [h, e] of byHash) {
    const [is, line] = [known.get(h)!, lines.get(h)];
    if (is === 'unknown' && line === '0') early.push(eventRank(e));
    const cls = is === 'madeUp' ? '7' : is === 'unknown' ? '5' : e.t === 'icp' ? '0' : line === '0' ? '1' : line === '1' ? '3' : '4';
    ranks.set(h, `${cls}${eventRank(e)}`);
  }
  // On the line of a rotation whose events before are not all here: half the share's worth of them.
  early.sort();
  early.forEach((rank, i) => ranks.set(rank.slice(-64), `${i < Math.ceil(most / 2) ? '2' : '6'}${rank}`));
  return ranks;
}

/**
 * Which of one identity's events are on the line of a rotation (0801): `0` each rotation and every event it goes on from,
 * `1` those that go on from a rotation; by hash. What the share keeps first, and only ever more of them as more events
 * are held, so every device holding the same keeps the same whatever it let go of before (0793). Ranked by kind alone, a
 * thief holding the identity's key made moves beside the log's first ones, at its first places, which ranked before the
 * moves a recovery's rotation went on from: once those were let go of, the rotation was followed no more, and the
 * identity was in dispute again; and the moves the person made after recovering ranked after the flood.
 */
function linesOf(byHash: ReadonlyMap<string, KeyEvent>): Map<string, string> {
  const after = new Map<string, string[]>();
  for (const [hash, e] of byHash) {
    if (e.t === 'icp') continue;
    const l = after.get(e.prior);
    if (l) l.push(hash);
    else after.set(e.prior, [hash]);
  }
  const lines = new Map<string, string>();
  const rotations = [...byHash].filter(([, e]) => e.t === 'rot').map(([h]) => h);
  for (const r of rotations) {
    for (let h: string | undefined = r; h && byHash.has(h) && lines.get(h) !== '0'; h = (byHash.get(h) as { prior?: string }).prior) lines.set(h, '0');
  }
  for (const todo = rotations.flatMap((r) => after.get(r) ?? []); todo.length;) {
    const h = todo.pop()!;
    if (lines.has(h)) continue;
    lines.set(h, '1');
    todo.push(...(after.get(h) ?? []));
  }
  return lines;
}

/**
 * Where what each of an identity's keys said ranks (its kept events): the latest rotation's first, a move's after every
 * rotation's. A key only events not known to be real name is none of the identity's yet, so ranks as one no event names.
 */
function keyRanks(events: readonly KeyEvent[]): Map<string, string> {
  const ranks = new Map<string, string>();
  const byHash = new Map(events.map((e) => [eventHash(e), e]));
  const known = knownOf(byHash);
  for (const [h, e] of byHash) {
    if (known.get(h) !== 'real') continue;
    const seq = e.t === 'icp' ? 0 : e.seq;
    const rank = e.t === 'mov' ? `1${pad(seq)}` : `0${pad(1e12 - seq)}`;
    const was = ranks.get(e.key);
    if (was === undefined || rank < was) ranks.set(e.key, rank);
  }
  return ranks;
}

/** The records ranked past `most`, of those given each with its rank. */
function past(ranked: [string, MemberRecord][], most: number, out: Set<MemberRecord>): void {
  if (ranked.length <= most) return;
  ranked.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  for (let i = most; i < ranked.length; i++) out.add(ranked[i]![1]);
}

/**
 * The records past their maker's share, of `list` (0793): a function of the records alone. `kept`, those of `list`
 * the shares count, the rest of the records of who people are, with their makers (outsiders needs them).
 */
export function overShares(list: readonly MemberRecord[], most: PeopleMost = PEOPLE_MOST, chain?: ReadonlySet<string>): { over: Set<MemberRecord>; kept: Map<MemberRecord, string> } {
  const over = new Set<MemberRecord>();
  // Checkpoints, each signing key's apart (0974): those of `chain` (the IDs of the chain read here) first, then by ID.
  for (const l of checkpointsByKey(list).values()) past(l.map((r) => [`${chain?.has(r.subject) ? 0 : 1}${r.subject}\0${r.sig}`, r]), most.checkpoints ?? CHECKPOINTS_MOST, over);
  const events = new Map<string, MemberRecord[]>();
  const said = new Map<string, MemberRecord[]>();
  const byKey = new Map<string, MemberRecord[]>();
  const kept = new Map<MemberRecord, string>();
  for (const r of list) {
    const maker = makerOf(r);
    if (!maker) continue;
    kept.set(r, maker);
    const lists = r.kind === 'key-event' ? events : maker.startsWith('i:') ? said : byKey;
    const l = lists.get(maker);
    if (l) l.push(r);
    else lists.set(maker, [r]);
  }
  // Each identity's events first: what its keys said ranks by the events kept.
  const ranksOf = new Map<string, { ranks: Map<string, string>; state: IdentityState | undefined }>();
  for (const [maker, l] of events) {
    if (l.length > most.keyEvents) {
      const ranks = eventRanks(l.map((r) => r.event!), most.keyEvents);
      past(l.map((r) => [ranks.get(eventHash(r.event!))!, r]), most.keyEvents, over);
    }
    if ((said.get(maker)?.length ?? 0) > most.person) {
      const kept = l.filter((r) => !over.has(r)).map((r) => r.event!);
      ranksOf.set(maker, { ranks: keyRanks(kept), state: [...resolveAll(kept).values()][0] });
    }
  }
  for (const [maker, l] of said) {
    if (l.length <= most.person) continue;
    const { ranks, state } = ranksOf.get(maker) ?? { ranks: new Map<string, string>(), state: undefined };
    // What counts as the identity's word first (0801): by the key it is said with, a thief's flood under a key a recovery
    // replaced ranked with the person's own vouches under it, by the key spoken of, and so pushed out what the recovery kept.
    // A key no event of the identity's kept names, last.
    const counts = (r: MemberRecord) => (state && (r.kind === 'person-key' ? personKeyPlace(state, r.personKey!) >= 0 : vouchCounts(state, r.personKey!, r.subject)) ? '0' : '1');
    // A backup key's word (0806): first where it is the backup key the log names now, else last of all.
    const backups = new Set(state?.events.map((e) => (e as { backup?: string }).backup).filter(Boolean));
    const rank = (r: MemberRecord) => (r.kind === 'backup-xwing' ? (r.box === backupNamed(state?.events ?? []) ? '00' : backups.has(r.box) ? '12' : '13') : `${counts(r)}${ranks.get(r.personKey!) ?? '2'}`);
    past(l.map((r) => [`${rank(r)}\0${r.kind === 'backup-xwing' ? r.sig : saidKey(r)}`, r]), most.person, over);
  }
  // A signing key's: the devices that sign with it (one each: the latest is kept, recordStore.ts), then what it said.
  for (const l of byKey.values()) past(l.map((r) => [r.kind === 'signs' ? `0${aboutOf(r)}` : `1${r.kind}\0${r.sig}`, r]), most.key, over);
  for (const r of over) kept.delete(r);
  return { over, kept };
}

/** The checkpoints among `list`, by the signing key each names (a device's, for one from before naming none). */
function checkpointsByKey(list: readonly MemberRecord[]): Map<string, MemberRecord[]> {
  const out = new Map<string, MemberRecord[]>();
  for (const r of list) {
    if (r.kind !== 'checkpoint') continue;
    const key = r.signer ?? `d:${r.by}`;
    const l = out.get(key);
    if (l) l.push(r);
    else out.set(key, [r]);
  }
  return out;
}

/** Whether a signing key's checkpoints among `list` are past its share (0974): then which to keep asks for the chain read. */
export function checkpointsPast(list: readonly MemberRecord[], most: PeopleMost = PEOPLE_MOST): boolean {
  return [...checkpointsByKey(list).values()].some((l) => l.length > (most.checkpoints ?? CHECKPOINTS_MOST));
}

/**
 * Of the records the shares kept (overShares), those of makers not in the workspace past OUTSIDERS_MOST together, ranked
 * by maker and within it as its share is. `isIn`: whether an identity, or a key, is in the workspace (in it, out of it
 * by the policy, or a server); a signing key is in where someone in vouched for it.
 */
export function overOutsiders(kept: Map<MemberRecord, string>, isIn: (who: string) => boolean, most: PeopleMost = PEOPLE_MOST): Set<MemberRecord> {
  const over = new Set<MemberRecord>();
  if (kept.size <= most.outsiders) return over;
  const vouchedBy = new Map<string, string[]>();
  for (const r of kept.keys()) if (r.kind === 'vouch') vouchedBy.set(r.subject, [...(vouchedBy.get(r.subject) ?? []), r.person!]);
  const inside = (maker: string) => {
    const who = maker.slice(2);
    // A device's word of forks is taken from one in the workspace alone (records.ts, judge).
    if (isIn(who) || maker.startsWith('d:')) return true;
    return maker.startsWith('k:') && (vouchedBy.get(who) ?? []).some(isIn);
  };
  const outside: [string, MemberRecord][] = [];
  const known = new Map<string, boolean>();
  for (const [r, maker] of kept) {
    let isInside = known.get(maker);
    if (isInside === undefined) known.set(maker, (isInside = inside(maker)));
    if (isInside) continue;
    // By maker, then as within its share (an identity's events before what its keys said).
    const within = r.kind === 'key-event' ? `0${eventRank(r.event!)}` : r.kind === 'signs' ? `1${aboutOf(r)}` : `2${r.kind === 'vouch' || r.kind === 'xwing' ? saidKey(r) : r.sig}`;
    outside.push([`${maker}\0${within}`, r]);
  }
  past(outside, most.outsiders, over);
  return over;
}
