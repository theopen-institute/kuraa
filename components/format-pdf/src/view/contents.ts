// A PDF's contents (0357): its own bookmarks, as one list to go to a heading by.

/** A bookmark as pdf.js gives it (`getOutline`): its words, where it goes in the PDF, and those under it. */
export interface Bookmark {
  title: string;
  dest: string | unknown[] | null;
  items: Bookmark[];
}

/** A line of the contents as the view lists it. */
export interface ContentsLine {
  label: string;
  dest: string | unknown[];
  depth: number;
}

/** The most lines listed: a menu of more is no use, and a PDF may hold any number. */
export const MAX_LINES = 2000;

/** The contents, depth first; bookmarks that go nowhere in the PDF, or have no words, left out (those under them kept). */
export function contentsLines(outline: readonly Bookmark[] | null | undefined): ContentsLine[] {
  const lines: ContentsLine[] = [];
  const add = (items: readonly Bookmark[], depth: number) => {
    for (const b of items) {
      if (lines.length >= MAX_LINES) return;
      const label = b.title.replace(/\s+/g, ' ').trim();
      if (label && b.dest) lines.push({ label, dest: b.dest, depth });
      add(b.items, depth + 1);
    }
  };
  add(outline ?? [], 0);
  return lines;
}
