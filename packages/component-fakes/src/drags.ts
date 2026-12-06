// A page part's drags, faked (0426 H4: `ctx.drag`): its items, targets, lists scrolled and drag listeners kept by
// element, and a drag played onto a target by the test, where it lands said by the test (a fake has no layout): an item
// of its own, another component's file drag, or files from the computer. What the page's drags ask of a target is
// asked the same way: whether it takes the drag there, where it is over, the drop; and `onDrag`'s listeners told.
import type { DragHitbox, DragItem, DragTarget, Dragged, DroppedItem, DropPlace, PageDrag, TreeInstruction, DragEdge, DragProgress } from '@kuraa-writer/feature-kit/client';

/** What a drag played by the test comes from: an element made an item, a file dragged by another component, the computer's files. */
export type FakeDragFrom = { item: HTMLElement } | { file: string } | { outside: readonly (File | DroppedItem)[] };

/** How a drag played by the test goes: where on the target it lands (an edge, or a tree's instruction, as its hitbox has it), ⌥, the pointer. */
export interface FakeDragOptions {
  where?: DragEdge | TreeInstruction;
  altKey?: boolean;
  x?: number;
  y?: number;
  /** Given up over the target, not dropped. */
  cancel?: boolean;
}

/** What a test reads of a fake page part's drags, and does with them. */
export interface FakeDrags {
  /** The elements it made scrolled while something is dragged near their edges (`drag.scroll`), while not stopped. */
  readonly scrolled: HTMLElement[];
  /** What an element made an item (`drag.item`) carries if dragged now: its own data, its file; null where it is none, or carries neither. */
  carried(element: HTMLElement): { data?: unknown; file: string | null } | null;
  /**
   * A drag played onto an element made a target (`drag.target`), as the page plays it: `onDrag`'s listeners told it
   * started; the target asked whether it takes it there, told it is over it (and where), then not, and of the drop
   * (unless `cancel`); the listeners told it ended. Whether the target took it. Its own item's data reaches it; another
   * component's file drag only as the file; the computer's files only where it takes them (`outside`).
   */
  dragOnto(target: HTMLElement, from: FakeDragFrom, o?: FakeDragOptions): boolean;
}

const EDGES: Record<'vertical' | 'horizontal', readonly DragEdge[]> = { vertical: ['top', 'bottom'], horizontal: ['left', 'right'] };

/** Where the test says a drag lands on a target, checked against its hitbox, as the page's hitboxes would give it. */
function placeFor(hitbox: DragHitbox | undefined, where: FakeDragOptions['where']): DropPlace {
  if (!hitbox) {
    if (where !== undefined) throw new Error('This drop target has no hitbox: a drag onto it lands nowhere in particular (leave `where` out).');
    return { edge: null, instruction: null };
  }
  if (hitbox === 'vertical' || hitbox === 'horizontal') {
    if (typeof where !== 'string' || !EDGES[hitbox].includes(where)) throw new Error(`This drop target's hitbox is ${hitbox}: say where a drag lands on it, ${EDGES[hitbox].join(' or ')}.`);
    return { edge: where, instruction: null };
  }
  if (!where || typeof where === 'string') throw new Error('This drop target is a tree’s row: say where a drag lands on it by an instruction (reorder-above, reorder-below, make-child, reparent).');
  return { edge: null, instruction: where };
}

/** A page part's drags in memory (`ctx.drag`), each subscription made through `sub` so the part's stop undoes it. */
export function fakeDrags(sub: (stop: () => void) => () => void): { drag: PageDrag; fakes: FakeDrags } {
  const items = new Map<HTMLElement, DragItem>();
  const targets = new Map<HTMLElement, DragTarget>();
  const watching = new Set<(drag: DragProgress) => void>();
  const scrolled: HTMLElement[] = [];
  const keep = <T>(map: Map<HTMLElement, T>, el: HTMLElement, value: T) => {
    map.set(el, value);
    return sub(() => {
      if (map.get(el) === value) map.delete(el);
    });
  };
  const carried = (el: HTMLElement): { data?: unknown; file: string | null } | null => {
    const item = items.get(el);
    if (!item) return null;
    const data = typeof item.data === 'function' ? (item.data as () => unknown)() : item.data;
    const file = typeof item.file === 'function' ? item.file() : item.file ?? null;
    if (data === undefined && file === null) return null;
    return { ...(data === undefined ? {} : { data }), file };
  };
  const drag: PageDrag = {
    item: (el, item) => keep(items, el, item),
    target: (el, target) => keep(targets, el, target),
    scroll: (el) => {
      scrolled.push(el);
      return sub(() => {
        const i = scrolled.indexOf(el);
        if (i >= 0) scrolled.splice(i, 1);
      });
    },
    onDrag: (fn) => {
      const once = (d: DragProgress) => fn(d);
      watching.add(once);
      return sub(() => watching.delete(once));
    },
  };
  const tell = (d: DragProgress) => {
    for (const fn of [...watching]) fn(d);
  };
  const dragOnto = (el: HTMLElement, from: FakeDragFrom, o: FakeDragOptions = {}): boolean => {
    const target = targets.get(el);
    if (!target) throw new Error('That element is not a drop target (`ctx.drag.target`), or it was let go of.');
    const pointer = { altKey: o.altKey ?? false, x: o.x ?? 0, y: o.y ?? 0 };
    let dragged: Dragged;
    if ('item' in from) {
      const c = carried(from.item);
      if (!c) throw new Error('That element is not an item to drag (`ctx.drag.item`), or it carries nothing now.');
      dragged = { ...c, outside: false, items: [], ...pointer };
    } else if ('file' in from) dragged = { file: from.file, outside: false, items: [], ...pointer };
    else dragged = { file: null, outside: true, items: [], ...pointer };
    const page = !dragged.outside;
    if (page) tell({ phase: 'start', dragged, dropped: false });
    const where = placeFor(typeof target.hitbox === 'function' ? target.hitbox() : target.hitbox, o.where);
    const readable = dragged.data !== undefined || dragged.file !== null || dragged.outside;
    const takes = (dragged.outside ? !!target.outside : true) && readable && (target.accepts ? target.accepts(dragged, where) : true);
    if (takes) {
      target.over?.(where, dragged);
      if (page) tell({ phase: 'move', dragged, dropped: false });
      target.over?.(null, null);
      if (!o.cancel) {
        // The computer's files are read at the drop, as the page reads them then.
        const at = 'outside' in from ? { ...dragged, items: from.outside.map((f): DroppedItem => ('entry' in f ? f : { file: f, entry: null })) } : dragged;
        target.drop(at, where);
      }
    }
    if (page) tell({ phase: 'end', dragged, dropped: takes && !o.cancel });
    return takes && !o.cancel;
  };
  return { drag, fakes: { scrolled, carried, dragOnto } };
}
