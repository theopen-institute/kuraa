// The graph drawn (0572), after Obsidian's graph view: nodes and links laid out by forces (d3-force) and drawn on a
// canvas, a node's size by how much it is linked, its name fading in as the graph is zoomed in. The pointer on a node
// lights it and its neighbours and dims the rest; a node is dragged (the others following), the graph zoomed and moved
// (d3-zoom: the wheel, a pinch, a drag of the background; + and −, the arrow keys); a click opens it. The view follows
// the graph as it settles, until it is zoomed or moved by hand. Colours are the page's own (its theme's), read again as
// the theme changes. Nothing is drawn while nothing moves.
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type ForceLink, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { drag as d3drag } from 'd3-drag';
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import type { Graph, GraphLink, GraphNode } from './model.js';

/** How it is drawn: the settings' Display section. */
export interface Display {
  /** Arrows on links, the way they go. */
  arrows: boolean;
  /** When names show as the graph is zoomed in: higher, closer in (-3 to 3). */
  textFade: number;
  /** Nodes' size, times (0.2 to 3). */
  nodeSize: number;
  /** Links' width, times (0.2 to 3). */
  linkThickness: number;
}

/** How it is laid out: the settings' Forces section. */
export interface Forces {
  /** How much everything is pulled to the middle (0 to 1). */
  center: number;
  /** How much nodes push each other away (0 to 20). */
  repel: number;
  /** How much a link pulls its ends together (0 to 1). */
  link: number;
  /** How long a link is, in the graph's pixels (10 to 300). */
  distance: number;
}

export const DISPLAY: Display = { arrows: false, textFade: 0, nodeSize: 1, linkThickness: 1 };
export const FORCES: Forces = { center: 0.5, repel: 10, link: 1, distance: 70 };

interface SimNode extends SimulationNodeDatum {
  node: GraphNode;
  r: number;
  colour: string | null;
  /** When it came (ms): it fades in. */
  born: number;
}
type SimLink = SimulationLinkDatum<SimNode> & { link: GraphLink };

export interface RendererOptions {
  /** A node clicked (or Enter on the node the keys are on): opened, as the event's keys say. */
  open(node: GraphNode, e: { metaKey: boolean; ctrlKey: boolean; altKey: boolean }): void;
  /** A node's menu asked for (a right-click), at a point of the page. */
  menu(node: GraphNode, at: { x: number; y: number }): void;
  /** The node under the pointer (null: none). */
  hover?(node: GraphNode | null): void;
}

/** The page's colours, as the theme has them now. */
interface Colours {
  bg: string;
  text: string;
  muted: string;
  accent: string;
  node: string;
  file: string;
  code: string;
  font: string;
}

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
/** The part of a fade done, eased. */
const ease = (t: number) => 1 - (1 - t) ** 3;

