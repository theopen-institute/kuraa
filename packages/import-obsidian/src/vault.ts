// A vault's files, and what a link in a note names, as Obsidian finds it
// (0195): a path from the vault's top, else from the note's folder, else a file
// of that name anywhere in the vault (a note by its name without `.md`), the
// nearest to the note first, then the shortest path. Plain functions over
// paths, for both halves.

export const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1);
export const dirName = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
export const extName = (p: string) => {
  const b = baseName(p);
  const dot = b.lastIndexOf('.');
  return dot > 0 ? b.slice(dot).toLowerCase() : '';
};
/** A file's name without its extension: a note's title. */
export const stemOf = (p: string) => {
  const b = baseName(p);
  const dot = b.lastIndexOf('.');
  return dot > 0 ? b.slice(0, dot) : b;
};

/** A note: a Markdown file. */
export const isNote = (p: string) => extName(p) === '.md';
/** What a vault hides: its settings (`.obsidian`), its trash, a git folder, any dotted file, a Mac's leavings. */
export const isHidden = (p: string) => p.split('/').some((s) => s.startsWith('.')) || p.startsWith('__MACOSX/');
export const IMAGE = /^\.(png|jpe?g|gif|webp|svg|bmp|avif|heic|tiff?)$/;

/** A path with `.` and `..` worked out; null where it goes above the vault. */
function normal(p: string): string | null {
  const out: string[] = [];
  for (const s of p.split('/')) {
    if (!s || s === '.') continue;
    if (s === '..') {
      if (!out.length) return null;
      out.pop();
    } else out.push(s);
  }
  return out.join('/');
}

export class Vault {
  private readonly all: Set<string>;
  private readonly lower = new Map<string, string>();
  /** Files by their name, lowercased: a note's with and without `.md`. */
  private readonly byName = new Map<string, string[]>();

  constructor(paths: Iterable<string>) {
    this.all = new Set(paths);
    for (const p of this.all) {
      this.lower.set(p.toLowerCase(), p);
      const names = [baseName(p).toLowerCase()];
      if (isNote(p)) names.push(stemOf(p).toLowerCase());
      for (const n of names) this.byName.set(n, [...(this.byName.get(n) ?? []), p]);
    }
  }

  has(p: string): boolean {
    return this.all.has(p);
  }

  /** The file a link from the note at `from` names (`Note`, `folder/Note`, `image.png`, `../a/b.md`), or null. */
  resolve(target: string, from: string): string | null {
    const t = target.trim().replace(/\\/g, '/');
    if (!t) return null;
    const exact = (p: string | null) => {
      if (p === null) return null;
      for (const c of [p, `${p}.md`]) {
        const hit = this.all.has(c) ? c : this.lower.get(c.toLowerCase());
        if (hit) return hit;
      }
      return null;
    };
    const absolute = t.startsWith('/') ? exact(normal(t)) : null;
    if (absolute) return absolute;
    const here = exact(normal(dirName(from) ? `${dirName(from)}/${t}` : t));
    if (here) return here;
    const top = exact(normal(t));
    if (top) return top;
    // By its name anywhere, a path's last part ending it (`b/Note` names `a/b/Note.md`).
    const name = baseName(t).toLowerCase();
    const tail = t.toLowerCase().replace(/^\/+/, '');
    const found = (this.byName.get(name) ?? []).filter((p) => {
      const l = p.toLowerCase();
      return !t.includes('/') || l.endsWith(`/${tail}`) || l.endsWith(`/${tail}.md`) || l === tail || l === `${tail}.md`;
    });
    if (!found.length) return null;
    const near = (p: string) => {
      // How many of the note's folders it shares, the more the nearer.
      const a = dirName(from).split('/');
      const b = dirName(p).split('/');
      let n = 0;
      while (n < a.length && n < b.length && a[n] === b[n]) n++;
      return n;
    };
    return [...found].sort((a, b) => near(b) - near(a) || a.split('/').length - b.split('/').length || a.localeCompare(b))[0]!;
  }
}
