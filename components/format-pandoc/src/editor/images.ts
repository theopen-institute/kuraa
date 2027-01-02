// Images in the editor. `![alt](src)` typed becomes an image. Image files
// pasted or dropped are shown in the client's dialog first (0108: how large
// each is as kept, the details removed from it, a smaller size, its
// description), then kept in the workspace (in `images/` next to the document,
// under a safe name not yet taken), and images pointing at them go where they
// were put, in order. Images show by loading the workspace's file from the host;
// an image at a web address shows only once the person asks (its server would
// otherwise learn who opened the document, and when: anyone editing it could
// put one there to find out), and anything else (file:, javascript:) does not.
import type { ImageToAdd } from '@kuraa-writer/format-kit';
import { DRAGGED_FILE, FILES_TOLD, UNDO_STEP, type EditorContext } from '@kuraa-writer/prosemirror-kit';
import { IMAGE_MIME, MAX_IMAGE_BYTES, mediaKind } from '@kuraa-writer/format-kit';
import type { Node as PMNode, Schema } from 'prosemirror-model';
import { NodeSelection, Plugin, PluginKey, TextSelection, type Command } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView, type NodeView, type NodeViewConstructor } from 'prosemirror-view';
import { InputRule } from 'prosemirror-inputrules';
import { safeUrl } from '../schema.js';
import { attrValue, cssLength, described, formatAttrs, imageAlign, imageCrop, imageRotation, MIN_CROP_LEFT, parseAttrs, turnedCrop, withAttr, withImageAlign, withImageCrop, withImageRotation, type ImageAlign, type ImageCrop } from '../attributes.js';
import { MediaView } from './media.js';
import { relativeTarget, workspacePath } from './paths.js';
import type { CopiedImage } from '../copiedImage.js';
import { asShown, copiedAlong, copiedImage, fingerprint, pictureFile, sayImage } from './imageCopy.js';

/** What can be added, by type: the image types every browser shows, and SVG (only ever shown as an image). */
export const IMAGE_TYPES: Record<string, string> = Object.fromEntries(Object.entries(IMAGE_MIME).map(([ext, mime]) => [mime, ext]));
/** The largest image that can be kept. */
export { MAX_IMAGE_BYTES };

export function imageRules(schema: Schema): InputRule[] {
  const image = schema.nodes.image;
  if (!image) return [];
  return [
    new InputRule(/(?<!\\)!\[([^\[\]]*)\]\(([^()\s]+)(?:\s+"([^"]*)")?\)$/, (state, m, start, end) => {
      const code = state.schema.marks.code;
      if (code && state.doc.rangeHasMark(start, end, code)) return null;
      return state.tr.replaceWith(start, end, image.create({ src: m[2], alt: m[1], title: m[3] ?? null }, null, state.doc.resolve(start).marks()));
    }),
    // `{width=50%}` typed straight after an image: its attributes, as Pandoc reads them there (0130).
    new InputRule(/\{([^{}\n]*)\}$/, (state, m, start, end) => {
      const $start = state.doc.resolve(start);
      const before = $start.nodeBefore;
      if (before?.type !== image) return null;
      const code = state.schema.marks.code;
      if (code && state.doc.rangeHasMark(start, end, code)) return null;
      const typed = parseAttrs(`{${m[1]}}`);
      const had = parseAttrs(String(before.attrs.attrs ?? ''));
      const merged = {
        id: typed.id || had.id,
        classes: [...new Set([...had.classes, ...typed.classes])],
        kv: [...had.kv.filter(([k]) => !typed.kv.some(([t]) => t === k)), ...typed.kv],
      };
      const at = start - before.nodeSize;
      return state.tr.delete(start, end).setNodeMarkup(at, undefined, { ...before.attrs, attrs: formatAttrs(merged) });
    }),
  ];
}

/** Web addresses the person chose to load images from, while this page is open: shown at once from then on. */
const loadedRemote = new Set<string>();

/** The presence field by which a device adding an image tells its size (0882): by the file's path in the workspace. */
export const IMAGES_TOLD = 'images';
/** An image's size in pixels. */
export interface ImageShape { width: number; height: number }
/** The most an image's side is taken to be, as told. */
const SHAPE_MOST = 100_000;

/** The shape the session tells of the image at `path`, where any page tells one (0882): checked as it comes. */
export function shapeTold(told: unknown[], path: string): ImageShape | null {
  for (const t of told) {
    const s = t && typeof t === 'object' ? (t as Record<string, unknown>)[path] : undefined;
    if (!s || typeof s !== 'object') continue;
    const { width, height } = s as { width?: unknown; height?: unknown };
    const fine = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= SHAPE_MOST;
    if (fine(width) && fine(height)) return { width: Math.round(width), height: Math.round(height) };
  }
  return null;
}

/** What this page has told of the images it added, by room (0882): told again whole, with each new one. */
const toldImages = new WeakMap<object, Record<string, ImageShape>>();

/** Tell the room the size of the image kept at `path` (0882), for the devices its file has not reached yet. */
export function tellImage(presence: EditorContext['presence'], path: string, shape: ImageShape): void {
  if (!presence) return;
  const mine = toldImages.get(presence) ?? {};
  mine[path] = shape;
  toldImages.set(presence, mine);
  // A copy: the awareness keeps what it is given, and sees no change in an object changed in place.
  presence.tell(IMAGES_TOLD, { ...mine });
}

/** The files this page linked from a room's text (1149), told again whole with each new one. */
const toldFiles = new WeakMap<object, string[]>();

/** Tell the room of a file added at `path` and linked (1149), for the devices it has not reached yet. */
export function tellFile(presence: EditorContext['presence'], path: string): void {
  if (!presence) return;
  const mine = [...(toldFiles.get(presence) ?? []), path];
  toldFiles.set(presence, mine);
  presence.tell(FILES_TOLD, mine);
}

/** An image file's size in pixels, as the browser reads it: as a bitmap, else as an image element reads it (an SVG, a file a bit off); null where it cannot. */
async function shapeOf(file: Blob): Promise<ImageShape | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const shape = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    if (shape.width && shape.height) return shape;
  } catch {
    // Read below.
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<ImageShape | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img.naturalWidth && img.naturalHeight ? { width: img.naturalWidth, height: img.naturalHeight } : null);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Where an image's src shows it from: the workspace, a web address (asked first), data in the document itself, or nowhere. */
export function imageSource(docPath: string | undefined, src: string): { kind: 'workspace'; path: string } | { kind: 'remote'; url: string } | { kind: 'data'; url: string } | { kind: 'none' } {
  const safe = safeUrl(src, 'image');
  if (!safe) return { kind: 'none' };
  if (/^data:/i.test(safe)) return { kind: 'data', url: safe };
  if (/^https?:/i.test(safe)) return { kind: 'remote', url: safe };
  const local = docPath ? workspacePath(docPath, safe) : null;
  return local ? { kind: 'workspace', path: local } : { kind: 'none' };
}

