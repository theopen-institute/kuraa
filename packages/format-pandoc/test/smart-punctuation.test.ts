// Smart punctuation (decision 0274, step 4): typed in a Pandoc document a character at a time, as the editor takes
// it, the format's own rules first; what the file then holds.
import { describe, expect, it } from 'vitest';
import { EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import type { EditorContext } from '@kuraa-writer/format-kit/prosemirror';
import { pandocMarkdown as md } from '../src/index.js';
import { pandocEditor } from '../src/editor/index.js';
import { inMarkup, quoteFor, quotesFor } from '../src/editor/smartPunctuation.js';

const ctx: EditorContext = {
  schema: md.schema,
  readOnly: false,
  history: { undo: () => false, redo: () => false },
  isRemote: () => false,
  ui: { askText: async () => null, askConfirm: async () => false },
  service: () => null,
};

/** Text typed into an empty document, in a language, smart punctuation on or off: the document's text after. */
function typed(text: string, language: string | null = 'en', on = true): { state: EditorState; file: string; view: { state: EditorState; dispatch: (tr: Transaction) => void } } {
  const doc = md.parse('').doc;
  let state = EditorState.create({
    doc,
    plugins: pandocEditor.plugins!({ ...ctx, language: () => language, typing: () => ({ smartPunctuation: on }) }),
    selection: TextSelection.create(doc, 1),
  });
  const view = { get state() { return state; }, composing: false, dispatch: (tr: Transaction) => { state = state.apply(tr); } };
  for (const ch of text) {
    const { from, to } = state.selection;
    const handled = state.plugins.some((p) => (p.props.handleTextInput as ((...args: unknown[]) => boolean) | undefined)?.call(p, view, from, to, ch, () => state.tr.insertText(ch, from, to)));
    if (!handled) state = state.apply(state.tr.insertText(ch, from, to));
  }
  return { state, file: md.serialize(state.doc), view };
}
const file = (text: string, language?: string | null, on?: boolean) => typed(text, language, on).file;

describe('smart punctuation', () => {
  it('curls quotation marks by the document’s language, and keeps them so in the file', () => {
    expect(file('She said "it\'s late" and \'went\'.')).toBe('She said “it’s late” and ‘went’.\n');
    expect(file('Er sagte "es ist \'spät\'" und ging.', 'de')).toBe('Er sagte „es ist ‚spät‘“ und ging.\n');
    expect(file('Il a dit "bonsoir" et l\'a quitté.', 'fr')).toBe('Il a dit « bonsoir » et l’a quitté.\n');
    expect(file('Er sagte "Grüezi".', 'de-CH')).toBe('Er sagte «Grüezi».\n');
    expect(file('Он сказал "привет".', 'ru')).toBe('Он сказал «привет».\n');
    expect(file('彼は"こんにちは"と言った。', 'ja')).toBe('彼は「こんにちは」と言った。\n');
    expect(file('Han sa "hej".', 'sv')).toBe('Han sa ”hej”.\n');
  });

  it('gives an apostrophe after a letter, where a language closes its inner quotation with another mark', () => {
    expect(file('Wie geht\'s?', 'de')).toBe('Wie geht’s?\n');
    expect(file('"It\'s \'fine\'," he said.')).toBe('“It’s ‘fine’,” he said.\n');
  });

  it('opens after a space, a bracket or a dash, and at a paragraph’s start; closes after anything else', () => {
    expect(file('("yes")')).toBe('(“yes”)\n');
    expect(file('"Yes."')).toBe('“Yes.”\n');
    expect(file('wait--"now"')).toBe('wait–“now”\n');
  });

  it('makes dashes of hyphens after words, an ellipsis of three dots; not where a paragraph starts', () => {
    expect(file('pages 10--12')).toBe('pages 10–12\n');
    expect(file('then---suddenly')).toBe('then—suddenly\n');
    expect(file('and so...')).toBe('and so…\n');
    expect(file('well-known')).toBe('well-known\n');
    // Markdown's line across the page, typed as ever.
    expect(typed('---').state.doc.firstChild!.type.name).toBe('horizontal_rule');
  });

  it('leaves code, and Markdown still being typed, as typed', () => {
    expect(file('run `a--b "c"` now')).toBe('run `a--b "c"` now\n');
    // A link's address and title as typed (the text is the file's escaped brackets: no typing rule makes it a link).
    expect(typed('see [it](http://example.org/a--b "title")').state.doc.textContent).toBe('see [it](http://example.org/a--b "title")');
    expect(file('at https://example.org/x--y...')).toBe('at https://example.org/x--y...\n');
    expect(inMarkup('an image{width="50')).toBe(true);
    expect(inMarkup('a <span class="x')).toBe(true);
    expect(inMarkup('where $f\'')).toBe(true);
    expect(inMarkup('it costs $5 and it')).toBe(false);
    expect(inMarkup('plain words')).toBe(false);
  });

  it('is off when the person turned it off', () => {
    expect(file('"it\'s" -- so...', 'en', false)).toBe('"it\'s" -- so...\n');
  });

  it('gives back what was typed on Undo straight after', () => {
    const { state, view } = typed('say "');
    expect(md.serialize(state.doc)).toBe('say “\n');
    // Mod is Cmd on a Mac and Ctrl elsewhere, as the keymap tells where it runs: each tried.
    const press = (mod: 'metaKey' | 'ctrlKey') => {
      const event = { key: 'z', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, keyCode: 90, [mod]: true } as unknown as KeyboardEvent;
      return view.state.plugins.some((p) => (p.props.handleKeyDown as ((...a: unknown[]) => boolean) | undefined)?.call(p, view, event));
    };
    expect(press('ctrlKey') || press('metaKey')).toBe(true);
    expect(md.serialize(view.state.doc)).toBe('say "\n');
  });

  it('knows each language’s marks, its region’s where they differ; English’s where unknown', () => {
    expect(quotesFor('de').open).toBe('„');
    expect(quotesFor('de-CH').open).toBe('«');
    expect(quotesFor('pt-BR').open).toBe('“');
    expect(quotesFor('pt-PT').open).toBe('«');
    expect(quotesFor('zh-Hant').open).toBe('「');
    expect(quotesFor('zh').open).toBe('“');
    expect(quotesFor(null).open).toBe('“');
    expect(quotesFor('xx-not-a-tag!').open).toBe('“');
    expect(quoteFor('"', '', quotesFor('pl'))).toBe('„');
    expect(quoteFor('"', 'tak', quotesFor('pl'))).toBe('”');
  });
});
