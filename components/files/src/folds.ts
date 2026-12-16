// The folders closed in the tree, remembered for each workspace (decision 0128), and since 0379 kept with your
// settings (`ctx.you`, 0205): they follow you to your other devices, as you left them on the last, and a folder closed
// on one closes on another that has the workspace open. Kept by workspace id, each workspace a key of the file tree's
// settings for you, so that two devices folding in two workspaces at once lose neither (0379, the host merging a
// feature's settings key by key). Where the host does not keep your settings, `ctx.you` keeps them in this browser.
import type { PageContext } from '@kuraa-writer/page-kit';
import type { Folder } from './tree.js';

/** Where they are kept: the file tree's settings for you, or a stand-in in tests. */
export type FoldSettings = Pick<PageContext['you'], 'get' | 'set'>;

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

/** The folders last left closed in a workspace, on any device of yours (none where nothing is kept). */
export function readFolds(you: FoldSettings, workspaceId: string | undefined): Set<string> {
  return foldsIn(you.get(), workspaceId) ?? new Set();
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
 * The folders seen in a workspace's trees as this page has had them (`seen`, added to here), so that a fold is let go
 * of only once its folder has been seen and is gone.
 */
export function folderSeen(seen: Set<string>, tree: Folder): void {
  for (const p of folderPaths(tree)) seen.add(p);
}

/**
 * The folders to keep closed in a workspace: those no longer in the tree (deleted, or moved away by someone else) let
 * go of, so what is kept does not grow; but only those this page has seen in it (`seen`, folderSeen) and seen go. A
 * tree is not always whole: while a workspace opens on a phone its list leaves its spaces' files out (0741), and
 * the folds of every folder not in it were let go of by a fold made then, kept so on every device of yours (0857).
 */
export function foldsToKeep(collapsed: ReadonlySet<string>, tree: Folder, seen: ReadonlySet<string>): string[] {
  const exist = folderPaths(tree);
  return [...collapsed].filter((p) => exist.has(p) || !seen.has(p)).sort();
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
