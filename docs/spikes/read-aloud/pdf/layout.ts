// Lines, columns and a reading order for a page, from pdf.js's items alone; and the order a tagged PDF's structure
// tree gives, where it has one.
import type { Item, Page } from './load.ts';

export interface Line {
  page: number;
  items: Item[];
  x0: number;
  x1: number;
  y: number; // baseline
  size: number; // the largest item's size
  text: string;
  /** Its rank in pdf.js's order on the page. */
  rank: number;
  /** Rotated text (arXiv's stamp in the margin, a sideways table). */
  rotated: boolean;
}

const rotatedItem = (it: Item) => it.rot;

/** A page's lines, in pdf.js's order: consecutive items, a new line where one ends (hasEOL) or the baseline moves. */
export function linesOf(page: Page, rot: Set<number> = new Set()): Line[] {
  const out: Line[] = [];
  let cur: Line | null = null;
  for (const it of page.items) {
    const visible = it.str.trim().length > 0;
    const sameLine = cur && Math.abs(it.y - cur.y) < Math.max(it.h, cur.size) * 0.6 && it.x >= cur.x1 - cur.size * 2;
    if (!cur || !sameLine) {
      if (visible) {
        cur = { page: page.n, items: [], x0: it.x, x1: it.x + it.w, y: it.y, size: it.h, text: '', rank: out.length, rotated: rot.has(it.index) || rotatedItem(it) };
        out.push(cur);
      } else {
        // An empty item (pdf.js gives one at many paragraph starts) or a space between lines: kept with the line before.
        if (cur) cur.items.push(it);
        continue;
      }
    }
    cur.items.push(it);
    if (visible) {
      // A superscript (smaller, raised) doesn't set the line's baseline or size.
      const sup = it.h < cur.size * 0.8 && it.y > cur.y + 1;
      if (!sup && it.h > cur.size) cur.size = it.h;
      cur.x0 = Math.min(cur.x0, it.x);
      cur.x1 = Math.max(cur.x1, it.x + it.w);
    }
    cur.text += it.str;
    if (it.hasEOL) cur = null;
  }
  for (const l of out) l.text = l.text.trim();
  return out;
}

/**
 * Where a page splits into two columns, if it does: the x of the widest vertical gap near the middle that few lines
 * cross, or null for a single column.
 */
export function columnSplit(page: Page, lines: Line[]): number | null {
  const body = lines.filter((l) => !l.rotated && l.text.length > 3);
  if (body.length < 10) return null;
  const w = page.width;
  let best: { x: number; crossing: number; left: number; right: number } | null = null;
  for (let x = page.x0 + w * 0.3; x <= page.x0 + w * 0.7; x += 2) {
    const crossing = body.filter((l) => l.x0 < x - 2 && l.x1 > x + 2).length;
    const left = body.filter((l) => l.x1 <= x + 2).length;
    const right = body.filter((l) => l.x0 >= x - 2).length;
    if (!best || crossing < best.crossing || (crossing === best.crossing && Math.min(left, right) > Math.min(best.left, best.right))) best = { x, crossing, left, right };
  }
  // Two columns: both sides have a fair share of lines, and few cross the gap.
  if (!best || best.left < body.length * 0.2 || best.right < body.length * 0.2 || best.crossing > body.length * 0.25) return null;
  return best.x;
}

/**
 * A reading order by geometry (a simple XY-cut): the page cut into bands at lines that span both columns; in each
 * band the left column top to bottom, then the right. One column: top to bottom, as pdf.js gives lines of a band.
 */
export function geometricOrder(page: Page, lines: Line[]): Line[] {
  const split = columnSplit(page, lines);
  const byY = [...lines].sort((a, b) => b.y - a.y || a.x0 - b.x0);
  if (split === null) return byY;
  const out: Line[] = [];
  let left: Line[] = [];
  let right: Line[] = [];
  const flush = () => {
    out.push(...left, ...right);
    left = [];
    right = [];
  };
  for (const l of byY) {
    if (l.x0 < split - 2 && l.x1 > split + 2) {
      flush();
      out.push(l);
    } else if (l.x1 <= split + 2) left.push(l);
    else right.push(l);
  }
  flush();
  return out;
}

/** How far an order of lines is from another (by rank): the share of consecutive pairs that go backwards, and the jumps. */
export function disorder(order: Line[], reference: Line[]): { backwards: number; pairs: number; kendall: number } {
  const pos = new Map(reference.map((l, i) => [l, i]));
  const seq = order.map((l) => pos.get(l)!).filter((x) => x !== undefined);
  let backwards = 0;
  for (let i = 1; i < seq.length; i++) if (seq[i]! < seq[i - 1]!) backwards++;
  let inv = 0;
  for (let i = 0; i < seq.length; i++) for (let j = i + 1; j < seq.length; j++) if (seq[i]! > seq[j]!) inv++;
  const n = seq.length;
  return { backwards, pairs: Math.max(0, n - 1), kendall: n > 1 ? inv / ((n * (n - 1)) / 2) : 0 };
}

/** A tagged PDF's reading order: its structure tree's content, depth first, as marked-content ids; with each id's role. */
export function structOrder(page: Page): { ids: string[]; role: Map<string, string[]> } | null {
  const t = page.structTree as any;
  if (!t?.children?.length) return null;
  const ids: string[] = [];
  const role = new Map<string, string[]>();
  const walk = (n: any, path: string[]) => {
    if (n.type === 'content' && n.id) {
      ids.push(n.id);
      role.set(n.id, path);
      return;
    }
    for (const c of n.children ?? []) walk(c, n.role ? [...path, n.role] : path);
  };
  walk(t, []);
  return { ids, role };
}

/** Lines in the structure tree's order: each line placed by its first item's marked content; lines outside it (artifacts) dropped. */
export function taggedOrder(page: Page, lines: Line[]): { order: Line[]; artifacts: Line[] } | null {
  const s = structOrder(page);
  if (!s) return null;
  const at = new Map(s.ids.map((id, i) => [id, i]));
  const keyed = lines.map((l) => {
    const ranks = l.items.map((it) => page.mcid[it.index]).filter((id): id is string => !!id && at.has(id)).map((id) => at.get(id)!);
    return { l, k: ranks.length ? Math.min(...ranks) : -1 };
  });
  const order = keyed.filter((x) => x.k >= 0).sort((a, b) => a.k - b.k || a.l.rank - b.l.rank).map((x) => x.l);
  return { order, artifacts: keyed.filter((x) => x.k < 0).map((x) => x.l) };
}
