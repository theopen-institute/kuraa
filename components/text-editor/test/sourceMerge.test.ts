// The Source view's merge: the document's change, made on the source with the user's unread edit in it, stretch by
// stretch, so that the edit and the cursor stay where they were among the stretches it changed.
import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { rebaseOnto, textChanges } from '../src/sourceMerge.js';

/** The source as it is (`ours`, its cursor at `at`), their change made on it: the text and where the cursor is then. */
function made(base: string, ours: string, theirs: string, at: number) {
  const state = EditorState.create({ doc: ours, selection: { anchor: at } }).update({ changes: rebaseOnto(base, ours, theirs) }).state;
  return { text: state.doc.toString(), cursor: state.selection.main.head };
}

describe('the Source view’s merge', () => {
  it('finds a change stretch by stretch', () => {
    const c = textChanges('one two three', 'ONE two THREE');
    const parts: [number, number, string][] = [];
    c.iterChanges((from, to, _f, _t, text) => parts.push([from, to, text.toString()]));
    expect(parts).toEqual([[0, 3, 'ONE'], [8, 13, 'THREE']]);
    expect(textChanges('same', 'same').empty).toBe(true);
  });

  it('keeps a keystroke made between two of their changes where it was typed, the cursor after it', () => {
    // Typed "x" after "two"; they changed "one" and "three".
    expect(made('one two three\n', 'one twox three\n', 'ONE two THREE\n', 8)).toEqual({ text: 'ONE twox THREE\n', cursor: 8 });
  });

  it('brings back nothing they deleted, keeping what was typed between', () => {
    expect(made('abcdef', 'abcXdef', 'acdf', 4)).toEqual({ text: 'acXdf', cursor: 3 });
    // Typed into a stretch they deleted: kept, where it was.
    expect(made('keep this out', 'keep thXis out', 'keep out', 8)).toEqual({ text: 'keep Xout', cursor: 6 });
  });

  it('puts theirs first where both put text at one place, and takes theirs alone where nothing was typed', () => {
    expect(made('ab', 'aXb', 'aYb', 2).text).toBe('aYXb');
    expect(made('one two', 'one two', 'one 2', 7)).toEqual({ text: 'one 2', cursor: 5 });
  });
});
