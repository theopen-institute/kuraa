// Callouts, theorems, proofs and epigraphs in the editor (0498), divs of a kind of their own (../divs.ts). A callout is
// a box in its colour under a line saying what it is (its title, else Note, Tip, …); a theorem and its kin a line with
// its number and name, "Theorem 2 (Line).", over its text; a proof and an epigraph are drawn by their classes alone
// (styles.css: "Proof." before it and ∎ after; an epigraph set to the right, its last paragraph saying whose). Each is
// made by typing `::: note`, `::: theorem`, `::: proof`, `::: epigraph` and Enter, or from the formatting bar's Box;
// a click on the line above a callout or a theorem names it.
import type { EditorContext, FormatBarChoice } from '@kuraa-writer/prosemirror-kit';
import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection, type Command, type EditorState } from 'prosemirror-state';
import { findWrapping } from 'prosemirror-transform';
import type { EditorView, NodeView } from 'prosemirror-view';
import { CircleAlert, Info, Lightbulb, OctagonAlert, TriangleAlert, type IconNode } from 'lucide';
import { formatAttrs, formatDivAttrs, parseAttrs, type PandocAttrs } from '../attributes.js';
import { CROSSREF_KINDS, crossrefNumber, crossrefsOf, theoremName } from '../crossrefs.js';
import { CALLOUTS, DIV_WORDS, divKind, divKindLabel, newLabel, type CalloutType, type DivKind } from '../divs.js';
import { classesOf } from '../looks.js';
import { lucideIcon } from './looks.js';

const DIV = 'fenced_div';

const CALLOUT_ICONS: Record<CalloutType, IconNode> = { note: Info, tip: Lightbulb, warning: TriangleAlert, caution: OctagonAlert, important: CircleAlert };

/** A box's attributes as written: a callout's class in braces, as Quarto writes it (`{.callout-note}`); else as any div's. */
export function boxAttrs(a: PandocAttrs): string {
  return a.classes.some((c) => c.startsWith('callout-')) ? formatAttrs(a) : formatDivAttrs(a);
}

/** Whether a div is drawn by `BlockDivView`: a callout or a theorem (a proof and an epigraph are drawn by their classes). */
export function hasBlockView(attrs: string): boolean {
  const k = divKind(attrs);
  return k?.kind === 'callout' || k?.kind === 'theorem';
}

