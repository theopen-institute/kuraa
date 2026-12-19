// A word the system corrects (0891): macOS's autocorrection, a spelling the system's menu offers, a phone's suggestion,
// each a `beforeinput` of `insertReplacementText`, a range and the words to put there.
//
// Left to the webview, the correction is made in the page itself, after the system looked the word up, a moment after
// it was typed; the page may have been drawn again meanwhile (the spaces just typed, 0653), and a tester's "drainge" came
// out "drainagee", the cursor between the two e's: the range one letter short. So it is made here, as a change to the
// document: the range read where the page is now, widened to whole words (the system only ever puts a word in a word's
// place), and the cursor left where the person is typing.
//
// The system's own menu would then offer the word back ("Change back to …", the word underlined in blue on a Mac): the
// page's menu takes its place (0791), so the corrections made here are remembered, followed through every change, and
// that menu offers the word as it was typed over a correction still there (a tester: "this should include the autocorrect").
import { Plugin, PluginKey, type EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/** A letter or a digit, or what joins them in a word (don't, l'eau, e-mail is two). */
const WORD = /[\p{L}\p{N}\p{M}'’]/u;

/**
 * The words to put in the place of `from`–`to` in a textblock: the range widened, at either end, to the edge of the word
 * it falls in. Null where it is not in one textblock (a correction never spans blocks), or the text there is not words.
 */
export function replaceWords(state: EditorState, from: number, to: number, text: string): Transaction | null {
  if (from > to) [from, to] = [to, from];
  const $from = state.doc.resolve(from);
  const $to = state.doc.resolve(to);
  if (!$from.sameParent($to) || !$from.parent.isTextblock || $from.parent.type.spec.code) return null;
  const block = $from.parent;
  const start = $from.start();
  // The block's text, a node that is not text one character that is no letter (as typedSpaces reads it).
  const all = block.textBetween(0, block.content.size, undefined, '￼');
  let a = from - start;
  let b = to - start;
  while (a > 0 && WORD.test(all[a - 1]!) && WORD.test(all[a]! ?? '')) a--;
  while (b < all.length && b > 0 && WORD.test(all[b - 1]!) && WORD.test(all[b]!)) b++;
  if (a === b && !text) return null;
  const correction: Correction = { from: start + a, to: start + a + text.length, was: all.slice(a, b), now: text };
  return state.tr.insertText(text, start + a, start + b).setMeta(corrections, correction);
}

/** A correction the system made here: where the word it put is now, and the word typed before it. */
export interface Correction {
  from: number;
  to: number;
  was: string;
  now: string;
}

/** How many corrections are remembered, the latest. */
const KEPT = 20;
const corrections = new PluginKey<Correction[]>('replaced-words');

/** The correction whose word is at `pos` (or just after it), still as the system put it; null where there is none. */
export function correctionAt(state: EditorState, pos: number): Correction | null {
  const all = corrections.getState(state) ?? [];
  for (let i = all.length - 1; i >= 0; i--) {
    const c = all[i]!;
    if (pos >= c.from && pos <= c.to && c.was !== c.now && state.doc.textBetween(c.from, c.to) === c.now) return c;
  }
  return null;
}

/** The word typed put back in a correction's place: null where the correction is no longer there. */
export function changeBack(state: EditorState, c: Correction): Transaction | null {
  if (state.doc.textBetween(c.from, c.to) !== c.now) return null;
  return state.tr.insertText(c.was, c.from, c.to);
}

/** Where a DOM boundary is in the document, or null where it is not in the text the view draws. */
function posAt(view: EditorView, node: Node, offset: number): number | null {
  try {
    return view.posAtDOM(node, offset);
  } catch {
    return null;
  }
}

export function replacedWords(): Plugin<Correction[]> {
  return new Plugin<Correction[]>({
    key: corrections,
    state: {
      init: () => [],
      apply(tr, kept) {
        const meta = tr.getMeta(corrections) as Correction | undefined;
        let next = kept;
        // Followed through each change; gone once its word is changed (typed in, changed back, deleted).
        if (tr.docChanged) {
          next = [];
          for (const c of kept) {
            const from = tr.mapping.mapResult(c.from, 1);
            const to = tr.mapping.mapResult(c.to, -1);
            if (!from.deleted && !to.deleted && to.pos - from.pos === c.now.length) next.push({ ...c, from: from.pos, to: to.pos });
          }
        }
        return meta ? [...next.filter((c) => c.to <= meta.from || c.from >= meta.to), meta].slice(-KEPT) : next;
      },
    },
    props: {
      handleDOMEvents: {
        beforeinput(view, e) {
          if (e.inputType !== 'insertReplacementText' || !e.cancelable || view.composing) return false;
          const range = e.getTargetRanges()[0];
          const text = e.dataTransfer?.getData('text/plain') ?? e.data;
          if (!range || text == null) return false;
          const from = posAt(view, range.startContainer, range.startOffset);
          const to = posAt(view, range.endContainer, range.endOffset);
          if (from === null || to === null) return false;
          const tr = replaceWords(view.state, from, to, text);
          if (!tr) return false;
          e.preventDefault();
          // The cursor where it was, moved on by what changed before it (insertText maps it): typing goes on there.
          view.dispatch(tr.scrollIntoView());
          return true;
        },
      },
    },
  });
}
