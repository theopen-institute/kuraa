// A word the system corrects (0891): macOS's autocorrection, a spelling the system's menu offers, a phone's suggestion,
// each a `beforeinput` of `insertReplacementText`, a range and the words to put there.
//
// Left to the webview, the correction is made in the page itself, after the system looked the word up, a moment after
// it was typed; the page may have been drawn again meanwhile (the spaces just typed, 0653), and a tester's "drainge" came
// out "drainagee", the cursor between the two e's: the range one letter short. So it is made here, as a change to the
// document: the range read where the page is now, widened to whole words (the system only ever puts a word in a word's
// place), and the cursor left where the person is typing.
import { Plugin, type EditorState, type Transaction } from 'prosemirror-state';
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
  return state.tr.insertText(text, start + a, start + b);
}

/** Where a DOM boundary is in the document, or null where it is not in the text the view draws. */
function posAt(view: EditorView, node: Node, offset: number): number | null {
  try {
    return view.posAtDOM(node, offset);
  } catch {
    return null;
  }
}

export function replacedWords(): Plugin {
  return new Plugin({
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
