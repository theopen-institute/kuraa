// Which document carries which id (0182), as this device's documents say: worked
// out from their headers, kept up to date from what changes, never kept in the
// workspace. Pure, for the host half and its tests.
import type { IdLookup } from './contract.js';

/** What a document's header says: its id, and its title (null: none). */
export interface Carried {
  id: string;
  title: string | null;
}

export class DocumentIds {
  private readonly byPath = new Map<string, Carried>();

  /** A document's id and title as its header now says (null: no id, or it is gone). Whether anything changed. */
  set(path: string, carried: Carried | null): boolean {
    const was = this.byPath.get(path) ?? null;
    if (was?.id === carried?.id && was?.title === carried?.title) return false;
    if (carried === null) this.byPath.delete(path);
    else this.byPath.set(path, { id: carried.id, title: carried.title });
    return true;
  }

  /** A file or folder renamed or moved (what was in a folder goes with it). Whether anything changed. */
  move(from: string, to: string, folder: boolean): boolean {
    let changed = false;
    for (const [path, carried] of [...this.byPath]) {
      const inside = folder && path.startsWith(`${from}/`);
      if (path !== from && !inside) continue;
      this.byPath.delete(path);
      this.byPath.set(inside ? `${to}${path.slice(from.length)}` : to, carried);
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
    return this.byPath.get(path)?.id ?? null;
  }

  /**
   * Where each id is. Where several documents carry one (a copy made outside
   * the app), `first` says which a link goes to (by default the first by path,
   * so every device that holds the same files agrees).
   */
  lookup(first: (paths: string[]) => string = (paths) => paths[0]!): IdLookup {
    const paths = new Map<string, string[]>();
    const out: IdLookup = { ids: {}, titles: {}, twice: {} };
    for (const [path, { id, title }] of [...this.byPath].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      paths.set(id, [...(paths.get(id) ?? []), path]);
      out.titles[path] = title;
    }
    for (const [id, all] of [...paths].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      all.sort();
      const chosen = all.length > 1 ? first(all) : all[0]!;
      out.ids[id] = chosen;
      if (all.length > 1) out.twice[id] = [chosen, ...all.filter((p) => p !== chosen)];
    }
    return out;
  }
}
