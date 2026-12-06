// What is dropped on the main area's panes (0178), by Pragmatic drag and drop (0161): a tab, dragged from a pane's
// strip, or a file, dragged from the file tree (FILE_DRAG). On a pane's middle it goes into that pane; near one of
// its sides, into a new pane there. Which, is shown as the pointer moves (`zone`).
import { shallowRef, type ShallowRef } from 'vue';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/utils/combine';
import { draggable, dropTargetForElements, monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { FILE_DRAG } from '@kuraa-writer/feature-kit/client';
import type { Side } from './layout.js';

/** What a tab's drag carries, kept in the page. */
export const TAB_DRAG = 'kuraa-tab';

/** What is dragged: a tab of a pane, or a workspace file. */
export type Dragged = { kind: 'tab'; group: string; tab: string } | { kind: 'file'; path: string };

/** Where on a pane a drop lands: its middle, or one of its sides. */
export interface DropZone {
  group: string;
  side: Side | 'middle';
}

/** How near a side (as a share of the pane's width or height) a drop makes a new pane there. */
const EDGE = 0.25;

export function draggedOf(data: Record<string | symbol, unknown>): Dragged | null {
  if (data.kind === TAB_DRAG && typeof data.group === 'string' && typeof data.tab === 'string') return { kind: 'tab', group: data.group, tab: data.tab };
  if (data.kind === FILE_DRAG && typeof data.path === 'string' && !data.path.endsWith('/')) return { kind: 'file', path: data.path };
  return null;
}

/**
 * The zone of a pane a point is in: the side it is nearest, of those a new pane may be made at (`sides`: all, unless
 * said; 0192, the app's: left and right while there is one pane, else none), where it is near one; else the middle.
 */
export function zoneAt(box: DOMRect, x: number, y: number, sides: readonly Side[] = ['left', 'right', 'up', 'down']): Side | 'middle' {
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

export interface PaneDrops {
  /** Where a drop would land now, while something is dragged over a pane. */
  zone: ShallowRef<DropZone | null>;
  /** A pane's body made a place to drop; its cleanup. */
  body(el: HTMLElement, group: () => string): () => void;
  /** A tab made draggable (and a place to drop a tab or file before or after it); its cleanup. */
  tab(el: HTMLElement, group: () => string, tab: () => string, index: () => number): () => void;
  /** A pane's strip of tabs made a place to drop (at its end); its cleanup. */
  strip(el: HTMLElement, group: () => string, count: () => number): () => void;
}

/**
 * Drops on the panes: `onPane` for a pane's middle or a side; `onStrip` for a place among a pane's tabs. A drag that
 * would change nothing (a pane's only tab dropped on its own middle) is no drop.
 */
export function usePaneDrops(o: {
  onPane(dragged: Dragged, zone: DropZone): void;
  onStrip(dragged: Dragged, group: string, index: number): void;
  /** Whether a pane has only this tab: dragged onto its own middle, nothing to do. */
  onlyTab(group: string, tab: string): boolean;
  /** The sides of a pane a new pane may be made at, now (0192); absent, every side. */
  sides?(): readonly Side[];
}): PaneDrops {
  const zone = shallowRef<DropZone | null>(null);
  const setZone = (z: DropZone | null) => {
    if (z?.group !== zone.value?.group || z?.side !== zone.value?.side) zone.value = z;
  };
  return {
    zone,
    body(el, group) {
      const at = (input: { clientX: number; clientY: number }, d: Dragged | null): DropZone | null => {
        if (!d) return null;
        const side = zoneAt(el.getBoundingClientRect(), input.clientX, input.clientY, o.sides?.());
        // A pane's only tab, dropped back on its middle: nothing.
        if (side === 'middle' && d.kind === 'tab' && d.group === group() && o.onlyTab(d.group, d.tab)) return null;
        return { group: group(), side };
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
            if (d && z) o.onPane(d, z);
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
          canDrop: ({ source }) => !!draggedOf(source.data),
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
        canDrop: ({ source }) => !!draggedOf(source.data),
        onDrop: ({ source, location, self }) => {
          const d = draggedOf(source.data);
          if (!d || location.current.dropTargets[0]?.element !== self.element) return;
          o.onStrip(d, group(), count());
        },
      });
    },
  };
}
