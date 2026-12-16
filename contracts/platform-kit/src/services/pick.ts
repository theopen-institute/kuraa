// `platform.pick` (0369, step 4): choosing files and folders. A file for each point since 0792 R7; the kit's entry gives them all.
import type { FileBytes } from './files.js';

/** A file the person chose: its name, its type, its bytes; where a folder's files were chosen, its path in it. */
export interface PickedFile {
  name: string;
  type: string;
  data: FileBytes;
  /** Its path within the folder chosen ('Project/Draft/1.rtf'), for a folder's files. */
  path?: string;
}

/** What a folder of this device's is chosen for, which the dialog says: a workspace, new workspaces, data, a component. */
export type FolderPurpose = 'open' | 'workspaces' | 'data' | 'component';

/**
 * Choosing (0369, step 4): files with the system's picker (a computer's dialog, an iPhone's Files), on every device;
 * a folder's files where the device can; a folder of this device's, by its path, where the app has a dialog for the
 * host on the device (the desktop app).
 */
export interface PickService {
  /**
   * Files the person chose, none (`[]`) where they chose none. `accept`: media types or name endings
   * ('application/json', '.json'); `multiple`: more than one.
   */
  files(o?: { accept?: string[]; multiple?: boolean }): Promise<PickedFile[]>;
  /** A folder's files, each with its path in it; none where the person chose none. Absent where the device cannot. */
  folderFiles?(): Promise<PickedFile[]>;
  /**
   * A folder of this device's, by its path, for the host on it (to open, to keep workspaces or data in, to add a
   * component from), with the system's dialog; null where none was chosen. Absent where the device has no such dialog
   * for this page (a browser; a joined host's page), where Kuraa's own folder picker (the host's folders) does.
   */
  folder?(purpose: FolderPurpose): Promise<string | null>;
}
