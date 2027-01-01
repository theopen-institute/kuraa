// A causal diagram drawn (0784): the same drawing shown in the document and changed in its editor, so that it does not
// change its look as it is clicked. Its numbers (where each variable sits, how wide it is, where a link leaves it) are
// worked out apart from the page, so they can be tried without one; `drawScene` makes them SVG.
import { kindOf, LINK, linkKey, roleOf, type Analysis, type Edge, type Graph, type Role } from './model.js';

/** A name field's height (a variable being named), and a label's size and line height, in CSS pixels. */
export const NODE_H = 34;
export const FONT_PX = 14;
export const LINE_H = 17;
/** The room a role's mark takes before the label (exposure's triangle, outcome's bar). */
const MARK_W = 16;
/** The smallest circle a variable is drawn as, and the room between its label's corners and its outline. */
const MIN_D = 40;
const PAD = 10;

/** How wide a label is, in CSS pixels, at `FONT_PX`. */
export type Measure = (label: string) => number;

/** A rough measure, where there is no page to measure in (≈ 0.56 em a character). */
export const roughMeasure: Measure = (s) => s.length * FONT_PX * 0.56;

/** Where model units are drawn: `screen = model × scale + offset`. */
export interface View {
  scale: number;
  ox: number;
  oy: number;
}

/** A variable as drawn: its centre in the drawing's pixels, its size (a circle's: `w` = `h`), what it is. */
export interface NodeShape {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  role: Role | null;
  /** Its name as set in it, a line each, and the widest line's width. */
  lines?: string[];
  textW?: number;
}

export const toScreen = (v: View, x: number, y: number) => ({ x: x * v.scale + v.ox, y: y * v.scale + v.oy });
export const toModel = (v: View, x: number, y: number) => ({ x: (x - v.ox) / v.scale, y: (y - v.oy) / v.scale });

/** A variable's circle: its diameter, its name's lines, and the widest line's width. */
export interface NodeSize {
  d: number;
  lines: string[];
  textW: number;
}

/**
 * A variable's circle: as small as holds its name and its role's mark, the name broken at spaces onto up to three
 * lines where that makes the circle smaller (a long name is a taller circle, not a wider one).
 */
export function nodeSize(label: string, role: Role | null, measure: Measure): NodeSize {
  const mark = role === 'exposure' || role === 'outcome' ? MARK_W : 0;
  const size = (lines: string[]): NodeSize => {
    const textW = Math.max(0, ...lines.map((l) => measure(l)));
    return { d: Math.max(MIN_D, Math.ceil(Math.hypot(textW + mark, lines.length * LINE_H) + PAD)), lines, textW };
  };
  let best = size([label]);
  const words = label.split(/\s+/).filter(Boolean);
  const n = words.length;
  if (n < 2 || n > 24) return best;
  const part = (a: number, b: number) => words.slice(a, b).join(' ');
  for (let i = 1; i < n; i++) {
    const two = size([part(0, i), part(i, n)]);
    if (two.d < best.d) best = two;
    for (let j = i + 1; j < n; j++) {
      const three = size([part(0, i), part(i, j), part(j, n)]);
      if (three.d < best.d) best = three;
    }
  }
  return best;
}

/**
 * The view that fits a model's variables into a width: as large as fits, but no larger than keeps its two closest
 * variables `spread` apart, centred; and the height that holds it, within `minH`…`maxH`.
 */
export function fit(
  points: { x: number; y: number; w: number }[],
  width: number,
  o: { minH: number; maxH: number; spread?: number },
): { view: View; height: number } {
  if (!points.length) return { view: { scale: 100, ox: width / 2, oy: o.minH / 2 }, height: o.minH };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Circles: as high as they are wide.
  const half = Math.max(...points.map((p) => p.w)) / 2;
  const padX = half + 24;
  const padY = half + 24;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let scale = Infinity;
  if (dx > 0) scale = Math.min(scale, (width - 2 * padX) / dx);
  if (dy > 0) scale = Math.min(scale, (o.maxH - 2 * padY) / dy);
  // The closest two not drawn further apart than `spread`: a model of two variables is not stretched across the page.
  let near = Infinity;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const d = Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y);
      if (d > 0) near = Math.min(near, d);
    }
  }
  if (Number.isFinite(near)) scale = Math.min(scale, (o.spread ?? 200) / near);
  if (!Number.isFinite(scale) || scale <= 0) scale = 100;
  const height = Math.round(Math.min(o.maxH, Math.max(o.minH, dy * scale + 2 * padY)));
  return { view: { scale, ox: width / 2 - ((x0 + x1) / 2) * scale, oy: height / 2 - ((y0 + y1) / 2) * scale }, height };
}