/** Whether a paragraph holds an image and nothing else (spaces aside): a figure, placed on its own line (0130). */
export function aloneImage(paragraph: PMNode): PMNode | null {
  if (paragraph.type.name !== 'paragraph') return null;
  let image: PMNode | null = null;
  let other = false;
  paragraph.forEach((child) => {
    if (child.type.name === 'image' && !image) image = child;
    else if (!(child.isText && !child.text!.trim())) other = true;
  });
  return other ? null : image;
}

/**
 * Whether a paragraph holds two images or more and nothing else (spaces and line breaks aside): pictures one under
 * another, kept a little apart so that they do not read as one (0902).
 */
function imagesOnly(paragraph: PMNode): boolean {
  let images = 0;
  let other = false;
  paragraph.forEach((child) => {
    if (child.type.name === 'image') images++;
    else if (!(child.type.name === 'hard_break' || (child.isText && !child.text!.trim()))) other = true;
  });
  return !other && images > 1;
}

const SVG = 'http://www.w3.org/2000/svg';
/** A small drawing of lines of text placed left, centred or right, for the placement buttons. */
function alignIcon(align: ImageAlign): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const rows: [number, number][] = align === 'left' ? [[2, 9], [2, 14], [2, 9]] : align === 'right' ? [[7, 14], [2, 14], [7, 14]] : [[4.5, 11.5], [2, 14], [4.5, 11.5]];
  rows.forEach(([x1, x2], i) => {
    const line = document.createElementNS(SVG, 'line');
    Object.entries({ x1, x2, y1: 4 + i * 4, y2: 4 + i * 4 }).forEach(([k, v]) => line.setAttribute(k, String(v)));
    svg.append(line);
  });
  return svg;
}

const ALIGN_LABEL: Record<ImageAlign, string> = { left: 'Left', center: 'Centre', right: 'Right' };
/** Said by its places while it is as wide as the line (0679). */
const FILLS_LINE = 'Make it narrower first, by dragging an edge in';

/** The width of what an element's percentages are of: its content box. */
function contentWidth(el: HTMLElement): number {
  return el.clientWidth - sideRoom(el);
}

/** The room an element has inside its box on either side, together: an image's beside the picture, so the caret shows there. */
function sideRoom(el: HTMLElement): number {
  const s = getComputedStyle(el);
  return (parseFloat(s.paddingLeft) || 0) + (parseFloat(s.paddingRight) || 0);
}

/** A crop's sides that a handle moves: an edge, a corner, or the whole of it (moved, its size kept). */
export type CropGrip = 'n' | 'e' | 's' | 'w' | 'ne' | 'se' | 'sw' | 'nw' | 'move';
const CROP_HANDLES: CropGrip[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
const NO_CROP: ImageCrop = { top: 0, right: 0, bottom: 0, left: 0 };

/** The crop a grip dragged by a share of the image across (`dx`) and down (`dy`) makes of the one it started from. */
export function draggedCrop(start: ImageCrop, grip: CropGrip, dx: number, dy: number): ImageCrop {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  if (grip === 'move') {
    const mx = clamp(dx, -start.left, start.right);
    const my = clamp(dy, -start.top, start.bottom);
    return { top: start.top + my, right: start.right - mx, bottom: start.bottom - my, left: start.left + mx };
  }
  const c = { ...start };
  if (grip.includes('w')) c.left = clamp(start.left + dx, 0, 1 - start.right - MIN_CROP_LEFT);
  if (grip.includes('e')) c.right = clamp(start.right - dx, 0, 1 - start.left - MIN_CROP_LEFT);
  if (grip.includes('n')) c.top = clamp(start.top + dy, 0, 1 - start.bottom - MIN_CROP_LEFT);
  if (grip.includes('s')) c.bottom = clamp(start.bottom - dy, 0, 1 - start.top - MIN_CROP_LEFT);
  return c;
}

/**
 * A right-click on an image (0791), as on the text: it is selected, and the text's menu is for it. Not on a touch screen,
 * nor with ⇧, which gives the browser's own.
 */
export function menuFor(e: MouseEvent, view: EditorView, pos: number | undefined, ctx: EditorContext): void {
  if (!ctx.ui.textMenu || e.shiftKey || (e as PointerEvent).pointerType === 'touch' || pos === undefined) return;
  e.preventDefault();
  const { state } = view;
  if (!(state.selection instanceof NodeSelection && state.selection.from === pos)) view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)));
  view.focus();
  ctx.ui.textMenu({ x: e.clientX, y: e.clientY }, []);
}

class ImageView implements NodeView {
  dom: HTMLElement;
  /** What shows of the image: all of it, or what its crop leaves (the rest hidden, the file whole). */
  private readonly frame: HTMLElement;
  /** The picture as shown, turned if it is (0449): in the frame, larger than it by what is cut. */
  private readonly turn: HTMLElement;
  private readonly img: HTMLImageElement;
  private shown = '';
  /** A workspace image whose file is not here yet (0882): its path, and what stops looking again for it. */
  private waiting: { path: string; stop: (() => void)[]; asked: boolean } | null = null;
  /** *On its way*, in the frame, while the file is not here and the session tells its shape (0882). */
  private coming: HTMLElement | null = null;
  /** Asks to load an image at a web address, until it is. */
  private ask: HTMLButtonElement | null = null;
  /** Its handles and its bar, when it can be changed: theirs are the events on them, not the editor's. */
  private controls: HTMLElement[] = [];
  private bar: HTMLElement | null = null;
  /** The width shown while a handle is dragged. */
  private badge: HTMLElement | null = null;
  /** While it is being cropped: the crop as it is dragged, its box over the whole image, and its size in pixels. */
  private cropping: ImageCrop | null = null;
  private cropBox: HTMLElement | null = null;
  private cropSize: HTMLElement | null = null;
  /** What is cut, dimmed: a layer over the image, clipped to it, its hole where the crop is. */
  private cropShade: HTMLElement | null = null;
  private readonly cropKeys = (e: KeyboardEvent) => {
    if (!this.cropping || !this.view.hasFocus() || (e.key !== 'Enter' && e.key !== 'Escape')) return;
    e.preventDefault();
    e.stopPropagation();
    this.endCrop(e.key === 'Enter');
  };

