// A table's columns made wider or narrower by dragging an edge between them (1115), as the table's menu does (0858): the
// same dashes, which Pandoc makes the columns' relative widths, so the table is written a grid table. With the mouse
// near a column's right edge, a handle is there to drag; a line shows where the edge will be, and the widths are
// written as it is let go of, so one ⌘Z undoes it. An edge between two columns moves between them: what one gains the
// other gives, as far as its words leave room; past that, and at the table's own edge, the table grows. A finger has
// the menu: an edge is too narrow for it, and a drag there scrolls.
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { neededWidths, widthsNow } from './tables.js';

/** How near an edge the mouse is for its handle, in px. */
const NEAR = 4;
/** A line of the page's text, in dashes: Pandoc's columns (schema.ts draws the widths so). */
const LINE = 72;

/** The columns' widths with column `col`'s right edge moved by this many dashes, none under what its words need. */
export function edgeMoved(widths: readonly number[], needed: readonly number[], col: number, by: number): number[] {
  const out = [...widths];
  const moved = Math.max(by, needed[col]! - widths[col]!);
  out[col] = widths[col]! + moved;
  if (col + 1 < out.length) out[col + 1] = Math.max(needed[col + 1]!, widths[col + 1]! - moved);
  return out;
}

/** The table drawn as `dom`, as the document has it now; null once it is gone. */
function tableOf(view: EditorView, dom: HTMLTableElement): { table: PMNode; pos: number } | null {
  if (!view.dom.contains(dom) || !dom.rows[0]) return null;
  const $pos = view.state.doc.resolve(view.posAtDOM(dom.rows[0], 0));
  for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.name === 'table') return { table: $pos.node(d), pos: $pos.before(d) };
  return null;
}

/** The columns' widths a drag begins from: a grid table's dashes; a pipe table's as it is drawn. */
function widthsDrawn(view: EditorView, dom: HTMLTableElement, table: PMNode): { widths: number[]; dash: number } {
  const wide = dom.getBoundingClientRect().width;
  if (table.attrs.widths) {
    const widths = widthsNow(table);
    return { widths, dash: wide / widths.reduce((a, b) => a + b, 0) };
  }
  const line = (dom.parentElement ?? view.dom).clientWidth || wide;
  const dash = line / LINE;
  const needed = neededWidths(table);
  return { widths: [...dom.rows[0]!.cells].map((c, i) => Math.max(needed[i] ?? 0, Math.round(c.getBoundingClientRect().width / dash))), dash };
}

/** The handle at the edge the mouse is near: one for the editor, there only while it is. */
class Handle {
  private at: { dom: HTMLTableElement; col: number } | null = null;
  private readonly el = document.createElement('div');
  private dragging = false;

  constructor(private readonly view: EditorView) {
    this.el.className = 'format-pandoc-table-edge';
    this.el.dataset.testid = 'table-edge';
    this.el.addEventListener('pointerdown', this.drag);
    this.el.addEventListener('pointerleave', () => this.dragging || this.hide());
    view.dom.addEventListener('pointermove', this.near);
    window.addEventListener('scroll', this.hide, true);
  }

  destroy() {
    this.view.dom.removeEventListener('pointermove', this.near);
    window.removeEventListener('scroll', this.hide, true);
    this.el.remove();
  }

  private readonly hide = () => {
    this.at = null;
    if (!this.dragging) this.el.remove();
  };

  /** The mouse moved over the text, nothing held: the handle put at the edge it is near, or taken away. */
  private readonly near = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || e.buttons || !this.view.editable) return;
    const cell = (e.target as Element).closest?.('td, th') as HTMLTableCellElement | null;
    const dom = cell?.closest('table') ?? null;
    if (!cell || !dom || !this.view.dom.contains(dom)) return this.hide();
    const box = cell.getBoundingClientRect();
    const rtl = getComputedStyle(dom).direction === 'rtl';
    const [ends, begins] = rtl ? [box.left, box.right] : [box.right, box.left];
    const col = Math.abs(e.clientX - ends) <= NEAR ? cell.cellIndex : Math.abs(e.clientX - begins) <= NEAR ? cell.cellIndex - 1 : -1;
    if (col < 0) return this.hide();
    this.at = { dom, col };
    const table = dom.getBoundingClientRect();
    this.put(col === cell.cellIndex ? ends : begins, table.top, table.height);
  };

  private put(x: number, top?: number, height?: number) {
    this.el.style.left = `${x}px`;
    if (top !== undefined) this.el.style.top = `${top}px`;
    if (height !== undefined) this.el.style.height = `${height}px`;
    if (!this.el.isConnected) document.body.append(this.el);
  }

  private readonly drag = (e: PointerEvent) => {
    const { view } = this;
    const found = this.at && tableOf(view, this.at.dom);
    if (e.button !== 0 || !this.at || !found) return;
    e.preventDefault();
    const { dom, col } = this.at;
    const { widths, dash } = widthsDrawn(view, dom, found.table);
    const needed = neededWidths(found.table);
    if (!(dash > 0) || col >= widths.length) return;
    const way = getComputedStyle(dom).direction === 'rtl' ? -1 : 1;
    const edge = parseFloat(this.el.style.left);
    let next = widths;
    this.dragging = true;
    this.el.classList.add('format-pandoc-table-edge-held');
    this.el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      next = edgeMoved(widths, needed, col, Math.round((way * (ev.clientX - e.clientX)) / dash));
      this.put(edge + way * (next[col]! - widths[col]!) * dash);
    };
    const done = (ev: PointerEvent) => {
      this.el.removeEventListener('pointermove', move);
      this.el.removeEventListener('pointerup', done);
      this.el.removeEventListener('pointercancel', done);
      this.el.classList.remove('format-pandoc-table-edge-held');
      this.dragging = false;
      this.hide();
      if (ev.type === 'pointercancel' || next[col] === widths[col] || view.isDestroyed) return;
      // The table as it is now: someone else may have changed it, or its columns, meanwhile.
      const now = tableOf(view, dom);
      if (!now || neededWidths(now.table).length !== next.length) return;
      view.dispatch(view.state.tr.setNodeMarkup(now.pos, null, { ...now.table.attrs, widths: next.join(' ') }));
    };
    this.el.addEventListener('pointermove', move);
    this.el.addEventListener('pointerup', done);
    this.el.addEventListener('pointercancel', done);
  };
}

/** The columns' edges, to drag. */
export const tableWidths = (): Plugin => new Plugin({ view: (view) => new Handle(view) });
