// `platform.trash` (0541): the system's Trash. A file for each point since 0792 R7; the kit's entry gives them all.

/**
 * The system's Trash (0541: the Trash on a Mac, the Recycle Bin on Windows, the freedesktop trash on Linux), the app's
 * own: a file or folder moved there, for the person to take back from it as they take back anything else. The host's
 * side only: where a device offers none, the host keeps what it puts away itself.
 */
export interface TrashService {
  /** The file or folder at this absolute path moved to the Trash; thrown where it could not be. */
  put(path: string): Promise<void>;
}