  constructor(private node: PMNode, private readonly view: EditorView, private readonly getPos: () => number | undefined, private readonly ctx: EditorContext) {
    this.dom = document.createElement('span');
    this.dom.className = 'format-pandoc-image';
    this.dom.dataset.testid = 'image';
    this.frame = document.createElement('span');
    this.frame.className = 'format-pandoc-image-frame';
    this.turn = document.createElement('span');
    this.turn.className = 'format-pandoc-image-turn';
    this.img = document.createElement('img');
    this.img.draggable = false;
    this.turn.append(this.img);
    this.frame.append(this.turn);
    this.dom.append(this.frame);
    this.img.addEventListener('error', () => this.missing());
    // Its crop needs its own size, known once it has loaded.
    this.img.addEventListener('load', () => this.layout());
    // ⌘-click (Ctrl-click elsewhere), as a link is opened: its file, in a tab (0209).
    this.img.addEventListener('click', (e) => {
      if (e.button !== 0 || !(e.metaKey || e.ctrlKey) || !this.workspaceFile()) return;
      e.preventDefault();
      e.stopPropagation();
      this.openFile();
    });
    this.dom.addEventListener('dblclick', (e) => {
      if (this.controls.some((c) => c.contains(e.target as Node))) return;
      e.preventDefault();
      this.describe();
    });
    this.dom.addEventListener('contextmenu', (e) => menuFor(e, view, this.getPos(), ctx));
    if (view.editable) this.addControls();
    this.render();
  }

