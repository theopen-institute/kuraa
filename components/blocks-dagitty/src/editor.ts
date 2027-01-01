// A causal diagram changed from its drawing (0784), as other drawing apps change theirs: double-click to add a
// variable, named in place; drag from a dot on a variable to join it to another, or to empty space for a new one,
// already joined; a toolbar beside what is selected says what it is and changes it; Delete removes, Enter renames, Esc
// leaves. Beside it, what DAGitty works out of the model: what to adjust for, which paths bias, what can be tested.
//
// The model is DAGitty's (parsed, written, laid out and analysed by its library); the drawing and everything done to it
// are Kuraa's. Each change writes the block's text anew, one step for Undo.
import type { BlockEditing, BlockEditOptions } from '@kuraa-writer/format-kit';
import {
  analyse, freeName, keepBounds, kindOf, link, linkKey, nameProblem, relink, roleOf, ROLES, setRole,
  type Analysis, type DagittyLibrary, type Edge, type Graph, type LinkKind, type Role, type Vertex,
} from './model.js';
import {
  bendOf, bendThrough, crowdedLinks, drawLink, drawNode, fit, FONT_PX, linkColour, linkShape, NODE_H, nodeShapes, nodeSize, palette,
  ROLE_FILL, svgEl, toModel, toScreen, type Measure, type NodeShape, type Palette, type View,
} from './scene.js';
import { W } from './words.js';

/** How the editor reads and lays out a block's text: the renderer's own (index.ts), so both draw it alike. */
export interface EditorModel {
  lib: DagittyLibrary;
  /** The text read as a model, laid out where it gives no places; throws where it cannot be read. */
  read(text: string): Graph;
  /** The model laid out anew, the same for the same model. */
  layout(g: Graph): void;
  measure(font: string): Measure;
}

type Selection =
  | { kind: 'node'; id: string }
  /** Several variables, two at least (1137): moved, marked and deleted together. */
  | { kind: 'nodes'; ids: string[] }
  | { kind: 'link'; key: string }
  | null;

/** These variables selected: none, one, or several. */
const selecting = (ids: string[]): Selection => (ids.length > 1 ? { kind: 'nodes', ids } : ids.length ? { kind: 'node', id: ids[0]! } : null);

/** A name being typed: a new variable's (at a place, perhaps joined to another), or one being renamed. */
type Naming =
  | { kind: 'new'; x: number; y: number; from?: string; to?: string; then?: string }
  | { kind: 'rename'; id: string; then?: string };

type Gesture =
  /** The variables selected moved, `placed` where each was, and each bend of a link between two of them; `id` is the one pressed, null with Shift. */
  | { kind: 'move'; id: string | null; placed: { of: Vertex | Edge; x: number; y: number }[]; x0: number; y0: number; moved: boolean }
  /** A box drawn with Shift: the variables in it selected, beside those that were (`had`). */
  | { kind: 'box'; had: string[]; x: number; y: number; x0: number; y0: number }
  /** A link bent by the dot at its middle (1142), `dx`, `dy` from where it was pressed to the middle itself. */
  | { kind: 'bend'; key: string; dx: number; dy: number; x0: number; y0: number; moved: boolean }
  | { kind: 'join'; from: string; x: number; y: number; x0: number; y0: number; over: string | null }
  | { kind: 'pan'; x0: number; y0: number; ox: number; oy: number; moved: boolean };

/** How far a press may move and still be a click, in pixels. */
const SLOP = 4;
const DOUBLE_MS = 400;
const STAGE_MIN_H = 300;
const STAGE_MAX_H = 560;
/** Wide enough for the panel beside the drawing; narrower, it goes below. */
const PANEL_BESIDE = 720;

const cssValue = (v: string | undefined, or: string) => (v && !/[;{}<>]/.test(v) ? v : or);

export function openEditor(el: HTMLElement, text: string, o: BlockEditOptions, m: EditorModel): BlockEditing {
  return new DiagramEditor(el, text, o, m);
}

class DiagramEditor implements BlockEditing {
  private g: Graph | null = null;
  private last: string;
  private view: View = { scale: 100, ox: 0, oy: 0 };
  private analysis: Analysis | null = null;
  private sel: Selection = null;
  private hover: string | null = null;
  private naming: Naming | null = null;
  private gesture: Gesture | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;
  private panelShown = true;
  private gone = false;
  /**
   * A press being handled: the drawing is not drawn anew until its mouse events have gone by. WebKit sends the press's
   * mousedown to the element pressed even when it has been taken out of the page, and so moves the focus out of the
   * block, which closes the editor.
   */
  private pressing = false;
  private drawLater = false;
  private readonly pal: Palette;
  private readonly measure: Measure;
  private shapes = new Map<string, NodeShape>();

