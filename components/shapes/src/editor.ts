// Shapes in the editor (0586 §7), the page's `editor.plugins` contribution: what a document's shapes ask of it, kept
// and shown in the text itself, by this component's own plugin (the shapes are data; the code is Kuraa's).
//
// - Guarded: an edit of the person's own that would break what holds is refused, said once where it happened. What
//   arrives from others, from a merge, by Undo and Redo, comes through (the room's `isRemote`), and a document that
//   came in not fitting stays editable: only what holds is kept (`guardRefuses`, by the shape's `guard`).
//   Typing in a paragraph no part keeps is let through unchecked; anything else is checked before and after.
// - Cues: a missing section shown as a faint line where it belongs, with its repair; a block no part takes, and an
//   item that does not start with the link its part asks for, marked at its side.
// - Fixed words marked as the shape's; each answer in the body drawn as what it is (a box as wide as its length, a
//   number, a date, a checkbox, a choice), what is typed written into its span and nothing else. A long answer is its
//   div, edited as text, drawn as a box.
// - A new item in a part whose items start with a link (a concept map's location) offers the documents it may name.
// - Items and their categories managed in place (0607), for any section whose part takes a list of items and named
//   groups of them (./lists.ts): the section the caret is in (and any holding nothing yet) shows at its foot what may
//   be added (*＋ Claim*, *＋ Category*); each item and category has a handle at its side, dragged to move it (a
//   category with its items, 1143), pressed for a menu (moved to another category, up, down; a category taken away with its items kept, or deleted);
//   Enter at the end of a section's or category's heading begins its first item; a category not yet named says so.
import { NodeSelection, Plugin, PluginKey, type EditorState, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import { AddMarkStep, dropPoint, RemoveMarkStep, ReplaceStep, type Mapping } from 'prosemirror-transform';
import { Slice, type Mark, type Node } from 'prosemirror-model';
import { watch } from 'vue';
import type { PageContext, WindowMenuItem } from '@kuraa-writer/page-kit';
import type { EditorDocument, EditorParts } from '@kuraa-writer/editor/contract';
import type { DocumentSemantics, NodeAttributes } from '@kuraa-writer/format-kit';
import { guardRefuses, shapePartName, type Shape, type ShapeField, type ShapeFinding, type ShapeMatch, type ShapePart } from './contract.js';
import { checkDocument, type Checked } from './check.js';
import { chooseDocument } from './choose.js';
import { addGroup, addItem, deleteGroup, deleteItem, everyHolder, groupParent, holderAt, holderName, holdersOf, itemAtCursor, itemHolder, itemName, itemUnderHeading, moveGroupBy, moveGroupTo, moveItem, moveItemAtCursor, moveItemBy, ungroup, type Holder } from './lists.js';
import { repairEdit } from './repairs.js';
import { known } from './store.js';
import { S } from './strings.js';

/** A transaction that only asks for the document to be checked again. */
const RECHECK = 'shapes:recheck';
/** What a category's drag is told by (1143): what is dragged and where it would go; and its type in the drag's data. */
const DRAG = 'shapes:drag';
/** The item being dragged by its handle, and the document it is in: dropped in another, it goes there from here (1155). */
let dragged: { view: EditorView; node: Node; slice: Slice } | null = null;
const GROUP_DRAG = 'application/x-kuraa-category';
/** How long after an edit the document is checked again for what is drawn (the guard checks at once). */
/** How far below a section's last line a category may be dropped and still be its last, in pixels. */
const FOOT = 60;
const RECHECK_MS = 250;

interface Range {
  from: number;
  to: number;
}

interface ShapesState {
  checked: Checked[];
  decorations: DecorationSet;
  /** Where a part the shape keeps is (fixed words, an answer, the header): an edit there is checked. */
  kept: Range[];
  /** Each answer drawn as an input, its words now, by `<shape> <field>`. */
  answers: Map<string, string>;
  /** The sections that take items and categories of them (0607), outermost first, mapped through edits until checked again. */
  holders: Holder[];
  /** A category being dragged by its handle (1143): where its heading starts, and where it would go, if anywhere. */
  drag: { from: number; at: number | null } | null;
  /** Edited since last checked. */
  stale: boolean;
}

/** The line where a category being dragged would go. */
function dropLine(view: EditorView): HTMLElement {
  const el = view.dom.ownerDocument.createElement('div');
  el.className = 'shapes-drop';
  return el;
}

/** A holder's places mapped through an edit. */
function mapHolder(h: Holder, m: Mapping): Holder {
  const r = (x: { from: number; to: number }) => ({ from: m.map(x.from, -1), to: m.map(x.to, 1) });
  return { ...h, ...r(h), body: m.map(h.body, 1), ownEnd: m.map(h.ownEnd, -1), lists: h.lists.map(r), items: h.items.map(r), groups: h.groups.map((g) => mapHolder(g, m)) };
}

/** Where an answer in a paragraph is: an empty span, or the words its span is on. */
interface AnswerPlace extends Range {
  empty: boolean;
  attributes: NodeAttributes;
  marks: readonly Mark[];
  words: string;
}

/** A short answer's place in a block (by its field's id), the first found. */
function answerIn(sem: DocumentSemantics, block: Node, base: number, id: string): AnswerPlace | null {
  let place: AnswerPlace | null = null;
  block.forEach((n, offset) => {
    const at = base + offset;
    const empty = sem.emptySpan?.(n);
    if (empty?.id === id) {
      place ??= { from: at, to: at + n.nodeSize, empty: true, attributes: empty, marks: [], words: '' };
      return;
    }
    const mark = n.marks.find((m) => sem.span?.(m)?.id === id);
    if (!mark) return;
    if (!place) place = { from: at, to: at + n.nodeSize, empty: false, attributes: sem.span!(mark)!, marks: n.marks, words: n.textContent };
    else if (!place.empty && place.to === at) place = { ...place, to: at + n.nodeSize, words: place.words + n.textContent };
  });
  return place;
}

/** A short answer's place in the document now, by its field's id. */
function answerAt(sem: DocumentSemantics, doc: Node, id: string): AnswerPlace | null {
  let place: AnswerPlace | null = null;
  doc.descendants((n, pos) => {
    if (place) return false;
    if (n.isTextblock) {
      place = answerIn(sem, n, pos + 1, id);
      return false;
    }
    return true;
  });
  return place;
}

const lower = (name: string) => (/^[A-Z][a-z]/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name);

/** Why an edit was refused, in words for people. */
function refusal(shape: Shape, f: ShapeFinding): string {
  const kind = lower(shape.name);
  const p = f.part !== null ? shape.parts[f.part] : undefined;
  const part = p?.kind === 'field' ? p.field.label : f.part !== null ? shapePartName(shape, f.part) : (shape.fields.find((x) => x.id === f.field)?.label ?? f.field ?? '');
  switch (f.code) {
    case 'part-changed': return S.keepsWords(kind);
    case 'field-missing': return S.keepsAnswer(part, kind);
    case 'part-unexpected': return S.keepsOut(kind);
    default: return S.keepsPart(part, kind);
  }
}

export function shapesEditor(ctx: PageContext, document: EditorDocument): EditorParts {
  const { type, path } = document;
  const sem = type.semantics;
  if (!sem) return {};
  const make = sem.make;
  const editable = !document.readOnly;
  const key = new PluginKey<ShapesState>('shapes');
  /** Each answer's input, by `<shape> <field>`: kept while its widget is, given the words as they change elsewhere. */
  const inputs = new Map<string, { root: HTMLElement; set(words: string): void }>();
  let said = { words: '', at: 0 };
  let view: EditorView | null = null;

  /** Say, once, where it happened, why an edit was refused. */
  function tell(view: EditorView, words: string) {
    const now = Date.now();
    if (words === said.words && now - said.at < 4000) return;
    said = { words, at: now };
    const page = view.dom.ownerDocument;
    let at: { left: number; bottom: number };
    try {
      at = view.coordsAtPos(view.state.selection.head);
    } catch {
      const r = view.dom.getBoundingClientRect();
      at = { left: r.left, bottom: r.top };
    }
    const el = page.createElement('div');
    el.className = 'shapes-refusal';
    el.setAttribute('role', 'status');
    el.dataset.testid = 'shape-refusal';
    el.textContent = words;
    el.style.left = `${Math.max(8, at.left)}px`;
    el.style.top = `${at.bottom + 6}px`;
    page.body.append(el);
    setTimeout(() => el.remove(), 3200);
  }

  /** An answer's input, drawn as its type says; what is typed written into its span. */
  function answerInput(view: EditorView, field: ShapeField, inputKey: string, words: string): HTMLElement {
    const page = view.dom.ownerDocument;
    const root = page.createElement('span');
    root.className = 'shapes-answer-input';
    root.contentEditable = 'false';
    root.dataset.testid = 'shape-answer';
    root.dataset.field = field.id;
    const t = field.type;
    const write = (value: string) => {
      const state = view.state;
      const place = answerAt(sem!, state.doc, field.id);
      if (!place || !editable) return;
      const node = value
        ? (place.empty ? make?.span?.(value, place.attributes) : state.schema.text(value, place.marks))
        : make?.span?.('', place.attributes);
      if (!node) return;
      view.dispatch(state.tr.replaceWith(place.from, place.to, node));
    };
    let control: HTMLInputElement | HTMLSelectElement;
    let set: (w: string) => void;
    if (t.kind === 'checkbox') {
      const box = page.createElement('input');
      box.type = 'checkbox';
      box.addEventListener('change', () => write(box.checked ? 'x' : ''));
      set = (w) => void (box.checked = /^(x|X|✓)$/.test(w.trim()));
      control = box;
    } else if (t.kind === 'select') {
      const list = page.createElement('select');
      for (const v of ['', ...t.values]) {
        const o = page.createElement('option');
        o.value = v;
        o.textContent = v;
        list.append(o);
      }
      list.addEventListener('change', () => write(list.value));
      set = (w) => {
        if (w && !t.values.includes(w)) {
          const o = page.createElement('option');
          o.value = w;
          o.textContent = w;
          list.append(o);
        }
        list.value = w;
      };
      control = list;
    } else {
      const box = page.createElement('input');
      // A date that takes a time is typed as words (`2026-12-09 14:30`): a browser's box for both requires the time.
      box.type = t.kind === 'number' ? 'number' : t.kind === 'date' && !t.time ? 'date' : 'text';
      if (t.kind === 'number') {
        if (t.min !== undefined) box.min = String(t.min);
        if (t.max !== undefined) box.max = String(t.max);
        if (t.step !== undefined) box.step = String(t.step);
      }
      if (t.kind === 'text' && t.length.max !== undefined) {
        box.maxLength = t.length.max;
        box.style.width = `${Math.max(1, t.length.max) + 1.5}ch`;
      }
      box.addEventListener('input', () => write(box.value));
      // Refused (a required answer emptied), the document still has its words: shown again once left.
      box.addEventListener('blur', () => set(answerAt(sem!, view.state.doc, field.id)?.words ?? ''));
      set = (w) => void (box.value = w);
      control = box;
    }
    control.className = 'shapes-answer-control';
    control.setAttribute('aria-label', field.label);
    control.disabled = !editable;
    const wanting = (w: string) => root.classList.toggle('shapes-wanting', field.required && !w.trim());
    const setAll = (w: string) => {
      set(w);
      wanting(w);
    };
    control.addEventListener('input', () => wanting(control instanceof HTMLInputElement && control.type === 'checkbox' ? (control.checked ? 'x' : '') : control.value));
    setAll(words);
    root.append(control);
    inputs.set(inputKey, { root, set: setAll });
    return root;
  }

  /** What is drawn, kept and known of the document as it is in `state`. */
  function build(state: EditorState): ShapesState {
    const { checked } = checkDocument(type, state.doc, path);
    const decorations: Decoration[] = [];
    const kept: Range[] = [];
    const answers = new Map<string, string>();
    const block = type.header?.block;
    state.doc.forEach((n, pos) => {
      if (block?.is(n)) kept.push({ from: pos, to: pos + n.nodeSize });
    });
    const nodeAt = (m: Range) => {
      const n = state.doc.nodeAt(m.from);
      return n && m.from + n.nodeSize === m.to ? n : null;
    };
    for (const { shape, result } of checked) {
      const marking = shape.guard !== 'none';
      const walk = (ms: readonly ShapeMatch[]) => {
        for (const m of ms) {
          const part: ShapePart | undefined = shape.parts[m.part];
          if (part?.kind === 'fixed') {
            kept.push(m);
            if (marking && nodeAt(m)) decorations.push(Decoration.node(m.from, m.to, { class: 'shapes-fixed', title: S.fixed }));
          } else if (part?.kind === 'field') {
            kept.push(m);
            const node = nodeAt(m);
            if (node && sem!.div?.(node)) {
              const empty = !node.textContent.trim();
              decorations.push(Decoration.node(m.from, m.to, { class: `shapes-answer-long${part.field.required && empty ? ' shapes-wanting' : ''}`, 'aria-label': part.field.label }));
            } else if (node) {
              const place = answerIn(sem!, node, m.from + 1, part.field.id);
              if (place) {
                const inputKey = `${shape.id} ${part.field.id}`;
                answers.set(inputKey, place.words);
                const field = part.field;
                decorations.push(Decoration.widget(place.from, (view) => answerInput(view, field, inputKey, place.words), { key: `answer ${inputKey}`, side: -1, stopEvent: () => true, ignoreSelection: true }));
                decorations.push(place.empty ? Decoration.node(place.from, place.to, { class: 'shapes-hidden' }) : Decoration.inline(place.from, place.to, { class: 'shapes-hidden' }));
              }
              if (marking && part.label !== null) {
                const text = node.textContent;
                const at = text.indexOf(part.label);
                if (at === 0) decorations.push(Decoration.inline(m.from + 1, Math.min(m.from + 1 + part.label.length, place?.from ?? m.to - 1), { class: 'shapes-fixed', title: S.fixed }));
              }
            }
          }
          walk(m.children);
        }
      };
      walk(result.matches);
      if (!editable || !marking) continue;
      for (const f of result.findings) {
        const r = f.repair;
        if (r?.t === 'add-section') {
          const cueKey = `cue ${shape.id} ${r.part}`;
          decorations.push(Decoration.widget(Math.min(r.at, state.doc.content.size), (view) => cue(view, shape, r.part, r.heading), { key: cueKey, side: -1, stopEvent: () => true, ignoreSelection: true }));
        } else if ((f.code === 'part-unexpected' || f.code === 'item-start' || f.code === 'link-missing' || f.code === 'link-shape') && nodeAt(f)) {
          decorations.push(Decoration.node(f.from, f.to, { class: 'shapes-unexpected', title: f.says }));
        }
      }
    }
    const holders = holdersOf(checked, state.doc, sem!);
    if (editable) {
      for (const h of everyHolder(holders)) {
        if (h.shape.guard === 'none') continue;
        // Each item and category marked as holding a handle (a class of the component's own, which places it: 0426).
        for (const item of h.items) {
          decorations.push(Decoration.node(item.from, item.to, { class: 'shapes-held' }));
          decorations.push(Decoration.widget(item.from + 1, (view, getPos) => handle(view, getPos, 'item'), { key: `handle item ${item.from}`, side: -1, stopEvent: () => true, ignoreSelection: true }));
        }
        for (const g of h.groups) {
          decorations.push(Decoration.node(g.from, g.body, { class: 'shapes-held' }));
          decorations.push(Decoration.widget(g.from + 1, (view, getPos) => handle(view, getPos, 'group'), { key: `handle group ${g.from}`, side: -1, stopEvent: () => true, ignoreSelection: true }));
          if (!g.words.trim()) decorations.push(Decoration.node(g.from, g.body, { class: 'shapes-unnamed', 'data-placeholder': S.unnamed(shapePartName(g.shape, g.part)) }));
        }
      }
    }
    return { checked, decorations: DecorationSet.create(state.doc, decorations), kept, answers, holders, drag: null, stale: false };
  }

  /** The holders as the document is now, checked afresh (what a control does is done to the document as it is). */
  function holdersNow(state: EditorState): Holder[] {
    return holdersOf(checkDocument(type, state.doc, path).checked, state.doc, sem!);
  }

  /** An edit made from a control, the editor given focus back; then, in a new item that starts with a link, its offer. */
  function run(view: EditorView, tr: Transaction | null, h?: Holder) {
    if (!tr) return;
    view.dispatch(tr);
    view.focus();
    const part = h?.takes.items ? h.shape.parts[h.takes.items.part] : undefined;
    if (part?.kind === 'item' && part.starts && view.state.selection.$head.parent.content.size === 0) void offerLink(view, part.starts.doclink);
  }

  /**
   * What may be added at a holder's foot (0607): an item where its items end (*＋ Claim*), a category where it ends
   * (*＋ Category*); one row where the two are one place.
   */
  function addRow(view: EditorView, getPos: () => number | undefined, words: { items: string | null; groups: string | null }): HTMLElement {
    const page = view.dom.ownerDocument;
    const root = page.createElement('div');
    root.className = 'shapes-add';
    root.contentEditable = 'false';
    root.dataset.testid = 'shape-add';
    const button = (role: 'items' | 'groups', label: string) => {
      const b = page.createElement('button');
      b.type = 'button';
      b.className = 'shapes-add-button';
      b.dataset.testid = role === 'items' ? 'shape-add-item' : 'shape-add-group';
      b.textContent = label;
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        const at = getPos();
        if (at === undefined) return;
        const all = everyHolder(holdersNow(view.state));
        // Its holder as the document is now: the innermost whose items end here, the outermost whose categories do.
        const h = role === 'items' ? all.filter((x) => x.takes.items && x.ownEnd === at).pop() : all.find((x) => x.takes.groups.length && x.to === at);
        if (!h) return;
        run(view, role === 'items' ? addItem(view.state, sem!, h) : addGroup(view.state, sem!, h), role === 'items' ? h : undefined);
      });
      root.append(b);
    };
    if (words.items !== null) button('items', words.items);
    if (words.groups !== null) button('groups', words.groups);
    return root;
  }

  /** The rows of what may be added: in the section the caret is in, and in any holding nothing yet (a cue to what goes there). */
  function rowDecorations(state: EditorState, holders: readonly Holder[]): Decoration[] {
    const head = state.selection.head;
    const out: Decoration[] = [];
    const row = (at: number, side: number, words: { items: string | null; groups: string | null }) =>
      out.push(Decoration.widget(at, (view, getPos) => addRow(view, getPos, words), { key: `add ${words.items ?? ''} ${words.groups ?? ''}`, side, stopEvent: () => true, ignoreSelection: true }));
    for (const top of holders) {
      if (top.shape.guard === 'none') continue;
      const here = top.from <= head && head <= top.to;
      for (const h of everyHolder([top])) {
        if (!here && (h.items.length || h.groups.length)) continue;
        const items = h.takes.items ? S.add(itemName(h)) : null;
        const groups = h.takes.groups.length ? S.add(shapePartName(h.shape, h.takes.groups[0]!)) : null;
        // A group's items before its holder's ＋ Category where both are at its end.
        if (h.ownEnd === h.to) row(h.to, -2, { items, groups });
        else {
          if (items !== null) row(h.ownEnd, -2, { items, groups: null });
          if (groups !== null) row(h.to, -1, { items: null, groups });
        }
      }
    }
    return out;
  }

  /** An item's or a category's handle: an item's dragged to move it; either pressed for a menu of what may be done with it. */
  function handle(view: EditorView, getPos: () => number | undefined, what: 'item' | 'group'): HTMLElement {
    const page = view.dom.ownerDocument;
    const el = page.createElement('span');
    el.className = `shapes-handle shapes-handle-${what}`;
    el.contentEditable = 'false';
    el.draggable = true;
    el.dataset.testid = what === 'item' ? 'shape-item-handle' : 'shape-group-handle';
    el.setAttribute('role', 'button');
    const says = what === 'item' ? S.itemHandle : S.groupHandle;
    el.setAttribute('aria-label', says);
    el.title = says;
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const pos = getPos();
      if (pos !== undefined) void (what === 'item' ? itemMenu(view, el, pos - 1) : groupMenu(view, el, pos - 1));
    });
    // Dragged, the item is selected and handed to the editor as what is moving: dropped, the editor moves it there.
    el.addEventListener('dragstart', (e) => {
      const pos = getPos();
      if (pos === undefined || !e.dataTransfer) return;
      const from = pos - 1;
      const node = view.state.doc.nodeAt(from);
      if (what === 'group') {
        if (!node) return;
        // Put among its section's others as it is dropped (`drag`), with all it holds: no text the editor would take.
        setDrag(view, { from, at: null });
        e.dataTransfer.clearData();
        e.dataTransfer.setData(GROUP_DRAG, 'category');
        e.dataTransfer.effectAllowed = 'move';
        const heading = view.nodeDOM(from);
        if (heading instanceof HTMLElement) e.dataTransfer.setDragImage(heading, 0, 0);
        return;
      }
      if (!node || !sem!.item?.(node)) return;
      view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, from)));
      const selection = view.state.selection as NodeSelection;
      const slice = selection.content();
      e.dataTransfer.clearData();
      e.dataTransfer.setData('text/plain', node.textContent);
      e.dataTransfer.effectAllowed = 'move';
      const dom = view.nodeDOM(from);
      if (dom instanceof HTMLElement) e.dataTransfer.setDragImage(dom, 0, 0);
      (view as unknown as { dragging: { slice: typeof slice; move: boolean; node?: NodeSelection } | null }).dragging = { slice, move: true, node: selection };
      dragged = { view, node, slice };
    });
    el.addEventListener('dragend', () => (what === 'group' ? setDrag(view, null) : (dragged = null)));
    return el;
  }

  /** Where a category being dragged would go, by its section's categories (moveGroupTo's `slot`), and where in the document that is; null away from its section. */
  function groupDrop(view: EditorView, y: number): { parent: Holder; group: Holder; slot: number; at: number } | null {
    const holders = holdersNow(view.state);
    const drag = key.getState(view.state)?.drag;
    const group = drag ? holderAt(holders, drag.from) : null;
    const parent = group && groupParent(holders, group.from);
    if (!group || !parent) return null;
    const top = (pos: number) => view.coordsAtPos(pos + 1).top;
    const bottom = view.coordsAtPos(parent.to, -1).bottom;
    if (y < top(parent.from) || y > bottom + FOOT) return null;
    // Before the first category whose middle is below the pointer.
    const found = parent.groups.findIndex((g, i) => y < (top(g.from) + (parent.groups[i + 1] ? top(parent.groups[i + 1]!.from) : bottom)) / 2);
    const slot = found < 0 ? parent.groups.length : found;
    return { parent, group, slot, at: parent.groups[slot]?.from ?? parent.groups[parent.groups.length - 1]!.to };
  }

  /**
   * An item dragged here from another document (another map, in another pane), put where it is dropped, then taken out
   * there, each an edit of its own document: false where it is not one, or cannot be here, and the editor takes what is
   * dropped as it would.
   */
  function dropFromElsewhere(view: EditorView, event: DragEvent): boolean {
    const from = dragged;
    if (!editable || !from || from.view === view) return false;
    const under = view.posAtCoords({ left: event.clientX, top: event.clientY });
    if (!under) return false;
    const before = view.state.doc;
    try {
      const slice = Slice.fromJSON(view.state.schema, from.slice.toJSON());
      const at = dropPoint(before, under.pos, slice) ?? under.pos;
      run(view, view.state.tr.replaceRange(at, at, slice));
    } catch {
      // A document of another type, which has no such item.
      return false;
    }
    // Taken there, and not refused by the shape: gone from where it was, if it is still as it was picked up.
    const { selection } = from.view.state;
    if (view.state.doc !== before && selection instanceof NodeSelection && selection.node.eq(from.node)) {
      from.view.dispatch(deleteItem(from.view.state, { from: selection.from, to: selection.to }));
    }
    return true;
  }

  /** A category's drag begun, over a place it would go, or over (null). */
  function setDrag(view: EditorView, drag: ShapesState['drag']) {
    const was = key.getState(view.state)?.drag ?? null;
    if (was?.from !== drag?.from || was?.at !== drag?.at) view.dispatch(view.state.tr.setMeta(DRAG, { drag }).setMeta('addToHistory', false));
  }

  /** An item's menu: moved to another category of its section (or out of its own), up or down, or deleted. */
  async function itemMenu(view: EditorView, at: HTMLElement, from: number) {
    const found = itemHolder(holdersNow(view.state), from);
    if (!found) return;
    const { holder, top } = found;
    const item = holder.items.find((i) => i.from === from)!;
    const $at = view.state.doc.resolve(from);
    const parent = groupParent([top], holder.from);
    const targets = everyHolder([top]).filter((h) => h !== holder && h.takes.items?.part === holder.takes.items?.part);
    const go = (tr: Transaction | null) => run(view, tr);
    // A category not yet named is called so.
    const called = (h: Holder) => (h.words.trim() ? S.quoted(h.words.trim()) : h === top ? holderName(h) : S.unnamedOne(shapePartName(h.shape, h.part)));
    // Only what can be done: no Move up for the first.
    const moves: WindowMenuItem[] = [];
    if ($at.index() > 0) moves.push({ label: S.moveUp, run: () => go(moveItemBy(view.state, item, -1)), testid: 'shape-move-up' });
    if ($at.index() < $at.parent.childCount - 1) moves.push({ label: S.moveDown, run: () => go(moveItemBy(view.state, item, 1)), testid: 'shape-move-down' });
    if (moves[0] && targets.length) moves[0].divided = true;
    await ctx.window.menu(at, [
      ...targets.map((h, i) => ({
        label: parent && h.from === parent.from ? S.moveOutOf(called(holder)) : S.moveTo(called(h)),
        run: () => go(moveItem(view.state, sem!, item, h)),
        testid: `shape-move-to-${i}`,
      })),
      ...moves,
      { label: S.deleteItem(itemName(holder)), run: () => go(deleteItem(view.state, item)), danger: true, divided: targets.length + moves.length > 0, testid: 'shape-delete' },
    ]);
  }

  /** The item at the cursor moved one place by its keys (1137), into the next category past its own's end; false in no item. */
  function moveByKeys(view: EditorView, by: -1 | 1): boolean {
    if (!editable) return false;
    const holders = holdersNow(view.state);
    if (!itemAtCursor(view.state, holders)) return false;
    run(view, moveItemAtCursor(view.state, sem!, holders, by));
    return true;
  }

  /** A category's menu: moved up or down, taken away with what it holds kept, or deleted with it. */
  async function groupMenu(view: EditorView, at: HTMLElement, from: number) {
    const holders = holdersNow(view.state);
    const group = holderAt(holders, from);
    const parent = groupParent(holders, from);
    if (!group || !parent) return;
    const i = parent.groups.findIndex((g) => g.from === from);
    const name = shapePartName(group.shape, group.part);
    const go = (tr: Transaction | null) => run(view, tr);
    const moves: WindowMenuItem[] = [];
    if (i > 0) moves.push({ label: S.moveUp, run: () => go(moveGroupBy(view.state, parent, group, -1)), testid: 'shape-move-up' });
    if (i < parent.groups.length - 1) moves.push({ label: S.moveDown, run: () => go(moveGroupBy(view.state, parent, group, 1)), testid: 'shape-move-down' });
    await ctx.window.menu(at, [
      ...moves,
      { label: S.ungroup(name), run: () => go(ungroup(view.state, sem!, parent, group)), divided: moves.length > 0, testid: 'shape-ungroup' },
      { label: S.deleteGroup(name), run: () => go(deleteGroup(view.state, group)), danger: true, testid: 'shape-delete' },
    ]);
  }

  /** Enter at the end of a holder's heading: its first item begun under it, where it takes items. */
  function enterInHeading(view: EditorView): boolean {
    const { $head, empty } = view.state.selection;
    if (!empty || $head.depth !== 1 || !sem!.heading?.($head.parent) || $head.parentOffset !== $head.parent.content.size) return false;
    const h = holderAt(holdersNow(view.state), $head.before());
    if (!h?.takes.items || h.shape.guard === 'none') return false;
    const tr = itemUnderHeading(view.state, sem!, h);
    if (!tr) return false;
    run(view, tr, h);
    return true;
  }

  /** A missing section, shown where it belongs, with its repair. */
  function cue(view: EditorView, shape: Shape, part: string, heading: string): HTMLElement {
    const page = view.dom.ownerDocument;
    const root = page.createElement('div');
    root.className = 'shapes-cue';
    root.contentEditable = 'false';
    root.dataset.testid = 'shape-cue';
    const words = page.createElement('span');
    words.textContent = S.belongsHere(heading);
    const add = page.createElement('button');
    add.type = 'button';
    add.className = 'shapes-cue-add';
    add.textContent = S.addSection(heading);
    add.addEventListener('mousedown', (e) => e.preventDefault());
    add.addEventListener('click', () => {
      // Its place as the document is now, not as it was when drawn.
      const { checked } = checkDocument(type, view.state.doc, path, { shapes: [shape] });
      const r = checked[0]?.result.findings.map((f) => f.repair).find((x) => x?.t === 'add-section' && x.part === part);
      const tr = r ? repairEdit(view.state, type, shape, r) : null;
      if (tr) view.dispatch(tr);
      view.focus();
    });
    root.append(words, add);
    return root;
  }

  /** Whether an edit needs no check: one step of words typed or taken away inside a paragraph no part keeps. */
  function quiet(tr: Transaction, state: EditorState, kept: readonly Range[]): boolean {
    if (tr.steps.length !== 1) return false;
    const step = tr.steps[0];
    const touches = (from: number, to: number) => kept.some((k) => from <= k.to && to >= k.from);
    if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) return !touches(step.from, step.to);
    if (!(step instanceof ReplaceStep)) return false;
    const { from, to, slice } = step;
    if (slice.openStart || slice.openEnd) return false;
    let inline = true;
    slice.content.forEach((n) => {
      if (!n.isInline) inline = false;
    });
    if (!inline) return false;
    const $from = state.doc.resolve(from);
    const $to = state.doc.resolve(to);
    if (!$from.sameParent($to) || !$from.parent.isTextblock || sem!.heading?.($from.parent)) return false;
    return !touches(from, to);
  }

  /**
   * The documents an item at the cursor must start with a link to, where it is an item of a part that says so (a
   * concept map's location): asked before Enter, as an empty item after it is read more cheaply as something else.
   */
  function linkedItemAt(state: EditorState): readonly string[] | null {
    const { $head } = state.selection;
    let d = $head.depth;
    while (d > 0 && !sem!.item?.($head.node(d))) d--;
    if (d <= 0) return null;
    const itemFrom = $head.before(d);
    for (const { shape, result } of checkDocument(type, state.doc, path).checked) {
      let wanted: readonly string[] | null = null;
      const walk = (ms: readonly ShapeMatch[]) => {
        for (const m of ms) {
          if (wanted) return;
          const part = shape.parts[m.part];
          if (m.from === itemFrom && part?.kind === 'item' && part.starts) wanted = part.starts.doclink;
          else if (m.from <= itemFrom && itemFrom < m.to) walk(m.children);
        }
      };
      walk(result.matches);
      if (wanted) return wanted;
    }
    return null;
  }

  /** After Enter in such an item: the new, empty item offers the documents it may name, the chosen one linked first in it. */
  async function offerLink(view: EditorView, wanted: readonly string[]) {
    const state = view.state;
    const { $head, empty } = state.selection;
    if (!empty || $head.depth < 2 || !sem!.paragraph?.($head.parent) || $head.parent.content.size) return;
    if (!sem!.item?.($head.node($head.depth - 1)) || $head.index($head.depth - 1) !== 0) return;
    const c = view.coordsAtPos($head.pos);
    const chosen = await chooseDocument(ctx, { wanted, except: new Set([path]), at: { left: c.left, top: c.top, bottom: c.bottom } });
    if (!chosen) return;
    // Still where it was offered: an empty paragraph, first in its item.
    const now = view.state;
    const $at = now.selection.$head;
    if (!now.selection.empty || $at.parent.content.size || !sem!.paragraph?.($at.parent)) return;
    const link = make?.link?.(chosen.href, chosen.doc.title ?? chosen.doc.path.slice(chosen.doc.path.lastIndexOf('/') + 1));
    if (!link) return;
    view.dispatch(now.tr.insert($at.pos, [link, now.schema.text(': ')]).scrollIntoView());
    view.focus();
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const recheck = (view: EditorView) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!closed) view.dispatch(view.state.tr.setMeta(RECHECK, true).setMeta('addToHistory', false));
    }, RECHECK_MS);
  };

  const plugin = new Plugin<ShapesState>({
    key,
    state: {
      init: (_, state) => build(state),
      apply(tr, value, _old, state) {
        const told = tr.getMeta(DRAG) as Pick<ShapesState, 'drag'> | undefined;
        if (told) return { ...value, ...told };
        const drag = value.drag && { from: tr.mapping.map(value.drag.from), at: null };
        if (tr.getMeta(RECHECK)) return { ...build(state), drag };
        if (!tr.docChanged) return value;
        const map = (r: Range) => ({ from: tr.mapping.map(r.from, -1), to: tr.mapping.map(r.to, 1) });
        return { ...value, decorations: value.decorations.map(tr.mapping, tr.doc), kept: value.kept.map(map), holders: value.holders.map((h) => mapHolder(h, tr.mapping)), drag, stale: true };
      },
    },
    filterTransaction(tr, state) {
      if (!editable || !tr.docChanged || tr.getMeta(RECHECK) || document.isRemote?.(tr)) return true;
      const value = key.getState(state);
      const shapes = value?.checked.map((c) => c.shape).filter((s) => s.guard !== 'none') ?? [];
      if (!shapes.length || quiet(tr, state, value!.kept)) return true;
      // A check that fails lets the edit through: what a shape keeps is never worth an edit lost, and nothing here
      // stands between a document and its saving (0586 §7).
      let refused: { shape: Shape; finding: ShapeFinding } | null = null;
      try {
        const before = checkDocument(type, state.doc, path, { shapes }).checked;
        const after = checkDocument(type, tr.doc, path, { shapes }).checked;
        for (let i = 0; i < before.length && !refused; i++) {
          const f = guardRefuses(before[i]!.shape, before[i]!.result, after[i]!.result);
          if (f) refused = { shape: before[i]!.shape, finding: f };
        }
      } catch (e) {
        console.warn('[shapes] the guard could not check an edit; let through', e);
        return true;
      }
      if (!refused) return true;
      if (view) tell(view, refusal(refused.shape, refused.finding));
      return false;
    },
    props: {
      decorations: (state) => {
        const value = key.getState(state);
        if (!value) return DecorationSet.empty;
        if (!editable || !value.holders.length) return value.decorations;
        const at = value.drag?.at ?? null;
        const line = at === null ? [] : [Decoration.widget(at, dropLine, { key: 'drop', side: -3, ignoreSelection: true })];
        return value.decorations.add(state.doc, [...rowDecorations(state, value.holders), ...line]);
      },
      // Before any keymap (the format's takes Enter to split the item): what the item is, asked as it is now.
      handleDOMEvents: {
        // A category dragged (1143): over its section, a line where it would go; dropped, put there.
        dragover(view, event) {
          const drag = key.getState(view.state)?.drag;
          if (!drag) return false;
          const to = groupDrop(view, event.clientY);
          setDrag(view, { from: drag.from, at: to?.at ?? null });
          if (to) event.preventDefault();
          return true;
        },
        drop(view, event) {
          if (!key.getState(view.state)?.drag) {
            if (!dropFromElsewhere(view, event)) return false;
            event.preventDefault();
            return true;
          }
          event.preventDefault();
          const to = groupDrop(view, event.clientY);
          setDrag(view, null);
          if (to) run(view, moveGroupTo(view.state, to.parent, to.group, to.slot));
          return true;
        },
        keydown(view, event) {
          if (editable && event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey && !event.isComposing) {
            if (enterInHeading(view)) {
              event.preventDefault();
              return true;
            }
            const wanted = linkedItemAt(view.state);
            if (wanted) setTimeout(() => void offerLink(view, wanted), 0);
          }
          return false;
        },
      },
    },
    view(v) {
      view = v;
      const stop = watch(known, () => recheck(v));
      return {
        update(updated, prev) {
          const value = key.getState(updated.state);
          if (!value) return;
          if (value.stale) recheck(updated);
          if (value === key.getState(prev)) return;
          // The answers' inputs given their words as the document has them, but the one being typed in.
          const focused = updated.dom.ownerDocument.activeElement;
          for (const [k, input] of inputs) {
            if (!input.root.isConnected) inputs.delete(k);
            else if (!input.root.contains(focused) && value.answers.has(k)) input.set(value.answers.get(k)!);
          }
        },
        destroy() {
          stop();
          clearTimeout(timer);
          view = null;
        },
      };
    },
  });

  return {
    plugins: () => [plugin],
    commands: { 'item-up': (view) => moveByKeys(view, -1), 'item-down': (view) => moveByKeys(view, 1) },
    destroy() {
      closed = true;
      clearTimeout(timer);
      inputs.clear();
    },
  };
}