  private describe() {
    if (!this.view.editable) return;
    void this.ctx.ui.askText('Describe the image (its alt text)', String(this.node.attrs.alt), 'Save').then((alt) => {
      const pos = this.getPos();
      if (alt === null || pos === undefined || this.view.isDestroyed) return;
      this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, undefined, described(this.node.attrs, alt)));
    });
  }

  /**
   * Its label, asked for (0501): `fig-` and its file's name offered for one it has not, kept to a label Quarto reads (letters,
   * digits, `-`, `_`, `fig-` before it if left out); nothing takes it away.
   */
  private label() {
    if (!this.view.editable) return;
    const parts = parseAttrs(String(this.node.attrs.attrs ?? ''));
    const stem = String(this.node.attrs.src).split(/[\\/]/).pop()!.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
    void this.ctx.ui.askText('Its label, to number it and refer to it as @fig-…', parts.id || `fig-${stem || 'figure'}`, 'Save').then((value) => {
      if (value === null || this.view.isDestroyed) return;
      const clean = value.trim().replace(/^[@#]/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');
      const id = !clean ? '' : clean.startsWith('fig-') ? clean : `fig-${clean}`;
      this.setAttrs(formatAttrs({ ...parseAttrs(String(this.node.attrs.attrs ?? '')), id }));
    });
  }

  /** Change its attribute text (its width, its place), as one edit; it stays selected unless `select` is false. */
  private setAttrs(attrs: string, select = true) {
    const pos = this.getPos();
    if (pos === undefined || this.view.isDestroyed || attrs === this.node.attrs.attrs) return;
    const tr = this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, attrs });
    this.view.dispatch(select ? tr.setSelection(NodeSelection.create(tr.doc, pos)) : tr);
  }

  /** Whether it is alone in its paragraph, so placed on a line of its own. */
  private alone(): boolean {
    const pos = this.getPos();
    if (pos === undefined) return false;
    return aloneImage(this.view.state.doc.resolve(pos).parent) === this.node;
  }

  /**
   * A handle on each side, to drag it wider or narrower (its width a whole
   * percentage of the line's, as Pandoc writes it: `{width=60%}`), and a bar
   * above it while it is selected: placed left, centred or right (when alone
   * on its line), its own size again, its description.
   */
  private addControls() {
    for (const side of ['left', 'right'] as const) {
      const handle = document.createElement('span');
      handle.className = `format-pandoc-image-handle format-pandoc-image-handle-${side}`;
      handle.dataset.testid = `image-handle-${side}`;
      handle.contentEditable = 'false';
      handle.title = 'Drag to resize';
      handle.addEventListener('pointerdown', (e) => this.resize(e, handle, side));
      this.controls.push(handle);
      this.dom.append(handle);
    }
    const bar = document.createElement('span');
    bar.className = 'format-pandoc-image-bar';
    bar.dataset.testid = 'image-bar';
    bar.contentEditable = 'false';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Image');
    this.bar = bar;
    this.controls.push(bar);
    this.dom.append(bar);
  }

  /** The bar's buttons for the image as it is now. */
  private fillBar() {
    const bar = this.bar;
    if (!bar) return;
    bar.replaceChildren();
    const raw = String(this.node.attrs.attrs ?? '');
    const button = (label: string, title: string, testid: string, act: () => void, content?: Node) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'format-pandoc-image-bar-button';
      b.title = title;
      b.dataset.testid = testid;
      if (content) {
        b.append(content);
        b.setAttribute('aria-label', label);
      } else b.textContent = label;
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', (e) => {
        e.preventDefault();
        act();
      });
      bar.append(b);
      return b;
    };
    if (this.cropping) {
      button('Done', 'Crop it so (Enter)', 'image-crop-done', () => this.endCrop(true));
      button('Reset', 'Show all of it again', 'image-crop-reset', () => {
        this.cropping = { ...NO_CROP };
        this.placeCropBox();
      });
      button('Cancel', 'Leave it as it was (Esc)', 'image-crop-cancel', () => this.endCrop(false));
      return;
    }
    if (this.alone()) {
      const now = imageAlign(raw);
      // As wide as the line (0679), it has nowhere to go: its places not offered until it is narrower, and said why.
      const line = this.dom.parentElement;
      const fills = !!line && this.dom.getBoundingClientRect().width >= contentWidth(line) - 1;
      for (const align of ['left', 'center', 'right'] as const) {
        const b = button(ALIGN_LABEL[align], fills ? FILLS_LINE : `${ALIGN_LABEL[align]}`, `image-align-${align}`, () => this.setAttrs(withImageAlign(raw, align)), alignIcon(align));
        b.setAttribute('aria-pressed', String(now === align));
        b.disabled = fills;
      }
      bar.append(Object.assign(document.createElement('span'), { className: 'format-pandoc-image-bar-gap' }));
    }
    if (attrValue(raw, 'width') !== null || attrValue(raw, 'height') !== null) {
      button('Own size', 'Show it at its own size again', 'image-own-size', () => this.setAttrs(withAttr(withAttr(raw, 'width', null), 'height', null)));
    }
    // Cropped as the file says, the picture itself kept whole; only once it has loaded, as its size is needed.
    if (this.img.naturalWidth > 0 && !this.dom.classList.contains('format-pandoc-image-missing')) {
      button('Crop', 'Crop', 'image-crop', () => this.startCrop());
    }
    button('Rotate', 'Turn clockwise', 'image-rotate', () => this.rotate());
    button('Describe…', 'Describe the image (alt text and caption)', 'image-describe', () => this.describe());
    // Its label, to number it and refer to it (0501): `{#fig-harbour}`, `@fig-harbour`.
    button('Label…', 'Number it as a figure, to refer to it as @fig-…', 'image-label', () => this.label());
    // Its file, seen whole and zoomed (0209), where it is one of the workspace's.
    if (this.workspaceFile()) button('Open', 'Open in a tab (⌘-click)', 'image-open', () => this.openFile());
  }

  /** Its file's path in the workspace, where the app can open it there. */
  private workspaceFile(): string | null {
    if (!this.ctx.ui.openFile) return null;
    const source = imageSource(this.ctx.path, String(this.node.attrs.src));
    return source.kind === 'workspace' ? source.path : null;
  }

  private openFile() {
    const p = this.workspaceFile();
    if (p) this.ctx.ui.openFile!(p);
  }

  /** A handle dragged: wider or narrower, both sides moving when it is centred; written when let go. */
  private resize(e: PointerEvent, handle: HTMLElement, side: 'left' | 'right') {
    if (!this.view.editable || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const box = this.dom.parentElement;
    if (!box) return;
    const whole = contentWidth(box);
    if (whole <= 0) return;
    const startX = e.clientX;
    const startW = this.dom.getBoundingClientRect().width;
    const centred = this.alone() && imageAlign(String(this.node.attrs.attrs)) === 'center';
    const raw = String(this.node.attrs.attrs ?? '');
    let pct = Math.round((startW / whole) * 100);
    handle.setPointerCapture(e.pointerId);
    this.dom.classList.add('format-pandoc-image-resizing');
    const badge = document.createElement('span');
    badge.className = 'format-pandoc-image-badge';
    badge.contentEditable = 'false';
    this.badge = badge;
    this.dom.append(badge);
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) * (side === 'right' ? 1 : -1) * (centred ? 2 : 1);
      const px = Math.min(whole, Math.max(24, startW + dx));
      pct = Math.max(5, Math.min(100, Math.round((px / whole) * 100)));
      this.dom.style.width = `${pct}%`;
      if (!this.frame.classList.contains('format-pandoc-image-shaped')) this.img.style.height = '';
      badge.textContent = `${pct}%`;
    };
    const done = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', done);
      handle.removeEventListener('pointercancel', done);
      this.dom.classList.remove('format-pandoc-image-resizing');
      badge.remove();
      this.badge = null;
      // Its height goes with its width: a height kept would stretch it.
      const next = withAttr(withAttr(raw, 'height', null), 'width', `${pct}%`);
      if (next !== raw) this.setAttrs(next);
      else this.layout();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', done);
    handle.addEventListener('pointercancel', done);
  }

  /** The picture's size in pixels as it is shown: its own, or the other way round when turned a quarter (0449). */
  private turnedSize(): { width: number; height: number } {
    const sideways = imageRotation(String(this.node.attrs.attrs ?? '')) % 180 !== 0;
    const { naturalWidth: w, naturalHeight: h } = this.img;
    return sideways ? { width: h, height: w } : { width: w, height: h };
  }

  /**
   * Its width and height, as its attributes say (a bare number being pixels, as in Pandoc), its
   * turn and its crop. Turned or cropped, it is shaped: the frame as tall as what shows (its
   * padding a share of its width), the picture as shown inside it (the turn), larger by what is
   * cut and moved by the top and left cut, and the picture itself turned in the middle of that.
   * Its width is what shows: its own width (turned) less what is cut, when it says none. While it
   * is being cropped, all of it shows, turned.
   */
  private layout() {
    const raw = String(this.node.attrs.attrs ?? '');
    const width = cssLength(attrValue(raw, 'width'));
    const height = cssLength(attrValue(raw, 'height'));
    const crop = this.cropping ? null : imageCrop(raw);
    const turned = imageRotation(raw);
    const { width: pw, height: ph } = this.turnedSize();
    const img = this.img.style;
    const shaped = (!!crop || turned !== 0) && pw > 0 && ph > 0;
    if (shaped) {
      const c = crop ?? NO_CROP;
      const across = 1 - c.left - c.right;
      const down = 1 - c.top - c.bottom;
      const ratio = (pw * across) / (ph * down);
      const sideways = turned % 180 !== 0;
      this.frame.classList.add('format-pandoc-image-shaped');
      this.frame.style.paddingTop = `${100 / ratio}%`;
      Object.assign(this.turn.style, { width: `${100 / across}%`, height: `${100 / down}%`, left: `${(-100 * c.left) / across}%`, top: `${(-100 * c.top) / down}%` });
      Object.assign(img, {
        width: sideways ? `${(100 * ph) / pw}%` : '100%',
        height: sideways ? `${(100 * pw) / ph}%` : '100%',
        left: '', top: '',
        transform: turned ? `translate(-50%, -50%) rotate(${turned}deg)` : 'translate(-50%, -50%)',
      });
      if (!this.cropping) {
        const room = sideRoom(this.dom);
        this.dom.style.width = width ?? (height ? `calc(${height} * ${ratio} + ${room}px)` : `${pw * across + room}px`);
      }
    } else {
      this.frame.classList.remove('format-pandoc-image-shaped');
      this.frame.style.paddingTop = '';
      Object.assign(this.turn.style, { width: '', height: '', left: '', top: '' });
      Object.assign(img, { width: '', left: '', top: '', transform: '', height: height ?? '' });
      if (!this.cropping) this.dom.style.width = width ?? '';
    }
    this.dom.classList.toggle('format-pandoc-image-sized', !!width || shaped || !!this.cropping);
    if (this.dom.classList.contains('ProseMirror-selectednode')) this.fillBar();
  }

  /** Turned a quarter clockwise, as one edit: its crop turned with it, so the same part of the picture shows. */
  private rotate() {
    const raw = String(this.node.attrs.attrs ?? '');
    const next = ((imageRotation(raw) + 90) % 360) as 0 | 90 | 180 | 270;
    this.setAttrs(withImageCrop(withImageRotation(raw, next), turnedCrop(imageCrop(raw))));
  }

  /**
   * Into cropping: all of the image shown, as wide as it showed (no wider than its own width), so
   * what is left of it stays put while it is cropped; the crop a box over it whose edges and
   * corners are dragged, and which is dragged about itself.
   */
  private startCrop() {
    if (!this.view.editable || this.cropping || this.img.naturalWidth <= 0) return;
    const shown = this.dom.getBoundingClientRect().width;
    this.cropping = imageCrop(String(this.node.attrs.attrs ?? '')) ?? { ...NO_CROP };
    this.dom.classList.add('format-pandoc-image-cropping');
    const box = document.createElement('span');
    box.className = 'format-pandoc-image-crop-box';
    box.dataset.testid = 'image-crop-box';
    box.contentEditable = 'false';
    box.addEventListener('pointerdown', (e) => this.dragCrop(e, box, 'move'));
    for (const grip of CROP_HANDLES) {
      const h = document.createElement('span');
      h.className = `format-pandoc-image-crop-handle crop-${grip}`;
      h.dataset.testid = `image-crop-${grip}`;
      h.addEventListener('pointerdown', (e) => this.dragCrop(e, h, grip));
      box.append(h);
    }
    const size = document.createElement('span');
    size.className = 'format-pandoc-image-badge';
    size.dataset.testid = 'image-crop-size';
    size.contentEditable = 'false';
    // The dimming apart from the box, so it can be clipped to the image and the handles still reach past its edges.
    const shade = document.createElement('span');
    shade.className = 'format-pandoc-image-crop-shade';
    shade.contentEditable = 'false';
    shade.append(Object.assign(document.createElement('span'), { className: 'format-pandoc-image-crop-hole' }));
    this.cropBox = box;
    this.cropSize = size;
    this.cropShade = shade;
    this.controls.push(shade, box, size);
    this.frame.append(shade, box);
    this.dom.append(size);
    window.addEventListener('keydown', this.cropKeys, true);
    this.dom.style.width = `${Math.min(shown, this.turnedSize().width + sideRoom(this.dom))}px`;
    this.layout();
    this.placeCropBox();
  }

  /** The crop box where the crop being dragged says, and the size in pixels that it leaves. */
  private placeCropBox() {
    const c = this.cropping;
    if (!c || !this.cropBox) return;
    const inset = { top: `${c.top * 100}%`, right: `${c.right * 100}%`, bottom: `${c.bottom * 100}%`, left: `${c.left * 100}%` };
    Object.assign(this.cropBox.style, inset);
    const hole = this.cropShade?.firstElementChild as HTMLElement | null;
    if (hole) Object.assign(hole.style, inset);
    const size = this.turnedSize();
    if (this.cropSize) this.cropSize.textContent = `${Math.round(size.width * (1 - c.left - c.right))} × ${Math.round(size.height * (1 - c.top - c.bottom))}`;
  }

  /** A crop handle dragged (or the box itself, to move it): its sides follow the pointer, as shares of the image shown. */
  private dragCrop(e: PointerEvent, el: HTMLElement, grip: CropGrip) {
    if (!this.cropping || e.button !== 0) return;
    if (grip === 'move' && e.target !== el) return;
    e.preventDefault();
    e.stopPropagation();
    const whole = this.frame.getBoundingClientRect();
    if (whole.width <= 0 || whole.height <= 0) return;
    const start = { ...this.cropping };
    const x0 = e.clientX;
    const y0 = e.clientY;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      if (!this.cropping) return;
      this.cropping = draggedCrop(start, grip, (ev.clientX - x0) / whole.width, (ev.clientY - y0) / whole.height);
      this.placeCropBox();
    };
    const done = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', done);
      el.removeEventListener('pointercancel', done);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', done);
    el.addEventListener('pointercancel', done);
  }

  /** Out of cropping: the crop written (one edit, none when nothing is cut), or left as it was. */
  private endCrop(keep: boolean, select = true) {
    const crop = this.cropping;
    if (!crop) return;
    this.cropping = null;
    const parts = [this.cropBox, this.cropSize, this.cropShade];
    for (const el of parts) el?.remove();
    this.controls = this.controls.filter((c) => !parts.includes(c));
    this.cropBox = null;
    this.cropSize = null;
    this.cropShade = null;
    this.dom.classList.remove('format-pandoc-image-cropping');
    window.removeEventListener('keydown', this.cropKeys, true);
    const raw = String(this.node.attrs.attrs ?? '');
    const next = keep ? withImageCrop(raw, crop) : raw;
    if (next !== raw) this.setAttrs(next, select);
    else this.layout();
  }

  selectNode() {
    this.dom.classList.add('ProseMirror-selectednode');
    this.fillBar();
  }

  deselectNode() {
    this.dom.classList.remove('ProseMirror-selectednode');
    // Clicked away from while it was cropped: kept as it was dragged, once this change of the selection is over.
    if (this.cropping) setTimeout(() => this.endCrop(true, false));
  }

  destroy() {
    window.removeEventListener('keydown', this.cropKeys, true);
    this.stopWaiting();
  }

  private render() {
    const { src, alt, title } = this.node.attrs as { src: string; alt: string; title: string | null };
    this.img.alt = alt;
    this.dom.title = [title, src, 'Double-click to describe it', this.workspaceFile() ? '⌘-click to open it' : null].filter(Boolean).join('\n');
    // Dragged into another app, it goes as its file (1150).
    const file = this.workspaceFile();
    if (file) this.dom.setAttribute(DRAGGED_FILE, file);
    else this.dom.removeAttribute(DRAGGED_FILE);
    if (!this.badge) this.layout();
    if (src === this.shown) return;
    this.shown = src;
    this.stopWaiting();
    this.leaveComing();
    this.dom.classList.remove('format-pandoc-image-missing', 'image-remote');
    this.ask?.remove();
    this.ask = null;
    this.img.removeAttribute('src');
    const source = imageSource(this.ctx.path, src);
    if (source.kind === 'none') return this.missing();
    if (source.kind === 'data') {
      this.img.src = source.url;
      return;
    }
    if (source.kind === 'remote') return loadedRemote.has(source.url) ? void (this.img.src = source.url) : this.askToLoad(source.url);
    if (!this.ctx.files) return this.missing();
    void this.ctx.files.imageUrl(source.path).then((url) => {
      if (this.shown !== src) return;
      if (url) this.img.src = url;
      else this.notHere(source.path);
    });
  }

  /**
   * A workspace image whose file is not here (0882): looked for again as the workspace's files change and as the
   * session tells of it; meanwhile a frame of the shape the device adding it told, *On its way*, or *Image not found*
   * where no one tells of it.
   */
  private notHere(path: string) {
    if (!this.waiting) {
      const stop: (() => void)[] = [];
      this.waiting = { path, stop, asked: false };
      const files = this.ctx.files?.changed?.(() => void this.lookAgain());
      if (files) stop.push(files);
      // The session told something (a cursor moved, mostly): its shape read again, the file asked for only as files change.
      const told = this.ctx.presence?.onTold(() => this.notHere(path));
      if (told) stop.push(told);
    }
    const shape = shapeTold(this.ctx.presence?.told(IMAGES_TOLD) ?? [], path);
    if (shape) {
      this.waiting.asked = false;
      return this.onItsWay(path, shape);
    }
    if (this.waiting.asked) return;
    this.waiting.asked = true;
    if (!this.coming) this.missing();
    void this.askArriving(path);
  }

  /**
   * No one in the session tells of it (1156): the page that added it closed before its file came, perhaps. While other
   * devices' work is still coming in, it may be in it, and is said to be on its way; asked again as files change.
   */
  private async askArriving(path: string) {
    const w = this.waiting;
    const arriving = (await this.ctx.files?.arriving?.().catch(() => false)) ?? false;
    if (!w?.asked || this.waiting !== w) return;
    if (arriving) return this.onItsWay(path, null);
    this.leaveComing();
    this.missing();
  }

  /** Looked for again: shown once its file is here, else drawn again (its shape may have been told since). */
  private async lookAgain() {
    const w = this.waiting;
    if (!w || !this.ctx.files) return;
    const url = await this.ctx.files.imageUrl(w.path).catch(() => null);
    if (this.waiting !== w) return;
    w.asked = false;
    if (!url) return this.notHere(w.path);
    this.stopWaiting();
    this.leaveComing();
    this.dom.classList.remove('format-pandoc-image-missing');
    delete this.dom.dataset.missing;
    this.img.src = url;
  }

  /** The frame in the told shape, its own width at most the line's (`shape` null: as its words are), *On its way* and the file's name in it. */
  private onItsWay(path: string, shape: ImageShape | null) {
    this.dom.classList.remove('format-pandoc-image-missing');
    delete this.dom.dataset.missing;
    if (!this.coming) {
      this.coming = document.createElement('span');
      this.coming.className = 'format-pandoc-image-coming';
      this.coming.dataset.testid = 'image-coming';
      this.dom.classList.add('format-pandoc-image-on-its-way');
      this.frame.append(this.coming);
    }
    this.coming.textContent = `On its way: ${path.slice(path.lastIndexOf('/') + 1)}`;
    this.frame.style.width = shape ? `${shape.width}px` : '';
    this.frame.style.aspectRatio = shape ? `${shape.width} / ${shape.height}` : '';
  }

  private leaveComing() {
    if (!this.coming) return;
    this.coming.remove();
    this.coming = null;
    this.dom.classList.remove('format-pandoc-image-on-its-way');
    this.frame.style.width = '';
    this.frame.style.aspectRatio = '';
  }

  private stopWaiting() {
    if (!this.waiting) return;
    for (const stop of this.waiting.stop) stop();
    this.waiting = null;
  }

  /** In the image's place: where it is, and a button to load it. */
  private askToLoad(url: string) {
    this.dom.classList.add('format-pandoc-image-remote');
    const ask = document.createElement('button');
    ask.type = 'button';
    ask.className = 'format-pandoc-image-load';
    ask.dataset.testid = 'image-load';
    let where = url;
    try {
      where = new URL(url).host;
    } catch { /* as written */ }
    ask.textContent = `Show image from ${where}`;
    ask.title = `${url}\nShowing it lets that website know you opened this document.`;
    ask.addEventListener('click', (e) => {
      e.preventDefault();
      loadedRemote.add(url);
      this.dom.classList.remove('format-pandoc-image-remote');
      ask.remove();
      this.ask = null;
      if (this.shown === String(this.node.attrs.src)) this.img.src = url;
    });
    this.ask = ask;
    this.dom.append(ask);
  }

  private missing() {
    this.dom.classList.add('format-pandoc-image-missing');
    this.dom.dataset.missing = `Image not found: ${String(this.node.attrs.src)}`;
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type || mediaOf(node, this.ctx)) return false;
    this.node = node;
    this.render();
    return true;
  }

  /** The button's clicks are its own, not the editor's (which would select the image); so are its handles' and its bar's. */
  stopEvent(e: Event): boolean {
    if (this.ask !== null && e.target === this.ask) return true;
    return this.controls.some((c) => c.contains(e.target as Node));
  }

  ignoreMutation() { return true; }
}

