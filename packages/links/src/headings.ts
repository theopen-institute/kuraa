// Headings a link may go to (0182: `doc:k7f3q2#the-harbour`): each by its identifier as pandoc gives it (its own,
// `{#harbour}`, else one made from its words, as pandoc's auto_identifiers makes it), its words, and its line in the
// file. A heading reworded keeps the links to it: the identifier it had is kept as another name for the one it has
// now (an alias), worked out on each device from the versions it sees, never written into any document.
import type { Node as PMNode } from 'prosemirror-model';

export interface Heading {
  /** Its identifier, as pandoc gives it. */
  anchor: string;
  /** Its words. */
  text: string;
  level: number;
  /** Whether the identifier is its own (`{#…}`), not made from its words. */
  own: boolean;
  /** Its line in the file (1 the first), where it could be found; null where not. */
  line: number | null;
}

/** An identifier made from words, as pandoc's auto_identifiers makes one (Pandoc's Markdown, not GitHub's). */
export function pandocIdentifier(words: string): string {
  const kept = words
    .split('')
    .filter((c) => /[\p{L}\p{N}_\-. \t\n]/u.test(c))
    .join('')
    .replace(/[ \t\n]+/g, '-')
    .toLocaleLowerCase();
  const first = kept.search(/\p{L}/u);
  return first < 0 ? 'section' : kept.slice(first);
}

/** The lines of ATX and setext headings in a Markdown text, in order, outside fenced code (1 the first line). */
function headingLines(text: string): number[] {
  const lines = text.split(/\r?\n/);
  const out: number[] = [];
  let fence: string | null = null;
  let header = /^\uFEFF?---\s*$/.test(lines[0] ?? '');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (header) {
      if (i > 0 && /^(---|\.\.\.)\s*$/.test(line)) header = false;
      continue;
    }
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (f && (!fence || (f[0] === fence[0] && f.length >= fence.length))) {
      fence = fence ? null : f;
      continue;
    }
    if (fence) continue;
    if (/^\s{0,3}#{1,6}(\s|$)/.test(line)) out.push(i + 1);
    else if (line.trim() && /^\s{0,3}(=+|-+)\s*$/.test(lines[i + 1] ?? '') && !/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) out.push(i + 1);
  }
  return out;
}

/** A document's headings (its parsed `doc`, and its `text` for their lines), as a link names them. */
export function headingsOf(doc: PMNode, text: string): Heading[] {
  const found: Omit<Heading, 'line'>[] = [];
  const used = new Map<string, number>();
  doc.descendants((node) => {
    if (node.type.name !== 'heading') return true;
    const own = /(?:^|[\s{])#([^\s}]+)/.exec(String(node.attrs.attrs ?? ''))?.[1];
    const words = node.textContent.trim();
    let anchor = own ?? pandocIdentifier(words);
    if (!own) {
      // As pandoc does, a second of the same name numbered.
      const n = used.get(anchor) ?? 0;
      used.set(anchor, n + 1);
      if (n > 0) anchor = `${anchor}-${n}`;
    }
    found.push({ anchor, text: words, level: Number(node.attrs.level) || 1, own: own !== undefined });
    return false;
  });
  const lines = headingLines(text);
  return found.map((h, i) => ({ ...h, line: lines.length === found.length ? lines[i]! : null }));
}

/**
 * Headings reworded between two versions of a document, as [the identifier it had, the one it has now]: where it has
 * as many headings as it had, each at its level, one whose identifier was made from its words and is now another.
 */
export function reworded(before: readonly Heading[], after: readonly Heading[]): [string, string][] {
  if (before.length !== after.length) return [];
  const out: [string, string][] = [];
  for (let i = 0; i < before.length; i++) {
    const b = before[i]!;
    const a = after[i]!;
    if (b.level !== a.level) return [];
    if (!b.own && b.anchor !== a.anchor && !after.some((h) => h.anchor === b.anchor)) out.push([b.anchor, a.anchor]);
  }
  return out;
}

/** A heading's identifier as it is now: as named, or followed through what it was renamed to; null where none is there. */
export function anchorNow(anchor: string, headings: readonly { anchor: string }[], aliases: { [from: string]: string } = {}): string | null {
  let at = anchor;
  for (let i = 0; i < 20; i++) {
    if (headings.some((h) => h.anchor === at)) return at;
    const next = aliases[at];
    if (!next || next === at) return null;
    at = next;
  }
  return null;
}

/** Each document's headings, and what its headings were renamed from (aliases), as this device has seen them change. */
export class HeadingBook {
  private readonly byPath = new Map<string, Heading[]>();
  private aliases: { [path: string]: { [from: string]: string } } = {};

  constructor(saved?: unknown) {
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) this.aliases = saved as { [path: string]: { [from: string]: string } };
  }

  /** A document's headings as they are now (null: none to keep, or it is gone): any reworded since kept as aliases. Whether its aliases changed. */
  note(path: string, now: Heading[] | null): boolean {
    const was = this.byPath.get(path);
    if (now === null) {
      this.byPath.delete(path);
      return false;
    }
    this.byPath.set(path, now);
    const renamed = was ? reworded(was, now) : [];
    if (!renamed.length) return false;
    this.aliases[path] = { ...this.aliases[path], ...Object.fromEntries(renamed) };
    return true;
  }

  move(from: string, to: string, folder: boolean): void {
    const moved = (p: string) => (p === from ? to : folder && p.startsWith(`${from}/`) ? `${to}${p.slice(from.length)}` : null);
    for (const [p, h] of [...this.byPath]) {
      const next = moved(p);
      if (next) {
        this.byPath.delete(p);
        this.byPath.set(next, h);
      }
    }
    for (const p of Object.keys(this.aliases)) {
      const next = moved(p);
      if (next) {
        this.aliases[next] = this.aliases[p]!;
        delete this.aliases[p];
      }
    }
  }

  remove(path: string, folder: boolean): void {
    const gone = (p: string) => p === path || (folder && p.startsWith(`${path}/`));
    for (const p of [...this.byPath.keys()]) if (gone(p)) this.byPath.delete(p);
    for (const p of Object.keys(this.aliases)) if (gone(p)) delete this.aliases[p];
  }

  clear(): void {
    this.byPath.clear();
  }

  of(path: string): Heading[] | null {
    return this.byPath.get(path) ?? null;
  }

  aliasesOf(path: string): { [from: string]: string } {
    return this.aliases[path] ?? {};
  }

  /** The aliases kept, to keep on this device (the feature's store). */
  saved(): { [path: string]: { [from: string]: string } } {
    return this.aliases;
  }
}
