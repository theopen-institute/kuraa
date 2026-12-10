// Shapes in the editor (0586 §7), the page's `editor.plugins` contribution: what a document's shapes ask of it, kept
// and shown in the text itself, by this component's own plugin (the shapes are data; the code is Kuraa's).
//
// - Guarded: an edit of the person's own that would break what holds is refused, said once where it happened. What
//   arrives from others, from a merge, by Undo and Redo, comes through (the room's `isRemote`), and a document that
//   came in not fitting stays editable: only what holds is kept (format-kit's `guardRefuses`, by the shape's `guard`).
//   Typing in a paragraph no part keeps is let through unchecked; anything else is checked before and after.
// - Cues: a missing section shown as a faint line where it belongs, with its repair; a block no part takes, and an
//   item that does not start with the link its part asks for, marked at its side.
// - Fixed words marked as the shape's; each answer in the body drawn as what it is (a box as wide as its length, a
//   number, a date, a checkbox, a choice), what is typed written into its span and nothing else. A long answer is its
//   div, edited as text, drawn as a box.
// - A new item in a part whose items start with a link (a concept map's location) offers the documents it may name.
import { Plugin, PluginKey, type EditorState, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import { AddMarkStep, RemoveMarkStep, ReplaceStep } from 'prosemirror-transform';
import type { Mark, Node } from 'prosemirror-model';
import { watch } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { EditorDocument, EditorParts } from '@kuraa-writer/editor/contract';
import type { DocumentSemantics, NodeAttributes } from '@kuraa-writer/format-kit';
import { guardRefuses, shapePartName, type Shape, type ShapeField, type ShapeFinding, type ShapeMatch, type ShapePart } from '@kuraa-writer/format-kit/shapes';
import { checkDocument, type Checked } from './check.js';
import { chooseDocument } from './choose.js';
import { repairEdit } from './repairs.js';
import { known } from './store.js';
import { S } from './strings.js';

/** A transaction that only asks for the document to be checked again. */
const RECHECK = 'shapes:recheck';
/** How long after an edit the document is checked again for what is drawn (the guard checks at once). */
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
  /** Edited since last checked. */
  stale: boolean;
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
    return { checked, decorations: DecorationSet.create(state.doc, decorations), kept, answers, stale: false };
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
        if (tr.getMeta(RECHECK)) return build(state);
        if (!tr.docChanged) return value;
        const map = (r: Range) => ({ from: tr.mapping.map(r.from, -1), to: tr.mapping.map(r.to, 1) });
        return { ...value, decorations: value.decorations.map(tr.mapping, tr.doc), kept: value.kept.map(map), stale: true };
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
      decorations: (state) => key.getState(state)?.decorations ?? DecorationSet.empty,
      // Before any keymap (the format's takes Enter to split the item): what the item is, asked as it is now.
      handleDOMEvents: {
        keydown(view, event) {
          if (editable && event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey && !event.isComposing) {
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
    destroy() {
      closed = true;
      clearTimeout(timer);
      inputs.clear();
    },
  };
}