/**
 * The paragraphs that hold an image alone, marked so: placed as it says (`fig-align`), centred when it says nothing.
 * And those that hold images alone, several, marked so: each kept a little apart from the next (0902).
 */
function placements(doc: PMNode): DecorationSet {
  const found: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== 'paragraph') return !node.isTextblock;
    const image = aloneImage(node);
    if (image) found.push(Decoration.node(pos, pos + node.nodeSize, { class: 'format-pandoc-image-alone', 'data-align': imageAlign(String(image.attrs.attrs ?? '')) }));
    else if (imagesOnly(node)) found.push(Decoration.node(pos, pos + node.nodeSize, { class: 'format-pandoc-images' }));
    return false;
  });
  return DecorationSet.create(doc, found);
}

const placeKey = new PluginKey<DecorationSet>('image-placement');

/** Images alone on their line, placed: in the editor and when only read. */
export function imagePlacement(): Plugin {
  return new Plugin<DecorationSet>({
    key: placeKey,
    state: {
      init: (_config, state) => placements(state.doc),
      apply: (tr, set) => (tr.docChanged ? placements(tr.doc) : set),
    },
    props: { decorations: (state) => placeKey.getState(state) },
  });
}

export function imageViews(ctx: EditorContext): Record<string, NodeViewConstructor> {
  return {
    image: (node, view, getPos) => {
      const path = mediaOf(node, ctx);
      return path ? new MediaView(node, view, getPos, ctx, path) : new ImageView(node, view, getPos, ctx);
    },
  };
}

