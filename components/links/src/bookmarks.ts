// Bookmarks (0210): documents and web pages kept to hand, a document's own (in
// its header, `kuraa-bookmarks`, Kuraa's own field, 0207: only its own header changes) and the workspace's (one
// file at its top, `.kuraa-bookmarks.yml`, hidden as every `.kuraa-` file is). A
// document is bookmarked by its id (`doc:k7f3q2`, 0182), so a bookmark never
// breaks as it is moved or renamed and never needs writing again, or a heading in it by both (`doc:k7f3q2#the-harbour`,
// 1118), as a link to one is; one that may
// not be given an id, by its path. Pure: read on the host and in the page.
import { parse, stringify } from 'yaml';
import { DOC_SCHEME, documentLinkOf } from '@kuraa-writer/feature-kit/workspace';

/** The header field a document's bookmarks are kept in: Kuraa's own (0207), so a writer's own `bookmarks` is never taken for it. */
export const BOOKMARKS_FIELD = 'kuraa-bookmarks';
/** The workspace's bookmarks. */
export const PROJECT_BOOKMARKS = '.kuraa-bookmarks.yml';

/** What a bookmark is: a document (or a heading in it) by its id, a web address (or mail), or a document by its path (in the workspace). */
export type BookmarkKind = 'doc' | 'web' | 'path';

const WEB = /^(https?:\/\/[^\s]+|mailto:[^\s]+)$/i;

/** What kind of bookmark a string is; null where it cannot be one. */
export function bookmarkKind(b: string): BookmarkKind | null {
  if (b.startsWith(DOC_SCHEME)) return documentLinkOf(b) ? 'doc' : null;
  if (WEB.test(b)) return 'web';
  if (/^[a-z][a-z0-9+.-]*:/i.test(b) || b.startsWith('/') || b.split('/').some((s) => s === '..' || s === '.' || s === '')) return null;
  return 'path';
}

/** Bookmarks as a header or the file has them: a list of strings (or one), each once, those that cannot be one left out. */
export function readBookmarks(v: unknown): string[] {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
  const out: string[] = [];
  for (const x of list) {
    const b = typeof x === 'string' ? x.trim() : '';
    if (b && bookmarkKind(b) && !out.includes(b)) out.push(b);
  }
  return out;
}

/** The workspace's bookmarks from its file's text: a list (or `bookmarks:` holding one); none where it cannot be read. */
export function readBookmarksFile(text: string | null): string[] {
  if (!text) return [];
  try {
    const v = parse(text) as unknown;
    // (Its own key, not a header's field: `bookmarks`.)
    return readBookmarks(v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>).bookmarks : v);
  } catch {
    return [];
  }
}

/** The workspace's bookmarks as its file keeps them: a list, said what it is at its top. */
export function writeBookmarksFile(list: readonly string[]): string {
  return `# The workspace's bookmarks (Kuraa's inspector): documents by their id (doc:…), web pages by their address.\n${stringify(readBookmarks([...list]))}`;
}

/** What is typed to bookmark, as a bookmark, where it is a web address or a `doc:` one (a title is looked up instead). */
export function typedBookmark(text: string): string | null {
  const t = text.trim();
  if (/^www\./i.test(t)) return `https://${t}`;
  const kind = bookmarkKind(t);
  return kind === 'web' || kind === 'doc' ? t : null;
}

/** A web address as a bookmark shows it: without its scheme and a `www.`, and a last slash. */
export const webText = (href: string): string => href.replace(/^mailto:/i, '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
