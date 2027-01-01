// The open document's header in the editor (0428 §2, step 3): made from the type's one header (`DocumentHeader`), for
// any format whose header is a block of its document (`header.block`), as format-pandoc's editor module made Pandoc's
// until format 4.0. The editor's, not a format's: format-kit's editor module draws none of it.
//
// - **The title**: the header's block is drawn as the document's title heading (its `header.title`), which can be typed
//   in; what is typed is written to the header's title and to nothing else (`header.block.title`), only the characters
//   that changed, so someone else's edit elsewhere in the header merges with it. A document with no header yet has an
//   empty heading to type it in. The rows over and under it (0413, 0375) are put around it.
// - **The header's guard**: the cursor kept out of the header's block, and typing in the page kept from changing it.
//   Edits made on purpose (`DELIBERATE_EDIT`: Document settings', a feature's, the title's) and other people's go
//   through. The Source view shows it as text, and edits there go through.
// - **The open document's header** (`OpenDocumentHeader`): its fields read and set (a feature's `ctx.header`, 0094),
//   and its block's text read and written whole (the header's form, `HeaderFormContext.header`).
//
// That code stays the client's until the editor is a component of its own (0423 step 4). A header that is no block
// (none, or a format's that keeps it elsewhere) has none of this.
import { untitledName, type DocumentHeader, type DocumentHeaderBlock, type DocumentType } from '@kuraa-writer/format-kit';
import type { OpenDocumentHeader } from '@kuraa-writer/format-kit';
import { DELIBERATE_EDIT, UNDO_STEP, type EditorContext } from '@kuraa-writer/prosemirror-kit';
import type { Node as PMNode } from 'prosemirror-model';
import { AllSelection, NodeSelection, Plugin, PluginKey, Selection, TextSelection } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView, type NodeViewConstructor } from 'prosemirror-view';
import { emptyAt, paragraphBelowHeader } from './placeholder.js';

/** What is drawn around the title: the rows over and under it, where the page has them (none in an embedded editor). */
export interface TitleRows {
  under?: HTMLElement;
  over?: HTMLElement;
}

/** What the title is called: its placeholder too, where the document's name says nothing of when it was made. */
const TITLE_NAME = 'Title';
/**
 * What the title says while empty: when the document was made, for one New file made (0270: its name says so, until
 * the title names it); else 'Title'.
 */
const placeholderFor = (path: string | undefined) => (path && untitledName(path)) || TITLE_NAME;

/** The header's block, where its type's header is one. */
const blockOf = (type: DocumentType): DocumentHeaderBlock | null => type.header?.block ?? null;

/** The name of the header block's node (what node views are given by), from a block it makes. */
function blockName(block: DocumentHeaderBlock): string | null {
  try {
    return block.make('').type.name;
  } catch {
    return null;
  }
}

/** The document's header block, where it has one: always its first. */
const headerNode = (doc: PMNode, block: DocumentHeaderBlock): PMNode | null => (doc.firstChild && block.is(doc.firstChild) ? doc.firstChild : null);

/** Where the page's content starts: after the header, or 0 without one. */
const headerEnd = (doc: PMNode, block: DocumentHeaderBlock): number => headerNode(doc, block)?.nodeSize ?? 0;

/** The title as the header's block holds it, shown: its spaces made one, the ends trimmed; null for none. */
function titleIn(header: DocumentHeader, node: PMNode): string | null {
  const field = header.title?.field;
  const value = field ? header.block?.read(node)?.[field] : undefined;
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  return String(value).replace(/\s+/g, ' ').trim() || null;
}

/**
 * Write a title typed in the page to the header's title: only the characters that changed, so someone else's edit
 * elsewhere in the header merges with it. With no header yet, one is made (holding only the title). The header's
 * block is a text block: its text starts one past its position. Exported for the header's recorded bytes (0428 §8).
 */