/** The workspace's file an image names that is not a picture (1167): a video, sound, a PDF; null for any other image. */
function mediaOf(node: PMNode, ctx: EditorContext): string | null {
  const src = String(node.attrs.src);
  const source = mediaKind(src) ? imageSource(ctx.path, src) : null;
  return source?.kind === 'workspace' ? source.path : null;
}

// ---------------------------------------------------------------------------
// Adding image files

const uploadsKey = new PluginKey<DecorationSet>('image-uploads');

/** The images among files pasted or dropped. */
function imagesIn(files: FileList | null | undefined): File[] {
  return [...(files ?? [])].filter(isImage);
}
const isImage = (f: File) => f.type in IMAGE_TYPES || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name);

/** The files pasted or dropped that are not images, where this page keeps them with a document (1111). */
function othersIn(ctx: EditorContext, files: FileList | null | undefined): File[] {
  return ctx.files?.uploadFile ? [...(files ?? [])].filter((f) => !isImage(f)) : [];
}

/** Whether a file has a name of its own (one pasted from a screenshot has none, or the browser's `image.png`). */
const named = (file: File) => !!file.name && file.name !== 'image.png';

/** The name an image is kept under: its file's, or (pasted, with none of its own) the day's. */
function nameOf(file: File): string {
  return named(file) ? file.name : `pasted-${new Date().toISOString().slice(0, 10)}.${IMAGE_TYPES[file.type] ?? 'png'}`;
}