export class GraphRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly sim: Simulation<SimNode, SimLink>;
  private readonly zoom: ZoomBehavior<HTMLCanvasElement, unknown>;
  private nodes: SimNode[] = [];
  private links: SimLink[] = [];
  private byId = new Map<string, SimNode>();
  private neighbours = new Map<string, Set<string>>();
  private t: ZoomTransform = zoomIdentity;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private colours!: Colours;
  private display: Display = { ...DISPLAY };
  private forces: Forces = { ...FORCES };
  private hovered: SimNode | null = null;
  /** The node lit last (it fades out from it), and how lit (0 to 1). */
  private lit: SimNode | null = null;
  private light = 0;
  private lightAt = 0;
  private current: string | null = null;
  /** Until zoomed or moved by hand, the view follows the graph as it settles. */
  private following = true;
  /** Zoomed or moved by hand since Show everything: a graph changed is not followed then. */
  private byHand = false;
  private frame = 0;
  private dirty = true;
  private dragging: SimNode | null = null;
  /** Drawing now: the view moved by the drawing itself (following the graph) is drawn in this frame. */
  private drawing = false;
  private readonly stops: (() => void)[] = [];

  constructor(private readonly host: HTMLElement, private readonly o: RendererOptions) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'graph-canvas';
    this.canvas.tabIndex = 0;
    // First, under what is drawn over it (the settings, the zoom).
    host.prepend(this.canvas);
    this.g = this.canvas.getContext('2d')!;
    this.readColours();

    this.sim = forceSimulation<SimNode, SimLink>()
      .velocityDecay(0.32)
      .alphaDecay(0.018)
      .on('tick', () => this.wake());
    this.sim.stop();
    this.applyForces();

    // Dragging a node (before the zoom, which then has the background alone).
    let moved = false;
    let downAt = { x: 0, y: 0 };
    const dragBehaviour = d3drag<HTMLCanvasElement, unknown, SimNode | undefined>()
      .container(this.canvas)
      // The main button, with any keys (⌘ or Ctrl opens in a tab) but Ctrl on a Mac, which is the menu's.
      .filter((e: MouseEvent) => !e.button && !(MAC && e.ctrlKey))
      .subject((e: { x: number; y: number }) => this.nodeAt(e.x, e.y) ?? undefined)
      .on('start', (e) => {
        const n = e.subject as SimNode;
        moved = false;
        downAt = { x: e.x, y: e.y };
        this.dragging = n;
        n.fx = n.x;
        n.fy = n.y;
        this.setHovered(n);
      })
      .on('drag', (e) => {
        const n = e.subject as SimNode;
        if (!moved && Math.hypot(e.x - downAt.x, e.y - downAt.y) < 3) return;
        if (!moved) this.sim.alphaTarget(0.25).restart();
        moved = true;
        const [x, y] = this.t.invert([e.x, e.y]);
        n.fx = x;
        n.fy = y;
        this.wake();
      })
      .on('end', (e) => {
        const n = e.subject as SimNode;
        this.dragging = null;
        n.fx = null;
        n.fy = null;
        this.sim.alphaTarget(0);
        const src = e.sourceEvent as MouseEvent | TouchEvent | undefined;
        if (!moved && src && !(src instanceof MouseEvent && src.button !== 0)) this.o.open(n.node, { metaKey: !!src.metaKey, ctrlKey: !!src.ctrlKey, altKey: !!src.altKey });
      });
    this.zoom = d3zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.04, 12])
      .on('zoom', (e: { transform: ZoomTransform; sourceEvent: Event | null }) => {
        this.t = e.transform;
        if (e.sourceEvent) {
          this.following = false;
          this.byHand = true;
        }
        if (!this.drawing) this.wake();
      });
    const sel = select(this.canvas);
    sel.call(dragBehaviour).call(this.zoom).on('dblclick.zoom', null);

    const on = <K extends keyof HTMLElementEventMap>(target: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      target.addEventListener(type, fn);
      this.stops.push(() => target.removeEventListener(type, fn));
    };
    on(this.canvas, 'pointermove', (e) => {
      if (this.dragging) return;
      const [x, y] = this.local(e);
      this.setHovered(this.nodeAt(x, y));
    });
    on(this.canvas, 'pointerleave', () => !this.dragging && this.setHovered(null));
    on(this.canvas, 'contextmenu', (e) => {
      const [x, y] = this.local(e);
      const n = this.nodeAt(x, y);
      if (!n) return;
      e.preventDefault();
      this.o.menu(n.node, { x: e.clientX, y: e.clientY });
    });
    on(this.canvas, 'keydown', (e) => this.key(e));

    const resize = new ResizeObserver(() => this.resize());
    resize.observe(host);
    this.stops.push(() => resize.disconnect());
    // The theme changed (its variables, on the page's root or body; light or dark).
    const themed = new MutationObserver(() => {
      this.readColours();
      this.wake();
    });
    themed.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });
    if (document.body) themed.observe(document.body, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });
    this.stops.push(() => themed.disconnect());
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const scheme = () => {
      this.readColours();
      this.wake();
    };
    dark.addEventListener('change', scheme);
    this.stops.push(() => dark.removeEventListener('change', scheme));
    this.resize();
  }

  /** The graph to draw now: nodes already drawn keep where they are, new ones come by those they link with. */
  set(graph: Graph, colourOf: (n: GraphNode) => string | null): void {
    const now = performance.now();
    const first = this.nodes.length === 0;
    const was = this.byId;
    const next = new Map<string, SimNode>();
    const neighbours = new Map<string, Set<string>>();
    for (const l of graph.links) {
      if (!neighbours.has(l.source)) neighbours.set(l.source, new Set());
      if (!neighbours.has(l.target)) neighbours.set(l.target, new Set());
      neighbours.get(l.source)!.add(l.target);
      neighbours.get(l.target)!.add(l.source);
    }
    const nodes = graph.nodes.map((node) => {
      const old = was.get(node.id);
      const s: SimNode = old ?? { node, r: 0, colour: null, born: now };
      s.node = node;
      s.colour = colourOf(node);
      next.set(node.id, s);
      return s;
    });
    // New ones by a neighbour already there, a little apart; with none, d3 places them (a spiral about the middle).
    for (const s of nodes) {
      if (s.x !== undefined) continue;
      const by = [...(neighbours.get(s.node.id) ?? [])].map((id) => was.get(id)).find((n) => n?.x !== undefined);
      if (by) {
        const a = Math.random() * Math.PI * 2;
        s.x = by.x! + Math.cos(a) * 20;
        s.y = by.y! + Math.sin(a) * 20;
      }
    }
    this.nodes = nodes;
    this.byId = next;
    this.neighbours = neighbours;
    this.links = graph.links.map((link) => ({ source: link.source, target: link.target, link }) as unknown as SimLink);
    this.sizeNodes();
    if (this.hovered && !next.has(this.hovered.node.id)) this.hovered = null;
    if (this.lit && !next.has(this.lit.node.id)) this.lit = null;
    this.sim.nodes(this.nodes);
    (this.sim.force('link') as ForceLink<SimNode, SimLink>).links(this.links);
    this.applyForces();
    // The first time, everything flows out from the middle; after, only what came settles in.
    this.sim.alpha(first ? 1 : Math.max(this.sim.alpha(), 0.3)).restart();
    // Followed as it settles anew, unless the view was zoomed or moved by hand.
    if (first) this.byHand = false;
    if (!this.byHand) this.following = true;
    this.wake();
  }

  /** Recoloured (a group changed), nothing moved. */
  recolour(colourOf: (n: GraphNode) => string | null): void {
    for (const s of this.nodes) s.colour = colourOf(s.node);
    this.wake();
  }

  setDisplay(d: Display): void {
    const sized = d.nodeSize !== this.display.nodeSize;
    this.display = { ...d };
    if (sized) {
      this.sizeNodes();
      this.applyForces();
      this.sim.alpha(Math.max(this.sim.alpha(), 0.15)).restart();
    }
    this.wake();
  }

  setForces(f: Forces): void {
    this.forces = { ...f };
    this.applyForces();
    this.sim.alpha(Math.max(this.sim.alpha(), 0.5)).restart();
  }

  /** The document open now, ringed (null: none). */
  setCurrent(id: string | null): void {
    this.current = id;
    this.wake();
  }

  /** Everything in view, eased there. */
  fit(): void {
    this.following = true;
    this.byHand = false;
    this.wake();
  }

  /** Zoomed in or out about the middle (the + and − buttons). */
  zoomBy(k: number): void {
    this.following = false;
    this.byHand = true;
    select(this.canvas).call(this.zoom.scaleBy, k);
  }

  focus(): void {
    this.canvas.focus();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.sim.stop();
    this.stops.forEach((s) => s());
    select(this.canvas).on('.zoom', null).on('.drag', null);
    this.canvas.remove();
  }

  // ── Laying out ─────────────────────────────────────────────────────────────

  private radius(n: GraphNode): number {
    return clamp(3.4 + 1.7 * Math.sqrt(n.weight), 3.4, 30) * this.display.nodeSize;
  }

  private sizeNodes(): void {
    for (const s of this.nodes) s.r = this.radius(s.node);
  }

  private applyForces(): void {
    const f = this.forces;
    const link = (this.sim.force('link') as ForceLink<SimNode, SimLink> | undefined) ?? forceLink<SimNode, SimLink>().id((d) => d.node.id);
    // d3's own strength (weaker where either end has many links), times the setting.
    const count = new Map<string, number>();
    for (const l of this.links) {
      const s = typeof l.source === 'object' ? (l.source as SimNode).node.id : String(l.source);
      const t = typeof l.target === 'object' ? (l.target as SimNode).node.id : String(l.target);
      count.set(s, (count.get(s) ?? 0) + 1);
      count.set(t, (count.get(t) ?? 0) + 1);
    }
    const idOf = (e: SimNode | string | number) => (typeof e === 'object' ? e.node.id : String(e));
    link
      .distance((l) => f.distance + ((l.source as SimNode).r ?? 0) + ((l.target as SimNode).r ?? 0))
      .strength((l) => (f.link / Math.min(count.get(idOf(l.source)) ?? 1, count.get(idOf(l.target)) ?? 1)) * (l.link.kind === 'broader' ? 0.6 : 1));
    this.sim
      .force('link', link)
      .force('charge', forceManyBody<SimNode>().strength((d) => -f.repel * (24 + d.r * 2)).distanceMax(600).theta(0.9))
      .force('x', forceX<SimNode>(0).strength(0.02 + f.center * 0.12))
      .force('y', forceY<SimNode>(0).strength(0.02 + f.center * 0.12))
      .force('center', forceCenter<SimNode>(0, 0).strength(0.05))
      .force('collide', forceCollide<SimNode>((d) => d.r + 2).strength(0.7).iterations(1));
  }

  // ── Drawing ────────────────────────────────────────────────────────────────

  /** Something changed: drawn at the next frame (and on, while anything moves or fades). */
  private wake(): void {
    this.dirty = true;
    if (!this.frame) this.frame = requestAnimationFrame(() => this.draw());
  }

  private resize(): void {
    const r = this.host.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.width = Math.max(1, r.width);
    this.height = Math.max(1, r.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    if (this.t === zoomIdentity) {
      this.t = zoomIdentity.translate(this.width / 2, this.height / 2).scale(1);
      select(this.canvas).call(this.zoom.transform, this.t);
    }
    this.wake();
  }

  /** The theme's colours, each resolved to what the canvas can draw (a probe given each, as CSS writes it). */
  private readColours(): void {
    const probe = document.createElement('span');
    probe.style.display = 'none';
    this.host.append(probe);
    const read = (css: string, fallback: string) => {
      probe.style.color = fallback;
      probe.style.color = css;
      return getComputedStyle(probe).color || fallback;
    };
    this.colours = {
      bg: read('var(--bg)', '#fff'),
      text: read('var(--text)', '#222'),
      muted: read('var(--muted)', '#888'),
      accent: read('var(--accent)', '#7c5cff'),
      node: read('color-mix(in srgb, var(--text) 52%, var(--bg))', '#999'),
      file: read('var(--text-yellow, var(--muted))', '#b8a040'),
      code: read('var(--text-green, var(--accent))', '#3a9'),
      font: getComputedStyle(this.host).fontFamily || 'system-ui, sans-serif',
    };
    probe.remove();
  }

  private local(e: MouseEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  /** The node at a point of the canvas (its own pixels), the nearest of any under it. */
  private nodeAt(x: number, y: number): SimNode | null {
    const [gx, gy] = this.t.invert([x, y]);
    const slack = 4 / this.t.k;
    let best: SimNode | null = null;
    let bestD = Infinity;
    for (const s of this.nodes) {
      if (s.x === undefined) continue;
      const d = Math.hypot(s.x - gx, s.y! - gy);
      if (d <= s.r + slack && d < bestD) {
        best = s;
        bestD = d;
      }
    }
    return best;
  }

  private setHovered(n: SimNode | null): void {
    if (n === this.hovered) return;
    this.hovered = n;
    if (n) this.lit = n;
    this.lightAt = performance.now();
    this.canvas.style.cursor = n ? 'pointer' : '';
    this.o.hover?.(n?.node ?? null);
    this.wake();
  }

  private key(e: KeyboardEvent): void {
    const step = e.shiftKey ? 160 : 40;
    const pan = (dx: number, dy: number) => {
      this.following = false;
      this.byHand = true;
      select(this.canvas).call(this.zoom.translateBy, dx / this.t.k, dy / this.t.k);
    };
    if (e.key === '+' || e.key === '=') this.zoomBy(1.25);
    else if (e.key === '-' || e.key === '_') this.zoomBy(0.8);
    else if (e.key === 'ArrowLeft') pan(step, 0);
    else if (e.key === 'ArrowRight') pan(-step, 0);
    else if (e.key === 'ArrowUp') pan(0, step);
    else if (e.key === 'ArrowDown') pan(0, -step);
    else if (e.key === '0') this.fit();
    else return;
    e.preventDefault();
  }

  /** Where the view would show every node, not closer than 1.6 times. */
  private fitting(): ZoomTransform | null {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const s of this.nodes) {
      if (s.x === undefined) continue;
      x0 = Math.min(x0, s.x - s.r);
      y0 = Math.min(y0, s.y! - s.r);
      x1 = Math.max(x1, s.x + s.r);
      y1 = Math.max(y1, s.y! + s.r);
    }
    if (!Number.isFinite(x0)) return null;
    const pad = 48;
    const k = clamp(Math.min((this.width - pad * 2) / Math.max(1, x1 - x0), (this.height - pad * 2) / Math.max(1, y1 - y0)), 0.04, 1.6);
    return zoomIdentity.translate(this.width / 2 - ((x0 + x1) / 2) * k, this.height / 2 - ((y0 + y1) / 2) * k).scale(k);
  }

  private draw(): void {
    this.frame = 0;
    const now = performance.now();
    let moving = this.sim.alpha() > this.sim.alphaMin() || !!this.dragging;

    // The view following the graph as it settles: eased toward where it all shows.
    if (this.following) {
      const to = this.fitting();
      if (to) {
        const a = 0.12;
        const k = this.t.k + (to.k - this.t.k) * a;
        const x = this.t.x + (to.x - this.t.x) * a;
        const y = this.t.y + (to.y - this.t.y) * a;
        const close = Math.abs(to.k - this.t.k) / to.k < 0.002 && Math.abs(to.x - this.t.x) < 0.5 && Math.abs(to.y - this.t.y) < 0.5;
        this.t = zoomIdentity.translate(x, y).scale(k);
        // Kept as the zoom's own, so a wheel or a drag goes on from here (its event, with no source, keeps following).
        this.drawing = true;
        select(this.canvas).call(this.zoom.transform, this.t);
        this.drawing = false;
        if (!close) moving = true;
        else if (!moving) this.following = false;
      }
    }

    // The light on the node under the pointer and its neighbours, fading in and out.
    const target = this.hovered ? 1 : 0;
    const dt = Math.min(1, (now - this.lightAt) / 220);
    this.light = target ? Math.max(this.light, ease(dt)) : Math.min(this.light, 1 - ease(dt));
    if (this.light !== target) moving = true;
    else if (!target) this.lit = null;

    const { g, t, colours: c, display } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.width, this.height);

    const lit = this.lit;
    const near = lit ? (this.neighbours.get(lit.node.id) ?? new Set<string>()) : null;
    const isLit = (s: SimNode) => !lit || s === lit || near!.has(s.node.id);
    const dim = 1 - 0.86 * this.light;
    const born = (s: SimNode) => {
      const a = clamp((now - s.born) / 450, 0, 1);
      if (a < 1) moving = true;
      return ease(a);
    };

    g.save();
    g.translate(t.x, t.y);
    g.scale(t.k, t.k);

    // Links: thin, quiet; those of the lit node in the accent.
    const width = (l: SimLink) => (l.link.kind === 'link' ? 1 : Math.min(1 + Math.sqrt(l.link.weight - 1) * 0.7, 5)) * display.linkThickness;
    const minWidth = 0.6 / t.k;
    for (const l of this.links) {
      const s = l.source as SimNode;
      const d = l.target as SimNode;
      if (s.x === undefined || d.x === undefined) continue;
      const hot = !!lit && (s === lit || d === lit);
      const fade = Math.min(born(s), born(d));
      g.globalAlpha = (hot ? 0.3 + 0.7 * this.light : lit ? 0.24 * dim : 0.24) * fade;
      g.strokeStyle = hot && this.light > 0.05 ? c.accent : c.muted;
      g.lineWidth = Math.max(width(l) * (hot ? 1.3 : 1), minWidth);
      g.setLineDash(l.link.kind === 'broader' ? [4, 3] : []);
      g.beginPath();
      g.moveTo(s.x, s.y!);
      g.lineTo(d.x, d.y!);
      g.stroke();
      if (display.arrows && (l.link.kind === 'link' || l.link.kind === 'broader')) this.arrow(s, d, g.lineWidth);
    }
    g.setLineDash([]);

    // Nodes.
    for (const s of this.nodes) {
      if (s.x === undefined) continue;
      const on = isLit(s);
      g.globalAlpha = (on ? 1 : dim) * born(s);
      g.fillStyle = s === lit && this.light > 0.05 ? c.accent : this.fill(s);
      g.beginPath();
      g.arc(s.x, s.y!, s.r, 0, Math.PI * 2);
      if (s.node.kind === 'missing') {
        g.globalAlpha *= 0.55;
        g.fill();
      } else g.fill();
      if (s.node.id === this.current) {
        g.globalAlpha = born(s);
        g.strokeStyle = c.accent;
        g.lineWidth = Math.max(2 / t.k, 1);
        g.beginPath();
        g.arc(s.x, s.y!, s.r + 3 / t.k + 1, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.restore();

    // Names, in the page's own pixels (crisp at any zoom), fading in as it is zoomed in; the lit ones always.
    const zoomed = clamp((Math.log2(t.k) + 0.5 - display.textFade * 0.45) / 0.8, 0, 1);
    const size = 12;
    g.font = `${size}px ${c.font}`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    const labels: SimNode[] = [];
    for (const s of this.nodes) {
      if (s.x === undefined) continue;
      const on = isLit(s) && !!lit;
      const a = (on ? Math.max(zoomed, this.light) : zoomed * (lit ? dim : 1)) * born(s);
      if (a < 0.02) continue;
      const sx = t.applyX(s.x);
      const sy = t.applyY(s.y!);
      if (sx < -200 || sx > this.width + 200 || sy < -40 || sy > this.height + 40) continue;
      if (s === lit) {
        labels.push(s);
        continue;
      }
      g.globalAlpha = a * 0.9;
      g.fillStyle = c.text;
      g.fillText(this.short(s.node.label), sx, sy + s.r * t.k + 4);
    }
    // The lit node's name last, over the others, whole and with the page behind it.
    for (const s of labels) {
      const sx = t.applyX(s.x!);
      const sy = t.applyY(s.y!) + s.r * t.k + 4;
      g.font = `600 ${size + 1}px ${c.font}`;
      const w = g.measureText(s.node.label).width;
      g.globalAlpha = 0.85 * this.light;
      g.fillStyle = c.bg;
      g.beginPath();
      g.roundRect(sx - w / 2 - 6, sy - 3, w + 12, size + 8, 6);
      g.fill();
      g.globalAlpha = Math.max(this.light, zoomed);
      g.fillStyle = c.text;
      g.fillText(s.node.label, sx, sy);
    }
    g.globalAlpha = 1;

    if (moving || this.dirty) {
      this.dirty = false;
      if (moving) this.frame = requestAnimationFrame(() => this.draw());
    }
  }

  private fill(s: SimNode): string {
    if (s.colour) return s.colour;
    const c = this.colours;
    switch (s.node.kind) {
      case 'code':
        return s.node.color ?? c.code;
      case 'file':
        return c.file;
      case 'missing':
        return c.muted;
      default:
        return c.node;
    }
  }

  private short(label: string): string {
    return label.length > 42 ? `${label.slice(0, 40)}…` : label;
  }

  /** An arrowhead where a link meets the node it goes to. */
  private arrow(s: SimNode, d: SimNode, width: number): void {
    const dx = d.x! - s.x!;
    const dy = d.y! - s.y!;
    const len = Math.hypot(dx, dy);
    if (len < d.r + 2) return;
    const ux = dx / len;
    const uy = dy / len;
    const tipX = d.x! - ux * (d.r + 1);
    const tipY = d.y! - uy * (d.r + 1);
    const size = Math.max(4, width * 4);
    const g = this.g;
    g.fillStyle = g.strokeStyle;
    g.beginPath();
    g.moveTo(tipX, tipY);
    g.lineTo(tipX - ux * size - uy * size * 0.55, tipY - uy * size + ux * size * 0.55);
    g.lineTo(tipX - ux * size + uy * size * 0.55, tipY - uy * size - ux * size * 0.55);
    g.closePath();
    g.fill();
  }
}
