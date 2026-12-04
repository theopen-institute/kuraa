// The folders closed in the tree, remembered for each workspace (decision 0128), and since 0379 kept with your
// settings (`ctx.you`, 0205): they follow you to your other devices, as you left them on the last, and a folder closed
// on one closes on another that has the workspace open. Kept by workspace id, each workspace a key of the file tree's
// settings for you, so that two devices folding in two workspaces at once lose neither (0379, the host merging a
// feature's settings key by key). Where the host does not keep your settings, `ctx.you` keeps them in this browser.
import { browserStorage, type FeatureClientContext } from '@kuraa/feature-kit/client';
import type { Folder } from './tree.js';

/** Where they are kept: the file tree's settings for you, or a stand-in in tests. */
export type FoldSettings = Pick<FeatureClientContext['you'], 'get' | 'set'>;

/** Where they were kept before 0379, in this browser alone: a stand-in in tests. */
export type FoldStorage = Pick<Storage, 'getItem' | 'removeItem'>;
const browser = (): FoldStorage => {
  const s = browserStorage().local;
  return { getItem: (k) => s.get(k), removeItem: (k) => s.remove(k) };
};
/** Before 0379: `kuraa:files-collapsed:<workspace name>`. */
const oldKey = (workspaceName: string) => `kuraa:files-collapsed:${workspaceName}`;

let shownBefore = false;
/**
 * Whether this is the first time the tree is shown on this page: the app opened again, whose open document's folders
 * are left as they were kept (0128), not opened to show it. True once.
 */
export function firstShown(): boolean {
  const first = !shownBefore;
  shownBefore = true;
  return first;
}

/** The most kept in all, as JSON: under what the host takes of a feature's settings for you (64 KB). */
const MOST = 60_000;

const paths = (v: unknown): string[] | null => (Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string') : null);

/** What was kept in this browser before 0379, if anything. */
function before(workspaceName: string, store: FoldStorage | null): string[] | null {
  try {
    const v = paths(JSON.parse(store?.getItem(oldKey(workspaceName)) ?? 'null'));
    return v?.length ? v : null;
  } catch {
    return null;
  }
}

/**
 * The folders last left closed in a workspace, on any device of yours (none where nothing is kept). Where your
 * settings have none for it yet, what this browser kept before (0379) is taken into them, once they have it.
 */
export function readFolds(you: FoldSettings, workspaceId: string | undefined, workspaceName: string, store: FoldStorage | null = browser()): Set<string> {
  if (workspaceId === undefined) return new Set();
  const settings = you.get();
  const kept = paths(settings[workspaceId]);
  if (kept) return new Set(kept);
  const old = before(workspaceName, store);
  if (!old) return new Set();
  // Taken in: kept by id from now on (an empty list where all are open, so it is never taken in again). The browser's
  // key is left: where your settings are not kept by the host yet (it has not answered), it is taken in again there.
  you.set({ ...settings, [workspaceId]: old });
  return new Set(old);
}

/** The folders closed in a workspace as your settings have them now, or null where they have none for it. */
export function foldsIn(settings: Record<string, unknown>, workspaceId: string | undefined): Set<string> | null {
  const kept = workspaceId === undefined ? null : paths(settings[workspaceId]);
  return kept ? new Set(kept) : null;
}

/** Every folder path in a tree. */
function folderPaths(root: Folder, out = new Set<string>()): Set<string> {
  for (const f of root.folders.values()) {
    out.add(f.path);
    folderPaths(f, out);
  }
  return out;
}

/**
 * The folders to keep closed in a workspace: those no longer in the tree (deleted, or moved away by someone else) let
 * go of, so what is kept does not grow; but not while the tree is still empty, before its files have come.
 */
export function foldsToKeep(collapsed: ReadonlySet<string>, tree: Folder): string[] {
  const empty = tree.folders.size === 0 && tree.files.length === 0;
  const exist = folderPaths(tree);
  return [...collapsed].filter((p) => empty || exist.has(p)).sort();
}

/**
 * Keep the folders closed in a workspace with your settings, an empty list where all are open. Other workspaces' are
 * kept as they are, but where all of it would be more than the host keeps: then those of other workspaces go, those
 * with none closed first, so that this one's is kept.
 */
export function saveFolds(you: FoldSettings, workspaceId: string | undefined, kept: string[]): void {
  if (workspaceId === undefined) return;
  const settings = you.get();
  if (JSON.stringify(paths(settings[workspaceId])) === JSON.stringify(kept)) return;
  const next: Record<string, unknown> = { ...settings, [workspaceId]: kept };
  const others = Object.keys(next).filter((k) => k !== workspaceId).sort((a, b) => (paths(next[a])?.length ?? 0) - (paths(next[b])?.length ?? 0));
  while (JSON.stringify(next).length > MOST && others.length) delete next[others.shift()!];
  if (JSON.stringify(next).length > MOST) return;
  you.set(next as Parameters<FoldSettings['set']>[0]);
}
