// A set's columns arranged by hand (0144): the properties and the title among them, one put before or after another by
// the page's drag (0426 H4) or the keyboard, in the box of columns (SetColumns.vue) and by the list's headings
// (SetView.vue); and the drag itself (useArranging), the list's rows' and the board's cards' too (SetBoard.vue); and the
// places a document is dropped in to be given their value (usePlaces), a board's columns and a calendar's days.
import { onBeforeUnmount, ref, type Directive } from 'vue';
import type { Dragged, PageDrag } from '@kuraa-writer/page-kit';
import type { DocumentSet, Property } from './set.js';

/** The columns in the list's order, the title among them (null) where the list puts it. */
export function columnsOf(set: DocumentSet): (Property | null)[] {
  const at = Math.min(set.list.titleAt, set.properties.length);
  return [...set.properties.slice(0, at), null, ...set.properties.slice(at)];
}
/** A column's key: a property's, or the title's. */
export const keyOf = (p: Property | null) => p?.key ?? 'title';

/** The columns arranged anew, as the set says them: the properties in their order, and how many come before the title. */
export const arranged = (columns: (Property | null)[]) => ({ properties: columns.filter((p): p is Property => p !== null), titleAt: columns.indexOf(null) });

/** The columns with one put before or after another; null where that changes nothing. */
export function moved(columns: (Property | null)[], key: string, by: string, side: 'before' | 'after'): (Property | null)[] | null {
  const from = columns.findIndex((p) => keyOf(p) === key);
  if (from < 0 || key === by) return null;
  const next = columns.filter((_, i) => i !== from);
  const at = next.findIndex((p) => keyOf(p) === by);
  if (at < 0) return null;
  next.splice(side === 'before' ? at : at + 1, 0, columns[from]!);
  return next;
}

/**
 * Things arranged by dragging one before or after another: columns, side by side (`horizontal`: headings) or from the top
 * down (`vertical`: the box's rows), and a set's documents. Each is an item to drag, which only the same list's places
 * take, and a sticky place to drop one, by its edges: the one last pointed at stays where it lands while the pointer is
 * between two, as long as it is on them all (`vAll`, a target itself, for that).
 */
export function useArranging(drag: PageDrag, along: 'vertical' | 'horizontal', move: (key: string, by: string, side: 'before' | 'after') => void, o: {
  /** Whether one can be put beside another now; any other, where not said. */
  takes?: (key: string, by: string) => boolean;
  /** Each is a file by its key, and carries that file's drag too: what takes the file tree's rows takes it. */
  files?: boolean;
} = {}) {
  const mark = Symbol('set arranged');
  type Carried = { among: symbol; key: string };
  const ours = (data: unknown): data is Carried => typeof data === 'object' && data !== null && (data as Carried).among === mark && typeof (data as Carried).key === 'string';
  /** Which of these a drag is of; null for any other drag. */
  const keyIn = (d: Pick<Dragged, 'data'>): string | null => (ours(d.data) ? d.data.key : null);
  const dragging = ref<string | null>(null);
  const dropAt = ref<{ key: string; side: 'before' | 'after' } | null>(null);
  const keyAt = new WeakMap<HTMLElement, string>();
  const stops = new WeakMap<HTMLElement, () => void>();
  const sideOf = (edge: string) => (edge === 'top' || edge === 'left' ? 'before' : 'after');
  /** Where one would land, as it changes: told at each move of the pointer. */
  function showDrop(at: { key: string; side: 'before' | 'after' } | null) {
    if (at?.key !== dropAt.value?.key || at?.side !== dropAt.value?.side) dropAt.value = at;
  }
  /** One of them, attached to the drag as it is drawn, let go of as it goes. */
  const vArrange: Directive<HTMLElement, string> = {
    mounted(el, { value }) {
      keyAt.set(el, value);
      const stopItem = drag.item(el, { data: () => ({ among: mark, key: keyAt.get(el)! }), ...(o.files ? { file: () => keyAt.get(el) ?? null } : {}) });
      const stopTarget = drag.target(el, {
        accepts: (d) => {
          const key = keyIn(d);
          const by = keyAt.get(el)!;
          return key !== null && key !== by && (o.takes?.(key, by) ?? true);
        },
        sticky: true,
        hitbox: along,
        // Shown while it is where the drag would land; let go of only by the one that showed it.
        over: (where) => {
          const key = keyAt.get(el)!;
          if (where?.edge) showDrop({ key, side: sideOf(where.edge) });
          else if (dropAt.value?.key === key) showDrop(null);
        },
        drop: (d, where) => {
          const key = keyIn(d);
          if (key !== null && where.edge) move(key, keyAt.get(el)!, sideOf(where.edge));
        },
      });
      stops.set(el, () => {
        stopItem();
        stopTarget();
      });
    },
    updated(el, { value }) {
      keyAt.set(el, value);
    },
    beforeUnmount(el) {
      stops.get(el)?.();
    },
  };
  /** All of them together: a drop between two lands by the one last pointed at; off them, nowhere. */
  const vAll: Directive<HTMLElement> = {
    mounted(el) {
      stops.set(el, drag.target(el, { accepts: (d) => ours(d.data), drop: () => {} }));
    },
    beforeUnmount(el) {
      stops.get(el)?.();
    },
  };
  // The one dragged shown as such meanwhile, wherever it is taken.
  onBeforeUnmount(drag.onDrag(({ phase, dragged }) => {
    const key = keyIn(dragged);
    if (key === null) return;
    if (phase === 'start') dragging.value = key;
    else if (phase === 'end') {
      dragging.value = null;
      dropAt.value = null;
    }
  }));
  const dropClass = (key: string) => (dropAt.value?.key === key ? `sets-drop-${dropAt.value.side}` : '');
  return { vArrange, vAll, dragging, dropClass, keyIn };
}

/**
 * Places that each stand for a value, a thing dropped in one given it (1116, 1117): a board's columns, a calendar's days.
 * `keyIn` says which of the things arranged together a drag is of (useArranging's), `valueOf` the place one is in now.
 */
export function usePlaces(drag: PageDrag, o: {
  keyIn: (d: Pick<Dragged, 'data'>) => string | null;
  valueOf: (key: string) => string | null | undefined;
  takes: (key: string, value: string | null) => boolean;
  move: (key: string, value: string | null) => void;
}) {
  /** The place one of another is over, to drop it there. */
  const over = ref<{ value: string | null } | null>(null);
  const valueAt = new WeakMap<HTMLElement, string | null>();
  const stops = new WeakMap<HTMLElement, () => void>();
  const vPlace: Directive<HTMLElement, string | null> = {
    mounted(el, { value }) {
      valueAt.set(el, value);
      stops.set(el, drag.target(el, {
        accepts: (d) => {
          const key = o.keyIn(d);
          return key !== null && o.takes(key, valueAt.get(el)!);
        },
        over: (where, d) => {
          const key = d && o.keyIn(d);
          const to = valueAt.get(el)!;
          if (where && key && o.valueOf(key) !== to) over.value = { value: to };
          else if (over.value?.value === to) over.value = null;
        },
        drop: (d) => {
          const key = o.keyIn(d);
          const to = valueAt.get(el)!;
          if (key !== null && o.valueOf(key) !== to) o.move(key, to);
        },
      }));
    },
    updated(el, { value }) {
      valueAt.set(el, value);
    },
    beforeUnmount(el) {
      stops.get(el)?.();
    },
  };
  /** Whether a place is the one a drop would move it to. */
  const isOver = (value: string | null) => over.value !== null && over.value.value === value;
  return { vPlace, isOver };
}
