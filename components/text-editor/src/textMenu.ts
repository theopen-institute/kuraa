// The text's right-click menu (0791), on a computer: what is done with the text where you right-click, in one menu, as
// a desktop app's text has it. In place of the bar that floated beside a selection (0082, 0396) and of the WebView's own
// menu: the spelling of the word there (the system's spell checker, where the page can ask it), then Cut, Copy and
// Paste, then what components do with the selection (Comment, Code, Read Aloud), then the format's own (a table's rows
// and columns). Drawn as every menu of the page's is (`ctx.window.menu`): the System's pop-up menu where the device
// offers it, whose Cut, Copy and Paste are its own items, done by the system; else the page's own, whose are done here.
//
// The menu is for the selection as the system leaves it at the right-click: on a Mac a word right-clicked outside the
// selection is selected (WebKit's and Chrome's way there), elsewhere the cursor moved; ProseMirror reads the page's
// selection a moment later, so it is read here first (`takeDomSelection`).
import type { Spelling } from '@kuraa-writer/format-kit';
import type { WindowMenuItem } from '@kuraa-writer/page-kit';
import type { Node as PMNode } from 'prosemirror-model';
import { NodeSelection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { changeBack, correctionAt } from './replacedWords.js';

/** The menu's own words. */
export interface TextMenuWords {
  cut: string;
  copy: string;
  /** Copy, with an image selected. */
  copyImage: string;
  paste: string;
  noSuggestions: string;
  learn: string;
  /** Over a word the system corrected (replacedWords.ts): the word typed, put back. */
  changeBack: (word: string) => string;
}

/**
 * Whether a right-click on `target` is on the text of `view`: inside its editable element, not in an island of its own
 * inside it (a code block's editor, a drawing, an image: an element that is or is not edited apart from the text),
 * whose own menu it is.
 */
export function onText(view: EditorView, target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false;
  const el = target instanceof Element ? target : target.parentElement;
  if (!el || !view.dom.contains(el)) return false;
  return el.closest('[contenteditable]') === view.dom;
}

/**
 * The page's selection taken as the editor's, where it is a text selection in the text and the editor's is too (a
 * table's cells or a node selected are the editor's own, kept): what the system made of the right-click (a word
 * selected on a Mac) before ProseMirror reads it.
 */
export function takeDomSelection(view: EditorView): void {
  if (!(view.state.selection instanceof TextSelection)) return;
  const s = (view.root as Document).getSelection?.();
  if (!s?.anchorNode || !s.focusNode || !view.dom.contains(s.anchorNode) || !view.dom.contains(s.focusNode)) return;
  try {
    const anchor = view.posAtDOM(s.anchorNode, s.anchorOffset);
    const head = view.posAtDOM(s.focusNode, s.focusOffset);
    const now = view.state.selection;
    if (now.anchor === anchor && now.head === head) return;
    const doc = view.state.doc;
    if (anchor < 0 || head < 0 || anchor > doc.content.size || head > doc.content.size) return;
    view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(anchor), doc.resolve(head))));
  } catch {
    // A place the editor cannot map: its selection as it is.
  }
}

/**
 * Whether the platform's word breaker can be used: a page's always can, but for a browser without one.
 */
const hasWordBreaker = (): boolean => typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function';
let segmenter: Intl.Segmenter | null = null;

/** A word where there is no word breaker: letters, marks and digits, with apostrophes inside it (as ICU's: `bee’s`, not `-like`). */
const FALLBACK_WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;

/** The words of a text and where each is: by the platform's word breaker, or FALLBACK_WORD where there is none. */
function wordsOf(text: string): { index: number; segment: string }[] {
  if (hasWordBreaker()) {
    try {
      segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' });
      return [...segmenter.segment(text)].filter((w) => w.isWordLike);
    } catch {
      // As where there is none.
    }
  }
  return [...text.matchAll(FALLBACK_WORD)].map((m) => ({ index: m.index, segment: m[0] }));
}

/**
 * The word at a place in the text, and where it is; null if none (between words, or no letters in it). The word as the
 * platform's word breaker finds it (Intl.Segmenter: words in Chinese, Japanese and Thai too, which have no spaces
 * between them), in the textblock's whole text, so a word partly in bold or a link is the whole word. Anything else in
 * the line (an image, a citation) is no part of a word. A place at a word's edge is in it: its start first, then its end.
 */
export function wordAt(doc: PMNode, pos: number): { word: string; from: number; to: number } | null {
  if (pos < 0 || pos > doc.content.size) return null;
  const $pos = doc.resolve(pos);
  const parent = $pos.parent;
  if (!parent.isTextblock) return null;
  // One character for each place in the line: its text, and U+FFFC for each place of anything else.
  let text = '';
  parent.forEach((child) => {
    text += child.isText ? child.text! : '￼'.repeat(child.nodeSize);
  });
  const start = $pos.start();
  const at = pos - start;
  const words = wordsOf(text);
  const w = words.find((w) => w.index <= at && at < w.index + w.segment.length) ?? words.find((w) => w.index + w.segment.length === at);
  if (!w || !/\p{L}/u.test(w.segment)) return null;
  return { word: w.segment, from: start + w.index, to: start + w.index + w.segment.length };
}

