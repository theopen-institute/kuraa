// The document's header: the YAML metadata block at the top of a Pandoc file.
// It is edited in the client's Document settings, not in the page: the page
// shows only its title, as the document's top heading, which can be edited
// there; what is typed in it is written to the header's `title` field and to
// nothing else. The cursor is kept out of the header block, and typing in the
// page cannot change it. The Source view shows it as text, and edits there (and
// Document settings') go through.
//
// pandocHeaderFields, what Document settings offers to add (Pandoc's own metadata fields and the template variables
// people most often set in the header), is the type's header's since format 3.4 (0428 §2), given here as before.
import { DELIBERATE_EDIT, type EditorContext, type HeaderField, type HeaderSpec } from '@kuraa-writer/format-kit';
import type { Node as PMNode, NodeType, Schema } from 'prosemirror-model';
import { AllSelection, NodeSelection, Plugin, PluginKey, Selection, TextSelection } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView, type NodeViewConstructor } from 'prosemirror-view';
import { untitledName } from '@kuraa-writer/kernel';
import { titleOfHeader, withTitle } from '../title.js';
import { HEADER_NODE, headerFieldsWith } from '../header.js';

export { pandocHeaderFields } from '../header.js';

export function headerSpec(extra: HeaderField[] = []): HeaderSpec {
  // Every document has a title: the sidebar shows it, and filenames are made from it.
  return { node: HEADER_NODE, fields: headerFieldsWith(extra), required: ['title'] };
}

/** What the title is called: its placeholder too, where the document's name says nothing of when it was made. */
const TITLE_NAME = 'Title';
/**
 * What the title says while empty: when the document was made, for one New file made (0270: its name says so, until
 * the title names it); else 'Title'.
 */
const placeholderFor = (path: string | undefined) => (path && untitledName(path)) || TITLE_NAME;

/**
 * Write a title typed in the page to the header's `title` field: only the
 * characters that changed, so someone else's edit elsewhere in the header
 * merges with it. With no header yet, one is made (holding only the title). Exported for the header's recorded bytes
 * (0428 §8: the type's `header.block.title` writes the same).
 */
