// Saved searches (0220): searches kept under a name, the workspace's (one file at its top, `.kuraa-searches.yml`,
// hidden as every `.kuraa-` file is), each its query as typed, searched again each time it is used. Pure: read on the
// host and in the page. The file's own reading and writing: ./savedFile.ts.

/** A search kept under a name: what is typed in Search, words and conditions together. */
export interface SavedSearch {
  name: string;
  query: string;
}

/** The longest name and query kept. */
export const MAX_NAME = 120;
export const MAX_QUERY = 1000;

/** A saved search as given (by the file, or the page), cleaned: null where it has no name or no query. */
export function savedSearch(v: unknown): SavedSearch | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const { name, query } = v as { name?: unknown; query?: unknown };
  const n = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
  const q = typeof query === 'string' ? query.replace(/[\r\n]+/g, ' ').trim().slice(0, MAX_QUERY) : '';
  return n && q ? { name: n, query: q } : null;
}

/** Two names the same one: in any case. */
export const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0;

/** The list with a search saved: in place of one of the same name, else after the rest. */
export function withSaved(list: readonly SavedSearch[], s: SavedSearch): SavedSearch[] {
  const at = list.findIndex((o) => sameName(o.name, s.name));
  return at < 0 ? [...list, s] : list.map((o, i) => (i === at ? s : o));
}

/** The list without the search of this name. */
export const withoutSaved = (list: readonly SavedSearch[], name: string): SavedSearch[] => list.filter((o) => !sameName(o.name, name));

/** A query as compared with another: its spaces made one. */
export const sameQuery = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();
