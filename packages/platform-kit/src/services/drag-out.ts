// `platform.dragOut` (0469): files dragged out of the page into other apps. A file for each point since 0792 R7; the kit's entry gives them all.

/**
 * Files dragged out of the page into other apps (0469): the Finder, the desktop, a mail being written. A drag the page
 * began says, as it starts, the files of this computer it is of; let go of in another app, they are copied there, as
 * the system copies files dragged out of an app (never moved: they stay where they are). Within the page the drag is
 * the page's own, as before. Said and forgotten: nothing comes back.
 */
export interface DragOutService {
  /** The drag under way is of these files (or folders) of this computer, each by its full path. */
  carry(paths: string[]): void;
  /** The drag is over: it is of none. */
  end(): void;
}