const el = (tag: string, className: string, text?: string): HTMLElement => {
  const e = document.createElement(tag);
  e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** A callout or theorem: the line saying what it is, not edited as text, over its blocks. */
export class BlockDivView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private head: HTMLElement;
  private kind: DivKind;

  constructor(private node: PMNode, private view: EditorView, private getPos: () => number | undefined, private ctx: EditorContext | undefined, private readOnly: boolean) {
    this.kind = divKind(String(node.attrs.attrs))!;
    this.dom = el('div', 'format-pandoc-div format-pandoc-box');
    this.head = el('div', 'format-pandoc-box-head');
    this.head.contentEditable = 'false';
    this.contentDOM = el('div', 'format-pandoc-box-body');
    this.dom.append(this.head, this.contentDOM);
    this.head.addEventListener('mousedown', (e) => e.preventDefault());
    this.head.addEventListener('click', (e) => {
      if (this.readOnly || !this.ctx) return;
      const label = (e.target as Element).closest('.format-pandoc-box-label');
      if (label) this.relabel();
      else this.rename();
    });
    this.draw();
  }

  private draw(): void {
    const attrs = String(this.node.attrs.attrs);
    this.dom.dataset.attrs = attrs;
    const classes = classesOf(attrs);
    if (classes) this.dom.dataset.classes = classes;
    else delete this.dom.dataset.classes;
    const k = this.kind;
    this.dom.dataset.kind = k.kind;
    this.head.replaceChildren();
    if (k.kind === 'callout') {
      this.dom.dataset.callout = k.type;
      this.dom.dataset.testid = `callout:${k.type}`;
      this.dom.style.setProperty('--format-pandoc-box', `var(--text-${CALLOUTS[k.type].colour})`);
      this.dom.style.setProperty('--format-pandoc-box-bg', `var(--bg-${CALLOUTS[k.type].colour})`);
      this.head.append(lucideIcon(CALLOUT_ICONS[k.type]), el('span', 'format-pandoc-box-title', divKindLabel(k)));
      // A heading it starts with is its title, as Quarto reads one: drawn as the title line, edited as text.
      this.dom.toggleAttribute('data-headed', !k.title && this.node.firstChild?.type.name === 'heading');
      if (!this.readOnly) this.head.title = 'Click to give it a title of its own';
    } else if (k.kind === 'theorem') {
      this.dom.dataset.theorem = k.prefix;
      this.dom.dataset.testid = `theorem:${k.id}`;
      const r = crossrefsOf(this.view.state.doc).get(k.id);
      const name = attrName(attrs);
      const said = `${CROSSREF_KINDS[k.prefix]} ${r ? crossrefNumber(r) : '?'}${name ? ` (${name})` : ''}`;
      // A name written as a heading inside it (Quarto's other way) is drawn there: no full stop to run into it.
      const headed = !name && !!theoremName(this.node);
      this.head.append(el('span', 'format-pandoc-box-title', headed ? said : `${said}.`));
      if (!this.readOnly) {
        this.head.title = 'Click to name it';
        const label = el('span', 'format-pandoc-box-label', `@${k.id}`);
        label.title = 'Its label, to refer to it by: click to change it';
        this.head.append(label);
      }
    }
  }

  private rename(): void {
    const k = this.kind;
    if (k.kind === 'callout') {
      void this.ctx!.ui.askText(`The box’s title (nothing: ${CALLOUTS[k.type].label})`, k.title, 'Save').then((t) => {
        if (t !== null) this.setAttrs((a) => setKv(a, 'title', t.trim()));
      });
    } else if (k.kind === 'theorem') {
      void this.ctx!.ui.askText(`Its name, after its number (nothing: none)`, attrName(String(this.node.attrs.attrs)), 'Save').then((t) => {
        if (t !== null) this.setAttrs((a) => setKv(a, 'name', t.trim()));
      });
    }
  }

  private relabel(): void {
    const k = this.kind;
    if (k.kind !== 'theorem') return;
    void this.ctx!.ui.askText(`Its label, to refer to it as @${k.prefix}-…`, k.id, 'Save').then((t) => {
      const typed = t?.trim().replace(/^[@#]/, '').replace(/\s+/g, '-');
      if (!typed) return;
      const id = typed.startsWith(`${k.prefix}-`) ? typed : `${k.prefix}-${typed}`;
      this.setAttrs((a) => ({ ...a, id }));
    });
  }

  private setAttrs(change: (a: PandocAttrs) => PandocAttrs): void {
    const pos = this.getPos();
    if (pos === undefined) return;
    const node = this.view.state.doc.nodeAt(pos);
    if (node?.type.name !== DIV) return;
    const attrs = boxAttrs(change(parseAttrs(String(node.attrs.attrs))));
    this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, attrs }));
    this.view.focus();
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    const kind = divKind(String(node.attrs.attrs));
    if (!kind || kind.kind !== this.kind.kind || (kind.kind === 'callout' && this.kind.kind === 'callout' && kind.type !== this.kind.type)) return false;
    this.node = node;
    this.kind = kind;
    // Drawn again on each change, its number with it (the numbers' decoration, crossrefs.ts, changes as they do).
    this.draw();
    return true;
  }

  stopEvent(e: Event): boolean {
    return this.head.contains(e.target as Node);
  }

  ignoreMutation(m: { target: Node; type: string }): boolean {
    return m.type !== 'selection' && this.head.contains(m.target);
  }
}

const attrName = (attrs: string): string => parseAttrs(attrs).kv.find(([k]) => k === 'name')?.[1] ?? '';

/** A key set to a value, or taken away where the value is empty. */
function setKv(a: PandocAttrs, key: string, value: string): PandocAttrs {
  const kv = a.kv.filter(([k]) => k !== key);
  return { ...a, kv: value ? [...kv, [key, value]] : kv };
}

// ---------------------------------------------------------------------------
// Making them

/** Whether a label is taken in a document. */
const takenIn = (doc: PMNode) => {
  const refs = crossrefsOf(doc);
  return (id: string) => refs.has(id);
};

/** A div's attributes for a word typed after `:::` (`note`, `theorem`), with the text it will hold for a label; else null. */
export function wordAttrs(word: string, text: string, doc: PMNode): string | null {
  const said = DIV_WORDS[word.toLowerCase()];
  if (!said) return null;
  return 'attrs' in said ? said.attrs : `{#${newLabel(said.label, text, takenIn(doc))}}`;
}

/**
 * `::: word` or `::: {attributes}` then Enter, at the end of a paragraph: a div of them, the cursor in its first
 * paragraph (0498). The words of 0498 make their blocks (`::: note`, `::: theorem` with a label of its own); any other
 * word is a class (`::: text-center`), as Pandoc reads it. Columns are columns.ts's.
 */
export const divOnEnter: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type.name !== 'paragraph' || $from.parentOffset !== $from.parent.content.size) return false;
  const m = /^(:{3,})[ \t]*([A-Za-z][\w-]*|\{[^{}\n]*\})[ \t]*$/.exec($from.parent.textContent);
  if (!m) return false;
  // At the top level, or in a div, where Pandoc reads a div: not in a list, a quote or a table's cell.
  if ($from.depth > 1 && $from.node($from.depth - 1).type.name !== DIV) return false;
  const typed = m[2]!;
  const attrs = typed.startsWith('{') ? boxAttrs(parseAttrs(typed)) : (wordAttrs(typed, '', state.doc) ?? typed);
  if (!attrs) return false;
  const schema = state.schema;
  const div = schema.nodes[DIV]!.create({ attrs, fence: m[1]!.length }, schema.nodes.paragraph!.create());
  if (dispatch) {
    const tr = state.tr.replaceWith($from.before(), $from.after(), div);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, $from.before() + 2)).scrollIntoView());
  }
  return true;
};

