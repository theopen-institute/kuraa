// Edits a room never had, carried to the room that replaced it.
import { matchesBy, mergeLines, type DocumentType, type MergeSide } from '@kuraa-writer/kernel';
import type { Node as PMNode } from 'prosemirror-model';
import type { RoomConnection } from '@kuraa-writer/session/client';
import type { OwnChange, roomContent, Unsent, WhoIs } from '@kuraa-writer/session-prosemirror/client';

/**
 * What changed from `base` to `ours` (edits made in a room the host had not yet
 * acknowledged when it replaced the room with another device's), merged three
 * ways into `theirs` (the new room), as merges are made (0025): an edit the new
 * room already holds is not made twice. The document to make the new room's, or
 * null if it holds them all.
 */
export function carryOver(type: DocumentType, base: PMNode, ours: PMNode, theirs: PMNode, sides: [MergeSide, MergeSide]): PMNode | null {
  const b = type.serialize(base);
  const o = type.serialize(ours);
  if (o === b) return null;
  const t = type.serialize(theirs);
  const merged = type.merge ? type.merge(b, o, t, sides) : mergeLines(b, o, t, sides);
  return merged.text === t ? null : type.parse(merged.text).doc;
}

/**
 * Where each place of a document is in another made of it: what each position of the one is matched with in the other,
 * as a merge matches lines. A place whose own words are gone is where they were. For the anchors of a comment carried to
 * another room (1153), whose text is then that room's.
 */
export function placesIn(from: PMNode, to: PMNode): (pos: number, assoc: -1 | 1) => number {
  const matched = matchesBy(positions(from), positions(to));
  return (pos, assoc) => {
    // What begins a passage is kept with what comes after it, what ends one with what comes before.
    if (assoc > 0) {
      for (let i = pos; i < matched.length; i++) if (matched[i]! >= 0) return matched[i]!;
      return to.content.size;
    }
    for (let i = pos - 1; i >= 0; i--) if (matched[i]! >= 0) return matched[i]! + 1;
    return 0;
  };
}

/** What is at each position of a document, one entry each: a letter, a node's start or end, or one with nothing in it. */
function positions(doc: PMNode): string[] {
  const out: string[] = [];
  const add = (parent: PMNode) => parent.forEach((n) => {
    if (n.isText) out.push(...n.text!.split(''));
    else if (n.isLeaf) out.push(`<${n.type.name}/>`);
    else {
      out.push(`<${n.type.name}>`);
      add(n);
      out.push(`</${n.type.name}>`);
    }
  });
  add(doc);
  return out;
}

/**
 * What was done to one's own comments and the like in a room the host never had (1153), done again in the room that
 * replaced it, which has `doc` now: each feature's once the host has put the person's own in this room, its anchors where
 * their words are.
 */
export function carryOwn(room: Pick<RoomConnection, 'feature' | 'onSeeded'>, content: ReturnType<typeof roomContent>, from: Pick<Unsent, 'ours' | 'own'>, doc: PMNode, me: WhoIs): void {
  if (!from.own.length) return;
  const place = placesIn(from.ours, doc);
  const left = new Map<string, OwnChange[]>();
  for (const x of from.own) left.set(x.feature, [...(left.get(x.feature) ?? []), x]);
  let stop = () => {};
  const take = () => {
    for (const [feature, changes] of left) {
      const who = me(feature);
      const state = who === null ? null : room.feature(feature, who, content);
      if (!state?.seeded()) continue;
      left.delete(feature);
      const set: Parameters<typeof state.update>[0]['set'] = {};
      for (const { key, value, at } of changes) {
        if (value === null) continue;
        const anchors = Object.entries(at).map(([field, a]) => [field, state.anchorAt(place(a.pos, a.assoc), a.assoc)] as const);
        set[key] = anchors.length ? { ...(value as object), ...Object.fromEntries(anchors) } : value;
      }
      state.update({ set, remove: changes.filter((x) => x.value === null).map((x) => x.key) });
    }
    if (!left.size) stop();
  };
  take();
  if (left.size) stop = room.onSeeded(take);
}
