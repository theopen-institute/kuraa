// A word the system corrects put in its place as a change, its range widened to whole words (replacedWords.ts, 0891).
import { describe, expect, it } from 'vitest';
import { EditorState, TextSelection } from 'prosemirror-state';
import { pandocMarkdown as md } from '@kuraa-writer/format-pandoc';
import { changeBack, correctionAt, replacedWords, replaceWords } from '../src/replacedWords.js';

/** "Large drainge |": the cursor after the space just typed, as the system corrects the word before it. */
function typed() {
  const state = EditorState.create({ doc: md.parse('Large drainge\n').doc });
  const tr = state.tr.insertText(' ', 1 + 'Large drainge'.length);
  return state.apply(tr.setSelection(TextSelection.create(tr.doc, 1 + 'Large drainge '.length)));
}
const word = (s: EditorState) => s.doc.firstChild!.textContent;

describe('a word the system corrects', () => {
  it('takes the place of the word, the cursor after the space as it was', () => {
    const s = typed();
    const from = 1 + 'Large '.length;
    const done = s.apply(replaceWords(s, from, from + 'drainge'.length, 'drainage')!);
    expect(word(done)).toBe('Large drainage ');
    expect(done.selection.from).toBe(1 + 'Large drainage '.length);
  });

  it('takes the whole word where the range it is given falls short of it, or starts inside it', () => {
    const s = typed();
    const from = 1 + 'Large '.length;
    // One letter short: the tester's "drainagee", the cursor between the e's.
    expect(word(s.apply(replaceWords(s, from, from + 'draing'.length, 'drainage')!))).toBe('Large drainage ');
    expect(word(s.apply(replaceWords(s, from + 1, from + 'drainge'.length, 'drainage')!))).toBe('Large drainage ');
  });

  it('leaves the spaces around the word, and does nothing across blocks', () => {
    const s = typed();
    const from = 1 + 'Large '.length;
    expect(word(s.apply(replaceWords(s, from - 1, from + 'drainge'.length, ' drainage')!))).toBe('Large drainage ');
    const two = EditorState.create({ doc: md.parse('One\n\nTwo\n').doc });
    expect(replaceWords(two, 2, 7, 'x')).toBeNull();
  });
});

// The word typed offered back over a correction (a tester: "this should include the autocorrect"), as the system's own
// menu does: remembered through other changes, forgotten once the word is changed.
describe('a correction changed back', () => {
  /** "Large drainge |" corrected to "drainage", with the plugin that remembers it. */
  function corrected() {
    const state = EditorState.create({ doc: md.parse('Large drainge\n').doc, plugins: [replacedWords()] });
    const s = state.apply(state.tr.insertText(' ', 1 + 'Large drainge'.length));
    const from = 1 + 'Large '.length;
    return { s: s.apply(replaceWords(s, from, from + 'drainge'.length, 'drainage')!), from };
  }

  it('is offered over the word the system put, and puts back the word typed', () => {
    const { s, from } = corrected();
    expect(correctionAt(s, from - 1)).toBeNull();
    const c = correctionAt(s, from + 3)!;
    expect(c).toMatchObject({ was: 'drainge', now: 'drainage' });
    expect(correctionAt(s, from + 'drainage'.length)).toEqual(c);
    const back = s.apply(changeBack(s, c)!);
    expect(word(back)).toBe('Large drainge ');
    expect(correctionAt(back, from + 3)).toBeNull();
  });

  it('follows the word through a change before it, and is forgotten once the word is typed in', () => {
    const { s, from } = corrected();
    const moved = s.apply(s.tr.insertText('Very ', 1));
    expect(correctionAt(moved, from + 'Very '.length + 3)).toMatchObject({ was: 'drainge', from: from + 'Very '.length });
    const typedIn = s.apply(s.tr.insertText('x', from + 3));
    expect(correctionAt(typedIn, from + 3)).toBeNull();
  });
});