/**
 * Where a line from a variable's centre, going `(dx, dy)`, leaves its outline: a stadium (a rectangle with round ends)
 * `w` wide, `h` high.
 */
export function boundary(n: { x: number; y: number; w: number; h: number }, dx: number, dy: number): { x: number; y: number } {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const r = n.h / 2;
  const a = Math.max(0, n.w / 2 - r);
  // Its flat top or bottom.
  if (Math.abs(uy) > 1e-9) {
    const t = r / Math.abs(uy);
    if (Math.abs(t * ux) <= a) return { x: n.x + t * ux, y: n.y + t * uy };
  }
  // Its round end: the circle at (±a, 0).
  const cx = Math.sign(ux) * a;
  const dot = ux * cx;
  const t = dot + Math.sqrt(Math.max(0, dot * dot - cx * cx + r * r));
  return { x: n.x + t * ux, y: n.y + t * uy };
}

/** A link's line: its path, and where and which way its ends point (for heads and circles). */
export interface LinkShape {
  d: string;
  start: { x: number; y: number; ax: number; ay: number };
  end: { x: number; y: number; ax: number; ay: number };
  mid: { x: number; y: number };
}

/** A head's length, in pixels: lines stop under it. */
const HEAD = 10;

/**
 * A link between two variables drawn: straight, or bent toward `bend` (a point of the drawing), from outline to
 * outline. `headAtStart`/`headAtEnd` shorten the line under a head, so that its tip is sharp.
 */
export function linkShape(a: NodeShape, b: NodeShape, bend: { x: number; y: number } | null, headAtStart: boolean, headAtEnd: boolean): LinkShape {
  const towardB = bend ?? b;
  const towardA = bend ?? a;
  const s = boundary(a, towardB.x - a.x, towardB.y - a.y);
  const e = boundary(b, towardA.x - b.x, towardA.y - b.y);
  const unit = (x: number, y: number) => {
    const l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l };
  };
  // Which way each end points: along the line, or along the curve's last stretch.
  const ue = unit(e.x - towardA.x, e.y - towardA.y);
  const us = unit(s.x - towardB.x, s.y - towardB.y);
  const s2 = headAtStart ? { x: s.x - us.x * HEAD * 0.8, y: s.y - us.y * HEAD * 0.8 } : s;
  const e2 = headAtEnd ? { x: e.x - ue.x * HEAD * 0.8, y: e.y - ue.y * HEAD * 0.8 } : e;
  const f = (n: number) => Math.round(n * 10) / 10;
  const d = bend ? `M${f(s2.x)},${f(s2.y)} Q${f(bend.x)},${f(bend.y)} ${f(e2.x)},${f(e2.y)}` : `M${f(s2.x)},${f(s2.y)} L${f(e2.x)},${f(e2.y)}`;
  const mid = bend ? { x: (s.x + 2 * bend.x + e.x) / 4, y: (s.y + 2 * bend.y + e.y) / 4 } : { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
  return { d, start: { x: s.x, y: s.y, ax: us.x, ay: us.y }, end: { x: e.x, y: e.y, ax: ue.x, ay: ue.y }, mid };
}

/** A head's triangle, its tip at `(x, y)`, pointing `(ax, ay)`. */
export function headPath(p: { x: number; y: number; ax: number; ay: number }): string {
  const bx = p.x - p.ax * HEAD;
  const by = p.y - p.ay * HEAD;
  const px = -p.ay * HEAD * 0.42;
  const py = p.ax * HEAD * 0.42;
  const f = (n: number) => Math.round(n * 10) / 10;
  return `M${f(p.x)},${f(p.y)} L${f(bx + px)},${f(by + py)} L${f(bx - px)},${f(by - py)} Z`;
}

/**
 * The point a link is bent toward so that its middle is at `at` (1142), or null where that is all but straight: a curve's
 * middle is half way from the middle of its ends to the point it is bent toward.
 */
