// What is marked on a library's PDF at its library (1118: Zotero's highlights, underlines, ink and notes), drawn over
// its pages as it is shown here, to read: they are changed where they were made. Asked for as the PDF is opened, from
// the library as it is now; not reached, the PDF is shown without them. A comment on one is a button at its end, which
// opens it. Each place is in the PDF's own space, which the page's layer places (`PageLayer.place`), and is drawn as a
// share of the page, so it is right at any zoom.
import type { PageContext } from '@kuraa-writer/page-kit';
import type { ShownPageLayer } from '@kuraa-writer/editor/contract';
import type { RouteAnswer } from '@kuraa-writer/feature-kit';
import { ANNOTATIONS } from './routes.js';
import { S } from './strings.js';

export type Mark = RouteAnswer<typeof ANNOTATIONS>['annotations'][number];

/** A box on a page, as shares of its size (0 to 1) from its top left. */
export interface Share { left: number; top: number; width: number; height: number }

/** A box in the PDF's own space, as a share of the page (which may be turned: its corners in any order). */
export function shareOf([l, b, r, t]: readonly [number, number, number, number], page: Required<Pick<ShownPageLayer, 'size' | 'place'>>): Share {
  const [x1, y1] = page.place(l, b);
  const [x2, y2] = page.place(r, t);
  const { width, height } = page.size;
  return { left: Math.min(x1, x2) / width, top: Math.min(y1, y2) / height, width: Math.abs(x2 - x1) / width, height: Math.abs(y2 - y1) / height };
}

const percent = (n: number) => `${Math.round(n * 1e5) / 1e3}%`;
const SVG = 'http://www.w3.org/2000/svg';

/** A layer over each page of an item's file, with what is marked on it once the library has said. */
export function marksOver(ctx: PageContext, item: string, key: string): (page: ShownPageLayer) => () => void {
  const marks: Promise<Mark[]> = ctx.route(ANNOTATIONS, { query: { item, key } }).then((r) => r.annotations, () => []);
  return (page) => {
    let gone = false;
    void marks.then((all) => {
      if (!gone) for (const m of all) if (m.page === page.page - 1) page.element.append(...drawn(ctx, m, page));
    });
    return () => {
      gone = true;
      page.element.replaceChildren();
    };
  };
}

/** One mark on its page: its boxes or strokes, and a button where it has a comment. */
function drawn(ctx: PageContext, m: Mark, page: ShownPageLayer): Element[] {
  const place = page.place;
  if (!place) return [];
  const { width, height } = page.size;
  const out: Element[] = [];
  const colour = /^#[0-9a-f]{6}$/i.test(m.colour) ? m.colour : '#ffd400';
  const boxes = (m.rects ?? []).map((r) => shareOf(r, { size: page.size, place }));
  // A note, or words written on the page, is its button alone.
  if (m.kind === 'highlight' || m.kind === 'underline' || m.kind === 'image') {
    for (const b of boxes) {
      const el = document.createElement('div');
      el.className = `library-mark library-mark-${m.kind}`;
      el.dataset.testid = `file-mark:${m.id}`;
      el.style.setProperty('--mark', colour);
      Object.assign(el.style, { left: percent(b.left), top: percent(b.top), width: percent(b.width), height: percent(b.height) });
      out.push(el);
    }
  }
  const strokes = (m.paths ?? []).map((p) => Array.from({ length: Math.floor(p.length / 2) }, (_, i) => place(p[2 * i]!, p[2 * i + 1]!))).filter((p) => p.length);
  if (strokes.length) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'library-mark-ink');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.dataset.testid = `file-mark:${m.id}`;
    for (const points of strokes) {
      const line = document.createElementNS(SVG, 'polyline');
      line.setAttribute('points', points.map((p) => p.join(',')).join(' '));
      line.setAttribute('stroke', colour);
      line.setAttribute('stroke-width', String(m.width ?? 1));
      svg.append(line);
    }
    out.push(svg);
  }
  const ends = strokes.at(-1)?.at(-1);
  const last = boxes.at(-1);
  const end = last ? { left: last.left + last.width, top: last.top } : ends && { left: ends[0] / width, top: ends[1] / height };
  if (m.comment.trim() && end) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'library-mark-comment';
    button.dataset.testid = `file-mark-comment:${m.id}`;
    button.style.setProperty('--mark', colour);
    // Kept whole on the page where the mark ends at its edge.
    button.style.left = `min(${percent(end.left)}, 100% - 18px)`;
    button.style.top = percent(end.top);
    button.title = S.markComment;
    button.setAttribute('aria-label', `${S.markComment}: ${m.comment}`);
    button.addEventListener('click', () => {
      const at = button.getBoundingClientRect();
      ctx.window.popover({ left: at.left, top: at.top, bottom: at.bottom }, (box) => {
        const p = document.createElement('p');
        p.textContent = m.comment;
        box.append(p);
      }, { label: S.markComment, testid: 'file-mark-said', className: 'library-mark-said' });
    });
    out.push(button);
  }
  return out;
}