export function writeTitle(view: Pick<EditorView, 'state' | 'dispatch'>, block: DocumentHeaderBlock, typed: string): void {
  if (!block.title) return;
  const title = typed.replace(/\s+/g, ' ').trim();
  const { state } = view;
  const first = headerNode(state.doc, block);
  const tr = state.tr;
  if (first) {
    const text = first.textContent;
    let next: string;
    try {
      next = block.title(first, title);
    } catch {
      return;
    }
    if (next === text) return;
    let pre = 0;
    while (pre < text.length && pre < next.length && text[pre] === next[pre]) pre++;
    let suf = 0;
    while (suf < text.length - pre && suf < next.length - pre && text[text.length - 1 - suf] === next[next.length - 1 - suf]) suf++;
    tr.insertText(next.slice(pre, next.length - suf), 1 + pre, 1 + text.length - suf);
  } else {
    if (!title) return;
    let made: string;
    try {
      made = block.title(null, title);
    } catch {
      return;
    }
    tr.insert(0, block.make(made));
  }
  view.dispatch(tr.setMeta(DELIBERATE_EDIT, true));
}

/**
 * Put the header's block in the document whole (null: take it away), as a deliberate edit that the guard lets through,
 * and an undo step of its own (0537): a field a feature sets (Add cover, once one is found) is taken back alone.
 */
function writeBlock(view: Pick<EditorView, 'state' | 'dispatch'>, block: DocumentHeaderBlock, text: string | null): void {
  const { state } = view;
  const first = headerNode(state.doc, block);
  const tr = state.tr;
  if (text === null) {
    if (!first) return;
    const filler = state.doc.childCount === 1 ? state.schema.topNodeType.contentMatch.defaultType?.createAndFill() : null;
    if (filler) tr.replaceWith(0, first.nodeSize, filler);
    else tr.delete(0, first.nodeSize);
  } else {
    const node = block.make(text);
    if (first) tr.replaceWith(0, first.nodeSize, node);
    else tr.insert(0, node);
  }
  view.dispatch(tr.setMeta(DELIBERATE_EDIT, true).setMeta(UNDO_STEP, true));
}

/**
 * The open document's header (format-kit's `OpenDocumentHeader`), through its live view: fields set as one edit, the
 * rest of the header as it was, by the type's own writer (`header.block.write`); a header whose fields cannot be read is
 * read as empty, and is not written over. Null for a type whose header is no block.
 */
export function openHeader(type: DocumentType, view: Pick<EditorView, 'state' | 'dispatch'>): OpenDocumentHeader | null {
  const block = blockOf(type);
  if (!block) return null;
  const text = () => headerNode(view.state.doc, block)?.textContent ?? null;
  return {
    get(key) {
      const node = headerNode(view.state.doc, block);
      const v = node ? block.read(node)?.[key] : undefined;
      return v === null ? undefined : v;
    },
    set(fields) {
      const before = text();
      let next: string | null;
      try {
        next = block.write(headerNode(view.state.doc, block), fields);
      } catch {
        return;
      }
      if (next !== before) writeBlock(view, block, next);
    },
    text,
    write: (next) => writeBlock(view, block, next),
  };
}