/** Its description to begin with: its file's name in words; none for one with no name of its own. */
function altOf(file: File, name: string): string {
  return named(file) ? name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') : '';
}

/**
 * Add image files where they were put: a place held for them (it moves with
 * edits around it) while the client's dialog asks how to add them, then each
 * kept in the workspace in turn and put there, in order.
 */
async function addImages(view: EditorView, ctx: EditorContext, files: File[], pos: number, given?: { alt: string; title: string | null; attrs: string }): Promise<void> {
  const files$ = ctx.files;
  const image = view.state.schema.nodes.image;
  if (!files$ || !image) return;
  const id = {};
  view.dispatch(view.state.tr.setMeta(uploadsKey, { add: { id, pos } }));
  const done = () => {
    if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(uploadsKey, { remove: { id } }));
  };
  let chosen: ImageToAdd[] | null = files.map((file) => {
    const name = nameOf(file);
    return { file, name, alt: given?.alt ?? altOf(file, name) };
  });
  if (ctx.ui.chooseImages) {
    chosen = await ctx.ui.chooseImages(chosen).catch((e: Error) => {
      ctx.ui.notify?.(`Could not add the images: ${e.message}`, 'warn');
      return null;
    });
  } else {
    chosen = chosen.filter(({ file, name }) => {
      if (file.size <= MAX_IMAGE_BYTES) return true;
      ctx.ui.notify?.(`${name} is larger than 20 MB, the most an image may be.`, 'warn');
      return false;
    });
  }
  for (const { file, name, alt } of chosen ?? []) {
    if (view.isDestroyed) return;
    try {
      const src = await files$.uploadImage(file, name);
      if (view.isDestroyed) return;
      // Its size told to the document's other editors (0882): a frame of its shape where its file is not yet.
      const kept = imageSource(ctx.path, src);
      if (kept.kind === 'workspace' && ctx.presence) void shapeOf(file).then((shape) => shape && tellImage(ctx.presence, kept.path, shape));
      const at = placeOf(view, id);
      if (at === null) break;
      // An undo step of its own (0537): it lands once uploaded, maybe beside another edit, never taken back with it.
      view.dispatch(view.state.tr.replaceWith(at, at, image.create({ src, alt, title: given?.title ?? null, attrs: given?.attrs ?? '' })).setMeta(UNDO_STEP, true));
    } catch (e) {
      ctx.ui.notify?.(`Could not add ${name}: ${(e as Error).message}`, 'warn');
    }
  }
  done();
}

/**
 * Keep files that are not images with the document (1111), where they were put: each one of its own files, linked from
 * the text by its name, in order; a video or sound, to be played there (1167).
 */
async function linkFiles(view: EditorView, ctx: EditorContext, files: File[], pos: number): Promise<void> {
  const keep = ctx.files?.uploadFile;
  const link = view.state.schema.marks.link;
  if (!keep || !link) return;
  const id = {};
  view.dispatch(view.state.tr.setMeta(uploadsKey, { add: { id, pos, says: 'Adding file…' } }));
  let put = 0;
  for (const file of files) {
    try {
      const src = await keep(file, file.name);
      if (view.isDestroyed) return;
      const at = placeOf(view, id);
      if (at === null) return;
      if (src === null) continue;
      const kept = ctx.path ? workspacePath(ctx.path, src) : null;
      if (kept) tellFile(ctx.presence, kept);
      const { schema, tr } = view.state;
      const linked = plays(src) && schema.nodes.image ? schema.nodes.image.create({ src, alt: altOf(file, file.name) }) : schema.text(file.name, [link.create({ href: src })]);
      view.dispatch(tr.replaceWith(at, at, put++ ? [schema.text(' '), linked] : linked).setMeta(UNDO_STEP, true));
    } catch (e) {
      ctx.ui.notify?.(`Could not add ${file.name}: ${(e as Error).message}`, 'warn');
    }
  }
  if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(uploadsKey, { remove: { id } }));
}

/** A file of the workspace a document shows as an image, by its name (an SVG too, though it opens as text: 0209), or plays (1167). */
const shownInText = (path: string) => /[^/]\.(png|jpe?g|gif|webp|svg|avif)$/i.test(path) || plays(path);
/** Whether a file's name says it is a video or sound (1167). */
const plays = (path: string) => ['video', 'audio'].includes(mediaKind(path) ?? '');

/**
 * Put an image of the workspace in the document whose path is `docPath` (0209: one dragged from the file list and
 * dropped on the text with ⌥ held), at `at` or in place of the selection: written relative to the document, described
 * by its name as a dropped image with a name is. No command for a file that is not an image, or a document with no path.
 */
export function insertFile(docPath: string | undefined) {
  return (path: string, at?: number): Command | null => {
    if (!docPath || !shownInText(path)) return null;
    return (state, dispatch) => {
      const image = state.schema.nodes.image;
      if (!image) return false;
      const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
      const node = image.create({ src: relativeTarget(docPath, path), alt: name.replace(/[-_]+/g, ' ') });
      const tr = at === undefined ? state.tr.replaceSelectionWith(node) : state.tr.insert(at, node);
      if (!tr.docChanged) return false;
      dispatch?.(tr.scrollIntoView());
      return true;
    };
  };
}

/** Whether a file copied is this workspace's, by its bytes (by its being there, where they were not told: the copy's own event alone). */
async function hereToo(ctx: EditorContext, file: string, print: string | null): Promise<boolean> {
  const files = ctx.files!;
  try {
    // A page of kuraa.format 4.2 or older: by its being there.
    if (!files.imageFile) return !!(await files.imageUrl(file));
    const blob = await files.imageFile(file);
    return !!blob && (!print || fingerprint(new Uint8Array(await blob.arrayBuffer())) === print);
  } catch {
    return false;
  }
}

/** A picture to add, named as the file it was copied from. */
function namedAs(picture: File, file: string): File {
  const stem = file.slice(file.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '') || 'image';
  return new File([picture], `${stem}.${IMAGE_TYPES[picture.type] ?? 'png'}`, { type: picture.type });
}

