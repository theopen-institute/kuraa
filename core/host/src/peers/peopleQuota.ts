// Records of who people are, each maker's share (0793; 0473 M2, 0136): which of those a device holds it keeps. Pure: a
// function of the records alone (and of who is in the workspace, where those of people not in it are many), never of
// the order they came in, so every device holding the same records keeps the same of them.
//
// Anyone may make these (records.ts, selfProven), before anything shows its maker to be in: one cap for the whole
// workspace let one member, or a stolen device, fill it, and then nobody's vouch, new device or key event (a
// recovery's rotation) was taken anywhere. So each maker has a share of its own, sized far past what a person makes:
//
// - an identity: its key events (KEY_EVENTS_MOST), and what its keys say of signing keys and X-Wing keys (vouch, xwing:
//   PERSON_MOST) and of whom it goes on as (goes-on, 1010), only its keys can sign, with what a backup key says of its X-Wing half (backup-xwing, 0806: anyone can
//   make a backup key, so the one its log names now ranks first, the rest last);
// - a signing key: the devices that say they sign with it (signs) and what it said of where the workspace went on
//   (continues, founded, joined): KEY_MOST, only it can sign (no identity is needed to make one).
//
// Past a share, those ranked last are not kept. Within an identity, its rotations and the events each goes on from first,
// then those that go on from a rotation (since 0801), then its inception, its other rotations and its other moves (a thief
// holding the identity's key can make moves, never a rotation: 0454), each by its place in the log; what
// its keys said, those of the key its latest rotation revealed first, then the inception's, then those of keys a move
// gave it in the order of the log: so what a thief floods under the key they hold never outranks a recovery's word.
// Revocations (revoke-key) are not counted at all: every one is taken (judge says by whom).
//
// Checkpoints (0903) too, each signing key's (a device's, for one from before naming none) apart (CHECKPOINTS_MOST, 0974):
// only a device of someone who could own the workspace writes one that is taken (records.ts, judge), and far fewer than
// this, as each places at least one record of the order; past it, those of the chain this device reads kept first.
//
// The people in the workspace are as many as its policy lets in (OPERATIONS_KEPT_MOST bounds that); a maker that is not
// one of them (an identity made by anyone, a signing key no one in vouched for) is one of as many as anyone can make. Those
// together, past OUTSIDERS_MOST, are kept only as far as they rank first: a flood of made-up makers can hold up someone
// joining (whose vouch comes before the policy has them in), never anyone in the workspace.
import { eventHash, resolveAll, vouchCounts, type IdentityState, type KeyEvent } from './kel.js';
import type { MemberRecord, RecordKind } from './records.js';
import { saidKey } from './recordIndex.js';
import { backupNamed } from './backupKey.js';

/** The records a maker's share counts (revoke-key never: 0793): of who people are, and checkpoints (0974). */
export const PEOPLE_KINDS = new Set<RecordKind>(['key-event', 'vouch', 'signs', 'continues', 'founded', 'joined', 'goes-on', 'xwing', 'backup-xwing', 'checkpoint']);

/**
 * Checkpoints said with one signing key (0974): far more than a chain places, as each places at least one of the order's
 * records (at most OPERATIONS_KEPT_MOST operations, with key revocations and claims), and a device says each once.
 */
export const CHECKPOINTS_MOST = 100_000;

/** How much of each a device keeps (0793): each far more than people make. */
export interface PeopleMost {
  /** Key events of one identity: a person makes one at first, one at each recovery, one each time the identity moves. */
  keyEvents: number;
  /** What one identity's keys said of keys (vouch, xwing): a person has a few devices, each a vouch and an X-Wing key for each of the identity's keys. */
  person: number;
  /** Records made under one signing key (signs, continues, founded, joined): the copies of a workspace on one computer sign with its key, each saying so once. */
  key: number;
  /** Records of makers not in the workspace, together: those of people coming in, and of people only passing through. */
  outsiders: number;
  /** Checkpoints of one signing key (CHECKPOINTS_MOST where not said). */
  checkpoints?: number;
}

export const PEOPLE_MOST: PeopleMost = { keyEvents: 1_000, person: 2_000, key: 32, outsiders: 50_000 };

