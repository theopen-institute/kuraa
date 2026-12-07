// What is typed while a document is opened again under the person (0136: a feature turned on or off, its format's
// editing changed): for a moment there is no editor, and the keys went nowhere, a letter of a word or a whole title
// typed fast (0307). They are held as it opens again, and typed into it once it is there, where the person is.
import type { Node } from 'prosemirror-model';
import { type EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/** A key held: one that types (a character, Enter, Backspace, Delete), with what changes it. */
export interface HeldKey {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
}

const EDITING = new Set(['Enter', 'Backspace', 'Delete']);

/** Whether a key types, rather than commands (⌘, Ctrl) or moves: a character, or Enter, Backspace, Delete. */
const types = (e: KeyboardEvent) => !e.ctrlKey && !e.metaKey && !e.isComposing && ([...e.key].length === 1 || EDITING.has(e.key));

/**
 * Hold the keys that type, pressed while the focus is on the page itself (the editor gone) or in `root`, from now
 * until the returned function is called: it gives them, in order, and holds no more (called again, it gives none).
 * Keys meant for a dialog (while `modalOpen` says one is open: the page context's `window.modalOpen`), or for a field
 * elsewhere, are left to it.
 */
export function holdTyping(root: () => HTMLElement | null, modalOpen: () => boolean): () => HeldKey[] {
  let keys: HeldKey[] | null = [];
  const onKey = (e: KeyboardEvent) => {
    if (!keys || e.defaultPrevented || !types(e) || modalOpen()) return;
    const at = document.activeElement;
    if (at && at !== document.body && !root()?.contains(at)) return;
    e.preventDefault();
    keys.push({ key: e.key, shiftKey: e.shiftKey, altKey: e.altKey });
  };
  document.addEventListener('keydown', onKey, true);
  return () => {
    document.removeEventListener('keydown', onKey, true);
    const held = keys ?? [];
    keys = null;
    return held;
  };
}

/**
 * Type held keys into the document opened again, where the focus has been put back: its text (as typed: the
 * editor's keys, then its input rules), or a field in it such as the title (as typed there: its own keys, then
 * the browser's editing, whose input the field writes from). None if the focus is elsewhere: that is someone
 * else's to type into.
 */
export function typeHeld(view: EditorView, keys: HeldKey[]): void {
  for (const k of keys) {
    const at = document.activeElement as HTMLElement | null;
    if (view.isDestroyed || !at || !view.dom.contains(at)) return;
    const event = new KeyboardEvent('keydown', { key: k.key, shiftKey: k.shiftKey, altKey: k.altKey, bubbles: true, cancelable: true });
    if (at !== view.dom) {
      // A field of its own in the document (the title): its keys first (Enter goes down to the text), then the browser's.
      at.dispatchEvent(event);
      if (event.defaultPrevented) continue;
      if (k.key === 'Backspace') document.execCommand('delete');
      else if (k.key === 'Delete') document.execCommand('forwardDelete');
      else if (k.key !== 'Enter') document.execCommand('insertText', false, k.key);
      continue;
    }
    if (view.someProp('handleKeyDown', (f) => f(view, event))) continue;
    if (EDITING.has(k.key)) {
      const tr = deleteHeld(view.state, k);
      if (tr) view.dispatch(tr.scrollIntoView());
      continue;
    }
    const { from, to } = view.state.selection;
    const plain = () => view.state.tr.insertText(k.key, from, to);
    if (!view.someProp('handleTextInput', (f) => f(view, from, to, k.key, plain))) view.dispatch(plain().scrollIntoView());
  }
}

/** A textblock's inline content as a string, one UTF-16 unit to a position in it: an inline node not text as U+FFFC, as many as its size. */
function lineText(block: Node): string {
  let s = '';
  block.forEach((child) => {
    s += child.isText ? child.text! : '￼'.repeat(child.nodeSize);
  });
  return s;
}

/**
 * How far Backspace (`back`) or Delete reaches from `at` in `text`: a character as it is read (a grapheme: an emoji,
 * a letter with its accents), or with ⌥ a word and the spaces and punctuation between it and the cursor.
 */
function reach(text: string, at: number, back: boolean, word: boolean): number {
  const part = back ? text.slice(0, at) : text.slice(at);
  const segments = [...new Intl.Segmenter(undefined, { granularity: word ? 'word' : 'grapheme' }).segment(part)];
  if (back) segments.reverse();
  if (!word) return segments[0]?.segment.length ?? 0;
  let n = 0;
  for (const s of segments) {
    n += s.segment.length;
    if (s.isWordLike) break;
  }
  return n;
}

/**
 * A held Backspace or Delete the editor's keys left alone (inside a line, nothing selected), done as the browser
 * would have done it had the text been there to take it: the character before the cursor, or after it, gone (with ⌥
 * the word). Held keys are not the browser's to do once the editor is back, so without this they were lost, while
 * the letters around them were typed. Null where there is nothing to delete, as at a line's edge, which is the
 * editor's keys' to decide (they had it first).
 */
export function deleteHeld(state: EditorState, k: HeldKey): Transaction | null {
  const back = k.key === 'Backspace';
  if (!back && k.key !== 'Delete') return null;
  const sel = state.selection;
  if (!(sel instanceof TextSelection) || !sel.empty || !sel.$from.parent.isTextblock) return null;
  const { $from } = sel;
  const n = reach(lineText($from.parent), $from.parentOffset, back, k.altKey);
  if (!n) return null;
  return back ? state.tr.delete($from.pos - n, $from.pos) : state.tr.delete($from.pos, $from.pos + n);
}
