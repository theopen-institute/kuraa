// A shape's items and their categories, managed in place (0607): a section that takes a list of items (a concept map's
// claims) and named groups of them (its categories: a heading inside the section, its items under it) is a *holder*,
// read from what the checker matched and what its part's expression takes (`partTakes`), for any shape.
// Here, the edits made from the editor's controls (./editor.ts): an item added at a holder's foot or under its heading, a
// category added, an item moved to another category, up or down, a category moved, taken away with its items kept, or
// deleted. Each is one transaction over the document as it is now; none changes a word of what it moves.
import type { Node } from 'prosemirror-model';
import { TextSelection, type EditorState, type Transaction } from 'prosemirror-state';
import { canJoin } from 'prosemirror-transform';
import type { DocumentSemantics } from '@kuraa-writer/format-kit';
import { partTakes, shapePartName, type Shape, type ShapeMatch, type ShapeTakes } from './contract.js';
import type { Checked } from './check.js';

interface Range {
  from: number;
  to: number;
}

/** A section that takes items, or named groups of them. */
export interface Holder extends Range {
  shape: Shape;
  /** Its part's name. */
  part: string;
  /** Its heading's words, as written. */
  words: string;
  /** Where its heading ends: what it holds begins there. */
  body: number;
  level: number;
  takes: ShapeTakes;
  /** Its own lists of items (those in none of its groups), in order. */
  lists: Range[];
  /** Its own items, each in one of its lists. */
  items: Range[];
  /** Its groups, each a holder of its own. */
  groups: Holder[];
  /** Where its own items end and its groups begin: its first group's start, else its end. */
  ownEnd: number;
}

/** The holders a document's shapes matched, outermost first, each with its groups inside it. */
export function holdersOf(checked: readonly Checked[], doc: Node, sem: DocumentSemantics): Holder[] {
  const out: Holder[] = [];
  for (const { shape, result } of checked) {
    const read = (m: ShapeMatch): Holder | null => {
      const p = shape.parts[m.part];
      if (p?.kind !== 'section') return null;
      const takes = partTakes(shape, m.part);
      if (!takes.items && !takes.groups.length) return null;
      const heading = doc.nodeAt(m.from);
      if (!heading) return null;
      const groups = m.children.map(read).filter((h): h is Holder => !!h && takes.groups.includes(h.part));
      const lists = m.children.filter((c) => c.part === 'list' && (!groups.length || c.from < groups[0]!.from));
      const item = takes.items?.part;
      return {
        shape,
        part: m.part,
        words: m.words,
        from: m.from,
        to: m.to,
        body: m.from + heading.nodeSize,
        level: sem.heading?.(heading) ?? 2,
        takes,
        lists: lists.map(({ from, to }) => ({ from, to })),
        items: lists.flatMap((l) => l.children.filter((c) => c.part === item).map(({ from, to }) => ({ from, to }))),
        groups,
        ownEnd: groups[0]?.from ?? m.to,
      };
    };
    const walk = (ms: readonly ShapeMatch[]) => {
      for (const m of ms) {
        const h = read(m);
        if (h) out.push(h);
        else walk(m.children);
      }
    };
    walk(result.matches);
  }
  return out;
}

/** Every holder, its groups after it, however deep. */
export function everyHolder(holders: readonly Holder[]): Holder[] {
  return holders.flatMap((h) => [h, ...everyHolder(h.groups)]);
}

/** The holder whose heading starts at `from`, however deep. */
export const holderAt = (holders: readonly Holder[], from: number): Holder | null => everyHolder(holders).find((h) => h.from === from) ?? null;

/** The holder an item at `from` is one of, and the outermost holder that holds it. */
export function itemHolder(holders: readonly Holder[], from: number): { holder: Holder; top: Holder } | null {
  for (const top of holders) {
    const holder = everyHolder([top]).find((h) => h.items.some((i) => i.from === from));
    if (holder) return { holder, top };
  }
  return null;
}

/** The holder a group starting at `from` is one of. */
export function groupParent(holders: readonly Holder[], from: number): Holder | null {
  return everyHolder(holders).find((h) => h.groups.some((g) => g.from === from)) ?? null;
}

/** What people call a holder: a group by its words, a section by its heading. */
export const holderName = (h: Holder): string => h.words.trim() || shapePartName(h.shape, h.part);

/** What an item a holder takes is called (*Claim*). */
export const itemName = (h: Holder): string => (h.takes.items ? shapePartName(h.shape, h.takes.items.part) : '');

