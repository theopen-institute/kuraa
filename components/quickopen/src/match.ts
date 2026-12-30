// Which files a few typed letters mean (0157): fuzzysort, as editors' "go to file" match, by a document's title, a
// file's name and its path. The letters need only come in order (qo finds QuickOpen), words in any order, accents
// not minded (cafe finds Café); the best first.
import fuzzysort from 'fuzzysort';
import type { NavigationFile, PaletteCommand } from '@kuraa-writer/page-kit';

/** The most files listed. */
export const MAX_LISTED = 50;

interface Candidate {
  path: string;
  title: string | null;
  name: string;
  icon?: string;
}

export interface Listed {
  path: string;
  /** A document's title, or one given another file, else the file's name. */
  shown: string;
  /** The characters of `shown` matched, by index. */
  shownAt: number[];
  /** Where it is: its path. */
  where: string;
  whereAt: number[];
  /** A document's own icon (0413), if it has one. */
  icon?: string;
  /** Listed among the files opened lately (0955), before anything is typed. */
  recent?: boolean;
}

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/**
 * The files the query matches, best first; without a query, those opened lately first (`recent`, most recent first,
 * 0955), then the rest by what they are shown as. At most MAX_LISTED.
 */
export function find(files: readonly NavigationFile[], query: string, recent: readonly string[] = []): Listed[] {
  const all: Candidate[] = files.map((f) => ({ path: f.path, title: (f.title || f.called)?.trim() || null, name: nameOf(f.path), icon: f.icon }));
  const q = query.trim();
  if (!q) {
    const listed = (c: Candidate): Listed => ({ path: c.path, shown: c.title ?? c.name, shownAt: [], where: c.path, whereAt: [], icon: c.icon });
    const byPath = new Map(all.map((c) => [c.path, c]));
    const lately = [...new Set(recent)].flatMap((p) => {
      const c = byPath.get(p);
      return c ? [{ ...listed(c), recent: true }] : [];
    });
    const rest = all
      .filter((c) => !lately.some((l) => l.path === c.path))
      .map(listed)
      .sort((a, b) => a.shown.localeCompare(b.shown) || a.path.localeCompare(b.path));
    return [...lately, ...rest].slice(0, MAX_LISTED);
  }
  // Every match, however weak, is listed (the letters were all there, in order): the best come first.
  return fuzzysort.go(q, all, { keys: ['title', 'name', 'path'], limit: MAX_LISTED, threshold: 0 }).map((r) => {
    const [title, name, path] = r;
    const c = r.obj;
    return {
      path: c.path,
      shown: c.title ?? c.name,
      shownAt: [...((c.title ? title : name)?.indexes ?? [])],
      where: c.path,
      whereAt: [...(path?.indexes ?? [])],
      icon: c.icon,
    };
  });
}

/** A command listed (0192): what it is called, the letters matched, and whose it is. */
export interface ListedCommand {
  command: PaletteCommand;
  shownAt: number[];
}

/**
 * The commands the query (after `>`) matches, best first, by their names and whose they are; without a query, all of
 * them, as they were given (the core's first). One listed but not to be done now (0909: the open workspace) is left out.
 */
export function findCommands(commands: readonly PaletteCommand[], query: string): ListedCommand[] {
  const q = query.trim();
  const doable = commands.filter((c) => !c.disabled);
  if (!q) return doable.map((command) => ({ command, shownAt: [] }));
  return fuzzysort.go(q, doable, { keys: ['label', 'group'], threshold: 0 }).map((r) => ({ command: r.obj, shownAt: [...(r[0]?.indexes ?? [])] }));
}

/** A heading of the open document: its depth, its words, and where it starts. */
export interface Heading {
  level: number;
  text: string;
  pos: number;
}

/** A heading listed, and the letters matched. */
export interface ListedHeading {
  heading: Heading;
  shownAt: number[];
}

/** The headings the query (after `#`) matches, best first; without a query, all of them, as they come in the document. */
export function findHeadings(headings: readonly Heading[], query: string): ListedHeading[] {
  const q = query.trim();
  if (!q) return headings.map((heading) => ({ heading, shownAt: [] }));
  return fuzzysort.go(q, headings, { key: 'text', threshold: 0 }).map((r) => ({ heading: r.obj, shownAt: [...r.indexes] }));
}

/** A text in parts, each matched or not. */
export function parts(text: string, at: readonly number[]): { text: string; matched: boolean }[] {
  const hit = new Set(at);
  const out: { text: string; matched: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const matched = hit.has(i);
    const last = out[out.length - 1];
    if (last && last.matched === matched) last.text += text[i];
    else out.push({ text: text[i]!, matched });
  }
  return out;
}
