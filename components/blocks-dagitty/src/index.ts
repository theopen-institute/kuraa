// DAGitty's causal diagrams (```dagitty), drawn and changed in the page (0475, 0784). A block's text is DAGitty's own
// language (`dag { smoking [exposure] cancer [outcome] smoking -> tar -> cancer }`). DAGitty's library reads it, writes
// it again, lays it out and works out what it implies (what to adjust for, the paths that bias); Kuraa draws it, in the
// document as in its editor, where the person changes it as in other drawing apps (editor.ts). Each change writes the
// block's text anew, as DAGitty writes a model (its positions among it, `pos="…"`).
//
// The library is GPL, so Kuraa does not carry it: it is a download (host.ts), fetched at the person's asking, which the
// host serves beside the page; the renderer loads it from there as a script (`needs`, `downloads`: kuraa.block 1.2).
import { defineBlockRenderer, type BlockDrawing, type BlockEditing, type BlockEditOptions, type BlockRenderOptions } from '@kuraa-writer/format-kit';
import { openEditor } from './editor.js';
import { analyse, ANALYSIS_MAX, type DagittyLibrary, type Graph } from './model.js';
import { bendOf, crowdedLinks, drawLink, drawNode, fit, FONT_PX, linkColour, nodeShapes, nodeSize, palette, roughMeasure, svgEl, type Measure } from './scene.js';
import { roleOf } from './model.js';
import { W } from './words.js';
import sources from './sources.json' with { type: 'json' };

export type { DagittyLibrary } from './model.js';

/** DAGitty's version, and the commit it is taken at: this renderer's (what it draws is kept by it). */
export const DAGITTY_VERSION = `${sources.dagitty.version}+${sources.dagitty.commit.slice(0, 8)}`;

// --- DAGitty's library, as its script gives it (globals) ---------------------------------------------------------

let loading: Promise<DagittyLibrary> | null = null;

const loaded = (): DagittyLibrary | null => {
  const w = globalThis as unknown as Partial<DagittyLibrary>;
  return w.Graph && w.GraphParser && w.GraphLayouter && w.GraphAnalyzer && w.GraphTransformer ? (w as DagittyLibrary) : null;
};

/**
 * The library, loaded once from where the host serves it (`downloads.dagitty`): as a script of the page's own origin,
 * which its policy lets run. A load that fails is tried again the next time.
 */
