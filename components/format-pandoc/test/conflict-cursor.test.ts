// A conflict come over the passage being typed in (1127): the cursor in one's own version, and nothing typed last lost.
import { describe, expect, it } from 'vitest';
import { EditorState, TextSelection } from 'prosemirror-state';
import { pandocMarkdown } from '../src/index.js';
import { cursorInOwnVersion } from '../src/editor/conflicts.js';

const read = (text: string) => pandocMarkdown.parse(text).doc;
const conflict = (own: string) => read(`::::: {.conflict}\n::: {.version by="Ada"}\n${own}\n:::\n\n::: {.version by="Bo"}\nThe council mentions boats.\n:::\n\n::: {.original}\nThe council m\n:::\n:::::\n`);

/** The document with the cursor at the end of its first paragraph, then another's change making it `after`. */
function met(from: ReturnType<typeof read>, typed: string, after: ReturnType<typeof read>) {
  let state = EditorState.create({ doc: from, plugins: [cursorInOwnVersion({ isRemote: (tr) => tr.getMeta('remote') === true })] });
  let end = 0;
  state.doc.descendants((n, pos) => (n.isTextblock && !end ? ((end = pos + 1 + n.content.size), false) : !end));
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, end)));
  if (typed) state = state.apply(state.tr.insertText(typed));
  state = state.apply(state.tr.replaceWith(0, state.doc.content.size, after.content).setMeta('remote', true));
  return { paragraph: state.selection.$head.parent.textContent, at: state.selection.$head.parentOffset };
}

describe('a conflict come over the passage being typed in', () => {
  it('leaves the cursor in one’s own version, where it was', () => {
    expect(met(read('The tide by\n'), '', conflict('The tide by hand'))).toEqual({ paragraph: 'The tide by hand', at: 'The tide by'.length });
  });
  it('puts back the space typed last, which no version’s text ends with', () => {
    expect(met(read('The tide by\n'), ' ', conflict('The tide by'))).toEqual({ paragraph: 'The tide by ', at: 'The tide by '.length });
  });
  it('puts back the letters typed as the merge was on its way', () => {
    expect(met(read('The tide b\n'), 'y h', conflict('The tide b'))).toEqual({ paragraph: 'The tide by h', at: 'The tide by h'.length });
  });
  it('puts back nothing someone else took out of a conflict there already', () => {
    expect(met(conflict('The tide by hand'), '', conflict('The tide'))).toEqual({ paragraph: 'The tide', at: 'The tide'.length });
  });
});
