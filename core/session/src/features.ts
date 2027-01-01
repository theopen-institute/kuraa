// What features keep in a room (docs/decisions/0082-annotations.md): a map of
// JSON values per feature and per person, beside the document in the room's Yjs
// document, so it is shared live, travels between devices with the room, and
// starts and ends with the room's session; and anchors, places in the document
// that move with everyone's typing (Yjs relative positions), made and read back
// in the engine's positions by its binding (content.ts, 0627).
//
// Each person's annotations are their own (0082, Who owns an annotation): their
// map is seeded from their own file by their own device, changed only from
// their devices (whatChanged says whose maps a change to a room touches, for
// whoever passes changes on to judge), and written to their file by their device.
import * as Y from 'yjs';
import type { RoomContent } from './content.js';
import { FRAGMENT, type FeatureJson } from './model.js';

/** The name of one person's map for a feature in a room. */
export const featureMap = (id: string, person: string) => `feature:${id}:${person}`;
/**
 * A feature's id (feature-kit's FEATURE_ID: 'annotations', or 'acme.wordcloud' from elsewhere, 0196): the kernel's
 * FEATURE_ID_PATTERN, written again as the session imports no package of Kuraa's (0627); its test holds it to the
 * kernel's (1000 K10).
 */
export const FEATURE_ID_PATTERN = '[a-z][a-z0-9-]{0,40}(?:\\.[a-z][a-z0-9-]{0,40})?';
const ID = FEATURE_ID_PATTERN;
const MAP = new RegExp(`^feature:(${ID}):([0-9a-f]{64})$`);

/**
 * Which features each person's map was seeded for, from their file, by their
 * own device: `<feature>:<person>`. Only those are written back, so a session
 * started without a feature (or without a person's device) never empties a file.
 */
const SEEDED = 'features-seeded';
const SEEDED_KEY = new RegExp(`^${ID}:([0-9a-f]{64})$`);

/** A room's state for features, and its anchors: what the host reads when it writes a person's file. */
export interface FeatureView {
  /** A person's entries for a feature (empty if none). */
  entries(id: string, person: string): { [key: string]: FeatureJson };
  /** The people with entries (or a seeded map) for a feature in the room. */
  people(id: string): string[];
  /** Where an anchor is in the room's document now (in its engine's positions), or null if what it was at is gone. */
  positionOf(anchor: FeatureJson): number | null;
  /** Whether a person's map was seeded for the feature, so its entries are their file's and may be written back. */
  seeded(id: string, person: string): boolean;
}

/** Makes anchors in a room's document, as a person's map is seeded. */
export interface Anchors {
  anchorAt(pos: number, assoc?: -1 | 1): FeatureJson;
}

/** What one person's maps start with, by feature id. */
export type FeatureSeed = (anchors: Anchors) => { [id: string]: { [key: string]: FeatureJson } };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Yjs types its nodes loosely
type YType = Y.AbstractType<any>;

/** Where anchors are made and read in a room's document: its engine's binding's (content.ts). */
export type Positions = Pick<RoomContent<unknown>, 'anchorAt' | 'positionOf'>;

/** The people with a map (or a seeded one) for a feature in a room's document. */
export function peopleIn(ydoc: Y.Doc, id: string): string[] {
  const out = new Set<string>();
  for (const name of ydoc.share.keys()) {
    const m = MAP.exec(name);
    // (Reading a map makes it, empty: only one with entries counts.)
    if (m && m[1] === id && ydoc.getMap(name).size > 0) out.add(m[2]!);
  }
  for (const k of ydoc.getMap<boolean>(SEEDED).keys()) if (k.startsWith(`${id}:`)) out.add(k.slice(id.length + 1));
  return [...out].sort();
}

/** A person's entries for a feature in a room's document. */
export function entriesIn(ydoc: Y.Doc, id: string, person: string): { [key: string]: FeatureJson } {
  return ydoc.getMap<FeatureJson>(featureMap(id, person)).toJSON() as { [key: string]: FeatureJson };
}

/** What one person has in a room's document for each feature: theirs, as `me` says who they are to it. */
export function ownIn(ydoc: Y.Doc, me: (id: string) => string | null): { [id: string]: { [key: string]: FeatureJson } } {
  const out: { [id: string]: { [key: string]: FeatureJson } } = {};
  for (const name of [...ydoc.share.keys()]) {
    const m = MAP.exec(name);
    if (m && m[2] === me(m[1]!)) out[m[1]!] = entriesIn(ydoc, m[1]!, m[2]!);
  }
  return out;
}

/** Set and remove a person's entries for a feature, as one change. */
export function updateIn(ydoc: Y.Doc, id: string, person: string, changes: { set?: { [key: string]: FeatureJson }; remove?: string[] }, origin?: unknown): void {
  const map = ydoc.getMap<FeatureJson>(featureMap(id, person));
  ydoc.transact(() => {
    for (const k of changes.remove ?? []) map.delete(k);
    for (const [k, v] of Object.entries(changes.set ?? {})) map.set(k, v);
  }, origin);
}

