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

/**
 * Your own saved searches (1117), kept in Search's settings for you: each a key of its own there, its workspace's id
 * and its name, so that one saved on each of two computers of yours at once are both kept.
 */
const ownKey = (workspace: string, name: string) => `${workspace}/${name}`;
/** Those of a workspace among Search's settings for you, by name. */
export function ownSaved(settings: { readonly [key: string]: unknown }, workspace: string): SavedSearch[] {
  const prefix = ownKey(workspace, '');
  return Object.entries(settings)
    .flatMap(([key, query]) => (key.startsWith(prefix) ? (savedSearch({ name: key.slice(prefix.length), query }) ?? []) : []))
    .sort((a, b) => a.name.localeCompare(b.name));
}
/** Those settings with one of a workspace's saved, in place of one of its name (`query` null: taken away). */
export function withOwn<T>(settings: { readonly [key: string]: T }, workspace: string, name: string, query: string | null): { [key: string]: T | string } {
  const prefix = ownKey(workspace, '');
  const rest = Object.entries(settings).filter(([key]) => !(key.startsWith(prefix) && sameName(key.slice(prefix.length), name)));
  return { ...Object.fromEntries(rest), ...(query === null ? {} : { [ownKey(workspace, name)]: query }) };
}

/** A query as compared with another: its spaces made one. */
export const sameQuery = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();