/** Put the cursor at the end of an element that can be edited, and focus it. */
function focusEnd(el: HTMLElement): void {
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/** Select all, as this system's keys have it: ⌘A on a Mac (where Ctrl+A is the line's start), Ctrl+A elsewhere. */
const isSelectAll = (e: KeyboardEvent): boolean => {
  const mac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  return e.key.toLowerCase() === 'a' && !e.shiftKey && !e.altKey && (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);
};

/**
 * The page's title heading, if it shows one: not where it is hidden (an editor with no title line, as a document's
 * notes have it, 0210, and a reference note, 0239), where the caret put in it would take what is typed out of sight.
 */
const shownTitle = (view: EditorView) => {
  const h1 = view.dom.querySelector<HTMLElement>('.editor-title[contenteditable="true"]');
  return h1 && h1.getClientRects().length ? h1 : null;
};

/**
 * The cursor put in a document just opened (0641, 0905): at the end of its text, where writing goes on, the page shown
 * from its top all the same (its caller keeps it there: nothing here scrolls); never in the title, which a document is
 * given as it is made (when it was made). A document with nothing but its header has no text to put it in, the header's
 * end being where typing is kept out: the paragraph its placeholder offers is made, as a click there makes it. A
 * document of a kind with no header: at its end too.
 */
export function cursorOnOpening(view: EditorView, type: DocumentType): void {
  const block = blockOf(type);
  if (!block) {
    // Focus first, so a cursor inside a code block can hand focus on to its CodeMirror.
    view.focus();
    view.dispatch(view.state.tr.setSelection(atTextEnd(view.state.doc, 0)));
    return;
  }
  if (emptyAt(view.state.doc, (n) => block.is(n)) === -1 && paragraphBelowHeader(view, { history: false })) return;
  toTextEnd(view, block);
}

/**
 * The cursor put at the start of a document's text, to write there (a new document's, 0303): below its header. One with
 * nothing but its header (a set's new document, opened as it is made: 1016) is given the paragraph to write in, as above.
 */
export function cursorAtTextStart(view: EditorView, type: DocumentType): void {
  const block = blockOf(type);
  if (block && view.editable && emptyAt(view.state.doc, (n) => block.is(n)) === -1 && paragraphBelowHeader(view, { history: false })) return;
  view.focus();
  view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc)).scrollIntoView());
}

/**
 * The last place text can be typed, in a text block, not before `from`; else the first after it. Never in a code block
 * where the text has another block to end in: there the cursor would hand the focus to its CodeMirror as the document
 * opens, which takes it from the next click (one below the text, adding a paragraph, found nothing typed in it).
 */
function atTextEnd(doc: PMNode, from: number): Selection {
  let end: Selection | null = null;
  doc.nodesBetween(from, doc.content.size, (node, pos) => {
    if (!node.isTextblock) return true;
    if (!node.type.spec.code && pos + 1 >= from) end = TextSelection.create(doc, pos + 1 + node.content.size);
    return false;
  });
  return end ?? Selection.findFrom(doc.resolve(from), 1) ?? Selection.atStart(doc);
}

/** To the text below the title, from the title (Return, Tab, ↓): the cursor at its start. */
function toText(view: EditorView, block: DocumentHeaderBlock): void {
  const start = Selection.findFrom(view.state.doc.resolve(headerEnd(view.state.doc, block)), 1) ?? Selection.atStart(view.state.doc);
  view.focus();
  view.dispatch(view.state.tr.setSelection(start).scrollIntoView());
}

/** What can be typed in or chosen in the line under a title (0375), as it stands: what is folded away or cannot be changed left out. */
function boxesIn(row: HTMLElement | null | undefined): HTMLElement[] {
  return [...(row?.querySelectorAll<HTMLElement>('input, select, textarea') ?? [])].filter((el) => !el.matches(':disabled') && el.getClientRects().length > 0);
}

/** To the line under the title, at its first box; whether there is one. */
function toLine(row: HTMLElement | null | undefined): boolean {
  const box = boxesIn(row)[0];
  box?.focus();
  return !!box;
}

/** To the text below the title: the cursor at its end, not scrolled to. */
function toTextEnd(view: EditorView, block: DocumentHeaderBlock): void {
  const end = atTextEnd(view.state.doc, headerEnd(view.state.doc, block));
  view.focus();
  view.dispatch(view.state.tr.setSelection(end));
}

/**
 * The title heading: the header's title, editable unless the page is read-only (or the header's fields cannot be
 * read). It is not part of ProseMirror's document: typing in it goes to the header through writeTitle.
 */
