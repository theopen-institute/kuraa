// Conflict blocks in the editor: where a merge kept two versions of a passage
// (see ../merge.ts), the page shows both, who wrote each, and a way to choose:
// keep one, or keep both one after the other. Below them, dimmed, what both
// started from (0247), which can be chosen too: neither change kept. Choosing is an ordinary edit, so
// it reaches everyone, and nothing has to be chosen straight away: the rest of
// the document is edited as usual, and so are the versions themselves.
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import { Fragment, type Node as PMNode, type ResolvedPos } from 'prosemirror-model';
import { Plugin, Selection, TextSelection, type Command } from 'prosemirror-state';
import type { EditorView, NodeView, NodeViewConstructor } from 'prosemirror-view';
import { isConflictAttrs, isOriginalAttrs, isVersionAttrs } from '../merge.js';
import { classesOf } from '../looks.js';
import { hasClass } from '../attributes.js';
import { BlockDivView, hasBlockView } from './blockdivs.js';
import { MadeView, isListed } from './made.js';

const DIV = 'fenced_div';

/** A version's author and commit, from its attributes: `{.version by="Ada" commit="3f2c1e0"}`. */
export function versionOf(attrs: string): { by: string; commit: string | null } {
  return { by: /\bby="([^"]*)"/.exec(attrs)?.[1] || 'Someone', commit: /\bcommit="([^"]*)"/.exec(attrs)?.[1] ?? null };
}

/** How a version is labelled before (or without) knowing when its commit was made: who, and the commit. */
export function versionLabel(attrs: string): string {
  const { by, commit } = versionOf(attrs);
  return commit ? `${by} · ${commit}` : by;
}

