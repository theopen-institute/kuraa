import { posix } from 'node:path';
import { Mount, PathView } from './code.js';
import '@kuraa-writer/feature-kit';
import 'node:stream';
import '@kuraa-writer/host-kit';

/** A workspace file's bytes, never through a link (ENOENT if it is not there). */
declare function readWorkspaceFile(root: string, rel: string): Promise<Buffer>;
/** readWorkspaceFile, for code that cannot wait. */
declare function readWorkspaceFileSync(root: string, rel: string): Buffer;
/** Write a workspace file whole, making its folders, never through a link. */
declare function writeWorkspaceFile(root: string, rel: string, data: string | Uint8Array): Promise<void>;

/**
 * Remove what is in a folder, keeping the folder: Podman on a Mac can see a
 * folder removed and made again moments later as missing. A folder closed to
 * its owner (`Sys.chmod("/scratch/a", "000")`) is opened first. Throws if
 * something in it cannot be removed even so.
 */
declare function emptyDir(dir: string): Promise<void>;
/**
 * A scratch folder, there and empty: `dir`, made if need be and emptied
 * (emptyDir). If it cannot be emptied (files that are not this user's to
 * remove), a fresh folder beside it, and that one's path: what code left behind
 * never stops the next process. Fresh folders made before are removed, as far
 * as they can be. One caller at a time for a folder.
 */
declare function emptiedDir(dir: string, empty?: (dir: string) => Promise<void>): Promise<string>;

/**
 * A program on PATH or in one of `dirs` (apps started from the macOS Dock get a short PATH), found as `which`
 * finds one: a file that may be run (on Windows, with one of PATHEXT's extensions); a path is taken if it is one.
 * Only in the folders listed: on Windows `which` looks in the current folder first, as cmd.exe does, which is
 * not where a program was asked for. Nor in a folder PATH names relatively (`.`, `bin`): that is the current folder
 * too (Kuraa 0968).
 */
declare function findExecutable(name: string, dirs?: string[]): string | null;
/**
 * A PathView over fixed folders inside, mapping host folders (and mounts) onto
 * them. The longest folder that holds a path wins (scratch may lie inside the
 * workspace on the host), and a path that climbs out of every folder with `..`
 * is refused: a process names paths for the host to read. Host paths follow the
 * host's rules (`hostPaths`; on Windows C:\… with backslashes), paths inside
 * are POSIX.
 */
declare function mappedView(host: {
    workspace: string;
    scratch: string;
    files: string;
}, inside: {
    workspace: string;
    scratch: string;
    files: string;
}, mounts?: Mount[], hostPaths?: typeof posix): PathView;

export { emptiedDir, emptyDir, findExecutable, mappedView, readWorkspaceFile, readWorkspaceFileSync, writeWorkspaceFile };