function titleBlock(view: EditorView, block: DocumentHeaderBlock, editable: boolean, initial: string | null, placeholder: string, rows: TitleRows, smart: (before: string, typed: string) => string | null = () => null) {
  const dom = document.createElement('div');
  dom.className = 'editor-title-block';
  dom.contentEditable = 'false';
  const h1 = document.createElement('h1');
  h1.className = 'editor-title';
  h1.dataset.placeholder = placeholder;
  h1.textContent = initial ?? '';
  h1.contentEditable = editable ? 'true' : 'false';
  h1.spellcheck = true;
  // Its direction its own text's, as each block's is (0274).
  h1.dir = 'auto';
  h1.setAttribute('role', 'textbox');
  h1.setAttribute('aria-label', TITLE_NAME);
  if (placeholder !== TITLE_NAME) h1.setAttribute('aria-placeholder', placeholder);
  // The core's row above the title (0413: the document's icon), moved here from where the title was drawn before.
  if (rows.over) dom.append(rows.over);
  dom.append(h1);
  // The core's line under the title (0375), moved here from where the title was drawn before.
  if (rows.under) dom.append(rows.under);
  // ↑ and ↓ in the line go to the title and to the text, as they go to it from them (1154): never to a box's own (a
  // number's step, a choice's next), which would change the document on the way through. ⌥↓ still opens a choice.
  dom.addEventListener('keydown', (e) => {
    if (!rows.under?.contains(e.target as Node) || e.isComposing || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    if (e.key === 'ArrowDown') toText(view, block);
    else if (editable) focusEnd(h1);
  });
  // Copied as plain text only: left to the browser, the clipboard holds the <h1> (and its computed styles), and
  // pasted into the text it comes back as a heading.
  const copyPlain = (e: ClipboardEvent) => {
    const text = window.getSelection()?.toString() ?? '';
    if (!text || !e.clipboardData) return false;
    e.preventDefault();
    e.clipboardData.clearData();
    e.clipboardData.setData('text/plain', text);
    return true;
  };
  h1.addEventListener('copy', copyPlain);
  if (!editable) return { dom, h1 };

  h1.addEventListener('cut', (e) => {
    if (copyPlain(e)) document.execCommand('delete');
  });

  let composing = false;
  const write = () => {
    // The heading this was typed in may be replaced (the first title makes the header): focus follows to the new one.
    writeTitle(view, block, h1.textContent ?? '');
    if (!h1.isConnected) {
      const next = shownTitle(view);
      if (next && next !== h1) {
        next.textContent = h1.textContent;
        focusEnd(next);
      }
    }
  };
  h1.addEventListener('compositionstart', () => (composing = true));
  h1.addEventListener('compositionend', () => {
    composing = false;
    write();
  });
  h1.addEventListener('input', () => {
    if (!composing) write();
  });
  // Smart punctuation in the title (0902), as in the text: a quotation mark or an apostrophe typed made the format's,
  // by what comes before it in the title. Inserted as typing is, so Undo takes it back.
  h1.addEventListener('beforeinput', (e) => {
    if (e.inputType !== 'insertText' || !e.data || e.data.length !== 1 || composing || e.isComposing) return;
    const sel = window.getSelection();
    if (!sel?.rangeCount || !h1.contains(sel.anchorNode)) return;
    const upTo = document.createRange();
    upTo.selectNodeContents(h1);
    upTo.setEnd(sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
    const made = smart(upTo.toString(), e.data);
    if (made === null || made === e.data) return;
    e.preventDefault();
    document.execCommand('insertText', false, made);
  });
  h1.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    // The title alone (1121). Left to the browser, it selects the whole editor the title is drawn in, which the header's
    // guard makes the end of the text: what is typed next went there.
    if (isSelectAll(e)) {
      e.preventDefault();
      window.getSelection()?.selectAllChildren(h1);
      return;
    }
    if (e.key === 'Enter' || e.key === 'Tab' || (e.key === 'ArrowDown' && !e.shiftKey)) {
      e.preventDefault();
      if (e.key !== 'ArrowDown' || !toLine(rows.under)) toText(view, block);
    }
  });
  // One line of plain text.
  h1.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = (e.clipboardData?.getData('text/plain') ?? '').replace(/\s+/g, ' ');
    document.execCommand('insertText', false, text);
  });
  h1.addEventListener('drop', (e) => e.preventDefault());
  return { dom, h1 };
}

