// An inline atom shown as a chip: inline math, raw markup. (A citation's view is the format's own.) Math is typeset
// (0495): the formula in the line, the chip only where it cannot be, and why in its tooltip.
//
// Its source is changed where it stands (1117), in a field in its place: math as it is clicked, as a block of it is, any
// other as it is double-clicked, either by Enter while it is selected. A formula is drawn below the field as it is
// typed. Enter, Tab, an arrow past either end or a click elsewhere keeps what is typed, as one step to undo; Escape
// leaves the atom as it was; and one left with nothing in it is taken away.
import type { NodeLook } from '@kuraa-writer/prosemirror-kit';
import type { Node as PMNode } from 'prosemirror-model';
import { NodeSelection, Plugin, TextSelection } from 'prosemirror-state';
import type { EditorView as PMView, NodeView } from 'prosemirror-view';
import type { NodeViewContext } from './nodeviews.js';
import { S } from './strings.js';
import { katexLoaded, loadKatex, typesetElement, typesetIn, typesetPart } from './typeset.js';

const views = new WeakMap<Node, AtomView>();

export class AtomView implements NodeView {
  dom: HTMLElement;
  private stop: (() => void) | null = null;
  private gone = false;
  /** The field its source is being changed in, what it began with, and a formula's drawing below it. */
  private editing: { field: HTMLInputElement; from: string; drawn: HTMLElement | null } | null = null;
  constructor(private node: PMNode, private view: PMView, private getPos: () => number | undefined, private hint: Extract<NodeLook, { kind: 'atom' }>, private ctx: NodeViewContext = {}) {
    this.dom = document.createElement('span');
    this.dom.className = `editor-atom ${hint.className ?? ''}`;
    if (hint.typeset) {
      const again = () => this.render();
      this.stop = typesetPart(view, again);
      if (!katexLoaded()) void loadKatex().then(() => { if (!this.gone) again(); }, (e: unknown) => console.error('[kuraa] KaTeX could not be loaded', e));
    }
    this.render();
    this.dom.addEventListener(hint.typeset ? 'click' : 'dblclick', (e) => {
      // With a key held, a click is the selection's or a link's.
      if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      if (this.edit()) e.preventDefault();
    });
    views.set(this.dom, this);
  }
  private get value() {
    return String(this.node.attrs[this.hint.attr] ?? '');
  }
  private typeset(value: string) {
    const display = !!(this.hint.displayAttr && this.node.attrs[this.hint.displayAttr]);
    return this.hint.typeset && value.trim() ? typesetIn(this.view, this.ctx, value, display, () => this.render()) : null;
  }
  private render() {
    if (this.editing) return this.preview();
    const value = this.value;
    const out = this.typeset(value);
    const drawn = !!out && 'html' in out;
    this.dom.classList.toggle('editor-atom-typeset', drawn);
    this.dom.classList.toggle('editor-atom-failed', !!out && 'error' in out);
    const change = this.hint.typeset ? S.code.mathTitle : S.code.doubleClick;
    this.dom.title = !out ? change : 'html' in out ? S.code.mathInlineTitle(value) : 'error' in out ? S.code.mathCannot(out.error) : S.code.mathDefines(out.defines.join(', '));
    if (drawn) this.dom.replaceChildren(typesetElement(out.html, 'span'));
    else this.dom.textContent = `${this.hint.prefix ?? ''}${value}${this.hint.suffix ?? ''}`;
  }