/**
 * A misspelled word's lines for the menu: its suggestions (each replacing it), then Add to Dictionary. None if it is
 * spelled right, the spell checker cannot be asked, or the word may not be changed here (a document read only).
 */
/** Over a word the system corrected as it was typed, or as a spelling was chosen: that word put back, as the system's own menu offers. */
export function changeBackItems(view: EditorView, at: number, words: TextMenuWords): WindowMenuItem[] {
  const c = view.editable ? correctionAt(view.state, at) : null;
  if (!c) return [];
  return [{
    label: words.changeBack(c.was),
    testid: 'spelling:change-back',
    run: () => {
      if (view.isDestroyed) return;
      const tr = changeBack(view.state, c);
      if (tr) view.dispatch(tr.scrollIntoView());
    },
  }];
}

export async function spellingItems(view: EditorView, spelling: Spelling | undefined, at: number, words: TextMenuWords): Promise<WindowMenuItem[]> {
  const found = spelling && view.editable ? wordAt(view.state.doc, at) : null;
  const suggestions = found ? await Promise.resolve(spelling!.suggest(found.word)).catch(() => null) : null;
  if (!found || !suggestions || view.isDestroyed) return [];
  const { word, from, to } = found;
  const replace = (by: string) => () => {
    // Only if the word is still there (someone else may have changed it meanwhile).
    if (view.isDestroyed || view.state.doc.textBetween(from, to) !== word) return;
    view.dispatch(view.state.tr.insertText(by, from, to).scrollIntoView());
  };
  return [
    ...suggestions.map((s, i) => ({ label: s, testid: `spelling:${i}`, run: replace(s) })),
    ...(suggestions.length ? [] : [{ label: words.noSuggestions, testid: 'spelling:none', disabled: true, run: () => undefined }]),
    { label: words.learn, testid: 'spelling:learn', run: () => spelling!.learn(word) },
  ];
}

/**
 * Paste what the clipboard holds into the text, as ⌘V does (the page's own menu: the System's pastes itself): given to
 * the editor as a paste event, so that what a paste does (images added, Markdown read, links made) is done the same.
 * False where the browser does not let the page read the clipboard.
 */
async function pasteFromClipboard(view: EditorView): Promise<boolean> {
  const board = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
  if (!board) return false;
  const data = new DataTransfer();
  try {
    if (typeof board.read === 'function') {
      for (const item of await board.read()) {
        for (const type of item.types) {
          const blob = await item.getType(type);
          if (type.startsWith('text/')) data.setData(type, await blob.text());
          else data.items.add(new File([blob], `pasted.${type.split('/')[1] ?? 'bin'}`, { type }));
        }
      }
    } else {
      data.setData('text/plain', await board.readText());
    }
  } catch {
    return false;
  }
  if (view.isDestroyed) return true;
  view.focus();
  view.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  return true;
}

/**
 * Cut, Copy and Paste for the menu: the system's own where the System's menu draws it (`edit`); else done here, Cut
 * and Copy by the page's own edit (the editor's copy, as ⌘C's), Paste by reading the clipboard where the browser lets
 * the page. Cut and Paste only where the text may be changed; Cut and Copy only with text selected. `refused` says how
 * to do it by the keys instead, where the browser does not let the page.
 */
export function clipboardItems(view: EditorView, words: TextMenuWords, refused: (edit: 'cut' | 'copy' | 'paste') => void): WindowMenuItem[] {
  const selected = !view.state.selection.empty;
  const editable = view.editable;
  const byPage = (edit: 'cut' | 'copy') => () => {
    if (view.isDestroyed) return;
    view.focus();
    let done: boolean;
    try {
      done = document.execCommand(edit);
    } catch {
      done = false;
    }
    if (!done) refused(edit);
  };
  return [
    ...(editable ? [{ label: words.cut, edit: 'cut' as const, keys: 'Mod-x', testid: 'text-menu:cut', disabled: !selected, run: byPage('cut') }] : []),
    { label: view.state.selection instanceof NodeSelection && view.state.selection.node.type.name === 'image' ? words.copyImage : words.copy, edit: 'copy' as const, keys: 'Mod-c', testid: 'text-menu:copy', disabled: !selected, run: byPage('copy') },
    ...(editable
      ? [{ label: words.paste, edit: 'paste' as const, keys: 'Mod-v', testid: 'text-menu:paste', run: () => void pasteFromClipboard(view).then((ok) => ok || refused('paste')) }]
      : []),
  ];
}

/** Groups of items as one menu: a line before the first of each group after the first that has any. */
export function grouped(groups: WindowMenuItem[][]): WindowMenuItem[] {
  const out: WindowMenuItem[] = [];
  for (const group of groups) {
    group.forEach((item, i) => out.push(i === 0 && out.length > 0 ? { ...item, divided: true } : i === 0 ? { ...item, divided: false } : item));
  }
  return out;
}