export function writeTitle(view: Pick<EditorView, 'state' | 'dispatch'>, type: NodeType, typed: string): void {
  const title = typed.replace(/\s+/g, ' ').trim();
  const { state } = view;
  const first = state.doc.firstChild;
  const tr = state.tr;
  if (first?.type === type) {
    const yaml = first.textContent;
    let next: string;
    try {
      next = withTitle(yaml, title);
    } catch {
      return;
    }
    if (next === yaml) return;
    let pre = 0;
    while (pre < yaml.length && pre < next.length && yaml[pre] === next[pre]) pre++;
    let suf = 0;
    while (suf < yaml.length - pre && suf < next.length - pre && yaml[yaml.length - 1 - suf] === next[next.length - 1 - suf]) suf++;
    // The block's text starts one past its own position (0, at the top).
    tr.insertText(next.slice(pre, next.length - suf), 1 + pre, 1 + yaml.length - suf);
  } else {
    if (!title) return;
    tr.insert(0, type.create(null, state.schema.text(withTitle('', title))));
  }
  view.dispatch(tr.setMeta(DELIBERATE_EDIT, true));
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

/**
 * The page's title heading, if it shows one: not where it is hidden (an editor with no title line, as a document's
 * notes have it, 0210, and a reference note, 0239), where the caret put in it would take what is typed out of sight.
 */
const titleIn = (view: EditorView) => {
  const h1 = view.dom.querySelector<HTMLElement>('.doc-title[contenteditable="true"]');
  return h1 && h1.getClientRects().length ? h1 : null;
};

/** To the text below the title: the cursor at its start. */
function toText(view: EditorView, type: NodeType): void {
  const start = Selection.findFrom(view.state.doc.resolve(headerEnd(view.state.doc, type)), 1) ?? Selection.atStart(view.state.doc);
  view.focus();
  view.dispatch(view.state.tr.setSelection(start).scrollIntoView());
}

/**
 * The title heading: the header's title, editable unless the page is read-only
 * (or the header is not a list of fields). It is not part of ProseMirror's
 * document: typing in it goes to the header through writeTitle.
 */
function titleBlock(view: EditorView, type: NodeType, editable: boolean, initial: string | null, placeholder: string, under?: HTMLElement, over?: HTMLElement) {
  const dom = document.createElement('div');
  dom.className = 'doc-title-block';
  dom.contentEditable = 'false';
  const h1 = document.createElement('h1');
  h1.className = 'doc-title';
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
  if (over) dom.append(over);
  dom.append(h1);
  // The core's line under the title (0375), moved here from where the title was drawn before.
  if (under) dom.append(under);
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
    writeTitle(view, type, h1.textContent ?? '');
    if (!h1.isConnected) {
      const next = titleIn(view);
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
  h1.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' || e.key === 'Tab' || (e.key === 'ArrowDown' && !e.shiftKey)) {
      e.preventDefault();
      toText(view, type);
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

/** The header block, drawn as its title heading. */
function headerView(type: NodeType, editable: boolean, path: string | undefined, under?: HTMLElement, over?: HTMLElement): NodeViewConstructor {
  return (node, view) => {
    let yaml = node.textContent;
    const fields = () => {
      try {
        withTitle(yaml, '');
        return true;
      } catch {
        return false;
      }
    };
    const { dom, h1 } = titleBlock(view, type, editable && fields(), titleOfHeader(yaml), placeholderFor(path), under, over);
    return {
      dom,
      update(next) {
        if (next.type !== type) return false;
        if (next.textContent === yaml) return true;
        yaml = next.textContent;
        if (editable) h1.contentEditable = fields() ? 'true' : 'false';
        // While it is being typed in, what is typed stays as it is (the header follows it, not the other way round).
        if (document.activeElement !== h1) h1.textContent = titleOfHeader(yaml) ?? '';
        return true;
      },
      ignoreMutation: () => true,
      stopEvent: () => true,
    };
  };
}

const titleKey = new PluginKey('doc-title');

/**
 * The title for a document with no header yet (an empty heading to type it in),
 * ↑ at the start of the text going up into the title, and ⌘↑ (Ctrl+Home), and a
 * paragraph up (Ctrl+↑, ⌥↑) from the first block, going to the start of the text,
 * not into the title.
 */
function titlePlugin(type: NodeType, path: string | undefined, under?: HTMLElement, over?: HTMLElement): Plugin {
  return new Plugin({
    key: titleKey,
    props: {
      decorations(state) {
        if (state.doc.firstChild?.type === type) return null;
        const widget = Decoration.widget(0, (view) => titleBlock(view, type, true, null, placeholderFor(path), under, over).dom, { side: -1, key: 'doc-title', stopEvent: () => true, ignoreSelection: true });
        return DecorationSet.create(state.doc, [widget]);
      },
      handleKeyDown(view, e) {
        const { selection, doc } = view.state;
        const start = Selection.findFrom(doc.resolve(headerEnd(doc, type)), 1);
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
            const h1 = titleIn(view);
            if (h1) focusEnd(h1);
          }
          return true;
        }
        if (e.key !== 'ArrowUp' || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return false;
        if (!selection.empty || !start || selection.from !== start.from) return false;
        const h1 = titleIn(view);
        if (!h1) return false;
        e.preventDefault();
        focusEnd(h1);
        return true;
      },
    },
  });
}

/** Where the page's content starts: after the header, or 0 without one. */
const headerEnd = (doc: PMNode, type: NodeType): number => (doc.firstChild?.type === type ? doc.firstChild.nodeSize : 0);

/**
 * The cursor kept out of the header (a selection reaching into it starts after
 * it instead), and the header kept from changes typed in the page. Edits made on
 * purpose (DELIBERATE_EDIT), and other people's, go through.
 */
function headerGuard(type: NodeType, ctx: EditorContext): Plugin {
  return new Plugin({
    filterTransaction(tr) {
      if (!tr.docChanged || tr.getMeta(DELIBERATE_EDIT) || ctx.isRemote(tr)) return true;
      const before = tr.before.firstChild;
      if (before?.type !== type) return true;
      const after = tr.doc.firstChild;
      return !!after && after.eq(before);
    },
    appendTransaction(_trs, _old, state) {
      const end = headerEnd(state.doc, type);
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

/** What the header needs in the editor: its plugins, and its node view (the title heading). */
export function headerBehaviour(schema: Schema, ctx: EditorContext): { plugins: Plugin[]; nodeViews: Record<string, NodeViewConstructor> } {
  const type = schema.nodes[HEADER_NODE];
  if (!type) return { plugins: [], nodeViews: {} };
  return {
    plugins: ctx.readOnly ? [] : [headerGuard(type, ctx), titlePlugin(type, ctx.path, ctx.underTitle, ctx.overTitle)],
    nodeViews: { [HEADER_NODE]: headerView(type, !ctx.readOnly, ctx.path, ctx.underTitle, ctx.overTitle) },
  };
}
