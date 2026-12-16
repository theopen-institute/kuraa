// A Backspace or Delete typed while a document opens again under the person (0307), inside a line: done once it is
// back, as the letters typed with it are, not lost.
import { describe, expect, it } from 'vitest';
import { Schema } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { deleteHeld, type HeldKey } from '../src/heldKeys.js';

const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: { content: 'inline*', group: 'block' },
    text: { group: 'inline' },
    image: { inline: true, group: 'inline', atom: true },
  },
  marks: { em: {} },
});

/** A paragraph of `text`, the cursor where `|` is. */
function at(text: string, ...rest: Parameters<typeof schema.text>[1][]): EditorState {
  const i = text.indexOf('|');
  const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.text(text.replace('|', ''), rest[0])])]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, 1 + i) });
}

const key = (key: string, altKey = false): HeldKey => ({ key, shiftKey: false, altKey });

/** The paragraph's text and the cursor, `|`, after the key. */
function after(state: EditorState, k: HeldKey): string | null {
  const tr = deleteHeld(state, k);
  if (!tr) return null;
  const s = state.apply(tr);
  const text = s.doc.firstChild!.textContent;
  const c = s.selection.from - 1;
  return text.slice(0, c) + '|' + text.slice(c);
}

describe('a held Backspace or Delete', () => {
  it('deletes the character before the cursor, or after it, inside a line', () => {
    expect(after(at('hello| world'), key('Backspace'))).toBe('hell| world');
    expect(after(at('hello| world'), key('Delete'))).toBe('hello|world');
  });

  it('deletes a character as it is read, not half of one', () => {
    expect(after(at('a👍🏽|b'), key('Backspace'))).toBe('a|b');
    expect(after(at('a|éb'), key('Delete'))).toBe('a|b');
  });

  it('deletes the word before (or after) the cursor with ⌥, and what is between them', () => {
    expect(after(at('hello, world|'), key('Backspace', true))).toBe('hello, |');
    expect(after(at('hello, |'), key('Backspace', true))).toBe('|');
    expect(after(at('|hello world'), key('Delete', true))).toBe('| world');
  });

  it('deletes across marks and past an inline node', () => {
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('ab'), schema.node('image'), schema.text('cd', [schema.mark('em')])]),
    ]);
    const cursor = (pos: number) => EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
    // a b [image] c d: positions 1..6 inside the paragraph.
    expect(deleteHeld(cursor(4), key('Backspace'))!.doc.firstChild!.childCount).toBe(2); // the image gone
    expect(cursor(1).apply(deleteHeld(cursor(6), key('Backspace'))!).doc.textContent).toBe('abc');
  });

  it('leaves the edges of a line, a selection and other keys to the editor', () => {
    expect(deleteHeld(at('|hello'), key('Backspace'))).toBeNull();
    expect(deleteHeld(at('hello|'), key('Delete'))).toBeNull();
    expect(deleteHeld(at('hel|lo'), key('Enter'))).toBeNull();
    const s = at('hello');
    expect(deleteHeld(s.apply(s.tr.setSelection(TextSelection.create(s.doc, 1, 3))), key('Backspace'))).toBeNull();
  });
});
