// The editor's node views for the looks a format's editor module gives its nodes (format-kit's `NodeLook`, 0428 §1:
// 0002's hints, moved from the type to the editor module): code blocks and chips. Which blocks run, and with what, is
// the type's `semantics.code` (0428 §3).
import type { NodeLook } from '@kuraa-writer/format-kit/prosemirror';
import type { Node as PMNode } from 'prosemirror-model';
import { Selection, TextSelection } from 'prosemirror-state';
import { Compartment } from '@codemirror/state';
import type { EditorView as PMView, NodeView, NodeViewConstructor } from 'prosemirror-view';
import { EditorView as CMView, keymap as cmKeymap, drawSelection, lineNumbers, type ViewUpdate, type KeyBinding } from '@codemirror/view';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting } from '@codemirror/language';
import { highlighter, languagePending, languageSupport, loadLanguage } from './languages.js';
import { CODE_RUN_KEYS, type BlockClaim, type BlocksService, type CodeChunkDrawer, type CodeChunkFound, type CodeChunkRun, type CodeChunkView, type DocumentRunner } from '@kuraa-writer/feature-kit/client';
import { chunkOf, type CodeReader } from './chunks.js';
import { defaultBlock } from './blocks.js';
import { S } from './strings.js';

/** What node views can use besides the document: its runner, when its type runs code; the blocks block renderers draw. */
export interface NodeViewContext {
  /** The document's runner (`kuraa.code` 1.1), the room's. */
  runner?: DocumentRunner | null;
  /** What its type says of a block of code (0428 §3: `semantics.code`): which run, with what engine. None: none runs. */
  code?: CodeReader;
  /** Block renderers (`kuraa.blocks`): none, and a block is shown as its code. */
  blocks?: BlocksService | null;
  /** A block's drawing for renders is kept at the host (0196, step 12): where the document has a file there. */
  keepDrawings?: boolean;
  /** A question for the person (an atom's source changed), as the window asks it: none, and nothing is asked. */
  ask?: (message: string, value?: string, ok?: string) => Promise<string | null>;
}

/** A checked drawing as elements of the page: parsed as SVG (as it was checked), not as HTML. */
function drawingElement(svg: string): Element | null {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
  return document.importNode(root, true);
}

/** How long typing pauses before a block is drawn again, and before what is drawn is sent to be kept. */
const DRAW_AFTER_MS = 400;
const KEEP_AFTER_MS = 2500;

/**
 * The code blocks of each open view. Whether a view may be edited can change with nothing in the
 * document changing (the workspace's rules, or who may change the file only now known), and
 * ProseMirror then asks nothing of its node views: the editor says so (editableChanged).
 */
const codeViews = new WeakMap<PMView, Set<CodeView>>();
/** A view became read-only, or editable again: its code blocks follow (0136). */
export function editableChanged(view: PMView): void {
  for (const c of codeViews.get(view) ?? []) c.syncEditable();
}

/**
 * A text block edited in CodeMirror, kept in sync with ProseMirror (and so with
 * the room). A runnable block (a knitr chunk) also has room for run controls in
 * its header and its latest output below, which a component draws (0322); outputs
 * are not part of the document.
 */
class CodeView implements NodeView {
  dom: HTMLElement;
  private cm: CMView;
  private updating = false;
  /** Whether the code can be typed in: as the document can (0136: it was as the document could when the block was first shown). */
  private editable = new Compartment();
  /** Its language, put in once it has loaded (languages load as first wanted: 0336). */
  private languageSlot = new Compartment();
  private gone = false;
  private isEditable: boolean;
  private label: HTMLElement | null = null;
  private input: HTMLInputElement | null = null;
  private runner: DocumentRunner | null = null;
  private actions: HTMLElement | null = null;
  private output: HTMLElement | null = null;
  /** Delete, at the header's right: shown only where the document can be changed. */
  private deleteBtn: HTMLButtonElement;
  private unsubscribe: (() => void) | null = null;
  /** What draws its run controls and output (0322), how to stop that, and who is told as it changes. */
  private drawnBy: CodeChunkDrawer | null = null;
  private stopDrawn: (() => void) | null = null;
  private stopDrawers: (() => void) | null = null;
  private readonly changed = new Set<() => void>();
  /** Why the latest run, clear or interrupt asked for here could not be done. */
  private error: string | null = null;
  /** Its drawing, where a block renderer claims its language (0196, step 12). */
  private drawing: HTMLElement | null = null;
  private drawTimer: ReturnType<typeof setTimeout> | null = null;
  private keepTimer: ReturnType<typeof setTimeout> | null = null;
  /** Which drawing is wanted: one that comes back after a later one was asked for is not shown. */
  private drawTicket = 0;
  private stopDrawing: (() => void)[] = [];
  private blocks: BlocksService | null = null;
  private keepDrawings = false;
  /** What its type says of the block: whether it runs, and with what engine (0428 §3). */
  private readonly code: CodeReader | undefined;

