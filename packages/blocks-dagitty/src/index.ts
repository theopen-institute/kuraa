// DAGitty's causal diagrams (```dagitty), drawn and changed in the page (0475). A block's text is DAGitty's own language
// (`dag { smoking [exposure] cancer [outcome] smoking -> tar -> cancer }`); it is drawn by DAGitty's library, coloured
// as DAGitty colours it (exposure, outcome, the paths that bias), and the person changes it from the drawing: drags a
// variable, adds one, joins two, says which is the exposure, the outcome, adjusted for or unobserved. Each change writes
// the block's text anew, as DAGitty writes a model (its positions among it, `pos="…"`).
//
// The library is GPL, so Kuraa does not carry it: it is a download (host.ts), fetched at the person's asking, which the
// host serves beside the page; the renderer loads it from there as a script (`needs`, `downloads`: kuraa.block 1.2).
// Nothing of DAGitty's is changed: what Kuraa needs of it (where the pointer is, a layout the same each time it is
// drawn, no listener left behind) is done around it.
import { defineBlockRenderer, type BlockDrawing, type BlockEditing, type BlockEditOptions, type BlockRenderOptions } from '@kuraa-writer/format-kit';
import sources from './sources.json' with { type: 'json' };

/** DAGitty's version, and the commit it is taken at: this renderer's (what it draws is kept by it). */
export const DAGITTY_VERSION = `${sources.dagitty.version}+${sources.dagitty.commit.slice(0, 8)}`;

// --- DAGitty's library, as its script gives it (globals) ---------------------------------------------------------

/** A variable of a model, as DAGitty has it. */
interface Vertex {
  id: string;
  layout_pos_x?: number;
  layout_pos_y?: number;
}
/** A model, as DAGitty has it. */
interface Graph {
  getVertices(): Vertex[];
  hasCompleteLayout(): boolean;
  toString(): string;
}
interface Controller {
  on(event: 'graphchange' | 'graphlayoutchange', fn: (g: Graph) => void): void;
  getGraph(): Graph;
  setGraph(g: Graph): void;
}
/** What the script defines, as the page's globals. */
export interface DagittyLibrary {
  GraphParser: { parseDot(text: string): Graph };
  GraphLayouter: { Spring: new (g: Graph) => { layout(): void } };
  DAGittyController: new (o: { canvas: HTMLElement; graph: Graph; interactive: boolean; mutable: boolean; autofocus?: boolean }) => Controller;
}

let loading: Promise<DagittyLibrary> | null = null;

