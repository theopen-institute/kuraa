// Places kept while a document is chosen (0182): mapped through what is typed, and found again by their words where
// a room's edits put the whole document in again (y-prosemirror's), which a mapped place does not survive.
import { describe, expect, it } from 'vitest';
import { EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { FeatureEditorContext } from '@kuraa/feature-kit/client';
import { pandocMarkdown as md } from '@kuraa/format-pandoc';
import { keep, kept, pickerPlugin } from '../src/picker.js';

function view(text: string) {
  let state = EditorState.create({ doc: md.parse(text).doc, plugins: [pickerPlugin({ readOnly: false } as FeatureEditorContext, { idOf: async () => null, knownId: () => null, reload: async () => {}, headings: async () => [] })] });
  const v = {
    get state() { return state; },
    dispatch: (tr: ReturnType<EditorState['tr']['setMeta']>) => { state = state.apply(tr); },
    isDestroyed: false,
  };
  return v as unknown as EditorView & { state: EditorState };
}
/** Where words are in a document. */
const at = (v: EditorView, words: string) => {
  let found = -1;
  v.state.doc.descendants((n, pos) => {
    if (found < 0 && n.isText && n.text!.includes(words)) found = pos + n.text!.indexOf(words);
  });
  return { from: found, to: found + words.length };
};

describe('places kept while a document is chosen', () => {
  it('follow what is typed before them', () => {
    const v = view('We walked to the harbour at dawn.\n');
    const sel = at(v, 'harbour');
    const tokens = keep(v, [sel.from, sel.to]);
    v.dispatch(v.state.tr.insertText('Slowly, ', at(v, 'We').from));
    expect(kept(v, tokens)).toEqual([at(v, 'harbour')]);
  });

  it('are found again by their words where the whole document was put in again (a room’s edits)', () => {
    const v = view('Boats.\n\nWe walked to the harbour at dawn, then the harbour wall.\n');
    const sel = at(v, 'harbour');
    const tokens = keep(v, [sel.from, sel.to], [sel.to]);
    // Someone else's paragraph comes in, as y-prosemirror puts it: the whole document replaced.
    const next = md.parse('Boats.\n\nA new paragraph of theirs.\n\nWe walked to the harbour at dawn, then the harbour wall.\n').doc;
    v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, next.content));
    const [range, point] = kept(v, tokens);
    // The first harbour, as the words before it say, not the second.
    const first = at(v, 'harbour at dawn').from;
    expect(range).toEqual({ from: first, to: first + 'harbour'.length });
    expect(point).toEqual({ from: range!.to, to: range!.to });
  });

  it('are not found where their words have gone', () => {
    const v = view('We walked to the harbour.\n');
    const sel = at(v, 'harbour');
    const tokens = keep(v, [sel.from, sel.to]);
    v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, md.parse('Something else entirely.\n').doc.content));
    expect(kept(v, tokens)).toEqual([null]);
  });
});
