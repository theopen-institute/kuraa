// A page part's file drags (0424: `ctx.files.dragFile`, `ctx.files.dropTarget`), built on its drags (0426 H4:
// `ctx.drag`, pageDrags.ts), the page's one copy of Pragmatic drag and drop (0161): a handle is an item carrying a file
// alone, a target one taking files alone. What is dragged is a file's drag as the file tree's rows make one
// (`{ kind: FILE_DRAG, path }`), so the main area's panes take it (0178), and the editor's ⌥-drop (0182).
import type { Dragged, FileDrag, FileDropTarget, PageDrag } from '@kuraa-writer/page-kit';

/** The file a drag carries, as a file target is told of it; else null. */
const fileDragOf = (d: Dragged): FileDrag | null => (d.file === null ? null : { path: d.file, ...(d.together ? { together: d.together } : {}), altKey: d.altKey, x: d.x, y: d.y });

/** An element made a handle for dragging a workspace file or folder (a function's path asked as the drag starts). */
export function dragFile(drag: PageDrag, element: HTMLElement, path: string | (() => string | null)): () => void {
  return drag.item(element, { file: path });
}

/** An element made a target for workspace files dragged within the page: told as one it takes comes over it, and dropped. */
export function fileDropTarget(drag: PageDrag, element: HTMLElement, target: FileDropTarget): () => void {
  return drag.target(element, {
    accepts: (d) => {
      const file = fileDragOf(d);
      return file !== null && (target.accepts?.(file) ?? true);
    },
    effect: target.effect ?? 'move',
    over: (where) => target.over?.(where !== null),
    drop: (d) => {
      const file = fileDragOf(d);
      if (file) target.drop(file);
    },
  });
}
