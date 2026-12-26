// What a list of records holds, looked up (0099, 0225): the index Identity keeps of the records it keeps (keepRecord),
// so that thousands coming at once are not each checked against every record held, and the latest of what a device
// said about itself. Pure: Identity keeps the index, for the list it was made from.
import { aboutItself, aboutOf, byPerson, type MemberRecord, type RecordKind } from './records.js';
import { eventHash } from './kel.js';

/** Add to a list kept under a key: not copied for each (a key may have thousands). */
export function add<T>(lists: Map<string, T[]>, key: string, value: T): void {
  const list = lists.get(key);
  if (list) list.push(value);
  else lists.set(key, [value]);
}

/** What a list of records holds, looked up (Identity.keepRecord). */
export interface Held {
  of: MemberRecord[];
  sigs: Set<string>;
  /** Key events by their hash; policy operations by theirs. */
  events: Set<string>;
  ops: Set<string>;
  /** What a device said of itself, by kind and device (records.ts, aboutItself). */
  about: Map<string, MemberRecord[]>;
  /** What a person said of a key, by kind, person, key and the identity's key that signed (records.ts, byPerson). */
  said: Map<string, MemberRecord[]>;
}

// What is sealed (person-key-for, secret-for) by its maker too: one from each device, so that none, a device since
// removed or a server's least of all, puts junk in the place of another's (the fifth review: a recovery with no device
// left then opened nothing).
export const saidKey = (r: MemberRecord) => `${r.kind}\0${r.person}\0${r.subject}\0${r.kind === 'person-key-for' ? `${r.of}\0${r.by}` : r.kind === 'secret-for' ? r.by : r.personKey}`;

export function heldAdd(held: Held, r: MemberRecord): void {
  held.sigs.add(r.sig);
  if (r.kind === 'key-event' && r.event) held.events.add(eventHash(r.event));
  if (r.kind === 'policy') held.ops.add(r.subject);
  if (aboutItself(r.kind)) add(held.about, `${r.kind}\0${aboutOf(r)}`, r);
  if (byPerson(r.kind)) add(held.said, saidKey(r), r);
}

/** No longer held (a record of a kind only the latest of is kept; or past its maker's share, 0793). */
export function heldDrop(held: Held, r: MemberRecord): void {
  held.sigs.delete(r.sig);
  // An event, or an operation, is held once whoever passed it on (keepRecord).
  if (r.kind === 'key-event' && r.event) held.events.delete(eventHash(r.event));
  if (r.kind === 'policy') held.ops.delete(r.subject);
  const lists = aboutItself(r.kind) ? held.about : byPerson(r.kind) ? held.said : null;
  const key = aboutItself(r.kind) ? `${r.kind}\0${aboutOf(r)}` : saidKey(r);
  const left = lists?.get(key)?.filter((x) => x !== r);
  if (lists && left?.length) lists.set(key, left);
  else lists?.delete(key);
}

/**
 * Whether `b` was said after `a`, of two records saying the same (0713): by the number their signer signed (`n`; none,
 * made before: 0), then by when its maker says it was made only between two from before (where neither is numbered,
 * nothing else orders them), then by signature. No one passing a numbered record on changes where it falls.
 */
export function saidLater(b: Pick<MemberRecord, 'n' | 'at' | 'sig'>, a: Pick<MemberRecord, 'n' | 'at' | 'sig'>): boolean {
  const nb = b.n ?? 0, na = a.n ?? 0;
  if (nb !== na) return nb > na;
  if (b.n === undefined && a.n === undefined && b.at !== a.at) return b.at > a.at;
  return b.sig > a.sig;
}

/** The latest record of a kind a device made about itself (signs, by its number: saidLater). */
export function latestBy(kind: RecordKind, by: string, list: MemberRecord[]): MemberRecord | undefined {
  let best: MemberRecord | undefined;
  for (const r of list) if (r.kind === kind && aboutOf(r) === by && (!best || saidLater(r, best))) best = r;
  return best;
}

/** The latest record of a kind each device made about itself, by device, in the order the devices first appear. */
export function latestEach(kind: RecordKind, list: readonly MemberRecord[]): Map<string, MemberRecord> {
  const best = new Map<string, MemberRecord>();
  for (const r of list) {
    if (r.kind !== kind) continue;
    const now = best.get(aboutOf(r));
    if (!now || saidLater(r, now)) best.set(aboutOf(r), r);
  }
  return best;
}