const loaded = (): DagittyLibrary | null => {
  const w = globalThis as unknown as Partial<DagittyLibrary>;
  return w.GraphParser && w.GraphLayouter && w.DAGittyController ? (w as DagittyLibrary) : null;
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

/** A block's text read as a model, laid out where it says no positions; throws, in DAGitty's words, where it cannot be. */
function modelOf(lib: DagittyLibrary, text: string): Graph {
  const g = lib.GraphParser.parseDot(text);
  if (!g.getVertices().length) throw new Error('Nothing to draw: write a model as DAGitty does, such as dag { exposure -> outcome }.');
  if (!g.hasCompleteLayout()) seeded(seedOf(text), () => new lib.GraphLayouter.Spring(g).layout());
  return g;
}

/** What DAGitty says is wrong, in a line or a few. */
function said(e: unknown): string {
  const m = (e as { message?: unknown })?.message ?? String(e);
  return String(m).split('\n').filter((l) => l.trim()).slice(0, 4).join('\n') || 'DAGitty could not draw this.';
}

/** How tall a model is drawn at a width: as its variables lie, within bounds. */
function heightFor(g: Graph, width: number): number {
  const xs = g.getVertices().map((v) => v.layout_pos_x ?? 0);
  const ys = g.getVertices().map((v) => v.layout_pos_y ?? 0);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const ratio = w > 0 ? (h + 0.6) / (w + 0.6) : 0.6;
  return Math.round(Math.min(480, Math.max(180, width * Math.min(ratio, 1))));
}

/**
 * A controller made with the window's `resize` listener it adds taken away again when it is done (DAGitty adds one for
 * each, never removed): drawings are made again and again as a block is typed.
 */
function controller(lib: DagittyLibrary, o: ConstructorParameters<DagittyLibrary['DAGittyController']>[0]): { c: Controller; stop(): void } {
  const added: [string, EventListenerOrEventListenerObject][] = [];
  const add = window.addEventListener;
  window.addEventListener = function (this: Window, type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) {
    if (type === 'resize') added.push([type, fn]);
    return add.call(this, type, fn, opts);
  } as typeof window.addEventListener;
  try {
    const c = new lib.DAGittyController(o);
    return { c, stop: () => added.forEach(([type, fn]) => window.removeEventListener(type, fn)) };
  } finally {
    window.addEventListener = add;
  }
}

/**
 * Where the pointer is, as DAGitty reckons it (the page's coordinates less the element's `offsetLeft`, right only for an
 * element placed in the page itself): the element's place in the page, wherever it is placed.
 */
function placedInPage(el: HTMLElement): void {
  Object.defineProperty(el, 'offsetLeft', { configurable: true, get: () => el.getBoundingClientRect().left + window.scrollX });
  Object.defineProperty(el, 'offsetTop', { configurable: true, get: () => el.getBoundingClientRect().top + window.scrollY });
}

const BLACK = new Set(['#000', '#000000', 'black']);
const WHITE = new Set(['#fff', '#ffffff', 'white']);

/**
 * DAGitty's drawing in the theme: its lines and labels in the theme's text colour, the labels' grounds in its
 * background, its font the theme's. DAGitty's own colours, which say what a variable or a path is, stay.
 */
function themed(root: Element, t: BlockRenderOptions['tokens']): void {
  const text = t.text ?? '#000000';
  const bg = t.bg ?? '#ffffff';
  for (const el of [root, ...root.querySelectorAll('*')]) {
    const stroke = el.getAttribute('stroke');
    if (stroke && BLACK.has(stroke.toLowerCase())) el.setAttribute('stroke', text);
    const fill = el.getAttribute('fill');
    if (fill && BLACK.has(fill.toLowerCase())) el.setAttribute('fill', text);
    if (el.tagName === 'rect' && el.getAttribute('class') === 'textbg' && fill && WHITE.has(fill.toLowerCase())) el.setAttribute('fill', bg);
    if (el.tagName === 'text' && !fill) el.setAttribute('fill', text);
  }
  (root as SVGElement).style.fontFamily = t.font ?? 'sans-serif';
}

/** A theme's value as it may go in a style rule: nothing that would end the rule. */
const cssValue = (v: string | undefined, or: string) => (v && !/[;{}<>]/.test(v) ? v : or);

/** `themed`'s colours and font as rules for the editor, which DAGitty draws anew with each change. */
function editorStyles(t: BlockRenderOptions['tokens']): string {
  const text = cssValue(t.text, '#000000');
  const bg = cssValue(t.bg, '#ffffff');
  const e = '.kuraa-dagitty-editor';
  return [
    `${e} svg { font-family: ${cssValue(t.font, 'sans-serif')}; }`,
    `${e} [stroke="#000000"], ${e} [stroke="black"] { stroke: ${text}; }`,
    `${e} [fill="#000000"], ${e} [fill="black"], ${e} text { fill: ${text}; }`,
    `${e} rect.textbg { fill: ${bg}; }`,
    `${e}:focus { outline: none; }`,
  ].join('\n');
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
  const width = Math.max(240, Math.min(o.width, 900));
  const height = heightFor(g, width);
  // Laid out in the page (DAGitty measures its labels), unseen.
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:-100000px;top:0;width:${width + 4}px;height:${height + 4}px;visibility:hidden;pointer-events:none`;
  document.body.append(box);
  let made: { stop(): void } | null = null;
  try {
    made = controller(lib, { canvas: box, graph: g, interactive: false, mutable: false });
    const svg = box.querySelector('svg');
    if (!svg) return { error: 'DAGitty drew nothing.' };
    themed(svg, o.tokens);
    svg.setAttribute('viewBox', `0 0 ${svg.getAttribute('width') ?? width} ${svg.getAttribute('height') ?? height}`);
    svg.setAttribute('id', o.id);
    // As XML, with its namespace: what the check reads.
    return { svg: new XMLSerializer().serializeToString(svg) };
  } catch (e) {
    return { error: said(e) };
  } finally {
    made?.stop();
    box.remove();
  }
}

// --- Changed from the drawing ------------------------------------------------------------------------------------------

/** What the person can do in the drawing, said under it. */
export const EDIT_HINT =
  'Drag a variable to move it. Click empty space to add one. Click one variable, then another, to draw an arrow between them (again to take it away). ' +
  'With the pointer on a variable, or after clicking it: E exposure, O outcome, A adjusted, U unobserved, R rename, D delete. Esc when done.';

/** A model as DAGitty writes it, as a block's text: without the line it ends with. */
const written = (g: Graph) => g.toString().replace(/\s+$/, '');

function edit(el: HTMLElement, text: string, o: BlockEditOptions): BlockEditing {
  let last = text;
  let gone = false;
  let made: { c: Controller; stop(): void } | null = null;
  /** While the model is shown anew from the block's text (`update`): not written back. */
  let quiet = false;
  const box = document.createElement('div');
  box.className = 'kuraa-dagitty-editor';
  const hint = document.createElement('p');
  hint.className = 'kuraa-dagitty-hint';
  hint.textContent = EDIT_HINT;
  hint.style.cssText = 'margin:0;padding:6px 8px;font-size:0.8em;opacity:0.75;text-align:left;white-space:normal';
  // In the theme as the drawing is (`themed`), while DAGitty draws it anew with each change: a rule wins over the
  // colours it writes on each shape.
  const look = document.createElement('style');
  look.textContent = editorStyles(o.tokens);
  el.replaceChildren(look, box, hint);
  placedInPage(box);

  const open = (lib: DagittyLibrary) => {
    if (gone) return;
    let g: Graph;
    try {
      g = modelOf(lib, last);
    } catch (e) {
      hint.textContent = said(e);
      return;
    }
    const width = Math.max(240, Math.min(o.width, 900));
    box.style.cssText = `width:${width + 4}px;max-width:100%;height:${heightFor(g, width) + 4}px;margin:0 auto`;
    made = controller(lib, { canvas: box, graph: g, interactive: true, mutable: true, autofocus: true });
    const changed = () => {
      if (quiet || gone || !made) return;
      const t = written(made.c.getGraph());
      if (t === last) return;
      last = t;
      o.change(t);
    };
    // A model changed (a variable added, joined, named, marked), or laid out anew (one dragged).
    made.c.on('graphchange', changed);
    made.c.on('graphlayoutchange', changed);
    box.focus({ preventScroll: true });
  };

  const base = o.downloads?.dagitty;
  const have = loaded();
  if (have) open(have);
  else if (base) loadDagitty(base).then(open, (e: Error) => (hint.textContent = e.message));
  else hint.textContent = 'DAGitty’s library is not on this computer.';

  return {
    update(t) {
      if (t === last) return;
      last = t;
      const lib = loaded();
      if (!made || !lib) return;
      let g: Graph;
      try {
        g = modelOf(lib, t);
      } catch {
        // What cannot be read yet (typed elsewhere, half written) leaves the model as it was.
        return;
      }
      quiet = true;
      try {
        made.c.setGraph(g);
      } finally {
        quiet = false;
      }
    },
    destroy() {
      gone = true;
      made?.stop();
      made = null;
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