export function bendThrough(a: NodeShape, b: NodeShape, at: { x: number; y: number }): { x: number; y: number } | null {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const off = Math.abs((at.x - a.x) * dy - (at.y - a.y) * dx) / (Math.hypot(dx, dy) || 1);
  if (off < STRAIGHT) return null;
  // Its ends are on the variables' outlines, which move as it bends: found again until it settles.
  let bend = { x: 2 * at.x - (a.x + b.x) / 2, y: 2 * at.y - (a.y + b.y) / 2 };
  for (let i = 0; i < 6; i++) {
    const { mid } = linkShape(a, b, bend, false, false);
    bend = { x: bend.x + 2 * (at.x - mid.x), y: bend.y + 2 * (at.y - mid.y) };
  }
  return bend;
}

/** How near the straight line a link's middle is let go to be straight again, in pixels. */
const STRAIGHT = 6;

/** The bend a link is drawn with: its own point where the text gives one; else a both-ways link's arc, else none. */
export function bendOf(view: View, e: Edge, a: NodeShape, b: NodeShape, crowded: boolean): { x: number; y: number } | null {
  if (typeof e.layout_pos_x === 'number' && typeof e.layout_pos_y === 'number') return toScreen(view, e.layout_pos_x, e.layout_pos_y);
  // A both-ways link beside another between the same two, or any both-ways link: an arc, bowed the same way for the
  // same two, whichever is written first.
  if (e.directed !== LINK.bidirected && !crowded) return null;
  const [p, q] = a.id < b.id ? [a, b] : [b, a];
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const k = 0.22;
  return { x: (p.x + q.x) / 2 - dy * k, y: (p.y + q.y) / 2 + dx * k };
}

// --- Colours ------------------------------------------------------------------------------------------------------------

/** The colours a drawing takes from the theme, and DAGitty's own, which say what a variable or a path is. */
export interface Palette {
  text: string;
  muted: string;
  bg: string;
  surface: string;
  accent: string;
  causal: string;
  biasing: string;
  font: string;
}

/** DAGitty's colours for exposure and outcome, the same in every theme: they are its meaning. */
export const ROLE_FILL = { exposure: '#bed403', outcome: '#00a2e0' } as const;
const ROLE_STROKE = { exposure: '#8a9a00', outcome: '#00739f' } as const;
const ROLE_TEXT = { exposure: '#1f2600', outcome: '#00202e' } as const;

export function palette(tokens: { [name: string]: string }, scheme: 'light' | 'dark'): Palette {
  const dark = scheme === 'dark';
  return {
    text: tokens.text ?? (dark ? '#e8e6e1' : '#1d1c1a'),
    muted: tokens.muted ?? (dark ? '#a5a198' : '#635f58'),
    bg: tokens.bg ?? (dark ? '#171716' : '#fbfaf8'),
    surface: tokens.surface ?? tokens.bg ?? (dark ? '#222220' : '#fefdfa'),
    accent: tokens.accent ?? (dark ? '#7cc4ad' : '#2f6f5e'),
    // DAGitty's green and red for paths, made to read against the theme's ground.
    causal: dark ? '#bed403' : '#6f8a00',
    biasing: dark ? '#f06292' : '#c2185b',
    font: tokens.font ?? 'system-ui, sans-serif',
  };
}

// --- Drawn ----------------------------------------------------------------------------------------------------------------

const SVG = 'http://www.w3.org/2000/svg';

/** An SVG element, with its attributes and children. */
export function svgEl(tag: string, attrs: Record<string, string | number | undefined> = {}, ...children: (Element | string)[]): SVGElement {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, String(v));
  for (const c of children) el.append(c);
  return el;
}

/** The shapes of a model's variables, in a view. */
export function nodeShapes(g: Graph, view: View, measure: Measure): Map<string, NodeShape> {
  const shapes = new Map<string, NodeShape>();
  for (const v of g.getVertices()) {
    const role = roleOf(g, v);
    const p = toScreen(view, v.layout_pos_x ?? 0, v.layout_pos_y ?? 0);
    const { d, lines, textW } = nodeSize(v.id, role, measure);
    shapes.set(v.id, { id: v.id, x: p.x, y: p.y, w: d, h: d, role, lines, textW });
  }
  return shapes;
}

