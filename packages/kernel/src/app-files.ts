// The app's own files in a workspace (0613 2G): which of its files are Kuraa's, not the writer's. Said once, here, for
// the host, the page and every component, which used to say it each their own way. Ordinary files all the same, for git
// and other tools; only no view shows them as the workspace's.
//
// - The workspace's own folder, `.kuraa` at the top (0014, 0189, 0195): its components, settings, bibliography, imports.
// - A file whose name begins `.kuraa-` in any folder (0093): about its folder, not in it (its order, a book's, a set's).
// - git's placeholder in a folder with nothing else in it, `.gitkeep` (0373): the folder's, not a file of its own; the
//   file list has it, so that the folder is there, and no view shows it.
//
// writeAtomic's temporary names (`.<name>.kuraa-tmp-<hex>`, 0338) are the host's alone: its file list never has them.

/** The workspace's own folder, at its top. @since feature-kit 6.1 */
export const APP_FOLDER = '.kuraa';

/** What a new folder holds, as git keeps no empty one: no view shows it. @since feature-kit 6.1 */
export const KEEP_FILE = '.gitkeep';

/** Whether a name is one of the app's files about its folder (0093: `.kuraa-order`, `.kuraa-compile.yml`). @since feature-kit 6.1 */
export const isAppName = (name: string): boolean => name.startsWith('.kuraa-');

/** Whether a path is the workspace's own folder or in it. @since feature-kit 6.1 */
export const inAppFolder = (path: string): boolean => path === APP_FOLDER || path.startsWith(`${APP_FOLDER}/`);

/**
 * Whether a path is the app's own: the workspace's folder or in it, or a file about its folder by its name. Not shown,
 * searched, ordered, compiled, offered to link to, imported or moved as the workspace's.
 * @since feature-kit 6.1
 */
export const isAppPath = (path: string): boolean => inAppFolder(path) || isAppName(path.slice(path.lastIndexOf('/') + 1));
