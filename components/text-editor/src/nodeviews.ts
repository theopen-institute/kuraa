// The editor's node views for the looks a format's editor module gives its nodes (format-kit's `NodeLook`, 0428 §1:
// 0002's hints, moved from the type to the editor module): code blocks and chips. Which blocks run, and with what, is
// the type's `semantics.code` (0428 §3).
import type { NodeLook } from '@kuraa-writer/prosemirror-kit';
import type { Attrs, Node as PMNode, NodeType, ResolvedPos, Schema } from 'prosemirror-model';
import { NodeSelection, Selection, TextSelection } from 'prosemirror-state';
import { GapCursor } from 'prosemirror-gapcursor';
import type { Compartment } from '@codemirror/state';
import type { EditorView as PMView, NodeView, NodeViewConstructor } from 'prosemirror-view';
import type { EditorView as CMView, ViewUpdate, KeyBinding } from '@codemirror/view';
import { codemirror, loadCodemirror, type CodeMirrorKit } from './codemirrorLater.js';
import { fenceWord, meantKind, withWord } from './fenceCues.js';
import { CODE_RUN_KEYS, type BlockClaim, type BlockEditor, type BlockNeed, type BlocksService } from '@kuraa-writer/page-kit';
import type { CodeChunkDrawer, CodeChunkFound, CodeChunkRun, CodeChunkView, DocumentRunner } from '@kuraa-writer/code/contract';
import { chunkOf, type CodeReader } from './chunks.js';
import { defaultBlock } from './blocks.js';
import { S } from './strings.js';
import { documentMacros, drewWith, katexLoaded, loadKatex, typesetPart, typesetTex } from './typeset.js';

/** What node views can use besides the document: its runner, when its type runs code; the blocks block renderers draw. */
export interface NodeViewContext {
  /** The document's runner (Running code's `code.runner`, 1000 M2), the room's. */
  runner?: DocumentRunner | null;
  /** What its type says of a block of code (0428 §3: `semantics.code`): which run, with what engine. None: none runs. */
  code?: CodeReader;
  /** Block renderers (`kuraa.blocks`): none, and a block is shown as its code. */
  blocks?: BlocksService | null;
  /** A block's drawing for renders is kept at the host (0196, step 12): where the document has a file there. */
  keepDrawings?: boolean;
  /** A question for the person (an atom's source changed), as the window asks it: none, and nothing is asked. */
  ask?: (message: string, value?: string, ok?: string) => Promise<string | null>;
  /** The looks of the format's nodes, all of them: where its typeset math is, for the definitions it makes (0495). */
  looks?: Record<string, NodeLook>;
  /** The TeX the format says a document defines outside its math (its editor module's `texDefinitions`, 0495). */
  texDefinitions?: (doc: PMNode) => string;
  /** The block that runs code in a language, where the format has one (its editor module's `chunkFor`, 0510). */
  chunkFor?: (language: string, schema: Schema) => { type: NodeType; attrs: Attrs } | null;
}

/** The math typeset in a view, with what its document defines (0495). Null: KaTeX not loaded yet. */
function typesetIn(view: PMView, ctx: NodeViewContext, tex: string, display: boolean, self: () => void): ReturnType<typeof typesetTex> | null {
  const k = katexLoaded();
  if (!k) return null;
  const { key, macros } = documentMacros(k, view.state.doc, ctx.looks ?? {}, ctx.texDefinitions);
  const out = typesetTex(k, tex, display, macros);
  drewWith(view, key, self);
  return out;
}

/** Typeset HTML (KaTeX's, run untrusted) as the page's elements. */
function typesetElement(html: string, tag: 'span' | 'div'): HTMLElement {
  const el = document.createElement(tag);
  el.className = 'editor-typeset';
  el.innerHTML = html;
  return el;
}

/** A checked drawing as elements of the page: parsed as SVG (as it was checked), not as HTML. */
function drawingElement(svg: string): Element | null {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
  return document.importNode(root, true);
}