/** Whose share a record counts in: an identity's (`i:`), or a signing key's (`k:`). */
export function makerOf(r: MemberRecord): string | null {
  if (r.kind === 'key-event' || r.kind === 'vouch' || r.kind === 'xwing') return `i:${r.kind === 'key-event' ? r.subject : r.person}`;
  // A backup key's word for its X-Wing half (0806): in its identity's share, as what its keys say is.
  if (r.kind === 'backup-xwing') return `i:${r.subject}`;
  if (r.kind === 'goes-on') return `i:${r.subject}`;
  if (r.kind === 'signs') return `k:${r.subject}`;
  if (r.kind === 'continues' || r.kind === 'founded' || r.kind === 'joined') return `k:${r.signer}`;
  return null;
}

const pad = (n: number) => String(Math.max(0, Math.min(n, 1e12))).padStart(13, '0');

/**
 * Where an event ranks in its identity's share: with `lines` (linesOf), on a rotation's line first, the events it goes on
 * from before those that go on from it; then by kind; each by place. With no `lines` (overOutsiders), by kind and place.
 */
function eventRank(e: KeyEvent, lines?: ReadonlyMap<string, string>): string {
  const seq = e.t === 'icp' ? 0 : e.seq;
  const hash = eventHash(e);
  const cls = e.t === 'icp' ? 0 : e.t === 'rot' ? 1 : 2;
  return `${lines?.get(hash) ?? (lines ? '2' : '')}${cls}${pad(seq)}${hash}`;
}

/**
 * Which of one identity's events are on the line of a rotation (0801): `0` each rotation and every event it goes on from,
 * `1` those that go on from a rotation; by hash. What the share keeps first, and only ever more of them as more events
 * are held, so every device holding the same keeps the same whatever it let go of before (0793). Ranked by kind alone, a
 * thief holding the identity's key made moves beside the log's first ones, at its first places, which ranked before the
 * moves a recovery's rotation went on from: once those were let go of, the rotation was followed no more, and the
 * identity was in dispute again; and the moves the person made after recovering ranked after the flood.
 */
function linesOf(events: KeyEvent[]): Map<string, string> {
  const byHash = new Map<string, KeyEvent>();
  const after = new Map<string, string[]>();
  for (const e of events) {
    const hash = eventHash(e);
    byHash.set(hash, e);
    if (e.t !== 'icp') after.set(e.prior, [...(after.get(e.prior) ?? []), hash]);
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

/** Where what each of an identity's keys said ranks (its kept events): the latest rotation's first, a move's after every rotation's. */
function keyRanks(events: readonly KeyEvent[]): Map<string, string> {
  const ranks = new Map<string, string>();
  for (const e of events) {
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
      const lines = linesOf(l.map((r) => r.event!));
      past(l.map((r) => [eventRank(r.event!, lines), r]), most.keyEvents, over);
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
    const counts = (r: MemberRecord) => (state && (r.kind === 'goes-on' ? r.personKey === state.current : vouchCounts(state, r.personKey!, r.subject)) ? '0' : '1');
    // A backup key's word (0806): first where it is the backup key the log names now, else last of all.
    const backups = new Set(state?.events.map((e) => (e as { backup?: string }).backup).filter(Boolean));
    const rank = (r: MemberRecord) => (r.kind === 'backup-xwing' ? (r.box === backupNamed(state?.events ?? []) ? '00' : backups.has(r.box) ? '12' : '13') : `${counts(r)}${ranks.get(r.personKey!) ?? '2'}`);
    past(l.map((r) => [`${rank(r)}\0${r.kind === 'backup-xwing' ? r.sig : saidKey(r)}`, r]), most.person, over);
  }
  // A signing key's: the devices that sign with it (one each: the latest is kept, recordStore.ts), then what it said.
  for (const l of byKey.values()) past(l.map((r) => [r.kind === 'signs' ? `0${r.by}` : `1${r.kind}\0${r.sig}`, r]), most.key, over);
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
    if (isIn(who)) return true;
    return maker.startsWith('k:') && (vouchedBy.get(who) ?? []).some(isIn);
  };
  const outside: [string, MemberRecord][] = [];
  const known = new Map<string, boolean>();
  for (const [r, maker] of kept) {
    let isInside = known.get(maker);
    if (isInside === undefined) known.set(maker, (isInside = inside(maker)));
    if (isInside) continue;
    // By maker, then as within its share (an identity's events before what its keys said).
    const within = r.kind === 'key-event' ? `0${eventRank(r.event!)}` : r.kind === 'signs' ? `1${r.by}` : `2${r.kind === 'vouch' || r.kind === 'xwing' || r.kind === 'goes-on' ? saidKey(r) : r.sig}`;
    outside.push([`${maker}\0${within}`, r]);
  }
  past(outside, most.outsiders, over);
  return over;
}
