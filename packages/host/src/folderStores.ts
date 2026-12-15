// Folders given a key store of their own (decision 0709): a server's place for one of its people (a server device, 0170: a server
// made one of their devices), whose keys are sealed by that person's passkeys and so open only while they are there. Its
// signing and box keys, its settings key, its workspaces' device keys and its credentials (pairings, a backup's tokens)
// are kept as a device's own are where its app gives a key store (0576): each file keeps what it says but the secret,
// the secret in the store, named after the folder (`prefix`). The server gives the store while the server device runs, its vault
// key in hand, and takes it back as the server device stops, with the secrets this process held of it. Kept by this
// process's PersonStore (0792 R3: peers/base/personStore.ts), with the device's own key store.
import type { KeyStoreService } from '@kuraa-writer/platform-kit';
import { personStore, type FolderStore } from './peers/base/personStore.js';

export type { FolderStore };

/** `dir`'s keys kept in `store` from now on; null: given back (the server device stopped), its keys read from it no more. */
export function useFolderKeyStore(dir: string, store: KeyStoreService | null, o?: { prefix: string; log?: (m: string) => void }): void {
  personStore().useFolderKeyStore(dir, store, o);
}

/** The folder store `path` is kept under (the nearest folder given one), with its path from that folder; null where none. */
export function folderStoreOf(path: string): (FolderStore & { rel: string }) | null {
  return personStore().folderStoreOf(path);
}