  private readonly root = document.createElement('div');
  private readonly stage = document.createElement('div');
  private readonly svg = svgEl('svg', { class: 'kd-svg' }) as SVGSVGElement;
  private readonly overlay = document.createElement('div');
  private readonly toolbar = document.createElement('div');
  private readonly input = document.createElement('input');
  private readonly notice = document.createElement('p');
  private readonly empty = document.createElement('div');
  private readonly panel = document.createElement('aside');
  private readonly panelBtn: HTMLButtonElement;
  private readonly resize: ResizeObserver;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly el: HTMLElement, text: string, private readonly o: BlockEditOptions, private readonly m: EditorModel) {
    this.last = text;
    this.pal = palette(o.tokens, o.scheme);
    this.measure = m.measure(this.pal.font);
    this.panelBtn = this.button(W.analysis, W.analysisTitle, () => {
      this.panelShown = !this.panelShown;
      this.layoutPanel();
    });
    this.build();
    this.resize = new ResizeObserver(() => {
      this.layoutPanel();
      this.render();
    });
    this.resize.observe(this.root);
    this.load(text, true);
    this.stage.focus({ preventScroll: true });
  }

  // --- Built --------------------------------------------------------------------------------------------------------

  private build(): void {
    const t = this.o.tokens;
    const style = document.createElement('style');
    const e = '.kuraa-dagitty-editor';
    style.textContent = [
      `${e} { --kd-text: ${cssValue(t.text, '#1d1c1a')}; --kd-muted: ${cssValue(t.muted, '#635f58')}; --kd-border: ${cssValue(t.border, '#e2ded6')}; --kd-bg: ${cssValue(t.bg, '#fbfaf8')}; --kd-surface: ${cssValue(t.surface ?? t.bg, '#fefdfa')}; --kd-panel: ${cssValue(t.panel, '#f3f1ed')}; --kd-accent: ${cssValue(t.accent, '#2f6f5e')}; --kd-accent-soft: ${cssValue(t['accent-soft'], '#e3efe9')}; --kd-warn: ${cssValue(t.warn, '#9a3412')};`,
      `  font-family: ${cssValue(t.font, 'system-ui, sans-serif')}; color: var(--kd-text); font-size: 13px; line-height: 1.4; text-align: left; }`,
      `${e} [hidden] { display: none !important; }`,
      `${e} h4, ${e} p, ${e} section { font-family: inherit; font-style: normal; letter-spacing: normal; }`,
      `${e} button { font: inherit; color: var(--kd-text); background: var(--kd-surface); border: 1px solid var(--kd-border); border-radius: 7px; height: 30px; padding: 0 10px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }`,
      `${e} button:hover { border-color: var(--kd-muted); }`,
      `${e} button[aria-pressed="true"] { background: var(--kd-accent-soft); border-color: var(--kd-accent); }`,
      `${e} button.kd-danger { color: var(--kd-warn); }`,
      `${e} .kd-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px; border-bottom: 1px solid var(--kd-border); }`,
      `${e} .kd-bar .kd-space { flex: 1 1 auto; }`,
      `${e} .kd-body { display: flex; }`,
      `${e} .kd-body.kd-below { flex-direction: column; }`,
      `${e} .kd-stage { position: relative; flex: 1 1 auto; min-width: 0; outline: none; overflow: hidden; background-color: var(--kd-bg); background-image: radial-gradient(color-mix(in srgb, var(--kd-muted) 35%, transparent) 1px, transparent 1px); background-size: 20px 20px; }`,
      `${e} .kd-stage:focus-visible { box-shadow: inset 0 0 0 1px var(--kd-accent); }`,
      `${e} .kd-svg { display: block; touch-action: none; user-select: none; -webkit-user-select: none; }`,
      `${e} .kd-svg [data-node] { cursor: grab; }`,
      `${e} .kd-svg [data-handle] { cursor: crosshair; }`,
      `${e} .kd-svg [data-link] { cursor: pointer; }`,
      `${e} .kd-svg [data-bend] { cursor: move; }`,
      `${e} .kd-toolbar { position: absolute; display: flex; flex-wrap: wrap; gap: 2px; padding: 4px; background: var(--kd-surface); border: 1px solid var(--kd-border); border-radius: 10px; box-shadow: 0 6px 20px rgba(0,0,0,0.16); max-width: calc(100% - 8px); box-sizing: border-box; }`,
      `${e} .kd-toolbar button { border-color: transparent; padding: 0 7px; gap: 5px; font-size: 12.5px; }`,
      `${e} .kd-toolbar button[aria-pressed="true"] { border-color: var(--kd-accent); }`,
      `${e} .kd-toolbar .kd-sep { width: 1px; align-self: stretch; margin: 4px 3px; background: var(--kd-border); }`,
      `${e} .kd-swatch { width: 12px; height: 12px; border-radius: 6px; box-sizing: border-box; flex: none; }`,
      `${e} .kd-name { position: absolute; box-sizing: border-box; height: ${NODE_H}px; border-radius: ${NODE_H / 2}px; border: 2px solid var(--kd-accent); background: var(--kd-surface); color: var(--kd-text); font: 500 ${FONT_PX}px ${cssValue(t.font, 'system-ui, sans-serif')}; text-align: center; padding: 0 12px; outline: none; box-shadow: 0 0 0 4px color-mix(in srgb, var(--kd-accent) 20%, transparent); }`,
      `${e} .kd-notice { position: absolute; left: 8px; bottom: 8px; margin: 0; padding: 4px 8px; border-radius: 6px; background: var(--kd-surface); border: 1px solid var(--kd-border); color: var(--kd-warn); max-width: calc(100% - 16px); }`,
      `${e} .kd-empty { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 20px 24px; background: var(--kd-surface); border: 1px solid var(--kd-border); border-radius: 12px; text-align: center; max-width: calc(100% - 48px); box-sizing: border-box; }`,
      `${e} .kd-empty strong { font-size: 15px; }`,
      `${e} .kd-empty button { height: 36px; background: var(--kd-text); color: var(--kd-bg); border-color: var(--kd-text); }`,
      `${e} .kd-empty p { margin: 0; color: var(--kd-muted); }`,
      `${e} .kd-panel { flex: 0 0 260px; box-sizing: border-box; padding: 14px 16px; border-left: 1px solid var(--kd-border); display: flex; flex-direction: column; gap: 14px; overflow-wrap: anywhere; }`,
      `${e} .kd-below .kd-panel { flex: none; border-left: none; border-top: 1px solid var(--kd-border); }`,
      `${e} .kd-panel h4 { margin: 0 0 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--kd-muted); }`,
      `${e} .kd-panel p { margin: 0; }`,
      `${e} .kd-panel .kd-effect { font-size: 15px; font-weight: 600; }`,
      `${e} .kd-panel .kd-muted { color: var(--kd-muted); }`,
      `${e} .kd-set { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 4px; }`,
      `${e} .kd-chip { padding: 1px 8px; border: 1.5px solid var(--kd-muted); border-radius: 10px; }`,
      `${e} .kd-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 8px 10px; border-top: 1px solid var(--kd-border); font-size: 12px; }`,
      `${e} .kd-legend span { display: inline-flex; align-items: center; gap: 6px; }`,
      `${e} .kd-legend .kd-line { width: 18px; height: 0; border-top: 2px solid; }`,
      `${e} .kd-legend .kd-hint { color: var(--kd-muted); margin-left: auto; }`,
    ].join('\n');

    this.root.className = 'kuraa-dagitty-editor';
    const bar = document.createElement('div');
    bar.className = 'kd-bar';
    const space = document.createElement('span');
    space.className = 'kd-space';
    bar.append(
      this.button(W.addVariable, W.addVariableTitle, () => this.newAtCentre()),
      this.button(W.tidy, W.tidyTitle, () => this.tidy()),
      this.button(W.fit, W.fitTitle, () => this.fitView(true)),
      space,
      this.panelBtn,
    );

    this.stage.className = 'kd-stage';
    this.stage.tabIndex = 0;
    this.stage.setAttribute('role', 'application');
    this.stage.setAttribute('aria-label', W.hint);
    this.overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    this.toolbar.className = 'kd-toolbar';
    this.toolbar.setAttribute('role', 'toolbar');
    this.toolbar.style.pointerEvents = 'auto';
    this.toolbar.hidden = true;
    this.input.className = 'kd-name';
    this.input.type = 'text';
    this.input.maxLength = 80;
    this.input.setAttribute('aria-label', W.nameField);
    this.input.style.pointerEvents = 'auto';
    this.input.hidden = true;
    this.notice.className = 'kd-notice';
    this.notice.setAttribute('aria-live', 'polite');
    this.notice.hidden = true;
    this.empty.className = 'kd-empty';
    this.empty.style.pointerEvents = 'auto';
    const title = document.createElement('strong');
    title.textContent = W.empty;
    const or = document.createElement('p');
    or.textContent = W.emptyOr;
    this.empty.append(title, this.button(W.emptyStart, '', () => this.start()), or);
    this.empty.hidden = true;
    this.overlay.append(this.toolbar, this.empty, this.input, this.notice);
    this.stage.append(this.svg, this.overlay);

    this.panel.className = 'kd-panel';
    this.panel.setAttribute('aria-label', W.analysis);
    const body = document.createElement('div');
    body.className = 'kd-body';
    body.append(this.stage, this.panel);

    const legend = document.createElement('div');
    legend.className = 'kd-legend';
    for (const r of ROLES) {
      const s = document.createElement('span');
      s.append(this.swatch(r), W.role[r]);
      legend.append(s);
    }
    for (const [colour, label] of [[this.pal.causal, W.legendCausal], [this.pal.biasing, W.legendBiasing]] as const) {
      const s = document.createElement('span');
      const line = document.createElement('i');
      line.className = 'kd-line';
      line.style.borderColor = colour;
      s.append(line, label);
      legend.append(s);
    }
    const hint = document.createElement('span');
    hint.className = 'kd-hint';
    hint.textContent = W.hint;
    legend.append(hint);

    this.root.append(style, bar, body, legend);
    this.el.replaceChildren(this.root);

    // A press anywhere but in the name field keeps the focus where it is (on the drawing): a button pressed takes it
    // nowhere, as WebKit's would, which would close the editor.
    this.root.addEventListener('mousedown', (ev) => {
      if (ev.target !== this.input) ev.preventDefault();
    });
    this.svg.addEventListener('pointerdown', (ev) => this.down(ev));
    this.svg.addEventListener('pointermove', (ev) => this.move(ev));
    this.svg.addEventListener('pointerup', (ev) => this.up(ev));
    this.svg.addEventListener('pointercancel', () => this.cancelGesture());
    this.svg.addEventListener('pointerleave', () => {
      if (!this.gesture && this.hover) {
        this.hover = null;
        this.render();
      }
    });
    this.svg.addEventListener('wheel', (ev) => this.wheel(ev), { passive: false });
    this.stage.addEventListener('keydown', (ev) => this.key(ev));
    this.input.addEventListener('keydown', (ev) => this.nameKey(ev));
    this.input.addEventListener('blur', () => {
      if (!this.gone && this.naming) this.finishNaming(false);
    });
    this.layoutPanel();
  }

  private button(label: string, title: string, fn: () => void, cls?: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (title) b.title = title;
    if (cls) b.className = cls;
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      fn();
      if (!this.gone && !this.naming) this.stage.focus({ preventScroll: true });
    });
    return b;
  }

  /** A role's colour, as a small round mark. */
  private swatch(r: Role): HTMLElement {
    const s = document.createElement('i');
    s.className = 'kd-swatch';
    const p = this.pal;
    const look: Record<Role, string> = {
      exposure: `background:${ROLE_FILL.exposure};border:1px solid #8a9a00`,
      outcome: `background:${ROLE_FILL.outcome};border:1px solid #00739f`,
      adjusted: `background:${p.surface};border:3px solid ${p.text}`,
      latent: `background:${p.bg};border:1.5px dashed ${p.muted}`,
      selected: `background:${p.surface};border:3px double ${p.text}`,
    };
    s.style.cssText = look[r];
    return s;
  }

  // --- The model --------------------------------------------------------------------------------------------------

  /** The block's text shown: read, worked out, drawn; what cannot be read leaves the drawing as it was. */
  private load(text: string, first: boolean): void {
    let g: Graph;
    try {
      g = this.m.read(text);
    } catch (e) {
      if (first) this.say(String((e as Error)?.message ?? e).split('\n')[0] ?? '', true);
      return;
    }
    this.g = g;
    this.analysis = analyse(this.m.lib, g);
    if (this.sel?.kind !== 'link') this.sel = selecting(this.chosen().filter((id) => g.getVertex(id)));
    if (this.sel?.kind === 'link' && !this.edge(this.sel.key)) this.sel = null;
    if (first) this.fitView(false);
    this.renderPanel();
    this.render();
  }

  /** What was changed in the drawing, written as the block's text: one step for Undo. */
  private commit(): void {
    const g = this.g;
    if (!g) return;
    keepBounds(g);
    const t = g.toString().replace(/\s+$/, '');
    this.analysis = analyse(this.m.lib, g);
    this.renderPanel();
    this.render();
    if (t === this.last) return;
    this.last = t;
    this.o.change(t);
  }

  /** The variables selected. */
  private chosen(): string[] {
    const sel = this.sel;
    return sel?.kind === 'node' ? [sel.id] : sel?.kind === 'nodes' ? sel.ids : [];
  }

  /** These variables, and the bends of the links between them, each with where it is: what moves as they are moved. */
  private placed(ids: string[]): { of: Vertex | Edge; x: number; y: number }[] {
    const g = this.g;
    if (!g) return [];
    const bent = g.getEdges().filter((e) => e.layout_pos_x !== undefined && ids.includes(e.v1.id) && ids.includes(e.v2.id));
    const moving = [...ids.flatMap((id) => g.getVertex(id) ?? []), ...bent];
    return moving.map((of) => ({ of, x: of.layout_pos_x ?? 0, y: of.layout_pos_y ?? 0 }));
  }

  /** Where a link's middle is drawn. */
  private middle(e: Edge, a: NodeShape, b: NodeShape): { x: number; y: number } {
    return linkShape(a, b, bendOf(this.view, e, a, b, !!this.g && crowdedLinks(this.g).has(e)), false, false).mid;
  }

  /** A link bent so that its middle is at `at`; all but straight, as it is drawn with no bend of its own. */
  private bend(key: string, at: { x: number; y: number }): void {
    const e = this.edge(key);
    const a = e && this.shapes.get(e.v1.id);
    const b = e && this.shapes.get(e.v2.id);
    if (!e || !a || !b) return;
    const to = bendThrough(a, b, at);
    if (to) {
      const m = toModel(this.view, to.x, to.y);
      Object.assign(e, { layout_pos_x: m.x, layout_pos_y: m.y });
    } else {
      delete e.layout_pos_x;
      delete e.layout_pos_y;
    }
  }

  private edge(key: string): Edge | undefined {
    return this.g?.getEdges().find((e) => linkKey(e) === key);
  }

  private say(text: string, stay = false): void {
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.notice.textContent = text;
    this.notice.hidden = !text;
    if (text && !stay) this.noticeTimer = setTimeout(() => (this.notice.hidden = true), 5000);
  }

  // --- The view -----------------------------------------------------------------------------------------------------

  private width(): number {
    return this.stage.clientWidth || Math.max(240, this.o.width - (this.panelBeside() ? 260 : 0));
  }

  private panelBeside(): boolean {
    return (this.root.clientWidth || this.o.width) >= PANEL_BESIDE;
  }

  private layoutPanel(): void {
    this.panel.hidden = !this.panelShown;
    this.panelBtn.setAttribute('aria-pressed', String(this.panelShown));
    this.root.querySelector('.kd-body')?.classList.toggle('kd-below', !this.panelBeside());
  }

  /** The whole diagram shown, as large as fits; the drawing's height made to hold it (once, as it opens). */
  private fitView(again: boolean): void {
    const g = this.g;
    if (!g) return;
    const pts = g.getVertices().map((v) => ({ x: v.layout_pos_x ?? 0, y: v.layout_pos_y ?? 0, w: nodeSize(v.id, roleOf(g, v), this.measure).d }));
    // Fitted again: within the height it has. As it opens: a height that holds it.
    const h = again ? this.stage.clientHeight || STAGE_MIN_H : null;
    const f = fit(pts, this.width(), { minH: h ?? STAGE_MIN_H, maxH: h ?? STAGE_MAX_H, spread: 220 });
    this.view = f.view;
    if (h === null) this.stage.style.height = `${f.height}px`;
    this.render();
  }

  private point(ev: { clientX: number; clientY: number }): { x: number; y: number } {
    const r = this.svg.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  // --- Drawn ----------------------------------------------------------------------------------------------------------

  private render(): void {
    if (this.gone) return;
    if (this.pressing) {
      this.drawLater = true;
      return;
    }
    this.drawLater = false;
    const g = this.g;
    const w = this.width();
    const h = this.stage.clientHeight || STAGE_MIN_H;
    this.svg.setAttribute('width', String(w));
    this.svg.setAttribute('height', String(h));
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.svg.style.fontFamily = this.pal.font;
    const links = svgEl('g', {});
    const nodes = svgEl('g', {});
    const over = svgEl('g', {});
    this.shapes = g ? nodeShapes(g, this.view, this.measure) : new Map();
    const p = this.pal;
    const selected = new Set(this.chosen());
    if (g) {
      const crowded = crowdedLinks(g);
      for (const e of g.getEdges()) {
        const a = this.shapes.get(e.v1.id);
        const b = this.shapes.get(e.v2.id);
        if (!a || !b) continue;
        const key = linkKey(e);
        const chosen = this.sel?.kind === 'link' && this.sel.key === key;
        const bend = bendOf(this.view, e, a, b, crowded.has(e));
        const { el, shape } = drawLink(e, a, b, bend, chosen ? p.accent : linkColour(e, this.analysis, p), chosen ? 2.5 : 1.5);
        const hit = svgEl('path', { d: shape.d, fill: 'none', stroke: 'transparent', 'stroke-width': 14, 'data-link': key, 'pointer-events': 'stroke' });
        links.append(el, hit);
        // The dot it is bent by, on the one selected.
        if (chosen && !this.naming) {
          over.append(svgEl('circle', { cx: shape.mid.x, cy: shape.mid.y, r: 13, fill: 'transparent', 'data-bend': key }));
          over.append(svgEl('circle', { cx: shape.mid.x, cy: shape.mid.y, r: 5, fill: p.surface, stroke: p.accent, 'stroke-width': 2, 'data-bend': key }));
        }
      }
      for (const n of this.shapes.values()) {
        const naming = this.naming?.kind === 'rename' && this.naming.id === n.id;
        const node = drawNode(n, p);
        node.setAttribute('data-node', n.id);
        if (naming) node.setAttribute('opacity', '0');
        nodes.append(node);
        const chosen = selected.has(n.id);
        const target = this.gesture?.kind === 'join' && this.gesture.over === n.id;
        if (chosen || target) {
          over.append(svgEl('circle', { cx: n.x, cy: n.y, r: n.w / 2 + 4, fill: 'none', stroke: p.accent, 'stroke-width': 2, 'pointer-events': 'none' }));
        }
      }
      // The dots a link is drawn from: on the variable under the pointer, and on the one selected.
      const dotted = new Set<string>();
      if (!this.gesture && !this.naming) {
        if (this.hover) dotted.add(this.hover);
        if (this.sel?.kind === 'node') dotted.add(this.sel.id);
      }
      for (const id of dotted) {
        const n = this.shapes.get(id);
        if (!n) continue;
        for (const [x, y] of [[n.x, n.y - n.h / 2], [n.x, n.y + n.h / 2], [n.x - n.w / 2, n.y], [n.x + n.w / 2, n.y]] as const) {
          over.append(svgEl('circle', { cx: x, cy: y, r: 13, fill: 'transparent', 'data-handle': id }));
          over.append(svgEl('circle', { cx: x, cy: y, r: 5, fill: p.surface, stroke: p.accent, 'stroke-width': 2, 'data-handle': id }));
        }
      }
      // A link being drawn, to where the pointer is, or to the variable it is over.
      const gs = this.gesture;
      if (gs?.kind === 'join') {
        const a = this.shapes.get(gs.from);
        const b = gs.over ? this.shapes.get(gs.over) : null;
        if (a) over.append(this.ghost(a, b ?? { x: gs.x, y: gs.y }));
      }
      if (gs?.kind === 'box') {
        over.append(svgEl('rect', { x: Math.min(gs.x0, gs.x), y: Math.min(gs.y0, gs.y), width: Math.abs(gs.x - gs.x0), height: Math.abs(gs.y - gs.y0), fill: p.accent, 'fill-opacity': 0.12, stroke: p.accent, 'pointer-events': 'none' }));
      }
      // A new variable being named, and the link it will have.
      const nm = this.naming;
      if (nm?.kind === 'new') {
        const at = toScreen(this.view, nm.x, nm.y);
        const shape: NodeShape = { id: this.input.value || ' ', x: at.x, y: at.y, w: this.nameWidth(), h: NODE_H, role: null };
        const other = nm.from ?? nm.to;
        const o = other ? this.shapes.get(other) : undefined;
        if (o) over.append(nm.from ? this.ghost(o, shape) : this.ghost(shape, o));
      }
    }
    this.svg.replaceChildren(links, nodes, over);
    this.empty.hidden = !g || g.getVertices().length > 0 || !!this.naming;
    this.placeName();
    this.placeToolbar();
  }

  /** A dashed link, from a variable to a point or to another variable, with its head. */
  private ghost(a: NodeShape, b: { x: number; y: number; w?: number }): SVGElement {
    const to: NodeShape = 'w' in b && b.w ? (b as NodeShape) : { id: '', x: b.x, y: b.y, w: 0.01, h: 0.01, role: null };
    const fake = { v1: { id: a.id }, v2: { id: to.id }, directed: 1 } as Edge;
    const { el } = drawLink(fake, a, to, null, this.pal.accent, 2);
    el.setAttribute('pointer-events', 'none');
    el.firstElementChild?.setAttribute('stroke-dasharray', '6 5');
    return el;
  }

  private nameWidth(): number {
    return Math.max(140, Math.ceil(this.measure(this.input.value || W.newName)) + 52);
  }

  private placeName(): void {
    const nm = this.naming;
    const input = this.input;
    if (!nm) {
      input.hidden = true;
      return;
    }
    const at = nm.kind === 'new' ? toScreen(this.view, nm.x, nm.y) : this.shapes.get(nm.id);
    if (!at) return;
    const w = this.nameWidth();
    input.hidden = false;
    input.style.width = `${w}px`;
    input.style.left = `${at.x - w / 2}px`;
    input.style.top = `${at.y - NODE_H / 2}px`;
  }

  // --- Toolbars -----------------------------------------------------------------------------------------------------

  private placeToolbar(): void {
    const tb = this.toolbar;
    const sel = this.sel;
    const g = this.g;
    if (!g || !sel || this.gesture?.kind === 'move' || this.gesture?.kind === 'join' || this.gesture?.kind === 'box' || this.gesture?.kind === 'bend' || this.naming) {
      tb.hidden = true;
      return;
    }
    /** Where it may go: centred on `x`, with its top at `top` (below) or its bottom at `bottom` (above). */
    let spots: ({ x: number; top: number } | { x: number; bottom: number })[];
    tb.replaceChildren();
    if (sel.kind !== 'link') {
      const ids = this.chosen();
      const at = ids.flatMap((id) => this.shapes.get(id) ?? []);
      if (!at.length) return void (tb.hidden = true);
      tb.setAttribute('aria-label', sel.kind === 'node' ? W.variableToolbar(sel.id) : W.variablesToolbar(ids.length));
      for (const r of ROLES) {
        const b = this.button(W.role[r], W.roleTitle[r], () => this.toggleRole(ids, r));
        b.prepend(this.swatch(r));
        b.setAttribute('aria-pressed', String(this.allAre(ids, r)));
        tb.append(b);
      }
      tb.append(this.sep());
      if (sel.kind === 'node') tb.append(this.button(W.rename, 'Enter', () => this.rename(sel.id)));
      tb.append(this.button(W.remove, 'Delete', () => this.removeSelected(), 'kd-danger'));
      const x = (Math.min(...at.map((n) => n.x)) + Math.max(...at.map((n) => n.x))) / 2;
      spots = [{ x, top: Math.max(...at.map((n) => n.y + n.h / 2)) + 10 }, { x, bottom: Math.min(...at.map((n) => n.y - n.h / 2)) - 10 }];
    } else {
      const e = this.edge(sel.key);
      const a = e && this.shapes.get(e.v1.id);
      const b = e && this.shapes.get(e.v2.id);
      if (!e || !a || !b) return void (tb.hidden = true);
      tb.setAttribute('aria-label', W.linkToolbar(e.v1.id, e.v2.id));
      const kind = kindOf(e);
      for (const k of ['directed', 'bidirected', 'undirected'] as LinkKind[]) {
        const btn = this.button(W.link[k], W.linkTitle[k], () => this.relink(e, k, false));
        btn.setAttribute('aria-pressed', String(kind === k));
        tb.append(btn);
      }
      if (kind === 'directed') tb.append(this.button(W.flip, W.flipTitle, () => this.relink(e, 'directed', true)));
      tb.append(this.sep(), this.button(W.remove, 'Delete', () => this.removeSelected(), 'kd-danger'));
      const mid = this.middle(e, a, b);
      const top = Math.min(a.y - a.h / 2, b.y - b.h / 2, mid.y);
      const bottom = Math.max(a.y + a.h / 2, b.y + b.h / 2, mid.y);
      spots = [{ x: mid.x, bottom: mid.y - 14 }, { x: mid.x, top: mid.y + 14 }, { x: mid.x, bottom: top - 10 }, { x: mid.x, top: bottom + 10 }];
    }
    tb.hidden = false;
    const w = this.width();
    const h = this.stage.clientHeight;
    const tw = tb.offsetWidth;
    const th = tb.offsetHeight;
    // The first spot that covers the least of the variables, within the drawing.
    const boxes = [...this.shapes.values()].map((n) => ({ x0: n.x - n.w / 2 - 4, y0: n.y - n.h / 2 - 4, x1: n.x + n.w / 2 + 4, y1: n.y + n.h / 2 + 4 }));
    let best: { left: number; top: number; cost: number } | null = null;
    for (const s of spots) {
      const left = Math.min(Math.max(4, s.x - tw / 2), Math.max(4, w - tw - 4));
      const top = 'top' in s ? s.top : s.bottom - th;
      let cost = top < 2 || top + th > h - 2 ? 1e9 : 0;
      for (const b of boxes) cost += Math.max(0, Math.min(left + tw, b.x1) - Math.max(left, b.x0)) * Math.max(0, Math.min(top + th, b.y1) - Math.max(top, b.y0));
      if (!best || cost < best.cost) best = { left, top, cost };
    }
    tb.style.left = `${best!.left}px`;
    tb.style.top = `${Math.min(Math.max(2, best!.top), Math.max(2, h - th - 2))}px`;
  }

  private sep(): HTMLElement {
    const s = document.createElement('span');
    s.className = 'kd-sep';
    return s;
  }

  // --- The panel ------------------------------------------------------------------------------------------------------

  private renderPanel(): void {
    const a = this.analysis;
    const p = this.panel;
    p.replaceChildren();
    if (!a) return;
    const section = (title: string, ...children: (Node | string)[]) => {
      const s = document.createElement('section');
      const h = document.createElement('h4');
      h.textContent = title;
      s.append(h, ...children);
      p.append(s);
    };
    const para = (text: string, cls?: string) => {
      const x = document.createElement('p');
      x.textContent = text;
      if (cls) x.className = cls;
      return x;
    };
    const chips = (ids: string[]) => {
      const row = document.createElement('div');
      row.className = 'kd-set';
      for (const id of ids) {
        const c = document.createElement('span');
        c.className = 'kd-chip';
        c.textContent = id;
        row.append(c);
      }
      return row;
    };
    if (a.tooLarge) {
      p.append(para(W.tooLarge(60), 'kd-muted'));
      return;
    }
    if (a.adjustment === 'unset') section(W.effect, para(W.unset, 'kd-muted'));
    else {
      section(W.effect, para(`${a.exposures.join(', ')} → ${a.outcomes.join(', ')}`, 'kd-effect'), para(W.total, 'kd-muted'));
      const adjustSets = (title: string, sets: 'impossible' | string[][], impossible: string) => {
        if (sets === 'impossible') return section(title, para(impossible));
        if (sets.length === 1 && sets[0]!.length === 0) return section(title, para(W.adjustNone));
        const rows = sets.slice(0, 4).map((set) => {
          const row = chips(set);
          const same = set.length === a.adjusted.length && set.every((id) => a.adjusted.includes(id));
          if (!same) row.append(this.button(W.adjustThese, W.adjustTheseTitle, () => this.adjustFor(set)));
          return row;
        });
        section(title, ...rows, ...(sets.length > 4 ? [para(W.more(sets.length - 4), 'kd-muted')] : []));
      };
      adjustSets(W.adjustFor, a.adjustment, W.adjustImpossible);
      section(W.adjustedNow, para(a.adjusted.length ? a.adjusted.join(', ') : '—'), para(a.biasing.size ? W.open : W.closed, a.biasing.size ? '' : 'kd-muted'));
      if (a.direct === 'same') section(W.adjustDirect, para(W.directSame, 'kd-muted'));
      else if (a.direct !== 'unset') adjustSets(W.adjustDirect, a.direct, W.directImpossible);
      const ivs = a.instruments;
      if (ivs !== 'unset') {
        const rows = ivs.slice(0, 4).map(({ instrument, given }) => {
          const row = chips([instrument]);
          if (given.length) row.append(para(W.given(given), 'kd-muted'));
          return row;
        });
        section(W.instruments, ...(rows.length ? rows : [para(W.noInstruments, 'kd-muted')]), ...(ivs.length > 4 ? [para(W.more(ivs.length - 4), 'kd-muted')] : []));
      }
    }
    const imp = a.implications;
    section(W.implications, ...(imp.length ? imp.slice(0, 6).map((s) => para(s)) : [para(W.noImplications, 'kd-muted')]), ...(imp.length > 6 ? [para(W.more(imp.length - 6), 'kd-muted')] : []));
    p.append(para(W.by, 'kd-muted'));
  }

  // --- Changes ----------------------------------------------------------------------------------------------------------

  /** Whether each of these variables is marked so. */
  private allAre(ids: string[], r: Role): boolean {
    const g = this.g;
    return !!g && ids.every((id) => {
      const v = g.getVertex(id);
      return !!v && roleOf(g, v) === r;
    });
  }

  /** These variables marked so, or, where each is already, no longer. */
  private toggleRole(ids: string[], r: Role): void {
    const g = this.g;
    if (!g || !ids.length) return;
    const to = this.allAre(ids, r) ? null : r;
    for (const id of ids) setRole(g, id, to);
    this.commit();
  }

  private adjustFor(set: string[]): void {
    const g = this.g;
    if (!g) return;
    for (const v of g.getVertices()) {
      const r = roleOf(g, v);
      if (set.includes(v.id)) setRole(g, v.id, 'adjusted');
      else if (r === 'adjusted') setRole(g, v.id, null);
    }
    this.commit();
  }

  private relink(e: Edge, kind: LinkKind, flip: boolean): void {
    const g = this.g;
    if (!g) return;
    const refused = relink(this.m.lib, g, e, kind, flip);
    if (refused) return this.refused(refused);
    const now = g.getEdges().find((x) => (flip ? x.v1.id === e.v2.id && x.v2.id === e.v1.id : x.v1.id === e.v1.id && x.v2.id === e.v2.id) && kindOf(x) === kind)
      ?? g.getEdges().find((x) => kindOf(x) === kind && ((x.v1.id === e.v1.id && x.v2.id === e.v2.id) || (x.v1.id === e.v2.id && x.v2.id === e.v1.id)));
    this.sel = now ? { kind: 'link', key: linkKey(now) } : null;
    this.commit();
  }

  private refused(r: { refused: 'cycle'; cycle: string } | { refused: 'exists' }): void {
    this.say(r.refused === 'cycle' ? W.cycle(r.cycle) : W.exists);
    this.render();
  }

  private removeSelected(): void {
    const g = this.g;
    const sel = this.sel;
    if (!g || !sel) return;
    if (sel.kind !== 'link') {
      for (const id of this.chosen()) {
        const v = g.getVertex(id);
        if (v) g.deleteVertex(v);
      }
    } else {
      const e = this.edge(sel.key);
      if (e) g.deleteEdge(e.v1.id, e.v2.id, e.directed);
    }
    this.sel = null;
    this.hover = null;
    this.commit();
  }

  private tidy(): void {
    const g = this.g;
    if (!g || !g.getVertices().length) return;
    this.m.layout(g);
    // Its links' own bends were for the places they had.
    for (const e of g.getEdges()) {
      delete e.layout_pos_x;
      delete e.layout_pos_y;
    }
    this.fitView(true);
    this.commit();
  }

  /** A new diagram begun: an exposure and an outcome, joined, each named in turn. */
  private start(): void {
    const g = this.g;
    if (!g) return;
    const w = this.width();
    const h = this.stage.clientHeight || STAGE_MIN_H;
    const a = toModel(this.view, w / 2 - 120, h / 2);
    const b = toModel(this.view, w / 2 + 120, h / 2);
    const ex = freeName(g, W.exposureName);
    g.addVertex(new this.m.lib.Graph.Vertex({ id: ex, layout_pos_x: a.x, layout_pos_y: a.y }));
    const out = freeName(g, W.outcomeName);
    g.addVertex(new this.m.lib.Graph.Vertex({ id: out, layout_pos_x: b.x, layout_pos_y: b.y }));
    setRole(g, ex, 'exposure');
    setRole(g, out, 'outcome');
    link(this.m.lib, g, ex, out);
    this.commit();
    this.rename(ex, out);
  }

  // --- Naming ------------------------------------------------------------------------------------------------------------

  /** A new variable at a place of the drawing (its pixels), joined from or to another, its name typed. */
  private newAt(x: number, y: number, join: { from?: string; to?: string } = {}): void {
    if (!this.g) return;
    this.sel = null;
    const p = toModel(this.view, x, y);
    this.naming = { kind: 'new', x: p.x, y: p.y, ...join };
    this.openName(freeName(this.g, W.newName));
  }

  private newAtCentre(): void {
    const w = this.width();
    const h = this.stage.clientHeight || STAGE_MIN_H;
    const free = this.freePlace(w / 2, h / 2, 0, 64);
    this.newAt(free.x, free.y);
  }

  /** A new variable beside the one selected: to its right, pointed to (Tab), or to its left, pointing to it (⇧Tab). */
  private newBeside(id: string, before: boolean): void {
    const n = this.shapes.get(id);
    if (!n) return;
    const step = n.w / 2 + 130;
    const free = this.freePlace(n.x + (before ? -step : step), n.y, 0, n.h + 24);
    this.newAt(free.x, free.y, before ? { to: id } : { from: id });
  }

  /** The nearest place from (x, y), stepping by (dx, dy), where no variable is. */
  private freePlace(x: number, y: number, dx: number, dy: number): { x: number; y: number } {
    const taken = (px: number, py: number) => [...this.shapes.values()].some((n) => Math.abs(n.x - px) < n.w / 2 + 70 && Math.abs(n.y - py) < n.h / 2 + 26);
    for (let i = 0; i < 12; i++) {
      const sign = i % 2 ? -1 : 1;
      const k = Math.ceil(i / 2);
      const px = x + sign * k * dx;
      const py = y + sign * k * dy;
      if (!taken(px, py)) return { x: px, y: py };
    }
    return { x, y };
  }

  private rename(id: string, then?: string): void {
    if (!this.g?.getVertex(id)) return;
    this.sel = { kind: 'node', id };
    this.naming = { kind: 'rename', id, then };
    this.openName(id);
  }

  private openName(value: string): void {
    this.input.value = value;
    this.hover = null;
    this.render();
    this.input.focus({ preventScroll: true });
    this.input.select();
  }

  /**
   * The name typed taken (`keep`: Enter, Tab), or the field left (`keep` false: the focus went elsewhere): a name
   * that will do is kept either way; one that will not stays to be mended after Enter, and is dropped when left.
   */
  private finishNaming(keep: boolean, then?: 'next'): void {
    const g = this.g;
    const nm = this.naming;
    if (!g || !nm) return;
    const name = this.input.value.trim();
    const own = nm.kind === 'rename' ? nm.id : undefined;
    const problem = nameProblem(g, name, own);
    if (problem && keep) {
      this.say(problem === 'empty' ? W.nameEmpty : problem === 'taken' ? W.nameTaken(name) : W.nameQuote);
      return;
    }
    this.naming = null;
    this.say('');
    let made: string | null = null;
    if (!problem) {
      if (nm.kind === 'new') {
        g.addVertex(new this.m.lib.Graph.Vertex({ id: name, layout_pos_x: nm.x, layout_pos_y: nm.y }));
        if (nm.from) link(this.m.lib, g, nm.from, name);
        if (nm.to) link(this.m.lib, g, name, nm.to);
        made = name;
      } else if (name !== nm.id) {
        g.renameVertex(nm.id, name);
        made = name;
      } else made = name;
      this.sel = { kind: 'node', id: made };
      this.commit();
    } else this.render();
    if (!keep || !made) return;
    if (nm.then && g.getVertex(nm.then)) return this.rename(nm.then);
    if (then === 'next') return this.newBeside(made, false);
    this.stage.focus({ preventScroll: true });
  }

  private cancelNaming(): void {
    this.naming = null;
    this.say('');
    this.render();
    this.stage.focus({ preventScroll: true });
  }

  private nameKey(ev: KeyboardEvent): void {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      this.finishNaming(true);
    } else if (ev.key === 'Escape') {
      // Not the editor closed: the name given up.
      ev.preventDefault();
      ev.stopPropagation();
      this.cancelNaming();
    } else if (ev.key === 'Tab' && !ev.shiftKey) {
      ev.preventDefault();
      this.finishNaming(true, 'next');
    }
    // Typing resizes it to its name.
    queueMicrotask(() => {
      if (this.naming) this.render();
    });
  }

  // --- Keys ----------------------------------------------------------------------------------------------------------

  private key(ev: KeyboardEvent): void {
    if (ev.target === this.input || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const g = this.g;
    if (!g) return;
    const sel = this.sel;
    const done = () => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    switch (ev.key) {
      case 'Escape':
        // What is being dragged put back; then a selection let go; with neither, the editor closes (the block's own Esc).
        if (this.gesture) {
          done();
          this.cancelGesture();
        } else if (sel) {
          done();
          this.sel = null;
          this.render();
        }
        return;
      case 'Delete':
      case 'Backspace':
        if (sel) {
          done();
          this.removeSelected();
        }
        return;
      case 'Enter':
      case 'F2':
        if (sel?.kind === 'node') {
          done();
          this.rename(sel.id);
        }
        return;
      case 'Tab':
        if (sel?.kind === 'node') {
          done();
          this.newBeside(sel.id, ev.shiftKey);
        }
        return;
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown': {
        const placed = this.placed(this.chosen());
        if (!placed.length) return;
        done();
        const step = (ev.shiftKey ? 40 : 8) / this.view.scale;
        const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        const [dx, dy] = moves[ev.key]!;
        for (const { of, x, y } of placed) {
          of.layout_pos_x = x + dx;
          of.layout_pos_y = y + dy;
        }
        this.commit();
        return;
      }
    }
    const k = ev.key.toLowerCase();
    if (k === 'n') {
      done();
      return this.newAtCentre();
    }
    const ids = this.chosen();
    if (!ids.length) return;
    const role = ({ e: 'exposure', o: 'outcome', a: 'adjusted', u: 'latent', s: 'selected' } as Record<string, Role>)[k];
    if (role) {
      done();
      this.toggleRole(ids, role);
    } else if (k === 'r' && sel?.kind === 'node') {
      done();
      this.rename(sel.id);
    } else if (k === 'd') {
      done();
      this.removeSelected();
    }
  }

  // --- The pointer --------------------------------------------------------------------------------------------------------

  private nodeAt(x: number, y: number): string | null {
    for (const n of [...this.shapes.values()].reverse()) if (Math.hypot(x - n.x, y - n.y) <= n.w / 2) return n.id;
    return null;
  }

  private down(ev: PointerEvent): void {
    if (ev.button !== 0 || !this.g) return;
    // Drawn again once the press's mousedown has reached the element pressed, still in the page (`pressing`): as it
    // goes by, or as the pointer moves or lifts, whichever is first.
    this.pressing = true;
    setTimeout(() => this.pressed(), 0);
    if (this.naming) this.finishNaming(false);
    const t = ev.target as Element;
    const p = this.point(ev);
    this.say('');
    this.svg.setPointerCapture(ev.pointerId);
    const handle = t.closest('[data-handle]')?.getAttribute('data-handle');
    const node = t.closest('[data-node]')?.getAttribute('data-node');
    const linkKeyHit = t.closest('[data-link]')?.getAttribute('data-link');
    const bent = this.edge(t.closest('[data-bend]')?.getAttribute('data-bend') ?? '');
    const [a, b] = [bent && this.shapes.get(bent.v1.id), bent && this.shapes.get(bent.v2.id)];
    if (bent && a && b) {
      const mid = this.middle(bent, a, b);
      this.gesture = { kind: 'bend', key: linkKey(bent), dx: mid.x - p.x, dy: mid.y - p.y, x0: p.x, y0: p.y, moved: false };
    } else if (handle) {
      this.gesture = { kind: 'join', from: handle, x: p.x, y: p.y, x0: p.x, y0: p.y, over: null };
    } else if (node) {
      const had = this.chosen();
      // With Shift, put among those selected or taken from them; without, one of them pressed moves them all.
      if (ev.shiftKey) this.sel = selecting(had.includes(node) ? had.filter((id) => id !== node) : [...had, node]);
      else if (!had.includes(node)) this.sel = { kind: 'node', id: node };
      const ids = this.chosen();
      this.gesture = ids.includes(node) ? { kind: 'move', id: ev.shiftKey ? null : node, placed: this.placed(ids), x0: p.x, y0: p.y, moved: false } : null;
    } else if (linkKeyHit) {
      this.sel = { kind: 'link', key: linkKeyHit };
      this.gesture = null;
    } else if (ev.shiftKey) {
      this.gesture = { kind: 'box', had: this.chosen(), x: p.x, y: p.y, x0: p.x, y0: p.y };
    } else {
      this.sel = null;
      this.gesture = { kind: 'pan', x0: p.x, y0: p.y, ox: this.view.ox, oy: this.view.oy, moved: false };
    }
    this.stage.focus({ preventScroll: true });
    this.render();
  }

  /** A press's mouse events gone by: the drawing drawn as it now is. */
  private pressed(): void {
    if (!this.pressing) return;
    this.pressing = false;
    if (this.drawLater) this.render();
  }

  private move(ev: PointerEvent): void {
    this.pressed();
    const p = this.point(ev);
    const gs = this.gesture;
    if (!gs) {
      // The dots shown on the variable under a mouse (a finger has them on the one selected).
      if (ev.pointerType !== 'mouse') return;
      const t = ev.target as Element;
      const over = t.closest('[data-node]')?.getAttribute('data-node') ?? t.closest('[data-handle]')?.getAttribute('data-handle') ?? null;
      if (over !== this.hover) {
        this.hover = over;
        this.render();
      }
      return;
    }
    const far = Math.hypot(p.x - gs.x0, p.y - gs.y0) > SLOP;
    if (gs.kind === 'move') {
      if (!gs.moved && !far) return;
      gs.moved = true;
      const a = toModel(this.view, gs.x0, gs.y0);
      const b = toModel(this.view, p.x, p.y);
      for (const { of, x, y } of gs.placed) {
        of.layout_pos_x = x + b.x - a.x;
        of.layout_pos_y = y + b.y - a.y;
      }
    } else if (gs.kind === 'bend') {
      if (!gs.moved && !far) return;
      gs.moved = true;
      this.bend(gs.key, { x: p.x + gs.dx, y: p.y + gs.dy });
    } else if (gs.kind === 'box') {
      gs.x = p.x;
      gs.y = p.y;
      const inside = [...this.shapes.values()].filter((n) => n.x >= Math.min(gs.x0, p.x) && n.x <= Math.max(gs.x0, p.x) && n.y >= Math.min(gs.y0, p.y) && n.y <= Math.max(gs.y0, p.y));
      this.sel = selecting([...new Set([...gs.had, ...inside.map((n) => n.id)])]);
    } else if (gs.kind === 'join') {
      gs.x = p.x;
      gs.y = p.y;
      const over = this.nodeAt(p.x, p.y);
      gs.over = over && over !== gs.from ? over : null;
    } else {
      if (!gs.moved && !far) return;
      gs.moved = true;
      this.view.ox = gs.ox + (p.x - gs.x0);
      this.view.oy = gs.oy + (p.y - gs.y0);
    }
    this.render();
  }

  private up(ev: PointerEvent): void {
    this.pressed();
    const gs = this.gesture;
    this.gesture = null;
    if (this.svg.hasPointerCapture(ev.pointerId)) this.svg.releasePointerCapture(ev.pointerId);
    const p = this.point(ev);
    const g = this.g;
    if (!gs || !g) return this.render();
    if (gs.kind === 'move') {
      if (gs.moved) return this.commit();
      if (gs.id === null) return this.render();
      // One of several pressed and not moved: it alone.
      this.sel = { kind: 'node', id: gs.id };
      return this.tapped(p, gs.id);
    }
    if (gs.kind === 'bend') return gs.moved ? this.commit() : this.render();
    if (gs.kind === 'box') return this.render();
    if (gs.kind === 'join') {
      if (gs.over) {
        const refused = link(this.m.lib, g, gs.from, gs.over);
        if (refused) return this.refused(refused);
        const e = g.getEdges().find((x) => x.v1.id === gs.from && x.v2.id === gs.over && kindOf(x) === 'directed');
        this.sel = e ? { kind: 'link', key: linkKey(e) } : null;
        return this.commit();
      }
      // Dropped on empty space, well away from where it began: a new variable there, joined.
      if (Math.hypot(p.x - gs.x0, p.y - gs.y0) > 30 && !this.nodeAt(p.x, p.y)) return this.newAt(p.x, p.y, { from: gs.from });
      return this.render();
    }
    if (!gs.moved) return this.tapped(p, null);
    this.render();
  }

  /** A press that did not move: twice in a row on empty space adds a variable there; on a variable, renames it. */
  private tapped(p: { x: number; y: number }, node: string | null): void {
    const now = performance.now();
    const t = this.lastTap;
    const twice = !!t && now - t.t < DOUBLE_MS && Math.hypot(p.x - t.x, p.y - t.y) < 12;
    this.lastTap = twice ? null : { t: now, x: p.x, y: p.y };
    if (twice && node) return this.rename(node);
    if (twice) return this.newAt(p.x, p.y);
    this.render();
  }

  private cancelGesture(): void {
    this.pressing = false;
    const gs = this.gesture;
    this.gesture = null;
    // A move given up mid-way: back where the text has it.
    if ((gs?.kind === 'move' || gs?.kind === 'bend') && gs.moved) this.load(this.last, false);
    else this.render();
  }

  /** A pinch on a trackpad (or ⌘/Ctrl with the wheel) zooms, about the pointer; a plain wheel scrolls the page. */
  private wheel(ev: WheelEvent): void {
    if (!ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    const p = this.point(ev);
    const f = Math.exp(-ev.deltaY * 0.01);
    const scale = Math.min(Math.max(this.view.scale * f, 5), 5000);
    const k = scale / this.view.scale;
    this.view = { scale, ox: p.x - (p.x - this.view.ox) * k, oy: p.y - (p.y - this.view.oy) * k };
    this.render();
  }

  // --- Told by the block --------------------------------------------------------------------------------------------------

  update(text: string): void {
    if (text === this.last || this.gone) return;
    this.last = text;
    // A name being typed is given up: what it was for may be gone.
    this.naming = null;
    this.gesture = null;
    this.load(text, false);
  }

  destroy(): void {
    this.gone = true;
    this.resize.disconnect();
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.el.replaceChildren();
  }
}