/**
 * The header block's node view: drawn as its title heading, where the header has a title; else kept out of the page
 * (nothing drawn). None for a type whose header is no block.
 */
export function headerViews(type: DocumentType, ctx: Pick<EditorContext, 'readOnly' | 'path' | 'language' | 'typing'>, rows: TitleRows = {}): Record<string, NodeViewConstructor> {
  const header = type.header;
  const block = blockOf(type);
  const name = block && blockName(block);
  if (!header || !block || !name) return {};
  const editable = !ctx.readOnly && !!block.title && !!header.title;
  // A character typed in the title as the format makes it in its text, where the person has smart punctuation on (0902).
  const smart = (before: string, typed: string) => (block.typed && (ctx.typing?.().smartPunctuation ?? true) ? block.typed(before, typed, ctx.language?.() ?? null) : null);
  return {
    [name]: (node, view) => {
      if (!header.title) {
        const dom = document.createElement('div');
        dom.hidden = true;
        return { dom, ignoreMutation: () => true, stopEvent: () => true };
      }
      let text = node.textContent;
      const readable = (n: PMNode) => block.read(n) !== null;
      const { dom, h1 } = titleBlock(view, block, editable && readable(node), titleIn(header, node), placeholderFor(ctx.path), rows, smart);
      return {
        dom,
        update(next) {
          if (!block.is(next)) return false;
          if (next.textContent === text) return true;
          text = next.textContent;
          if (editable) h1.contentEditable = readable(next) ? 'true' : 'false';
          // While it is being typed in, what is typed stays as it is (the header follows it, not the other way round).
          if (document.activeElement !== h1) h1.textContent = titleIn(header, next) ?? '';
          return true;
        },
        ignoreMutation: () => true,
        stopEvent: () => true,
      };
    },
  };
}

const titleKey = new PluginKey('doc-title');

/**
 * The title for a document with no header yet (an empty heading to type it in), ↑ at the start of the text going up
 * into the title (the line under it first, where there is one: 1154), and ⌘↑ (Ctrl+Home), and a paragraph up (Ctrl+↑, ⌥↑) from the first block, going to the start of the
 * text, not into the title.
 */
