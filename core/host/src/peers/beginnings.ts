// The beginnings of a workspace's log (1020, 1050), and the line they make: each genesis says which it goes on from, so
// those a device holds are a tree, with the device's own line in it from the one it is under back to the first. What is
// off that line is another copy of the workspace, or a beginning no device goes on under. Read from the records alone,
// in this one place (1072): the walk back was written out eight times.
import { policyEntry, type MemberRecord } from './records.js';
import { personOfKey, type Who } from './who.js';

/** The genesis a genesis on record says it goes on from (1020); undefined: not one that goes on, or no genesis. */
export const goesOnFrom = (r: MemberRecord): string | undefined => {
  const op = r.kind === 'policy' ? policyEntry(r).op : undefined;
  return op?.t === 'genesis' ? op.state.after : undefined;
};

/** A beginning on record: the genesis's record, what it goes on from, whose the workspace is under it, and whether a handover's word made it. */
export interface Beginning { id: string; record: MemberRecord; from?: string; owner: string | null; handed: boolean }

/** The beginnings of `workspace` among `records`, by ID. */
export function beginningsIn(records: Iterable<MemberRecord | null>, workspace: string): Map<string, Beginning> {
  const out = new Map<string, Beginning>();
  for (const r of records) {
    if (r?.kind !== 'policy' || r.workspace !== workspace) continue;
    const op = policyEntry(r).op;
    if (op.t !== 'genesis') continue;
    // A fresh start of before 0915, read as a genesis, says beside its state which it goes on from: without that, the
    // workspace's own first genesis was read as another copy's.
    const from = op.state.after ?? (r.op?.t === 'start' ? r.op.from : undefined);
    out.set(r.subject, { id: r.subject, record: r, ...(from ? { from } : {}), owner: op.state.owner ?? null, handed: !!op.handed });
  }
  return out;
}

/** The line of a genesis: itself, what it goes on from, and so on back, as far as `from` tells (the last may not be held). Empty for none. */
export function lineOf(genesis: string | undefined, from: (id: string) => string | undefined): Set<string> {
  const line = new Set<string>();
  for (let at = genesis; at && !line.has(at); at = from(at)) line.add(at);
  return line;
}

/** Whether two genesis are of one log: one goes on from the other, or both from one before (1020). */
export function sameLine(a: string, b: string, from: (id: string) => string | undefined): boolean {
  const line = lineOf(a, from);
  return [...lineOf(b, from)].some((g) => line.has(g));
}

/** How far the owner stands by a beginning (elsewhere): a device of theirs that is in made it (2), or confirms changes under it, or their word handing the workspace on made it (1), or none of these (0). */
export type Stands = 0 | 1 | 2;

/**
 * Where the log was begun again more than one way, the beginning a device under `pin` is to cross to, or null where its
 * own line is the one to stay on. The beginnings are a tree; at each place its line leaves for one of several, the way
 * to go is the one the owner stands by furthest, counting all that goes on from it (`stands`), however many it is
 * behind. Of two made by devices of the owner's that are in, the lesser ID, so that every device ends on the same. Of
 * two under which changes are confirmed, whoever made them being out, neither: each has settled what the other would
 * undo, so a device stays, both are said (Identity.linesBeside), and the owner tidies the one to keep.
 */
export function elsewhere(from: ReadonlyMap<string, string | undefined>, pin: string, stands: (id: string) => Stands): string | null {
  const next = new Map<string, string[]>();
  for (const [id, f] of from) if (f) next.set(f, [...(next.get(f) ?? []), id]);
  const best = (id: string): Stands => {
    let most: Stands = 0;
    const seen = new Set<string>();
    for (const todo = [id]; todo.length && most < 2;) {
      const at = todo.pop()!;
      if (seen.has(at)) continue;
      seen.add(at);
      most = Math.max(most, stands(at)) as Stands;
      todo.push(...(next.get(at) ?? []));
    }
    return most;
  };
  // From the first beginning on.
  const line = [...lineOf(pin, (id) => from.get(id))].reverse();
  for (const [i, own] of line.entries()) {
    if (!i) continue;
    const ways = (next.get(line[i - 1]!) ?? []).map((id) => ({ id, best: best(id) }));
    const to = ways.reduce((a, b) => (b.best > a.best || (b.best === 2 && a.best === 2 && b.id < a.id) ? b : a), ways.find((w) => w.id === own)!);
    if (to.id !== own) return to.id;
  }
  return null;
}

/** Whether a record is signed by a key that was `person`'s and is theirs no more. */
export const byKeyOnceOf = (w: Who, r: MemberRecord, person: string): boolean =>
  personOfKey(w, r.signer!) === person && w.personOf.get(r.signer!)?.key !== person;

/** The beginnings a device under `pin` holds: all, those of its own line, and those off it that are the workspace's other copy's. */
export interface Lines { all: Map<string, Beginning>; line: Set<string>; beside: Beginning[] }

/** What a device under `pin` holds of the workspace's beginnings (Lines); `who` is asked only where some are off its line. */
export async function linesOf(records: MemberRecord[], workspace: string, pin: string, who: () => Promise<Who>): Promise<Lines> {
  const all = beginningsIn(records, workspace);
  const line = lineOf(pin, (id) => all.get(id)?.from);
  const off = [...all.values()].filter((b) => !line.has(b.id));
  const given = off.length ? givenUp(off, line, pin, all.get(pin)?.owner ?? null, await who()) : new Set<string>();
  return { all, line, beside: off.filter((b) => !given.has(b.id)) };
}

/**
 * Of the beginnings `off` a device's line, those that no device goes on under (the reviews of 27 December): made for
 * this line's owner, handing nothing on, by a key that was the owner's and is theirs no more, and going on from a
 * beginning this line has gone on from since by one of its own (or from one given up so). Every device under such a
 * one crosses to this line as it hears (Identity.goOnIfBegun, 1048), so it is no copy of the workspace, and what was
 * written under it is this workspace's. Not one that goes on from the pinned genesis itself: its devices stay under it
 * until the log is begun again here (Identity.begunBeside).
 */
function givenUp(off: Beginning[], line: ReadonlySet<string>, pin: string, owner: string | null, w: Who): Set<string> {
  const out = new Set<string>();
  if (!owner) return out;
  const may = off.filter((b) => !b.handed && b.owner === owner && !!b.from && b.from !== pin && byKeyOnceOf(w, b.record, owner));
  for (let had = -1; had !== out.size;) {
    had = out.size;
    for (const b of may) if (line.has(b.from!) || out.has(b.from!)) out.add(b.id);
  }
  return out;
}