/** Fill a person's maps from a seed (their device's, from their file), in a document whose content is there. */
export function seedIn(ydoc: Y.Doc, positions: Positions, person: string, seed: FeatureSeed, origin?: unknown): void {
  const values = seed({ anchorAt: (pos, assoc) => positions.anchorAt(ydoc, pos, assoc) });
  ydoc.transact(() => {
    const seeded = ydoc.getMap<boolean>(SEEDED);
    for (const [id, entries] of Object.entries(values)) {
      const map = ydoc.getMap<FeatureJson>(featureMap(id, person));
      for (const [k, v] of Object.entries(entries)) map.set(k, v);
      seeded.set(`${id}:${person}`, true);
    }
  }, origin);
}

/** Be told when a person's map is seeded for a feature (turned on, or their device came, while the room was open). Returns how to stop. */
export function onSeeded(ydoc: Y.Doc, fn: () => void): () => void {
  const map = ydoc.getMap<boolean>(SEEDED);
  const handler = () => fn();
  map.observe(handler);
  return () => map.unobserve(handler);
}

/** Whether a person's map was seeded for a feature. */
export function seededIn(ydoc: Y.Doc, id: string, person: string): boolean {
  return ydoc.getMap<boolean>(SEEDED).get(`${id}:${person}`) === true;
}

/** Be told of any change to any person's map for a feature, or to whose are seeded. Returns how to stop. */
export function observeFeature(ydoc: Y.Doc, id: string, fn: () => void): () => void {
  const prefix = `feature:${id}:`;
  const after = (tr: Y.Transaction) => {
    for (const type of tr.changed.keys()) {
      const name = nameOf(ydoc, type as YType);
      if (name?.startsWith(prefix) || name === SEEDED) return fn();
    }
  };
  ydoc.on('afterTransaction', after);
  return () => ydoc.off('afterTransaction', after);
}

/** The keys of people's feature maps a transaction changed (set or taken away), by feature and person. */
export function featureChanges(ydoc: Y.Doc, tr: Y.Transaction): { id: string; person: string; keys: string[] }[] {
  const out: { id: string; person: string; keys: string[] }[] = [];
  for (const [type, keys] of tr.changed) {
    const name = nameOf(ydoc, type as YType);
    const m = name ? MAP.exec(name) : null;
    if (m) out.push({ id: m[1]!, person: m[2]!, keys: [...keys].filter((k): k is string => typeof k === 'string') });
  }
  return out;
}

/** The root type a type is in (itself, if it is one). */
function rootOf(type: YType): YType {
  let t = type;
  while (t._item) t = t._item.parent as YType;
  return t;
}

/** A root type's name in a document, if it is one. */
function nameOf(ydoc: Y.Doc, type: YType): string | null {
  if (type._item) return null;
  for (const [name, t] of ydoc.share) if (t === type) return name;
  return null;
}

/**
 * What a change would change in a room's document, tried on a copy of it: the
 * document itself (its fragment), which people's feature maps, and anything
 * else (the record of seeding, another kind of state; or what cannot be told,
 * a change waiting on others). For whoever takes changes from other devices to
 * judge (0082): the document only from someone who may change it, a person's
 * maps only from their own devices.
 */
export function whatChanged(ydoc: Y.Doc, update: Uint8Array): { doc: boolean; people: Set<string>; other: boolean } {
  const copy = new Y.Doc();
  Y.applyUpdate(copy, Y.encodeStateAsUpdate(ydoc));
  const out = { doc: false, people: new Set<string>(), other: false };
  copy.on('afterTransaction', (tr: Y.Transaction) => {
    for (const type of tr.changed.keys()) {
      const t = type as YType;
      // The document, or anything in it, whatever its engine made it of.
      if (nameOf(copy, rootOf(t)) === FRAGMENT) {
        out.doc = true;
        continue;
      }
      const name = nameOf(copy, t);
      const m = name ? MAP.exec(name) : null;
      if (m) out.people.add(m[2]!);
      else if (name === SEEDED) {
        // A person's maps marked seeded: theirs (their device seeds them).
        for (const key of tr.changed.get(type) ?? []) {
          const who = typeof key === 'string' ? SEEDED_KEY.exec(key)?.[1] : undefined;
          if (who) out.people.add(who);
          else out.other = true;
        }
      } else out.other = true;
    }
  });
  try {
    Y.applyUpdate(copy, update);
  } catch {
    out.other = true;
  }
  // What depends on what the copy has not: cannot be told, so taken as anything.
  if (copy.store.pendingStructs || copy.store.pendingDs) out.other = true;
  copy.destroy();
  return out;
}

/** A view of features' state in a room's document, its anchors read by its engine's binding. */
export function viewOf(ydoc: Y.Doc, positions: Positions): FeatureView {
  return {
    entries: (id, person) => entriesIn(ydoc, id, person),
    people: (id) => peopleIn(ydoc, id),
    positionOf: (anchor) => positions.positionOf(ydoc, anchor),
    seeded: (id, person) => seededIn(ydoc, id, person),
  };
}
