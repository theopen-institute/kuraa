// What a pane's tab is drawn by (a folder's view, a page, a shown file), kept so that a tab drawn again is not drawn
// anew (folderViews.ts, shownFiles.ts): the most recently used kept, the rest let go of (they were kept for the whole
// session, one for every folder, page and file ever shown). One let go of is made again if its tab is shown again.
export const MOUNTS_KEPT = 32;

/** What is kept under `key`, made the most recently used. */
export function cachedMount<V>(map: Map<string, V>, key: string): V | undefined {
  const v = map.get(key);
  if (v === undefined) return undefined;
  map.delete(key);
  map.set(key, v);
  return v;
}

/** Keep `v` under `key`, the most recently used; past `most`, the one used longest ago let go of. */
export function keepMount<V>(map: Map<string, V>, key: string, v: V, most = MOUNTS_KEPT): V {
  map.delete(key);
  map.set(key, v);
  while (map.size > most) map.delete(map.keys().next().value as string);
  return v;
}