  /** Its source shown to be changed; whether it could be. */
  edit(): boolean {
    if (this.editing || !this.view.editable) return false;
    const field = document.createElement('input');
    field.className = 'editor-atom-field';
    // A field has one line: a line's end in the source, to TeX a space, is one there.
    field.value = this.value.replace(/\s*\n\s*/g, ' ');
    field.spellcheck = false;
    field.autocapitalize = 'off';
    field.setAttribute('autocorrect', 'off');
    field.setAttribute('aria-label', S.code.editAtom(this.node.type.name.replace(/_/g, ' ')));
    const drawn = this.hint.typeset ? document.createElement('span') : null;
    if (drawn) drawn.className = 'editor-atom-drawn';
    this.editing = { field, from: field.value, drawn };
    this.dom.classList.remove('editor-atom-typeset', 'editor-atom-failed');
    this.dom.classList.add('editor-atom-editing');
    this.dom.title = '';
    this.dom.replaceChildren(field, ...(drawn ? [drawn] : []));
    field.addEventListener('input', () => this.preview());
    field.addEventListener('keydown', (e) => this.key(e));
    field.addEventListener('blur', () => this.done(true));
    this.preview();
    field.focus();
    field.select();
    return true;
  }
  /** The formula as it is typed, below the field, kept within the text's width. */
  private preview() {
    const { field, drawn } = this.editing!;
    field.size = Math.max(3, field.value.length + 1);
    if (!drawn) return;
    const out = this.typeset(field.value);
    drawn.hidden = !out || 'defines' in out;
    drawn.classList.toggle('editor-atom-why', !!out && 'error' in out);
    if (out && 'html' in out) drawn.replaceChildren(typesetElement(out.html, 'span'));
    else if (out && 'error' in out) drawn.textContent = out.error;
    drawn.style.left = '0';
    const past = drawn.getBoundingClientRect().right - this.view.dom.getBoundingClientRect().right;
    if (past > 0) drawn.style.left = `${-past}px`;
  }
  private key(e: KeyboardEvent) {
    if (e.isComposing) return;
    const { field } = this.editing!;
    const at = field.selectionStart === field.selectionEnd && !e.shiftKey ? field.selectionStart : null;
    const before = (e.key === 'ArrowLeft' && at === 0) || (e.key === 'Tab' && e.shiftKey);
    const after = e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey) || (e.key === 'ArrowRight' && at === field.value.length);
    if (!before && !after && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    this.done(e.key !== 'Escape', before ? 'before' : 'after');
  }
  /** The field left: what is typed kept or not, and the cursor put beside the atom, where it is left by a key. */
  private done(keep: boolean, cursor?: 'before' | 'after') {
    if (!this.editing) return;
    const { field, from } = this.editing;
    this.editing = null;
    this.dom.classList.remove('editor-atom-editing');
    const pos = this.getPos();
    if (this.gone || pos === undefined || this.view.isDestroyed) return;
    const value = field.value.trim();
    const tr = this.view.state.tr;
    let size = this.node.nodeSize;
    // Nothing changed here, nothing written: someone else may have changed it meanwhile.
    if (keep && this.view.editable && field.value !== from) {
      if (value) tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, [this.hint.attr]: value }, this.node.marks);
      else tr.delete(pos, pos + size);
      if (!value) size = 0;
    }
    if (cursor) tr.setSelection(TextSelection.create(tr.doc, cursor === 'before' ? pos : pos + size));
    this.render();
    if (tr.docChanged || cursor) this.view.dispatch(tr);
    if (cursor) this.view.focus();
  }

  update(node: PMNode) {
    if (node.type !== this.node.type) return false;
    const same = node.attrs[this.hint.attr] === this.node.attrs[this.hint.attr] && (!this.hint.displayAttr || node.attrs[this.hint.displayAttr] === this.node.attrs[this.hint.displayAttr]);
    this.node = node;
    if (same) return true;
    // Changed by someone else while its field is open, with nothing typed in it yet: the field has what it is now.
    if (this.editing && this.editing.field.value === this.editing.from) this.editing.from = this.editing.field.value = this.value.replace(/\s*\n\s*/g, ' ');
    this.render();
    return true;
  }
  /** What is done in the field is the field's. */
  stopEvent(e: Event) { return !!this.editing && e.target === this.editing.field; }
  ignoreMutation() { return true; }
  destroy() {
    this.gone = true;
    this.stop?.();
  }
}

/** Enter on a chip that is selected (an arrow reaches it so) shows its source, to be changed. */
export const atomKeys = (): Plugin => new Plugin({
  props: {
    handleKeyDown(view, e) {
      const { selection } = view.state;
      if (e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || !(selection instanceof NodeSelection)) return false;
      const dom = view.nodeDOM(selection.from);
      return (dom && views.get(dom)?.edit()) ?? false;
    },
  },
});
