// Who holds the lead of a room's session, and who is next (0246), as a rule apart from the network: worked out from
// what each device of the session says it sees (its view) and this device's own links. Nothing here sends or keeps
// anything; peers/rooms.ts does, and a model of the whole rule is tested on these alone (leadership.test.ts).
//
// One device holds the lead of a session: the one that started it, until it hands it on to one it names, or the others
// go on without it in a session of their own (a fork). The lead stays where it is while its holder is with the others;
// the order of devices (rank) only says who is next: those passed over last, then by a hash of the session's id and
// the device's key, so that no key made in advance comes first.
import { hashing } from '../base/crypto.js';
import { isHexKey } from './shapes.js';

/** What a device of a session says it sees: the devices of the session it is linked to, and whether it holds the lead. */
export interface View {
  /** Said after every view before it (the time, kept rising): an older one is not taken. */
  seq: number;
  sees: string[];
  holds: boolean;
  /** Git busy there (0865): it cannot save the session, so it is handed the lead after every other. */
  paused?: boolean;
}

/** The most devices a view names, and the most views a room keeps (0136): far more than any session has. */
export const VIEW_MOST = 64;

/** A device's place in the order of a session's devices (lower is first): a hash of the session's id and its key. */
export function rank(session: string, device: string): string {
  return hashing('sha256').update(`${session}\0${device}`).digest('hex');
}

/**
 * The devices with this one (`me`, linked to `links`): those a path reaches from it, two devices being joined where
 * each says it sees the other, and both may change the document (edits pass only through such devices, 0066). This
 * device's own links are as they are; the views of the others as they last said. `me` is among them, whether or not it
 * may change the document itself.
 */
export function together(me: string, links: Iterable<string>, views: ReadonlyMap<string, View>, writes: (device: string) => boolean): Set<string> {
  const out = new Set<string>([me]);
  const todo: string[] = [];
  for (const k of links) {
    if (k === me || out.has(k) || !writes(k)) continue;
    out.add(k);
    todo.push(k);
  }
  while (todo.length) {
    const u = todo.pop()!;
    for (const v of views.get(u)?.sees ?? []) {
      if (out.has(v) || !writes(v) || !views.get(v)?.sees.includes(u)) continue;
      out.add(v);
      todo.push(v);
    }
  }
  return out;
}

/** The first of `devices` in a session's order: those not passed over before those that were, then by rank. Null if none. */
export function first(session: string, devices: Iterable<string>, passedOver: ReadonlySet<string> = new Set()): string | null {
  let best: { device: string; key: string } | null = null;
  for (const d of devices) {
    const key = `${passedOver.has(d) ? 1 : 0}${rank(session, d)}`;
    if (!best || key < best.key) best = { device: d, key };
  }
  return best?.device ?? null;
}

/** Who holds the lead among the devices with this one, as their views say (this one, if it holds it). */
export function holderAmong(me: string, iHold: boolean, with_: ReadonlySet<string>, views: ReadonlyMap<string, View>): string | null {
  if (iHold) return me;
  for (const d of with_) if (d !== me && views.get(d)?.holds) return d;
  return null;
}

/** A view as a message holds it, checked: null if it is not one (devices' keys, at most VIEW_MOST of them). */
export function readView(raw: { seq?: unknown; sees?: unknown; holds?: unknown; paused?: unknown }): View | null {
  if (typeof raw.seq !== 'number' || !Number.isFinite(raw.seq) || !Array.isArray(raw.sees) || raw.sees.length > VIEW_MOST) return null;
  if (!raw.sees.every(isHexKey)) return null;
  return { seq: raw.seq, sees: [...new Set(raw.sees as string[])], holds: raw.holds === true, ...(raw.paused === true ? { paused: true } : {}) };
}