  constructor(private node: PMNode, private view: PMView, private getPos: () => number | undefined, private hint: Extract<NodeLook, { kind: 'code' }>, ctx: NodeViewContext = {}) {
    this.dom = document.createElement('div');
    this.dom.className = `editor-code-node editor-code-node-${node.type.name}`;
    this.isEditable = view.editable;
    const header = document.createElement('div');
    header.className = 'editor-code-node-header';
    const h = hint.header;
    const editableAttr = h?.attr || hint.languageAttr;
    if (editableAttr) {
      if (h?.prefix) header.append(Object.assign(document.createElement('span'), { className: 'editor-code-node-affix', textContent: h.prefix }));
      this.input = document.createElement('input');
      this.input.className = 'editor-code-node-attr';
      this.input.spellcheck = false;
      this.input.value = String(node.attrs[editableAttr] ?? '');
      this.input.placeholder = hint.languageAttr ? S.code.language : '';
      this.input.readOnly = !this.isEditable;
      this.input.addEventListener('change', () => this.setAttr(editableAttr, this.input!.value));
      header.append(this.input);
      if (h?.suffix) header.append(Object.assign(document.createElement('span'), { className: 'editor-code-node-affix', textContent: h.suffix }));
    } else if (h?.prefix) {
      this.label = Object.assign(document.createElement('span'), { className: 'editor-code-node-label', textContent: h.prefix });
      header.append(this.label);
    }
    // At the header's right: a chunk's run controls (a component's to draw), then Copy and Delete, which every block has.
    const tools = document.createElement('span');
    tools.className = 'editor-code-node-tools';
    this.code = ctx.code;
    if (this.code?.(node)?.run && ctx.runner) {
      this.runner = ctx.runner;
      this.actions = document.createElement('span');
      tools.append(this.actions);
    }
    this.deleteBtn = this.deleteButton();
    tools.append(this.copyButton(), this.deleteBtn);
    header.append(tools);
    this.dom.append(header);

    const languageName = hint.language ?? (hint.languageAttr ? String(node.attrs[hint.languageAttr] ?? '') : undefined);
    const language = languageSupport(languageName);
    this.cm = new CMView({
      doc: node.textContent,
      extensions: [
        cmKeymap.of([...this.cmKeymap(), indentWithTab, ...defaultKeymap]),
        drawSelection(),
        lineNumbers(),
        syntaxHighlighting(highlighter),
        this.languageSlot.of(language ?? []),
        hint.wrap === false ? [] : CMView.lineWrapping,
        this.editable.of(CMView.editable.of(this.isEditable)),
        CMView.updateListener.of((u) => this.forward(u)),
      ],
    });
    this.dom.append(this.cm.dom);
    if (!language && languagePending(languageName)) {
      void loadLanguage(languageName).then((l) => {
        if (l && !this.gone) this.cm.dispatch({ effects: this.languageSlot.reconfigure(l) });
      });
    }
    if (hint.languageAttr && ctx.blocks) this.startDrawing(ctx.blocks, !!ctx.keepDrawings);
    let mine = codeViews.get(view);
    if (!mine) codeViews.set(view, (mine = new Set()));
    mine.add(this);
    if (this.runner) {
      this.output = document.createElement('div');
      this.output.className = 'editor-chunk-output';
      this.output.contentEditable = 'false';
      this.dom.append(this.output);
      this.unsubscribe = this.runner.onChange(() => this.tell());
      this.stopDrawers = this.runner.onDrawer(() => this.drawRun());
      this.drawRun();
    }
  }

  // --- Drawn (0196, step 12) ------------------------------------------------