/**
 * Paste a passage Kuraa copied with images in it (0543): each image the same file where this workspace has it, named
 * from this document; else its picture, as it was shown, added here. Then the passage is pasted as any other is.
 */
async function pasteAlong(view: EditorView, ctx: EditorContext, { body, images }: NonNullable<ReturnType<typeof copiedAlong>>): Promise<void> {
  const id = {};
  const from = view.state.selection.from;
  view.dispatch(view.state.tr.setMeta(uploadsKey, { add: { id, pos: from, quiet: true } }));
  const missing: string[] = [];
  const added = new Map<string, string>();
  for (const { img, image, picture } of images) {
    const file = image.file;
    if (!file) sayImage(img, image);
    else if (await hereToo(ctx, file, image.print)) sayImage(img, { ...image, src: relativeTarget(ctx.path!, file) });
    else {
      const given = picture ? pictureFile(picture, 'image') : null;
      const src = given && (added.get(picture!) ?? (await ctx.files!.uploadImage(namedAs(given, file), namedAs(given, file).name).catch(() => null)));
      if (src) added.set(picture!, src);
      else missing.push(file);
      sayImage(img, src ? { ...image, src, attrs: asShown(image.attrs) } : image);
    }
    if (view.isDestroyed) return;
  }
  const at = placeOf(view, id);
  let tr = view.state.tr.setMeta(uploadsKey, { remove: { id } });
  if (at !== null) tr = tr.setSelection(TextSelection.near(tr.doc.resolve(at)));
  view.dispatch(tr);
  if (at !== null) view.pasteHTML(body.innerHTML);
  if (missing.length) ctx.ui.notify?.(`${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not in this workspace.`, 'warn');
}

/**
 * Paste an image Kuraa copied (0543): the same file again where this workspace has it, placed and described as it was;
 * else its picture, as it was shown, added as any image pasted is (asked how, 0108), described and sized as it was.
 */
async function pasteCopied(view: EditorView, ctx: EditorContext, image: CopiedImage, picture: string | null, files: File[], pos: number): Promise<void> {
  const type = view.state.schema.nodes.image;
  const docPath = ctx.path;
  if (!type || !docPath) return;
  const node = (src: string) => type.create({ src, alt: image.alt, title: image.title, attrs: image.attrs, altSource: image.altSource });
  // One at a web address, or held in the document: the same wherever it is pasted.
  if (!image.file) {
    view.dispatch(view.state.tr.insert(pos, node(image.src)).scrollIntoView());
    return;
  }
  const file = image.file;
  const id = {};
  view.dispatch(view.state.tr.setMeta(uploadsKey, { add: { id, pos, quiet: true } }));
  const same = await hereToo(ctx, file, image.print);
  if (view.isDestroyed) return;
  const at = placeOf(view, id);
  view.dispatch(view.state.tr.setMeta(uploadsKey, { remove: { id } }));
  if (at === null) return;
  if (same) {
    view.dispatch(view.state.tr.insert(at, node(relativeTarget(docPath, file))).setMeta(UNDO_STEP, true).scrollIntoView());
    return;
  }
  const given = files[0] ?? (picture ? pictureFile(picture, 'image') : null);
  if (!given) {
    ctx.ui.notify?.(`${file} is not in this workspace.`, 'warn');
    return;
  }
  const named = namedAs(given, file);
  await addImages(view, ctx, [named], at, { alt: image.alt, title: image.title, attrs: asShown(image.attrs) });
}

function placeOf(view: EditorView, id: object): number | null {
  const found = uploadsKey.getState(view.state)?.find(undefined, undefined, (spec) => spec.id === id);
  return found?.length ? found[0]!.from : null;
}

export function imagePlugins(ctx: EditorContext): Plugin[] {
  if (!ctx.files || !ctx.path) return [];
  return [
    new Plugin<DecorationSet>({
      key: uploadsKey,
      state: {
        init: () => DecorationSet.empty,
        apply(tr, set) {
          set = set.map(tr.mapping, tr.doc);
          const meta = tr.getMeta(uploadsKey) as { add?: { id: object; pos: number; quiet?: boolean; says?: string }; remove?: { id: object } } | undefined;
          if (meta?.add) {
            const widget = document.createElement('span');
            widget.className = 'format-pandoc-image-uploading';
            // Quiet while a copied image is only looked for in the workspace: found at once, as a rule.
            if (!meta.add.quiet) widget.textContent = meta.add.says ?? 'Adding image…';
            // Its side: images put at its place go before it, so the next goes after them.
            set = set.add(tr.doc, [Decoration.widget(meta.add.pos, widget, { id: meta.add.id, side: 1 })]);
          }
          if (meta?.remove) set = set.remove(set.find(undefined, undefined, (spec) => spec.id === meta.remove!.id));
          return set;
        },
      },
      props: {
        decorations: (state) => uploadsKey.getState(state),
        handlePaste(view, event) {
          const files = imagesIn(event.clipboardData?.files);
          const along = copiedAlong(event.clipboardData?.getData('text/html') ?? '');
          if (along && view.editable && !view.state.selection.$from.parent.type.spec.code) {
            event.preventDefault();
            if (!view.state.selection.empty) view.dispatch(view.state.tr.deleteSelection());
            void pasteAlong(view, ctx, along);
            return true;
          }
          const copied = copiedImage(event.clipboardData?.getData('text/html') ?? '');
          // Copied from an app as text too (a cell, a passage): that is what is pasted.
          const others = event.clipboardData?.getData('text/html') ? [] : othersIn(ctx, event.clipboardData?.files);
          if ((!files.length && !copied && !others.length) || !view.editable) return false;
          // In code, a copied image is its Markdown, as text; and a file has no link.
          if ((copied || !files.length) && view.state.selection.$from.parent.type.spec.code) return false;
          event.preventDefault();
          const { from, to } = view.state.selection;
          if (from !== to) view.dispatch(view.state.tr.deleteSelection());
          if (copied) {
            void pasteCopied(view, ctx, copied.image, copied.picture, files, view.state.selection.from);
            return true;
          }
          if (files.length) void addImages(view, ctx, files, view.state.selection.from);
          if (others.length) void linkFiles(view, ctx, others, view.state.selection.from);
          return true;
        },
        handleDrop(view, event) {
          const files = imagesIn(event.dataTransfer?.files);
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.selection.from;
          const others = view.state.doc.resolve(at).parent.type.spec.code ? [] : othersIn(ctx, event.dataTransfer?.files);
          if ((!files.length && !others.length) || !view.editable) return false;
          event.preventDefault();
          if (files.length) void addImages(view, ctx, files, at);
          if (others.length) void linkFiles(view, ctx, others, at);
          return true;
        },
      },
    }),
  ];
}
