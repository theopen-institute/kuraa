// Which document carries which id (0179), as this device's documents say: worked
// out from their headers, kept up to date from what changes, never kept in the
// workspace. Pure, for the host half and its tests.
import type { IdLookup } from './contract.js';

export class DocumentIds {
  private readonly byPath = new Map<string, string>();

  /** A document's id as its header now says (null: none, or it is gone). Whether anything changed. */
  set(path: string, id: string | null): boolean {
    if ((this.byPath.get(path) ?? null) === id) return false;
    if (id === null) this.byPath.delete(path);
    else this.byPath.set(path, id);
    return true;
  }

  /** A file or folder renamed or moved (what was in a folder goes with it). Whether anything changed. */
  move(from: string, to: string, folder: boolean): boolean {
    let changed = false;
    for (const [path, id] of [...this.byPath]) {
      const inside = folder && path.startsWith(`${from}/`);
      if (path !== from && !inside) continue;
      this.byPath.delete(path);
      this.byPath.set(inside ? `${to}${path.slice(from.length)}` : to, id);
      changed = true;
    }
    return changed;
  }

  /** A file or folder deleted (what was in a folder with it). Whether anything changed. */
  remove(path: string, folder: boolean): boolean {
    let changed = false;
    for (const p of [...this.byPath.keys()]) {
      if (p === path || (folder && p.startsWith(`${path}/`))) changed = this.byPath.delete(p) || changed;
    }
    return changed;
  }

  /** Forget every document (before reading them all again). */
  clear(): void {
    this.byPath.clear();
  }

  idOf(path: string): string | null {
    return this.byPath.get(path) ?? null;
  }

  /**
   * Where each id is. Where several documents carry one (a copy made outside
   * the app), `first` says which a link goes to (by default the first by path,
   * so every device that holds the same files agrees).
   */
  lookup(first: (paths: string[]) => string = (paths) => paths[0]!): IdLookup {
    const paths = new Map<string, string[]>();
    for (const [path, id] of this.byPath) paths.set(id, [...(paths.get(id) ?? []), path]);
    const out: IdLookup = { ids: {}, twice: {} };
    for (const [id, all] of [...paths].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      all.sort();
      const chosen = all.length > 1 ? first(all) : all[0]!;
      out.ids[id] = chosen;
      if (all.length > 1) out.twice[id] = [chosen, ...all.filter((p) => p !== chosen)];
    }
    return out;
  }
}