/** "Ada, 3 November at 14:05": who wrote a version, and when they committed it (the year if not this one). */
export function versionDateLabel(by: string, date: string, now = new Date()): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return by;
  const sameYear = d.getFullYear() === now.getFullYear();
  const day = d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${by}, ${day} at ${time}`;
}

/** Where each conflict block starts. */
export function conflictPositions(doc: PMNode): number[] {
  const out: number[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === DIV && isConflictAttrs(String(node.attrs.attrs))) {
      out.push(pos);
      return false;
    }
    return true;
  });
  return out;
}

/** The next conflict after the cursor (round to the first): the cursor goes into its first version. */
export const nextConflict: Command = (state, dispatch, view) => {
  const all = conflictPositions(state.doc);
  if (!all.length) return false;
  const after = all.find((p) => p > state.selection.from) ?? all[0]!;
  if (dispatch) {
    const sel = TextSelection.findFrom(state.doc.resolve(after + 1), 1, true);
    const tr = state.tr;
    if (sel) tr.setSelection(sel);
    dispatch(tr.scrollIntoView());
    // Bring the whole block into view, not only the line.
    (view?.nodeDOM(after) as HTMLElement | null)?.scrollIntoView?.({ block: 'center' });
  }
  return true;
};

/** How many characters two texts begin with alike. */
function alike(a: string, b: string): number {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}

/** The depth of the conflict block a place is in; 0 for none. */
function conflictAround($at: ResolvedPos): number {
  let depth = $at.depth;
  while (depth > 0 && !($at.node(depth).type.name === DIV && isConflictAttrs(String($at.node(depth).attrs.attrs)))) depth--;
  return depth;
}

/**
 * A conflict come over the passage being typed in (1127): the passage is in it now as a version, and the cursor, its
 * paragraph gone, was left at the end of the block, in what both started from: what was typed next went there, and
 * with it as a version was chosen. Put back where it was in the text it was in.
 */
export function cursorInOwnVersion(ctx: Pick<EditorContext, 'isRemote'>): Plugin {
  return new Plugin({
    appendTransaction: (trs, old, state) => {
      if (!old.selection.empty || !trs.some((t) => t.docChanged && ctx.isRemote(t))) return null;
      const [was, now] = [old.selection.$head, state.selection.$head];
      const before = was.parent.isTextblock ? was.parent.textBetween(0, was.parentOffset, null, '\ufffc') : '';
      if (!before || now.parent.textBetween(0, now.parentOffset, null, '\ufffc') === before) return null;
      const depth = conflictAround(now);
      if (!depth) return null;
      let best: { at: number; n: number } | null = null;
      now.node(depth).descendants((node, pos) => {
        if (node.type.name === DIV && isOriginalAttrs(String(node.attrs.attrs))) return false;
        if (!node.isTextblock) return true;
        const n = alike(before, node.textBetween(0, node.content.size, null, '\ufffc'));
        if (n && n > (best?.n ?? 0)) best = { at: now.start(depth) + pos + 1 + n, n };
        return false;
      });
      const to = best as { at: number; n: number } | null;
      if (!to) return null;
      const tr = state.tr.setSelection(TextSelection.create(state.doc, to.at));
      // What was typed last may be in no version: a letter typed as the merge was on its way went with the paragraph, and
      // a version's text ends with its last word, not the space after it. Put back, where the version ends short of it;
      // not in a conflict there already, where someone else took it out.
      const last = before.slice(to.n);
      const $to = state.doc.resolve(to.at);
      return last && !last.includes('\ufffc') && !conflictAround(was) && $to.parentOffset === $to.parent.content.size ? tr.insertText(last) : tr;
    },
  });
}

/** The cursor between two blocks: the editor's gap cursor, by its name (its library is the editor's: tables.ts); null where it cannot be there. */
function gapAt(doc: PMNode, pos: number): Selection | null {
  try {
    return Selection.fromJSON(doc, { type: 'gapcursor', pos });
  } catch {
    return null;
  }
}

/**
 * Where a cursor in a conflict but in none of its versions goes instead (1160): just after the conflict, in the text that
 * is next, or, where none is (a document that ends in the conflict), beside it, where typing starts a paragraph; `back`,
 * the end of the last version. Null for any other place.
 */
function outOfOriginal(doc: PMNode, $at: ResolvedPos, back: (after: number) => boolean): Selection | null {
  const depth = conflictAround($at);
  if (!depth) return null;
  const within = $at.depth > depth ? $at.node(depth + 1) : null;
  if (within && !(within.type.name === DIV && isOriginalAttrs(String(within.attrs.attrs)))) return null;
  const after = $at.after(depth);
  if (back(after)) {
    let end: number | null = null;
    $at.node(depth).forEach((child, offset) => {
      if (isVersionAttrs(String(child.attrs.attrs))) end = $at.start(depth) + offset + child.nodeSize;
    });
    const last = end === null ? null : Selection.findFrom(doc.resolve(end), -1, true);
    if (last) return last;
  }
  const $after = doc.resolve(after);
  return $after.nodeAfter?.isTextblock ? TextSelection.create(doc, after + 1) : gapAt(doc, after) ?? Selection.findFrom($after, 1, true);
}

/**
 * In a conflict, only its versions are typed in (1160): a cursor put in what both started from, or between the versions,
 * goes on to just after the conflict, and back into the last version as the keys bring it there from after the
 * conflict. What was typed there went as a version was chosen. Its text can be selected, to copy: a cursor a press puts
 * there goes on as the press ends, which may be dragging over it.
 */
export function cursorOutOfOriginal(): Plugin {
  let pressed = false;
  return new Plugin({
    view: (view) => {
      const ended = () => {
        if (!pressed) return;
        pressed = false;
        if (view.state.selection.empty && conflictAround(view.state.selection.$head)) view.dispatch(view.state.tr.setMeta('pointer', true));
      };
      const page = view.dom.ownerDocument;
      for (const e of ['mouseup', 'dragend']) page.addEventListener(e, ended);
      return { destroy: () => ['mouseup', 'dragend'].forEach((e) => page.removeEventListener(e, ended)) };
    },
    props: {
      handleDOMEvents: { mousedown: () => void (pressed = true) },
      // Typed before the editor was told of the cursor's place (at once after a key that moved it), or over text selected.
      handleTextInput: (view, from, _to, text) => {
        const { state } = view;
        const to = outOfOriginal(state.doc, state.doc.resolve(from), (after) => state.selection.head >= after);
        if (!to) return false;
        const tr = state.tr;
        if (to instanceof TextSelection) tr.insertText(text, to.head);
        else {
          const block = to.$head.parent.contentMatchAt(to.$head.index()).defaultType?.create(null, state.schema.text(text));
          if (!block) return true;
          tr.insert(to.head, block);
        }
        view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(to.head + text.length + (to instanceof TextSelection ? 0 : 1)))).scrollIntoView());
        return true;
      },
    },
    appendTransaction: (trs, old, state) => {
      if (!state.selection.empty || pressed) return null;
      const byKeys = !trs.some((t) => t.docChanged || t.getMeta('pointer'));
      const to = outOfOriginal(state.doc, state.selection.$head, (after) => byKeys && old.selection.head >= after);
      return to ? state.tr.setSelection(to) : null;
    },
  });
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

function button(label: string, title: string, testid: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', 'format-pandoc-conflict-button', label);
  b.type = 'button';
  b.title = title;
  b.dataset.testid = testid;
  // Keep the editor's selection: act on click, not on the mousedown that would move it.
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.addEventListener('click', (e) => {
    e.preventDefault();
    onClick();
  });
  return b;
}

/** Replace the conflict block at `pos` with some of its versions' content, in order. */
function resolve(view: EditorView, pos: number, keep: number[]): void {
  const node = view.state.doc.nodeAt(pos);
  if (!node || node.type.name !== DIV || !isConflictAttrs(String(node.attrs.attrs))) return;
  const parts: Fragment[] = [];
  node.forEach((child, _offset, i) => {
    if (keep.includes(i)) parts.push(child.type.name === DIV && isVersionAttrs(String(child.attrs.attrs)) ? child.content : Fragment.from(child));
  });
  let content = parts[0]!;
  for (const p of parts.slice(1)) content = content.append(p);
  view.dispatch(view.state.tr.replaceWith(pos, pos + node.nodeSize, content).scrollIntoView());
  view.focus();
}

class ConflictView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private readonly title: HTMLElement;

  constructor(node: PMNode, view: EditorView, getPos: () => number | undefined, readOnly: boolean) {
    this.dom = el('div', 'format-pandoc-conflict');
    this.dom.dataset.testid = 'conflict';
    const bar = el('div', 'format-pandoc-conflict-bar');
    bar.contentEditable = 'false';
    this.title = el('span', 'format-pandoc-conflict-title');
    this.say(node);
    bar.append(this.title);
    if (!readOnly) {
      bar.append(button('Keep both', 'Keep both versions, one after the other', 'conflict-keep-both', () => {
        const pos = getPos();
        const node = pos === undefined ? null : view.state.doc.nodeAt(pos);
        if (pos === undefined || !node) return;
        // Every child but what both started from.
        const keep: number[] = [];
        node.forEach((child, _offset, i) => {
          if (!(child.type.name === DIV && isOriginalAttrs(String(child.attrs.attrs)))) keep.push(i);
        });
        resolve(view, pos, keep);
      }));
    }
    this.contentDOM = el('div', 'format-pandoc-conflict-versions');
    this.dom.append(bar, this.contentDOM);
  }

  /** How many versions there are to choose from: two, or more where more people changed it (1127). */
  private say(node: PMNode): void {
    let n = 0;
    node.forEach((child) => void (n += isVersionAttrs(String(child.attrs.attrs)) ? 1 : 0));
    const text = n > 2 ? `${n} versions of this passage` : 'Two versions of this passage';
    if (this.title.textContent !== text) this.title.textContent = text;
  }

  update(node: PMNode): boolean {
    if (node.type.name !== DIV || !isConflictAttrs(String(node.attrs.attrs))) return false;
    this.say(node);
    return true;
  }

  stopEvent(e: Event): boolean {
    return (e.target as HTMLElement).closest?.('.conflict-bar') !== null;
  }

  ignoreMutation(m: MutationRecord | { type: 'selection'; target: Node }): boolean {
    return !this.contentDOM.contains(m.target);
  }
}

class VersionView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private readonly label: HTMLElement;

  private shown = '';

  constructor(node: PMNode, view: EditorView, getPos: () => number | undefined, readOnly: boolean, private readonly ctx?: EditorContext) {
    this.dom = el('div', 'format-pandoc-conflict-version');
    this.dom.dataset.testid = 'conflict-version';
    const bar = el('div', 'format-pandoc-conflict-version-bar');
    bar.contentEditable = 'false';
    this.label = el('span', 'format-pandoc-conflict-by');
    this.label.dataset.testid = 'conflict-by';
    this.labelFor(String(node.attrs.attrs));
    bar.append(this.label);
    if (!readOnly) {
      bar.append(button('Keep this', 'Keep this version, and drop the other', 'conflict-keep', () => {
        const pos = getPos();
        if (pos === undefined) return;
        const $pos = view.state.doc.resolve(pos);
        resolve(view, $pos.before(), [$pos.index()]);
      }));
    }
    this.contentDOM = el('div', 'format-pandoc-conflict-version-body');
    this.dom.append(bar, this.contentDOM);
  }

  update(node: PMNode): boolean {
    if (node.type.name !== DIV || !isVersionAttrs(String(node.attrs.attrs))) return false;
    this.labelFor(String(node.attrs.attrs));
    return true;
  }

  /** Who and when: the date its commit was made once the host says, the commit until then. */
  private labelFor(attrs: string): void {
    if (attrs === this.shown) return;
    this.shown = attrs;
    const { by, commit } = versionOf(attrs);
    this.label.textContent = versionLabel(attrs);
    this.label.title = commit ? `Commit ${commit}` : '';
    if (!commit || !this.ctx?.files) return;
    void this.ctx.files.commit(commit).then((info) => {
      if (info && this.shown === attrs) this.label.textContent = versionDateLabel(by, info.date);
    }, () => undefined);
  }

  stopEvent(e: Event): boolean {
    return (e.target as HTMLElement).closest?.('.conflict-version-bar') !== null;
  }

  ignoreMutation(m: MutationRecord | { type: 'selection'; target: Node }): boolean {
    return !this.contentDOM.contains(m.target);
  }
}

/** What both versions started from: dimmed, below them, and chosen like them. */
class OriginalView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;

  constructor(node: PMNode, view: EditorView, getPos: () => number | undefined, readOnly: boolean) {
    this.dom = el('div', 'format-pandoc-conflict-version format-pandoc-conflict-original');
    this.dom.dataset.testid = 'conflict-original';
    const bar = el('div', 'format-pandoc-conflict-version-bar');
    bar.contentEditable = 'false';
    bar.append(el('span', 'format-pandoc-conflict-by', 'Before both changes'));
    if (!readOnly) {
      bar.append(button('Keep this', 'Keep the passage as it was, and drop both changes', 'conflict-keep', () => {
        const pos = getPos();
        if (pos === undefined) return;
        const $pos = view.state.doc.resolve(pos);
        resolve(view, $pos.before(), [$pos.index()]);
      }));
    }
    this.contentDOM = el('div', 'format-pandoc-conflict-version-body');
    this.dom.append(bar, this.contentDOM);
    void node;
  }

  update(node: PMNode): boolean {
    return node.type.name === DIV && isOriginalAttrs(String(node.attrs.attrs));
  }

  stopEvent(e: Event): boolean {
    return (e.target as HTMLElement).closest?.('.conflict-version-bar') !== null;
  }

  ignoreMutation(m: MutationRecord | { type: 'selection'; target: Node }): boolean {
    return !this.contentDOM.contains(m.target);
  }
}

class PlainDivView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  constructor(node: PMNode) {
    this.dom = this.contentDOM = el('div', 'format-pandoc-div');
    this.show(String(node.attrs.attrs));
  }
  /** Its attributes, and its classes to be drawn by (0439: `::: text-center`, `::: red-background`). */
  private show(attrs: string): void {
    this.dom.dataset.attrs = attrs;
    const classes = classesOf(attrs);
    if (classes) this.dom.dataset.classes = classes;
    else delete this.dom.dataset.classes;
  }
  update(node: PMNode): boolean {
    const attrs = String(node.attrs.attrs);
    if (node.type.name !== DIV || isConflictAttrs(attrs) || isVersionAttrs(attrs) || isOriginalAttrs(attrs) || hasClass(attrs, 'columns') || hasClass(attrs, 'column') || hasBlockView(attrs) || isListed(attrs)) return false;
    this.show(attrs);
    return true;
  }
}

/** Fenced divs: conflict blocks and their versions drawn as such, callouts and theorems as theirs (0498); any other div as before. */
export function conflictViews(readOnly: boolean, ctx?: EditorContext): Record<string, NodeViewConstructor> {
  return {
    [DIV]: (node, view, getPos) => {
      const attrs = String(node.attrs.attrs);
      if (isConflictAttrs(attrs)) return new ConflictView(node, view, getPos, readOnly);
      if (isVersionAttrs(attrs) || isOriginalAttrs(attrs)) {
        const pos = getPos();
        const parent = pos === undefined ? null : view.state.doc.resolve(pos).parent;
        if (parent?.type.name === DIV && isConflictAttrs(String(parent.attrs.attrs))) {
          return isVersionAttrs(attrs) ? new VersionView(node, view, getPos, readOnly, ctx) : new OriginalView(node, view, getPos, readOnly);
        }
      }
      // Callouts and theorems (0498): a line saying what each is over its text.
      if (hasBlockView(attrs)) return new BlockDivView(node, view, getPos, ctx, readOnly);
      // References, contents and lists where they are written (0499): their title, then what the document makes.
      if (isListed(attrs)) return new MadeView(node, view, getPos, ctx);
      return new PlainDivView(node);
    },
  };
}