/** Whether a list's items are tasks: its first item's box. */
function isTask(doc: Node, list: Range, sem: DocumentSemantics): boolean {
  const first = doc.nodeAt(list.from)?.firstChild;
  return !!first && (sem.item?.(first)?.checked ?? null) !== null;
}

/** The caret put in the first text block at or after `pos`. */
function caretAt(tr: Transaction, pos: number): Transaction {
  return tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size)))).scrollIntoView();
}

/**
 * A new, empty item at a holder's foot: at the end of its last own list, else in a new list where its own items end
 * (before its groups); a task where its list is one (where it has none, where the list its part names first is).
 */
export function addItem(state: EditorState, sem: DocumentSemantics, h: Holder): Transaction | null {
  const make = sem.make;
  if (!h.takes.items || !make?.item || !make.list) return null;
  const last = h.lists[h.lists.length - 1];
  const task = last ? isTask(state.doc, last, sem) : h.takes.items.task;
  const item = make.item([], task ? false : null);
  if (!item) return null;
  if (last) return caretAt(state.tr.insert(last.to - 1, item), last.to);
  const list = make.list([item]);
  return list ? caretAt(state.tr.insert(h.ownEnd, list), h.ownEnd) : null;
}

/** A new, empty item first under a holder's heading: first in the list that begins there, else in a new list there. */
export function itemUnderHeading(state: EditorState, sem: DocumentSemantics, h: Holder): Transaction | null {
  const make = sem.make;
  if (!h.takes.items || !make?.item || !make.list) return null;
  const first = h.lists[0]?.from === h.body ? h.lists[0] : undefined;
  const task = first ? isTask(state.doc, first, sem) : h.takes.items.task;
  const item = make.item([], task ? false : null);
  if (!item) return null;
  if (first) return caretAt(state.tr.insert(first.from + 1, item), first.from + 1);
  const list = make.list([item]);
  return list ? caretAt(state.tr.insert(h.body, list), h.body) : null;
}

/** A new group at a holder's end, its heading one level below the holder's (as its other groups are), the caret in it. */
export function addGroup(state: EditorState, sem: DocumentSemantics, h: Holder): Transaction | null {
  const level = h.groups[0]?.level ?? Math.min(6, h.level + 1);
  if (level <= h.level) return null;
  const heading = sem.make?.heading?.(level, '');
  if (!heading) return null;
  return caretAt(state.tr.insert(h.to, heading), h.to + 1);
}

/** An item and what it is in: deleting it takes its list where it is the list's only item. */
function itemSpan(doc: Node, item: Range): Range {
  const $at = doc.resolve(item.from);
  const list = $at.parent;
  if (list.childCount === 1) return { from: $at.before(), to: $at.after() };
  return item;
}

/** An item moved to the foot of another holder's own items (an item of the holder it is in moved to another group). */
export function moveItem(state: EditorState, sem: DocumentSemantics, item: Range, to: Holder): Transaction | null {
  const node = state.doc.nodeAt(item.from);
  if (!node) return null;
  const span = itemSpan(state.doc, item);
  const last = to.lists[to.lists.length - 1];
  const tr = state.tr;
  if (last) {
    tr.insert(last.to - 1, node);
  } else {
    const list = sem.make?.list?.([node]);
    if (!list) return null;
    tr.insert(to.ownEnd, list);
  }
  const map = tr.mapping;
  tr.delete(map.map(span.from, 1), map.map(span.to, -1));
  return tr.scrollIntoView();
}

/** An item moved up or down among its list's items. */
export function moveItemBy(state: EditorState, item: Range, by: -1 | 1): Transaction | null {
  const $at = state.doc.resolve(item.from);
  const index = $at.index();
  const list = $at.parent;
  const other = index + by;
  if (other < 0 || other >= list.childCount) return null;
  const node = list.child(index);
  if (by < 0) {
    const before = item.from - list.child(other).nodeSize;
    return state.tr.delete(item.from, item.to).insert(before, node).scrollIntoView();
  }
  const after = item.to + list.child(other).nodeSize;
  return state.tr.insert(after, node).delete(item.from, item.to).scrollIntoView();
}

/**
 * The item the cursor is in moved one place up or down (1137): among its list's items, and past its first or last into
 * the category before or after, among those its section takes that hold items of its part; into one with none, begun
 * there. The cursor stays where it is in it. Null where the cursor is in no item, or there is nowhere further.
 */
