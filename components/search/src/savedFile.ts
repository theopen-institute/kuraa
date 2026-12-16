// The workspace's saved searches' file (0220): `.kuraa-searches.yml`, read and written by Search's host half.
import { parse, stringify } from 'yaml';
import { sameName, savedSearch, type SavedSearch } from './saved.js';

/** The workspace's saved searches. */
export const SEARCHES_FILE = '.kuraa-searches.yml';

/**
 * The saved searches in the file's text, in its order, each name once (the first kept), those without a name or a
 * query left out; none for no file. Null where the text cannot be read as saved searches (left as it is: never
 * written over).
 */
export function readSaved(text: string | null): SavedSearch[] | null {
  if (text === null || !text.trim()) return [];
  let v: unknown;
  try {
    v = parse(text) as unknown;
  } catch {
    return null;
  }
  if (v === null || v === undefined) return [];
  // A list, or `searches:` holding one (an empty one for none); anything else is not saved searches.
  if (typeof v !== 'object') return null;
  if (!Array.isArray(v) && !('searches' in v)) return null;
  const list = Array.isArray(v) ? v : ((v as { searches?: unknown }).searches ?? []);
  if (!Array.isArray(list)) return null;
  const out: SavedSearch[] = [];
  for (const x of list) {
    const s = savedSearch(x);
    if (s && !out.some((o) => sameName(o.name, s.name))) out.push(s);
  }
  return out;
}

/** The file's text for these saved searches; null for none (no file). */
export function writeSaved(list: readonly SavedSearch[]): string | null {
  if (!list.length) return null;
  return `# Saved searches (Kuraa, 0220): each a name, and what is typed in Search to find it.\n${stringify({ searches: list.map((s) => ({ name: s.name, query: s.query })) })}`;
}
