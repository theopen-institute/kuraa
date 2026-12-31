// A page part's drags (0426 H4: `ctx.drag`), made with the page's one copy of Pragmatic drag and drop (0161): a component
// reaches it through its context, never by importing the library itself, whose drags it would see only while its copy
// is the page's. An item carries its component's own data, kept apart by the component's id (only its own targets read
// it), and a workspace file's drag where it says so (`{ kind: FILE_DRAG, path }`, as the file tree's rows make one), so
// the panes (0178), the editor's ⌥-drop (0182) and every file target take it. Where a drop lands is Pragmatic's own
// hitboxes' (closest edge, tree item); the computer's files are its external adapter's, taken as `droppedItems` takes
// them. The phone's touch drags (0347) are the page's own drag events, so they reach all of it as a mouse's do.
import { combine } from '@atlaskit/pragmatic-drag-and-drop/utils/combine';
import { draggable, dropTargetForElements, monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { dropTargetForExternal } from '@atlaskit/pragmatic-drag-and-drop/adapter/drop-target-for-external';
import { containsFiles } from '@atlaskit/pragmatic-drag-and-drop/utils/contains-files';
import type { Input } from '@atlaskit/pragmatic-drag-and-drop/types';
import { autoScrollForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element';
import { autoScrollForExternal } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/external';
import { attachClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/attach-closest-edge';
import { extractClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/extract-closest-edge';
import { attachInstruction } from '@atlaskit/pragmatic-drag-and-drop-hitbox/tree-item/attach-instruction';
import { extractInstruction } from '@atlaskit/pragmatic-drag-and-drop-hitbox/tree-item/extract-instruction';
import { setCustomNativeDragPreview } from '@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview';
import { pointerOutsideOfPreview } from '@atlaskit/pragmatic-drag-and-drop/element/pointer-outside-of-preview';
import { droppedItems, FILE_DRAG, type DragHitbox, type DragItem, type DragTarget, type Dragged, type DroppedItem, type DropPlace, type PageDrag } from '@kuraa-writer/page-kit';
import { S } from './strings.js';

/** Where an item's component and its own data are kept in a drag's data (in the page). */
const ITEM = Symbol('kuraa-item');
/** Where what an item does with the workspace's files is kept (`DragItem.onFiles`, 1131). */
const ON_FILES = Symbol('kuraa-on-files');
/** Where a target's place for the drag now is kept in its record's data. */
const PLACE = Symbol('kuraa-drop-place');
const NOWHERE: DropPlace = Object.freeze({ edge: null, instruction: null });

type Data = Record<string | symbol, unknown>;
type OnFiles = NonNullable<DragItem['onFiles']>;
/** Where a drag is, as Pragmatic tells its targets and monitors: the targets taking it, the innermost first, and the pointer. */
type Location = { current: { dropTargets: { element: Element; data: Data }[]; input: Input } };

/** What goes with a file's drag where several are dragged at once (1118), kept in the page as its path is. */
const togetherOf = (data: Data): readonly string[] | undefined => (Array.isArray(data.together) && data.together.length ? (data.together as readonly string[]) : undefined);
/** Every workspace file and folder a drag carries: several dragged at once, or the one; none for a drag of anything else. */
export const filesDragged = (data: Data): readonly string[] =>
  data.kind === FILE_DRAG && typeof data.path === 'string' ? togetherOf(data) ?? [data.path] : [];

/** The image of several files dragged at once (1118): how many, where one's is its own row's. */
function manyDragged(n: number): HTMLElement {
  const el = document.createElement('div');
  el.className = 'drag-many';
  el.textContent = S.tree.dragged(n);
  return el;
}

/** A drag of the page as one component's target or monitor is told of it: its own data only where the item is its own. */
function draggedOf(owner: string, data: Data, input: Input, items: readonly DroppedItem[] = []): Dragged {
  const item = data[ITEM] as { owner: string; data: unknown } | undefined;
  const own = item?.owner === owner && item.data !== undefined ? { data: item.data } : {};
  const file = data.kind === FILE_DRAG && typeof data.path === 'string' ? data.path : null;
  const together = file === null ? undefined : togetherOf(data);
  return { ...own, file, ...(together ? { together } : {}), outside: false, items, altKey: input.altKey, x: input.clientX, y: input.clientY };
}

/** Files from the computer, as a target is told of them (`items` only at the drop). */
function outsideOf(input: Input, items: readonly DroppedItem[] = []): Dragged {
  return { file: null, outside: true, items, altKey: input.altKey, x: input.clientX, y: input.clientY };
}

/** Something a target can read: its own item, a file's drag, the computer's files. */
const readable = (d: Dragged) => d.data !== undefined || d.file !== null || d.outside;

/** Where on `element` a drop lands now, as its hitbox says. */
function placeOf(hitbox: DragTarget['hitbox'], element: Element, input: Input): DropPlace {
  const box: DragHitbox | undefined = typeof hitbox === 'function' ? hitbox() : hitbox;
  if (!box) return NOWHERE;
  if (box === 'vertical' || box === 'horizontal') {
    const edge = extractClosestEdge(attachClosestEdge({}, { element, input, allowedEdges: box === 'vertical' ? ['top', 'bottom'] : ['left', 'right'] }));
    return { edge, instruction: null };
  }
  const instruction = extractInstruction(attachInstruction({}, { element, input, currentLevel: box.tree.level, indentPerLevel: box.tree.indent, mode: box.tree.mode }));
  return { edge: null, instruction };
}

const samePlace = (a: DropPlace | null, b: DropPlace | null) => (a === null || b === null ? a === b : a.edge === b.edge && JSON.stringify(a.instruction) === JSON.stringify(b.instruction));

/** The drags of one component's page part (`ctx.drag`), its own items' data kept apart by its id. */
export function pageDrag(owner: string): PageDrag {
  return {
    item(element, item: DragItem) {
      // What it carries as a drag starts: its data (a function asked then), the file (likewise); null for neither.
      const carried = (): Data | null => {
        const data = typeof item.data === 'function' ? (item.data as () => unknown)() : item.data;
        const file = typeof item.file === 'function' ? item.file() : item.file ?? null;
        if (data === undefined && file === null && !item.onFiles) return null;
        const together = file === null ? undefined : item.together?.();
        return { ...(data === undefined ? {} : { [ITEM]: { owner, data } }), ...(file === null ? {} : { kind: FILE_DRAG, path: file }), ...(together ? { together } : {}), ...(item.onFiles ? { [ON_FILES]: item.onFiles } : {}) };
      };
      return draggable({
        element,
        canDrag: () => carried() !== null,
        getInitialData: () => carried() ?? {},
        onGenerateDragPreview: ({ source, nativeSetDragImage }) => {
          const n = togetherOf(source.data)?.length ?? 0;
          if (n < 2) return;
          setCustomNativeDragPreview({ nativeSetDragImage, getOffset: pointerOutsideOfPreview({ x: '12px', y: '8px' }), render: ({ container }) => container.append(manyDragged(n)) });
        },
      });
    },

    target(element, target: DragTarget) {
      const accepts = (d: Dragged, where: DropPlace) => (target.accepts ? target.accepts(d, where) : readable(d));
      // Told where a drop would land while it is the innermost target taking the drag; null once it is not.
      let shown: DropPlace | null = null;
      const show = (where: DropPlace | null, d: Dragged | null) => {
        if (samePlace(where, shown)) return;
        shown = where;
        target.over?.(where, d);
      };
      /** The files it shows that this drag does something with, and what, where it does (1131). */
      const givenTo = (data: Data): { does: OnFiles; paths: readonly string[] } | null => {
        const does = data[ON_FILES] as OnFiles | undefined;
        const paths = does ? (target.files?.() ?? []).filter((p) => does.takes(p)) : [];
        return does && paths.length ? { does, paths } : null;
      };
      /** Marked by the page itself while such a drag is over it (style.css). */
      const mark = (on: boolean) => element.toggleAttribute('data-drop-on-files', on);
      const seen = (source: { data: Data }, location: Location) => {
        const where = innermost(location);
        const given = where && givenTo(source.data);
        mark(!!given);
        show(given ? null : where, draggedOf(owner, source.data, location.current.input));
      };
      const innermost = (location: Location) => (location.current.dropTargets[0]?.element === element ? (location.current.dropTargets[0].data[PLACE] as DropPlace) : null);
      const parts = [
        dropTargetForElements({
          element,
          canDrop: ({ source, input }) => {
            if (givenTo(source.data)) return true;
            const d = draggedOf(owner, source.data, input);
            return readable(d) && accepts(d, placeOf(target.hitbox, element, input));
          },
          getData: ({ input }) => ({ [PLACE]: placeOf(target.hitbox, element, input) }),
          getIsSticky: () => !!target.sticky,
          getDropEffect: ({ source }) => (givenTo(source.data) ? 'copy' : target.effect ?? 'move'),
          onDrag: ({ source, location }) => seen(source, location),
          onDropTargetChange: ({ source, location }) => seen(source, location),
          onDragLeave: () => {
            mark(false);
            show(null, null);
          },
          onDrop: ({ source, location }) => {
            const where = innermost(location);
            mark(false);
            show(null, null);
            const given = where && givenTo(source.data);
            if (given) given.does.drop(given.paths);
            else if (where) target.drop(draggedOf(owner, source.data, location.current.input), where);
          },
        }),
      ];
      if (target.outside) {
        parts.push(
          dropTargetForExternal({
            element,
            canDrop: ({ source, input }) => containsFiles({ source }) && accepts(outsideOf(input), placeOf(target.hitbox, element, input)),
            getData: ({ input }) => ({ [PLACE]: placeOf(target.hitbox, element, input) }),
            getIsSticky: () => !!target.sticky,
            getDropEffect: () => target.effect ?? 'copy',
            onDrag: ({ location }) => show(innermost(location), outsideOf(location.current.input)),
            onDropTargetChange: ({ location }) => show(innermost(location), outsideOf(location.current.input)),
            onDragLeave: () => show(null, null),
            onDrop: ({ source, location }) => {
              const where = innermost(location);
              show(null, null);
              // Taken now, while the drop goes on: whether each is a folder is known only meanwhile.
              if (where) target.drop(outsideOf(location.current.input, droppedItems(source.items)), where);
            },
          }),
        );
      }
      const stop = combine(...parts);
      return () => {
        mark(false);
        show(null, null);
        stop();
      };
    },

    scroll(element) {
      return combine(autoScrollForElements({ element }), autoScrollForExternal({ element }));
    },

    onDrag(fn) {
      const tell = (phase: 'start' | 'move' | 'end', source: { data: Data }, location: Location, dropped = false) => {
        const dragged = draggedOf(owner, source.data, location.current.input);
        if (readable(dragged)) fn({ phase, dragged, dropped });
      };
      return monitorForElements({
        onDragStart: ({ source, location }) => tell('start', source, location),
        onDrag: ({ source, location }) => tell('move', source, location),
        onDrop: ({ source, location }) => tell('end', source, location, location.current.dropTargets.length > 0),
      });
    },
  };
}
