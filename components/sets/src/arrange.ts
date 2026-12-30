// A set's columns arranged by hand (0144): the properties and the title among them, one put before or after another by
// the page's drag (0426 H4) or the keyboard, in the box of columns (SetColumns.vue) and by the list's headings
// (SetView.vue).
import { onBeforeUnmount, ref, type Directive } from 'vue';
import type { PageDrag } from '@kuraa-writer/page-kit';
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

/** Columns dragged, laid out from the top down (`vertical`: rows) or side by side (`horizontal`: headings). */
export function useColumnDrag(drag: PageDrag, along: 'vertical' | 'horizontal', move: (key: string, by: string, side: 'before' | 'after') => void) {
  const mark = Symbol('set columns');
  type Carried = { columns: symbol; key: string };
  const ours = (data: unknown): data is Carried => typeof data === 'object' && data !== null && (data as Carried).columns === mark && typeof (data as Carried).key === 'string';
  const dragging = ref<string | null>(null);
  const dropAt = ref<{ key: string; side: 'before' | 'after' } | null>(null);
  const keyAt = new WeakMap<HTMLElement, string>();
  const stops = new WeakMap<HTMLElement, () => void>();
  const sideOf = (edge: string) => (edge === 'top' || edge === 'left' ? 'before' : 'after');
  /** A column, made an item to drag and a place to drop one, by its edges. */
  const vArrange: Directive<HTMLElement, string> = {
    mounted(el, { value }) {
      keyAt.set(el, value);
      const stopItem = drag.item(el, { data: () => ({ columns: mark, key: keyAt.get(el)! }) });
      const stopTarget = drag.target(el, {
        accepts: (d) => ours(d.data) && d.data.key !== keyAt.get(el),
        sticky: true,
        hitbox: along,
        over: (where) => {
          const key = keyAt.get(el)!;
          if (where?.edge) dropAt.value = { key, side: sideOf(where.edge) };
          else if (dropAt.value?.key === key) dropAt.value = null;
        },
        drop: (d, where) => {
          if (ours(d.data) && where.edge) move(d.data.key, keyAt.get(el)!, sideOf(where.edge));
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
  /** The columns together: a drop between two lands by the one last pointed at. */
  const vColumns: Directive<HTMLElement> = {
    mounted(el) {
      stops.set(el, drag.target(el, { accepts: (d) => ours(d.data), drop: () => {} }));
    },
    beforeUnmount(el) {
      stops.get(el)?.();
    },
  };
  onBeforeUnmount(drag.onDrag(({ phase, dragged }) => {
    if (!ours(dragged.data)) return;
    if (phase === 'start') dragging.value = dragged.data.key;
    else if (phase === 'end') {
      dragging.value = null;
      dropAt.value = null;
    }
  }));
  const dropClass = (key: string) => (dropAt.value?.key === key ? `sets-drop-${dropAt.value.side}` : '');
  return { vArrange, vColumns, dragging, dropClass };
}