/** A download's size, roughly, as people read one. */
function size(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/** How long typing pauses before a block is drawn again (math, quick to typeset, sooner), and before what is drawn is sent to be kept. */
const DRAW_AFTER_MS = 400;
const TYPESET_AFTER_MS = 120;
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
 * A block's code as plain text, until CodeMirror has come (0997): its lines numbered, in CodeMirror's face, spacing and
 * gutter (styles.css), so that the block keeps its height as CodeMirror takes its place. Each line says where it starts
 * in the code (`data-from`), for a press on it.
 */
function plainCode(text: string, wrap: boolean): HTMLElement {
  const box = document.createElement('div');
  box.className = wrap ? 'editor-code-plain' : 'editor-code-plain editor-code-plain-nowrap';
  showPlain(box, text);
  return box;
}

function showPlain(box: HTMLElement, text: string): void {
  const cells: HTMLElement[] = [];
  let from = 0;
  text.split('\n').forEach((line, i) => {
    cells.push(Object.assign(document.createElement('span'), { className: 'editor-code-plain-number', textContent: String(i + 1) }));
    const cell = Object.assign(document.createElement('span'), { className: 'editor-code-plain-line', textContent: line });
    cell.dataset.from = String(from);
    cells.push(cell);
    from += line.length + 1;
  });
  box.replaceChildren(...cells);
}

/** Where in a block's plain code a press was: the offset in its code, or null off its lines. */
function plainOffset(box: HTMLElement, e: MouseEvent): number | null {
  // caretPositionFromPoint where there is one (Firefox, Chromium), else caretRangeFromPoint (Safari before 18.4).
  const d = document as { caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null; caretRangeFromPoint?(x: number, y: number): Range | null };
  const range = d.caretPositionFromPoint ? null : d.caretRangeFromPoint?.(e.clientX, e.clientY);
  const at = d.caretPositionFromPoint?.(e.clientX, e.clientY) ?? (range ? { offsetNode: range.startContainer, offset: range.startOffset } : null);
  const line = (at?.offsetNode.nodeType === Node.TEXT_NODE ? at.offsetNode.parentElement : (at?.offsetNode as Element | undefined))?.closest?.('.editor-code-plain-line');
  if (!at || !line || !box.contains(line)) return null;
  return Number((line as HTMLElement).dataset.from) + (at.offsetNode.nodeType === Node.TEXT_NODE ? at.offset : 0);
}

/**
 * The cursor between a code block and the block beyond it (`dir` from it), where that is not somewhere to type at its
 * edge (another code block, a table, a rule): a gap cursor there, where typing or Enter starts a paragraph. Null where
 * text is next.
 */
function beside($pos: ResolvedPos, dir: 1 | -1): GapCursor | null {
  const next = dir > 0 ? $pos.nodeAfter : $pos.nodeBefore;
  if (!next || !(next.isAtom || next.type.spec.isolating || next.type.spec.createGapCursor)) return null;
  return $pos.parent.contentMatchAt($pos.index()).defaultType?.isTextblock ? new GapCursor($pos) : null;
}

/**
 * A text block edited in CodeMirror, kept in sync with ProseMirror (and so with
 * the room). A runnable block (a knitr chunk) also has room for run controls in
 * its header and its latest output below, which a component draws (0322); outputs
 * are not part of the document. Until CodeMirror has come (0997: loaded as the first
 * block is shown), its code is shown as plain text, which CodeMirror then takes the
 * place of, with the selection put in it or the press made on it meanwhile.
 */
class CodeView implements NodeView {
  dom: HTMLElement;
  /** Its editor, once CodeMirror has come; its plain code until then. */
  private cm: CMView | null = null;
  private plain: HTMLElement | null = null;
  /** Until CodeMirror has come: the selection ProseMirror put in it, or where its code was pressed (or its drawing clicked: 0). */
  private wanted: { anchor: number; head: number } | null = null;
  private pressedAt: number | null = null;
  private updating = false;
  /** Whether the code can be typed in: as the document can (0136: it was as the document could when the block was first shown). */
  private editable: Compartment | null = null;
  /** Its language, put in once it has loaded (languages load as first wanted: 0336). */
  private languageSlot: Compartment | null = null;
  private gone = false;
  private isEditable: boolean;
  private label: HTMLElement | null = null;
  private input: HTMLInputElement | null = null;
  private runner: DocumentRunner | null = null;
  private actions: HTMLElement | null = null;
  private output: HTMLElement | null = null;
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
  /** The block changed from its drawing (0475): the renderer's editor while it is open, and the text it last wrote. */
  private visual: BlockEditor | null = null;
  private visualText = '';
  private visualOpening = false;
  /** In the header of a block that can be changed from its drawing: Code, or Drawing, to change it the other way. */
  private switchBtn: HTMLButtonElement | null = null;
  /** The last claim drawn: whether its renderer edits. */
  private edits = false;
  /** What its type says of the block: whether it runs, and with what engine (0428 §3). */
  private readonly code: CodeReader | undefined;
  /** Where its look is typeset (0495): what it is drawn with, and how it stops being drawn again with the document's definitions. */
  private readonly ctx: NodeViewContext;
  /** A plain block's cue to its kind, beside its language (0510), and how to stop it being told of changes. */
  private cue: HTMLElement | null = null;
  private stopCue: (() => void)[] = [];

  constructor(private node: PMNode, private view: PMView, private getPos: () => number | undefined, private hint: Extract<NodeLook, { kind: 'code' }>, ctx: NodeViewContext = {}) {
    this.dom = document.createElement('div');
    this.dom.className = `editor-code-node editor-code-node-${node.type.name}`;
    this.isEditable = view.editable;
    this.ctx = ctx;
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
      this.input.placeholder = h?.placeholder ?? (hint.languageAttr ? S.code.language : '');
      this.input.readOnly = !this.isEditable;
      this.input.addEventListener('change', () => this.setAttr(editableAttr, this.input!.value));
      header.append(this.input);
      if (h?.suffix) header.append(Object.assign(document.createElement('span'), { className: 'editor-code-node-affix', textContent: h.suffix }));
      // A plain block's language (not a chunk's header): a cue where its kind is likely not what was meant (0510).
      if (!h?.attr && hint.languageAttr) {
        this.cue = Object.assign(document.createElement('span'), { className: 'editor-code-node-cue', hidden: true });
        this.cue.dataset.testid = 'code-cue';
        header.append(this.cue);
      }
    } else if (h?.prefix) {
      this.label = Object.assign(document.createElement('span'), { className: 'editor-code-node-label', textContent: h.prefix });
      header.append(this.label);
    }
    // A press on the header, not on what is in it to use, selects the whole block: Delete takes it away, typing replaces it.
    header.title = S.code.headerTitle;
    header.dataset.testid = 'code-header';
    header.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || (e.target as Element | null)?.closest?.('input, button, a, select, textarea, label')) return;
      if (this.actions?.contains(e.target as Node)) return;
      e.preventDefault();
      this.selectWhole();
    });
    // At the header's right: a chunk's run controls (a component's to draw), then Copy, which every block has.
    const tools = document.createElement('span');
    tools.className = 'editor-code-node-tools';
    this.code = ctx.code;
    if (this.code?.(node)?.run && ctx.runner) {
      this.runner = ctx.runner;
      this.actions = document.createElement('span');
      tools.append(this.actions);
    }
    tools.append(this.copyButton());
    header.append(tools);
    this.dom.append(header);

    const kit = codemirror();
    if (kit) this.makeEditor(kit);
    else {
      const plain = (this.plain = plainCode(node.textContent, hint.wrap !== false));
      plain.addEventListener('mousedown', (e) => {
        if (e.button === 0) this.pressedAt = plainOffset(plain, e) ?? this.node.textContent.length;
      });
      plain.addEventListener('keydown', (e) => this.typedMeanwhile(e));
      this.dom.append(plain);
      loadCodemirror().then((k) => {
        if (!this.gone) this.makeEditor(k);
      }, (e: unknown) => console.error('[kuraa] CodeMirror could not be loaded', e));
    }
    if (this.cue) {
      // Told again as what runs here, or what is drawn, changes.
      if (ctx.chunkFor && ctx.runner) this.stopCue.push(ctx.runner.onChange(() => this.showCue()));
      if (ctx.blocks) this.stopCue.push(ctx.blocks.onChange(() => this.showCue()));
      this.showCue();
    }
    if (hint.typeset) this.startDrawing(null, false);
    else if (hint.languageAttr && ctx.blocks) this.startDrawing(ctx.blocks, !!ctx.keepDrawings);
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

  /** Its editor, made as it is shown where CodeMirror has come, else once it has, in place of its plain code. */
  private makeEditor(kit: CodeMirrorKit): void {
    const { EditorView, Compartment } = kit;
    const languageName = this.hint.language ?? (this.hint.languageAttr ? String(this.node.attrs[this.hint.languageAttr] ?? '') : undefined);
    const language = kit.languageSupport(languageName);
    const editable = (this.editable = new Compartment());
    const languageSlot = (this.languageSlot = new Compartment());
    const cm = (this.cm = new EditorView({
      doc: this.node.textContent,
      extensions: [
        kit.keymap.of([...this.cmKeymap(), kit.indentWithTab, ...kit.defaultKeymap]),
        kit.drawSelection(),
        kit.lineNumbers(),
        kit.syntaxHighlighting(kit.highlighter),
        languageSlot.of(language ?? []),
        this.hint.wrap === false ? [] : EditorView.lineWrapping,
        editable.of(EditorView.editable.of(this.isEditable)),
        EditorView.updateListener.of((u) => this.forward(u)),
      ],
    }));
    if (this.plain) this.plain.replaceWith(cm.dom);
    else this.dom.querySelector(':scope > .editor-code-node-header')!.after(cm.dom);
    this.plain = null;
    if (!language && kit.languagePending(languageName)) {
      void kit.loadLanguage(languageName).then((l) => {
        if (l && !this.gone) cm.dispatch({ effects: languageSlot.reconfigure(l) });
      });
    }
    // What was asked of it meanwhile: the selection ProseMirror put in it, if it is still there; else a press on it.
    const wanted = this.wanted;
    const pressed = this.pressedAt;
    this.wanted = this.pressedAt = null;
    const pos = wanted ? this.getPos() : undefined;
    const { anchor, head, from, to } = this.view.state.selection;
    if (pos !== undefined && from > pos && to < pos + this.node.nodeSize) this.setSelection(anchor - pos - 1, head - pos - 1);
    else if (pressed !== null) {
      cm.focus();
      cm.dispatch({ selection: { anchor: Math.min(pressed, cm.state.doc.length) } });
    }
    // The cue's names are CodeMirror's languages' (0510).
    this.showCue();
  }

  /**
   * A key pressed in its plain code, the selection put in it (a block just made by typing ```): what it types put into
   * the document as CodeMirror would, the selection after it, so that nothing typed before CodeMirror comes is lost.
   * Printable keys, Enter and Backspace; any other key waits for CodeMirror.
   */
  private typedMeanwhile(e: KeyboardEvent): void {
    const wanted = this.wanted;
    const pos = this.getPos();
    if (!wanted || pos === undefined || !this.view.editable || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    const text = e.key === 'Enter' ? '\n' : e.key.length === 1 ? e.key : e.key === 'Backspace' ? '' : null;
    if (text === null) return;
    e.preventDefault();
    let from = pos + 1 + Math.min(wanted.anchor, wanted.head);
    const to = pos + 1 + Math.max(wanted.anchor, wanted.head);
    if (e.key === 'Backspace' && from === to) {
      // An empty block: taken away, as in CodeMirror; at its start, nothing.
      if (this.node.textContent.length === 0) return void this.remove();
      if (from === pos + 1) return;
      from--;
    }
    const tr = text ? this.view.state.tr.insertText(text, from, to) : this.view.state.tr.delete(from, to);
    tr.setSelection(TextSelection.create(tr.doc, from + text.length));
    this.view.dispatch(tr);
    // ProseMirror, not focused, does not give the selection back to the block: kept here.
    const at = from + text.length - pos - 1;
    this.wanted = { anchor: at, head: at };
  }

  /** Its code focused, for it to be changed: once CodeMirror has come, if it has not. */
  private focusCode(): void {
    if (this.cm) this.cm.focus();
    else this.pressedAt ??= 0;
  }

  // --- Drawn (0196, step 12) ------------------------------------------------

  /**
   * A block whose language a block renderer claims is shown as its drawing, its code hidden until the block is
   * clicked or moved into (and while what it says cannot be drawn); drawn again as it is typed, after a pause, and as
   * the theme or the system's scheme changes. Nothing of the drawing is in the document.
   */
  private startDrawing(blocks: BlocksService | null, keep: boolean): void {
    this.blocks = blocks;
    this.keepDrawings = keep;
    this.drawing = document.createElement('div');
    this.drawing.className = 'editor-code-drawing';
    this.drawing.contentEditable = 'false';
    this.drawing.hidden = true;
    this.drawing.title = S.code.drawingTitle;
    // A click on the drawing opens it to be changed, where its renderer can (0475), else shows the code, to change it.
    const opensEditor = () => this.edits && this.isEditable && !this.dom.classList.contains('editor-draw-failed');
    this.drawing.addEventListener('mousedown', (e) => {
      // What the renderer's editor does with a press is its own; an offer to download, a button's.
      if (this.visual || this.visualOpening || (e.target as Element | null)?.closest?.('button')) return;
      e.preventDefault();
      if (opensEditor()) {
        // Opened as the click ends (below), not now: the drawing it replaces would leave this press to ProseMirror,
        // which would take the focus (and so close it) as it no longer finds the press in the block.
        e.stopPropagation();
        return;
      }
      this.dom.classList.add('editor-editing');
      this.focusCode();
    });
    this.drawing.addEventListener('click', (e) => {
      if (this.visual || this.visualOpening || !opensEditor() || (e.target as Element | null)?.closest?.('button')) return;
      e.stopPropagation();
      void this.openVisual();
    });
    this.dom.append(this.drawing);
    this.switchBtn = this.button(S.code.showCode, S.code.showCodeTitle, () => {
      if (this.visual) {
        this.closeVisual();
        this.dom.classList.add('editor-editing');
        this.focusCode();
      } else void this.openVisual();
    }, 'editor-code-switch');
    this.switchBtn.dataset.testid = 'code-switch';
    this.switchBtn.hidden = true;
    this.dom.querySelector(':scope > .editor-code-node-header > .editor-code-node-tools')?.prepend(this.switchBtn);
    this.dom.addEventListener('focusin', () => this.dom.classList.add('editor-editing'));
    this.dom.addEventListener('focusout', (e) => {
      if (this.dom.contains(e.relatedTarget as Node | null)) return;
      const left = () => {
        this.dom.classList.remove('editor-editing');
        // Done: the drawing as it now reads, checked, in place of the renderer's editor.
        if (this.visual) this.closeVisual();
      };
      // Going nowhere (what had the focus taken out of the page: a renderer's own dialog closed): left only if the
      // focus is not given back within the block as that is done.
      if (e.relatedTarget === null && this.visual) {
        setTimeout(() => {
          if (!this.gone && !this.dom.contains(document.activeElement)) left();
        }, 0);
        return;
      }
      left();
    });
    if (blocks) this.stopDrawing.push(blocks.onChange(() => this.draw()));
    // Typeset math (0495): drawn again as the document's definitions change, and once KaTeX has loaded.
    else {
      const again = () => this.draw();
      this.stopDrawing.push(typesetPart(this.view, again));
      if (!katexLoaded()) void loadKatex().then(again, (e: unknown) => console.error('[kuraa] KaTeX could not be loaded', e));
      this.drawing.title = S.code.mathTitle;
    }
    this.draw();
  }

  /** The switch in the header says what it switches to. */
  private showSwitch(): void {
    const b = this.switchBtn;
    if (!b) return;
    b.hidden = !this.edits || !this.isEditable || this.dom.classList.contains('editor-draw-failed');
    b.textContent = this.visual ? S.code.showCode : S.code.showDrawing;
    b.title = this.visual ? S.code.showCodeTitle : S.code.showDrawingTitle;
  }

  /**
   * The block changed from its drawing (0475): the renderer draws its editor in place of the drawing, and writes the
   * block's text anew with each change there, one step for Undo each. Not where the document cannot be changed.
   */
  private async openVisual(): Promise<void> {
    const claim = this.claimed();
    const blocks = this.blocks;
    const box = this.drawing;
    if (!claim?.edits || !blocks || !box || !this.isEditable || this.visual || this.visualOpening) return;
    this.visualOpening = true;
    // A drawing under way is not shown over it.
    this.drawTicket++;
    if (this.drawTimer) clearTimeout(this.drawTimer);
    const holder = document.createElement('div');
    holder.className = 'editor-drawing-editor';
    holder.tabIndex = -1;
    // A press in it is the renderer's alone: one whose target it draws anew as it handles it (two variables joined)
    // would otherwise reach the page as a press beside the text, which takes the focus to the text, and so closes it.
    for (const type of ['mousedown', 'pointerdown', 'touchstart'] as const) holder.addEventListener(type, (e) => e.stopPropagation());
    // Its width read while the drawing is still there (reading it lays the page out).
    const width = this.dom.clientWidth || 680;
    this.holdHeight();
    // In the page, at its width, before the renderer lays its editor out in it.
    box.replaceChildren(holder);
    this.dom.classList.add('editor-visual', 'editor-editing');
    let opened: BlockEditor | null = null;
    try {
      opened = await blocks.edit(claim, holder, this.node.textContent, width, (text) => this.changeFromDrawing(text));
    } catch (e) {
      console.error('[kuraa] a block could not be changed from its drawing', e);
    }
    this.visualOpening = false;
    if (!opened || this.gone || !holder.isConnected) {
      opened?.destroy();
      this.dom.classList.remove('editor-visual');
      if (!this.gone) this.draw();
      return;
    }
    this.visual = opened;
    this.visualText = this.node.textContent;
    // Undo and Redo are the document's, as in its text: what was changed in the drawing taken back, a change a step.
    // The app asks the focus for them (`beforeinput`'s historyUndo: ⌘Z, Edit › Undo, a phone's shake: menuUndo.ts),
    // and the editor's history answers where it is asked on the editor itself; a field of the renderer's own (a name
    // being typed) keeps its own.
    const history = (inputType: 'historyUndo' | 'historyRedo') =>
      this.view.dom.dispatchEvent(new InputEvent('beforeinput', { inputType, bubbles: true, cancelable: true }));
    /** Whether an event is in a field of the renderer's own (not the document's, which the block is in). */
    const inField = (e: Event) => {
      const field = (e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]');
      return !!field && holder.contains(field);
    };
    holder.addEventListener('beforeinput', (e) => {
      if ((e.inputType !== 'historyUndo' && e.inputType !== 'historyRedo') || inField(e)) return;
      e.preventDefault();
      e.stopPropagation();
      history(e.inputType);
    });
    holder.addEventListener('keydown', (e) => {
      // A key with ⌘ or Ctrl (Copy, Select all) is not the renderer's: one that reads keys alone (DAGitty's A, D) would
      // take ⌘A for its own. In a field of the renderer's own (a name typed), it reaches the field.
      if (!(e.metaKey || e.ctrlKey) || inField(e)) return;
      e.stopPropagation();
      // ⌘Z, ⇧⌘Z, ⌘Y (Ctrl elsewhere): the document's, here, not the app's undo of files (0397), which it would be where
      // no text is typed.
      const key = e.key.toLowerCase();
      if (e.altKey || (key !== 'z' && key !== 'y')) return;
      e.preventDefault();
      history(key === 'y' || e.shiftKey ? 'historyRedo' : 'historyUndo');
    }, { capture: true });
    holder.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return;
      // Escape: done, back in the text after the block.
      if (e.key !== 'Escape') return;
      e.preventDefault();
      this.closeVisual();
      this.leaveBelow();
    });
    this.showSwitch();
    if (!holder.contains(document.activeElement)) holder.focus({ preventScroll: true });
  }

  /** The renderer's editor closed, and the block drawn again from its text. */
  private closeVisual(): void {
    const v = this.visual;
    if (!v) return;
    this.visual = null;
    this.holdHeight();
    this.dom.classList.remove('editor-visual');
    try {
      v.destroy();
    } catch (e) {
      console.error('[kuraa] a block’s drawing editor did not close cleanly', e);
    }
    this.draw();
  }

  /** The block's text as the renderer's editor wrote it: what differs put in place, one step for Undo. */
  private changeFromDrawing(text: string): void {
    const pos = this.getPos();
    if (pos === undefined || !this.view.editable || !this.visual) return;
    const cur = this.node.textContent;
    this.visualText = text;
    if (text === cur) return;
    let start = 0;
    let curEnd = cur.length;
    let nextEnd = text.length;
    while (start < curEnd && cur.charCodeAt(start) === text.charCodeAt(start)) start++;
    while (curEnd > start && nextEnd > start && cur.charCodeAt(curEnd - 1) === text.charCodeAt(nextEnd - 1)) { curEnd--; nextEnd--; }
    const tr = this.view.state.tr;
    const inserted = text.slice(start, nextEnd);
    if (inserted) tr.replaceWith(pos + 1 + start, pos + 1 + curEnd, this.view.state.schema.text(inserted));
    else tr.delete(pos + 1 + start, pos + 1 + curEnd);
    this.view.dispatch(tr);
  }

  /** What the block's renderer needs downloaded first (0475), offered in place of the drawing. */
  private offerNeeds(claim: BlockClaim, needs: BlockNeed[], box: HTMLElement): void {
    const offer = document.createElement('div');
    offer.className = 'editor-drawing-needs';
    const said = document.createElement('p');
    const cannot = needs.find((n) => n.unavailable);
    const bytes = size(needs.reduce((n, x) => n + x.bytes, 0));
    said.textContent = cannot
      ? S.code.needsHere(claim.label, cannot.unavailable!)
      // What it needs called as it is (DAGitty's library, DAGitty): "once it is downloaded".
      : needs.every((n) => n.label === claim.label)
        ? S.code.needsItself(claim.label, bytes)
        : S.code.needs(claim.label, needs.map((n) => n.label).join(', '), bytes);
    offer.append(said);
    if (!cannot) {
      const b = this.button(S.code.download, '', () => {
        b.disabled = true;
        b.textContent = S.code.downloading;
        this.blocks!.fetch(claim).catch((e: Error) => {
          b.disabled = false;
          b.textContent = S.code.download;
          said.textContent = e.message;
        });
      }, 'editor-drawing-download');
      b.dataset.testid = 'drawing-download';
      offer.append(b);
    }
    box.replaceChildren(offer);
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
    this.drawTimer = setTimeout(() => this.draw(), this.hint.typeset ? TYPESET_AFTER_MS : DRAW_AFTER_MS);
  }

  private draw(): void {
    const box = this.drawing;
    if (!box) return;
    if (this.drawTimer) clearTimeout(this.drawTimer);
    this.drawTimer = null;
    if (this.hint.typeset) return this.typeset(box);
    const claim = this.claimed();
    // The renderer's editor stays while the person works in it; drawn again once they are done.
    if (claim && (this.visual || this.visualOpening)) return;
    // No longer drawn by it (its language changed): closed, which draws it as it now is.
    if (this.visual) return this.closeVisual();
    const ticket = ++this.drawTicket;
    this.edits = !!claim?.edits;
    this.showSwitch();
    if (!claim) {
      this.dom.classList.remove('editor-drawn', 'editor-draw-failed');
      box.hidden = true;
      box.replaceChildren();
      this.letGoHeight();
      box.title = S.code.drawingTitle;
      return;
    }
    this.dom.classList.add('editor-drawn');
    box.hidden = false;
    box.title = this.edits && this.isEditable ? S.code.drawingEditTitle : S.code.drawingTitle;
    const text = this.node.textContent;
    const blocks = this.blocks!;
    // What it needs downloaded first (0475; `needs` since kuraa.blocks 1.1), offered where the drawing would be.
    const needs = typeof blocks.needs === 'function' ? blocks.needs(claim).catch(() => []) : Promise.resolve([]);
    void needs.then((missing) => {
      if (ticket !== this.drawTicket || !this.drawing) return null;
      if (!missing.length) return blocks.draw(claim, text, this.dom.clientWidth || 680);
      this.offerNeeds(claim, missing, box);
      this.letGoHeight();
      this.dom.classList.add('editor-draw-failed');
      this.showSwitch();
      return null;
    }).then((d) => {
      if (!d || ticket !== this.drawTicket || !this.drawing) return;
      const el = 'svg' in d ? drawingElement(d.svg) : null;
      if (el) {
        box.replaceChildren(el);
        this.dom.classList.remove('editor-draw-failed');
        this.keepSoon(claim, text);
      } else {
        box.replaceChildren(Object.assign(document.createElement('pre'), { className: 'editor-drawing-error', textContent: 'error' in d ? d.error : S.code.drawingUnreadable }));
        this.dom.classList.add('editor-draw-failed');
      }
      this.letGoHeight();
      this.showSwitch();
    });
  }

  /**
   * Math typeset in place of its TeX (0495), which is shown while the block is clicked or moved into, the formula
   * typeset again under it as it is typed; where it cannot be typeset, its TeX is shown, and why under it. A block with
   * nothing in it yet is shown as its TeX, to be typed in.
   */
  private typeset(box: HTMLElement): void {
    if (this.gone) return;
    const tex = this.node.textContent;
    const out = tex.trim() ? typesetIn(this.view, this.ctx, tex, true, () => this.draw()) : null;
    if (!out) {
      // Nothing yet, or KaTeX still loading (drawn once it has): its TeX alone.
      this.dom.classList.remove('editor-drawn', 'editor-draw-failed');
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    this.dom.classList.add('editor-drawn', 'editor-typeset-math');
    box.hidden = false;
    if ('html' in out) {
      box.replaceChildren(typesetElement(out.html, 'div'));
      this.dom.classList.remove('editor-draw-failed');
    } else if ('defines' in out) {
      // Definitions alone (Quarto's `$$` block of `\newcommand`s): what they define, quietly, in place of nothing.
      box.replaceChildren(Object.assign(document.createElement('div'), { className: 'editor-typeset-defines', textContent: S.code.mathDefines(out.defines.join(', ')) }));
      this.dom.classList.remove('editor-draw-failed');
    } else {
      box.replaceChildren(Object.assign(document.createElement('pre'), { className: 'editor-drawing-error', textContent: out.error }));
      this.dom.classList.add('editor-draw-failed');
    }
  }

  /**
   * The drawing's height kept while what is in its place changes (the drawing to the renderer's editor, and back):
   * emptied between, if only for a moment, the document is shorter, and one scrolled to its foot is scrolled up to fit
   * (a short document, its drawing last, jumped to its top as the drawing was clicked). Let go once the drawing is drawn.
   */
  private holdHeight(): void {
    const box = this.drawing;
    const h = box?.getBoundingClientRect().height;
    if (box && h) box.style.minHeight = `${h}px`;
  }

  private letGoHeight(): void {
    this.drawing?.style.removeProperty('min-height');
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
    const cm = this.cm!;
    const { state } = cm;
    const { main } = state.selection;
    if (!main.empty) {
      this.attempt(this.runner.run(c, state.sliceDoc(main.from, main.to)));
      return true;
    }
    const line = state.doc.lineAt(main.head);
    if (line.text.trim()) this.attempt(this.runner.run(c, line.text));
    if (line.number < state.doc.lines) cm.dispatch({ selection: { anchor: state.doc.line(line.number + 1).from }, scrollIntoView: true });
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
      const text = this.node.textContent;
      navigator.clipboard.writeText(text).then(
        () => {
          b.textContent = S.common.copied;
          if (reset) clearTimeout(reset);
          reset = setTimeout(() => (b.textContent = S.common.copy), 1500);
        },
        () => {
          this.cm?.focus();
          this.cm?.dispatch({ selection: { anchor: 0, head: text.length } });
        },
      );
    }, 'copy');
    b.dataset.testid = 'code-copy';
    return b;
  }

  /**
   * The whole block selected, code and header, as the document's: Delete or Backspace takes it away, typing puts what
   * is typed in its place (ProseMirror's own, for a selected block), ⌘C copies it, and Undo brings it back.
   */
  private selectWhole(): void {
    const pos = this.getPos();
    if (pos === undefined) return;
    this.view.dispatch(this.view.state.tr.setSelection(NodeSelection.create(this.view.state.doc, pos)));
    this.view.focus();
  }

  /** Backspace in an empty block: the block taken away, an empty paragraph in its place, to type in. */
  private remove(): boolean {
    const pos = this.getPos();
    const block = defaultBlock(this.view.state.schema);
    if (pos === undefined || !block || !this.view.editable) return false;
    const tr = this.view.state.tr.replaceWith(pos, pos + this.node.nodeSize, block.create());
    tr.setSelection(TextSelection.create(tr.doc, pos + 1));
    this.view.dispatch(tr.scrollIntoView());
    this.view.focus();
    return true;
  }

  /** The code and its header are to be typed in only where the document is (0136). */
  syncEditable(): void {
    const now = this.view.editable;
    if (now === this.isEditable) return;
    this.isEditable = now;
    // No longer theirs to change: its drawing, not its editor (0475).
    if (!now && this.visual) this.closeVisual();
    this.showSwitch();
    if (this.input) this.input.readOnly = !now;
    this.showCue();
    const kit = codemirror();
    if (this.cm && this.editable && kit) this.cm.dispatch({ effects: this.editable.reconfigure(kit.EditorView.editable.of(now)) });
  }

  // --- Its kind (0510) ------------------------------------------------------

  /**
   * The cue beside a plain block's language, where its kind is likely not what was meant: shown, not run, in a language
   * this document runs as a chunk (```r in R Markdown, where R runs); or a language nothing knows, a letter or two from
   * one something does (```mermiad). Only to someone who may change the document, each with its one-press change.
   */
  private showCue(): void {
    if (!this.cue || !this.hint.languageAttr) return;
    const info = String(this.node.attrs[this.hint.languageAttr] ?? '');
    const word = fenceWord(info);
    const cue = this.isEditable && word ? this.cueFor(info, word) : null;
    this.cue.hidden = !cue;
    if (!cue) {
      this.cue.replaceChildren();
      return;
    }
    const press = this.button(cue.action, cue.actionTitle, cue.run, 'editor-code-node-cue-action');
    this.cue.replaceChildren(...(cue.note ? [Object.assign(document.createElement('span'), { textContent: cue.note, title: cue.title })] : []), press);
  }

  private cueFor(info: string, word: string): { note: string | null; title: string; action: string; actionTitle: string; run: () => void } | null {
    // Just the language (```r): with more (```r {.numberLines}), it was written to be shown.
    const chunk = info.trim().toLowerCase() === word ? this.ctx.chunkFor?.(word, this.node.type.schema) : null;
    if (chunk && this.ctx.runner?.canRun(word)) {
      const fence = `\`\`\`{${word}}`;
      return { note: S.code.shownNotRun, title: S.code.shownNotRunTitle(word.toUpperCase(), fence), action: S.code.makeChunk, actionTitle: S.code.makeChunkTitle(fence), run: () => this.makeChunk(chunk) };
    }
    if (this.ctx.blocks?.claims(info)) return null;
    // Until CodeMirror has come, no languages' names to look among: none shown (made again once it has).
    const names = codemirror()?.highlightedNames();
    if (!names) return null;
    const meant = meantKind(word, this.ctx.blocks?.languages?.() ?? [], names);
    if (!meant) return null;
    return { note: null, title: '', action: S.code.meant(meant), actionTitle: S.code.meantTitle(word, meant), run: () => this.setAttr(this.hint.languageAttr!, withWord(info, meant)) };
  }

  /** The block made the chunk its language runs as (0510): its code kept, one step for Undo. */
  private makeChunk(chunk: { type: NodeType; attrs: Attrs }): void {
    const pos = this.getPos();
    if (pos === undefined || !this.view.editable) return;
    this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, chunk.type, chunk.attrs));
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
    if (this.updating || !this.cm?.hasFocus) return;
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
      { key: 'Backspace', run: () => this.cm!.state.doc.length === 0 && this.remove() },
      {
        // The markdown cue: a closing fence on the last line, then Enter, ends the block.
        key: 'Enter',
        run: () => {
          const { state } = this.cm!;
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
    const { state } = this.cm!;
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
    this.view.dispatch(this.view.state.tr.setSelection(beside($target, dir) ?? found).scrollIntoView());
    this.view.focus();
    return true;
  }

  /** The cursor in the text after the block (a paragraph made there where there is none), wherever its code's is. */
  private leaveBelow(): void {
    const pos = this.getPos();
    if (pos === undefined) return;
    const $after = this.view.state.doc.resolve(pos + this.node.nodeSize);
    const found = Selection.findFrom($after, 1, true);
    if (!found) {
      if (!this.exitBelow()) this.view.focus();
      return;
    }
    this.view.dispatch(this.view.state.tr.setSelection(beside($after, 1) ?? found).scrollIntoView());
    this.view.focus();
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
    if (!this.cm) {
      // Its plain code focused meanwhile, so that what is typed comes to it (typedMeanwhile), not to the page.
      this.wanted = { anchor, head };
      if (this.plain && this.view.editable && document.activeElement !== this.plain) {
        this.plain.tabIndex = -1;
        this.plain.focus({ preventScroll: true });
      }
      return;
    }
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
    if (this.cue && attr && prev.attrs[attr] !== node.attrs[attr]) this.showCue();
    if (this.drawing && (prev.textContent !== node.textContent || (attr && prev.attrs[attr] !== node.attrs[attr]))) this.drawSoon();
    // Changed otherwise than from the drawing (typed, undone, someone else's): the renderer's editor shows it (0475).
    if (this.visual && node.textContent !== this.visualText) {
      this.visualText = node.textContent;
      try {
        this.visual.update(node.textContent);
      } catch (e) {
        console.error('[kuraa] a block’s drawing editor could not show a change', e);
      }
    }
    if (this.updating) return true;
    const next = node.textContent;
    if (!this.cm) {
      if (this.plain && prev.textContent !== next) showPlain(this.plain, next);
      return true;
    }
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

  /** Selected whole (its header pressed, or a selection that takes in only it): outlined, its code not focused. */
  selectNode() { this.dom.classList.add('ProseMirror-selectednode'); }
  deselectNode() { this.dom.classList.remove('ProseMirror-selectednode'); }
  stopEvent(e: Event) { return this.dom.contains(e.target as Node) && !(e.type === 'mousedown' && e.target === this.dom); }
  ignoreMutation() { return true; }
  destroy() {
    this.gone = true;
    this.unsubscribe?.();
    for (const stop of this.stopCue) stop();
    this.stopDrawers?.();
    this.stopDrawn?.();
    this.changed.clear();
    if (this.drawTimer) clearTimeout(this.drawTimer);
    if (this.keepTimer) clearTimeout(this.keepTimer);
    for (const stop of this.stopDrawing) stop();
    const v = this.visual;
    this.visual = null;
    try {
      v?.destroy();
    } catch (e) {
      console.error('[kuraa] a block’s drawing editor did not close cleanly', e);
    }
    this.drawing = null;
    codeViews.get(this.view)?.delete(this);
    this.cm?.destroy();
  }
}

/**
 * An inline atom shown as a chip (citation, inline math, raw markup); double-click to edit its source. Math typeset
 * (0495): the formula in the line, the chip only where it cannot be typeset (and why, in its tooltip).
 */
class AtomView implements NodeView {
  dom: HTMLElement;
  private stop: (() => void) | null = null;
  private gone = false;
  constructor(private node: PMNode, private view: PMView, private getPos: () => number | undefined, private hint: Extract<NodeLook, { kind: 'atom' }>, ask?: NodeViewContext['ask'], private ctx: NodeViewContext = {}) {
    this.dom = document.createElement('span');
    this.dom.className = `editor-atom ${hint.className ?? ''}`;
    if (hint.typeset) {
      const again = () => this.render();
      this.stop = typesetPart(view, again);
      if (!katexLoaded()) void loadKatex().then(() => { if (!this.gone) again(); }, (e: unknown) => console.error('[kuraa] KaTeX could not be loaded', e));
    }
    this.dom.title = S.code.doubleClick;
    this.render();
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
    const value = String(this.node.attrs[this.hint.attr] ?? '');
    const source = `${this.hint.prefix ?? ''}${value}${this.hint.suffix ?? ''}`;
    if (this.hint.typeset) {
      const display = !!(this.hint.displayAttr && this.node.attrs[this.hint.displayAttr]);
      const out = value.trim() ? typesetIn(this.view, this.ctx, value, display, () => this.render()) : null;
      if (out && 'html' in out) {
        this.dom.classList.add('editor-atom-typeset');
        this.dom.classList.remove('editor-atom-failed');
        this.dom.title = S.code.mathInlineTitle(value);
        this.dom.replaceChildren(typesetElement(out.html, 'span'));
        return;
      }
      this.dom.classList.remove('editor-atom-typeset');
      this.dom.classList.toggle('editor-atom-failed', !!out && 'error' in out);
      this.dom.title = out && 'error' in out ? S.code.mathCannot(out.error) : out && 'defines' in out ? S.code.mathDefines(out.defines.join(', ')) : S.code.doubleClick;
    }
    this.dom.textContent = source;
  }
  update(node: PMNode) {
    if (node.type !== this.node.type) return false;
    const same = node.attrs[this.hint.attr] === this.node.attrs[this.hint.attr] && (!this.hint.displayAttr || node.attrs[this.hint.displayAttr] === this.node.attrs[this.hint.displayAttr]);
    this.node = node;
    if (!same) this.render();
    return true;
  }
  ignoreMutation() { return true; }
  destroy() {
    this.gone = true;
    this.stop?.();
  }
}

export function buildNodeViews(hints: Record<string, NodeLook>, ctx: NodeViewContext = {}): Record<string, NodeViewConstructor> {
  const out: Record<string, NodeViewConstructor> = {};
  for (const [name, hint] of Object.entries(hints)) {
    out[name] = (node, view, getPos) =>
      hint.kind === 'code' ? new CodeView(node, view, getPos, hint, { ...ctx, looks: ctx.looks ?? hints }) : new AtomView(node, view, getPos, hint, ctx.ask, { ...ctx, looks: ctx.looks ?? hints });
  }
  return out;
}

