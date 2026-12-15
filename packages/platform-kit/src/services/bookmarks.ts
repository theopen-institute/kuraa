// `platform.bookmarks` (0700, step 3): bookmarks of folders. A file for each point since 0792 R7; the kit's entry gives them all.

/** Where a bookmark's folder is now (BookmarksService.resolve), and whether its bookmark is to be made again. */
export interface BookmarkFound {
  path: string;
  stale: boolean;
}

/**
 * Bookmarks of folders (0700 step 3: on a Mac, the system's bookmark data): a workspace's folder found again after the
 * person moved or renamed it on its disk, as the Finder finds an alias's original. The host's side only; where a device
 * offers none, the host asks the person where the folder went.
 */
export interface BookmarksService {
  /** A bookmark of the file or folder at this absolute path, as text to keep; thrown where none could be made. */
  make(path: string): Promise<string>;
  /** Where a bookmark's file or folder is now; null where it is gone (deleted, or on a disk not here). Never asks the person, nor mounts a disk. */
  resolve(bookmark: string): Promise<BookmarkFound | null>;
}
