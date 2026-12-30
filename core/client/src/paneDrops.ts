// What is dropped on the main area's panes (0178, 0489), by Pragmatic drag and drop (0161): a tab, dragged from a
// pane's strip; a file, dragged from the file tree (FILE_DRAG); or a whole pane, dragged by its grip (0489). On a pane's
// middle a tab or file goes into that pane, and a pane swaps places with it; on its tabs, its own join them; near one of its sides, into a new pane
// there, or the pane moved there; near an edge of the whole area, along all of that edge. Where it would land is shown
// as the pointer moves (`zone`, with the room it would take), and only where the app says it may land (`land`).
import { shallowRef, type ShallowRef } from 'vue';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/utils/combine';
import { draggable, dropTargetForElements, monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { FILE_DRAG } from '@kuraa-writer/page-kit';
import type { Rect, Side } from './layout.js';
import { filesDragged } from './pageDrags.js';

/** What a tab's drag carries, kept in the page. */
export const TAB_DRAG = 'kuraa-tab';
/** What a pane's drag carries (0489: by its grip), kept in the page. */
export const PANE_DRAG = 'kuraa-pane';

/** What is dragged: a tab of a pane, a workspace file (`together`: by one of several chosen, all of them, 1118), or a pane, whole. */
export type Dragged = { kind: 'tab'; group: string; tab: string } | { kind: 'file'; path: string; together?: true } | { kind: 'pane'; group: string };

/** Where a drop lands: a pane's middle or one of its sides, or an edge of the whole area (0489). */
export type Where = { group: string; side: Side | 'middle' } | { edge: Side };

/** Where a drop would land now, and the room (shares of the main area) what is dropped would take there. */
export type DropZone = Where & { rect: Rect };

/** How near a side (as a share of the pane's width or height) a drop makes a new pane there. */
const EDGE = 0.25;
/** How near an edge of the whole area (in pixels) a drop goes along all of it (0489). */
export const AREA_EDGE = 28;
const SIDES: readonly Side[] = ['left', 'right', 'up', 'down'];

export function draggedOf(data: Record<string | symbol, unknown>): Dragged | null {
  if (data.kind === TAB_DRAG && typeof data.group === 'string' && typeof data.tab === 'string') return { kind: 'tab', group: data.group, tab: data.tab };
  if (data.kind === PANE_DRAG && typeof data.group === 'string') return { kind: 'pane', group: data.group };
  if (filesDragged(data).length > 1) return { kind: 'file', path: data.path as string, together: true };
  if (data.kind === FILE_DRAG && typeof data.path === 'string' && !data.path.endsWith('/')) return { kind: 'file', path: data.path };
  return null;
}

/**
 * The zone of a pane a point is in: the side it is nearest, of those a new pane may be made at (`sides`: all, unless
 * said), where it is near one; else the middle.
 */
export function zoneAt(box: DOMRect, x: number, y: number, sides: readonly Side[] = SIDES): Side | 'middle' {
  const fx = (x - box.left) / box.width;
  const fy = (y - box.top) / box.height;
  const near = [
    { side: 'left' as const, d: fx },
    { side: 'right' as const, d: 1 - fx },
    { side: 'up' as const, d: fy },
    { side: 'down' as const, d: 1 - fy },
  ].filter((n) => sides.includes(n.side)).sort((a, b) => a.d - b.d)[0];
  return near && near.d < EDGE ? near.side : 'middle';
}

/** The edge of the whole area a point is within `AREA_EDGE` of, the nearest, if any. */
export function edgeAt(box: DOMRect, x: number, y: number): Side | null {
  const near = [
    { side: 'left' as const, d: x - box.left },
    { side: 'right' as const, d: box.right - x },
    { side: 'up' as const, d: y - box.top },
    { side: 'down' as const, d: box.bottom - y },
  ].sort((a, b) => a.d - b.d)[0]!;
  return near.d < AREA_EDGE ? near.side : null;
}

export interface PaneDrops {
  /** Where a drop would land now, while something is dragged over a pane. */
  zone: ShallowRef<DropZone | null>;
  /** A pane's body made a place to drop; its cleanup. */
  body(el: HTMLElement, group: () => string): () => void;
  /** A tab made draggable (and a place to drop a tab, a file or a pane before or after it); its cleanup. */
  tab(el: HTMLElement, group: () => string, tab: () => string, index: () => number): () => void;
  /** A pane's strip of tabs made a place to drop (at its end); its cleanup. */
  strip(el: HTMLElement, group: () => string, count: () => number): () => void;
  /** A pane's grip made to drag the pane by (0489); its cleanup. */
  grip(el: HTMLElement, group: () => string): () => void;
}

/**
 * Drops on the panes: `onDrop` for a pane's middle or side, or an area's edge; `onStrip` for a place among a pane's
 * tabs. `land` says where something may land, and the room it would take there (null: not there).
 */
export function usePaneDrops(o: {
  land(dragged: Dragged, where: Where): Rect | null;
  onDrop(dragged: Dragged, where: Where): void;
  onStrip(dragged: Dragged, group: string, index: number): void;
}): PaneDrops {
  const zone = shallowRef<DropZone | null>(null);
  const setZone = (z: DropZone | null) => {
    const key = (x: DropZone | null) => (x ? ('edge' in x ? `edge:${x.edge}` : `${x.group}:${x.side}`) : '');
    if (key(z) !== key(zone.value)) zone.value = z;
  };
  /** What may go among a pane's tabs: a tab, a file, or another pane, whole, its tabs joining these. */
  const amongTabs = (data: Record<string | symbol, unknown>, group: string) => {
    const d = draggedOf(data);
    return !!d && !(d.kind === 'pane' && d.group === group);
  };
  return {
    zone,
    body(el, group) {
      const at = (input: { clientX: number; clientY: number }, d: Dragged | null): DropZone | null => {
        if (!d) return null;
        const { clientX: x, clientY: y } = input;
        // Near an edge of the whole area: along all of it, where that may be.
        const area = el.closest<HTMLElement>('[data-testid="panes"]');
        const edge = area ? edgeAt(area.getBoundingClientRect(), x, y) : null;
        if (edge) {
          const rect = o.land(d, { edge });
          if (rect) return { edge, rect };
        }
        const g = group();
        const sides = SIDES.filter((side) => o.land(d, { group: g, side }));
        const side = zoneAt(el.getBoundingClientRect(), x, y, sides);
        const rect = o.land(d, { group: g, side });
        return rect ? { group: g, side, rect } : null;
      };
      return combine(
        dropTargetForElements({
          element: el,
          canDrop: ({ source }) => !!draggedOf(source.data),
          // Only as the innermost target: one inside it (the editor's, a document linked with ⌥: 0182) has its own drop.
          onDrag: ({ source, location, self }) => setZone(location.current.dropTargets[0]?.element === self.element ? at(location.current.input, draggedOf(source.data)) : null),
          onDragLeave: () => setZone(null),
          onDrop: ({ source, location, self }) => {
            const d = draggedOf(source.data);
            const z = location.current.dropTargets[0]?.element === self.element ? at(location.current.input, d) : null;
            setZone(null);
            if (d && z) o.onDrop(d, 'edge' in z ? { edge: z.edge } : { group: z.group, side: z.side });
          },
        }),
        monitorForElements({ onDrop: () => setZone(null) }),
      );
    },
    tab(el, group, tab, index) {
      return combine(
        draggable({ element: el, getInitialData: () => ({ kind: TAB_DRAG, group: group(), tab: tab() }) }),
        dropTargetForElements({
          element: el,
          canDrop: ({ source }) => amongTabs(source.data, group()),
          onDrop: ({ source, location, self }) => {
            const d = draggedOf(source.data);
            // The innermost target takes it: a tab's, not the strip's under it.
            if (!d || location.current.dropTargets[0]?.element !== self.element) return;
            const box = el.getBoundingClientRect();
            const after = location.current.input.clientX > box.left + box.width / 2;
            o.onStrip(d, group(), index() + (after ? 1 : 0));
          },
        }),
      );
    },
    strip(el, group, count) {
      return dropTargetForElements({
        element: el,
        canDrop: ({ source }) => amongTabs(source.data, group()),
        onDrop: ({ source, location, self }) => {
          const d = draggedOf(source.data);
          if (!d || location.current.dropTargets[0]?.element !== self.element) return;
          o.onStrip(d, group(), count());
        },
      });
    },
    grip(el, group) {
      return draggable({ element: el, getInitialData: () => ({ kind: PANE_DRAG, group: group() }) });
    },
  };
}