export function loadDagitty(base: string): Promise<DagittyLibrary> {
  const have = loaded();
  if (have) return Promise.resolve(have);
  return (loading ??= new Promise<DagittyLibrary>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${base}dagitty.js`;
    s.async = true;
    s.dataset.kuraa = 'dagitty';
    const fail = (why: string) => {
      s.remove();
      loading = null;
      reject(new Error(why));
    };
    s.onload = () => {
      const lib = loaded();
      if (lib) resolve(lib);
      else fail('DAGitty’s library loaded, but is not what this version of Kuraa expects.');
    };
    s.onerror = () => fail('DAGitty’s library could not be loaded from this computer. Try downloading it again in Settings › Components.');
    document.head.append(s);
  }));
}

// --- Around DAGitty -----------------------------------------------------------------------------------------------

/** A short hash of a string (cyrb53's first half), to seed a layout by. */
function seedOf(s: string): number {
  let h = 0xdeadbeef;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 2654435761);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * `fn` with `Math.random` a generator seeded by `seed` (mulberry32): DAGitty lays out a model without positions at
 * random, and a block's drawing must be the same each time it is drawn (as it is shown, and as it is kept for renders).
 */
function seeded<T>(seed: number, fn: () => T): T {
  const random = Math.random;
  let a = seed;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return fn();
  } finally {
    Math.random = random;
  }
}

/** A model laid out by DAGitty's spring layout, the same for the same model. */
export function layOut(lib: DagittyLibrary, g: Graph): void {
  seeded(seedOf(g.toString()), () => new lib.GraphLayouter.Spring(g).layout());
}

/**
 * A block's text read as a model, laid out where it says no positions; throws, in DAGitty's words, where it cannot be.
 * An empty block is an empty model: a diagram to be drawn.
 */
export function modelOf(lib: DagittyLibrary, text: string): Graph {
  const g = lib.GraphParser.parseDot(text);
  if (g.getVertices().length && !g.hasCompleteLayout()) seeded(seedOf(text), () => new lib.GraphLayouter.Spring(g).layout());
  return g;
}

/** What DAGitty says is wrong, in a line or a few. */
function said(e: unknown): string {
  const m = (e as { message?: unknown })?.message ?? String(e);
  return String(m).split('\n').filter((l) => l.trim()).slice(0, 4).join('\n') || 'DAGitty could not draw this.';
}

/** Labels measured in the page, in its font, as they are drawn. */
const measurers = new Map<string, Measure>();
export function measurer(font: string): Measure {
  let m = measurers.get(font);
  if (m) return m;
  const ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ctx) return roughMeasure;
  const cache = new Map<string, number>();
  m = (label) => {
    let w = cache.get(label);
    if (w === undefined) {
      ctx.font = `600 ${FONT_PX}px ${font}`;
      w = ctx.measureText(label).width;
      cache.set(label, w);
    }
    return w;
  };
  measurers.set(font, m);
  return m;
}

// --- Drawn ---------------------------------------------------------------------------------------------------------

async function draw(text: string, o: BlockRenderOptions): Promise<BlockDrawing> {
  const base = o.downloads?.dagitty;
  if (!base) return { error: 'DAGitty’s library is not on this computer.' };
  const lib = await loadDagitty(base);
  let g: Graph;
  try {
    g = modelOf(lib, text);
  } catch (e) {
    return { error: said(e) };
  }
  return { svg: drawing(lib, g, o) };
}

/** A model drawn as the document shows it: its variables, its links coloured by the paths they are on. */
export function drawing(lib: DagittyLibrary, g: Graph, o: BlockRenderOptions): string {
  const p = palette(o.tokens, o.scheme);
  const measure = measurer(p.font);
  const width = Math.max(240, Math.min(o.width, 900));
  const root = svgEl('svg', { id: o.id, 'font-family': p.font, role: 'img' });
  if (!g.getVertices().length) {
    const h = 72;
    root.setAttribute('width', String(width));
    root.setAttribute('height', String(h));
    root.setAttribute('viewBox', `0 0 ${width} ${h}`);
    root.append(svgEl('text', { x: width / 2, y: h / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': FONT_PX, fill: p.muted }, W.empty));
    return new XMLSerializer().serializeToString(root);
  }
  const pts = g.getVertices().map((v) => ({ x: v.layout_pos_x ?? 0, y: v.layout_pos_y ?? 0, w: nodeSize(v.id, roleOf(g, v), measure).d }));
  const { view, height } = fit(pts, width, { minH: 96, maxH: 480, spread: 200 });
  const shapes = nodeShapes(g, view, measure);
  const a = g.getVertices().length <= ANALYSIS_MAX ? analyse(lib, g) : null;
  const crowded = crowdedLinks(g);
  root.append(svgEl('title', {}, `Causal diagram: ${g.getVertices().map((v) => v.id).join(', ')}`));
  for (const e of g.getEdges()) {
    const s = shapes.get(e.v1.id);
    const t = shapes.get(e.v2.id);
    if (s && t) root.append(drawLink(e, s, t, bendOf(view, e, s, t, crowded.has(e)), linkColour(e, a, p)).el);
  }
  for (const n of shapes.values()) root.append(drawNode(n, p));
  // As wide as it is drawn, not as the page: a small model is not set in a wide frame.
  const xs = [...shapes.values()].flatMap((n) => [n.x - n.w / 2, n.x + n.w / 2]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs) - 16));
  const x1 = Math.min(width, Math.ceil(Math.max(...xs) + 16));
  root.setAttribute('width', String(x1 - x0));
  root.setAttribute('height', String(height));
  root.setAttribute('viewBox', `${x0} 0 ${x1 - x0} ${height}`);
  return new XMLSerializer().serializeToString(root);
}

// --- Changed from the drawing ------------------------------------------------------------------------------------------

function edit(el: HTMLElement, text: string, o: BlockEditOptions): BlockEditing {
  let editing: BlockEditing | null = null;
  let gone = false;
  let pending = text;
  const open = (lib: DagittyLibrary) => {
    if (gone) return;
    editing = openEditor(el, pending, o, {
      lib,
      read: (t) => modelOf(lib, t),
      layout: (g) => layOut(lib, g),
      measure: measurer,
    });
  };
  const fail = (why: string) => {
    const p = document.createElement('p');
    p.textContent = why;
    p.style.cssText = 'margin:0;padding:8px';
    el.replaceChildren(p);
  };
  const base = o.downloads?.dagitty;
  const have = loaded();
  if (have) open(have);
  else if (base) loadDagitty(base).then(open, (e: Error) => fail(e.message));
  else fail('DAGitty’s library is not on this computer.');
  return {
    update(t) {
      pending = t;
      editing?.update(t);
    },
    destroy() {
      gone = true;
      editing?.destroy();
      el.replaceChildren();
    },
  };
}

export const dagittyRenderer = defineBlockRenderer({
  id: 'dagitty',
  label: 'DAGitty',
  version: DAGITTY_VERSION,
  languages: ['dagitty'],
  needs: ['dagitty'],
  acknowledges: [{ name: 'DAGitty', licence: 'GPL-2.0-or-later', url: 'https://www.dagitty.net', about: 'Causal diagrams drawn and changed in documents; downloaded when first asked for, not part of Kuraa.', group: 'editing' }],
  render: draw,
  edit,
});

// Its manifest's page module (0333): the block renderer.
export default dagittyRenderer;