/** The nearest callout, theorem, proof or epigraph the selection is in. */
export function boxAt(state: EditorState): { node: PMNode; pos: number; kind: DivKind } | null {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name !== DIV) continue;
    const kind = divKind(String(node.attrs.attrs));
    if (kind) return { node, pos: $from.before(d), kind };
  }
  return null;
}

/** The word for a kind, as DIV_WORDS has it: `note`, `theorem`, `proof`. */
export function boxWord(k: DivKind): string {
  if (k.kind === 'callout') return k.type;
  if (k.kind === 'theorem') return Object.entries(DIV_WORDS).find(([, v]) => 'label' in v && v.label === k.prefix)![0];
  return k.kind;
}

/** Attributes with what made one kind taken away (its callout class, its theorem label, proof, epigraph), the rest kept. */
function withoutKind(raw: string): PandocAttrs {
  const a = parseAttrs(raw);
  const theorem = divKind(raw)?.kind === 'theorem';
  return {
    id: theorem ? '' : a.id,
    classes: a.classes.filter((c) => !/^callout-/.test(c) && c !== 'proof' && c !== 'epigraph'),
    kv: a.kv.filter(([k]) => k !== 'title' && k !== 'name'),
  };
}

/** Joined attributes: the kind's (`{.callout-note}`, `{#thm-x}`, `proof`) and others kept. */
function joined(kind: string, rest: PandocAttrs): string {
  const k = parseAttrs(kind);
  return boxAttrs({ id: k.id || rest.id, classes: [...k.classes, ...rest.classes], kv: rest.kv });
}

/**
 * Put the selected blocks in a box of a kind (a word of DIV_WORDS), make the box they are in that kind, or take them
 * out of it (null): its blocks kept where it was.
 */
export function setBox(word: string | null): Command {
  return (state, dispatch) => {
    const type = state.schema.nodes[DIV];
    if (!type) return false;
    const at = boxAt(state);
    if (word === null) {
      if (!at) return false;
      if (dispatch) {
        const rest = formatDivAttrs(withoutKind(String(at.node.attrs.attrs)));
        // Its other classes (an alignment) stay as a div of their own.
        const tr = rest
          ? state.tr.setNodeMarkup(at.pos, undefined, { ...at.node.attrs, attrs: rest })
          : state.tr.replaceWith(at.pos, at.pos + at.node.nodeSize, at.node.content);
        dispatch(tr.scrollIntoView());
      }
      return true;
    }
    const { $from, $to } = state.selection;
    for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.spec.tableRole === 'table') return false;
    if (at) {
      if (boxWord(at.kind) === word) return true;
      const kind = wordAttrs(word, at.node.textContent, state.doc);
      if (!kind) return false;
      if (dispatch) dispatch(state.tr.setNodeMarkup(at.pos, undefined, { ...at.node.attrs, attrs: joined(kind, withoutKind(String(at.node.attrs.attrs))) }).scrollIntoView());
      return true;
    }
    const range = $from.blockRange($to);
    if (!range) return false;
    let text = '';
    state.doc.nodesBetween(range.start, range.end, (n) => {
      if (!text && n.isTextblock) text = n.textContent;
      return !text;
    });
    const attrs = wordAttrs(word, text, state.doc);
    const wrapping = attrs && findWrapping(range, type, { attrs });
    if (!wrapping) return false;
    if (dispatch) dispatch(state.tr.wrap(range, wrapping).scrollIntoView());
    return true;
  };
}

/** What the bar's Box offers (0498): no box, then each kind, by its word. */
export const BOX_CHOICES: readonly { word: string | null; label: string }[] = [
  { word: null, label: 'No box' },
  ...(['note', 'tip', 'warning', 'caution', 'important'] as const).map((w) => ({ word: w, label: CALLOUTS[w].label })),
  { word: 'theorem', label: 'Theorem' },
  { word: 'lemma', label: 'Lemma' },
  { word: 'corollary', label: 'Corollary' },
  { word: 'proposition', label: 'Proposition' },
  { word: 'definition', label: 'Definition' },
  { word: 'example', label: 'Example' },
  { word: 'exercise', label: 'Exercise' },
  { word: 'proof', label: 'Proof' },
  { word: 'epigraph', label: 'Epigraph' },
];

/** The bar's choices for a box, each on where the cursor is in one of its kind. */
export function boxChoices(): FormatBarChoice[] {
  return BOX_CHOICES.map(({ word, label }) => ({
    id: word ?? 'none',
    label,
    run: setBox(word),
    active: (s: EditorState) => {
      const at = boxAt(s);
      return word === null ? !at : !!at && boxWord(at.kind) === word;
    },
  }));
}