function titlePlugin(block: DocumentHeaderBlock, path: string | undefined, rows: TitleRows): Plugin {
  return new Plugin({
    key: titleKey,
    props: {
      handleDOMEvents: {
        // Edit › Select All chosen from a menu, with the caret in the title (1155): no key is pressed, and the browser
        // is about to select the whole editor (the event is then the editor's own, where a selection made by hand is
        // its text's). The title alone, as the keys do (1121).
        selectstart(view, e) {
          const at = window.getSelection()?.anchorNode;
          const title = e.target === view.dom ? (at instanceof Element ? at : at?.parentElement)?.closest('.editor-title') : null;
          if (!title || !view.dom.contains(title)) return false;
          e.preventDefault();
          window.getSelection()?.selectAllChildren(title);
          return true;
        },
      },
      decorations(state) {
        if (headerNode(state.doc, block)) return null;
        const widget = Decoration.widget(0, (view) => titleBlock(view, block, true, null, placeholderFor(path), rows).dom, { side: -1, key: 'doc-title', stopEvent: () => true, ignoreSelection: true });
        return DecorationSet.create(state.doc, [widget]);
      },
      handleKeyDown(view, e) {
        const { selection, doc } = view.state;
        const start = Selection.findFrom(doc.resolve(headerEnd(doc, block)), 1);
        // ⌘↑ (Ctrl+Home off the Mac), with or without Shift: to the start of the text. Left to the browser,
        // Firefox puts the caret in the title above, where ProseMirror does not follow it, so what is
        // typed next goes partly into the title.
        const toStart = !e.altKey && ((e.key === 'ArrowUp' && e.metaKey && !e.ctrlKey) || (e.key === 'Home' && e.ctrlKey && !e.metaKey));
        if (toStart) {
          if (!start) return false;
          e.preventDefault();
          const to = e.shiftKey ? TextSelection.between(doc.resolve(selection.anchor), start.$from) : start;
          view.dispatch(view.state.tr.setSelection(to).scrollIntoView());
          return true;
        }
        // A paragraph up (Ctrl+↑ off the Mac, ⌥↑ on it) from the text's first block: to its start, and from
        // there, as ↑, into the title. Left to the browser, it puts the caret in the title above, where
        // ProseMirror does not follow it: what is typed next goes to the start of the title (0134).
        const paragraphUp = e.key === 'ArrowUp' && !e.metaKey && e.ctrlKey !== e.altKey;
        if (paragraphUp && start && selection.$head.sameParent(start.$from)) {
          e.preventDefault();
          if (selection.head !== start.from) {
            const to = e.shiftKey ? TextSelection.between(doc.resolve(selection.anchor), start.$from) : start;
            view.dispatch(view.state.tr.setSelection(to).scrollIntoView());
          } else if (!e.shiftKey && selection.empty) {
            const h1 = shownTitle(view);
            if (h1) focusEnd(h1);
          }
          return true;
        }
        if (e.key !== 'ArrowUp' || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return false;
        if (!selection.empty || !start || selection.from !== start.from) return false;
        const h1 = shownTitle(view);
        if (!h1) return false;
        e.preventDefault();
        if (!toLine(rows.under)) focusEnd(h1);
        return true;
      },
    },
  });
}

/**
 * The cursor kept out of the header (a selection reaching into it starts after it instead), and the header kept from
 * changes typed in the page. Edits made on purpose (DELIBERATE_EDIT), and other people's, go through.
 */
function headerGuard(block: DocumentHeaderBlock, isRemote: EditorContext['isRemote']): Plugin {
  return new Plugin({
    props: {
      /**
       * Backspace at the very start of the text, under the title: nothing before it to join with. ProseMirror's own
       * joined the block into the header's, which holds text alone, so what else it held went (a picture: 0891), the
       * header itself unchanged. An empty block is still taken away, as ever.
       */
      handleKeyDown(view, e) {
        if (e.key !== 'Backspace') return false;
        const { selection, doc } = view.state;
        if (!selection.empty) return false;
        const start = Selection.findFrom(doc.resolve(headerEnd(doc, block)), 1);
        const $at = selection.$from;
        if (!start || selection.from !== start.from || $at.depth !== 1 || $at.parent.content.size === 0) return false;
        e.preventDefault();
        return true;
      },
    },
    filterTransaction(tr) {
      if (!tr.docChanged || tr.getMeta(DELIBERATE_EDIT) || isRemote(tr)) return true;
      const before = tr.before.firstChild;
      if (!before || !block.is(before)) return true;
      const after = tr.doc.firstChild;
      return !!after && after.eq(before);
    },
    appendTransaction(_trs, _old, state) {
      const end = headerEnd(state.doc, block);
      const sel = state.selection;
      if (!end || (sel.from >= end && !(sel instanceof AllSelection))) return null;
      const start = Selection.findFrom(state.doc.resolve(end), 1);
      if (!start) return null;
      if (sel.empty || sel instanceof NodeSelection) return state.tr.setSelection(start);
      const clamp = (pos: number) => state.doc.resolve(Math.max(pos, start.from));
      return state.tr.setSelection(TextSelection.between(clamp(sel.anchor), clamp(sel.head)));
    },
  });
}

/**
 * The header's plugins in an editor that may change the document: its guard, and the title (for a document with none
 * yet, and the keys into and out of it) where the header has one. None where its header is no block, or read-only.
 */
export function headerPlugins(type: DocumentType, ctx: Pick<EditorContext, 'readOnly' | 'path' | 'isRemote'>, rows: TitleRows = {}): Plugin[] {
  const block = blockOf(type);
  if (!block || ctx.readOnly) return [];
  return [headerGuard(block, ctx.isRemote), ...(type.header?.title && block.title ? [titlePlugin(block, ctx.path, rows)] : [])];
}
