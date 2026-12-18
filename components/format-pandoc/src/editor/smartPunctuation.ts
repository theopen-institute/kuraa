// Smart punctuation (decision 0274, step 4; the client's for every format until 0298): quotation marks by the
// document's language („…“, « … », 「…」, “…”), apostrophes, dashes (-- an en dash, --- an em dash) and the ellipsis, as
// they are typed, and written into the file as those characters (the owner: "show curly characters as typed"). Undo,
// or Backspace, straight after one gives back what was typed. Never in code, nor in Markdown being typed that is not
// yet text: a link's address, an attribute, a tag, inline code or math not yet closed. The document's language and
// whether the person wants it (Settings › You) are the editor's to say (EditorContext.language, typing).
import { InputRule, inputRules, undoInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { Command, EditorState, Plugin } from 'prosemirror-state';
import { inMarkup, quoteFor, quotesFor } from '../quotes.js';

export { inMarkup, quoteFor, quotesFor, type Quotes } from '../quotes.js';

export interface SmartPunctuationOptions {
  /** The document's language as the editor has it (0274, step 3), or null where it is unknown. */
  language: () => string | null;
  /** Whether it is on, asked at each character typed. */
  on: () => boolean;
}

/**
 * The editor's smart punctuation: its typing rules, and Undo straight after one giving back what was typed (Backspace
 * does so through the format's own keys, where it binds undoInputRule).
 */
export function smartPunctuation({ language, on }: SmartPunctuationOptions): Plugin[] {
  /** The textblock's text before a rule's match, and whether it may apply there. */
  const textBefore = (state: EditorState, start: number) => {
    const $start = state.doc.resolve(start);
    return $start.parent.textBetween(0, $start.parentOffset, null, '￼');
  };
  const allowed = (before: string) => on() && !inMarkup(before);
  /** Dashes after words: not where a paragraph starts, nor in a table's rule (`|---|`, `:--`, `+--`). */
  const dashes = (before: string) => !!before.trim() && !/[|:+]\s*$/.test(before);
  const rule = (match: RegExp, make: (before: string) => string | null) =>
    new InputRule(match, (state, _match, start, end) => {
      const before = textBefore(state, start);
      if (!allowed(before)) return null;
      const text = make(before);
      return text === null ? null : state.tr.insertText(text, start, end);
    }, { inCodeMark: false });

  const rules = [
    rule(/"$/, (before) => quoteFor('"', before, quotesFor(language()))),
    rule(/'$/, (before) => quoteFor("'", before, quotesFor(language()))),
    // Two hyphens an en dash, a third (the en dash and one more) an em dash; never where a paragraph starts, where
    // three are Markdown's line across the page, nor in a table's rule.
    rule(/--$/, (before) => (dashes(before) ? '–' : null)),
    rule(/–-$/, (before) => (dashes(before) ? '—' : null)),
    rule(/\.\.\.$/, (before) => (before.endsWith('.') ? null : '…')),
  ];
  const plugin = inputRules({ rules });
  /** Undo, straight after a rule: what was typed back; otherwise the editor's undo, as ever. */
  const undoRule: Command = (state, dispatch) => !!plugin.getState(state) && undoInputRule(state, dispatch);
  return [plugin, keymap({ 'Mod-z': undoRule })];
}