/** A variable drawn: its circle, its role's mark and its name. */
export function drawNode(n: NodeShape, p: Palette, o: { pending?: boolean } = {}): SVGElement {
  const g = svgEl('g', { transform: `translate(${round1(n.x)},${round1(n.y)})` });
  const r = n.w / 2;
  let fill = p.surface;
  let stroke = p.muted;
  let text = p.text;
  let strokeWidth = 1.5;
  let dash: string | undefined;
  if (n.role === 'exposure' || n.role === 'outcome') {
    fill = ROLE_FILL[n.role];
    stroke = ROLE_STROKE[n.role];
    text = ROLE_TEXT[n.role];
  } else if (n.role === 'adjusted') {
    stroke = p.text;
    strokeWidth = 3;
  } else if (n.role === 'latent') {
    fill = p.bg;
    dash = '5 4';
    text = p.muted;
  } else if (n.role === 'selected') {
    stroke = p.text;
  }
  if (o.pending) {
    stroke = p.accent;
    dash = '5 4';
    strokeWidth = 2;
  }
  g.append(svgEl('circle', { cx: 0, cy: 0, r: round1(r), fill, stroke, 'stroke-width': strokeWidth, 'stroke-dasharray': dash }));
  // Selection bias (DAGitty's "selected"): a second outline inside the first.
  if (n.role === 'selected') g.append(svgEl('circle', { cx: 0, cy: 0, r: round1(r - 3.5), fill: 'none', stroke: p.text, 'stroke-width': 1 }));
  const mark = n.role === 'exposure' || n.role === 'outcome';
  const lines = n.lines ?? [n.id];
  // The mark before the name, the two centred together.
  const left = -((n.textW ?? 0) + (mark ? MARK_W : 0)) / 2;
  if (n.role === 'exposure') g.append(svgEl('path', { d: `M${round1(left)},-5 L${round1(left + 9)},0 L${round1(left)},5 Z`, fill: text }));
  if (n.role === 'outcome') g.append(svgEl('rect', { x: round1(left + 2), y: -6, width: 3, height: 12, rx: 1, fill: text }));
  const x = mark ? MARK_W / 2 : 0;
  const label = svgEl('text', {
    x,
    y: 0,
    'text-anchor': 'middle',
    'dominant-baseline': 'central',
    'font-size': FONT_PX,
    'font-weight': mark ? 600 : 500,
    'font-style': n.role === 'latent' ? 'italic' : undefined,
    fill: text,
  });
  if (lines.length === 1) label.append(lines[0]!);
  else lines.forEach((l, i) => label.append(svgEl('tspan', { x, y: round1((i - (lines.length - 1) / 2) * LINE_H) }, l)));
  g.append(label);
  return g;
}

/** A link drawn: its line, and its heads or (for DAGitty's partly known kinds) circles. */
export function drawLink(e: Edge, a: NodeShape, b: NodeShape, bend: { x: number; y: number } | null, colour: string, width = 1.5): { el: SVGElement; shape: LinkShape } {
  const k = e.directed;
  const headEnd = k === LINK.directed || k === LINK.bidirected || k === LINK.partDirected;
  const headStart = k === LINK.bidirected;
  const shape = linkShape(a, b, bend, headStart, headEnd);
  const g = svgEl('g', {});
  g.append(svgEl('path', { d: shape.d, fill: 'none', stroke: colour, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-dasharray': k === LINK.bidirected ? '6 4' : undefined }));
  if (headEnd) g.append(svgEl('path', { d: headPath(shape.end), fill: colour }));
  if (headStart) g.append(svgEl('path', { d: headPath(shape.start), fill: colour }));
  const circle = (p: { x: number; y: number; ax: number; ay: number }) =>
    g.append(svgEl('circle', { cx: round1(p.x - p.ax * 4), cy: round1(p.y - p.ay * 4), r: 4, fill: 'none', stroke: colour, 'stroke-width': width }));
  if (k === LINK.unspecified || k === LINK.partDirected || k === LINK.partUndirected) circle(shape.start);
  if (k === LINK.unspecified) circle(shape.end);
  return { el: g, shape };
}

/** A link's colour: on a causal path, on a biasing one left open, or neither. */
export function linkColour(e: Edge, a: Analysis | null, p: Palette): string {
  if (!a) return p.text;
  const key = linkKey(e);
  if (a.biasing.has(key)) return p.biasing;
  if (a.causal.has(key)) return p.causal;
  return p.text;
}

/** Whether another link joins the same two variables (so this one is bent, to be told apart). */
export function crowdedLinks(g: Graph): Set<Edge> {
  const seen = new Map<string, Edge[]>();
  for (const e of g.getEdges()) {
    const k = [e.v1.id, e.v2.id].sort().join('\u0001');
    seen.set(k, [...(seen.get(k) ?? []), e]);
  }
  const out = new Set<Edge>();
  for (const es of seen.values()) if (es.length > 1) es.filter((e) => kindOf(e) !== 'directed' || es.indexOf(e) > 0).forEach((e) => out.add(e));
  return out;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
