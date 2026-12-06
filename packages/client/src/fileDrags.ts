// A page part's file drags (0424: `ctx.files.dragFile`, `ctx.files.dropTarget`), made with the page's one copy of
// Pragmatic drag and drop (0161): a component reaches it through its context, never by importing the library itself,
// whose drags it would see only while its copy is the page's. What is dragged is a file's drag as the file tree's rows
// make one (`{ kind: FILE_DRAG, path }`), so the main area's panes take it (0178), and the editor's ⌥-drop (0182).
import { draggable, dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { FILE_DRAG, type FileDrag, type FileDropTarget } from '@kuraa-writer/feature-kit/client';

/** The file a drag of the page carries, where it carries one, as a drop target is told of it; else null. */
function fileDragOf(data: Record<string | symbol, unknown>, input: { altKey: boolean; clientX: number; clientY: number }): FileDrag | null {
  if (data.kind !== FILE_DRAG || typeof data.path !== 'string') return null;
  return { path: data.path, altKey: input.altKey, x: input.clientX, y: input.clientY };
}

/** An element made a handle for dragging a workspace file or folder (a function's path asked as the drag starts). */
export function dragFile(element: HTMLElement, path: string | (() => string | null)): () => void {
  const now = () => (typeof path === 'function' ? path() : path);
  return draggable({ element, canDrag: () => now() !== null, getInitialData: () => ({ kind: FILE_DRAG, path: now() }) });
}

/** An element made a target for workspace files dragged within the page: told as one it takes comes over it, and dropped. */
export function fileDropTarget(element: HTMLElement, target: FileDropTarget): () => void {
  let over = false;
  const set = (on: boolean) => {
    if (on === over) return;
    over = on;
    target.over?.(on);
  };
  const stop = dropTargetForElements({
    element,
    canDrop: ({ source, input }) => {
      const drag = fileDragOf(source.data, input);
      return drag !== null && (target.accepts?.(drag) ?? true);
    },
    getDropEffect: () => target.effect ?? 'move',
    onDragEnter: () => set(true),
    onDragLeave: () => set(false),
    onDrop: ({ source, location }) => {
      set(false);
      const drag = fileDragOf(source.data, location.current.input);
      if (drag) target.drop(drag);
    },
  });
  return () => {
    set(false);
    stop();
  };
}
