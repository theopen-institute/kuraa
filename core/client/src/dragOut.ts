// Files dragged out of the page into other apps (0469): a workspace file's drag (a row of the sidebar's, of a set's),
// let go in the Finder, on the desktop or in a mail being written, copies the file there. Where the app around the page
// can give a drag files (`platform.dragOut`: the desktop app on a Mac) and the files are on this computer (the host
// opens files here, `opensFiles`): as the drag starts, the host is asked where the file is (writing its open text
// first), and the app is told; as it ends, told so. One of several chosen together takes them all (1113). Within the page the drag is the page's own, as before.
import { monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { FILE_DRAG } from '@kuraa-writer/page-kit';
import type { DragOutService } from '@kuraa-writer/platform-kit';

export interface DragsOut {
  /** The app's service, where it gives drags files and the workspace's files are on this computer; else null. */
  service(): DragOutService | null;
  /** Where a workspace file (or folder) is on this computer. */
  where(path: string): Promise<string>;
  /** What goes with a file or folder dragged, itself among them: the others chosen with it (0150, 1113). */
  draggedWith(path: string): string[];
}

/** Drags of workspace files followed for as long as the page is: returns how to stop. */
export function followDragsOut(o: DragsOut): () => void {
  // The drag under way (a number of its own), and the service told of its files, if it was.
  let drag = 0;
  let told: DragOutService | null = null;
  return monitorForElements({
    onDragStart: ({ source }) => {
      const path = source.data.kind === FILE_DRAG && typeof source.data.path === 'string' ? source.data.path : null;
      const out = path === null ? null : o.service();
      if (!out || path === null) return;
      const n = ++drag;
      // Told only while it is still this drag: never after its end, which would leave the files with the next one.
      void Promise.all(o.draggedWith(path).map((p) => o.where(p))).then(
        (all) => {
          if (drag !== n) return;
          out.carry(all);
          told = out;
        },
        () => undefined,
      );
    },
    onDrop: () => {
      drag++;
      told?.end();
      told = null;
    },
  });
}
