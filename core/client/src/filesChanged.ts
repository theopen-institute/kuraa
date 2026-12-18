// The workspace's files changed, told to what shows them (0881): the page follows each workspace's change feed once
// (workspaceTree.ts) and says here, by the host's address, that its files changed; a document's files
// (workspaceFiles.ts) pass it on to the editor, so that an image whose file was not there yet is looked for again.

const listeners = new Map<string, Set<() => void>>();

/** Told as the files of the workspace at `baseUrl` change; what it returns stops the telling. */
export function onFilesChanged(baseUrl: string, listener: () => void): () => void {
  let set = listeners.get(baseUrl);
  if (!set) listeners.set(baseUrl, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
    if (!set.size && listeners.get(baseUrl) === set) listeners.delete(baseUrl);
  };
}

/** The files of the workspace at `baseUrl` changed, as its feed said. */
export function filesChanged(baseUrl: string): void {
  for (const fn of [...(listeners.get(baseUrl) ?? [])]) {
    try {
      fn();
    } catch (e) {
      console.error('[kuraa] a listener for the files changing failed', e);
    }
  }
}
