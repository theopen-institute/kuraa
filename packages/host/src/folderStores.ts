// Folders given a key store of their own (decision 0709): a server's place for one of its people (a server device, 0170: a server
// made one of their devices), whose keys are sealed by that person's passkeys and so open only while they are there. Its
// signing and box keys, its settings key, its workspaces' device keys and its credentials (pairings, a backup's tokens)
// are kept as a device's own are where its app gives a key store (0576): each file keeps what it says but the secret,
// the secret in the store, named after the folder (`prefix`). The server gives the store while the server device runs, its vault
// key in hand, and takes it back as the server device stops, with the secrets this process held of it.
import { isAbsolute, relative, resolve } from 'node:path';
import type { KeyStoreService } from '@kuraa-writer/platform-kit';

/** A folder's own key store: the folder, the store, and what its names begin with. */
export interface FolderStore {
  dir: string;
  store: KeyStoreService;
  /** What the names of its secrets begin with (`server device/<id>/`), so that no folder's is another's. */
  prefix: string;
  log: (m: string) => void;
}

const folders = new Map<string, FolderStore>();

/** `dir`'s keys kept in `store` from now on; null: given back (the server device stopped), its keys read from it no more. */
export function useFolderKeyStore(dir: string, store: KeyStoreService | null, o: { prefix: string; log?: (m: string) => void } = { prefix: '' }): void {
  const at = resolve(dir);
  if (!store) folders.delete(at);
  else folders.set(at, { dir: at, store, prefix: o.prefix, log: o.log ?? (() => undefined) });
}

/** The folder store `path` is kept under (the nearest folder given one), with its path from that folder; null where none. */
export function folderStoreOf(path: string): (FolderStore & { rel: string }) | null {
  if (!folders.size) return null;
  const at = resolve(path);
  let found: (FolderStore & { rel: string }) | null = null;
  for (const f of folders.values()) {
    const rel = relative(f.dir, at);
    if (rel.startsWith('..') || isAbsolute(rel)) continue;
    if (!found || f.dir.length > found.dir.length) found = { ...f, rel };
  }
  return found;
}
