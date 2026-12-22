// Files a component reads and writes in a workspace itself (.kuraa/run.json, a package manifest, renv.lock), confined
// as the host confines every workspace path (1000 R3: the kernel's ConfinedPaths, built into the contract): never
// outside the workspace, never in .git (nor a repository's inside it), never through a symbolic link (anyone who can
// change the workspace could make one point anywhere on this computer: 0037), and the file opened checked to be the one
// the path names. Written whole or not at all, as the host writes (writeAtomic). A path refused throws a PathRefused
// (`status` 400, or 403 for a link); a file not there, ENOENT.
//
// Writing a workspace file here writes it beside the host's queue: an engine's package manager writes its manifest
// through PackageContext.write, in the host's turn, and commits it there.
import { confinedTo } from '@kuraa-writer/kernel/workspace-paths';

/** A workspace file's bytes, never through a link (ENOENT if it is not there). */
export async function readWorkspaceFile(root: string, rel: string): Promise<Buffer> {
  return confinedTo(root).readBytes(rel);
}

/** readWorkspaceFile, for code that cannot wait. */
export function readWorkspaceFileSync(root: string, rel: string): Buffer {
  return confinedTo(root).readBytesSync(rel);
}

/** Write a workspace file whole, making its folders, never through a link. */
export async function writeWorkspaceFile(root: string, rel: string, data: string | Uint8Array): Promise<void> {
  await confinedTo(root).write(rel, data);
}