export function moveItemAtCursor(state: EditorState, sem: DocumentSemantics, holders: readonly Holder[], by: -1 | 1): Transaction | null {
  const { from, to, anchor, head } = state.selection;
  const item = itemAtCursor(state, holders);
  if (!item) return null;
  const { holder, top } = itemHolder(holders, item.from)!;
  let start: number;
  let tr = moveItemBy(state, item, by);
  if (tr) {
    const $at = state.doc.resolve(item.from);
    start = by < 0 ? item.from - $at.parent.child($at.index() - 1).nodeSize : item.from + $at.parent.child($at.index() + 1).nodeSize;
  } else {
    // Where items may be, in the document's order: each list of a holder's own, or, where it has none, where one would begin.
    const places = everyHolder([top]).filter((h) => h.takes.items?.part === holder.takes.items?.part)
      .flatMap((h) => (h.lists.length ? h.lists : [null]).map((list) => ({ h, list })));
    const next = places[places.findIndex((p) => p.list && p.list.from < item.from && item.to < p.list.to) + by];
    const node = state.doc.nodeAt(item.from);
    if (!next || !node) return null;
    const made = next.list ? node : sem.make?.list?.([node]);
    if (!made) return null;
    const at = next.list ? (by < 0 ? next.list.to - 1 : next.list.from + 1) : next.h.ownEnd;
    const span = itemSpan(state.doc, item);
    tr = state.tr.insert(at, made);
    tr.delete(tr.mapping.map(span.from, 1), tr.mapping.map(span.to, -1));
    start = tr.mapping.slice(1).map(at, 1) + (next.list ? 0 : 1);
  }
  const moved = start - item.from;
  if (state.selection instanceof TextSelection) tr.setSelection(TextSelection.create(tr.doc, anchor + moved, head + moved));
  else tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(from, to) + moved)));
  return tr.scrollIntoView();
}

/** The item of a holder's the whole selection is in, if it is in one. */
export function itemAtCursor(state: EditorState, holders: readonly Holder[]): Range | null {
  const { from, to } = state.selection;
  return everyHolder(holders).flatMap((h) => h.items).find((i) => i.from < from && to < i.to) ?? null;
}

/** An item deleted, with its list where it was the list's only one. */
export function deleteItem(state: EditorState, item: Range): Transaction {
  const span = itemSpan(state.doc, item);
  return state.tr.delete(span.from, span.to);
}

/** A group moved up or down among its holder's groups, with all it holds. */
export function moveGroupBy(state: EditorState, parent: Holder, group: Holder, by: -1 | 1): Transaction | null {
  const i = parent.groups.findIndex((g) => g.from === group.from);
  const other = parent.groups[i + by];
  if (i < 0 || !other) return null;
  const [first, second] = by < 0 ? [other, group] : [group, other];
  // The second put before the first: the two swapped, nothing between them.
  const moved = state.doc.slice(second.from, second.to).content;
  return state.tr.delete(second.from, second.to).insert(first.from, moved).scrollIntoView();
}

/** A group moved, with all it holds, to before its holder's group at `slot`, or to after its last (1143). Null where that is where it is. */
export function moveGroupTo(state: EditorState, parent: Holder, group: Holder, slot: number): Transaction | null {
  const i = parent.groups.findIndex((g) => g.from === group.from);
  const last = parent.groups[parent.groups.length - 1];
  if (i < 0 || !last || slot === i || slot === i + 1) return null;
  const at = parent.groups[slot]?.from ?? last.to;
  const tr = state.tr.insert(at, state.doc.slice(group.from, group.to).content);
  return tr.delete(tr.mapping.map(group.from, 1), tr.mapping.map(group.to, -1)).scrollIntoView();
}

/**
 * A group taken away, what it holds kept: its heading gone, all under it put at the foot of its holder's own items (a
 * list joined to the list it then follows), so nothing is lost and nothing falls into the group before it.
 */
export function ungroup(state: EditorState, sem: DocumentSemantics, parent: Holder, group: Holder): Transaction {
  const content = state.doc.slice(group.body, group.to).content;
  const tr = state.tr.delete(group.from, group.to);
  // Its holder's own items end before its first group: the deletion after them moves nothing there.
  const at = parent.ownEnd;
  if (!content.size) return tr;
  tr.insert(at, content);
  const $at = tr.doc.resolve(at);
  const [a, b] = [$at.nodeBefore, $at.nodeAfter];
  if (a && b && sem.list?.(a) && sem.list?.(b) && canJoin(tr.doc, at)) tr.join(at);
  return tr.scrollIntoView();
}

/** A group deleted with all it holds. */
export const deleteGroup = (state: EditorState, group: Holder): Transaction => state.tr.delete(group.from, group.to);