  /**
   * A block whose language a block renderer claims is shown as its drawing, its code hidden until the block is
   * clicked or moved into (and while what it says cannot be drawn); drawn again as it is typed, after a pause, and as
   * the theme or the system's scheme changes. Nothing of the drawing is in the document.
   */
  private startDrawing(blocks: BlocksService, keep: boolean): void {
    this.blocks = blocks;
    this.keepDrawings = keep;
    this.drawing = document.createElement('div');
    this.drawing.className = 'editor-code-drawing';
    this.drawing.contentEditable = 'false';
    this.drawing.hidden = true;
    this.drawing.title = S.code.drawingTitle;
    // A click on the drawing shows the code, to change it.
    this.drawing.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.dom.classList.add('editor-editing');
      this.cm.focus();
    });
    this.dom.append(this.drawing);
    this.dom.addEventListener('focusin', () => this.dom.classList.add('editor-editing'));
    this.dom.addEventListener('focusout', (e) => {
      if (!this.dom.contains(e.relatedTarget as Node | null)) this.dom.classList.remove('editor-editing');
    });
    this.stopDrawing.push(blocks.onChange(() => this.draw()));
    this.draw();
  }

  /** The renderer that draws this block, and its language, if one does. */
  private claimed(): BlockClaim | null {
    const attr = this.hint.languageAttr;
    if (!attr || !this.blocks) return null;
    return this.blocks.claims(String(this.node.attrs[attr] ?? ''), (language) => !!this.runner?.canRun(language));
  }

  private drawSoon(): void {
    if (!this.drawing) return;
    if (this.drawTimer) clearTimeout(this.drawTimer);
    this.drawTimer = setTimeout(() => this.draw(), DRAW_AFTER_MS);
  }

  private draw(): void {
    const box = this.drawing;
    if (!box) return;
    if (this.drawTimer) clearTimeout(this.drawTimer);
    this.drawTimer = null;
    const ticket = ++this.drawTicket;
    const claim = this.claimed();
    if (!claim) {
      this.dom.classList.remove('editor-drawn', 'editor-draw-failed');
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    this.dom.classList.add('editor-drawn');
    box.hidden = false;
    const text = this.node.textContent;
    void this.blocks!.draw(claim, text, this.dom.clientWidth || 680).then((d) => {
      if (ticket !== this.drawTicket || !this.drawing) return;
      const el = 'svg' in d ? drawingElement(d.svg) : null;
      if (el) {
        box.replaceChildren(el);
        this.dom.classList.remove('editor-draw-failed');
        this.keepSoon(claim, text);
      } else {
        box.replaceChildren(Object.assign(document.createElement('pre'), { className: 'editor-drawing-error', textContent: 'error' in d ? d.error : S.code.drawingUnreadable }));
        this.dom.classList.add('editor-draw-failed');
      }
    });
  }

  /** What is drawn, once typing has paused, drawn for renders and sent to be kept. */
  private keepSoon(claim: BlockClaim, text: string): void {
    const blocks = this.blocks;
    if (!blocks || !this.keepDrawings) return;
    if (this.keepTimer) clearTimeout(this.keepTimer);
    this.keepTimer = setTimeout(() => blocks.keep(claim, text), KEEP_AFTER_MS);
  }

  // --- Running -------------------------------------------------------------

  private chunk(): CodeChunkFound | null {
    const pos = this.getPos();
    const run = this.code?.(this.node)?.run;
    if (pos === undefined || !run) return null;
    return chunkOf(this.node, run, pos, this.runner?.indexAt(pos) ?? 0);
  }

  /** Whether this block can run here: asked on every change to the runs, so it reads only the header, not the code. */
  private runnable(): boolean {
    const run = this.code?.(this.node)?.run;
    return !!run && this.getPos() !== undefined && !!this.runner?.canRun(run.engine);
  }

  /**
   * Its run controls and output, drawn by the component that draws chunks (0322), drawn anew when that is another.
   * Where none draws them, the block has neither, and its run keys do nothing.
   */
  private drawRun(): void {
    if (!this.actions || !this.output) return;
    this.stopDrawn?.();
    this.stopDrawn = null;
    this.changed.clear();
    this.actions.replaceChildren();
    this.output.replaceChildren();
    // Its own class alone again: what the component that draws it added (its own, and how the run stands) taken away.
    this.output.className = 'editor-chunk-output';
    this.output.hidden = true;
    this.drawnBy = this.runner?.drawer() ?? null;
    if (!this.drawnBy) return;
    try {
      this.stopDrawn = this.drawnBy(this.chunkView());
    } catch (e) {
      console.error('[kuraa] a component could not draw a code chunk', e);
    }
  }

  /** The block as the component drawing it is given it. */
  private chunkView(): CodeChunkView {
    const runner = this.runner!;
    const at = (fn: (pos: number) => Promise<unknown>) => {
      const pos = this.getPos();
      if (pos !== undefined) this.attempt(fn(pos));
    };
    return {
      actions: this.actions!,
      output: this.output!,
      state: () => this.runState(),
      onChange: (fn) => {
        this.changed.add(fn);
        return () => void this.changed.delete(fn);
      },
      run: () => void this.runChunk(),
      runFirst: (chunks) => at((pos) => runner.runFirst(pos, chunks)),
      interrupt: () => this.attempt(runner.interrupt()),
      clear: () => at((pos) => runner.clear(pos)),
    };
  }

  /** How it stands, for the component drawing it: null where it cannot run here. */
  private runState(): CodeChunkRun | null {
    const runner = this.runner;
    const pos = this.getPos();
    if (!runner || pos === undefined || !this.runnable()) return null;
    // A chunk just made is not among the runner's until its chunks are next set: read here till then.
    const stands = runner.stands(pos, () => this.chunk());
    return stands ? { ...stands, error: this.error } : null;
  }

  private tell(): void {
    for (const fn of [...this.changed]) fn();
  }

  /** A run, clear or interrupt asked for here: what stops it is said in its state until the next. */
  private attempt(p: Promise<unknown>): void {
    if (this.error) {
      this.error = null;
      this.tell();
    }
    p.catch((e: Error) => {
      this.error = e.message;
      this.tell();
    });
  }

  private runChunk(): boolean {
    const c = this.chunk();
    if (!c || !this.drawnBy || !this.runner?.canRun(c.engine) || this.runner.unavailable()) return false;
    this.attempt(this.runner.run(c));
    return true;
  }

  /** ⌘↩: run the selection, or the current line and move to the next one. */
  private runLine(): boolean {
    const c = this.chunk();
    if (!c || !this.drawnBy || !this.runner?.canRun(c.engine) || this.runner.unavailable()) return false;
    const { state } = this.cm;
    const { main } = state.selection;
    if (!main.empty) {
      this.attempt(this.runner.run(c, state.sliceDoc(main.from, main.to)));
      return true;
    }
    const line = state.doc.lineAt(main.head);
    if (line.text.trim()) this.attempt(this.runner.run(c, line.text));
    if (line.number < state.doc.lines) this.cm.dispatch({ selection: { anchor: state.doc.line(line.number + 1).from }, scrollIntoView: true });
    return true;
  }

  private button(label: string, title: string, onClick: () => void, className = ''): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `editor-chunk-button ${className}`;
    b.textContent = label;
    b.title = title;
    // Focus stays where it is: a drawn block's header, shown while its code has focus, is not hidden under the press
    // (WebKit gives a pressed button no focus, so the code would lose it to nothing).
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', (e) => {
      e.preventDefault();
      onClick();
    });
    return b;
  }

  /** Copy: the block's code, all of it, onto the clipboard; where there is no clipboard, the code selected, to copy by hand. */
  private copyButton(): HTMLButtonElement {
    let reset: ReturnType<typeof setTimeout> | null = null;
    const b = this.button(S.common.copy, S.code.copyTitle, () => {
      const text = this.cm.state.doc.toString();
      navigator.clipboard.writeText(text).then(
        () => {
          b.textContent = S.common.copied;
          if (reset) clearTimeout(reset);
          reset = setTimeout(() => (b.textContent = S.common.copy), 1500);
        },
        () => {
          this.cm.focus();
          this.cm.dispatch({ selection: { anchor: 0, head: text.length } });
        },
      );
    }, 'copy');
    b.dataset.testid = 'code-copy';
    return b;
  }

  /** Delete: the whole block, code and header, gone from the document (⌘Z brings it back). */
  private deleteButton(): HTMLButtonElement {
    const b = this.button(S.common.delete, S.code.deleteTitle, () => this.remove(false), 'editor-chunk-delete');
    b.dataset.testid = 'code-delete';
    b.hidden = !this.isEditable;
    return b;
  }

  /**
   * The block taken out of the document; the cursor where it was. Where it was its parent's only block, or `typeHere`
   * (Backspace in an empty block), an empty paragraph takes its place, to type in.
   */
  private remove(typeHere: boolean): boolean {
    const pos = this.getPos();
    if (pos === undefined || !this.view.editable) return false;
    const { state } = this.view;
    const $pos = state.doc.resolve(pos);
    const block = defaultBlock(state.schema);
    const tr = state.tr;
    if (block && (typeHere || $pos.parent.childCount === 1)) {
      tr.replaceWith(pos, pos + this.node.nodeSize, block.create());
      tr.setSelection(TextSelection.create(tr.doc, pos + 1));
    } else {
      tr.delete(pos, pos + this.node.nodeSize);
      tr.setSelection(Selection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size)), -1));
    }
    this.view.dispatch(tr.scrollIntoView());
    this.view.focus();
    return true;
  }

  /** The code and its header are to be typed in only where the document is (0136). */
  syncEditable(): void {
    const now = this.view.editable;
    if (now === this.isEditable) return;
    this.isEditable = now;
    this.deleteBtn.hidden = !now;
    if (this.input) this.input.readOnly = !now;
    this.cm.dispatch({ effects: this.editable.reconfigure(CMView.editable.of(now)) });
  }

  private setAttr(name: string, value: string) {
    const pos = this.getPos();
    if (pos === undefined) return;
    if (!this.view.editable) {
      // Not this person's to change: the header reads as the document has it.
      if (this.input) this.input.value = String(this.node.attrs[name] ?? '');
      return;
    }
    this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, [name]: value }));
  }

  private forward(update: ViewUpdate) {
    if (this.updating || !this.cm.hasFocus) return;
    const pos = this.getPos();
    if (pos === undefined) return;
    let offset = pos + 1;
    const { main } = update.state.selection;
    const selFrom = offset + main.from;
    const selTo = offset + main.to;
    const pmSel = this.view.state.selection;
    if (update.docChanged || pmSel.from !== selFrom || pmSel.to !== selTo) {
      const tr = this.view.state.tr;
      update.changes.iterChanges((fromA, toA, fromB, toB, text) => {
        if (text.length) tr.replaceWith(offset + fromA, offset + toA, this.view.state.schema.text(text.toString()));
        else tr.delete(offset + fromA, offset + toA);
        offset += toB - fromB - (toA - fromA);
      });
      tr.setSelection(TextSelection.create(tr.doc, selFrom, selTo));
      this.view.dispatch(tr);
    }
  }

  private cmKeymap(): KeyBinding[] {
    return [
      { key: 'ArrowUp', run: () => this.escape('line', -1) },
      { key: 'ArrowLeft', run: () => this.escape('char', -1) },
      { key: 'ArrowDown', run: () => this.escape('line', 1) },
      { key: 'ArrowRight', run: () => this.escape('char', 1) },
      // In a runnable chunk ⌘↩ runs the line (as in RStudio); elsewhere it leaves the block.
      { key: CODE_RUN_KEYS.line, run: () => (this.drawnBy && this.runnable() ? this.runLine() : this.exitBelow()) },
      { key: CODE_RUN_KEYS.chunk, run: () => this.runChunk() },
      // Backspace in a block with nothing in it takes the block away, as in a word processor's empty list item.
      { key: 'Backspace', run: () => this.cm.state.doc.length === 0 && this.remove(true) },
      {
        // The markdown cue: a closing fence on the last line, then Enter, ends the block.
        key: 'Enter',
        run: () => {
          const { state } = this.cm;
          const { main } = state.selection;
          const line = state.doc.lineAt(main.head);
          if (!main.empty || line.number !== state.doc.lines || !/^\s*(`{3,}|~{3,})\s*$/.test(line.text)) return false;
          return this.exitBelow(line.number > 1 ? line.from - 1 : line.from, line.to);
        },
      },
    ];
  }

  /** Leave the code block for a new paragraph below it, first removing [from, to) of its text. */
  private exitBelow(from?: number, to?: number): boolean {
    const pos = this.getPos();
    if (pos === undefined || !this.view.editable) return false;
    const { state } = this.view;
    const tr = state.tr;
    if (from !== undefined && to !== undefined && to > from) tr.delete(pos + 1 + from, pos + 1 + to);
    const after = tr.mapping.map(pos + this.node.nodeSize);
    const block = defaultBlock(state.schema);
    if (!block) return false;
    tr.insert(after, block.create());
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    this.view.dispatch(tr.scrollIntoView());
    this.view.focus();
    return true;
  }

  private escape(unit: 'line' | 'char', dir: 1 | -1): boolean {
    const { state } = this.cm;
    const { main } = state.selection;
    if (!main.empty) return false;
    if (unit === 'line') {
      const line = state.doc.lineAt(main.head);
      if (dir < 0 ? line.from > 0 : line.to < state.doc.length) return false;
    } else if (dir < 0 ? main.from > 0 : main.to < state.doc.length) return false;
    const pos = this.getPos();
    if (pos === undefined) return false;
    const target = pos + (dir < 0 ? 0 : this.node.nodeSize);
    const $target = this.view.state.doc.resolve(target);
    const found = Selection.findFrom($target, dir, true);
    // Nothing to move to (the block starts or ends the document): make a paragraph to type in.
    if (!found) return dir > 0 ? this.exitBelow() : this.exitAbove();
    this.view.dispatch(this.view.state.tr.setSelection(found).scrollIntoView());
    this.view.focus();
    return true;
  }

  private exitAbove(): boolean {
    const pos = this.getPos();
    const block = defaultBlock(this.view.state.schema);
    if (pos === undefined || !block || !this.view.editable) return false;
    const tr = this.view.state.tr.insert(pos, block.create());
    tr.setSelection(TextSelection.create(tr.doc, pos + 1));
    this.view.dispatch(tr.scrollIntoView());
    this.view.focus();
    return true;
  }

  setSelection(anchor: number, head: number) {
    this.cm.focus();
    this.updating = true;
    this.cm.dispatch({ selection: { anchor, head } });
    this.updating = false;
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    const prev = this.node;
    this.node = node;
    this.syncEditable();
    const attr = this.hint.header?.attr || this.hint.languageAttr;
    if (this.input && attr && document.activeElement !== this.input) this.input.value = String(node.attrs[attr] ?? '');
    if (this.drawing && (prev.textContent !== node.textContent || (attr && prev.attrs[attr] !== node.attrs[attr]))) this.drawSoon();
    if (this.updating) return true;
    const next = node.textContent;
    const cur = this.cm.state.doc.toString();
    if (next !== cur) {
      let start = 0;
      let curEnd = cur.length;
      let nextEnd = next.length;
      while (start < curEnd && cur.charCodeAt(start) === next.charCodeAt(start)) start++;
      while (curEnd > start && nextEnd > start && cur.charCodeAt(curEnd - 1) === next.charCodeAt(nextEnd - 1)) { curEnd--; nextEnd--; }
      this.updating = true;
      this.cm.dispatch({ changes: { from: start, to: curEnd, insert: next.slice(start, nextEnd) } });
      this.updating = false;
    }
    return true;
  }

  selectNode() { this.cm.focus(); }
  stopEvent(e: Event) { return this.dom.contains(e.target as Node) && !(e.type === 'mousedown' && e.target === this.dom); }
  ignoreMutation() { return true; }
  destroy() {
    this.gone = true;
    this.unsubscribe?.();
    this.stopDrawers?.();
    this.stopDrawn?.();
    this.changed.clear();
    if (this.drawTimer) clearTimeout(this.drawTimer);
    if (this.keepTimer) clearTimeout(this.keepTimer);
    for (const stop of this.stopDrawing) stop();
    this.drawing = null;
    codeViews.get(this.view)?.delete(this);
    this.cm.destroy();
  }
}

/** An inline atom shown as a chip (citation, inline math, raw markup); double-click to edit its source. */
class AtomView implements NodeView {
  dom: HTMLElement;
  constructor(private node: PMNode, private view: PMView, private getPos: () => number | undefined, private hint: Extract<NodeLook, { kind: 'atom' }>, ask?: NodeViewContext['ask']) {
    this.dom = document.createElement('span');
    this.dom.className = `editor-atom ${hint.className ?? ''}`;
    this.render();
    this.dom.title = S.code.doubleClick;
    this.dom.addEventListener('dblclick', (e) => {
      e.preventDefault();
      if (!this.view.editable || !ask) return;
      void ask(S.code.editAtom(this.node.type.name.replace(/_/g, ' ')), String(this.node.attrs[this.hint.attr] ?? ''), S.common.save).then((value) => {
        const pos = this.getPos();
        if (value === null || pos === undefined || this.view.isDestroyed) return;
        this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, [this.hint.attr]: value }));
      });
    });
  }
  private render() {
    this.dom.textContent = `${this.hint.prefix ?? ''}${String(this.node.attrs[this.hint.attr] ?? '')}${this.hint.suffix ?? ''}`;
  }
  update(node: PMNode) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render();
    return true;
  }
  ignoreMutation() { return true; }
}

export function buildNodeViews(hints: Record<string, NodeLook>, ctx: NodeViewContext = {}): Record<string, NodeViewConstructor> {
  const out: Record<string, NodeViewConstructor> = {};
  for (const [name, hint] of Object.entries(hints)) {
    out[name] = (node, view, getPos) =>
      hint.kind === 'code' ? new CodeView(node, view, getPos, hint, ctx) : new AtomView(node, view, getPos, hint, ctx.ask);
  }
  return out;
}

